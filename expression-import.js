import {parsePurposeTags} from './purpose-tags.js';

export const studyEntryType=entry=>entry.kind==='memo'||entry.kind==='revision'?null:entry.kind==='sentence'||entry.kind==='mimic'?'sentences'
  :entry.kind==='word'||entry.kind==='expression'&&entry.studyType!=='expression'&&/^[\p{L}-]+$/u.test(entry.quote||'')?'words':'expressions';

export const isSingleWord=value=>/^[\p{L}]+(?:[-’'][\p{L}]+)*$/u.test(String(value||'').trim());

export function parseExpressionImport(text){
  const rows=[],errors=[];
  String(text||'').split(/\r?\n/).forEach((line,index)=>{
    if(!line.trim())return;
    const parts=line.split(line.includes('|')?'|':'\t').map(part=>part.trim());
    const kind=({단어:'word',표현:'expression',문장:'sentence',word:'word',expression:'expression',sentence:'sentence'})[parts[0]?.toLowerCase()];
    if(!kind){errors.push(`${index+1}행: 첫 칸에 단어, 표현, 문장 중 하나를 적어 주세요.`);return}
    if((kind==='word'&&parts.length!==5)||(kind!=='word'&&![5,6,7].includes(parts.length))||parts.slice(0,5).some(part=>!part)){errors.push(`${index+1}행: ${kind==='word'?'단어 | 본문형 | 포함된 문장 | 원형 | 뜻':'표현·문장 | 하이라이트될 부분 | 포함된 문장 | 형태 | 뜻 | 학습 태그 | 영어 뜻풀이'} 순서로 적어 주세요.`);return}
    const [,quote,original,form,meaning,tags='',englishDefinition='']=parts;
    const purposes=kind==='word'?[]:parsePurposeTags(tags);
    if(purposes===null){errors.push(`${index+1}행: 학습 태그는 to read, to write, to speak를 쉼표로 구분해 적어 주세요.`);return}
    if(kind==='word'&&!isSingleWord(quote)){errors.push(`${index+1}행: 본문형 칸에는 단어 하나만 적어 주세요.`);return}
    if(kind==='word'&&!isSingleWord(form)){errors.push(`${index+1}행: 원형 칸에는 단어 하나만 적어 주세요.`);return}
    rows.push({line:index+1,kind,quote,original,form,meaning,...(kind==='word'?{}:{purposes:tags?purposes:undefined,englishDefinition})});
  });
  if(!rows.length&&!errors.length)errors.push('붙여넣을 항목을 적어 주세요.');
  return {rows,errors};
}

const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function findMatches(text,query){
  const pattern=query.trim().split(/\s+/).map(escape).join('\\s+');
  return [...text.matchAll(new RegExp(pattern,'giu'))];
}
export function locateExpressionImport(rows,body,view='annotated',existing=[]){
  const located=[],errors=[],seen=new Set();
  for(const row of rows){
    const originals=findMatches(body,row.original);
    if(originals.length!==1){errors.push(`${row.line}행: 원문이 현재 ${view==='clean'?'수정본':'본문'}에 ${originals.length?`${originals.length}곳 있어 위치를 구분할 수 없어요`:'없어요'}.`);continue}
    const original=originals[0],text=original[0],targets=findMatches(text,row.quote);
    if(targets.length!==1){errors.push(`${row.line}행: 저장할 말이 원문 안에 ${targets.length?`${targets.length}번 있어 위치를 구분할 수 없어요`:'없어요'}.`);continue}
    const start=original.index+targets[0].index,end=start+targets[0][0].length;
    const key=[row.kind,view,start,end,row.form.toLocaleLowerCase('en')].join('|');
    if(seen.has(key)||existing.some(entry=>entry.kind===row.kind&&(entry.view||'annotated')===view&&entry.start===start&&entry.end===end&&(entry.form||entry.quote).toLocaleLowerCase('en')===row.form.toLocaleLowerCase('en'))){
      errors.push(`${row.line}행: 이 위치에 같은 형태가 이미 저장되어 있어요.`);continue;
    }
    seen.add(key);
    located.push({...row,start,end,quote:body.slice(start,end),context:text,view});
  }
  return {located,errors};
}
