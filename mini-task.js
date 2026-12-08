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

export function weeklyMiniCoverage(cards,tasks,purpose,now=Date.now()){
  const weekStart=koreaWeekStart(now),completedAt=new Map();
  for(const task of tasks){
    if(task.purpose!==purpose)continue;
    const latest=Math.max(0,...(task.attempts||[]).map(attempt=>Number(attempt.at)||0));
    if(!latest)continue;
    for(const id of task.cardIds||task.cards?.map(card=>card.id)||[])completedAt.set(id,Math.max(completedAt.get(id)||0,latest));
  }
  const relevant=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes(purpose)&&cardAddedAt(card)<weekStart);
  const pendingIds=new Set(),carryoverIds=new Set(),unpracticedIds=new Set();let practiced=0,covered=0;
  for(const card of relevant){
    const addedAt=cardAddedAt(card);
    if(cardMetric(card,'practiceCompletions')>0)practiced++;else unpracticedIds.add(card.id);
    const done=[card.id,...(card.legacyIds||[])].some(id=>(completedAt.get(id)||0)>=addedAt&&(completedAt.get(id)||0)>0);
    if(done)covered++;
    else {pendingIds.add(card.id);carryoverIds.add(card.id)}
  }
  return {weekStart,total:relevant.length,practiced,covered,remaining:pendingIds.size,pendingIds,carryoverIds,unpracticedIds,relevantIds:new Set(relevant.map(card=>card.id)),readyForMini:practiced===relevant.length&&relevant.length>0};
}

export function weeklyPracticeProgress(cards,purpose,now=Date.now()){
  const weekStart=koreaWeekStart(now);
  const relevant=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes(purpose));
  const completedThisWeek=card=>card.sources.some(source=>{
    const entry=source.note||source.entry;
    if((Number(entry?.practiceCompletions)||0)<1)return false;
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

export function parseMiniPassage(text){
  const source=String(text||''),evidenceRanges=[];
  let paragraph='',cursor=0;
  for(const match of source.matchAll(/\[\[([\s\S]*?)\]\]/g)){
    if(!match[1].trim())return null;
    paragraph+=source.slice(cursor,match.index);
    const start=paragraph.length;paragraph+=match[1];
    evidenceRanges.push({start,end:paragraph.length});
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
    return passage?{title:parts[0],...passage,questions}:null;
  }
  if(purpose==='write'&&parts.length===3&&parts.every(Boolean))return {title:parts[0],korean:parts[1],english:parts[2]};
  if(purpose==='speak'&&[2,3].includes(parts.length)&&parts.every(Boolean))return {title:parts[0],prompt:parts[1],guide:parts[2]||''};
  return null;
}
