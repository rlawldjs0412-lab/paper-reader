import {cardMetric,cardLastStudiedAt} from './study-sort.js';
import {cardPurposes} from './purpose-tags.js';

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
