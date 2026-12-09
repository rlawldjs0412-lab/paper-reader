const wordPattern=/[A-Za-z0-9]+(?:['’\-][A-Za-z0-9]+)*/g;

export function paragraphWordParts(text){
  const source=String(text||''),slots=[];let cursor=0;
  for(const match of source.matchAll(wordPattern)){
    slots.push({before:source.slice(cursor,match.index),word:match[0]});
    cursor=match.index+match[0].length;
  }
  return {slots,after:source.slice(cursor)};
}

export function gradeParagraphWords(slots,answers,alreadyCorrect=[]){
  const normalize=value=>String(value||'').trim().replace(/[’]/g,"'").replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g,'').toLocaleLowerCase('en');
  const correct=new Set(alreadyCorrect),wrong=[],missing=[];
  slots.forEach((slot,index)=>{
    if(correct.has(index))return;
    const answer=normalize(answers[index]);
    if(!answer){missing.push(index);return}
    if(answer===normalize(slot.word))correct.add(index);
    else wrong.push(index);
  });
  return {correctIndices:[...correct].sort((a,b)=>a-b),wrongIndices:wrong,missingIndices:missing};
}
