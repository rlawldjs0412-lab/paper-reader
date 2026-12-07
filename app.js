import * as pdfjs from './pdf.min.mjs';
import {createMaterialUI,sentenceAround,groupExpressionSources,appendExpressionExample,spokenTranscriptMatches} from './materials.js?v=20261206-saved-expressions-folder';
import {practiceKey,parsePracticeQuestions,matchPracticeQuestions,shufflePracticeQuestions,advancePracticeQueue,compositionCardPool,pickCompositionCards,validateCompositionTask,restorePracticeQueue,unfinishedPassages} from './practice-questions.js?v=20261207-composition-filters';
import {cardMetric,cardLastStudiedAt,compareStudyCards as compareSavedCards} from './study-sort.js?v=20261204-study-date';
import {studyEntryType,parseExpressionImport,locateExpressionImport,isSingleWord} from './expression-import.js?v=20261205-word-lemma';
import {recognitionTranscript} from './speech-dictation.js?v=20261207-continuous-dictation';
pdfjs.GlobalWorkerOptions.workerSrc = './pdf.worker.min.mjs';
const $=s=>document.querySelector(s), box=$('#page'), stage=$('#stage'), canvas=$('#canvas'), layer=$('#text'), marks=$('#marks'), editor=$('#editor');
const folderBackLabel=category=>'← '+({academic:'논문',news:'지문',scripts:'스크립트',essays:'에세이'}[category]||'자료')+' 목록';
const cloud=window.supabase.createClient('https://vopgmwxirlkzmkwawsey.supabase.co','sb_publishable_SbPu-UEo-bN4Xpgv7fushw_DjedtQZ0');
let signedIn=null,cloudTimer,syncing=false;
let pdf, page=1, key='first-paper', notes=[], draft=null, type='word';
const sections=[
  ['big-question','Big Question','이 논문이 다루는 큰 문제는 무엇인가요?'],
  ['background','Background','연구가 필요한 배경을 다섯 문장 이내로 요약해 보세요.'],
  ['specific-question','Specific Question','이번 연구가 구체적으로 답하려는 질문은 무엇인가요?'],
  ['approach','Approach','연구진은 그 질문에 어떻게 접근했나요?'],
  ['methods','Methods','연구 대상, 자료, 실험 또는 분석 방법을 적어보세요.'],
  ['results','Results','핵심 결과와 근거를 적어보세요.'],
  ['answer','Answer','결과가 Specific Question에 어떤 답을 주나요?'],
  ['discussion','Discussion','결론, 해석, 한계와 내 생각을 적어보세요.'],
  ['others','Other Views','다른 연구자들이 이 논문을 어떻게 이야기했나요? 출처도 적어보세요.'],
  ['references','References','더 읽어볼 인용 문헌과 그 이유를 적어보세요.']
];
let summary={},sectionId=sections[0][0];
for(const [,label] of sections){const option=document.createElement('option');option.value=label;$('#tag-options').append(option)}
function loadSummary(){
  try{summary=JSON.parse(localStorage.getItem('reader:summary:'+key))||{}}catch{summary={}}
  for(const [id] of sections)if(typeof summary[id]==='string')summary[id]=summary[id].trim()?[{id:crypto.randomUUID(),text:summary[id]}]:[];
  showSection();
}
function saveSummary(){localStorage.setItem('reader:summary:'+key,JSON.stringify(summary));queueCloudSave();$('#summary-saved').textContent='자동 저장됐어요.'}
function showSection(){
  const section=sections.find(s=>s[0]===sectionId);
  $('#summary-step').textContent='READING NOTE '+(sections.indexOf(section)+1)+' / '+sections.length;
  $('#summary-title').textContent=section[1];$('#summary-prompt').textContent=section[2];
  const root=$('#summary-entries');root.replaceChildren();
  for(const entry of summary[sectionId]||[]){
    const card=document.createElement('article'),input=document.createElement('textarea'),remove=document.createElement('button');
    card.className='summary-entry';input.value=entry.text;input.placeholder='내가 이해한 내용을 적어보세요';input.setAttribute('aria-label',section[1]+' 기록');
    input.oninput=()=>{entry.text=input.value;saveSummary()};
    remove.textContent='삭제';remove.onclick=()=>{if(!confirm('이 기록을 삭제할까요?'))return;summary[sectionId]=summary[sectionId].filter(item=>item.id!==entry.id);saveSummary();showSection()};
    card.append(input,remove);root.append(card);
  }
  $('#summary-nav').value=sectionId;
  renderTags();
}
$('#add-entry').onclick=()=>{summary[sectionId]??=[];summary[sectionId].push({id:crypto.randomUUID(),text:''});saveSummary();showSection();[...document.querySelectorAll('#summary-entries textarea')].at(-1)?.focus()};
for(const [id,label] of sections){const option=document.createElement('option');option.value=id;option.textContent=label;$('#summary-nav').append(option)}
$('#summary-nav').onchange=e=>{sectionId=e.target.value;showSection()};
document.querySelectorAll('[data-panel]').forEach(button=>button.onclick=()=>{
  document.querySelectorAll('[data-panel]').forEach(b=>{const active=b===button;b.classList.toggle('active',active);b.setAttribute('aria-selected',active)});
  document.querySelectorAll('.record-panel').forEach(panel=>panel.hidden=panel.id!==button.dataset.panel);
});
const first={id:'first-paper',title:'Generative AI Without Guardrails Can Harm Learning',kind:'bundled',source:'./education_llm.pdf'};
let papers=[];
let materials=[];
let materialUI;
let wordbook={};
let favorites={};
let reviewContexts=[];
let compositionTasks=[];
try{wordbook=JSON.parse(localStorage.getItem('reader:wordbook'))||{}}catch{wordbook={}}
try{favorites=JSON.parse(localStorage.getItem('reader:favorites'))||{}}catch{favorites={}}
try{reviewContexts=JSON.parse(localStorage.getItem('reader:review-contexts'))||[]}catch{reviewContexts=[]}
try{compositionTasks=JSON.parse(localStorage.getItem('reader:composition-tasks'))||[]}catch{compositionTasks=[]}
for(let i=0;i<localStorage.length;i++){
  const itemKey=localStorage.key(i);
  if(!itemKey?.startsWith('reader:')||itemKey.startsWith('reader:summary:'))continue;
  try{
    const items=JSON.parse(localStorage.getItem(itemKey));
    if(!Array.isArray(items))continue;
    for(const item of items){
      const form=item.form||item.quote;
      if(item.type==='word'&&item.meaning&&/^[a-zA-Z-]+$/.test(form))wordbook[form.toLowerCase()]??=item.meaning;
    }
  }catch{}
}
localStorage.setItem('reader:wordbook',JSON.stringify(wordbook));
try{papers=JSON.parse(localStorage.getItem('reader:papers'))||[]}catch{papers=[]}
try{materials=JSON.parse(localStorage.getItem('reader:materials'))||[]}catch{materials=[]}
if(!papers.some(p=>p.id===first.id))papers.unshift(first);
function savePapers(){localStorage.setItem('reader:papers',JSON.stringify(papers));queueCloudSave()}
function renderCards(){
  const root=$('#cards');root.replaceChildren();
  if(materialUI?.getCategory()!=='academic'){materialUI.renderCards();return}
  for(const paper of papers){
    const card=document.createElement('button');card.className='card';
    const title=document.createElement('strong');title.textContent=paper.title;
    card.append(title);card.style.setProperty('--stack-order',root.children.length);card.onclick=()=>openPaper(paper);root.append(card);
  }
}
function database(){return new Promise((resolve,reject)=>{const req=indexedDB.open('paper-reader-files',1);req.onupgradeneeded=()=>req.result.createObjectStore('files');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function storeFile(id,file){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').put(file,id);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)})}
async function readFile(id){const db=await database();return new Promise((resolve,reject)=>{const req=db.transaction('files').objectStore('files').get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function openPaper(paper){
  status('PDF를 여는 중…');
  let source=paper.source;
  if(paper.kind==='file'){
    let file=await readFile(paper.id);
    if(!file&&signedIn){const result=await cloud.storage.from('paper-pdfs').download(signedIn.id+'/'+paper.id+'.pdf');if(result.error)throw result.error;file=result.data;await storeFile(paper.id,file)}
    if(!file){status('이 기기에 PDF가 없어요. 로그인 후 다시 열어 보세요.');return}
    source={data:await file.arrayBuffer()};
  }
  // shortcut: this publisher URL uses the bundled open PDF; add a resolver for other publisher pages.
  if(typeof source==='string'&&source.includes('10.1073/pnas.2422633122'))source='./education_llm.pdf';
  await open(source,typeof paper.source==='string'&&paper.source.includes('10.1073/pnas.2422633122')?'first-paper':paper.id,paper.title);
  if(typeof paper.source==='string'&&paper.source.includes('10.1073/pnas.2422633122'))status('학술지 PDF 링크가 차단되어 저자가 공개한 PDF로 열었어요.');
}
const status=s=>{$('#status').textContent=s};
materialUI=createMaterialUI({
  getItems:()=>materials,
  addItem:item=>{materials.push(item);localStorage.setItem('reader:materials',JSON.stringify(materials));queueCloudSave()},
  saveItems:()=>{localStorage.setItem('reader:materials',JSON.stringify(materials));queueCloudSave();renderContinuePanel()},
  deleteItem:id=>{const item=materials.find(value=>value.id===id);if(item){item.deletedAt=Date.now();item.updatedAt=item.deletedAt}localStorage.setItem('reader:materials',JSON.stringify(materials));queueCloudSave()},
  status,
  translate:translateText,
  speak:speakWord,
  findSaved:findSavedQuote,
  openSaved:openSavedQuote,
  renderAcademicCards:renderCards,
  activate:item=>{
    $('#library').hidden=!!item;$('#reader-shell').hidden=true;$('#wordbook-view').hidden=true;
    $('#material-view').hidden=!item;$('#home').hidden=!item;$('#title').textContent=item?.title||'';
    if(item)$('#home').textContent=folderBackLabel(item.category);
    $('#toc').hidden=true;$('#prev').hidden=true;$('#next').hidden=true;$('#counter').textContent='';
    $('#pdf-upload').hidden=!!item||materialUI.getCategory()!=='academic';
  }
});
function persist(){localStorage.setItem('reader:'+key,JSON.stringify(notes));queueCloudSave()}
function load(){try{notes=(JSON.parse(localStorage.getItem('reader:'+key))||[]).map(n=>({...n,type:n.type==='translation'?'sentence':n.type==='insight'?'memo':n.type}))}catch{notes=[]}list();renderTags()}
async function renderToc(doc){
  const toc=$('#toc');toc.replaceChildren(new Option('목차를 읽는 중…',''));
  const outline=await doc.getOutline();if(doc!==pdf)return;
  toc.replaceChildren(new Option('목차에서 이동',''));
  if(!outline?.length){
    const seen=new Set();
    for(let number=1;number<=doc.numPages;number++){
      if(doc!==pdf)return;
      const content=await (await doc.getPage(number)).getTextContent();
      const sizes=content.items.map(item=>Math.abs(item.height)||Math.hypot(item.transform?.[2]||0,item.transform?.[3]||0)).filter(Boolean).sort((a,b)=>a-b);
      const body=sizes[Math.floor(sizes.length/2)]||10,lines=[];let line=null;
      for(const item of content.items){
        const text=item.str?.trim();if(!text)continue;
        const x=item.transform?.[4]||0,y=item.transform?.[5]||0,size=Math.abs(item.height)||body;
        if(!line||Math.abs(y-line.y)>Math.max(2,body*.25)||x<line.lastX-body||x-line.lastX>body*20){line={text,y,lastX:x+(item.width||0),size};lines.push(line)}
        else{line.text+=(line.text.endsWith('-')?'':' ')+text;line.lastX=x+(item.width||0);line.size=Math.max(line.size,size)}
        if(item.hasEOL)line=null;
      }
      for(const item of lines){
        const title=item.text.replace(/\s+/g,' ').trim();
        if(title.length<4||title.length>90||/[.!?]$/.test(title))continue;
        const named=/^(?:abstract|introduction|background|related work|literature review|materials and methods|methods?|results?|discussion|conclusions?|references|appendix|supplementary materials)\b/i.test(title);
        const numbered=/^(?:\d{1,2}(?:\.\d{1,2}){0,2}|[A-D])\.?\s+[A-Z]/.test(title);
        if(!named&&!(numbered&&item.size>=body*1.07)&&!(number<=2&&item.size>=body*1.45))continue;
        const id=title.toLowerCase();if(seen.has(id))continue;seen.add(id);
        toc.add(new Option(title,number));
      }
    }
    if(toc.options.length===1)toc.add(new Option('이 PDF에서 제목을 찾지 못했어요',''));
    return;
  }
  async function addItems(items,depth){
    for(const item of items){
      if(doc!==pdf)return;
      const dest=typeof item.dest==='string'?await doc.getDestination(item.dest):item.dest;
      const ref=dest?.[0];let target=null;
      if(Number.isInteger(ref))target=ref+1;
      else if(ref&&typeof ref==='object')try{target=await doc.getPageIndex(ref)+1}catch{}
      if(target&&target<=doc.numPages){const option=new Option('— '.repeat(depth)+item.title,target);toc.add(option)}
      if(item.items?.length)await addItems(item.items,depth+1);
    }
  }
  await addItems(outline,0);
}
$('#toc').onchange=event=>{const target=Number(event.target.value);if(target>=1&&target<=pdf.numPages){page=target;render()}event.target.value=''};
async function open(source,id,title){try{pdf=await pdfjs.getDocument(source).promise;key=id;page=1;$('#title').textContent=title;$('#library').hidden=true;$('#wordbook-view').hidden=true;$('#reader-shell').hidden=false;$('#home').hidden=false;$('#home').textContent=folderBackLabel('academic');$('#toc').hidden=false;$('#prev').hidden=false;$('#next').hidden=false;load();loadSummary();await render();renderToc(pdf).catch(error=>{console.error(error);$('#toc').replaceChildren(new Option('목차를 읽지 못했어요',''))});status('본문에서 텍스트를 선택해 보세요.')}catch(e){console.error(e);status('이 링크의 PDF를 열지 못했어요. PDF 파일로 추가해 주세요.')}}
async function render(){
  if(!pdf)return;closeEditor();
  const current=page, p=await pdf.getPage(page);if(current!==page)return;
  const width=p.getViewport({scale:1}).width, v=p.getViewport({scale:Math.min(1.5,Math.max(300,stage.clientWidth-40)/width)});
  box.style.setProperty('--total-scale-factor',String(v.scale));
  box.style.width=v.width+'px';box.style.height=v.height+'px';
  const d=devicePixelRatio||1;canvas.width=Math.ceil(v.width*d);canvas.height=Math.ceil(v.height*d);canvas.style.width=v.width+'px';canvas.style.height=v.height+'px';
  await p.render({canvasContext:canvas.getContext('2d'),viewport:v,transform:[d,0,0,d,0,0]}).promise;
  layer.replaceChildren();await new pdfjs.TextLayer({textContentSource:p.streamTextContent(),container:layer,viewport:v}).render();
  $('#counter').textContent=page+' / '+pdf.numPages;$('#prev').disabled=page===1;$('#next').disabled=page===pdf.numPages;backfillVisibleContexts();draw();stage.scrollTop=0;
}
function contextTokens(){
  const ref=box.getBoundingClientRect();
  return [...layer.querySelectorAll('span')].filter(span=>span.firstChild?.nodeType===Node.TEXT_NODE&&span.textContent.trim()).map(span=>{
    const rect=span.getBoundingClientRect();
    return {span,text:span.textContent,x:(rect.left-ref.left)/ref.width,y:(rect.top-ref.top)/ref.height,w:rect.width/ref.width,h:rect.height/ref.height};
  });
}
function sentenceFromTokens(tokens,index,offset,wordLength){
  if(index<0||!tokens[index])return null;
  const nearby=(a,b)=>{
    const large=Math.max(a.h,b.h),small=Math.min(a.h,b.h);
    return large>0&&small/large>.64&&Math.abs(a.y-b.y)<large*2.4;
  };
  let first=index,last=index;
  while(first>0&&index-first<16&&nearby(tokens[first-1],tokens[first]))first--;
  while(last<tokens.length-1&&last-index<16&&nearby(tokens[last],tokens[last+1]))last++;
  let joined='',position=0;
  for(let i=first;i<=last;i++){
    const part=tokens[i].text;
    if(joined&&!/\s$/.test(joined)&&!/^\s/.test(part))joined+=' ';
    if(i===index)position=joined.length+offset;
    joined+=part;
  }
  let start=0,end=joined.length;
  for(const match of joined.matchAll(/[.!?](?=\s|$)/g)){
    if(match.index<position)start=match.index+1;
    else if(match.index>=position+wordLength){end=match.index+1;break}
  }
  if(end-start>500){start=Math.max(start,position-200);end=Math.min(end,position+wordLength+220)}
  const raw=joined.slice(start,end),leading=raw.length-raw.trimStart().length,context=raw.trim();
  if(!context)return null;
  return {context,contextIndex:Math.max(0,position-start-leading)};
}
function contextForRange(range){
  const tokens=contextTokens(),span=range.startContainer.parentElement?.closest('#text span');
  return sentenceFromTokens(tokens,tokens.findIndex(token=>token.span===span),range.startOffset,range.toString().length);
}
function contextForNote(tokens,note){
  const word=note.quote?.toLowerCase(),target=note.rects?.[0];
  if(!word||!target)return null;
  let best=null;
  for(let i=0;i<tokens.length;i++){
    const token=tokens[i],lower=token.text.toLowerCase();let at=lower.indexOf(word);
    while(at!==-1){
      const before=at===0||!/\w/.test(lower[at-1]),after=at+word.length===lower.length||!/\w/.test(lower[at+word.length]);
      if(before&&after){
        const x=token.x+token.w*at/Math.max(1,token.text.length),score=Math.abs(x-target.x)+2*Math.abs(token.y-target.y);
        if(!best||score<best.score)best={i,at,score};
      }
      at=lower.indexOf(word,at+1);
    }
  }
  return best?sentenceFromTokens(tokens,best.i,best.at,word.length):null;
}
function backfillVisibleContexts(){
  const tokens=contextTokens();let changed=false;
  for(const note of notes){
    if(note.type!=='word'||note.page!==page||note.context)continue;
    const context=contextForNote(tokens,note);
    if(context){Object.assign(note,context);changed=true}
  }
  if(changed)persist();
}
function addMark(note,r){const b=document.createElement('span');b.className='mark '+note.type;b.title=note.meaning||note.memo||note.quote;b.style.cssText='left:'+r.x*100+'%;top:'+r.y*100+'%;width:'+r.w*100+'%;height:'+r.h*100+'%';b.note=note;marks.append(b);return b}
function draw(){
  marks.replaceChildren();
  for(const note of notes.filter(n=>n.page===page)){
    for(const r of note.rects||[])addMark(note,r);
  }
}
async function jumpNote(n){page=n.page;await render();const mark=[...marks.children].find(b=>b.note.id===n.id)||[...marks.children].find(b=>b.title===(n.meaning||n.memo||n.quote));if(mark)mark.scrollIntoView({block:'center'});edit(n,mark?.getBoundingClientRect()||box.getBoundingClientRect())}
function renderTags(){
  $('#related-tags summary').textContent='관련 표시 '+notes.filter(n=>n.section===sectionId).length+'개';
  for(const [target,items] of [['#section-tags',notes.filter(n=>n.section===sectionId)],['#all-tags',notes.filter(n=>n.section)]]){
    const root=$(target);root.replaceChildren();
    for(const n of items){const b=document.createElement('button');b.className='tag';const label=sections.find(s=>s[0]===n.section)?.[1]||'';b.textContent=label+' · '+n.page+'쪽 · '+n.quote;b.onclick=()=>jumpNote(n);root.append(b)}
    if(!items.length)root.textContent='연결한 구절이 없어요.';
  }
}
function list(){
  const root=$('#notes');root.replaceChildren();
  for(const n of notes){
    const row=document.createElement('div'),b=document.createElement('button'),a=document.createElement('small'),q=document.createElement('strong'),m=document.createElement('span');
    row.className='note-row';b.className='note';
    a.textContent=({word:'단어',expression:'표현',sentence:'문장',memo:'메모'})[n.type]+' · '+n.page+'쪽';q.textContent=n.form||n.quote;
    m.textContent=n.type==='word'?(n.meaning||wordbook[(n.form||n.quote).toLowerCase()]||n.memo||'한국어 뜻 미입력'):n.type==='sentence'||n.type==='expression'?(n.meaning||n.memo||'뜻·해석 미입력'):(n.memo||'연결한 논문 정리에서 확인');
    b.append(a,q,m);b.onclick=()=>jumpNote(n);row.append(b);
    if(n.type==='word'||n.type==='expression'||n.type==='sentence'){
      const listen=document.createElement('button');listen.type='button';listen.className='note-listen';
      listen.textContent='🔊';listen.title=n.quote+' 발음 듣기';listen.setAttribute('aria-label',n.quote+' 발음 듣기');
      listen.onclick=()=>speakWord(n.quote);row.append(listen);
    }
    root.append(row);
  }
}
let hideMeanings=true,favoriteOnly=false,collectionCategory='academic',collectionType='words';
let selectedCards=new Set(),selectingCards=false,practiceQueue=[],practiceSessionCards=[],practiceTotal=0,practiceResult=null;
let compositionMode=null,activeCompositionTask=null,editingCompositionId=null;
const practiceDraftKey='reader:practice-draft',compositionDraftKey='reader:composition-draft',compositionSetupKey='reader:composition-setup';
function readDraft(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
function clearDraft(key){localStorage.removeItem(key);renderContinuePanel()}
function writeDraft(key,value){localStorage.setItem(key,JSON.stringify(value));renderContinuePanel()}
let contextFillPromise=null,contextLoading=false;
function paperKey(paper){return paper.source?.includes?.('10.1073/pnas.2422633122')?'first-paper':paper.id}
function normalizeSavedQuote(quote){return (quote||'').trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'').replace(/\s+/g,' ').toLocaleLowerCase('en')}
function findSavedQuote(kind,quote){
  const target=normalizeSavedQuote(quote);if(!target)return null;
  const found=[];
  for(const paper of papers){
    let items=[];try{items=JSON.parse(localStorage.getItem('reader:'+paperKey(paper)))||[]}catch{}
    for(const note of items){
      if((kind==='term'?['word','expression'].includes(note.type):note.type==='sentence')&&normalizeSavedQuote(note.quote)===target)
        found.push({kind:'paper',paper,note,time:note.createdAt||0});
    }
  }
  for(const item of materials.filter(value=>!value.deletedAt))for(const entry of item.expressions||[]){
    const isSentence=entry.kind==='sentence'||entry.kind==='mimic';
    if((kind==='term'?!isSentence&&entry.kind!=='memo':isSentence)&&normalizeSavedQuote(entry.quote)===target)
      found.push({kind:'material',item,entry,time:entry.createdAt||item.createdAt||item.updatedAt||0});
  }
  return found.sort((a,b)=>a.time-b.time)[0]||null;
}
async function openSavedQuote(saved){
  if(!saved)return;
  closeEditor();
  if(saved.kind==='material'){
    materialUI.openEntry(saved.item,saved.entry);
    return;
  }
  await openPaper(saved.paper);
  if(key===paperKey(saved.paper))await jumpNote(saved.note);
}
function collectedWords(){
  const found=new Map();
  for(const paper of papers){
    let items=[];try{items=JSON.parse(localStorage.getItem('reader:'+paperKey(paper)))||[]}catch{}
    for(const note of items){
      if(note.type!=='word'||!note.quote?.trim())continue;
      const id=(note.form||note.quote).trim().toLowerCase();
      if(!found.has(id))found.set(id,{word:id,meaning:'',sources:[]});
      const item=found.get(id);item.meaning=item.meaning||note.meaning||wordbook[id]||wordbook[note.quote.toLowerCase()]||'';
      item.sources.push({paper,note});
    }
  }
  return [...found.values()].sort((a,b)=>a.word.localeCompare(b.word,'en'));
}
function collectedPdfExpressions(){
  const found=new Map();
  for(const paper of papers){
    let items=[];try{items=JSON.parse(localStorage.getItem('reader:'+paperKey(paper)))||[]}catch{}
    for(const note of items){
      if(note.type!=='expression'||!note.quote?.trim())continue;
      const form=note.form||note.quote,id=form.trim().toLocaleLowerCase('en');
      if(!found.has(id))found.set(id,{word:form,meaning:note.meaning||'',sources:[],favoriteKey:'pdf-expression:'+id});
      const item=found.get(id);if(!item.meaning)item.meaning=note.meaning||'';
      item.sources.push({paper,note});
    }
  }
  return [...found.values()];
}
function collectedSentences(){
  const found=[];
  for(const paper of papers){
    let items=[];try{items=JSON.parse(localStorage.getItem('reader:'+paperKey(paper)))||[]}catch{}
    for(const note of items)if(note.type==='sentence'&&note.quote?.trim())found.push({paper,note});
  }
  return found.sort((a,b)=>(b.note.createdAt||0)-(a.note.createdAt||0));
}
function visibleWords(items=collectedWords()){
  const query=$('#word-search').value.trim().toLowerCase(),paperId=$('#paper-filter').value;
  return items.map(item=>({...item,sources:paperId?item.sources.filter(source=>source.paper.id===paperId):item.sources})).filter(item=>
    item.sources.length&&(!favoriteOnly||favorites[item.favoriteKey||item.word]?.value)&&(!query||item.word.toLowerCase().includes(query)||item.meaning.toLowerCase().includes(query))
  );
}
function refreshPaperFilter(){
  const select=$('#paper-filter'),selected=select.value;
  select.replaceChildren(new Option('모든 논문',''));
  for(const paper of papers)select.add(new Option(paper.title,paper.id));
  select.value=papers.some(p=>p.id===selected)?selected:'';
}
function saveFavorite(word,value){
  favorites[word]={value,updatedAt:Date.now()};
  localStorage.setItem('reader:favorites',JSON.stringify(favorites));
  queueCloudSave();renderWordbook();
}
function refreshMaterialFilter(){
  const select=$('#material-filter'),selected=select.value;
  select.replaceChildren(new Option('모든 자료',''));
  for(const item of materials.filter(value=>value.category===collectionCategory&&!value.deletedAt))select.add(new Option(item.title,item.id));
  select.value=materials.some(item=>item.id===selected&&item.category===collectionCategory&&!item.deletedAt)?selected:'';
}
const materialCardId=(category,type,form)=>'material:'+category+':'+type+':'+practiceKey(form);
function collectionCards(type=collectionType,category=collectionCategory){
  if(category==='academic')return type==='words'
    ?collectedWords().map(group=>({id:'word:'+group.word,category,type,form:group.word,sources:group.sources,entry:group.sources[0]?.note,paper:true}))
    :type==='expressions'?collectedPdfExpressions().map(group=>({id:'pdf-expression:'+group.word.toLocaleLowerCase('en'),category,type,form:group.word,sources:group.sources,entry:group.sources[0]?.note,paper:true}))
    :collectedSentences().map(source=>({id:'sentence:'+source.note.id,category,type,form:source.note.form||source.note.quote,forms:[source.note.quote],sources:[source],entry:source.note,paper:true}));
  const entries=materials.filter(item=>item.category===category&&!item.deletedAt)
    .flatMap(item=>(item.expressions||[]).filter(entry=>studyEntryType(entry)===type).map(entry=>({item,entry})));
  return groupExpressionSources(entries).map(group=>({id:materialCardId(category,type,group.form),category,type,form:group.form,forms:group.sources.map(({entry})=>entry.form||entry.quote),sources:group.sources,entry:group.sources[0]?.entry,paper:false}));
}
function allCollectionCards(){return ['academic','news','scripts','essays'].flatMap(category=>['words','expressions','sentences'].flatMap(type=>collectionCards(type,category)))}
function cardQuestions(card){return card.sources.flatMap(source=>(source.note||source.entry).practiceQuestions||[])}
function compareStudyCards(a,b){return compareSavedCards(a,b,$('#practice-sort').value)}
function sortCards(cards){return cards.sort(compareStudyCards)}
function addPracticeControls(card,model){
  const questions=cardQuestions(model),footer=document.createElement('small'),selected=selectedCards.has(model.id);
  const selectable=compositionMode!==null||selectingCards&&!!questions.length;
  card.classList.toggle('practice-selectable',selectable);
  card.classList.toggle('practice-selected',selected);
  if(selectable){
    card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-pressed',String(selected));
    card.setAttribute('aria-label',model.form+' '+(selected?'선택됨':'선택하기'));
    const toggle=()=>{if(selectedCards.has(model.id))selectedCards.delete(model.id);else selectedCards.add(model.id);card.classList.toggle('practice-selected',selectedCards.has(model.id));card.setAttribute('aria-pressed',String(selectedCards.has(model.id)));if(compositionMode)saveCompositionSetup();updatePracticeStart()};
    card.onclick=event=>{if(!event.target.closest('button,a,input,textarea,select,label'))toggle()};
    card.onkeydown=event=>{if(event.target===card&&(event.key==='Enter'||event.key===' ')){event.preventDefault();toggle()}};
  }
  const studiedAt=cardLastStudiedAt(model);
  footer.className='practice-count';footer.textContent='완료 '+cardMetric(model,'practiceCompletions')+'회 · 최종 학습 '+(studiedAt?new Date(studiedAt).toLocaleDateString('ko-KR'):'기록 없음');card.append(footer);
}
function updatePracticeStart(){
  const count=selectedCards.size;$('#practice-start').textContent='선택한 카드 풀기 ('+count+')';$('#practice-start').disabled=!count;
  $('#practice-start').hidden=!selectingCards||!!compositionMode;
  $('#practice-select-mode').hidden=!!compositionMode;
  $('#practice-add').hidden=!!compositionMode;
  $('#practice-select-mode').textContent=selectingCards?'선택 마치기':'카드 선택하기';
  $('#practice-select-mode').setAttribute('aria-pressed',String(selectingCards));
  if(compositionMode)renderCompositionSelection();
}
function renderMaterialCollection(){
  const query=$('#word-search').value.trim().toLowerCase(),sourceId=$('#material-filter').value;
  const entries=materials.filter(item=>item.category===collectionCategory&&!item.deletedAt)
    .flatMap(item=>(item.expressions||[]).filter(entry=>studyEntryType(entry)===collectionType).map(entry=>({item,entry})));
  const grouped=groupExpressionSources(entries);
  const shown=sortCards(grouped.map(group=>({...group,allSources:group.sources,sources:group.sources.filter(({item})=>!sourceId||item.id===sourceId),entry:group.sources[0]?.entry})))
    .filter(group=>group.sources.length&&(!favoriteOnly||group.sources.some(({entry})=>favorites['material:'+entry.id]?.value))
      &&(!query||[group.form,...group.sources.flatMap(({item,entry})=>[entry.quote,entry.meaning,entry.memo,entry.context,item.title])].some(value=>value?.toLowerCase().includes(query))));
  $('#word-count').textContent=shown.length+' / '+grouped.length+'개 '+({words:'단어',expressions:'표현 형태',sentences:'문장 형태'})[collectionType];
  const root=$('#word-list');root.replaceChildren();
  if(!shown.length){root.textContent=entries.length?'조건에 맞는 기록이 없어요.':'아직 저장한 '+({words:'단어',expressions:'표현',sentences:'문장'})[collectionType]+'이 없어요. 본문에서 글을 선택해 보세요.';return}
  for(const {form,sources,allSources} of shown){
    const {entry}=sources[0];
    const card=document.createElement('article'),head=document.createElement('div'),quote=document.createElement('strong'),headActions=document.createElement('div'),favorite=document.createElement('button'),listen=document.createElement('button');
    card.className='word-card';head.className='word-card-head';headActions.className='word-card-head-actions';
    quote.textContent=form;
    const active=sources.some(({entry})=>favorites['material:'+entry.id]?.value);
    favorite.className='favorite'+(active?' active':'');favorite.textContent=active?'★':'☆';favorite.title=active?'즐겨찾기 해제':'즐겨찾기 추가';
    favorite.setAttribute('aria-label',form+' '+favorite.title);favorite.setAttribute('aria-pressed',String(active));
    favorite.onclick=()=>{for(const {entry} of sources)favorites['material:'+entry.id]={value:!active,updatedAt:Date.now()};localStorage.setItem('reader:favorites',JSON.stringify(favorites));queueCloudSave();renderWordbook()};
    listen.textContent='🔊';listen.title=form+' 발음 듣기';listen.setAttribute('aria-label',form+' 발음 듣기');
    listen.onclick=()=>speakWord(form);
    headActions.append(favorite,listen);head.append(quote,headActions);card.append(head);
    const meaning=document.createElement('p');meaning.textContent=entry.meaning||entry.memo||'뜻·해석 미입력';card.append(meaning);
    const examples=document.createElement('div');examples.className='collection-examples';
    for(const {item,entry} of sources){
      const row=document.createElement('div'),line=document.createElement('div'),context=document.createElement('span'),expand=document.createElement('button'),origin=document.createElement('small'),original=document.createElement('button');
      row.className='collection-example';line.className='collection-example-line';context.className='collection-example-text';
      appendExpressionExample(context,entry.context||sentenceAround(item.body,entry.start,entry.end)||entry.quote,entry.quote);
      expand.type='button';expand.textContent='…';expand.setAttribute('aria-label','예문 전체 보기');expand.setAttribute('aria-expanded','false');
      expand.onclick=()=>{const open=row.classList.toggle('expanded');expand.textContent=open?'접기':'…';expand.setAttribute('aria-expanded',String(open))};
      origin.className='word-context-source';origin.textContent=item.title;original.type='button';original.textContent='본문으로';original.onclick=()=>materialUI.openEntry(item,entry);
      line.append(context,expand);row.append(line,origin,original);examples.append(row);
    }
    card.append(examples);
    if(entry.memo&&entry.meaning){const note=document.createElement('p');note.className='collection-note';note.textContent=entry.memo;card.append(note)}
    if(entry.refined){const refined=document.createElement('p');refined.className='collection-refined';refined.textContent='더 세련된 표현 · '+entry.refined;card.append(refined)}
    const actions=document.createElement('div');actions.className='word-actions';
    const edit=document.createElement('button'),editForm=document.createElement('form'),formLabel=document.createElement('label'),formInput=document.createElement('input'),meaningLabel=document.createElement('label'),meaningInput=document.createElement('textarea'),saveEdit=document.createElement('button'),cancelEdit=document.createElement('button');
    edit.type='button';edit.textContent=collectionType==='words'?'원형·뜻 수정':'형태·뜻 수정';
    editForm.className='collection-edit-form';editForm.hidden=true;
    formLabel.textContent=collectionType==='sentences'?'문장 형태':collectionType==='words'?'원형':'표현 형태';formInput.type='text';formInput.required=true;formInput.value=form;formLabel.append(formInput);
    meaningLabel.textContent='한국어 뜻';meaningInput.required=true;meaningInput.value=entry.meaning||'';meaningLabel.append(meaningInput);
    saveEdit.type='submit';saveEdit.textContent='변경 저장';cancelEdit.type='button';cancelEdit.textContent='취소';
    edit.onclick=()=>{editForm.hidden=false;edit.hidden=true;formInput.focus()};
    cancelEdit.onclick=()=>{editForm.hidden=true;edit.hidden=false;formInput.value=form;meaningInput.value=entry.meaning||''};
    editForm.onsubmit=event=>{
      event.preventDefault();const nextForm=formInput.value.trim(),nextMeaning=meaningInput.value.trim();
      if(!nextForm||!nextMeaning)return;
      if(collectionType==='words'&&!isSingleWord(nextForm)){status('원형에는 단어 하나를 적어 주세요.');formInput.focus();return}
      for(const {item,entry} of allSources){entry.form=nextForm;entry.meaning=nextMeaning;item.updatedAt=Date.now()}
      localStorage.setItem('reader:materials',JSON.stringify(materials));queueCloudSave();renderWordbook();status('형태와 뜻을 수정했어요. 본문 예문은 그대로 남아 있어요.');
    };
    editForm.append(formLabel,meaningLabel,saveEdit,cancelEdit);actions.append(edit);
    card.append(actions,editForm);addPracticeControls(card,{id:materialCardId(collectionCategory,collectionType,form),category:collectionCategory,type:collectionType,form,sources:allSources});root.append(card);
  }
}
function renderAcademicSentences(){
  const all=collectedSentences(),query=$('#word-search').value.trim().toLowerCase(),paperId=$('#paper-filter').value;
  const shown=all.filter(({paper,note})=>(!paperId||paper.id===paperId)
    &&(!favoriteOnly||favorites['sentence:'+note.id]?.value)
    &&(!query||[note.quote,note.meaning,note.memo,paper.title].some(value=>value?.toLowerCase().includes(query))))
    .sort((a,b)=>compareStudyCards({form:a.note.quote,sources:[a]},{form:b.note.quote,sources:[b]}));
  $('#word-count').textContent=shown.length+' / '+all.length+'개 문장';
  const root=$('#word-list');root.replaceChildren();
  if(!shown.length){root.textContent=all.length?'조건에 맞는 문장이 없어요.':'하이라이트한 문장이 아직 없어요.';return}
  for(const {paper,note} of shown){
    const card=document.createElement('article'),head=document.createElement('div'),quote=document.createElement('strong'),headActions=document.createElement('div'),favorite=document.createElement('button'),listen=document.createElement('button');
    card.className='word-card';head.className='word-card-head';headActions.className='word-card-head-actions';quote.textContent=note.quote;
    const favoriteKey='sentence:'+note.id,active=!!favorites[favoriteKey]?.value;
    favorite.className='favorite'+(active?' active':'');favorite.textContent=active?'★':'☆';favorite.title=active?'즐겨찾기 해제':'즐겨찾기 추가';
    favorite.setAttribute('aria-label',note.quote+' '+favorite.title);favorite.setAttribute('aria-pressed',String(active));
    favorite.onclick=()=>saveFavorite(favoriteKey,!active);
    listen.textContent='🔊';listen.title=note.quote+' 발음 듣기';listen.setAttribute('aria-label',note.quote+' 발음 듣기');listen.onclick=()=>speakWord(note.quote);
    headActions.append(favorite,listen);head.append(quote,headActions);card.append(head);
    const meaning=document.createElement('p');meaning.textContent=note.meaning||'해석 미입력';card.append(meaning);
    if(note.memo){const memo=document.createElement('p');memo.className='collection-note';memo.textContent=note.memo;card.append(memo)}
    const origin=document.createElement('small');origin.className='word-context-source';origin.textContent=paper.title+' · '+note.page+'쪽';card.append(origin);
    const actions=document.createElement('div'),original=document.createElement('button');actions.className='word-actions';original.textContent='본문으로';
    original.onclick=async()=>{await openPaper(paper);if(key===paperKey(paper))await jumpNote(note)};
    actions.append(original);card.append(actions);addPracticeControls(card,{id:'sentence:'+note.id,form:note.quote,sources:[{paper,note}]});root.append(card);
  }
}
let pronunciationRequest=0;
async function speakWord(word){
  if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)){status('이 브라우저는 음성 발음을 지원하지 않아요.');return}
  const request=++pronunciationRequest;
  speechSynthesis.cancel();
  let voices=speechSynthesis.getVoices();
  if(!voices.length)voices=await new Promise(resolve=>{
    const ready=()=>{clearTimeout(timer);speechSynthesis.removeEventListener('voiceschanged',ready);resolve(speechSynthesis.getVoices())};
    const timer=setTimeout(ready,1500);
    speechSynthesis.addEventListener('voiceschanged',ready);
  });
  if(request!==pronunciationRequest)return;
  const english=voices.filter(voice=>/^en[-_]/i.test(voice.lang));
  const preferred=['Samantha','Google US English'];
  const voice=preferred.map(name=>english.find(item=>item.name===name||item.name.startsWith(name+' '))).find(Boolean)||english.find(item=>/^en[-_]US$/i.test(item.lang))||english[0];
  const utterance=new SpeechSynthesisUtterance(word);
  utterance.lang='en-US';if(voice)utterance.voice=voice;utterance.rate=1;utterance.pitch=1;utterance.volume=1;
  utterance.onstart=()=>status('발음 음성: '+(voice?.name||'기본 영어 음성'));
  utterance.onerror=()=>status('발음을 재생하지 못했어요.');
  speechSynthesis.speak(utterance);
}
function renderWordbook(){
  $('#wordbook-view').dataset.category=collectionCategory;
  $('#wordbook-view').dataset.collectionType=collectionType;
  $('#home').textContent=folderBackLabel(collectionCategory);
  for(const tab of document.querySelectorAll('#collection-tabs button')){
    const selected=tab.dataset.collection===collectionCategory;tab.classList.toggle('active',selected);tab.setAttribute('aria-selected',String(selected));
  }
  for(const tab of document.querySelectorAll('#collection-type-tabs button')){
    const selected=tab.dataset.collectionType===collectionType;tab.classList.toggle('active',selected);tab.setAttribute('aria-selected',String(selected));
  }
  $('#paper-filter').hidden=collectionCategory!=='academic';$('#material-filter').hidden=collectionCategory==='academic';
  $('#favorite-filter').textContent=favoriteOnly?'★ 즐겨찾기만':'☆ 즐겨찾기만';
  $('#favorite-filter').classList.toggle('active',favoriteOnly);
  $('#favorite-filter').setAttribute('aria-pressed',String(favoriteOnly));
  updatePracticeStart();
  if(collectionCategory!=='academic'){renderMaterialCollection();return}
  if(collectionType==='sentences'){renderAcademicSentences();return}
  const words=collectionType==='expressions'?collectedPdfExpressions():collectedWords(),shown=visibleWords(words).sort((a,b)=>compareStudyCards({form:a.word,sources:a.sources},{form:b.word,sources:b.sources}));
  $('#word-count').textContent=shown.length+' / '+words.length+'개 '+(collectionType==='expressions'?'표현':'단어');
  $('#study-toggle').textContent=hideMeanings?'뜻 모두 보기':'뜻 가리기';
  const root=$('#word-list');root.replaceChildren();
  if(!shown.length){root.textContent=words.length?'조건에 맞는 단어가 없어요.':'하이라이트한 단어가 아직 없어요.';return}
  for(const item of shown){
    const card=document.createElement('article'),head=document.createElement('div'),word=document.createElement('strong'),headActions=document.createElement('div'),favorite=document.createElement('button'),listen=document.createElement('button'),meaning=document.createElement('p'),actions=document.createElement('div');
    card.className='word-card';head.className='word-card-head';headActions.className='word-card-head-actions';actions.className='word-actions';
    word.textContent=item.word;
    const favoriteKey=item.favoriteKey||item.word;
    favorite.className='favorite'+(favorites[favoriteKey]?.value?' active':'');favorite.textContent=favorites[favoriteKey]?.value?'★':'☆';favorite.title=favorites[favoriteKey]?.value?'즐겨찾기 해제':'즐겨찾기 추가';favorite.setAttribute('aria-label',item.word+' '+favorite.title);favorite.setAttribute('aria-pressed',String(!!favorites[favoriteKey]?.value));
    favorite.onclick=()=>saveFavorite(favoriteKey,!favorites[favoriteKey]?.value);
    listen.textContent='🔊';listen.title='영어 발음 듣기';listen.setAttribute('aria-label',item.word+' 발음 듣기');listen.onclick=()=>speakWord(item.word);
    headActions.append(favorite,listen);head.append(word,headActions);card.append(head);
    meaning.textContent=item.meaning||'뜻 미입력';meaning.hidden=hideMeanings&&!!item.meaning;card.append(meaning);
    if(meaning.hidden){const reveal=document.createElement('button');reveal.textContent='뜻 보기';reveal.onclick=()=>{meaning.hidden=false;reveal.hidden=true};actions.append(reveal)}
    const contexts=item.sources.filter(source=>source.note.context).slice(0,2);
    for(const source of contexts){
      const sentence=document.createElement('p'),origin=document.createElement('small');
      sentence.className='word-context';sentence.textContent=source.note.context;
      origin.className='word-context-source';origin.textContent=source.paper.title+' · '+source.note.page+'쪽';
      card.append(sentence,origin);
    }
    if(!contexts.length){const pending=document.createElement('p');pending.className='word-context';pending.textContent=contextLoading?'본문 문장을 찾는 중…':'문장을 찾지 못했어요. 본문에서 확인해 주세요.';card.append(pending)}
    const firstSource=contexts[0]||item.sources[0];
    const original=document.createElement('button');original.textContent='본문으로';original.onclick=async()=>{await openPaper(firstSource.paper);if(key===paperKey(firstSource.paper))await jumpNote(firstSource.note)};
    actions.append(original);card.append(actions);addPracticeControls(card,{id:collectionType==='expressions'?'pdf-expression:'+item.word.toLocaleLowerCase('en'):'word:'+item.word,form:item.word,sources:item.sources});root.append(card);
  }
}
function updateStoredNote(source,fields){
  const id=paperKey(source.paper),saved=JSON.parse(localStorage.getItem('reader:'+id)||'[]'),match=saved.find(note=>note.id===source.note.id);
  if(!match)return;
  Object.assign(match,fields);Object.assign(source.note,fields);
  localStorage.setItem('reader:'+id,JSON.stringify(saved));
  if(key===id){const current=notes.find(note=>note.id===match.id);if(current)Object.assign(current,fields)}
  queueCloudSave();
}
async function documentForContext(paper){
  if(pdf&&key===paperKey(paper))return pdf;
  let source=paper.source;
  if(paper.kind==='file'){
    let file=await readFile(paper.id);
    if(!file&&signedIn){const result=await cloud.storage.from('paper-pdfs').download(signedIn.id+'/'+paper.id+'.pdf');if(result.error)throw result.error;file=result.data;await storeFile(paper.id,file)}
    if(!file)throw Error('PDF unavailable');
    source={data:await file.arrayBuffer()};
  }
  if(typeof source==='string'&&source.includes('10.1073/pnas.2422633122'))source='./education_llm.pdf';
  return pdfjs.getDocument(source).promise;
}
function fillMissingWordContexts(){
  if(contextFillPromise)return contextFillPromise;
  contextLoading=true;
  if(!$('#wordbook-view').hidden)renderWordbook();
  contextFillPromise=(async()=>{
    const documents=new Map();
    try{
      for(const item of collectedWords()){
        if(item.sources.some(source=>source.note.context))continue;
        const source=item.sources[0],paper=source.paper;
        try{
          if(!documents.has(paper.id))documents.set(paper.id,documentForContext(paper));
          const doc=await documents.get(paper.id),pdfPage=await doc.getPage(source.note.page),content=await pdfPage.getTextContent(),viewport=pdfPage.getViewport({scale:1});
          const tokens=content.items.filter(entry=>entry.str?.trim()).map(entry=>{
            const [x,y]=viewport.convertToViewportPoint(entry.transform[4],entry.transform[5]);
            const height=Math.abs(entry.height)||Math.hypot(entry.transform[2],entry.transform[3])||10;
            return {text:entry.str,x:x/viewport.width,y:(y-height)/viewport.height,w:(entry.width||entry.str.length*height*.5)/viewport.width,h:height/viewport.height};
          });
          const context=contextForNote(tokens,source.note);
          if(context){updateStoredNote(source,context);if(!$('#wordbook-view').hidden)renderWordbook()}
        }catch(error){console.warn('문장을 가져오지 못했어요.',paper.title,error)}
      }
    }finally{
      for(const pending of documents.values())try{const doc=await pending;if(doc!==pdf)await doc.destroy()}catch{}
    }
  })().finally(()=>{contextFillPromise=null;contextLoading=false;if(!$('#wordbook-view').hidden)renderWordbook()});
  return contextFillPromise;
}
async function translateText(text){
  try{
    const params=new URLSearchParams({q:text,langpair:'en|ko'}),response=await fetch('https://api.mymemory.translated.net/get?'+params);
    if(!response.ok)throw Error('Translation unavailable');
    const data=await response.json(),translated=data.responseData?.translatedText?.trim()||'';
    return /[가-힣]/.test(translated)?translated:'';
  }catch{return ''}
}
let lookupId=0,translationPromise=Promise.resolve(''),fillingWords=false;
const translateWord=translateText;
async function fillMissingWordMeanings(){
  if(fillingWords)return;
  fillingWords=true;
  try{
    for(const item of collectedWords()){
      const id=item.word.toLowerCase();
      if(item.meaning||!/^[a-zA-Z-]+$/.test(item.word))continue;
      const translated=await translateWord(item.word);
      if(!translated||wordbook[id])continue;
      wordbook[id]=translated;
      localStorage.setItem('reader:wordbook',JSON.stringify(wordbook));
      queueCloudSave();
      if(!$('#wordbook-view').hidden)renderWordbook();
    }
  }finally{fillingWords=false}
}
function closePractice(){
  stopPracticeRecognition();
  $('#practice-listen-answer').hidden=true;
  $('#practice-panel').hidden=true;$('#word-list').hidden=false;$('#word-filters').hidden=false;
  $('#practice-select-mode').hidden=false;
  practiceQueue=[];practiceSessionCards=[];practiceResult=null;selectedCards.clear();selectingCards=compositionMode==='sentence';
  if(compositionMode==='sentence'){$('#composition-setup').hidden=false;$('#wordbook-view').dataset.compositionTesting='false'}
  renderWordbook();
}
function savePracticeDraft(){
  if(!practiceQueue.length)return;
  writeDraft(practiceDraftKey,{queue:practiceQueue.map(({card,question})=>({cardId:card.id,questionId:question.id})),cardIds:practiceSessionCards.map(card=>card.id),total:practiceTotal,answer:$('#practice-answer').value,result:practiceResult});
}
let practiceRecognition=null;
function stopPracticeRecognition(){
  const session=practiceRecognition;practiceRecognition=null;
  if(session){clearTimeout(session.restartTimer);session.recognition?.abort()}
  $('#practice-speak').textContent='🎙️ 영어로 말하기';
}
function renderPracticeQuestion(){
  stopPracticeRecognition();
  const {card,question}=practiceQueue[0];
  $('#practice-progress').textContent=(practiceTotal-practiceQueue.length)+' / '+practiceTotal+'개 완료 · 남은 문제 '+practiceQueue.length+'개';
  $('#practice-heading').textContent='문제 풀기';
  $('#practice-hint').hidden=false;
  $('#practice-form-hint').textContent=card.form;
  $('#practice-form-hint').hidden=true;
  $('#practice-hint').textContent='표현 힌트 보기';
  $('#practice-hint').setAttribute('aria-expanded','false');
  $('#practice-prompt').hidden=false;$('#practice-prompt').textContent='한국어를 보고 영어 문장을 써보세요.';
  $('#practice-korean').hidden=false;$('#practice-korean').textContent=question.korean;
  $('#practice-answer').hidden=false;$('#practice-answer').value='';
  $('#practice-speak').hidden=false;$('#practice-speech-status').textContent='';
  $('#practice-feedback').textContent='';
  $('#practice-listen-answer').hidden=true;
  practiceResult=null;
  $('#practice-check').hidden=false;$('#practice-check').disabled=false;
  $('#practice-next').textContent='다음 문제';$('#practice-next').disabled=true;
  savePracticeDraft();$('#practice-answer').focus();
}
function savePracticeCard(card){
  if(card.paper)updateStoredNote(card.sources[0],{practiceQuestions:card.entry.practiceQuestions,practiceMistakes:card.entry.practiceMistakes,practiceCompletions:card.entry.practiceCompletions,practiceLastCompletedAt:card.entry.practiceLastCompletedAt,practiceLastStudiedAt:card.entry.practiceLastStudiedAt});
  else{card.sources[0].item.updatedAt=Date.now();localStorage.setItem('reader:materials',JSON.stringify(materials));queueCloudSave()}
}
function startSelectedPractice(){
  const cards=sortCards(allCollectionCards()).filter(card=>selectedCards.has(card.id)&&cardQuestions(card).length);
  practiceQueue=shufflePracticeQuestions(cards.flatMap(card=>cardQuestions(card).map(question=>({card,question}))));
  if(!practiceQueue.length){status('선택한 카드에 저장된 문장 문제가 없어요. 문장 문제 일괄 추가로 먼저 저장해 주세요.');return}
  practiceSessionCards=cards;practiceTotal=practiceQueue.length;practiceResult=null;
  $('#word-list').hidden=true;$('#word-filters').hidden=true;$('#practice-panel').hidden=false;
  if(compositionMode==='sentence'){$('#composition-setup').hidden=true;$('#wordbook-view').dataset.compositionTesting='true'}
  $('#practice-select-mode').hidden=true;$('#practice-start').hidden=true;
  renderPracticeQuestion();
}
function showPracticeResult(){
  const expected=practiceQueue[0].question.english;
  $('#practice-feedback').textContent=(practiceResult?'맞았어요! 정답: ':'틀렸어요. 정답: ')+expected+(practiceResult?'':' · 이 문제는 뒤에서 다시 나와요.');
  $('#practice-listen-answer').hidden=false;$('#practice-check').disabled=true;$('#practice-next').disabled=false;
  $('#practice-next').textContent=practiceResult&&practiceQueue.length===1?'완료하기':practiceQueue.length===1?'다시 풀기':'다음 문제';
}
function resumePractice(draft){
  const {queue,sessionCards}=restorePracticeQueue(draft,allCollectionCards());
  if(!queue.length){clearDraft(practiceDraftKey);status('이어서 풀 문제를 찾지 못했어요.');return}
  practiceQueue=queue;practiceSessionCards=sessionCards;
  practiceTotal=draft.total||queue.length;practiceResult=null;
  $('#word-list').hidden=true;$('#word-filters').hidden=true;$('#practice-panel').hidden=false;
  $('#practice-select-mode').hidden=true;$('#practice-start').hidden=true;
  renderPracticeQuestion();$('#practice-answer').value=draft.answer||'';practiceResult=draft.result??null;
  if(practiceResult!==null)showPracticeResult();savePracticeDraft();
}
function finishPractice(){
  stopPracticeRecognition();$('#practice-speak').hidden=true;$('#practice-speech-status').textContent='';
  $('#practice-listen-answer').hidden=true;
  const completedAt=Date.now();
  for(const card of practiceSessionCards){card.entry.practiceCompletions=(card.entry.practiceCompletions||0)+1;card.entry.practiceLastCompletedAt=completedAt;card.entry.practiceLastStudiedAt=completedAt;savePracticeCard(card)}
  selectedCards.clear();selectingCards=false;
  clearDraft(practiceDraftKey);
  $('#practice-progress').textContent=practiceTotal+' / '+practiceTotal+'개 완료';
  $('#practice-heading').textContent='모든 문제를 맞혔어요!';
  $('#practice-hint').hidden=true;$('#practice-form-hint').hidden=true;
  $('#practice-prompt').hidden=true;$('#practice-korean').hidden=true;$('#practice-answer').hidden=true;
  $('#practice-feedback').textContent='선택한 카드의 완료 횟수를 각각 1회 기록했어요.';
  $('#practice-check').hidden=true;$('#practice-next').textContent='목록으로';$('#practice-next').disabled=false;
}
$('#practice-start').onclick=startSelectedPractice;
$('#practice-answer').oninput=()=>{if(practiceRecognition)stopPracticeRecognition();savePracticeDraft()};
$('#practice-speak').onclick=()=>{
  if(practiceRecognition){stopPracticeRecognition();$('#practice-speech-status').textContent='듣기를 멈췄어요.';return}
  const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SpeechRecognition){$('#practice-speech-status').textContent='이 브라우저는 음성 인식을 지원하지 않아요. 영어로 직접 적어 확인할 수 있어요.';return}
  $('#practice-answer').value='';savePracticeDraft();
  const session={baseText:'',lastText:'',recognition:null,restartTimer:null};
  practiceRecognition=session;
  const listen=()=>{
    if(practiceRecognition!==session)return;
    const recognition=new SpeechRecognition();session.recognition=recognition;session.lastText='';
    recognition.lang='en-US';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1;
    recognition.onstart=()=>{if(practiceRecognition===session){$('#practice-speak').textContent='듣는 중… 멈추기';$('#practice-speech-status').textContent='계속 듣고 있어요. 잠깐 쉬어도 괜찮아요.'}};
    recognition.onresult=event=>{
      if(practiceRecognition!==session)return;
      const transcript=recognitionTranscript(session.baseText,event.results);
      session.lastText=transcript.displayText;$('#practice-answer').value=transcript.displayText;
      $('#practice-speech-status').textContent='계속 듣고 있어요. 다 말했으면 멈추기를 눌러 주세요.';
      savePracticeDraft();
    };
    recognition.onerror=event=>{
      if(practiceRecognition!==session)return;
      if(event.error==='no-speech'){$('#practice-speech-status').textContent='잠깐 쉬어도 괜찮아요. 계속 듣고 있어요.';return}
      const message=({'not-allowed':'마이크 권한을 허용해 주세요.','audio-capture':'마이크를 찾지 못했어요.','network':'음성 인식 연결에 실패했어요. 다시 시도해 주세요.'})[event.error]||'음성 인식에 실패했어요. 다시 시도해 주세요.';
      stopPracticeRecognition();$('#practice-speech-status').textContent=message;
    };
    recognition.onend=()=>{
      if(practiceRecognition!==session)return;
      session.baseText=session.lastText||session.baseText;session.recognition=null;
      $('#practice-speech-status').textContent='잠깐 쉬어도 괜찮아요. 계속 듣고 있어요.';
      session.restartTimer=setTimeout(listen,250);
    };
    try{recognition.start()}catch{stopPracticeRecognition();$('#practice-speech-status').textContent='마이크를 다시 시작하지 못했어요. 한 번 더 눌러 주세요.'}
  };
  listen();
};
$('#practice-select-mode').onclick=()=>{selectingCards=!selectingCards;if(!selectingCards)selectedCards.clear();renderWordbook()};
$('#practice-hint').onclick=()=>{
  const hint=$('#practice-form-hint'),expanded=hint.hidden;
  hint.hidden=!expanded;
  $('#practice-hint').textContent=expanded?'표현 힌트 가리기':'표현 힌트 보기';
  $('#practice-hint').setAttribute('aria-expanded',String(expanded));
};
$('#practice-check').onclick=()=>{
  stopPracticeRecognition();
  const {card,question}=practiceQueue[0],answer=$('#practice-answer').value.trim();
  if(!answer){$('#practice-feedback').textContent='답을 적어주세요.';return}
  const expected=question.english;
  practiceResult=spokenTranscriptMatches(answer,expected);
  card.entry.practiceLastStudiedAt=Date.now();
  if(!practiceResult){
    card.entry.practiceMistakes=(card.entry.practiceMistakes||0)+1;
  }
  savePracticeCard(card);
  showPracticeResult();savePracticeDraft();
};
$('#practice-listen-answer').onclick=()=>{if(practiceResult!==null&&practiceQueue[0]?.question?.english)speakWord(practiceQueue[0].question.english)};
$('#practice-next').onclick=()=>{
  if(!practiceQueue.length){closePractice();return}
  if(practiceResult===null)return;
  practiceQueue=advancePracticeQueue(practiceQueue,practiceResult);
  if(practiceQueue.length)renderPracticeQuestion();else finishPractice();
};
$('#practice-close').onclick=closePractice;
function previewPracticeImport(){
  const parsed=parsePracticeQuestions($('#practice-paste').value),matched=matchPracticeQuestions(parsed.rows,allCollectionCards(),collectionCategory);
  const errors=[...parsed.errors,...matched.errors],preview=$('#practice-preview');
  preview.replaceChildren();
  if(errors.length){preview.textContent=errors.join('\n');$('#practice-import-save').disabled=true;return null}
  const counts=new Map();for(const row of matched.matches){const key=row.card.category+'\0'+row.card.form;counts.set(key,{card:row.card,count:(counts.get(key)?.count||0)+1})}
  const categoryName={academic:'Academic Articles',news:'Passages',scripts:'Scripts',essays:'Essays'};
  preview.textContent=matched.matches.length+'문제 → '+counts.size+'개 카드\n'+[...counts.values()].map(({card,count})=>categoryName[card.category]+' · '+card.form+' · '+count+'문제').join('\n');
  $('#practice-import-save').disabled=false;
  return matched.matches;
}
$('#practice-add').onclick=()=>{
  $('#practice-paste').value='';$('#practice-preview').textContent='';
  $('#practice-import-save').disabled=true;$('#practice-import').showModal();$('#practice-paste').focus();
};
$('#practice-paste').oninput=previewPracticeImport;
$('#practice-import-close').onclick=()=>$('#practice-import').close();
$('#practice-import-save').onclick=()=>{
  const rows=previewPracticeImport();if(!rows)return;
  for(const row of rows){
    row.card.entry.practiceQuestions??=[];
    row.card.entry.practiceQuestions.push({id:crypto.randomUUID(),english:row.english,korean:row.korean,createdAt:Date.now()});
    savePracticeCard(row.card);
  }
  $('#practice-import').close();renderWordbook();
  status(rows.length+'개 문제를 저장된 카드에 추가했어요.');
};
const compositionLabel=mode=>mode==='paragraph'?'한 문단':'한 문장';
const compositionSourceLabel={academic:'Academic Articles',news:'Passages',scripts:'Scripts',essays:'Essays'};
const compositionTypeLabel={words:'단어',expressions:'표현',sentences:'문장'};
function compositionTag(card){
  const tag=document.createElement('span');tag.className='composition-tag';tag.dataset.source=card.category;
  tag.textContent=(compositionSourceLabel[card.category]||'자료')+' · '+(compositionTypeLabel[card.type]||'표현');return tag;
}
function saveCompositionTasks(){localStorage.setItem('reader:composition-tasks',JSON.stringify(compositionTasks));queueCloudSave();renderContinuePanel()}
function compositionPickFilters(){return {categories:[...document.querySelectorAll('.composition-area-filter input:checked')].map(input=>input.value),mode:$('#composition-random-mode').value}}
function saveCompositionSetup(){
  if(!compositionMode)return;
  const filters=compositionPickFilters(),randomCount=$('#composition-random-count').value;
  if(!selectedCards.size&&!editingCompositionId&&!$('#composition-english').value.trim()&&!$('#composition-korean').value.trim()&&!filters.categories.length&&filters.mode==='all'&&randomCount==='3'){
    clearDraft(compositionSetupKey);return;
  }
  writeDraft(compositionSetupKey,{mode:compositionMode,cardIds:[...selectedCards],english:$('#composition-english').value,korean:$('#composition-korean').value,editingId:editingCompositionId,randomCategories:filters.categories,randomMode:filters.mode,randomCount});
}
function renderCompositionPicker(){
  const filters=compositionPickFilters(),available=compositionCardPool(allCollectionCards(),filters).length;
  $('#composition-random-available').textContent='조건에 맞는 카드 '+available+'개'+(filters.mode==='review'?' · 오래 공부 안 한 순으로 선택':'');
  $('#composition-random-pick').textContent=filters.mode==='review'?'오래된 카드 고르기':'🎲 랜덤으로 뽑기';
  $('#composition-random-pick').disabled=!available;
}
function renderCompositionSelection(){
  const cards=allCollectionCards().filter(card=>selectedCards.has(card.id));
  $('#composition-setup').dataset.mode=compositionMode;
  $('#composition-guide').textContent=compositionMode==='sentence'?'카드를 고른 뒤 저장된 문장 문제를 풀어 봐요. 파트와 카드 종류를 옮겨도 선택은 유지돼요.':'마음에 드는 카드를 골라 봐요. 파트와 단어·표현·문장 탭을 오가도 선택은 그대로 있어요.';
  const questionCount=cards.reduce((count,card)=>count+cardQuestions(card).length,0);
  $('#composition-count').textContent=cards.length+'개 카드 선택됨'+(compositionMode==='sentence'?' · 문장 문제 '+questionCount+'개':'');
  $('#composition-sentence-start').disabled=!cards.length;
  const root=$('#composition-selected');root.replaceChildren();
  for(const card of cards){
    const button=document.createElement('button');button.type='button';button.append(compositionTag(card),document.createTextNode(card.form+' ×'));
    button.setAttribute('aria-label',card.form+' 선택 해제');
    button.onclick=()=>{selectedCards.delete(card.id);saveCompositionSetup();renderWordbook()};root.append(button);
  }
  document.querySelectorAll('[data-composition-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.compositionMode===compositionMode)));
  renderCompositionPicker();
  if(compositionMode==='paragraph')renderCompositionTasks();
}
function renderCompositionTasks(){
  const root=$('#composition-tasks');root.replaceChildren();
  const tasks=compositionTasks.filter(task=>!task.deletedAt&&task.mode===compositionMode).sort((a,b)=>b.createdAt-a.createdAt);
  if(!tasks.length){root.textContent='아직 저장한 '+compositionLabel(compositionMode)+' 문제가 없어요.';return}
  for(const task of tasks){
    const row=document.createElement('article'),title=document.createElement('strong'),summary=document.createElement('small'),actions=document.createElement('div');
    row.className='composition-task';actions.className='composition-task-actions';title.textContent=task.korean;
    summary.textContent=task.cards.length+'개 카드 · '+(task.attempts?.length||0)+'회 작성';
    const tags=document.createElement('div');tags.className='composition-task-tags';
    for(const card of task.cards)tags.append(compositionTag(card));
    row.append(title,tags,summary,actions);
    for(const [label,handler] of [
      ['풀기',()=>openCompositionTask(task)],
      ['수정',()=>{editingCompositionId=task.id;compositionMode=task.mode;selectedCards=new Set(task.cardIds);$('#composition-english').value=task.english;$('#composition-korean').value=task.korean;$('#composition-save').textContent='수정 저장';saveCompositionSetup();renderWordbook();$('#composition-setup').scrollIntoView({block:'start'})}],
      ['삭제',()=>{if(!confirm('이 작문 문제를 삭제할까요?'))return;task.deletedAt=Date.now();task.updatedAt=task.deletedAt;saveCompositionTasks();renderCompositionTasks()}]
    ]){const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=handler;actions.append(button)}
    root.append(row);
  }
}
function closeComposition({keepDraft=true}={}){
  if(!$('#practice-panel').hidden)closePractice();
  if(compositionMode&&keepDraft&&!activeCompositionTask)saveCompositionSetup();
  compositionMode=null;activeCompositionTask=null;editingCompositionId=null;selectedCards.clear();selectingCards=false;
  $('#composition-setup').hidden=true;$('#composition-test').hidden=true;$('#word-list').hidden=false;$('#word-filters').hidden=false;
  $('#wordbook-view').dataset.compositionTesting='false';$('#composition-open').textContent='작문해보기';renderWordbook();
}
function openCompositionSetup(draft=readDraft(compositionSetupKey)){
  if(!$('#practice-panel').hidden)closePractice();
  compositionMode=(draft?.mode||compositionMode)==='paragraph'?'paragraph':'sentence';selectingCards=true;selectedCards=new Set(draft?.cardIds||[]);
  editingCompositionId=draft?.editingId||null;
  document.querySelectorAll('.composition-area-filter input').forEach(input=>input.checked=(draft?.randomCategories||[]).includes(input.value));
  $('#composition-random-mode').value=draft?.randomMode||'all';$('#composition-random-count').value=draft?.randomCount||'3';
  $('#composition-english').value=draft?.english||'';$('#composition-korean').value=draft?.korean||'';
  $('#composition-save').textContent=editingCompositionId?'수정 저장':'문제 저장';
  $('#composition-open').textContent='작문 닫기';$('#composition-test').hidden=true;$('#composition-setup').hidden=false;
  $('#word-list').hidden=false;$('#word-filters').hidden=false;renderWordbook();
}
function saveCompositionAnswer(){
  if(activeCompositionTask)writeDraft(compositionDraftKey,{taskId:activeCompositionTask.id,answer:$('#composition-test-answer').value});
}
function openCompositionTask(task,draft=null){
  activeCompositionTask=task;selectedCards.clear();selectingCards=false;clearDraft(compositionSetupKey);
  $('#composition-setup').hidden=true;$('#composition-test').hidden=false;$('#word-list').hidden=true;$('#word-filters').hidden=true;
  $('#wordbook-view').dataset.compositionTesting='true';
  $('#composition-test-heading').textContent=compositionLabel(task.mode)+' 작문하기';
  const sourceList=$('#composition-test-cards');sourceList.replaceChildren();
  for(const card of task.cards){const chip=document.createElement('span');chip.className='composition-source-card';chip.append(compositionTag(card),document.createTextNode(card.form));sourceList.append(chip)}
  $('#composition-test-korean').textContent=task.korean;$('#composition-test-answer').value=draft?.answer||'';
  $('#composition-test-result').hidden=true;$('#composition-check').textContent='참고 영어 보기';saveCompositionAnswer();
  $('#composition-test-answer').focus();
}
$('#composition-open').onclick=()=>compositionMode?closeComposition():openCompositionSetup();
$('#composition-close').onclick=()=>closeComposition();
document.querySelectorAll('[data-composition-mode]').forEach(button=>button.onclick=()=>{compositionMode=button.dataset.compositionMode;saveCompositionSetup();renderCompositionSelection()});
document.querySelectorAll('.composition-area-filter input').forEach(input=>input.onchange=()=>{saveCompositionSetup();renderCompositionPicker()});
$('#composition-random-mode').onchange=()=>{saveCompositionSetup();renderCompositionPicker()};
$('#composition-random-count').oninput=saveCompositionSetup;
$('#composition-random-pick').onclick=()=>{
  const cards=allCollectionCards(),filters=compositionPickFilters(),count=Number($('#composition-random-count').value),available=compositionCardPool(cards,filters).length;
  const picked=pickCompositionCards(cards,count,filters);
  if(!picked.length){status('현재 조건에 맞는 카드 '+available+'개 중 1개 이상을 골라 주세요.');return}
  selectedCards=new Set(picked.map(card=>card.id));saveCompositionSetup();renderWordbook();
};
$('#composition-clear').onclick=()=>{selectedCards.clear();saveCompositionSetup();renderWordbook()};
$('#composition-sentence-add').onclick=()=>$('#practice-add').click();
$('#composition-sentence-start').onclick=startSelectedPractice;
$('#composition-english').oninput=saveCompositionSetup;$('#composition-korean').oninput=saveCompositionSetup;
$('#composition-save').onclick=()=>{
  if(compositionMode!=='paragraph')return;
  const cards=allCollectionCards().filter(card=>selectedCards.has(card.id));
  const english=$('#composition-english').value.trim(),korean=$('#composition-korean').value.trim();
  const error=validateCompositionTask({mode:compositionMode,cards,english,korean});if(error){status(error);return}
  const now=Date.now(),existing=compositionTasks.find(task=>task.id===editingCompositionId&&!task.deletedAt);
  const fields={mode:compositionMode,cardIds:cards.map(card=>card.id),cards:cards.map(({id,category,type,form})=>({id,category,type,form})),english,korean,updatedAt:now};
  if(existing)Object.assign(existing,fields);else compositionTasks.push({id:crypto.randomUUID(),...fields,createdAt:now,attempts:[]});
  saveCompositionTasks();clearDraft(compositionSetupKey);selectedCards.clear();editingCompositionId=null;
  $('#composition-english').value='';$('#composition-korean').value='';$('#composition-save').textContent='문제 저장';renderWordbook();status('작문 문제를 저장했어요.');
};
$('#composition-test-answer').oninput=saveCompositionAnswer;
$('#composition-check').onclick=()=>{
  if(!activeCompositionTask)return;
  if(!$('#composition-test-result').hidden){$('#composition-test-answer').value='';$('#composition-test-result').hidden=true;$('#composition-check').textContent='참고 영어 보기';saveCompositionAnswer();return}
  const answer=$('#composition-test-answer').value.trim();if(!answer){status('영어로 먼저 써 주세요.');return}
  activeCompositionTask.attempts??=[];activeCompositionTask.attempts.push({answer,at:Date.now()});activeCompositionTask.updatedAt=Date.now();saveCompositionTasks();
  $('#composition-test-reference').textContent=activeCompositionTask.english;$('#composition-test-written').textContent=answer;
  $('#composition-test-result').hidden=false;$('#composition-check').textContent='다시 쓰기';
  clearDraft(compositionDraftKey);selectedCards.clear();selectingCards=false;
};
$('#composition-test-close').onclick=()=>{
  const mode=activeCompositionTask?.mode;activeCompositionTask=null;$('#composition-test').hidden=true;$('#wordbook-view').dataset.compositionTesting='false';
  compositionMode=mode;
  openCompositionSetup(null);
};
function renderContinuePanel(){
  if($('#library').hidden)return;
  const root=$('#continue-items'),panel=$('#continue-panel');root.replaceChildren();
  const compose=readDraft(compositionDraftKey),setup=readDraft(compositionSetupKey),practice=readDraft(practiceDraftKey);
  const task=compositionTasks.find(item=>item.id===compose?.taskId&&!item.deletedAt);
  const options=[];
  const passages=unfinishedPassages(materials);
  if(task)options.push(['작문 이어하기 · '+compositionLabel(task.mode),'composition',()=>{$('#open-wordbook').click();compositionMode=task.mode;$('#composition-open').textContent='작문 닫기';openCompositionTask(task,compose)}]);
  if(setup)options.push(['작문 문제 만들기 이어하기','composition',()=>{$('#open-wordbook').click();openCompositionSetup(setup)}]);
  if(practice?.queue?.length)options.push(['카드 문제 이어 풀기 · 남은 '+practice.queue.length+'개','practice',()=>{$('#open-wordbook').click();resumePractice(practice)}]);
  for(const passage of passages)options.push(['지문 문제 이어 풀기 · '+passage.title,'passage',()=>materialUI.openQuestions(passage)]);
  for(const [label,kind,action] of options){const button=document.createElement('button');button.type='button';button.dataset.kind=kind;button.textContent=label;button.onclick=action;root.append(button)}
  panel.hidden=!options.length;
}
renderContinuePanel();
$('#word-search').oninput=renderWordbook;
$('#paper-filter').onchange=renderWordbook;
$('#material-filter').onchange=renderWordbook;
$('#practice-sort').onchange=renderWordbook;
document.querySelectorAll('#collection-tabs button').forEach(tab=>tab.onclick=()=>{
  collectionCategory=tab.dataset.collection;collectionType='words';favoriteOnly=false;if(!selectingCards)selectedCards.clear();$('#word-search').value='';
  if(collectionCategory==='academic')refreshPaperFilter();
  else refreshMaterialFilter();
  if(!$('#practice-panel').hidden)closePractice();else renderWordbook();
  if(collectionCategory==='academic'){fillMissingWordMeanings().catch(console.error);fillMissingWordContexts().catch(console.error)}
});
document.querySelectorAll('#collection-type-tabs button').forEach(tab=>tab.onclick=()=>{
  collectionType=tab.dataset.collectionType;favoriteOnly=false;if(!selectingCards)selectedCards.clear();$('#word-search').value='';
  if(!$('#practice-panel').hidden)closePractice();else renderWordbook();
});
$('#favorite-filter').onclick=()=>{favoriteOnly=!favoriteOnly;renderWordbook()};
$('#study-toggle').onclick=()=>{hideMeanings=!hideMeanings;renderWordbook()};
$('#open-wordbook').onclick=()=>{
  if(compositionMode)closeComposition();
  collectionCategory=!$('#reader-shell').hidden?'academic':!$('#material-view').hidden?$('#material-view').dataset.category:!$('#category-shell').hidden?materialUI.getCategory():'academic';
  collectionType='words';favoriteOnly=false;selectedCards.clear();$('#word-search').value='';
  closeEditor();materialUI.close();$('#library').hidden=true;$('#reader-shell').hidden=true;$('#wordbook-view').hidden=false;
  $('#home').hidden=false;$('#toc').hidden=true;$('#prev').hidden=true;$('#next').hidden=true;
  $('#counter').textContent='';$('#title').textContent='';
  if(collectionCategory==='academic')refreshPaperFilter();else refreshMaterialFilter();
  closePractice();
  if(collectionCategory==='academic'){fillMissingWordMeanings().catch(console.error);fillMissingWordContexts().catch(console.error)}
};
$('#open-composition-from-home').onclick=()=>{$('#open-wordbook').click();$('#composition-open').click()};
function showDraftMark(){
  marks.querySelectorAll('.draft').forEach(mark=>mark.remove());
  if(editor.hidden||!draft||draft.id)return;
  for(const rect of draft.rects||[])addMark({...draft,type},rect).classList.add('draft');
}
function closeEditor(){editor.hidden=true;marks.querySelectorAll('.draft').forEach(mark=>mark.remove());draft=null;lookupId++}
function choose(t){
  type=t;const lookup=++lookupId,quote=draft?.quote?.trim();
  translationPromise=Promise.resolve('');
  document.querySelectorAll('[data-type]').forEach(b=>b.classList.toggle('active',b.dataset.type===t));
  const saved=t!=='memo'&&!draft?.id?findSavedQuote(t==='sentence'?'sentence':'term',quote):null;
  const duplicate=!!saved;
  $('#duplicate-hint').hidden=!duplicate;
  if(duplicate){
    $('#duplicate-hint').firstChild.textContent='이미 저장한 내용이에요. ';
  }
  $('#save').hidden=false;
  $('#pdf-form-field').hidden=t==='memo';
  $('#pdf-form-field').firstChild.textContent=t==='word'?'원형':'공부할 형태';
  $('#pdf-form').required=t!=='memo';
  if(!draft?.id)$('#pdf-form').value=quote||'';
  $('#language-panel').hidden=t==='memo';$('#memo-panel').hidden=t!=='memo';
  $('#meaning-field').hidden=!$('#meaning').value.trim();$('#add-meaning').hidden=!$('#meaning-field').hidden;
  $('#save').textContent=t==='memo'?'밑줄 저장':'하이라이트 저장';
  $('#definition').textContent='';$('#translation').textContent='';
  showDraftMark();
  if(t==='memo'||!quote)return;
  if(t==='word'&&/^[a-zA-Z-]+$/.test(quote)){
    $('#definition').textContent='영어 뜻풀이를 찾는 중…';
    fetch('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(quote))
      .then(r=>r.ok?r.json():Promise.reject())
      .then(data=>{if(lookup===lookupId)$('#definition').textContent='영어 뜻풀이: '+data[0].meanings[0].definitions[0].definition})
      .catch(()=>{if(lookup===lookupId)$('#definition').textContent='영어 뜻풀이를 찾지 못했어요.'});
  }
  if(t!=='word'||!/^[a-zA-Z-]+$/.test(quote))return;
  $('#translation').textContent='한국어 뜻을 찾는 중…';
  translationPromise=translateWord(quote).then(translated=>{
    if(lookup===lookupId)$('#translation').textContent=translated?'한국어 자동 번역: '+translated:'한국어 뜻을 찾지 못했어요.';
    return translated;
  });
}
function edit(n,rect){draft=n;$('#quote').textContent='“'+n.quote+'”';$('#meaning').value=n.meaning||(n.type==='word'?wordbook[(n.form||n.quote).toLowerCase()]||'':'');$('#pdf-form').value=n.form||n.quote;$('#memo').value=n.memo||'';$('#tag-search').value=sections.find(s=>s[0]===n.section)?.[1]||'';$('#remove').hidden=!n.id;editor.hidden=false;choose(n.type);const side=$('aside').getBoundingClientRect(),desktop=side.width>=300;editor.style.left=(desktop?Math.min(innerWidth-editor.offsetWidth-10,side.left+8):Math.max(10,Math.min(rect.left,innerWidth-editor.offsetWidth-10)))+'px';editor.style.top=desktop?'70px':'10px';editor.style.maxHeight=desktop?'calc(100dvh - 80px)':'calc(100dvh - 20px)';editor.scrollTop=0}
function caretAt(x,y){
  let span=document.elementsFromPoint(x,y).map(el=>el.closest?.('#text span')).find(Boolean);
  if(!span){
    let nearest=Infinity;
    for(const candidate of layer.querySelectorAll('span')){
      if(candidate.firstChild?.nodeType!==Node.TEXT_NODE)continue;
      const r=candidate.getBoundingClientRect(),dx=Math.max(r.left-x,0,x-r.right),dy=Math.max(r.top-y,0,y-r.bottom),distance=dx*dx+dy*dy;
      if(distance<nearest){nearest=distance;span=candidate}
    }
  }
  const node=span?.firstChild;if(node?.nodeType!==Node.TEXT_NODE)return null;
  const range=document.createRange();let closest=Infinity,offset=0;
  for(let i=0;i<node.length;i++){
    range.setStart(node,i);range.setEnd(node,i+1);
    const r=range.getBoundingClientRect();if(!r.width)continue;
    const dx=Math.max(r.left-x,0,x-r.right),dy=Math.max(r.top-y,0,y-r.bottom),distance=dx*dx+dy*dy;
    if(distance<closest){closest=distance;offset=i+(x>=r.left+r.width/2?1:0)}
  }
  if(closest===Infinity){const pos=document.caretPositionFromPoint?.(x,y);offset=pos?.offsetNode===node?pos.offset:0}
  return {node,offset};
}
function selectedRange(start,end){
  const forward=start.node===end.node?start.offset<=end.offset:!!(start.node.compareDocumentPosition(end.node)&Node.DOCUMENT_POSITION_FOLLOWING);
  const range=document.createRange(),a=forward?start:end,b=forward?end:start;
  range.setStart(a.node,a.offset);range.setEnd(b.node,b.offset);
  return range;
}
let drag=null;
layer.addEventListener('pointerdown',event=>{
  if(event.button!==0||!event.target.closest('span'))return;
  const start=caretAt(event.clientX,event.clientY);if(!start)return;
  drag={id:event.pointerId,start,range:null};
  getSelection().removeAllRanges();event.preventDefault();
});
window.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  const end=caretAt(event.clientX,event.clientY);if(!end)return;
  drag.range=selectedRange(drag.start,end);
  const selection=getSelection();selection.removeAllRanges();selection.addRange(drag.range);
});
window.addEventListener('pointerup',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  const end=caretAt(event.clientX,event.clientY);if(end)drag.range=selectedRange(drag.start,end);
  const range=drag.range;drag=null;
  if(!range||range.collapsed)return;
  const quote=range.toString().trim();if(!quote){getSelection().removeAllRanges();return}
  const ref=box.getBoundingClientRect(),rects=[...range.getClientRects()].filter(r=>r.width>1).map(r=>({x:(r.left-ref.left)/ref.width,y:(r.top-ref.top)/ref.height,w:r.width/ref.width,h:r.height/ref.height}));
  getSelection().removeAllRanges();if(!rects.length)return;
  const selectedType=/^[a-zA-Z-]+$/.test(quote)?'word':/[.!?]\s*$/.test(quote)?'sentence':'expression';
  edit({quote:selectedType==='word'?quote.toLowerCase():quote,page,rects,type:selectedType,memo:'',...(contextForRange(range)||{})},range.getBoundingClientRect());
});
window.addEventListener('pointercancel',()=>{drag=null;getSelection().removeAllRanges()});
layer.addEventListener('click',event=>{
  if(!editor.hidden)return;
  const hits=[...marks.children].filter(mark=>{const r=mark.getBoundingClientRect();return event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom});
  hits.sort((a,b)=>a.getBoundingClientRect().width-b.getBoundingClientRect().width);
  if(hits[0])edit(hits[0].note,hits[0].getBoundingClientRect());
});
document.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>choose(b.dataset.type));
$('#add-meaning').onclick=()=>{$('#meaning-field').hidden=false;$('#add-meaning').hidden=true;$('#meaning').focus()};
$('#cancel').onclick=closeEditor;
$('#editor-close').onclick=closeEditor;
$('#duplicate-review').onclick=async()=>{
  const saved=findSavedQuote(type==='sentence'?'sentence':'term',draft?.quote);
  await openSavedQuote(saved);
};
document.addEventListener('pointerdown',event=>{if(!editor.hidden&&!editor.contains(event.target))closeEditor()});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeEditor()});
$('#save').onclick=async()=>{
  if(!draft)return;
  const selectedDraft=draft,selectedType=type,selectedLookup=lookupId;
  const form=selectedType==='memo'?selectedDraft.quote:$('#pdf-form').value.trim();
  if(selectedType!=='memo'&&!form){status('형태를 적어 주세요.');$('#pdf-form').focus();return}
  if(selectedType==='word'&&!isSingleWord(form)){status('원형에는 단어 하나를 적어 주세요.');$('#pdf-form').focus();return}
  if(!selectedDraft.id&&notes.some(note=>note.type===selectedType&&note.page===page&&note.quote===selectedDraft.quote
    &&(note.form||note.quote).toLocaleLowerCase('en')===form.toLocaleLowerCase('en')
    &&Math.abs((note.rects?.[0]?.x||0)-(selectedDraft.rects?.[0]?.x||0))<.002
    &&Math.abs((note.rects?.[0]?.y||0)-(selectedDraft.rects?.[0]?.y||0))<.002)){
    status('이 위치에 같은 형태가 이미 저장되어 있어요.');return;
  }
  let meaning=selectedType==='memo'?'':$('#meaning').value.trim();
  if(selectedType==='word'&&!meaning){
    $('#save').disabled=true;
    try{meaning=await translationPromise}finally{$('#save').disabled=false}
    if(draft!==selectedDraft||type!==selectedType||lookupId!==selectedLookup)return;
    meaning=$('#meaning').value.trim()||meaning;
  }
  const memo=selectedType==='memo'?$('#memo').value.trim():(draft.memo||'');
  let section=draft.section||'';
  if(selectedType==='memo'){
    const tagText=$('#tag-search').value.trim(),tag=sections.find(item=>item[1].toLowerCase()===tagText.toLowerCase());
    if(tagText&&!tag){status('목록에서 태그를 선택해 주세요.');$('#tag-search').focus();return}
    section=tag?.[0]||'';
    if(!memo&&!section){status('메모를 적거나 논문 정리 태그를 선택해 주세요.');return}
  }
  const quote=draft.quote;
  if(draft.id)Object.assign(draft,{quote,type,form:selectedType==='memo'?undefined:form,meaning,memo,section});
  else notes.push({...draft,quote,id:crypto.randomUUID(),createdAt:Date.now(),type,form:selectedType==='memo'?undefined:form,meaning,memo,section});
  if(type==='word'&&meaning){
    wordbook[form.toLowerCase()]=meaning;localStorage.setItem('reader:wordbook',JSON.stringify(wordbook));
  }
  persist();draw();list();renderTags();closeEditor();status('본문에 저장했어요.');
};
$('#remove').onclick=()=>{notes=notes.filter(n=>n.id!==draft?.id);persist();draw();list();renderTags();closeEditor()};
function pdfPageText(){
  const tokens=contextTokens(),segments=[];
  let text='';
  for(const token of tokens){
    if(text)text+=' ';
    const start=text.length;text+=token.text;
    segments.push({start,end:text.length,node:token.span.firstChild});
  }
  return {text,segments};
}
function pdfRangeFor(start,end,segments){
  const first=segments.find(part=>start>=part.start&&start<part.end);
  const last=segments.find(part=>end-1>=part.start&&end-1<part.end);
  if(!first||!last)return null;
  const range=document.createRange();
  range.setStart(first.node,start-first.start);range.setEnd(last.node,end-last.start);
  return range;
}
function previewPdfExpressionImport(){
  const parsed=parseExpressionImport($('#pdf-expression-import-paste').value),pageSource=pdfPageText();
  const matched=locateExpressionImport(parsed.rows,pageSource.text);
  const errors=[...parsed.errors,...matched.errors];
  for(const row of matched.located){
    if(!pdfRangeFor(row.start,row.end,pageSource.segments))errors.push(`${row.line}행: 현재 PDF 페이지에서 하이라이트 위치를 찾지 못했어요.`);
    if(notes.some(note=>note.page===page&&note.type===row.kind&&note.quote.toLocaleLowerCase('en')===row.quote.toLocaleLowerCase('en')
      &&(note.form||note.quote).toLocaleLowerCase('en')===row.form.toLocaleLowerCase('en')&&note.context===row.context))
      errors.push(`${row.line}행: 같은 페이지의 이 원문에 이미 저장되어 있어요.`);
  }
  const preview=$('#pdf-expression-import-preview');
  if(errors.length){preview.textContent=errors.join('\n');$('#pdf-expression-import-save').disabled=true;return null}
  const counts={word:0,expression:0,sentence:0};for(const row of matched.located)counts[row.kind]++;
  preview.textContent=`${$('#title').textContent} · ${page}쪽\n단어 ${counts.word}개 · 표현 ${counts.expression}개 · 문장 ${counts.sentence}개\n하이라이트: ${matched.located.map(row=>`${row.line}행 “${row.quote}”`).join(' · ')}`;
  $('#pdf-expression-import-save').disabled=false;
  return {rows:matched.located,segments:pageSource.segments};
}
$('#pdf-expression-import-open').onclick=()=>{
  if(!pdf)return;
  $('#pdf-expression-import-paste').value='';$('#pdf-expression-import-preview').textContent=`현재 ${page}쪽에 저장해요.`;
  $('#pdf-expression-import-save').disabled=true;
  $('#pdf-expression-import').showModal();$('#pdf-expression-import-paste').focus();
};
$('#pdf-expression-import-paste').oninput=previewPdfExpressionImport;
$('#pdf-expression-import-close').onclick=()=>$('#pdf-expression-import').close();
$('#pdf-expression-import-save').onclick=()=>{
  const preview=previewPdfExpressionImport();if(!preview)return;
  const ref=box.getBoundingClientRect(),created=[];
  for(const row of preview.rows){
    const range=pdfRangeFor(row.start,row.end,preview.segments);
    const rects=[...range.getClientRects()].filter(rect=>rect.width>1).map(rect=>({x:(rect.left-ref.left)/ref.width,y:(rect.top-ref.top)/ref.height,w:rect.width/ref.width,h:rect.height/ref.height}));
    if(!rects.length){$('#pdf-expression-import-preview').textContent=`${row.line}행의 하이라이트 위치를 찾지 못했어요. 저장하지 않았어요.`;return}
    created.push({id:crypto.randomUUID(),type:row.kind,quote:row.quote,form:row.form,meaning:row.meaning,context:row.context,page,rects,createdAt:Date.now()});
  }
  notes.push(...created);
  for(const note of created)if(note.type==='word')wordbook[note.form.toLowerCase()]=note.meaning;
  localStorage.setItem('reader:wordbook',JSON.stringify(wordbook));persist();draw();list();renderTags();
  $('#pdf-expression-import').close();status(`${created.length}개를 현재 PDF 페이지에 저장했어요.`);
};
$('#prev').onclick=()=>{if(page>1){page--;render()}};$('#next').onclick=()=>{if(page<pdf.numPages){page++;render()}};
function returnToLibrary(category){
  if(compositionMode)closeComposition();
  if(!$('#practice-panel').hidden)closePractice();
  $('#library').hidden=false;$('#reader-shell').hidden=true;$('#wordbook-view').hidden=true;
  materialUI.close();
  if(category)materialUI.setCategory(category);
  else materialUI.showArchive();
  $('#home').hidden=true;$('#toc').hidden=true;$('#prev').hidden=true;$('#next').hidden=true;
  $('#counter').textContent='';$('#title').textContent='';closeEditor();
  renderContinuePanel();
}
$('#home').onclick=()=>returnToLibrary(!$('#reader-shell').hidden?'academic':!$('#material-view').hidden?$('#material-view').dataset.category:!$('#wordbook-view').hidden?collectionCategory:null);
$('#brand-home').onclick=()=>returnToLibrary(null);
$('#add-form').onsubmit=e=>{e.preventDefault();const raw=$('#pdf-url').value.trim();let url;try{url=new URL(raw);if(!['https:','http:'].includes(url.protocol))throw Error()}catch{status('올바른 PDF 링크를 넣어 주세요.');return}const source=url.href;if(source.includes('10.1073/pnas.2422633122')){$('#pdf-url').value='';openPaper(first).then(()=>status('학술지 PDF 링크가 차단되어 저자가 공개한 PDF로 열었어요.'));return}if(papers.some(p=>p.source===source)){status('이미 추가된 링크예요.');return}const title=decodeURIComponent(url.pathname.split('/').pop()||'새 논문');papers.push({id:crypto.randomUUID(),title,kind:'url',source});savePapers();renderCards();$('#pdf-url').value='';status('논문 카드가 추가됐어요.')};
$('#upload').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.type!=='application/pdf'&&!f.name.toLowerCase().endsWith('.pdf')){status('PDF를 선택해 주세요.');return}try{const id=crypto.randomUUID();await storeFile(id,f);papers.push({id,title:f.name,kind:'file'});savePapers();if(signedIn)await uploadPDF(id,f);renderCards();status('PDF 카드가 저장됐어요.')}catch(error){console.error(error);status('PDF 저장에 실패했어요.')}e.target.value=''};
savePapers();renderCards();
function snapshot(){
  const data={papers,materials,wordbook,favorites,reviewContexts,compositionTasks,notes:{},summaries:{}};
  for(let i=0;i<localStorage.length;i++){
    const entry=localStorage.key(i);
    if(entry.startsWith('reader:summary:')){try{data.summaries[entry.slice(15)]=JSON.parse(localStorage.getItem(entry))}catch{}}
    else if(entry.startsWith('reader:')&&!['reader:papers','reader:materials','reader:wordbook','reader:favorites','reader:review-contexts','reader:composition-tasks','reader:practice-draft','reader:composition-draft','reader:composition-setup','reader:cloud-owner'].includes(entry)){
      try{const value=JSON.parse(localStorage.getItem(entry));if(Array.isArray(value))data.notes[entry.slice(7)]=value}catch{}
    }
  }
  return data;
}
function mergeState(remote,local){
  // shortcut: local values win on conflicts; use per-record revisions when editing from multiple devices.
  const combined={papers:[],materials:[],wordbook:{...remote.wordbook,...local.wordbook},favorites:{...remote.favorites},reviewContexts:[],compositionTasks:[],notes:{...remote.notes},summaries:{...remote.summaries}};
  combined.reviewContexts=[...new Map([...(remote.reviewContexts||[]),...(local.reviewContexts||[])].map(item=>[
    item.term+'|'+item.sourceKind+'|'+item.sourceId+'|'+normalizeSavedQuote(item.context),item
  ])).values()];
  for(const [word,state] of Object.entries(local.favorites||{}))if(!combined.favorites[word]||state.updatedAt>=combined.favorites[word].updatedAt)combined.favorites[word]=state;
  const cards=new Map([...(remote.papers||[]),...(local.papers||[])].map(p=>[p.id,p]));
  combined.papers=[...cards.values()];
  const resources=new Map();
  for(const item of [...(remote.materials||[]),...(local.materials||[])]){
    const previous=resources.get(item.id);
    if(!previous||item.updatedAt>=previous.updatedAt)resources.set(item.id,item);
  }
  combined.materials=[...resources.values()];
  const tasks=new Map();
  for(const task of [...(remote.compositionTasks||[]),...(local.compositionTasks||[])]){
    const previous=tasks.get(task.id);
    if(!previous||(task.updatedAt||task.createdAt)>=(previous.updatedAt||previous.createdAt))tasks.set(task.id,task);
  }
  combined.compositionTasks=[...tasks.values()];
  for(const [id,items] of Object.entries(local.notes||{}))combined.notes[id]=[...new Map([...(remote.notes?.[id]||[]),...items].map(n=>[n.id,n])).values()];
  for(const [id,fields] of Object.entries(local.summaries||{}))combined.summaries[id]={...combined.summaries[id],...fields};
  return combined;
}
function applyState(data){
  papers=data.papers||[first];materials=data.materials||[];wordbook=data.wordbook||{};favorites=data.favorites||{};reviewContexts=data.reviewContexts||[];compositionTasks=data.compositionTasks||[];
  localStorage.setItem('reader:papers',JSON.stringify(papers));
  localStorage.setItem('reader:materials',JSON.stringify(materials));
  localStorage.setItem('reader:wordbook',JSON.stringify(wordbook));
  localStorage.setItem('reader:favorites',JSON.stringify(favorites));
  localStorage.setItem('reader:review-contexts',JSON.stringify(reviewContexts));
  localStorage.setItem('reader:composition-tasks',JSON.stringify(compositionTasks));renderContinuePanel();
  for(const [id,items] of Object.entries(data.notes||{}))localStorage.setItem('reader:'+id,JSON.stringify(items));
  for(const [id,fields] of Object.entries(data.summaries||{}))localStorage.setItem('reader:summary:'+id,JSON.stringify(fields));
  materialUI.refresh();renderCards();if(!$('#wordbook-view').hidden){if(collectionCategory==='academic')refreshPaperFilter();else refreshMaterialFilter();renderWordbook()}if(pdf){load();loadSummary();draw()}
}
async function uploadPDF(id,file){
  const {error}=await cloud.storage.from('paper-pdfs').upload(signedIn.id+'/'+id+'.pdf',file,{contentType:'application/pdf'});
  if(error&&error.statusCode!=='409')throw error;
}
async function pushCloud(){
  if(!signedIn||syncing)return;
  const {error}=await cloud.from('reader_state').upsert({user_id:signedIn.id,data:snapshot(),updated_at:new Date().toISOString()});
  if(error){console.error(error);status('온라인 저장에 실패했어요. 이 브라우저에는 남아 있어요.')}
}
function queueCloudSave(){if(!signedIn||syncing)return;clearTimeout(cloudTimer);cloudTimer=setTimeout(pushCloud,700)}
async function syncCloud(user){
  syncing=true;signedIn=user;
  const {data,error}=await cloud.from('reader_state').select('data').eq('user_id',user.id).maybeSingle();
  if(error){syncing=false;status('온라인 기록을 불러오지 못했어요.');return}
  const owner=localStorage.getItem('reader:cloud-owner');
  const local=owner&&owner!==user.id?{papers:[first],materials:[],wordbook:{},favorites:{},reviewContexts:[],compositionTasks:[],notes:{},summaries:{}}:snapshot();
  applyState(data?mergeState(data.data,local):local);
  localStorage.setItem('reader:cloud-owner',user.id);
  for(const paper of papers.filter(p=>p.kind==='file')){
    const file=await readFile(paper.id).catch(()=>null);
    if(file)try{await uploadPDF(paper.id,file)}catch(error){console.error(error);status('PDF 파일의 온라인 저장에 실패했어요.')}
  }
  syncing=false;await pushCloud();$('#account').textContent='계정';$('#sign-out').hidden=false;
  status('온라인 DB에 기록을 저장했어요.');
}
$('#account').onclick=()=>{
  const dialog=$('#auth-dialog');
  if(dialog.open)dialog.close();
  try{dialog.showModal()}catch(error){console.error(error);dialog.setAttribute('open','')}
  $('#auth-message').textContent=signedIn?'현재 로그인되어 있어요. 기록은 온라인에 동기화됩니다.':'';
  $('#auth-email').focus();
};
$('#auth-close').onclick=()=>$('#auth-dialog').close();
$('#auth-form').onsubmit=async event=>{
  event.preventDefault();
  const email=$('#auth-email').value.trim(),password=$('#auth-password').value;
  const {data,error}=await cloud.auth.signInWithPassword({email,password});
  if(error){$('#auth-message').textContent=error.message;return}
  $('#auth-dialog').close();await syncCloud(data.user);
};
$('#sign-up').onclick=async()=>{
  const email=$('#auth-email').value.trim(),password=$('#auth-password').value;
  if(!email||password.length<6){$('#auth-message').textContent='이메일과 6자 이상 비밀번호를 입력해 주세요.';return}
  const {data,error}=await cloud.auth.signUp({email,password});
  $('#auth-message').textContent=error?.message||'확인 메일을 보냈어요. 메일에서 확인한 뒤 로그인해 주세요.';
  if(data.session){$('#auth-dialog').close();await syncCloud(data.user)}
};
$('#sign-out').onclick=async()=>{
  clearTimeout(cloudTimer);await pushCloud();await cloud.auth.signOut();signedIn=null;
  $('#account').textContent='로그인';$('#sign-out').hidden=true;$('#auth-dialog').close();
  status('로그아웃했어요. 이 기기에는 이전 기록이 남아 있어요.');
};
cloud.auth.getSession().then(({data})=>{if(data.session)syncCloud(data.session.user)});
