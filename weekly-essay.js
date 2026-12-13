import {koreaWeekStart} from './mini-task.js';

export const ESSAY_DOMAINS=['Education','Technology','Environment','Health','Work','Society','Cities','Economy','Media','Government'];
export const DEFAULT_ESSAY_TOPICS=[];
export function essayTopicsWithChanges(changes=[]){return changes.filter(topic=>!topic.deletedAt&&!topic.id?.startsWith('seed:'))}
export function essayTopicDomains(topic){return [...new Set((Array.isArray(topic.domains)?topic.domains:[topic.domain]).filter(Boolean))]}
export function parseEssayTopics(text){
  const topics=[],errors=[];
  String(text||'').split(/\r?\n/).forEach((line,index)=>{
    if(!line.trim())return;
    const parts=line.trim().replace(/^\d+[.)]\s*/,'').split('|');
    if(parts.length!==2||!parts[1].trim()){errors.push(`${index+1}행: 주제 | 문제 형식으로 적어 주세요.`);return}
    const names=parts[0].split(/[,，]/).map(value=>value.trim()).filter(Boolean);
    const domains=[...new Map(names.map(name=>{const value=ESSAY_DOMAINS.find(item=>item.toLowerCase()===name.toLowerCase())||name;return [value.toLowerCase(),value]})).values()];
    if(!domains.length){errors.push(`${index+1}행: 주제 태그를 적어 주세요.`);return}
    topics.push({domains,prompt:parts[1].trim()});
  });
  if(!topics.length&&!errors.length)errors.push('주제를 한 줄 이상 입력해 주세요.');
  return {topics,errors};
}

export function weeklyEssayCandidates(cards,tasks,now=Date.now()){
  const weekStart=koreaWeekStart(now);
  const practiced=new Set(tasks.filter(task=>task.purpose==='write'&&!task.deletedAt&&(task.attempts||[]).length>0)
    .flatMap(task=>task.cardIds||task.cards?.map(card=>card.id)||[]));
  const used=new Set(tasks.filter(task=>task.kind==='weekly-essay'&&task.completedAt&&!task.deletedAt)
    .flatMap(task=>task.cardIds||[]));
  const eligible=cards.filter(card=>card.type!=='words'&&card.sources?.length
    &&[card.id,...(card.legacyIds||[])].some(id=>practiced.has(id)));
  const addedAt=card=>{
    const dates=card.sources.map(source=>Number((source.note||source.entry)?.createdAt||source.item?.createdAt)||0).filter(Boolean);
    return dates.length?Math.min(...dates):0;
  };
  const fresh=[],carryover=[],repeated=[];
  for(const card of eligible){
    if([card.id,...(card.legacyIds||[])].some(id=>used.has(id))){repeated.push(card);continue}
    if(addedAt(card)>=weekStart)fresh.push(card);
    else carryover.push(card);
  }
  return {weekStart,fresh,carryover,repeated};
}

export function pickWeeklyEssayCards(candidates,limit=30,random=Math.random){
  const shuffle=items=>{const copy=[...items];for(let i=copy.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]]}return copy};
  const fresh=shuffle(candidates.fresh),carryover=shuffle(candidates.carryover),repeated=shuffle(candidates.repeated||[]),picked=[];
  while(picked.length<limit&&(fresh.length||carryover.length)){
    if(fresh.length)picked.push(fresh.pop());
    if(picked.length<limit&&carryover.length) picked.push(carryover.pop());
  }
  while(picked.length<limit&&repeated.length)picked.push(repeated.pop());
  return picked;
}

export function expressionUsedInEssay(form,essay){
  if(/[+]|\b(?:A|B)\b/.test(form))return false;
  const normalize=value=>String(value||'').toLocaleLowerCase('en').replace(/[^a-z0-9\s'-]/g,' ').replace(/\s+/g,' ').trim();
  const phrase=normalize(form),text=normalize(essay);
  return phrase.length>=4&&(' '+text+' ').includes(' '+phrase+' ');
}
