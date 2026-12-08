export function splitParagraphSentences(text){
  const source=String(text||'').trim();
  if(!source)return [];
  const sentences=source.match(/[^.!?。！？]+(?:[.!?。！？]+(?=\s|$)|$)/g)?.map(part=>part.trim()).filter(Boolean)||[];
  return sentences.length?sentences:[source];
}

export function paragraphSentencePairs(korean,english){
  const prompts=splitParagraphSentences(korean),references=splitParagraphSentences(english);
  if(prompts.length!==references.length)return [{korean:String(korean||'').trim(),english:String(english||'').trim(),combined:true}];
  return prompts.map((text,index)=>({korean:text,english:references[index],combined:false}));
}

export function normalizedWritingAnswer(text){
  return String(text||'').toLocaleLowerCase('en').replace(/[’]/g,"'").replace(/[^a-z0-9'\s]/g,'').replace(/\s+/g,' ').trim();
}

export function gradeParagraphSentences(pairs,answers,alreadyCorrect=[]){
  const correct=new Set(alreadyCorrect),wrong=[],missing=[];
  pairs.forEach((pair,index)=>{
    if(correct.has(index))return;
    if(!String(answers[index]||'').trim()){missing.push(index);return}
    if(normalizedWritingAnswer(answers[index])===normalizedWritingAnswer(pair.english))correct.add(index);
    else wrong.push(index);
  });
  return {correctIndices:[...correct].sort((a,b)=>a-b),wrongIndices:wrong,missingIndices:missing};
}

export function paragraphRetryText(pairs,correctAnswers,correctIndices){
  const correct=new Set(correctIndices);
  return pairs.map((pair,index)=>correct.has(index)?correctAnswers[index]||pair.english:'________.').join(' ');
}
