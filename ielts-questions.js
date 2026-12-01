// IELTS Reading question groups are stored on each News material.
const $=selector=>document.querySelector(selector);
const types={
  mcq:'객관식',tfng:'True / False / Not Given · Yes / No / Not Given',
  headings:'제목 연결',information:'정보 연결',people:'인물/기관 연결',
  bank:'보기 상자형 빈칸',direct:'직접 입력형 빈칸',diagram:'도식 라벨형',short:'Short Answer'
};
const matching=new Set(['headings','information','people']);
const inline=new Set(['bank','direct']);
const uid=()=>crypto.randomUUID();
const el=(tag,text='',className='')=>{const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node};
const button=(text,action,className='')=>{const node=el('button',text,className);node.type='button';node.onclick=action;return node};
const clean=value=>String(value??'').trim();
const lines=value=>String(value??'').split(/\r?\n/).map(clean).filter(Boolean);
const accepted=value=>String(value??'').split(/\r?\n/).map(clean).filter(Boolean);
const normalize=value=>clean(value).toLocaleLowerCase('en');
const answers=value=>String(value??'').split(/[,\n]/).map(normalize).filter(Boolean);
const item=()=>({id:uid(),prompt:'',answer:'',alternatives:'',evidence:'',explanation:'',wordLimit:1,pickCount:1});
const group=type=>({id:uid(),type,instructions:'',variant:'tfng',options:[],reuseOptions:true,
  sections:[],template:'',layout:'sentence',diagramKind:'text',diagramText:'',diagramImage:'',
  items:[item()],responses:{},marks:{},reviewNotes:{},submitted:false});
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
function number(label,value,update,min=1,max=99){
  const wrapper=field(label,value,raw=>update(Number(raw)||min));
  const control=wrapper.querySelector('input');control.type='number';control.min=min;control.max=max;return wrapper;
}
function help(text){return el('p',text,'ielts-help')}
function choicesFor(g){
  if(g.type==='tfng')return g.variant==='ynng'?['Yes','No','Not Given']:['True','False','Not Given'];
  if(g.type==='information')return g.sections.map(entry=>entry.label).filter(Boolean);
  return g.options||[];
}
function templateParts(text){return String(text||'').split(/(\{\{\d+\}\})/g).filter(Boolean)}
function numbersInTemplate(text){return [...String(text||'').matchAll(/\{\{(\d+)\}\}/g)].map(match=>Number(match[1]))}
function itemLabel(g,index){return inline.has(g.type)||g.type==='diagram'?`빈칸 ${index+1}`:`문항 ${index+1}`}
function displayAnswer(value){return Array.isArray(value)?value.join(', '):clean(value)||'미입력'}
function renderInline(container,g,createInput){
  const append=(target,text)=>{
    for(const part of templateParts(text)){
      const match=part.match(/^\{\{(\d+)\}\}$/);
      if(match){
        const index=Number(match[1])-1,entry=g.items[index];
        if(entry)target.append(createInput(entry,index));else target.append(el('span',part));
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
export function createIeltsQuestionsUI({getItem,save,status}){
  const root=$('#ielts-record');let mode='list',draft=null,editingId=null;
  const current=()=>getItem();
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
    return news.questionGroups;
  }
  function show(next){mode=next;render()}
  function render(){
    root.replaceChildren();if(!current()||current().category!=='news')return;
    const groups=ensure(),top=el('div','','ielts-top');
    top.append(el('h2','IELTS Reading 문제'));
    if(mode==='list')top.append(button('+ 문제 묶음 추가',()=>{editingId=null;show('choose')},'ielts-primary'));
    else top.append(button('문제 목록',()=>show('list')));
    if(groups.length&&mode!=='solve')top.append(button('문제 풀기',()=>show('solve'),'ielts-primary'));
    if(current().url){const source=el('a','기사 원문 ↗','ielts-source');source.href=current().url;source.target='_blank';source.rel='noopener noreferrer';top.append(source)}
    root.append(top);
    if(mode==='choose')renderChooser();
    else if(mode==='editor')renderEditor();
    else if(mode==='solve')renderSolver(groups);
    else renderList(groups);
  }
  function renderChooser(){
    root.append(help('유형을 먼저 고른 뒤 지시문과 문항을 입력하세요.'));
    const chooser=el('div','','ielts-type-grid');
    for(const [type,label] of Object.entries(types))chooser.append(button(label,()=>{draft=group(type);show('editor')}));
    root.append(chooser);
  }
  function renderList(groups){
    if(!groups.length){root.append(help('문제 묶음을 추가하면 이 기사에서 바로 풀 수 있어요.'));return}
    root.append(help(`${groups.length}개 묶음 · 편집과 순서 변경은 여기에서 할 수 있어요.`));
    groups.forEach((g,index)=>{
      const card=el('article','','ielts-card');
      const heading=el('h3',`${index+1}. ${types[g.type]||g.type}`);card.append(heading);
      card.append(el('p',g.instructions||'지시문 없음'));
      card.append(el('small',`${g.items?.length||0}문항${g.submitted?' · 제출 완료':''}`));
      const actions=el('div','','ielts-actions');
      actions.append(button('풀기',()=>show('solve'),'ielts-primary'));
      actions.append(button('편집',()=>{draft=structuredClone(g);editingId=g.id;show('editor')}));
      actions.append(button('↑',()=>move(index,-1),undefined));
      actions.append(button('↓',()=>move(index,1),undefined));
      actions.append(button('삭제',()=>{if(!confirm('이 문제 묶음을 삭제할까요?'))return;current().questionGroups.splice(index,1);save();render()}));
      card.append(actions);root.append(card);
    });
  }
  function move(index,delta){
    const list=ensure(),target=index+delta;if(target<0||target>=list.length)return;
    [list[index],list[target]]=[list[target],list[index]];save();render();
  }
  function renderEditor(){
    const g=draft;if(!g)return show('list');
    const form=el('div','','ielts-editor');
    form.append(el('h3',editingId?'문제 묶음 편집':'새 문제 묶음'));
    form.append(select('문제 유형',Object.entries(types),g.type,value=>{draft=group(value);draft.instructions=g.instructions;render()}));
    form.append(field('지시문',g.instructions,value=>g.instructions=value,'textarea','예: Choose the correct answer.'));
    if(g.type==='tfng')form.append(select('판단 유형',[['tfng','True / False / Not Given'],['ynng','Yes / No / Not Given']],g.variant,value=>{g.variant=value;g.items.forEach(entry=>entry.answer='');render()}));
    if(g.type==='mcq'||g.type==='headings'||g.type==='people'||g.type==='bank'){
      form.append(field('공유 보기 · 한 줄에 하나씩',g.options.join('\n'),value=>{g.options=lines(value).map((line,index)=>g.type==='mcq'?line.replace(new RegExp('^'+String.fromCharCode(65+index)+'[.)]\\s*','i'),''):line)},'textarea',g.type==='mcq'?'첫 번째 보기\n두 번째 보기\n세 번째 보기\n네 번째 보기':'보기 1\n보기 2'));
    }
    if(matching.has(g.type)){
      form.append(check('같은 보기 여러 번 사용 가능',g.reuseOptions,value=>g.reuseOptions=value));
      if(g.type!=='people'){
        form.append(field('지문 구역 · 한 줄에 A: 시작 문구 형식',g.sections.map(s=>`${s.label}: ${s.start||''}`).join('\n'),value=>{
          g.sections=lines(value).map(line=>{const match=line.match(/^([A-Za-z]):\s*(.*)$/);return match?{label:match[1].toUpperCase(),start:match[2]}:null}).filter(Boolean);
        },'textarea','A: In the modern era\nB: Researchers found'));
        form.append(help('시작 문구를 지문에서 찾아 A/B/C 구역 표시를 붙입니다. 정보 연결의 정답은 구역 문자로 입력하세요.'));
      }
    }
    if(inline.has(g.type)){
      if(g.type==='direct')form.append(select('본문 형식',[['sentence','문장'],['summary','요약'],['note','노트'],['table','표'],['flowchart','흐름도']],g.layout,value=>g.layout=value));
      form.append(field(g.type==='bank'?'요약문':'문장·요약·노트·표·흐름도 본문',g.template,value=>g.template=value,'textarea','빈칸은 {{1}}, {{2}}처럼 표시하세요.'));
      form.append(help('본문 안에 {{1}}, {{2}}를 쓰고 아래에서 각 번호의 정답을 입력하세요.'));
    }
    if(g.type==='diagram'){
      form.append(select('도식 형태',[['text','텍스트 도식'],['image','이미지']],g.diagramKind,value=>{g.diagramKind=value;render()}));
      if(g.diagramKind==='text')form.append(field('텍스트 도식',g.diagramText,value=>g.diagramText=value,'textarea','도식의 구성과 번호 위치를 설명하세요.'));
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
    form.append(questions,button('+ 문항 추가',()=>{g.items.push(item());render()}));
    const actions=el('div','','ielts-actions');
    actions.append(button('묶음 저장',()=>saveDraft(),'ielts-primary'),button('취소',()=>{draft=null;show('list')}));
    form.append(actions);root.append(form);
  }
  function renderEditorItem(g,entry,index){
    const card=el('section','','ielts-card'),top=el('div','','ielts-item-top');
    top.append(el('strong',itemLabel(g,index)));
    if(g.items.length>1)top.append(button('삭제',()=>{g.items.splice(index,1);render()}));
    card.append(top);
    if(g.type==='mcq'){
      card.append(field('질문',entry.prompt,value=>entry.prompt=value,'textarea'));
      card.append(number('고를 개수',entry.pickCount||1,value=>entry.pickCount=value,1,10));
      card.append(field('정답 · 보기 문자, 복수는 쉼표로 구분',entry.answer,value=>entry.answer=value,'input','예: A 또는 A, C'));
    }else if(g.type==='tfng'){
      card.append(field('판단할 문장',entry.prompt,value=>entry.prompt=value,'textarea'));
      if(!entry.answer)entry.answer=choicesFor(g)[0];
      card.append(select('정답',choicesFor(g).map(x=>[x,x]),entry.answer||choicesFor(g)[0],value=>entry.answer=value));
    }else if(matching.has(g.type)){
      const label=g.type==='headings'?'문단 구역 (A/B/C)':g.type==='information'?'설명':'설명';
      card.append(field(label,entry.prompt,value=>entry.prompt=value,'textarea',g.type==='headings'?'예: A':'설명을 입력하세요.'));
      card.append(field('정답 · 공유 보기와 정확히 같은 텍스트',entry.answer,value=>entry.answer=value,'input',g.type==='information'?'예: A':'보기 내용을 입력하세요.'));
    }else if(inline.has(g.type)){
      card.append(field('정답',entry.answer,value=>entry.answer=value));
      if(g.type==='direct')card.append(number('최대 단어 수',entry.wordLimit||1,value=>entry.wordLimit=value));
    }else if(g.type==='diagram'){
      card.append(field('번호·위치',entry.prompt,value=>entry.prompt=value,'input','예: 1 · 그림 왼쪽 위'));
      if(g.diagramKind==='image'){
        card.append(number('가로 위치 (%)',entry.x??25,value=>entry.x=Math.max(0,Math.min(100,value)),0,100));
        card.append(number('세로 위치 (%)',entry.y??25,value=>entry.y=Math.max(0,Math.min(100,value)),0,100));
      }
      card.append(field('정답',entry.answer,value=>entry.answer=value));
    }else{
      card.append(field('질문',entry.prompt,value=>entry.prompt=value,'textarea'));
      card.append(field('정답',entry.answer,value=>entry.answer=value));
      card.append(number('최대 단어 수',entry.wordLimit||1,value=>entry.wordLimit=value));
    }
    if(g.type==='direct'||g.type==='short')card.append(field('허용 답안 · 한 줄에 하나씩',entry.alternatives,value=>entry.alternatives=value,'textarea','정확히 허용할 답만 적으세요.'));
    card.append(field('근거 문장 (선택)',entry.evidence,value=>entry.evidence=value,'textarea'));
    card.append(field('오답 이유·해설 (선택)',entry.explanation,value=>entry.explanation=value,'textarea'));
    return card;
  }
  function saveDraft(){
    const g=draft;
    if(!clean(g.instructions)){status('지시문을 입력해 주세요.');return}
    if(!g.items.length){status('문항을 하나 이상 추가해 주세요.');return}
    if(inline.has(g.type)){
      const numbers=numbersInTemplate(g.template).sort((a,b)=>a-b);
      if(!numbers.length||numbers.length!==g.items.length||numbers.some((n,i)=>n!==i+1)){
        status('본문에 {{1}}, {{2}}처럼 문항 수만큼 순서대로 빈칸을 넣어 주세요.');return;
      }
    }
    if(['mcq','headings','people','bank'].includes(g.type)&&!g.options.length){status('공유 보기를 입력해 주세요.');return}
    if(['headings','information'].includes(g.type)&&!g.sections.length){status('A/B/C 지문 구역을 지정해 주세요.');return}
    if(g.type==='diagram'&&!(g.diagramKind==='image'?g.diagramImage:g.diagramText.trim())){status('도식을 추가해 주세요.');return}
    for(const entry of g.items){
      if(!clean(entry.answer)||(!inline.has(g.type)&&g.type!=='diagram'&&!clean(entry.prompt))){status('각 문항의 질문과 정답을 입력해 주세요.');return}
      if(g.type==='mcq'&&(answers(entry.answer).length!==Number(entry.pickCount||1)||!answers(entry.answer).every(letter=>letter.length===1&&letter.charCodeAt(0)-97<g.options.length&&letter.charCodeAt(0)>=97))){status('객관식 정답을 보기 문자로 입력하고 고를 개수와 맞춰 주세요.');return}
      if(g.type==='tfng'&&!choicesFor(g).includes(entry.answer)){status('판단 유형에 맞는 정답을 선택해 주세요.');return}
      if((g.type==='headings'||g.type==='people'||g.type==='bank')&&!answers(entry.answer).every(x=>choicesFor(g).some(choice=>normalize(choice)===x))){status('정답을 공유 보기 중에서 선택해 주세요.');return}
      if(g.type==='information'&&!g.sections.some(section=>normalize(section.label)===normalize(entry.answer))){status('정보 연결 정답은 지정한 구역 문자여야 해요.');return}
    }
    const list=ensure(),index=list.findIndex(entry=>entry.id===editingId);
    if(index>=0){g.responses=list[index].responses||{};g.marks=list[index].marks||{};g.reviewNotes=list[index].reviewNotes||{};g.submitted=false;list[index]=g}else list.push(g);
    save();draft=null;editingId=null;status('문제 묶음을 저장했어요.');show('list');
  }
  function renderSolver(groups){
    if(!groups.length){root.append(help('먼저 문제 묶음을 추가해 주세요.'));return}
    root.append(help('답은 입력하는 동안 저장돼요. 제출 전까지 정답은 보이지 않아요.'));
    let total=0,correct=0,marked=0;
    for(const g of groups){
      const section=el('section','','ielts-solve-group');
      section.append(el('h3',types[g.type]||g.type),el('p',g.instructions,'ielts-instruction'));
      if(g.type==='tfng')section.append(help(g.variant==='ynng'?'Yes / No / Not Given':'True / False / Not Given'));
      if(g.type==='mcq'||g.type==='headings'||g.type==='people'||g.type==='bank'){
        const bank=el('div','','ielts-option-bank');bank.append(el('strong','공유 보기'));
        g.options.forEach((choice,i)=>bank.append(el('span',`${g.type==='mcq'?String.fromCharCode(65+i)+'. ':''}${choice}`)));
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
      }else if(g.type==='diagram'){
        const diagram=el('div','','ielts-diagram');
        if(g.diagramKind==='image'&&g.diagramImage){
          diagram.classList.add('ielts-diagram-image');const img=el('img');img.src=g.diagramImage;img.alt='문제 도식';diagram.append(img);
          g.items.forEach((entry,index)=>{const point=el('span',String(index+1),'ielts-diagram-point');point.style.left=`${entry.x??25}%`;point.style.top=`${entry.y??25}%`;diagram.append(point)});
        }else diagram.append(el('p',g.diagramText||''));section.append(diagram);
        g.items.forEach((entry,index)=>{const row=el('div','','ielts-solve-item');row.append(el('strong',entry.prompt||`번호 ${index+1}`),answerControl(g,entry,index));section.append(row)});
      }else g.items.forEach((entry,index)=>{
        const row=el('div','','ielts-solve-item');row.append(el('strong',`${index+1}. ${entry.prompt}`));
        if(entry.wordLimit>0&&['direct','short'].includes(g.type))row.append(help(`NO MORE THAN ${entry.wordLimit} WORD${entry.wordLimit===1?'':'S'}`));
        row.append(answerControl(g,entry,index));section.append(row);
      });
      if(g.submitted){
        for(const entry of g.items){total++;if(g.marks?.[entry.id]===true)correct++;if(typeof g.marks?.[entry.id]==='boolean')marked++}
        section.append(el('p',`${g.items.filter(entry=>g.marks?.[entry.id]===true).length} / ${g.items.length} 직접 확인한 정답`,'ielts-score'));
      }
      root.append(section);
    }
    const actions=el('div','','ielts-actions');
    if(groups.some(g=>!g.submitted))actions.append(button('제출하고 정답 보기',()=>{groups.forEach(g=>g.submitted=true);save();render()},'ielts-primary'));
    else{
      actions.append(el('strong',`직접 확인 ${marked} / ${total}문항 · 맞음 ${correct}개`));
      actions.append(button('다시 풀기',()=>{groups.forEach(g=>{g.submitted=false;g.responses={};g.marks={};g.reviewNotes={}});save();render()}));
    }
    root.append(actions);
  }
  function answerControl(g,entry,index){
    const wrap=el('div','','ielts-answer'),response=g.responses?.[entry.id];
    const set=value=>{g.responses??={};g.responses[entry.id]=value;save();if(g.type==='mcq'&&entry.pickCount>1){wrap.querySelector('.ielts-count').textContent=`${value.length} / ${entry.pickCount}개 선택`}};
    if(g.type==='mcq'){
      const multi=Number(entry.pickCount)>1,chosen=Array.isArray(response)?response:response?[response]:[];
      const options=el('div','','ielts-choice-list');
      g.options.forEach((choice,i)=>{
        const label=el('label'),input=el('input');input.type=multi?'checkbox':'radio';input.name=`ielts-${g.id}-${entry.id}`;
        input.value=String.fromCharCode(65+i);input.checked=chosen.includes(input.value);
        input.disabled=!!g.submitted;
        input.onchange=()=>{
          if(multi){let next=Array.isArray(g.responses?.[entry.id])?[...g.responses[entry.id]]:[];
            next=input.checked?[...next,input.value]:next.filter(x=>x!==input.value);
            if(next.length>entry.pickCount){input.checked=false;return}set(next);
          }else set(input.value);
        };
        label.append(input,el('span',`${String.fromCharCode(65+i)}. ${choice}`));options.append(label);
      });wrap.append(options);
      if(multi)wrap.append(el('small',`${chosen.length} / ${entry.pickCount}개 선택`,'ielts-count'));
    }else if(g.type==='tfng'||matching.has(g.type)||g.type==='bank'){
      const control=el('select');control.append(new Option('선택',''));
      const choices=choicesFor(g);
      choices.forEach(choice=>control.append(new Option(choice,choice)));
      control.value=response||'';control.disabled=!!g.submitted;
      control.onchange=()=>{
        if(matching.has(g.type)&&!g.reuseOptions&&control.value){
          const used=g.items.some(other=>other.id!==entry.id&&g.responses?.[other.id]===control.value);
          if(used){status('이 묶음에서는 같은 보기를 다시 사용할 수 없어요.');control.value=g.responses?.[entry.id]||'';return}
        }set(control.value);
      };wrap.append(control);
    }else{
      const control=el('input');control.type='text';control.value=response||'';
      control.placeholder=`${index+1}번 답`;control.disabled=!!g.submitted;
      control.oninput=event=>set(event.target.value);wrap.append(control);
    }
    if(g.submitted){
      const result=el('div','','ielts-result');
      if(typeof g.marks?.[entry.id]==='boolean')result.classList.add(g.marks[entry.id]?'correct':'incorrect');
      result.append(el('strong','직접 채점'));
      result.append(el('p',`내 답: ${displayAnswer(response)} · 정답: ${entry.answer}`));
      if(entry.alternatives)result.append(el('p',`허용 답안: ${accepted(entry.alternatives).join(', ')}`));
      if(entry.evidence)result.append(el('p',`근거: ${entry.evidence}`));
      if(entry.explanation)result.append(el('p',`해설: ${entry.explanation}`));
      const marking=el('div','','ielts-actions');
      for(const [label,value] of [['맞음',true],['틀림',false]]){
        const control=button(label,()=>{g.marks??={};g.marks[entry.id]=value;save();render()});
        control.setAttribute('aria-pressed',String(g.marks?.[entry.id]===value));marking.append(control);
      }
      result.append(marking);
      result.append(field('내 해설 (선택)',g.reviewNotes?.[entry.id]||'',value=>{g.reviewNotes??={};g.reviewNotes[entry.id]=value;save()},'textarea','왜 맞거나 틀렸는지 기록하세요.'));
      wrap.append(result);
    }
    return wrap;
  }
  function markSections(){
    document.querySelectorAll('#material-body .ielts-section-marker').forEach(node=>node.remove());
    const body=$('#material-body'),news=current();if(!body||!news||news.category!=='news')return;
    const sections=ensure().flatMap(g=>g.type==='headings'||g.type==='information'?g.sections:[]);
    const text=body.textContent||'',unique=new Set();
    for(const section of sections){
      if(!section.start||unique.has(section.label+section.start))continue;unique.add(section.label+section.start);
      const offset=text.toLocaleLowerCase().indexOf(section.start.toLocaleLowerCase());if(offset<0)continue;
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
  return {render,markSections,reset:()=>{mode='list';draft=null;editingId=null}};
}
