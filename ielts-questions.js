// IELTS Reading question groups are stored on each News material.
import {parseIeltsPaste} from './ielts-paste.js?v=20261201-ielts-paste';
const $=selector=>document.querySelector(selector);
const types={
  mcq:'객관식',tfng:'True / False / Not Given · Yes / No / Not Given',
  headings:'제목 연결',information:'정보 연결',people:'인물/기관 연결',endings:'문장 끝 연결',
  bank:'보기 상자형 빈칸',direct:'직접 입력형 빈칸',diagram:'도식 라벨형',short:'Short Answer'
};
export const defaultIeltsInstructions={
  mcq:'Choose the correct answer.',tfng:'Write TRUE, FALSE or NOT GIVEN.',
  headings:'Choose the correct heading for each section.',information:'Match each statement with the correct section.',
  people:'Match each statement with the correct person or organisation.',endings:'Complete each sentence with the correct ending.',
  bank:'Choose the correct word from the box for each blank.',direct:'Complete the blanks in the text.',
  diagram:'Label the diagram.',short:'Answer the questions using words from the passage.'
};
const matching=new Set(['headings','information','people','endings']);
const inline=new Set(['bank','direct']);
const uid=()=>crypto.randomUUID();
const el=(tag,text='',className='')=>{const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node};
const button=(text,action,className='')=>{const node=el('button',text,className);node.type='button';node.onclick=action;return node};
const clean=value=>String(value??'').trim();
const lines=value=>String(value??'').split(/\r?\n/).map(clean).filter(Boolean);
const accepted=value=>String(value??'').split(/\r?\n/).map(clean).filter(Boolean);
const normalize=value=>clean(value).toLocaleLowerCase('en');
const answers=value=>String(value??'').split(/[,\n]/).map(normalize).filter(Boolean);
const item=(number=0)=>({id:uid(),number,prompt:'',options:[],answer:'',alternatives:'',evidence:'',explanation:'',wordLimit:0,pickCount:1});
const group=type=>({id:uid(),type,instructions:'',variant:'tfng',options:[],reuseOptions:true,
  sections:[],template:'',layout:'sentence',diagramKind:'text',diagramText:'',diagramImage:'',
  bankEntries:[],items:[item()],responses:{},marks:{},reviewNotes:{},submitted:false});
function field(label,value,update,kind='input',placeholder=''){
  const wrapper=el('label');wrapper.append(el('span',label));
  const control=el(kind);if(kind==='input')control.type='text';
  control.value=value??'';control.placeholder=placeholder;
  control.oninput=event=>update(event.target.value);wrapper.append(control);return wrapper;
}
function select(label,choices,value,update){
  const wrapper=el('label');wrapper.append(el('span',label));const control=el('select');
  for(const [key,text] of choices)control.append(new Option(text,key));
  control.value=value;control.onchange=event=>update(event.target.value);wrapper.append(control);return wrapper;
}
function check(label,value,update){
  const wrapper=el('label','','ielts-check'),control=el('input');control.type='checkbox';
  control.checked=!!value;control.onchange=event=>update(event.target.checked);
  wrapper.append(control,el('span',label));return wrapper;
}
function number(label,value,update,min=1,max=200){
  const wrapper=field(label,value,raw=>update(Number(raw)||min));
  const control=wrapper.querySelector('input');control.type='number';control.min=min;control.max=max;return wrapper;
}
function help(text){return el('p',text,'ielts-help')}
function choicesFor(g){
  if(g.type==='tfng')return g.variant==='ynng'?['Yes','No','Not Given']:['True','False','Not Given'];
  if(g.bankEntries?.length)return g.bankEntries.map(entry=>entry.key);
  if(g.type==='information')return g.sections.map(entry=>entry.label).filter(Boolean);
  return g.options||[];
}
function templateParts(text){return String(text||'').split(/(\{\{\d+\}\})/g).filter(Boolean)}
function numbersInTemplate(text){return [...String(text||'').matchAll(/\{\{(\d+)\}\}/g)].map(match=>Number(match[1]))}
function numberText(entry,index){return entry.number?`${entry.number}${entry.numberEnd&&entry.numberEnd!==entry.number?'–'+entry.numberEnd:''}`:String(index+1)}
function itemLabel(g,index){return `${inline.has(g.type)||g.type==='diagram'?'빈칸':'문항'} ${numberText(g.items[index],index)}`}
function displayAnswer(value){return Array.isArray(value)?value.join(', '):clean(value)||'미입력'}
export function gradeIeltsAnswer(response,entry,g){
  if(!clean(entry.answer))return null;
  if(g.type==='mcq'&&Number(entry.pickCount)>1){
    const actual=(Array.isArray(response)?response:answers(response)).map(normalize).sort();
    return [entry.answer,...accepted(entry.alternatives)].some(key=>{
      const expected=answers(key).sort();
      return actual.length===expected.length&&actual.every((value,index)=>value===expected[index]);
    });
  }
  const actual=normalize(Array.isArray(response)?response[0]:response);
  if(!actual)return false;
  const choices=[entry.answer,...accepted(entry.alternatives)];
  if((g.type==='direct'||g.type==='short')&&entry.wordLimit>0&&clean(response).split(/\s+/).length>entry.wordLimit)return false;
  return choices.some(value=>normalize(value)===actual);
}
export const canGradeIelts=groups=>groups.length>0&&groups.every(group=>(group.items||[]).length>0&&(group.items||[]).every(entry=>Boolean(clean(entry.answer))));
export function parseIeltsAnswerPaste(text,groups){
  const targets=new Map();
  for(const g of groups)for(const entry of g.items||[]){
    const first=Number(entry.number),last=Number(entry.numberEnd)||first;
    targets.set(first===last?String(first):`${first}-${last}`,{g,entry});
  }
  const rows=[],errors=[],seen=new Set();
  String(text||'').split(/\r?\n/).forEach((raw,index)=>{
    if(!raw.trim())return;
    const parts=raw.includes('|')?raw.split('|').map(clean):null;
    if(parts&&(parts.length<2||parts.length>4)){errors.push(`${index+1}행: '번호 | 정답 | 근거 | 해설' 순서로 적어 주세요.`);return}
    const match=parts?parts[0].match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/):raw.match(/^\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*[,，]\s*(.*?)\s*$/);
    if(!match){errors.push(`${index+1}행: '번호 | 정답 | 근거 | 해설' 또는 '번호, 정답' 형식으로 입력해 주세요.`);return}
    const first=Number(match[1]),last=match[2]?Number(match[2]):first;
    const key=first===last?String(first):`${first}-${last}`;
    if(seen.has(key)){errors.push(`${index+1}행: ${key}번이 중복됐어요.`);return}
    seen.add(key);
    const target=targets.get(key);
    if(!target){errors.push(`${index+1}행: ${key}번 문제를 찾을 수 없어요.`);return}
    const answer=parts?parts[1]:clean(match[3]);
    if(!answer){errors.push(`${index+1}행: ${key}번 정답이 비어 있어요.`);return}
    const {g,entry}=target;
    if(g.type==='mcq'){
      const options=entry.options?.length?entry.options:g.options.map((value,i)=>({key:String.fromCharCode(65+i),text:value}));
      const letters=answers(answer);
      if(letters.length!==Number(entry.pickCount||1)||letters.some(letter=>!options.some(option=>normalize(option.key)===letter))){
        errors.push(`${index+1}행: ${key}번의 보기 문자와 선택 개수를 확인해 주세요.`);return;
      }
    }else if(g.type==='tfng'){
      if(!choicesFor(g).some(choice=>normalize(choice)===normalize(answer))){errors.push(`${index+1}행: ${key}번의 판단 유형을 확인해 주세요.`);return}
    }else if(matching.has(g.type)||g.type==='bank'){
      if(!choicesFor(g).some(choice=>normalize(choice)===normalize(answer))){errors.push(`${index+1}행: ${key}번의 공유 보기를 확인해 주세요.`);return}
    }
    rows.push({g,entry,key,answer,evidence:parts?.length>2?parts[2].replace(/\s+\/\s+/g,'\n'):null,explanation:parts?.length>3?parts[3]:null});
  });
  if(!rows.length&&!errors.length)errors.push('붙여넣을 정답을 입력해 주세요.');
  return {rows,errors};
}
export function locateIeltsEvidence(body,evidence){
  const matches=[],unmatched=[];
  for(const sentence of lines(evidence)){
    const pattern=sentence.split(/\s+/).map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s+');
    const found=[...String(body||'').matchAll(new RegExp(pattern,'giu'))];
    if(found.length===1)matches.push({quote:found[0][0],start:found[0].index,end:found[0].index+found[0][0].length});
    else unmatched.push({sentence,count:found.length});
  }
  return {matches,unmatched};
}
export function applyIeltsAnswerRows(news,rows){
  let located=0,unmatched=0;
  for(const {g,entry,answer,evidence,explanation} of rows){
    entry.answer=answer;
    if(evidence!==null){
      entry.evidence=evidence;
      news.evidenceMarks??=[];
      news.evidenceMarks=news.evidenceMarks.filter(mark=>mark.questionId!==entry.id||mark.phase!=='corrected'&&mark.source!=='answer-paste');
      const found=locateIeltsEvidence(news.body,evidence);
      located+=found.matches.length;unmatched+=found.unmatched.length;
      for(const match of found.matches){
        const existing=news.evidenceMarks.find(mark=>mark.questionId===entry.id&&mark.start===match.start&&mark.end===match.end);
        if(existing)existing.phase='corrected';
        else news.evidenceMarks.push({...match,id:uid(),groupId:g.id,questionId:entry.id,questionNumber:Number(entry.number),questionOffset:0,phase:'corrected',source:'answer-paste',memo:'',createdAt:Date.now()});
      }
    }
    if(explanation!==null)entry.explanation=explanation;
    g.gradeOverrides??={};delete g.gradeOverrides[entry.id];
  }
  return {located,unmatched};
}
function effectiveGrade(g,entry){
  const override=g.gradeOverrides?.[entry.id];
  if(override==='correct')return true;
  if(override==='incorrect')return false;
  if(override==='ungraded')return null;
  return gradeIeltsAnswer(g.responses?.[entry.id],entry,g);
}
function renderInline(container,g,createInput){
  const append=(target,text)=>{
    for(const part of templateParts(text)){
      const match=part.match(/^\{\{(\d+)\}\}$/);
      if(match){
        const number=Number(match[1]),index=g.items.findIndex(entry=>entry.number===number);
        const resolved=index>=0?index:number-1,entry=g.items[resolved];
        if(entry)target.append(createInput(entry,resolved));else target.append(el('span',part));
      }else target.append(document.createTextNode(part));
    }
  };
  if(g.layout==='table'){
    const table=el('table','','ielts-table');
    for(const line of String(g.template||'').split('\n')){
      const row=el('tr');for(const cell of line.split('|')){const td=el('td');append(td,cell.trim());row.append(td)}table.append(row);
    }container.append(table);
  }else if(g.layout==='flowchart'){
    String(g.template||'').split('\n').forEach((line,index)=>{
      if(index)container.append(el('span','↓','ielts-flow-arrow'));
      const step=el('div','','ielts-flow-step');append(step,line);container.append(step);
    });
  }else append(container,g.template||'');
}
export function createIeltsQuestionsUI({getItem,save,status,evidenceForItem=()=>null}){
  const root=$('#ielts-record'),revealedExplanations=new Set();let mode='list',draft=null,editingId=null,pasteText='',pasteResult=null,pasteArticleId=null;
  const current=()=>getItem();
  const defaultMode=()=>{const groups=ensure();return !groups.length?'list':groups.every(g=>g.submitted)?'summary':'solve'};
  function ensure(){
    const news=current();if(!news||news.category!=='news')return [];
    if(!Array.isArray(news.questionGroups)){
      news.questionGroups=(news.questions||[]).map(old=>({
        ...group('short'),id:old.id||uid(),instructions:'기존에 추가한 문제',
        items:[{...item(),prompt:old.prompt||'',answer:old.key||''}],
        responses:old.response?{legacy:old.response}:{},legacyResponse:old.response||''
      }));
      for(const g of news.questionGroups)if(g.legacyResponse){g.responses[g.items[0].id]=g.legacyResponse;delete g.responses.legacy;delete g.legacyResponse}
      if(news.questionGroups.length)save();
    }
    let next=1,changed=false;
    for(const g of news.questionGroups)for(const entry of g.items||[]){
      if(!entry.number){entry.number=next;changed=true}
      next=Math.max(next,(entry.numberEnd||entry.number)+1);
    }
    if(changed)save();
    return news.questionGroups;
  }
  function occupied(exceptId=null){
    return ensure().filter(g=>g.id!==exceptId).flatMap(g=>(g.items||[]).flatMap(entry=>{
      const start=Number(entry.number)||0,end=Number(entry.numberEnd)||start;
      return Array.from({length:Math.max(0,end-start+1)},(_,index)=>start+index);
    }));
  }
  function nextNumber(){return Math.max(0,...occupied())+1}
  function fresh(type){const value=group(type);value.items[0].number=nextNumber();value.instructions=defaultIeltsInstructions[type]||'';return value}
  function gradeAll(){ensure().forEach(g=>{g.submitted=true;g.everGraded=true});save();show('summary')}
  function renumberAll(){
    let next=1;
    for(const g of ensure()){
      const replacements=new Map();
      for(const entry of g.items||[]){
        const old=Number(entry.number)||next,width=Math.max(1,(Number(entry.numberEnd)||old)-old+1);
        replacements.set(old,next);entry.number=next;
        if(entry.numberEnd)entry.numberEnd=next+width-1;
        next+=width;
      }
      if(replacements.size){
        const replace=text=>String(text||'').replace(/\{\{(\d+)\}\}/g,(match,number)=>replacements.has(Number(number))?`{{${replacements.get(Number(number))}}}`:match);
        g.template=replace(g.template);g.diagramText=replace(g.diagramText);
      }
    }
  }
  function show(next){mode=next;render()}
  function render(){
    root.replaceChildren();if(!current()||current().category!=='news')return;
    const groups=ensure(),top=el('div','','ielts-top');
    top.append(el('h2','IELTS Reading 문제'));
    if(mode==='list'){
      top.append(button('이 지문의 IELTS 문제 추가',()=>{pasteArticleId=current().id;pasteText='';pasteResult=null;show('paste')},'ielts-primary'));
      top.append(button('+ 개별 문제 추가',()=>{editingId=null;show('choose')}));
    }else if(mode==='solve'||mode==='summary'){
      top.append(button('문제 관리',()=>show('list')));
      if(mode==='summary')top.append(button('문제 자세히',()=>show('solve')));
      else if(groups.length&&groups.every(g=>g.submitted))top.append(button('채점 요약',()=>show('summary')));
    }else top.append(button('문제로 돌아가기',()=>show(defaultMode())));
    if(groups.length&&mode==='list')top.append(button('문제 풀기',()=>show('solve'),'ielts-primary'));
    if(current().url){const source=el('a','출처 열기 ↗','ielts-source');source.href=current().url;source.target='_blank';source.rel='noopener noreferrer';top.append(source)}
    root.append(top);
    if(mode==='paste')renderPaste();
    else if(mode==='choose')renderChooser();
    else if(mode==='editor')renderEditor();
    else if(mode==='grade')renderGradeSetup(groups);
    else if(mode==='solve')renderSolver(groups);
    else if(mode==='summary')renderSummary(groups);
    else renderList(groups);
  }
  function renderChooser(){
    root.append(help('개별 문항을 추가하거나 편집할 때 유형을 선택하세요.'));
    const chooser=el('div','','ielts-type-grid');
    for(const [type,label] of Object.entries(types))chooser.append(button(label,()=>{draft=fresh(type);show('editor')}));
    root.append(chooser);
  }
  function renderPaste(){
    const article=current();root.append(el('h3',`현재 지문: ${article.title}`));
    root.append(help('문제 텍스트만 붙여넣으세요. 지문 제목·링크·본문은 필요 없어요.'));
    const label=el('label','','ielts-paste-input');label.append(el('span','문제 텍스트'));
    const textarea=el('textarea');textarea.value=pasteText;textarea.placeholder='[GROUP: TFNG]\nINSTRUCTIONS: Write TRUE, FALSE or NOT GIVEN.\n1. ...';
    textarea.oninput=event=>{pasteText=event.target.value;pasteResult=null;preview.replaceChildren()};
    label.append(textarea);root.append(label);
    const preview=el('div','','ielts-paste-preview');root.append(button('미리보기 확인',()=>{
      if(pasteArticleId!==current()?.id){status('다른 지문이 열려 있어요. 다시 시작해 주세요.');return}
      pasteResult=parseIeltsPaste(pasteText,occupied());drawPreview();
    },'ielts-primary'),preview);
    const drawPreview=()=>{
      preview.replaceChildren();if(!pasteResult)return;
      preview.append(el('h3',`저장 대상: ${article.title}`));
      for(const part of pasteResult.preview)preview.append(el('p',`${part.code} · ${part.count}문항 · ${part.first}–${part.last}번`,'ielts-preview-row'));
      if(pasteResult.errors.length){
        preview.append(el('strong',`${pasteResult.errors.length}개 오류 · 저장 전 수정해 주세요.`));
        const list=el('ul','','ielts-errors');
        for(const error of pasteResult.errors)list.append(el('li',`${error.line}행: ${error.message}`));
        preview.append(list);return;
      }
      preview.append(help('번호와 필수 보기를 확인했어요. 저장하면 이 지문에만 추가돼요.'));
      preview.append(button('현재 지문에 저장',()=>{
        if(pasteArticleId!==current()?.id){status('다른 지문이 열려 있어요. 다시 시작해 주세요.');return}
        const checked=parseIeltsPaste(pasteText,occupied());
        if(checked.errors.length){pasteResult=checked;drawPreview();return}
        ensure().push(...checked.groups);save();status(`${checked.groups.length}개 문제 묶음을 현재 지문에 저장했어요.`);
        pasteText='';pasteResult=null;show('solve');
      },'ielts-primary'));
    };
    drawPreview();
  }
  function renderList(groups){
    if(!groups.length){root.append(help('문제 묶음을 추가하면 이 지문에서 바로 풀 수 있어요.'));return}
    root.append(help(`${groups.length}개 묶음 · 편집과 순서 변경은 여기에서 할 수 있어요.`));
    groups.forEach((g,index)=>{
      const card=el('article','','ielts-card');
      const heading=el('h3',`${index+1}. ${types[g.type]||g.type}`);card.append(heading);
      card.append(el('p',g.instructions||'지시문 없음'));
      const first=g.items?.[0],last=g.items?.at(-1);
      const count=(g.items||[]).reduce((sum,entry)=>sum+Math.max(1,(entry.numberEnd||entry.number||1)-(entry.number||1)+1),0);
      card.append(el('small',`${count}문항 · ${first?.number||'?'}–${last?.numberEnd||last?.number||'?'}번${g.submitted?' · 제출 완료':''}`));
      const actions=el('div','','ielts-actions');
      actions.append(button('풀기',()=>show('solve'),'ielts-primary'));
      actions.append(button('편집',()=>{draft=structuredClone(g);editingId=g.id;show('editor')}));
      actions.append(button('↑',()=>move(index,-1),undefined));
      actions.append(button('↓',()=>move(index,1),undefined));
      actions.append(button('삭제',()=>{if(!confirm('이 문제 묶음을 삭제할까요?'))return;current().questionGroups.splice(index,1);renumberAll();save();render()}));
      card.append(actions);root.append(card);
    });
  }
  function move(index,delta){
    const list=ensure(),target=index+delta;if(target<0||target>=list.length)return;
    [list[index],list[target]]=[list[target],list[index]];renumberAll();save();render();
  }
  function renderEditor(){
    const g=draft;if(!g)return show('list');
    const form=el('div','','ielts-editor');
    form.append(el('h3',editingId?'문제 묶음 편집':'새 문제 묶음'));
    if(!editingId)form.append(help('지시문과 다음 시험 번호를 미리 채워 두었어요. 한 문항만 추가해도 됩니다.'));
    form.append(select('문제 유형',Object.entries(types),g.type,value=>{
      draft=group(value);draft.id=g.id;draft.instructions=g.instructions===defaultIeltsInstructions[g.type]?defaultIeltsInstructions[value]:g.instructions;draft.items[0].number=g.items[0]?.number||nextNumber();render();
    }));
    form.append(field('지시문',g.instructions,value=>g.instructions=value,'textarea','예: Choose the correct answer.'));
    if(g.type==='tfng')form.append(select('판단 유형',[['tfng','True / False / Not Given'],['ynng','Yes / No / Not Given']],g.variant,value=>{g.variant=value;g.items.forEach(entry=>entry.answer='');render()}));
    if(matching.has(g.type)||g.type==='bank'){
      const initial=g.bankEntries?.length?g.bankEntries.map(x=>`${x.key}. ${x.text}`).join('\n'):g.options.map((x,i)=>`${String.fromCharCode(65+i)}. ${x}`).join('\n');
      form.append(field('공유 보기 · 한 줄에 하나씩',initial,value=>{
        g.bankEntries=lines(value).map((line,index)=>{const match=line.match(/^([A-Z]|[ivxlcdm]+)[.)]\s*(.*)$/);return match?{key:match[1],text:match[2]}:{key:String.fromCharCode(65+index),text:line}});
        g.options=g.bankEntries.map(entry=>entry.text);
        if(g.type==='information')g.sections=g.bankEntries.map(entry=>({label:entry.key,start:entry.text}));
      },'textarea','A. 첫 번째 보기\nB. 두 번째 보기'));
    }
    if(matching.has(g.type)){
      form.append(check('같은 보기 여러 번 사용 가능',g.reuseOptions,value=>g.reuseOptions=value));
      if(g.type==='headings'||g.type==='information'){
        form.append(field('지문 구역 · 한 줄에 A: 시작 문구 형식',g.sections.map(s=>`${s.label}: ${s.start||''}`).join('\n'),value=>{
          g.sections=lines(value).map(line=>{const match=line.match(/^([A-Za-z]):\s*(.*)$/);return match?{label:match[1].toUpperCase(),start:match[2]}:null}).filter(Boolean);
        },'textarea','A: In the modern era\nB: Researchers found'));
        form.append(help('시작 문구를 지문에서 찾아 A/B/C 구역 표시를 붙입니다. 정보 연결의 정답은 구역 문자로 입력하세요.'));
      }
    }
    if(inline.has(g.type)){
      if(g.type==='direct')form.append(select('본문 형식',[['sentence','문장'],['summary','요약'],['note','노트'],['table','표'],['flowchart','흐름도']],g.layout,value=>g.layout=value));
      form.append(field(g.type==='bank'?'요약문':'문장·요약·노트·표·흐름도 본문',g.template,value=>g.template=value,'textarea',`빈칸은 {{${g.items[0]?.number||1}}}처럼 표시하세요.`));
      form.append(help('본문 안에 시험 번호 그대로 {{번호}}를 쓰세요. 정답은 나중에 입력해도 돼요.'));
    }
    if(g.type==='diagram'){
      form.append(select('도식 형태',[['text','텍스트 도식'],['image','이미지']],g.diagramKind,value=>{g.diagramKind=value;render()}));
      if(g.diagramKind==='text')form.append(field('텍스트 도식',g.diagramText,value=>{g.diagramText=value;g.template=value},'textarea',`도식 안에 {{${g.items[0]?.number||1}}} 빈칸을 넣으세요.`));
      else{
        const upload=el('label');upload.append(el('span','도식 이미지'));
        const input=el('input');input.type='file';input.accept='image/*';
        input.onchange=async()=>{const file=input.files?.[0];if(!file)return;if(file.size>2_000_000){status('도식 이미지는 2MB 이하로 올려 주세요.');return}
          const reader=new FileReader();reader.onload=()=>{g.diagramImage=reader.result;render()};reader.readAsDataURL(file)};
        upload.append(input);form.append(upload);
        if(g.diagramImage){const img=el('img');img.src=g.diagramImage;img.alt='업로드한 도식';img.className='ielts-diagram-preview';form.append(img)}
      }
    }
    form.append(el('h3','문항'));
    const questions=el('div','','ielts-editor-items');
    g.items.forEach((entry,index)=>questions.append(renderEditorItem(g,entry,index)));
    form.append(questions,button('+ 문항 추가',()=>{g.items.push(item(Math.max(...g.items.map(entry=>entry.numberEnd||entry.number),nextNumber()-1)+1));render()}));
    const actions=el('div','','ielts-actions');
    actions.append(button('묶음 저장',()=>saveDraft(),'ielts-primary'),button('취소',()=>{draft=null;show(defaultMode())}));
    form.append(actions);root.append(form);
  }
  function renderEditorItem(g,entry,index){
    const card=el('section','','ielts-card'),top=el('div','','ielts-item-top');
    top.append(el('strong',itemLabel(g,index)));
    const moveItem=delta=>{
      const target=index+delta,other=g.items[target];
      if(inline.has(g.type)||g.type==='diagram'&&g.diagramKind==='text'){
        const number=entry.number;entry.number=other.number;other.number=number;
      }
      [g.items[index],g.items[target]]=[g.items[target],g.items[index]];render();
    };
    if(index>0)top.append(button('↑',()=>moveItem(-1)));
    if(index<g.items.length-1)top.append(button('↓',()=>moveItem(1)));
    if(g.items.length>1)top.append(button('삭제',()=>{
      const token=`{{${entry.number}}}`;g.template=g.template.replaceAll(token,'');g.diagramText=g.diagramText.replaceAll(token,'');
      g.items.splice(index,1);render();
    }));
    card.append(top,number('시험 번호',entry.number||index+1,value=>entry.number=value));
    if(g.type==='mcq')card.append(number('마지막 번호 (복수 선택 범위)',entry.numberEnd||entry.number||index+1,value=>entry.numberEnd=value));
    if(g.type==='mcq'){
      card.append(field('질문',entry.prompt,value=>entry.prompt=value,'textarea'));
      const values=entry.options?.length?entry.options:g.options.map((text,i)=>({key:String.fromCharCode(65+i),text}));
      card.append(field('이 문항의 보기 · 한 줄에 하나씩',values.map(x=>`${x.key}. ${x.text}`).join('\n'),value=>{
        entry.options=lines(value).map((line,i)=>{const match=line.match(/^([A-H])[.)]\s*(.*)$/i);return match?{key:match[1].toUpperCase(),text:match[2]}:{key:String.fromCharCode(65+i),text:line}});
      },'textarea','A. 첫 번째 보기\nB. 두 번째 보기'));
      card.append(number('고를 개수',entry.pickCount||1,value=>entry.pickCount=value,1,10));
      card.append(field('정답 (선택) · 보기 문자, 복수는 쉼표로 구분',entry.answer,value=>entry.answer=value,'input','예: A 또는 A, C'));
    }else if(g.type==='tfng'){
      card.append(field('판단할 문장',entry.prompt,value=>entry.prompt=value,'textarea'));
      card.append(select('정답 (선택)',[['','나중에 입력'],...choicesFor(g).map(x=>[x,x])],entry.answer||'',value=>entry.answer=value));
    }else if(matching.has(g.type)){
      const label=g.type==='headings'?'문단 구역 (A/B/C)':g.type==='endings'?'문장 앞부분':'설명';
      card.append(field(label,entry.prompt,value=>entry.prompt=value,'textarea',g.type==='headings'?'예: A':'설명을 입력하세요.'));
      card.append(field('정답 (선택) · 보기 문자',entry.answer,value=>entry.answer=value,'input','예: A 또는 i'));
    }else if(inline.has(g.type)){
      card.append(field('정답 (선택)',entry.answer,value=>entry.answer=value));
      if(g.type==='direct')card.append(number('최대 단어 수 (0은 제한 없음)',entry.wordLimit??0,value=>entry.wordLimit=value,0));
    }else if(g.type==='diagram'){
      card.append(field('번호·위치',entry.prompt,value=>entry.prompt=value,'input','예: 1 · 그림 왼쪽 위'));
      if(g.diagramKind==='image'){
        card.append(number('가로 위치 (%)',entry.x??25,value=>entry.x=Math.max(0,Math.min(100,value)),0,100));
        card.append(number('세로 위치 (%)',entry.y??25,value=>entry.y=Math.max(0,Math.min(100,value)),0,100));
      }
      card.append(field('정답 (선택)',entry.answer,value=>entry.answer=value));
    }else{
      card.append(field('질문',entry.prompt,value=>entry.prompt=value,'textarea'));
      card.append(field('정답 (선택)',entry.answer,value=>entry.answer=value));
      card.append(number('최대 단어 수 (0은 제한 없음)',entry.wordLimit??0,value=>entry.wordLimit=value,0));
    }
    card.append(field('허용 답안 (선택) · 한 줄에 하나씩',entry.alternatives,value=>entry.alternatives=value,'textarea','정확히 허용할 답만 적으세요.'));
    card.append(field('근거 문장 (선택)',entry.evidence,value=>entry.evidence=value,'textarea'));
    card.append(field('오답 이유·해설 (선택)',entry.explanation,value=>entry.explanation=value,'textarea'));
    return card;
  }
  function saveDraft(){
    const g=draft;
    if(!clean(g.instructions)){status('지시문을 입력해 주세요.');return}
    if(!g.items.length){status('문항을 하나 이상 추가해 주세요.');return}
    if(inline.has(g.type)||g.type==='diagram'&&g.diagramKind==='text'){
      const numbers=numbersInTemplate(g.type==='diagram'?g.diagramText:g.template).sort((a,b)=>a-b);
      const expected=g.items.map(entry=>Number(entry.number)).sort((a,b)=>a-b);
      if(numbers.length!==expected.length||numbers.some((n,i)=>n!==expected[i])){
        status('본문의 {{번호}}와 아래 문항 번호를 일치시켜 주세요.');return;
      }
    }
    if((matching.has(g.type)||g.type==='bank')&&!choicesFor(g).length){status('공유 보기를 입력해 주세요.');return}
    if(['headings','information'].includes(g.type)&&!g.sections.length){status('A/B/C 지문 구역을 지정해 주세요.');return}
    if(g.type==='diagram'&&!(g.diagramKind==='image'?g.diagramImage:g.diagramText.trim())){status('도식을 추가해 주세요.');return}
    const occupiedNumbers=new Set(occupied(editingId)),local=new Set();
    for(const entry of g.items){
      if(!inline.has(g.type)&&g.type!=='diagram'&&!clean(entry.prompt)){status('각 문항의 내용을 입력해 주세요.');return}
      const first=Number(entry.number),last=Number(entry.numberEnd)||first;
      if(!Number.isInteger(first)||first<1||last<first){status('시험 번호를 확인해 주세요.');return}
      for(let number=first;number<=last;number++){
        if(occupiedNumbers.has(number)||local.has(number)){status(`${number}번이 이미 있어요. 번호를 확인해 주세요.`);return}
        local.add(number);
      }
      if(g.type==='mcq'){
        const options=entry.options?.length?entry.options:g.options.map((text,i)=>({key:String.fromCharCode(65+i),text}));
        if(options.length<2){status(`${first}번에 보기를 두 개 이상 입력해 주세요.`);return}
        if(entry.pickCount>options.length){status('고를 개수가 보기 수보다 많아요.');return}
        if([entry.answer,...accepted(entry.alternatives)].filter(Boolean).some(key=>answers(key).length!==Number(entry.pickCount||1)||!answers(key).every(letter=>options.some(option=>normalize(option.key)===letter)))){status('객관식 정답·허용 답안의 보기 문자를 확인해 주세요.');return}
      }
      if(g.type==='tfng'&&[entry.answer,...accepted(entry.alternatives)].filter(Boolean).some(key=>!choicesFor(g).some(choice=>normalize(choice)===normalize(key)))){status('판단 유형에 맞는 정답을 선택해 주세요.');return}
      if((matching.has(g.type)||g.type==='bank')&&[entry.answer,...accepted(entry.alternatives)].filter(Boolean).some(key=>!answers(key).every(x=>choicesFor(g).some(choice=>normalize(choice)===x)))){status('정답을 공유 보기 중에서 선택해 주세요.');return}
    }
    if(g.type==='mcq')g.sourceCode=g.items.some(entry=>entry.pickCount>1)?'MC_MULTI':'MC_SINGLE';
    if(g.type==='tfng')g.sourceCode=g.variant==='ynng'?'YNNG':'TFNG';
    const list=ensure(),index=list.findIndex(entry=>entry.id===editingId);
    if(index>=0){g.responses=list[index].responses||{};g.marks=list[index].marks||{};g.reviewNotes=list[index].reviewNotes||{};g.gradeOverrides={};g.submitted=false;list[index]=g}else list.push(g);
    renumberAll();save();draft=null;editingId=null;status('문제 묶음을 저장했어요.');show(defaultMode());
  }
  function renderGradeSetup(groups){
    root.append(el('h3','정답표 붙여넣고 채점'));
    root.append(help('문제를 다 푼 뒤 정답·근거·해설을 등록하세요. 정답이 없는 문항은 미채점으로 남고, 저장한 해설은 채점 후에도 직접 열 때만 보여요.'));
    const paste=el('label','','ielts-paste-input ielts-answer-paste');paste.append(el('span','정답 일괄 붙여넣기'));
    const textarea=el('textarea');textarea.placeholder='1 | TRUE | The passage states this directly. | 지문이 같은 사실을 명시해요.\n2 | NOT GIVEN | | 해당 정보가 나오지 않아요.\n6–7 | A, C | First sentence / Second sentence | 두 문장을 함께 확인해요.';
    textarea.setAttribute('aria-label','문제 번호, 정답, 근거, 해설 순서로 일괄 붙여넣기');
    const preview=el('div','','ielts-paste-preview');
    textarea.oninput=()=>preview.replaceChildren();paste.append(textarea);root.append(paste);
    root.append(help('한 줄에 번호 | 정답 | 근거 문장 | 해설 순서로 적으세요. 근거가 여러 문장이면 / 로 나누세요. 근거·해설은 비워도 되고, 기존의 번호, 정답 형식도 사용할 수 있어요.'));
    root.append(button('정답표 붙여넣고 채점',()=>{
      const parsed=parseIeltsAnswerPaste(textarea.value,ensure());preview.replaceChildren();
      if(parsed.errors.length){const list=el('ul','','ielts-errors');parsed.errors.forEach(error=>list.append(el('li',error)));preview.append(list);return}
      applyIeltsAnswerRows(current(),parsed.rows);gradeAll();
    },'ielts-primary'));
    root.append(button('정답 미리보기',()=>{
      const parsed=parseIeltsAnswerPaste(textarea.value,groups);preview.replaceChildren();
      if(parsed.errors.length){
        const list=el('ul','','ielts-errors');parsed.errors.forEach(error=>list.append(el('li',error)));
        preview.append(el('strong','오류를 고친 뒤 다시 확인해 주세요.'),list);return;
      }
      preview.append(el('strong',`${parsed.rows.length}개 정답을 현재 지문에 등록해요.`));
      parsed.rows.forEach(({entry,key,answer,evidence,explanation})=>{
        const located=evidence?locateIeltsEvidence(current().body,evidence):null;
        preview.append(el('p',`${key}번: ${answer}${located?` · 근거 밑줄 ${located.matches.length}개${located.unmatched.length?` · 위치 확인 필요 ${located.unmatched.length}개`:''}`:''}${explanation?' · 해설 포함':''}${clean(entry.answer)?` (기존 답 ${entry.answer} 변경)`:''}`,'ielts-preview-row'));
      });
      preview.append(button('정답표 적용하고 채점',()=>{
        const checked=parseIeltsAnswerPaste(textarea.value,ensure());
        if(checked.errors.length){status('정답에 오류가 있어요. 다시 미리보기를 확인해 주세요.');preview.replaceChildren();return}
        const applied=applyIeltsAnswerRows(current(),checked.rows);
        status(`${checked.rows.length}개 정답을 등록했어요. 근거 밑줄 ${applied.located}개${applied.unmatched?`, 위치 확인 필요 ${applied.unmatched}개`:''}.`);gradeAll();
      },'ielts-primary'));
    }),preview);
    for(const g of groups){
      const section=el('section','','ielts-grade-group');
      section.append(el('h4',g.sourceCode||types[g.type]||g.type));
      for(const entry of g.items||[]){
        const row=el('div','','ielts-grade-item'),number=entry.numberEnd&&entry.numberEnd!==entry.number?`${entry.number}–${entry.numberEnd}`:entry.number;
        row.append(el('strong',`${number}번 · ${entry.prompt||g.template||g.diagramText||'빈칸'}`));
        row.append(el('small',`내 답: ${displayAnswer(g.responses?.[entry.id])}`));
        const answer=field('정답',entry.answer||'',value=>{
          entry.answer=value;g.gradeOverrides??={};delete g.gradeOverrides[entry.id];save();
        },'input',g.type==='mcq'&&Number(entry.pickCount)>1?'예: A, C':'정답을 입력하세요');
        row.append(answer);
        row.append(field('근거 문장 (선택)',entry.evidence||'',value=>{entry.evidence=value;save()},'textarea','본문에서 확인한 문장'));
        row.append(field('해설 (선택)',entry.explanation||'',value=>{entry.explanation=value;save()},'textarea','풀이할 때 필요하면 펼쳐 볼 해설'));
        section.append(row);
      }
      root.append(section);
    }
    const actions=el('div','','ielts-actions');
    actions.append(button('정답 저장하고 채점하기',gradeAll,'ielts-primary'));
    actions.append(button('문제 풀이로 돌아가기',()=>show('solve')));root.append(actions);
  }
  function renderSolver(groups){
    if(!groups.length){root.append(help('먼저 문제 묶음을 추가해 주세요.'));return}
    root.append(help('답은 입력하는 동안 저장돼요. 정답이 모두 있으면 바로 채점하고, 없으면 정답표를 붙여넣어 채점할 수 있어요.'));
    const sheet=el('div','','ielts-solve-sheet');root.append(sheet);
    let total=0,correct=0,ungraded=0;
    for(const g of groups){
      const section=el('section','','ielts-solve-group');
      section.append(el('h3',g.sourceCode||types[g.type]||g.type),el('p',g.instructions,'ielts-instruction'));
      if(g.type==='tfng')section.append(help(g.variant==='ynng'?'Yes / No / Not Given':'True / False / Not Given'));
      if(matching.has(g.type)||g.type==='bank'){
        const bank=el('div','','ielts-option-bank');bank.append(el('strong','공유 보기'));
        if(g.bankEntries?.length)g.bankEntries.forEach(choice=>bank.append(el('span',`${choice.key}. ${choice.text}`)));
        else g.options.forEach((choice,i)=>bank.append(el('span',`${String.fromCharCode(65+i)}. ${choice}`)));
        section.append(bank);
      }
      if(g.type==='headings'||g.type==='information'){
        const regions=el('div','','ielts-regions');
        g.sections.forEach(s=>regions.append(el('span',`${s.label} · ${s.start||'지문에서 확인'}`)));
        section.append(regions);
      }
      if(inline.has(g.type)){
        const passage=el('div','','ielts-inline');passage.dataset.layout=g.layout||'summary';
        renderInline(passage,g,(entry,index)=>answerControl(g,entry,index));section.append(passage);
        g.items.forEach((entry,index)=>{const evidence=evidenceForItem(g,entry,index);if(evidence)section.append(evidence)});
      }else if(g.type==='diagram'){
        const diagram=el('div','','ielts-diagram');
        if(g.diagramKind==='image'&&g.diagramImage){
          diagram.classList.add('ielts-diagram-image');const img=el('img');img.src=g.diagramImage;img.alt='문제 도식';diagram.append(img);
          g.items.forEach((entry,index)=>{const point=el('span',numberText(entry,index),'ielts-diagram-point');point.style.left=`${entry.x??25}%`;point.style.top=`${entry.y??25}%`;diagram.append(point)});
          section.append(diagram);
          g.items.forEach((entry,index)=>{const row=el('div','','ielts-solve-item');row.dataset.questionId=entry.id;row.append(el('strong',`${numberText(entry,index)}. ${entry.prompt||'도식 라벨'}`));const evidence=evidenceForItem(g,entry,index);if(evidence)row.append(evidence);row.append(answerControl(g,entry,index));section.append(row)});
        }else{
          const textDiagram=el('div','','ielts-inline');textDiagram.dataset.layout='diagram';
          renderInline(textDiagram,{...g,layout:'diagram',template:g.diagramText||g.template},(entry,index)=>answerControl(g,entry,index));section.append(textDiagram);
          g.items.forEach((entry,index)=>{const evidence=evidenceForItem(g,entry,index);if(evidence)section.append(evidence)});
        }
      }else g.items.forEach((entry,index)=>{
        const row=el('div','','ielts-solve-item');row.dataset.questionId=entry.id;row.append(el('strong',`${numberText(entry,index)}. ${entry.prompt}`));
        if(entry.wordLimit>0&&['direct','short'].includes(g.type))row.append(help(`NO MORE THAN ${entry.wordLimit} WORD${entry.wordLimit===1?'':'S'}`));
        const evidence=evidenceForItem(g,entry,index);if(evidence)row.append(evidence);row.append(answerControl(g,entry,index));section.append(row);
      });
      if(g.submitted){
        for(const entry of g.items){
          const amount=Math.max(1,(entry.numberEnd||entry.number||1)-(entry.number||1)+1),result=effectiveGrade(g,entry);
          if(result===null)ungraded+=amount;
          else{total+=amount;if(result)correct+=amount}
        }
      }
      sheet.append(section);
    }
    const actions=el('div','','ielts-actions');
    if(groups.some(g=>!g.submitted))actions.append(button(canGradeIelts(groups)?'채점하기':'정답표 붙여넣고 채점',()=>canGradeIelts(groups)?gradeAll():show('grade'),'ielts-primary'));
    else{
      actions.append(el('strong',`전체 ${correct} / ${total} 정답 · ${ungraded} 미채점`));
      actions.append(button('문제 관리',()=>show('list')));
      actions.append(button('다시 풀기',()=>{revealedExplanations.clear();groups.forEach(g=>{g.submitted=false;g.responses={};g.gradeOverrides={}});save();render()}));
    }
    root.append(actions);
  }
  function renderSummary(groups){
    if(!groups.length){root.append(help('먼저 문제를 추가해 주세요.'));return}
    const sheet=el('div','','ielts-summary-sheet');let total=0,correct=0,ungraded=0;
    for(const g of groups)for(const [index,entry] of (g.items||[]).entries()){
      const amount=Math.max(1,(entry.numberEnd||entry.number||1)-(entry.number||1)+1),outcome=effectiveGrade(g,entry);
      if(outcome===null)ungraded+=amount;else{total+=amount;if(outcome)correct+=amount}
      const row=el('article','','ielts-summary-item');row.dataset.questionId=entry.id;
      if(g.submitted)row.dataset.wordSaveReady='true';
      const badge=el('span',outcome===null?'미채점':outcome?'정답':'오답',`ielts-summary-badge ${outcome===null?'ungraded':outcome?'correct':'incorrect'}`);
      const title=el('strong',`${numberText(entry,index)}. ${entry.prompt||g.template||g.diagramText||'빈칸'}`,'ielts-summary-prompt');
      row.append(badge,title,el('p',`내 답 ${displayAnswer(g.responses?.[entry.id])} · 정답 ${clean(entry.answer)||'미등록'}`,'ielts-summary-answer'));
      const evidence=evidenceForItem(g,entry,index);
      if(evidence)row.append(evidence);
      else if(entry.evidence)row.append(el('p',`근거: ${entry.evidence}`,'ielts-summary-evidence'));
      const missing=entry.evidence?locateIeltsEvidence(current().body,entry.evidence).unmatched:[];
      if(missing.length)row.append(el('p',`근거 ${missing.length}문장 위치 확인 필요`,'ielts-summary-evidence'));
      appendSavedExplanation(row,entry);
      const review=el('details','','ielts-summary-review'),reviewLabel=el('summary','내 풀이·판정 수정');
      review.append(reviewLabel);
      review.append(select('채점 결과 수정',[['','자동 판정'],['correct','정답'],['incorrect','오답'],['ungraded','미채점']],g.gradeOverrides?.[entry.id]||'',value=>{
        g.gradeOverrides??={};if(value)g.gradeOverrides[entry.id]=value;else delete g.gradeOverrides[entry.id];save();render();
      }));
      review.append(field('내 풀이',g.reviewNotes?.[entry.id]||'',value=>{g.reviewNotes??={};g.reviewNotes[entry.id]=value;save()},'textarea','답을 고른 이유나 다시 확인할 점을 적어보세요.'));
      row.append(review);sheet.append(row);
    }
    root.append(el('p',`전체 ${correct} / ${total} 정답 · ${ungraded} 미채점`,'ielts-score'),sheet);
    root.append(button('문제 관리',()=>show('list')));
  }
  function appendSavedExplanation(container,entry){
    if(!entry.explanation)return;
    const explanation=el('p',entry.explanation,'ielts-saved-explanation');
    explanation.id=`ielts-explanation-${entry.id}`;explanation.hidden=!revealedExplanations.has(entry.id);
    const reveal=button(explanation.hidden?'해설 보기':'해설 접기',()=>{
      explanation.hidden=!explanation.hidden;
      reveal.textContent=explanation.hidden?'해설 보기':'해설 접기';
      reveal.setAttribute('aria-expanded',String(!explanation.hidden));
      if(explanation.hidden)revealedExplanations.delete(entry.id);else revealedExplanations.add(entry.id);
    });
    reveal.setAttribute('aria-controls',explanation.id);reveal.setAttribute('aria-expanded',String(!explanation.hidden));
    container.append(reveal,explanation);
  }
  function answerControl(g,entry,index){
    const wrap=el('div','','ielts-answer'),response=g.responses?.[entry.id];wrap.dataset.questionId=entry.id;
    if(inline.has(g.type)||g.type==='diagram'&&g.diagramKind!=='image')wrap.append(el('span',`${numberText(entry,index)}번`,'ielts-blank-number'));
    const set=value=>{g.responses??={};g.responses[entry.id]=value;save();if(g.type==='mcq'&&entry.pickCount>1){wrap.querySelector('.ielts-count').textContent=`${value.length} / ${entry.pickCount}개 선택`}};
    if(g.type==='mcq'){
      const multi=Number(entry.pickCount)>1,chosen=Array.isArray(response)?response:response?[response]:[];
      const options=el('div','','ielts-choice-list');
      const values=entry.options?.length?entry.options:g.options.map((text,i)=>({key:String.fromCharCode(65+i),text}));
      values.forEach((choice,i)=>{
        const label=el('label'),input=el('input');input.type=multi?'checkbox':'radio';input.name=`ielts-${g.id}-${entry.id}`;
        input.value=choice.key;input.checked=chosen.includes(input.value);
        input.disabled=!!g.submitted;
        input.onchange=()=>{
          if(multi){let next=Array.isArray(g.responses?.[entry.id])?[...g.responses[entry.id]]:[];
            next=input.checked?[...next,input.value]:next.filter(x=>x!==input.value);
            if(next.length>entry.pickCount){input.checked=false;return}set(next);
          }else set(input.value);
        };
        label.append(input,el('span',`${choice.key}. ${choice.text}`));options.append(label);
      });wrap.append(options);
      if(multi)wrap.append(el('small',`${chosen.length} / ${entry.pickCount}개 선택`,'ielts-count'));
    }else if(g.type==='tfng'||matching.has(g.type)||g.type==='bank'){
      const control=el('select');control.append(new Option('선택',''));
      const choices=choicesFor(g);
      choices.forEach(choice=>{
        const bank=g.bankEntries?.find(entry=>entry.key===choice);
        control.append(new Option(bank?`${choice}. ${bank.text}`:choice,choice));
      });
      control.value=response||'';control.disabled=!!g.submitted;
      control.onchange=()=>{
        if(matching.has(g.type)&&!g.reuseOptions&&control.value){
          const used=g.items.some(other=>other.id!==entry.id&&g.responses?.[other.id]===control.value);
          if(used){status('이 묶음에서는 같은 보기를 다시 사용할 수 없어요.');control.value=g.responses?.[entry.id]||'';return}
        }set(control.value);
      };wrap.append(control);
    }else{
      const control=el('input');control.type='text';control.value=response||'';
      control.placeholder=`${numberText(entry,index)}번 답`;control.disabled=!!g.submitted;
      control.oninput=event=>set(event.target.value);wrap.append(control);
    }
    if(g.submitted){
      const result=el('div','','ielts-result');
      const outcome=effectiveGrade(g,entry),overridden=!!g.gradeOverrides?.[entry.id];
      result.classList.add(outcome===null?'ungraded':outcome?'correct':'incorrect');
      result.append(el('strong',(outcome===null?'미채점':outcome?'정답':'오답')+(overridden?' · 직접 수정':'')));
      result.append(el('p',`내 답: ${displayAnswer(response)}${outcome===null?' · 정답 미등록':` · 정답: ${entry.answer}`}`));
      if(outcome!==null&&entry.alternatives)result.append(el('p',`허용 답안: ${accepted(entry.alternatives).join(', ')}`));
      if(entry.evidence)result.append(el('p',`근거: ${entry.evidence}`));
      appendSavedExplanation(result,entry);
      const verdict=select('채점 결과 수정',[['','자동 판정'],['correct','정답'],['incorrect','오답'],['ungraded','미채점']],g.gradeOverrides?.[entry.id]||'',value=>{
        g.gradeOverrides??={};if(value)g.gradeOverrides[entry.id]=value;else delete g.gradeOverrides[entry.id];save();render();
      });
      result.append(verdict);
      const explanation=field('내 풀이 · 맞은 문제도 작성 가능',g.reviewNotes?.[entry.id]||'',value=>{
        g.reviewNotes??={};g.reviewNotes[entry.id]=value;save();
      },'textarea','답을 고른 이유나 다시 확인할 점을 적어보세요.');
      result.append(explanation);
      wrap.append(result);
    }
    return wrap;
  }
  function markSections(){
    document.querySelectorAll('#material-body .ielts-section-marker').forEach(node=>node.remove());
    const body=$('#material-body'),news=current();if(!body||!news||news.category!=='news')return;
    const sections=ensure().flatMap(g=>g.type==='headings'||g.type==='information'?g.sections:[]);
    const text=body.textContent||'',unique=new Set(),paragraphs=[];
    let cursor=0;for(const part of text.split(/\n\s*\n/)){
      const start=text.indexOf(part,cursor);if(start>=0){paragraphs.push(start+part.search(/\S|$/));cursor=start+part.length}
    }
    for(const section of sections){
      if(unique.has(section.label))continue;unique.add(section.label);
      let offset=section.start?text.toLocaleLowerCase().indexOf(section.start.toLocaleLowerCase()):-1;
      if(offset<0&&/^[A-Z]$/.test(section.label))offset=paragraphs[section.label.charCodeAt(0)-65]??-1;
      if(offset<0)continue;
      const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);let node,pos=0;
      while(node=walker.nextNode()){
        const end=pos+node.textContent.length;
        if(offset>=pos&&offset<end){
          const marker=el('span','','ielts-section-marker');marker.dataset.label=section.label;marker.setAttribute('aria-label',`구역 ${section.label}`);
          node.parentNode.insertBefore(marker,node.splitText(offset-pos));break;
        }pos=end;
      }
    }
  }
  function focusQuestion(questionId){
    mode='solve';render();
    root.querySelector(`[data-question-id="${CSS.escape(questionId)}"]`)?.scrollIntoView({block:'center',behavior:'smooth'});
  }
  return {render,markSections,focusQuestion,openMode:next=>{if(next==='paste'){pasteArticleId=current()?.id;pasteText='';pasteResult=null}show(next)},reset:()=>{const groups=current()?.questionGroups||[];mode=!groups.length?'list':groups.every(g=>g.submitted)?'summary':'solve';draft=null;editingId=null;pasteText='';pasteResult=null;pasteArticleId=null;revealedExplanations.clear()}};
}
