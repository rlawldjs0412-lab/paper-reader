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
    if(!normalizedWritingAnswer(answers[index])||/_{3,}/.test(answers[index])){missing.push(index);return}
    if(normalizedWritingAnswer(answers[index])===normalizedWritingAnswer(pair.english))correct.add(index);
    else wrong.push(index);
  });
  return {correctIndices:[...correct].sort((a,b)=>a-b),wrongIndices:wrong,missingIndices:missing};
}

export function sentenceRetryText(answer,reference){
  const written=String(answer||'').match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g)||[];
  const expected=String(reference||'').match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g)||[];
  if(!written.length||!expected.length)return '________'+(String(reference||'').match(/[.!?]\s*$/)?.[0]?.trim()||'.');
  const same=(a,b)=>a.toLocaleLowerCase('en').replace(/’/g,"'")===b.toLocaleLowerCase('en').replace(/’/g,"'");
  const lengths=Array.from({length:written.length+1},()=>Array(expected.length+1).fill(0));
  for(let i=written.length-1;i>=0;i--)for(let j=expected.length-1;j>=0;j--)
    lengths[i][j]=same(written[i],expected[j])?1+lengths[i+1][j+1]:Math.max(lengths[i+1][j],lengths[i][j+1]);
  const matches=[];
  for(let i=0,j=0;i<written.length&&j<expected.length;){
    if(same(written[i],expected[j])){matches.push([i,j]);i++;j++}
    else if(lengths[i+1][j]>=lengths[i][j+1])i++;
    else j++;
  }
  const parts=[];let previousWritten=-1,previousExpected=-1;
  for(const [i,j] of matches){
    if(i>previousWritten+1||j>previousExpected+1)parts.push('________');
    parts.push(written[i]);previousWritten=i;previousExpected=j;
  }
  if(previousWritten<written.length-1||previousExpected<expected.length-1)parts.push('________');
  return parts.join(' ')+(String(reference||'').match(/[.!?]\s*$/)?.[0]?.trim()||'.');
}

export function paragraphRetryText(pairs,correctAnswers,correctIndices,latestAnswers=[]){
  const correct=new Set(correctIndices);
  return pairs.map((pair,index)=>correct.has(index)?correctAnswers[index]||pair.english:sentenceRetryText(latestAnswers[index],pair.english)).join(' ');
}
