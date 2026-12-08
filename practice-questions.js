import {cardMetric,cardLastStudiedAt} from './study-sort.js';
import {cardPurposes,PURPOSE_LABELS} from './purpose-tags.js';

export const practiceKey=value=>String(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');

export function groupCollectionCards(cards,normalize=practiceKey){
  const groups=new Map();
  const priority={words:0,expressions:1,sentences:2};
  for(const card of [...cards].sort((a,b)=>(priority[a.type]??3)-(priority[b.type]??3))){
    const formKey=normalize(card.form),key=(card.type==='words'?'words':'study')+'|'+formKey;
    const oldId='global:'+card.type+'|'+formKey;
    const previous=groups.get(key);
    if(previous){
      previous.sources.push(...card.sources);
      previous.forms.push(...(card.forms||[card.form]));
      previous.legacyIds.push(card.id,oldId);
    }else groups.set(key,{...card,id:oldId,sources:[...card.sources],forms:[...(card.forms||[card.form])],legacyIds:[card.id]});
  }
  return [...groups.values()];
}

export function parseReadingQuestions(text){
  const rows=[],errors=[];
  String(text||'').split(/\r?\n/).forEach((line,index)=>{
    if(!line.trim())return;
    const parts=line.split(line.includes('\t')?'\t':'|').map(part=>part.trim());
    if(parts.length!==6||parts.some(part=>!part)){
      errors.push(`${index+1}행: 표현 형태 | [[밑줄 부분]]이 있는 영어 문장 | 같은 뜻의 문장 | 오답1 | 오답2 | 오답3 순서로 적어 주세요.`);return;
    }
    const marked=[...parts[1].matchAll(/\[\[([^\[\]]+)\]\]/g)];
    if(marked.length!==1){errors.push(`${index+1}행: 영어 문장에서 밑줄 칠 부분을 [[ ]]로 한 번 표시해 주세요.`);return}
    if(new Set(parts.slice(2).map(practiceKey)).size!==4){errors.push(`${index+1}행: 정답과 오답 문장 4개가 서로 달라야 해요.`);return}
    rows.push({line:index+1,form:parts[0],sentence:parts[1].replace(/\[\[|\]\]/g,''),highlight:marked[0][1],answer:parts[2],options:parts.slice(2)});
  });
  if(!rows.length&&!errors.length)errors.push('붙여넣을 문제가 없어요.');
  return {rows,errors};
}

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

export function parseTaggedQuestions(text){
  const rows=[],errors=[];
  String(text||'').split(/\r?\n/).forEach((line,index)=>{
    if(!line.trim())return;
    const parts=line.split(line.includes('\t')?'\t':'|').map(part=>part.trim());
    const purpose={'to read':'read','to write':'write','to speak':'speak'}[parts[0]?.toLowerCase()];
    if(!purpose){errors.push(`${index+1}행: 첫 칸에 to read, to write, to speak 중 하나를 적어 주세요.`);return}
    if(purpose==='speak'){
      if(parts.length!==5||parts.some(part=>!part))errors.push(`${index+1}행: to speak | 표현 형태 | 영어 질문 | 영어 모범 답안 | 한국어 답변 방향 순서로 적어 주세요.`);
      else{
        const newOrder=/[A-Za-z]/.test(parts[3])&&/[가-힣]/.test(parts[4]);
        const oldOrder=/[가-힣]/.test(parts[3])&&/[A-Za-z]/.test(parts[4]);
        if(!/[A-Za-z]/.test(parts[2])||!newOrder&&!oldOrder)errors.push(`${index+1}행: 영어 질문과 영어 모범 답안 다음에 한국어 답변 방향을 적어 주세요.`);
        else rows.push({line:index+1,purpose,form:parts[1],question:parts[2],answer:parts[newOrder?3:4],guidance:parts[newOrder?4:3]});
      }
      return;
    }
    const parsed=purpose==='read'?parseReadingQuestions(parts.slice(1).join(' | ')):parsePracticeQuestions(parts.slice(1).join(' | '));
    if(parsed.errors.length)errors.push(...parsed.errors.map(error=>`${index+1}행: ${error.replace(/^\d+행:\s*/,'')}`));
    else rows.push({...parsed.rows[0],line:index+1,purpose});
  });
  if(!rows.length&&!errors.length)errors.push('붙여넣을 문제가 없어요.');
  return {rows,errors};
}

export function matchPracticeQuestions(rows,cards,preferredCategory,{purpose}={}){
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
    const sameForm=byKey.get(practiceKey(row.form))||[];
    const candidates=purpose?sameForm.filter(card=>cardPurposes(card).includes(purpose)):sameForm;
    if(purpose&&sameForm.length&&!candidates.length){errors.push(`${row.line}행: “${row.form}” ${PURPOSE_LABELS[purpose]} 태그가 없는 카드예요.`);continue}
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

export function pickRandomCards(cards,count,random=Math.random){
  const unique=[...new Map(cards.map(card=>[card.id,card])).values()];
  const amount=Number(count);
  if(!Number.isInteger(amount)||amount<1)return [];
  return shufflePracticeQuestions(unique,random).slice(0,Math.min(amount,unique.length));
}

export function compositionCardPool(cards,{categories=[],mode='all'}={}){
  const selectedCategories=new Set(categories);
  const unique=[...new Map(cards.map(card=>[card.id,card])).values()];
  const pool=unique.filter(card=>(!selectedCategories.size||selectedCategories.has(card.category))&&
    (mode==='new'?cardMetric(card,'practiceCompletions')===0:mode==='review'?cardMetric(card,'practiceCompletions')>0:true));
  return mode==='review'?pool.sort((a,b)=>cardLastStudiedAt(a)-cardLastStudiedAt(b)||String(a.form||a.id).localeCompare(String(b.form||b.id),'en')):pool;
}

export function pickCompositionCards(cards,count,filters={},random=Math.random){
  const pool=compositionCardPool(cards,filters),amount=Number(count);
  if(!Number.isInteger(amount)||amount<1)return [];
  const selectedCount=Math.min(amount,pool.length);
  return filters.mode==='review'?pool.slice(0,selectedCount):shufflePracticeQuestions(pool,random).slice(0,selectedCount);
}

export function validateCompositionTask({mode,cards,english,korean}){
  if(!['sentence','paragraph'].includes(mode))return '한 문장 또는 한 문단을 선택해 주세요.';
  if(!cards?.length)return '활용할 카드를 하나 이상 선택해 주세요.';
  if(!String(english||'').trim()||!String(korean||'').trim())return '영어와 한국어 버전을 모두 적어 주세요.';
  return '';
}

export function restorePracticeQueue(draft,cards){
  const byId=new Map(cards.flatMap(card=>[card.id,...(card.legacyIds||[])].map(id=>[id,card])));
  const queue=(draft?.queue||[]).map(({cardId,questionId})=>{
    const card=byId.get(cardId);
    const question=card?.sources?.flatMap(source=>(source.note||source.entry).practiceQuestions||[]).find(item=>item.id===questionId);
    return card&&question?{card,question}:null;
  }).filter(Boolean);
  const sessionCards=(draft?.cardIds||[]).map(id=>byId.get(id)).filter(Boolean);
  return {queue,sessionCards};
}

export function unfinishedPassages(materials){
  return materials.filter(item=>item.category==='news'&&!item.deletedAt&&item.questionGroups?.some(group=>
    !group.submitted&&Object.values(group.responses||{}).some(answer=>Array.isArray(answer)?answer.length:String(answer||'').trim())
  )).sort((a,b)=>b.updatedAt-a.updatedAt);
}

export function passageStudyStatus(passage){
  const groups=passage.questionGroups||[];
  const entries=groups.length?groups.flatMap(group=>(group.items||[]).map(item=>({group,item}))):(passage.questions||[]).map(item=>({group:{responses:{}},item}));
  const width=item=>Math.max(1,(Number(item.numberEnd)||Number(item.number)||1)-(Number(item.number)||1)+1);
  const total=entries.reduce((count,{item})=>count+width(item),0);
  const answered=entries.filter(({group,item})=>{
    const value=group.responses?.[item.id]??item.response;
    return Array.isArray(value)?value.length>0:Boolean(String(value||'').trim());
  }).reduce((count,{item})=>count+width(item),0);
  const graded=total>0&&groups.length>0&&groups.every(group=>group.submitted);
  return {total,answered,graded,
    label:!total?'문제 없음':graded?'채점 완료':`${answered}/${total}문제 풂`,
    action:!total?'이 지문의 IELTS 문제 추가':graded?'결과 보기':answered?'이어 풀기':'문제 풀기',
    mode:!total?'paste':graded?'summary':'solve'};
}

export function advancePracticeQueue(queue,correct){
  return correct?queue.slice(1):[...queue.slice(1),queue[0]];
}
