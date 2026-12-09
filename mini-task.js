import {cardPurposes,entryPurposes} from './purpose-tags.js';
import {isSpeakingQuestion} from './study-prompts.js';

const KOREA_OFFSET=9*60*60*1000;
export function miniTasksForCategory(tasks,category){
  const purpose=category==='news'?'read':category==='essays'?'write':null;
  return purpose?tasks.filter(task=>task.purpose===purpose&&!task.deletedAt).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)):[];
}
const cardAddedAt=card=>{
  const dates=card.sources.map(source=>Number((source.note||source.entry)?.createdAt||source.item?.createdAt)||0).filter(Boolean);
  return dates.length?Math.min(...dates):0;
};
export function koreaWeekStart(now=Date.now()){
  const local=new Date(now+KOREA_OFFSET);
  const daysFromMonday=(local.getUTCDay()+6)%7;
  return Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()-daysFromMonday)-KOREA_OFFSET;
}

export function legacyMiniAttemptCount(tasks,cardIds){
  const ids=new Set(cardIds);
  return tasks.reduce((total,task)=>{
    if(!(task.cardIds||[]).some(id=>ids.has(id)))return total;
    return total+(task.attempts||[]).filter(attempt=>attempt.practiceCounted!==false).length;
  },0);
}

export function purposeCompletionStats(card,tasks,purpose){
  const entries=card.sources.map(source=>source.note||source.entry);
  const direct=entries.reduce((count,entry)=>count+(Number(entry.practiceCompletionsByPurpose?.[purpose])||0),0);
  const directLast=Math.max(0,...entries.map(entry=>Number(entry.practiceLastStudiedByPurpose?.[purpose])||0));
  const ids=new Set([card.id,...(card.legacyIds||[])]);
  const attempts=tasks.filter(task=>task.purpose===purpose&&!task.deletedAt
    &&(task.cardIds||task.cards?.map(item=>item.id)||[]).some(id=>ids.has(id)))
    .flatMap(task=>task.attempts||[]).filter(attempt=>Number(attempt.at)>0);
  return {count:direct+attempts.length,lastStudiedAt:Math.max(directLast,...attempts.map(attempt=>Number(attempt.at)||0))};
}

export function backfillLegacyPurposeCompletions(data){
  let changed=0;
  const tasks=data.miniTasks||[];
  const questionField={read:'readingQuestions',write:'practiceQuestions',speak:'speakingQuestions'};
  const restore=(entry,category)=>{
    const total=Number(entry.practiceCompletions)||0;
    if(total<1)return;
    const purposes=entryPurposes(entry,category,entry.kind==='word'?'words':'expressions');
    const withQuestions=purposes.filter(purpose=>(entry[questionField[purpose]]||[]).length>0);
    const purpose=purposes.length===1?purposes[0]:withQuestions.length===1?withQuestions[0]:null;
    if(!purpose||purpose==='write')return;
    const form=entry.form||entry.quote;
    const countedMini=tasks.filter(task=>task.cards?.some(card=>card.form===form))
      .flatMap(task=>(task.attempts||[]).filter(attempt=>attempt.practiceCounted!==false||task.purpose==='write')).length;
    const assigned=Object.values(entry.practiceCompletionsByPurpose||{}).reduce((sum,count)=>sum+(Number(count)||0),0);
    const missing=Math.max(0,total-assigned-countedMini);
    if(!missing)return;
    entry.practiceCompletionsByPurpose??={};
    entry.practiceCompletionsByPurpose[purpose]=(Number(entry.practiceCompletionsByPurpose[purpose])||0)+missing;
    entry.practiceLastStudiedByPurpose??={};
    entry.practiceLastStudiedByPurpose[purpose]=Math.max(Number(entry.practiceLastStudiedByPurpose[purpose])||0,Number(entry.practiceLastCompletedAt)||Number(entry.practiceLastStudiedAt)||0);
    changed++;
  };
  for(const item of data.materials||[]){
    if(item.deletedAt)continue;
    for(const entry of item.expressions||[])restore(entry,item.category);
  }
  for(const notes of Object.values(data.notes||{}))for(const entry of notes||[])restore(entry,'academic');
  return changed;
}

export function weeklyMiniCoverage(cards,tasks,purpose,now=Date.now()){
  const weekStart=koreaWeekStart(now),completedAt=new Map(),coveredBeforeWeek=new Map();
  for(const task of tasks){
    if(task.purpose!==purpose||task.deletedAt)continue;
    const attempts=(task.attempts||[]).map(attempt=>Number(attempt.at)||0);
    const latest=Math.max(0,...attempts),prior=Math.max(0,...attempts.filter(at=>at<weekStart));
    if(!latest)continue;
    for(const id of task.cardIds||task.cards?.map(card=>card.id)||[]){
      completedAt.set(id,Math.max(completedAt.get(id)||0,latest));
      if(prior)coveredBeforeWeek.set(id,Math.max(coveredBeforeWeek.get(id)||0,prior));
    }
  }
  const selectable=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes(purpose));
  const relevant=selectable.filter(card=>{
    const addedAt=cardAddedAt(card);
    if(addedAt>=weekStart)return true;
    return ![card.id,...(card.legacyIds||[])].some(id=>(coveredBeforeWeek.get(id)||0)>=addedAt);
  });
  const pendingIds=new Set(),carryoverIds=new Set(),unpracticedIds=new Set();let practiced=0,covered=0;
  for(const card of relevant){
    const addedAt=cardAddedAt(card);
    if(purposeCompletionStats(card,tasks,purpose).count>0)practiced++;else unpracticedIds.add(card.id);
    const done=[card.id,...(card.legacyIds||[])].some(id=>(completedAt.get(id)||0)>=addedAt&&(completedAt.get(id)||0)>0);
    if(done)covered++;
    else pendingIds.add(card.id);
    if(addedAt<weekStart)carryoverIds.add(card.id);
  }
  return {weekStart,total:relevant.length,practiced,covered,remaining:pendingIds.size,pendingIds,carryoverIds,unpracticedIds,activeIds:new Set(relevant.map(card=>card.id)),relevantIds:new Set(selectable.map(card=>card.id)),readyForMini:practiced===relevant.length};
}

export function weeklyPracticeProgress(cards,purpose,now=Date.now(),tasks=[]){
  const weekStart=koreaWeekStart(now);
  const relevant=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes(purpose));
  const completedThisWeek=card=>{const stats=purposeCompletionStats(card,tasks,purpose);return stats.count>0&&stats.lastStudiedAt>=weekStart};
  const scheduled=relevant.filter(card=>card.sources.some(source=>(Number((source.note||source.entry)?.createdAt||source.item?.createdAt)||0)>=weekStart)
    ||purposeCompletionStats(card,tasks,purpose).count===0||completedThisWeek(card));
  const ready=scheduled.filter(card=>card.sources.some(source=>((source.note||source.entry)?.[{read:'readingQuestions',write:'practiceQuestions',speak:'speakingQuestions'}[purpose]]||[]).some(question=>purpose!=='speak'||isSpeakingQuestion(question))));
  return {total:scheduled.length,ready:ready.length,completed:scheduled.filter(completedThisWeek).length};
}

export function eligibleCards(cards,{purpose,source='all',mode='all',tasks=[]}={}){
  const pool=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes(purpose)&&
    (source==='all'||card.sources.some(item=>(item.item?.category||'academic')===source))&&
    (mode==='new'?purposeCompletionStats(card,tasks,purpose).count===0:mode==='review'?purposeCompletionStats(card,tasks,purpose).count>0:true));
  return mode==='review'?pool.sort((a,b)=>purposeCompletionStats(a,tasks,purpose).lastStudiedAt-purposeCompletionStats(b,tasks,purpose).lastStudiedAt):pool;
}

export function pickWeeklyPracticeCards(cards,pendingIds,count,shuffle){
  const pending=shuffle(cards.filter(card=>pendingIds.has(card.id)));
  const completed=shuffle(cards.filter(card=>!pendingIds.has(card.id)));
  return [...pending,...completed].slice(0,Math.min(count,cards.length));
}

export function parseMiniPassage(text){
  const source=String(text||''),evidenceRanges=[];
  let paragraph='',cursor=0;
  for(const match of source.matchAll(/\[\[([\s\S]*?)\]\]/g)){
    if(!match[1].trim())return null;
    paragraph+=source.slice(cursor,match.index);
    const numbered=match[1].match(/^(\d+)\s*:\s*([\s\S]*)$/);
    const quote=(numbered?numbered[2]:match[1]).trim();
    if(!quote||(numbered&&Number(numbered[1])<1))return null;
    const start=paragraph.length;paragraph+=quote;
    evidenceRanges.push({start,end:paragraph.length,...(numbered?{questionNumber:Number(numbered[1])}:{})});
    cursor=match.index+match[0].length;
  }
  paragraph+=source.slice(cursor);
  if(paragraph.includes('[[')||paragraph.includes(']]'))return null;
  return {paragraph,evidenceRanges};
}

export function parseMiniTask(text,purpose){
  const parts=String(text||'').trim().split(/\s*\|\s*/).map(part=>part.trim());
  if(purpose==='read'&&parts.length>=8&&parts.length<=22&&parts.length%2===0&&parts.every(Boolean)){
    const questions=[];
    for(let i=2;i<parts.length;i+=2)questions.push({prompt:parts[i],answer:parts[i+1]});
    const passage=parseMiniPassage(parts[1]);
    return passage&&!passage.evidenceRanges.some(range=>range.questionNumber>questions.length)?{title:parts[0],...passage,questions}:null;
  }
  if(purpose==='write'&&parts.length===3&&parts.every(Boolean)){
    const secondKorean=(parts[1].match(/[가-힣]/g)||[]).length,thirdKorean=(parts[2].match(/[가-힣]/g)||[]).length;
    if(secondKorean===thirdKorean)return null;
    return secondKorean<thirdKorean?{title:parts[0],english:parts[1],korean:parts[2]}:{title:parts[0],english:parts[2],korean:parts[1]};
  }
  if(purpose==='speak'&&[2,3].includes(parts.length)&&parts.every(Boolean))return {title:parts[0],prompt:parts[1],guide:parts[2]||''};
  return null;
}
