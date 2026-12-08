export function createWordMemorySession(cards,mode='new',at=Date.now(),id=crypto.randomUUID()){
  return {id,mode,cardIds:[...new Set(cards.filter(card=>card.type==='words').map(card=>card.id))],results:{},updatedAt:at};
}

export function wordMemoryStatus(session,cardId){
  return session?.results?.[cardId]?.status||'pending';
}

export const wordMemoryActive=session=>Boolean(session?.cardIds?.length&&!session.completedAt);

export function completeWordMemorySession(session,at=Date.now()){
  return {...session,cardIds:[],results:{},completedAt:at,updatedAt:at};
}

export function wordAnswerMatches(answer,word){
  const normalized=value=>String(value||'').normalize('NFKC').toLocaleLowerCase('en').replace(/[’‘]/g,"'").trim().replace(/\s+/g,' ');
  return Boolean(normalized(answer))&&normalized(answer)===normalized(word);
}

export function updateWordMemory(session,cardId,status,at=Date.now()){
  if(!session?.cardIds?.includes(cardId)||!['pending','wrong','done'].includes(status))return session;
  const previous=session.results?.[cardId];
  return {...session,results:{...session.results,[cardId]:{status,hadMistake:status==='wrong'||Boolean(previous?.hadMistake),updatedAt:at}},updatedAt:at};
}

export function gradeWordMemoryRound(session,mastery,cards,answers,at=Date.now()){
  let nextSession=session,nextMastery=mastery;
  for(const card of cards){
    if(wordMemoryStatus(nextSession,card.id)!=='pending')continue;
    const correct=wordAnswerMatches(answers[card.id],card.form);
    nextSession=updateWordMemory(nextSession,card.id,correct?'done':'wrong',at);
    nextMastery=correct?updateWordMastery(nextMastery,nextSession,card.id,at):{...nextMastery,[card.id]:{color:'yellow',updatedAt:at}};
  }
  return {session:nextSession,mastery:nextMastery};
}

export function retryWrongWordRound(session,at=Date.now(),random=Math.random,visibleOrder=session?.cardIds||[]){
  let next=session;
  for(const id of session?.cardIds||[])if(wordMemoryStatus(next,id)==='wrong')next=updateWordMemory(next,id,'pending',at);
  const wrong=new Set((session?.cardIds||[]).filter(id=>wordMemoryStatus(session,id)==='wrong'));
  const previous=[...visibleOrder.filter(id=>wrong.has(id)),...session.cardIds.filter(id=>wrong.has(id)&&!visibleOrder.includes(id))];
  const shuffled=[...previous];
  for(let i=shuffled.length-1;i>0;i--){
    const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));
    [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
  }
  if(shuffled.length>1&&shuffled.every((id,index)=>id===previous[index]))shuffled.push(shuffled.shift());
  return {...next,roundOrder:shuffled,updatedAt:at};
}

export const wordMasteryColor=(mastery,cardId)=>mastery?.[cardId]?.color||'unseen';

export function wordMemoryCandidates(cards,mode,mastery){
  return cards.filter(card=>card.type==='words'&&(mode==='new'?!mastery?.[card.id]:wordMasteryColor(mastery,card.id)===mode));
}

export function updateWordMastery(mastery,session,cardId,at=Date.now()){
  const result=session?.results?.[cardId];
  if(result?.status!=='done')return mastery;
  return {...mastery,[cardId]:{color:result.hadMistake?'yellow':'green',updatedAt:at}};
}

export function mergeWordMastery(remote={},local={}){
  const merged={...remote};
  for(const [id,entry] of Object.entries(local||{}))if(!merged[id]||(entry.updatedAt||0)>=(merged[id].updatedAt||0))merged[id]=entry;
  return merged;
}

export function restoreWrongWordColors(mastery={},session){
  const restored={...mastery};
  for(const [id,result] of Object.entries(session?.results||{})){
    if(result.hadMistake&&(!restored[id]||(result.updatedAt||0)>(restored[id].updatedAt||0)))restored[id]={color:'yellow',updatedAt:result.updatedAt||session.updatedAt||0};
  }
  return restored;
}

export function mergeWordMemory(remote,local){
  if(!remote?.id)return local||null;
  if(!local?.id)return remote;
  if(remote.id!==local.id)return (local.updatedAt||0)>=(remote.updatedAt||0)?local:remote;
  if(remote.completedAt||local.completedAt)return (local.completedAt||0)>=(remote.completedAt||0)?local:remote;
  const results={...remote.results};
  for(const [id,entry] of Object.entries(local.results||{})){
    if(!results[id]||(entry.updatedAt||0)>=(results[id].updatedAt||0))results[id]=entry;
  }
  const latest=(local.updatedAt||0)>=(remote.updatedAt||0)?local:remote;
  return {...latest,results,updatedAt:Math.max(remote.updatedAt||0,local.updatedAt||0)};
}
