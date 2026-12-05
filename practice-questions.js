export const practiceKey=value=>String(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');

// One question per line: saved form | English sentence | Korean translation.
// Tabs work too, so rows copied from a spreadsheet can be pasted unchanged.
export function parsePracticeQuestions(text){
  const rows=[],errors=[];
  const lines=String(text||'').split(/\r?\n/);
  for(let index=0;index<lines.length;index++){
    const line=lines[index];if(!line.trim())continue;
    if(!line.includes('|')&&!line.includes('\t')){
      const block=lines.slice(index,index+3).map(part=>part.trim());
      if(block.length===3&&block.every(Boolean)){
        rows.push({line:index+1,form:block[0],english:block[1],korean:block[2]});index+=2;continue;
      }
    }
    const separator=line.includes('\t')?'\t':'|';
    const parts=line.split(separator).map(part=>part.trim());
    if(parts.length!==3||parts.some(part=>!part)){
      errors.push(`${index+1}행: 표현 형태 | 영어 문장 | 한국어 번역을 모두 적어주세요.`);
      continue;
    }
    rows.push({line:index+1,form:parts[0],english:parts[1],korean:parts[2]});
  }
  if(!rows.length&&!errors.length)errors.push('붙여넣을 문제가 없어요.');
  return {rows,errors};
}

export function matchPracticeQuestions(rows,cards,preferredCategory){
  const byKey=new Map();
  for(const card of cards){
    for(const form of new Set([card.form,...(card.forms||[])])){
      const key=practiceKey(form);
      if(!byKey.has(key))byKey.set(key,[]);
      if(!byKey.get(key).includes(card))byKey.get(key).push(card);
    }
  }
  const matches=[],errors=[];
  for(const row of rows){
    const candidates=byKey.get(practiceKey(row.form))||[];
    const preferred=candidates.filter(card=>card.category===preferredCategory);
    const found=preferred.length===1?preferred:candidates;
    if(found.length!==1){errors.push(`${row.line}행: “${row.form}” ${found.length?'여러 파트에 같은 형태의 카드가 있어요. 해당 파트에서 다시 시도해 주세요.':'모든 파트의 저장된 카드에서 찾지 못했어요. 먼저 카드를 저장했는지 확인해 주세요.'}`);continue}
    matches.push({...row,card:found[0]});
  }
  return {matches,errors};
}

export function shufflePracticeQuestions(items,random=Math.random){
  const shuffled=[...items];
  for(let i=shuffled.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
  }
  return shuffled;
}

export function advancePracticeQueue(queue,correct){
  return correct?queue.slice(1):[...queue.slice(1),queue[0]];
}
