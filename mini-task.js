import {cardMetric,cardLastStudiedAt} from './study-sort.js';
import {cardPurposes} from './purpose-tags.js';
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
    if(cardMetric(card,'practiceCompletions')>0)practiced++;else unpracticedIds.add(card.id);
    const done=[card.id,...(card.legacyIds||[])].some(id=>(completedAt.get(id)||0)>=addedAt&&(completedAt.get(id)||0)>0);
    if(done)covered++;
    else pendingIds.add(card.id);
    if(addedAt<weekStart)carryoverIds.add(card.id);
  }
  return {weekStart,total:relevant.length,practiced,covered,remaining:pendingIds.size,pendingIds,carryoverIds,unpracticedIds,activeIds:new Set(relevant.map(card=>card.id)),relevantIds:new Set(selectable.map(card=>card.id)),readyForMini:practiced===relevant.length};
}

export function weeklyPracticeProgress(cards,purpose,now=Date.now()){
  const weekStart=koreaWeekStart(now);
  const relevant=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes(purpose));
  const completedThisWeek=card=>card.sources.some(source=>{
    const entry=source.note||source.entry;
    if(cardMetric(card,'practiceCompletions')<1)return false;
    // Some older completions have only a study date. A card added this week
    // cannot have been completed before this week, even if both dates are absent.
    return (Number(entry.practiceLastCompletedAt)||Number(entry.practiceLastStudiedAt)||0)>=weekStart||cardAddedAt(card)>=weekStart;
  });
  const scheduled=relevant.filter(card=>card.sources.some(source=>(Number((source.note||source.entry)?.createdAt||source.item?.createdAt)||0)>=weekStart)
    ||cardMetric(card,'practiceCompletions')===0||completedThisWeek(card));
  const ready=scheduled.filter(card=>card.sources.some(source=>((source.note||source.entry)?.[{read:'readingQuestions',write:'practiceQuestions',speak:'speakingQuestions'}[purpose]]||[]).some(question=>purpose!=='speak'||isSpeakingQuestion(question))));
  return {total:scheduled.length,ready:ready.length,completed:scheduled.filter(completedThisWeek).length};
}

export function eligibleCards(cards,{purpose,source='all',mode='all'}={}){
  const pool=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes(purpose)&&
    (source==='all'||card.sources.some(item=>(item.item?.category||'academic')===source))&&
    (mode==='new'?cardMetric(card,'practiceCompletions')===0:mode==='review'?cardMetric(card,'practiceCompletions')>0:true));
  return mode==='review'?pool.sort((a,b)=>cardLastStudiedAt(a)-cardLastStudiedAt(b)):pool;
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
