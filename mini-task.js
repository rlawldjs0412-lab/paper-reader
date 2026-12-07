import {cardMetric,cardLastStudiedAt} from './study-sort.js';
import {cardPurposes} from './purpose-tags.js';

const KOREA_OFFSET=9*60*60*1000;
// Weekly tracking starts with the week this feature was introduced; older cards have no prior mini-task obligation.
export const MINI_COVERAGE_START=Date.UTC(2026,11,6,15);
export function koreaWeekStart(now=Date.now()){
  const local=new Date(now+KOREA_OFFSET);
  const daysFromMonday=(local.getUTCDay()+6)%7;
  return Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()-daysFromMonday)-KOREA_OFFSET;
}

export function weeklyMiniCoverage(cards,tasks,purpose,now=Date.now(),trackingStart=MINI_COVERAGE_START){
  const weekStart=koreaWeekStart(now),completedAt=new Map();
  for(const task of tasks){
    if(task.purpose!==purpose)continue;
    const latest=Math.max(0,...(task.attempts||[]).map(attempt=>Number(attempt.at)||0));
    if(!latest)continue;
    for(const id of task.cardIds||task.cards?.map(card=>card.id)||[])completedAt.set(id,Math.max(completedAt.get(id)||0,latest));
  }
  const relevant=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes(purpose));
  const pendingIds=new Set();let addedThisWeek=0,coveredThisWeek=0,carryover=0;
  for(const card of relevant){
    const dates=card.sources.map(source=>Number((source.note||source.entry)?.createdAt||source.item?.createdAt)||0).filter(Boolean);
    const addedAt=dates.length?Math.min(...dates):0;
    if(addedAt<trackingStart)continue;
    const done=[card.id,...(card.legacyIds||[])].some(id=>(completedAt.get(id)||0)>=addedAt&&(completedAt.get(id)||0)>0);
    if(addedAt>=weekStart){addedThisWeek++;if(done)coveredThisWeek++}
    if(!done){pendingIds.add(card.id);if(addedAt<weekStart)carryover++}
  }
  return {weekStart,addedThisWeek,coveredThisWeek,carryover,remaining:pendingIds.size,pendingIds};
}

export function eligibleCards(cards,{purpose,source='all',mode='all'}={}){
  const pool=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes(purpose)&&
    (source==='all'||card.sources.some(item=>(item.item?.category||'academic')===source))&&
    (mode==='new'?cardMetric(card,'practiceCompletions')===0:mode==='review'?cardMetric(card,'practiceCompletions')>0:true));
  return mode==='review'?pool.sort((a,b)=>cardLastStudiedAt(a)-cardLastStudiedAt(b)):pool;
}

export function parseMiniTask(text,purpose){
  const parts=String(text||'').trim().split(/\s*\|\s*/).map(part=>part.trim());
  if(purpose==='read'&&parts.length===8&&parts.every(Boolean))return {title:parts[0],paragraph:parts[1],questions:[{prompt:parts[2],answer:parts[3]},{prompt:parts[4],answer:parts[5]},{prompt:parts[6],answer:parts[7]}]};
  if(purpose==='write'&&parts.length===3&&parts.every(Boolean))return {title:parts[0],korean:parts[1],english:parts[2]};
  if(purpose==='speak'&&[2,3].includes(parts.length)&&parts.every(Boolean))return {title:parts[0],prompt:parts[1],guide:parts[2]||''};
  return null;
}
