export function recognitionTranscript(base,results){
  const final=[String(base||'').trim()],interim=[];
  for(let index=0;index<(results?.length||0);index++){
    const result=results[index],text=String(result?.[0]?.transcript||'').trim();
    if(!text)continue;
    (result.isFinal?final:interim).push(text);
  }
  const finalText=final.filter(Boolean).join(' ');
  return {finalText,displayText:[finalText,...interim].filter(Boolean).join(' ')};
}
