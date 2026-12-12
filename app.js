import * as pdfjs from './pdf.min.mjs';
import {createMaterialUI,sentenceAround,groupExpressionSources,expressionFormKey,appendExpressionExample,spokenTranscriptMatches} from './materials.js?v=20261213-weekly-correction';
import {practiceKey,groupCollectionCards,parsePracticeQuestions,parseReadingQuestions,parseTaggedQuestions,matchPracticeQuestions,shufflePracticeQuestions,advancePracticeQueue,compositionCardPool,pickCompositionCards,validateCompositionTask,restorePracticeQueue,unfinishedPassages,passageStudyStatus} from './practice-questions.js?v=20261209-english-first';
import {cardMetric,compareStudyCards as compareSavedCards} from './study-sort.js?v=20261204-study-date';
import {studyEntryType,locateExpressionImport,isSingleWord} from './expression-import.js?v=20261208-editable-import';
import {createExpressionImportEditor} from './expression-import-editor.js?v=20261208-editable-import';
import {recognitionTranscript} from './speech-dictation.js?v=20261207-continuous-dictation';
import {PURPOSES,PURPOSE_LABELS,cardPurposes,entryPurposes,setCardPurposes,migratePurposeTags,mergePurposeTags} from './purpose-tags.js';
import {koreaWeekStart,eligibleCards,legacyMiniAttemptCount,parseMiniTask,weeklyMiniCoverage,weeklyPracticeProgress,pickWeeklyPracticeCards,purposeCompletionStats,backfillLegacyPurposeCompletions} from './mini-task.js?v=20261209-read-history';
import {dailyWritingPrompt,dailyReadingPrompt,missingQuestionTags,bulkTaggedQuestionPrompt,isSpeakingQuestion,miniTaskPrompt,miniTaskTemplate,normalizeMiniTaskTemplate} from './study-prompts.js?v=20261209-paragraph-translation';
import {clearOldReadCompletions} from './completion-reset.js?v=20261207-read-reset';
import {backfillUndatedCompletions} from './completion-backfill.js?v=20261208-completion-dates';
import {applyStudyCleanup,compactDeletedMaterials,mergeStudyCleanup} from './study-cleanup.js?v=20261207-tombstones';
import {isEnglishWord,saveQuestionWord} from './question-words.js?v=20261208-answer-words';
import {koreaDateKey,cardAddedInRange} from './added-date-filter.js?v=20261208-added-dates';
import {createWordMemorySession,wordMemoryStatus,wordMemoryActive,completeWordMemorySession,gradeWordMemoryRound,retryWrongWordRound,mergeWordMemory,wordMemoryCandidates,wordMasteryColor,mergeWordMastery,restoreWrongWordColors} from './word-memory.js?v=20261208-shuffled-retry';
import {ESSAY_DOMAINS,weeklyEssayCandidates,expressionUsedInEssay} from './weekly-essay.js?v=20261213-user-topics';
import {parallelWritingParagraphs,parallelWritingSentences,paragraphWordParts,gradeParagraphWords} from './paragraph-practice.js?v=20261209-answer-in-prompt';
import {parseWeeklyReading} from './weekly-reading.js?v=20261213-weekly-tasks';
pdfjs.GlobalWorkerOptions.workerSrc = './pdf.worker.min.mjs';
const $=s=>document.querySelector(s), box=$('#page'), stage=$('#stage'), canvas=$('#canvas'), layer=$('#text'), marks=$('#marks'), editor=$('#editor');
const folderBackLabel=category=>category==='all'?'← Saved Expressions':'← '+({academic:'논문',news:'지문',scripts:'스크립트',essays:'에세이'}[category]||'자료')+' 목록';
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
let questionWords=[];
let favorites={};
let reviewContexts=[];
let compositionTasks=[];
let miniTasks=[];
let miniPromptTemplates={};
let wordMemorySession=null;
let wordMemoryMastery={};
let readCompletionResetAt=Number(localStorage.getItem('reader:read-completion-reset-at'))||0;
try{wordbook=JSON.parse(localStorage.getItem('reader:wordbook'))||{}}catch{wordbook={}}
try{questionWords=JSON.parse(localStorage.getItem('reader:question-words'))||[]}catch{questionWords=[]}
try{favorites=JSON.parse(localStorage.getItem('reader:favorites'))||{}}catch{favorites={}}
try{reviewContexts=JSON.parse(localStorage.getItem('reader:review-contexts'))||[]}catch{reviewContexts=[]}
try{compositionTasks=JSON.parse(localStorage.getItem('reader:composition-tasks'))||[]}catch{compositionTasks=[]}
try{miniTasks=JSON.parse(localStorage.getItem('reader:mini-tasks'))||[]}catch{miniTasks=[]}
try{miniPromptTemplates=JSON.parse(localStorage.getItem('reader:mini-prompt-templates'))||{}}catch{miniPromptTemplates={}}
try{wordMemorySession=JSON.parse(localStorage.getItem('reader:word-memory'))||null}catch{wordMemorySession=null}
try{wordMemoryMastery=JSON.parse(localStorage.getItem('reader:word-mastery'))||{}}catch{wordMemoryMastery={}}
wordMemoryMastery=restoreWrongWordColors(wordMemoryMastery,wordMemorySession);
localStorage.setItem('reader:word-mastery',JSON.stringify(wordMemoryMastery));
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
let studyCleanup={};try{studyCleanup=JSON.parse(localStorage.getItem('reader:study-cleanup'))||{}}catch{}
const initialStudyData={materials,miniTasks,studyCleanup,readCompletionResetAt};
const initialCleaned=clearOldReadCompletions(initialStudyData)+applyStudyCleanup(initialStudyData)+compactDeletedMaterials(initialStudyData)+backfillUndatedCompletions(initialStudyData)+backfillLegacyPurposeCompletions(initialStudyData);
materials=initialStudyData.materials;
if(initialCleaned)localStorage.setItem('reader:materials',JSON.stringify(materials));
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
  getMiniTasks:()=>miniTasks,
  openMiniTask:task=>{$('#open-wordbook').click();openMiniTask(task)},
  addItem:item=>{materials.push(item);localStorage.setItem('reader:materials',JSON.stringify(materials));queueCloudSave()},
  saveItems:()=>{localStorage.setItem('reader:materials',JSON.stringify(materials));queueCloudSave();renderContinuePanel()},
  deleteItem:id=>{const item=materials.find(value=>value.id===id);if(item){const deletedAt=Date.now();materials=materials.map(value=>value.id===id?{id,category:value.category,deletedAt,updatedAt:deletedAt}:value)}localStorage.setItem('reader:materials',JSON.stringify(materials));queueCloudSave()},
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
let favoriteOnly=false,collectionCategory='all',collectionPurpose='words';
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
  for(const entry of questionWords){
    if(!entry.form||!entry.quote)continue;
    const id=entry.form.trim().toLocaleLowerCase('en');
    if(!found.has(id))found.set(id,{word:id,meaning:'',sources:[]});
    const item=found.get(id);item.meaning=item.meaning||entry.meaning||wordbook[id]||'';
    item.sources.push({item:{category:'practice',title:'선택해서 저장'},entry});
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
function saveFavorite(word,value){
  favorites[word]={value,updatedAt:Date.now()};
  localStorage.setItem('reader:favorites',JSON.stringify(favorites));
  queueCloudSave();renderWordbook();
}
const materialCardId=(category,type,form)=>'material:'+category+':'+type+':'+practiceKey(form);
function collectionCards(type,category){
  if(category==='academic')return type==='words'
    ?collectedWords().map(group=>({id:'word:'+group.word,category,type,form:group.word,sources:group.sources,entry:group.sources[0]?.note,paper:true}))
    :type==='expressions'?collectedPdfExpressions().map(group=>({id:'pdf-expression:'+group.word.toLocaleLowerCase('en'),category,type,form:group.word,sources:group.sources,entry:group.sources[0]?.note,paper:true}))
    :collectedSentences().map(source=>({id:'sentence:'+source.note.id,category,type,form:source.note.form||source.note.quote,forms:[source.note.quote],sources:[source],entry:source.note,paper:true}));
  const entries=materials.filter(item=>item.category===category&&!item.deletedAt)
    .flatMap(item=>(item.expressions||[]).filter(entry=>studyEntryType(entry)===type).map(entry=>({item,entry})));
  return groupExpressionSources(entries).map(group=>({id:materialCardId(category,type,group.form),category,type,form:group.form,forms:group.sources.map(({entry})=>entry.form||entry.quote),sources:group.sources,entry:group.sources[0]?.entry,paper:false}));
}
function allCollectionCards(){
  const cards=['academic','news','scripts','essays'].flatMap(category=>['words','expressions','sentences'].flatMap(type=>collectionCards(type,category)));
  const grouped=groupCollectionCards(cards,expressionFormKey);
  for(const card of grouped)card.legacyMiniCompletions=legacyMiniAttemptCount(miniTasks,[card.id,...(card.legacyIds||[])]);
  return grouped;
}
function cardQuestions(card){return card.sources.flatMap(source=>(source.note||source.entry).practiceQuestions||[])}
function cardReadingQuestions(card){return card.sources.flatMap(source=>(source.note||source.entry).readingQuestions||[])}
function cardSpeakingQuestions(card){return card.sources.flatMap(source=>((source.note||source.entry).speakingQuestions||[]).filter(isSpeakingQuestion))}
function compareStudyCards(a,b){
  if(a.type==='words'&&b.type==='words'){
    const mode=$('#practice-sort').value;
    const created=card=>Math.max(0,...card.sources.map(source=>Number((source.note||source.entry)?.createdAt||source.item?.createdAt)||0));
    if(mode==='review-first'||mode==='priority'){
      const studiedA=Number(wordMemoryMastery[a.id]?.updatedAt)||0,studiedB=Number(wordMemoryMastery[b.id]?.updatedAt)||0;
      return studiedA-studiedB||created(b)-created(a)||a.form.localeCompare(b.form,'en');
    }
    return (mode==='oldest'?1:-1)*(created(a)-created(b))||a.form.localeCompare(b.form,'en');
  }
  if(PURPOSES.includes(collectionPurpose)){
    const mode=$('#practice-sort').value;
    if(mode==='priority'||mode==='review-first'){
      const first=purposeCompletionStats(a,miniTasks,collectionPurpose),second=purposeCompletionStats(b,miniTasks,collectionPurpose);
      if(mode==='priority'&&Boolean(first.count)!==Boolean(second.count))return first.count?1:-1;
      if(mode==='review-first'&&Boolean(first.count)!==Boolean(second.count))return first.count?-1:1;
      const age=first.lastStudiedAt-second.lastStudiedAt;
      if(first.count&&second.count&&age)return age;
      if(first.count!==second.count)return first.count-second.count;
      return compareSavedCards(a,b,mode==='priority'&&!first.count?'oldest':'newest');
    }
  }
  return compareSavedCards(a,b,$('#practice-sort').value);
}
function sortCards(cards){return cards.sort(compareStudyCards)}
function addPracticeControls(card,model){
  const questions=cardQuestions(model),footer=document.createElement('small'),selected=selectedCards.has(model.id);
  const selectable=compositionMode!==null||selectingCards;
  card.classList.toggle('practice-selectable',selectable);
  card.classList.toggle('practice-selected',selected);
  if(selectable){
    card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-pressed',String(selected));
    card.setAttribute('aria-label',model.form+' '+(selected?'선택됨':'선택하기'));
    const toggle=()=>{if(selectedCards.has(model.id))selectedCards.delete(model.id);else selectedCards.add(model.id);card.classList.toggle('practice-selected',selectedCards.has(model.id));card.setAttribute('aria-pressed',String(selectedCards.has(model.id)));if(compositionMode)saveCompositionSetup();updatePracticeStart();if(learningMode){renderLearningHub();saveLearningDraft()}};
    card.onclick=event=>{if(!event.target.closest('button,a,input,textarea,select,label'))toggle()};
    card.onkeydown=event=>{if(event.target===card&&(event.key==='Enter'||event.key===' ')){event.preventDefault();toggle()}};
  }
  const active=purposeCompletionStats(model,miniTasks,collectionPurpose);
  const studiedAt=model.type==='words'?Number(wordMemoryMastery[model.id]?.updatedAt)||0:active.lastStudiedAt;
  const counts=cardPurposes(model).map(purpose=>`${PURPOSE_LABELS[purpose]} ${purposeCompletionStats(model,miniTasks,purpose).count}회`).join(' · ');
  footer.className='practice-count';footer.textContent=model.type==='words'?'최종 학습 '+(studiedAt?new Date(studiedAt).toLocaleDateString('ko-KR'):'기록 없음'):counts+' · 최종 학습 '+(studiedAt?new Date(studiedAt).toLocaleDateString('ko-KR'):'기록 없음');card.append(footer);
}
function updatePracticeStart(){
  const count=selectedCards.size;$('#practice-start').textContent='선택한 카드 풀기 ('+count+')';$('#practice-start').disabled=!count;
  $('#practice-start').hidden=!selectingCards||!!compositionMode;
  $('#practice-select-mode').hidden=!!compositionMode;
  $('#practice-add').hidden=true;
  $('#practice-select-mode').textContent=selectingCards?'선택 마치기':'카드 선택하기';
  $('#practice-select-mode').setAttribute('aria-pressed',String(selectingCards));
  if(compositionMode)renderCompositionSelection();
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
function saveCardDetails(card,fields){
  const changedItems=new Set();
  for(const source of card.sources){
    const entry=source.note||source.entry;
    Object.assign(entry,fields);
    if(source.item){source.item.updatedAt=Date.now();changedItems.add(source.item.id)}
    else if(source.paper)updateStoredNote(source,fields);
  }
  if(changedItems.size){localStorage.setItem('reader:materials',JSON.stringify(materials));queueCloudSave()}
}
let addedDateMode='all',wordMemoryMode=false;
function renderAddedDateControls(){
  $('#added-date-all').setAttribute('aria-pressed',String(addedDateMode==='all'));
  $('#added-date-range-button').setAttribute('aria-pressed',String(addedDateMode==='range'));
  $('#added-date-range').hidden=addedDateMode!=='range';
}
function wordMeaning(card){
  const questionWord=card.sources.find(source=>source.item?.category==='practice')?.entry;
  return questionWord?.meaning||card.entry?.meaning||card.sources.find(item=>(item.entry||item.note).meaning)?.entry?.meaning||card.sources.find(item=>(item.entry||item.note).meaning)?.note?.meaning||wordbook[practiceKey(card.form)]||'';
}
function saveWordMemoryState(){
  localStorage.setItem('reader:word-memory',JSON.stringify(wordMemorySession));
  localStorage.setItem('reader:word-mastery',JSON.stringify(wordMemoryMastery));
  queueCloudSave();renderWordbook();
}
function gradeWordMemory(){
  const cards=collectionListCards().shown.filter(card=>wordMemoryStatus(wordMemorySession,card.id)==='pending');
  const inputs=[...document.querySelectorAll('#word-list .word-memory-card input')];
  const blank=inputs.find(input=>!input.value.trim());
  if(blank){blank.focus();status('모든 단어의 답을 적은 뒤 한꺼번에 채점해 주세요.');return}
  const answers=Object.fromEntries(inputs.map(input=>[input.dataset.cardId,input.value]));
  const graded=gradeWordMemoryRound(wordMemorySession,wordMemoryMastery,cards,answers);
  wordMemorySession=graded.session;wordMemoryMastery=graded.mastery;
  const available=new Set(allCollectionCards().filter(item=>item.type==='words').map(item=>item.id));
  if(wordMemorySession.cardIds.filter(id=>available.has(id)).every(id=>wordMemoryStatus(wordMemorySession,id)==='done')){
    wordMemorySession=completeWordMemorySession(wordMemorySession);wordMemoryMode=false;$('#word-filters').hidden=false;
    saveWordMemoryState();status('선택한 단어를 모두 맞혔어요. 암기 세션을 마쳤어요.');return;
  }
  saveWordMemoryState();
  status('맞힌 단어는 목록에서 빠졌어요. 틀린 단어의 정답을 확인한 뒤 다시 시험해 보세요.');
}
function renderWordMemoryQuiz(root,card){
  const state=wordMemoryStatus(wordMemorySession,card.id),article=document.createElement('article'),meaning=document.createElement('p');
  article.className='word-card word-memory-card word-memory-'+(state==='wrong'?'yellow':wordMasteryColor(wordMemoryMastery,card.id));meaning.className='word-memory-meaning';meaning.textContent=wordMeaning(card)||'뜻 미입력';article.append(meaning);
  if(state==='wrong'){
    const answer=document.createElement('strong');answer.textContent='정답: '+card.form;article.append(answer);
  }else{
    const input=document.createElement('input');
    input.type='text';input.autocomplete='off';input.spellcheck=false;input.placeholder='영어 단어 입력';input.setAttribute('aria-label',meaning.textContent+' 영어 단어');
    input.dataset.cardId=card.id;input.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();const inputs=[...document.querySelectorAll('#word-list .word-memory-card input')];inputs[inputs.indexOf(input)+1]?.focus()}};
    article.append(input);
  }
  root.append(article);
}
function collectionListCards(){
  const query=$('#word-search').value.trim().toLocaleLowerCase('en');
  const source=$('#source-filter').value;
  const collection=allCollectionCards();
  const stateFilter=collectionPurpose==='words'?'all':$('#practice-state-filter').value;
  const stateMatches=card=>{
    if(stateFilter==='all')return true;
    if(stateFilter==='unpracticed')return purposeCompletionStats(card,miniTasks,collectionPurpose).count===0;
    if(stateFilter==='practiced')return purposeCompletionStats(card,miniTasks,collectionPurpose).count>0;
    return true;
  };
  const all=collection.filter(card=>(collectionPurpose==='words'?card.type==='words':card.type!=='words')&&
    (collectionPurpose==='words'||cardPurposes(card).includes(collectionPurpose)));
  const shown=sortCards(all.filter(card=>wordMemoryMode?wordMemoryActive(wordMemorySession)&&wordMemorySession.cardIds.includes(card.id)&&wordMemoryStatus(wordMemorySession,card.id)!=='done':
    stateMatches(card)&&
    (addedDateMode==='all'||cardAddedInRange(card,$('#added-date-from').value,$('#added-date-to').value))&&
    (source==='all'||card.sources.some(item=>(item.item?.category||'academic')===source))&&
    (!favoriteOnly||favorites[card.id]?.value||card.sources.some(item=>favorites[item.entry?'material:'+item.entry.id:item.note?.type==='sentence'?'sentence:'+item.note.id:item.note?.type==='expression'?'pdf-expression:'+practiceKey(item.note.form||item.note.quote):practiceKey(item.note?.form||item.note?.quote)]?.value))&&
    (!query||[card.form,...card.sources.flatMap(item=>[item.entry?.meaning,item.entry?.context,item.note?.meaning,item.note?.context,item.item?.title,item.paper?.title])].some(value=>String(value||'').toLocaleLowerCase('en').includes(query)))));
  if(wordMemoryMode&&wordMemorySession?.roundOrder){
    const positions=new Map(wordMemorySession.roundOrder.map((id,index)=>[id,index]));
    shown.sort((a,b)=>(positions.get(a.id)??Number.MAX_SAFE_INTEGER)-(positions.get(b.id)??Number.MAX_SAFE_INTEGER));
  }
  return {all,shown};
}
function renderPurposeCollection(){
  const state=$('#practice-state-filter');state.hidden=collectionPurpose==='words';
  if(state.value.startsWith('task-'))state.value='all';
  const root=$('#word-list'),{all,shown}=collectionListCards();
  $('#word-count').textContent=shown.length+' / '+all.length+'개 '+(collectionPurpose==='words'?'단어':PURPOSE_LABELS[collectionPurpose]+' 카드')+(!wordMemoryMode&&addedDateMode==='range'?' · '+$('#added-date-from').value+($('#added-date-from').value===$('#added-date-to').value?'':' ~ '+$('#added-date-to').value):'');
  root.replaceChildren();
  if(!shown.length){
    const message=document.createElement('p'),action=document.createElement('button');
    const hasExpressions=allCollectionCards().some(card=>card.type!=='words');
    if(!hasExpressions&&collectionPurpose!=='words'){
      message.textContent='아직 저장한 표현 카드가 없어요.';action.textContent='지문에서 첫 표현 저장하기';action.onclick=()=>returnToLibrary('news');
    }else if(all.length){
      message.textContent='현재 필터에 맞는 카드가 없어요.';action.textContent='필터 초기화';action.onclick=()=>{collectionCategory='all';favoriteOnly=false;addedDateMode='all';$('#practice-state-filter').value='all';$('#word-search').value='';renderWordbook()};
    }else{message.textContent='이 태그에 저장된 카드가 없어요. 다른 태그를 선택해 보세요.';root.append(message);return}
    root.append(message,action);return;
  }
  for(const card of shown){
    if(wordMemoryMode&&card.type==='words'){renderWordMemoryQuiz(root,card);continue}
    const article=document.createElement('article'),head=document.createElement('div'),title=document.createElement('strong'),actions=document.createElement('div');
    article.className='word-card purpose-card'+(card.type==='words'?' word-memory-'+wordMasteryColor(wordMemoryMastery,card.id):'');head.className='word-card-head';title.textContent=card.form;
    actions.className='word-card-head-actions';
    const favorite=document.createElement('button');favorite.type='button';favorite.textContent=favorites[card.id]?.value?'★':'☆';favorite.title='즐겨찾기';favorite.setAttribute('aria-pressed',String(!!favorites[card.id]?.value));favorite.onclick=()=>saveFavorite(card.id,!favorites[card.id]?.value);actions.append(favorite);
    const listen=document.createElement('button');listen.type='button';listen.textContent='🔊';listen.title='발음 듣기';listen.onclick=()=>speakWord(card.form);actions.append(listen);
    head.append(title,actions);article.append(head);
    if(card.type!=='words'){
      const tagRow=document.createElement('div');tagRow.className='purpose-badges';
      for(const purpose of cardPurposes(card)){const badge=document.createElement('span');badge.textContent=PURPOSE_LABELS[purpose];badge.dataset.purpose=purpose;tagRow.append(badge)}
      article.append(tagRow);
    }
    const questionWord=card.type==='words'?card.sources.find(source=>source.item?.category==='practice')?.entry:null;
    const meaning=document.createElement('p');meaning.textContent=wordMeaning(card)||'뜻 미입력';article.append(meaning);
    if(card.type==='words'){
      if(questionWord){const editMeaning=document.createElement('button');editMeaning.type='button';editMeaning.className='question-word-edit';editMeaning.textContent='뜻 수정';editMeaning.onclick=()=>openQuestionWordDialog(questionWord.context,questionWord);article.append(editMeaning)}
    }
    const sourceRow=document.createElement('div');sourceRow.className='source-badges';
    for(const category of new Set(card.sources.map(item=>item.item?.category||'academic'))){const badge=document.createElement('span');badge.textContent=compositionSourceLabel[category];badge.dataset.source=category;sourceRow.append(badge)}
    article.append(sourceRow);
    for(const item of card.sources){
      const context=(item.entry||item.note).context||item.entry?.quote||item.note?.quote;
      if(!context)continue;
      const line=document.createElement('div');line.className='purpose-example';line.title=context;appendExpressionExample(line,context,(item.entry||item.note).quote||card.form);article.append(line);
    }
    if(card.type!=='words'){
      const edit=document.createElement('button'),editor=document.createElement('div'),checks=document.createElement('div'),save=document.createElement('button');
      edit.type='button';edit.className='purpose-edit-toggle';edit.textContent='태그 수정';
      editor.className='purpose-card-editor';editor.hidden=true;
      checks.className='purpose-card-checks';
      for(const purpose of PURPOSES){const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.value=purpose;box.checked=cardPurposes(card).includes(purpose);label.append(box,document.createTextNode(PURPOSE_LABELS[purpose]));checks.append(label)}
      save.type='button';save.textContent='저장';save.onclick=()=>{const purposes=[...checks.querySelectorAll('input:checked')].map(input=>input.value);setCardPurposes(card,purposes);saveCardDetails(card,{purposes});renderWordbook();status('학습 태그를 저장했어요.')};
      edit.onclick=()=>{editor.hidden=!editor.hidden};
      editor.append(checks,save);article.append(edit,editor);
    }
    addPracticeControls(article,card);root.append(article);
  }
}
function renderWordMemoryToolbar(){
  const toolbar=$('#word-memory-toolbar');toolbar.hidden=collectionPurpose!=='words'||!!compositionMode||!!learningMode;
  if(toolbar.hidden)return;
  const active=wordMemoryActive(wordMemorySession),select=$('#word-memory-pool'),count=$('#word-memory-count'),toggle=$('#word-memory-toggle'),progress=$('#word-memory-progress'),grade=$('#word-memory-grade'),retry=$('#word-memory-retry');
  if(active){select.value=wordMemorySession.mode;count.value=wordMemorySession.cardIds.length}
  select.disabled=active;count.disabled=active;
  toggle.textContent=wordMemoryMode?'목록 보기':'암기 모드';toggle.setAttribute('aria-pressed',String(wordMemoryMode));
  const pending=active?wordMemorySession.cardIds.filter(id=>wordMemoryStatus(wordMemorySession,id)==='pending').length:0;
  const wrong=active?wordMemorySession.cardIds.filter(id=>wordMemoryStatus(wordMemorySession,id)==='wrong').length:0;
  grade.hidden=!wordMemoryMode||!pending;retry.hidden=!wordMemoryMode||!!pending||!wrong;
  if(active){
    const done=wordMemorySession.cardIds.filter(id=>wordMemoryStatus(wordMemorySession,id)==='done').length;
    progress.textContent=`이번 세션 ${done}/${wordMemorySession.cardIds.length}개 맞힘 · 중간에 나가도 이어서 하고, 새 단어는 이번 세션에 추가되지 않아요.`;
  }else{
    const available=wordMemoryCandidates(collectionListCards().shown,select.value,wordMemoryMastery).filter(card=>wordMeaning(card)).length;
    progress.textContent=`현재 필터에서 ${available}개 선택 가능`;
  }
}
function renderWordbook(){
  renderAddedDateControls();
  if(wordMemoryMode)$('#word-filters').hidden=true;
  $('#wordbook-view').dataset.purpose=collectionPurpose;
  for(const tab of document.querySelectorAll('#purpose-tabs button')){const active=tab.dataset.purpose===collectionPurpose;tab.classList.toggle('active',active);tab.setAttribute('aria-selected',String(active))}
  $('#source-filter').value=collectionCategory;
  $('#home').textContent=folderBackLabel('all');
  $('#favorite-filter').textContent=favoriteOnly?'★ 즐겨찾기만':'☆ 즐겨찾기만';
  $('#favorite-filter').classList.toggle('active',favoriteOnly);
  $('#favorite-filter').setAttribute('aria-pressed',String(favoriteOnly));
  $('#practice-add').hidden=true;
  $('#practice-select-mode').hidden=true;$('#practice-start').hidden=true;
  renderLearningHub();renderWordMemoryToolbar();renderPurposeCollection();
  if(weeklyEssayOpen){$('#word-list').hidden=true;$('#word-filters').hidden=true;renderWeeklyEssay()}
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
function quickMeaningAnswer(container,answer,prefix=''){
  container.classList.add('quick-meaning-answer');
  container.replaceChildren(document.createTextNode(prefix));
  const meaning=document.createElement('span');meaning.className='quick-meaning-result';meaning.hidden=true;
  let request=0,activeWord='';
  for(const part of String(answer||'').split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/g)){
    if(!/^[A-Za-z]/.test(part)){container.append(document.createTextNode(part));continue}
    const word=document.createElement('button');word.type='button';word.className='quick-meaning-word';word.textContent=part;word.setAttribute('aria-label',part+' 뜻 확인');
    word.onclick=async()=>{
      if(activeWord===part&&!meaning.hidden){meaning.hidden=true;return}
      activeWord=part;const current=++request;meaning.hidden=false;meaning.textContent=part+' · 뜻 찾는 중…';
      const translated=wordbook[part.toLocaleLowerCase('en')]||await translateWord(part);
      if(current===request&&container.isConnected){
        const save=document.createElement('button');save.type='button';save.className='quick-meaning-save';save.textContent='원형으로 저장';
        save.onclick=()=>openQuestionWordDialog(String(answer||''),null,part);
        meaning.replaceChildren(document.createTextNode(part+' · '+(translated||'뜻을 찾지 못했어요.')),save);
      }
    };
    container.append(word);
  }
  container.append(meaning);
}
const questionWordDialog=document.createElement('dialog');questionWordDialog.id='question-word-dialog';
questionWordDialog.innerHTML='<form><h2>단어 원형으로 저장</h2><p>본문형을 남기고 원형을 확인해 저장해요. 예: went → go</p><label>본문에서 선택한 형태<input name="quote" required placeholder="예: went"></label><label>원형<input name="form" required placeholder="예: go"></label><label>뜻 · 자동 입력 후 수정 가능<input name="meaning" placeholder="자동으로 뜻을 찾는 중…"></label><p class="question-word-context"></p><div><button type="button" data-translate>뜻 다시 찾기</button><button type="button" data-cancel>취소</button><button type="submit">저장</button></div></form>';
document.body.append(questionWordDialog);
const questionWordForm=questionWordDialog.querySelector('form'),questionQuote=questionWordForm.elements.quote,questionLemma=questionWordForm.elements.form,questionMeaning=questionWordForm.elements.meaning;
let questionWordContext='',editingQuestionWord=null,meaningLookup=0,autoQuestionMeaning='';
async function fillQuestionMeaning(){
  const request=++meaningLookup,lemma=questionLemma.value.trim();if(!isEnglishWord(lemma))return;
  const meaning=wordbook[lemma.toLocaleLowerCase('en')]||await translateWord(lemma);
  if(request===meaningLookup&&(!questionMeaning.value||questionMeaning.value===autoQuestionMeaning)){
    questionMeaning.value=meaning;autoQuestionMeaning=meaning;
    questionMeaning.placeholder=meaning?'뜻을 수정할 수 있어요.':'뜻을 찾지 못했어요. 나중에 수정할 수 있어요.';
  }
}
function openQuestionWordDialog(context,entry=null,selected=''){
  editingQuestionWord=entry;questionWordContext=context||entry?.context||'';autoQuestionMeaning='';
  const initial=isEnglishWord(selected)?selected:'';
  questionQuote.value=entry?.quote||initial;questionLemma.value=entry?.form||initial;questionMeaning.value=entry?.meaning||'';
  questionQuote.readOnly=!!entry;questionLemma.readOnly=!!entry;
  questionWordForm.querySelector('.question-word-context').textContent=questionWordContext;
  questionWordDialog.showModal();
  if(!questionMeaning.value)fillQuestionMeaning();
  (questionLemma.value?questionLemma:questionQuote).focus();
}
questionLemma.oninput=()=>{if(!editingQuestionWord&&questionMeaning.value===autoQuestionMeaning){questionMeaning.value='';autoQuestionMeaning=''};fillQuestionMeaning()};
questionWordForm.querySelector('[data-translate]').onclick=()=>{questionMeaning.value='';autoQuestionMeaning='';fillQuestionMeaning()};
questionWordForm.querySelector('[data-cancel]').onclick=()=>questionWordDialog.close();
questionWordForm.onsubmit=async event=>{
  event.preventDefault();
  const saveButton=questionWordForm.querySelector('[type=submit]');saveButton.disabled=true;
  try{
    if(!questionMeaning.value.trim())await fillQuestionMeaning();
    const entry=saveQuestionWord(questionWords,{quote:questionQuote.value,form:questionLemma.value,meaning:questionMeaning.value,context:questionWordContext});
    wordbook[entry.form.toLocaleLowerCase('en')]=entry.meaning;
    localStorage.setItem('reader:question-words',JSON.stringify(questionWords));localStorage.setItem('reader:wordbook',JSON.stringify(wordbook));queueCloudSave();
    questionWordDialog.close();if(!$('#wordbook-view').hidden)renderWordbook();status(entry.meaning?'단어를 원형으로 저장했어요.':'단어를 저장했어요. 뜻은 나중에 수정할 수 있어요.');
  }catch(error){status(error.message)}finally{saveButton.disabled=false}
};
const questionWordPopover=document.createElement('div'),questionWordMeaningButton=document.createElement('button'),questionWordSaveButton=document.createElement('button'),questionWordMeaningResult=document.createElement('span');
questionWordPopover.className='question-word-popover';questionWordPopover.hidden=true;questionWordMeaningButton.type='button';questionWordMeaningButton.textContent='뜻만 보기';questionWordSaveButton.type='button';questionWordSaveButton.textContent='원형으로 저장';questionWordMeaningResult.className='question-word-meaning';questionWordMeaningResult.hidden=true;
questionWordPopover.append(questionWordMeaningButton,questionWordSaveButton,questionWordMeaningResult);document.body.append(questionWordPopover);
let selectedQuestionWord=null,selectionTimer=null,selectionPoint=null,questionMeaningRequest=0;
function hideQuestionWordPopover(){questionWordPopover.hidden=true;questionWordMeaningResult.hidden=true;selectedQuestionWord=null;questionMeaningRequest++}
function showQuestionWordPopover(){
  if(document.querySelector('dialog[open]')){hideQuestionWordPopover();return}
  const editor=document.activeElement;
  let word='',context='',rect=null,source='';
  if(editor?.matches('textarea,input[type="text"],input[type="search"]')&&!editor.closest('dialog,#editor')&&editor.selectionStart!==editor.selectionEnd){
    const start=editor.selectionStart,end=editor.selectionEnd;
    word=editor.value.slice(start,end).trim().replace(/^[^A-Za-z]+|[^A-Za-z]+$/g,'');
    context=sentenceAround(editor.value,start,end);
    rect=selectionPoint?.target===editor?{left:selectionPoint.x,top:selectionPoint.y,bottom:selectionPoint.y,width:1,height:1}:editor.getBoundingClientRect();
  }
  const selection=window.getSelection();
  if(!word&&selection&&!selection.isCollapsed&&selection.rangeCount){
    const range=selection.getRangeAt(0),anchor=range.startContainer.nodeType===Node.ELEMENT_NODE?range.startContainer:range.startContainer.parentElement,focus=range.endContainer.nodeType===Node.ELEMENT_NODE?range.endContainer:range.endContainer.parentElement;
    if(anchor&&focus&&document.body.contains(anchor)&&!anchor.closest('dialog,#editor,.question-word-popover,[contenteditable="true"]')&&!focus.closest('dialog,#editor,.question-word-popover,[contenteditable="true"]')){
      word=selection.toString().trim().replace(/^[^A-Za-z]+|[^A-Za-z]+$/g,'');
      rect=range.getBoundingClientRect();source=anchor.closest('#material-body')&&anchor.closest('#material-body')===focus.closest('#material-body')?'material':'';
      const line=anchor.closest('p,.learning-reading-context,.ielts-summary-prompt,.ielts-summary-answer,.ielts-summary-evidence,#material-body')||anchor;
      if(line.contains(range.startContainer)&&line.contains(range.endContainer)){
        const before=document.createRange();before.selectNodeContents(line);before.setEnd(range.startContainer,range.startOffset);
        const start=before.toString().length;context=sentenceAround(line.textContent,start,start+word.length);
      }
      context||=line.textContent.trim().slice(0,500);
    }
  }
  if(!isEnglishWord(word)||!rect||(!rect.width&&!rect.height)){hideQuestionWordPopover();return}
  if(selectedQuestionWord?.word!==word||selectedQuestionWord?.context!==context)questionWordMeaningResult.hidden=true;
  selectedQuestionWord={word,context,source};
  questionWordPopover.style.left=Math.max(8,Math.min(innerWidth-240,rect.left))+'px';
  questionWordPopover.style.top=(rect.top>80?rect.top-62:rect.bottom+8)+'px';
  questionWordPopover.hidden=false;
}
document.addEventListener('pointerup',event=>{if(questionWordPopover.contains(event.target))return;selectionPoint={target:event.target,x:event.clientX,y:event.clientY};setTimeout(showQuestionWordPopover,0)});
document.addEventListener('pointerdown',event=>{if(!questionWordPopover.contains(event.target))hideQuestionWordPopover()});
document.addEventListener('keyup',showQuestionWordPopover);
document.addEventListener('selectionchange',()=>{clearTimeout(selectionTimer);selectionTimer=setTimeout(showQuestionWordPopover,180)});
questionWordPopover.onpointerdown=event=>event.preventDefault();
questionWordMeaningButton.onclick=async()=>{
  const selected=selectedQuestionWord;if(!selected)return;
  const request=++questionMeaningRequest;questionWordMeaningResult.hidden=false;questionWordMeaningResult.textContent=selected.word+' · 뜻 찾는 중…';
  const meaning=wordbook[selected.word.toLocaleLowerCase('en')]||await translateWord(selected.word);
  if(request===questionMeaningRequest&&!questionWordPopover.hidden)questionWordMeaningResult.textContent=selected.word+' · '+(meaning||'뜻을 찾지 못했어요.');
};
questionWordSaveButton.onclick=()=>{
  const selected=selectedQuestionWord;if(!selected)return;
  if(selected.source==='material'){
    $('#material-body').dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
    if(!$('#save-word').disabled){hideQuestionWordPopover();$('#save-word').click();return}
  }
  hideQuestionWordPopover();openQuestionWordDialog(selected.context,null,selected.word);window.getSelection()?.removeAllRanges();
};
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
  practiceQueue=[];practiceSessionCards=[];practiceResult=null;selectedCards.clear();selectingCards=compositionMode==='sentence'||!!learningMode;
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
  $('#practice-panel').dataset.wordSaveReady='false';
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
  if(card.paper)updateStoredNote(card.sources[0],{practiceQuestions:card.entry.practiceQuestions,readingQuestions:card.entry.readingQuestions,speakingQuestions:card.entry.speakingQuestions,practiceMistakes:card.entry.practiceMistakes,practiceCompletions:card.entry.practiceCompletions,practiceLastCompletedAt:card.entry.practiceLastCompletedAt,practiceLastStudiedAt:card.entry.practiceLastStudiedAt,practiceCompletionsByPurpose:card.entry.practiceCompletionsByPurpose,practiceLastStudiedByPurpose:card.entry.practiceLastStudiedByPurpose});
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
  $('#practice-panel').dataset.wordSaveReady='true';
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
  for(const card of practiceSessionCards)recordCardCompletion(card,collectionPurpose,completedAt);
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
  const parsed=parsePracticeQuestions($('#practice-paste').value),matched=matchPracticeQuestions(parsed.rows,allCollectionCards(),collectionCategory,{purpose:'write'});
  const errors=[...parsed.errors,...matched.errors,...matched.matches.filter(row=>!cardPurposes(row.card).includes('write')).map(row=>`${row.line}행: to write 태그가 없는 카드예요.`)],preview=$('#practice-preview');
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
  $('#practice-request').value='<쓰기 태그 연습문제 제작>\n'+dailyWritingPrompt(allCollectionCards());
  $('#practice-import-save').disabled=true;$('#practice-import').showModal();$('#practice-paste').focus();
};
const taggedQuestionDialog=document.createElement('dialog');taggedQuestionDialog.id='tagged-question-import';
taggedQuestionDialog.innerHTML='<h2>카드 연습 문제 붙여넣기</h2><p>이미 문제가 있거나 다른 태그의 카드여도 아래에 바로 붙여넣을 수 있어요.</p><button id="tagged-question-copy" type="button">요청문 복사</button><textarea id="tagged-question-request" rows="10" aria-label="태그별 문제 요청문"></textarea><textarea id="tagged-question-paste" rows="10" aria-label="태그별 문제 붙여넣기" placeholder="to speak | make a difference | Has anyone made a difference in your life? | My friend made a real difference in my life. | 친구 덕분에 긍정적인 변화를 겪었다고 답하세요."></textarea><p id="tagged-question-preview" role="status"></p><div class="review-actions"><button id="tagged-question-save" type="button">모두 저장</button><button id="tagged-question-close" type="button">닫기</button></div>';
document.body.append(taggedQuestionDialog);
let taggedDialogCards=[];
function openTaggedQuestionImport(cards=allCollectionCards(),purpose=null){
  taggedDialogCards=cards.filter(card=>card.type!=='words');
  taggedQuestionDialog.querySelector('h2').textContent=purpose?`선택한 카드에 문제 붙여넣기`:'카드 연습 문제 붙여넣기';
  taggedQuestionDialog.querySelector('#tagged-question-request').value='<태그별 연습문제 제작>\n'+bulkTaggedQuestionPrompt(taggedDialogCards,purpose);
  taggedQuestionDialog.querySelector('#tagged-question-paste').value='';
  const counts=Object.fromEntries(PURPOSES.map(tag=>[tag,taggedDialogCards.filter(card=>missingQuestionTags(card).includes(tag)).length]));
  taggedQuestionDialog.querySelector('#tagged-question-preview').textContent=`대상 카드 ${taggedDialogCards.length}개 · 새 문제 요청: to read ${counts.read}개 / to write ${counts.write}개 / to speak ${counts.speak}개`;
  taggedQuestionDialog.showModal();
}
taggedQuestionDialog.querySelector('#tagged-question-copy').onclick=async()=>{
  const input=taggedQuestionDialog.querySelector('#tagged-question-request');
  try{await navigator.clipboard.writeText(input.value);status('요청문을 복사했어요.')}catch{input.focus();input.select();status('요청문을 선택했어요. 복사해 주세요.')}
};
taggedQuestionDialog.querySelector('#tagged-question-close').onclick=()=>taggedQuestionDialog.close();
taggedQuestionDialog.querySelector('#tagged-question-save').onclick=()=>{
  const parsed=parseTaggedQuestions(taggedQuestionDialog.querySelector('#tagged-question-paste').value),cards=taggedDialogCards,matches=[],errors=[...parsed.errors];
  for(const purpose of PURPOSES){
    const matched=matchPracticeQuestions(parsed.rows.filter(row=>row.purpose===purpose),cards,collectionCategory);
    matches.push(...matched.matches);errors.push(...matched.errors);
  }
  const preview=taggedQuestionDialog.querySelector('#tagged-question-preview');
  if(errors.length){preview.textContent=errors.join('\n');return}
  for(const row of matches){
    const entry=row.card.entry,at=Date.now();
    if(!cardPurposes(row.card).includes(row.purpose)){
      const purposes=mergePurposeTags(cardPurposes(row.card),[row.purpose]);
      setCardPurposes(row.card,purposes);saveCardDetails(row.card,{purposes});
    }
    if(row.purpose==='read'){
      entry.readingQuestions??=[];entry.readingQuestions.push({id:crypto.randomUUID(),sentence:row.sentence,highlight:row.highlight,answer:row.answer,options:row.options,createdAt:at});
    }else if(row.purpose==='write'){
      entry.practiceQuestions??=[];entry.practiceQuestions.push({id:crypto.randomUUID(),english:row.english,korean:row.korean,createdAt:at});
    }else{
      entry.speakingQuestions??=[];entry.speakingQuestions.push({id:crypto.randomUUID(),question:row.question,guidance:row.guidance,answer:row.answer,createdAt:at});
    }
    savePracticeCard(row.card);
  }
  taggedQuestionDialog.close();renderWordbook();status(`${matches.length}개 문제를 태그별로 저장했어요.`);
};
const practiceRequest=document.createElement('textarea'),practiceCopy=document.createElement('button');
practiceRequest.id='practice-request';practiceRequest.rows=5;practiceRequest.setAttribute('aria-label','문제 생성 요청문');
practiceCopy.type='button';practiceCopy.textContent='문제 0개 카드 요청문 복사';practiceCopy.onclick=async()=>{try{await navigator.clipboard.writeText(practiceRequest.value);status('요청문을 복사했어요.')}catch{practiceRequest.focus();practiceRequest.select();status('요청문을 선택했어요. 복사해 주세요.')}};
$('#practice-paste').before(practiceCopy,practiceRequest);
const readingDialog=document.createElement('dialog');
readingDialog.id='reading-import';
readingDialog.innerHTML='<h2>to read 문제 일괄 추가</h2><p>한 줄에 하나씩 표현 형태 | [[밑줄 부분]]이 있는 영어 문장 | 같은 뜻의 문장 | 오답1 | 오답2 | 오답3 순서로 붙여넣으세요.</p><button id="reading-copy" type="button">요청문 복사</button><textarea id="reading-request" rows="6"></textarea><textarea id="reading-paste" rows="8" placeholder="reduce waste | Cities can [[reduce waste]] by recycling. | Recycling helps cities produce less waste. | Recycling makes cities larger. | Cities need more waste. | Waste cannot be recycled."></textarea><p id="reading-preview" role="status"></p><button id="reading-save" type="button">저장</button><button id="reading-close" type="button">닫기</button>';
document.body.append(readingDialog);
function openReadingImport(){
  const selected=selectedLearningCards();
  const cards=(selected.length?selected:eligibleCards(allCollectionCards(),{purpose:'read'})).filter(card=>!cardReadingQuestions(card).length);
  readingDialog.querySelector('#reading-request').value='<읽기 태그 연습문제 제작>\n'+dailyReadingPrompt(cards);
  readingDialog.querySelector('#reading-paste').value='';
  readingDialog.querySelector('#reading-preview').textContent=cards.length+'개 카드에 문제를 추가할 수 있어요.';
  readingDialog.showModal();
}
readingDialog.querySelector('#reading-copy').onclick=async()=>{
  const input=readingDialog.querySelector('#reading-request');try{await navigator.clipboard.writeText(input.value);status('요청문을 복사했어요.')}catch{input.focus();input.select();status('요청문을 선택했어요. 복사해 주세요.')}
};
readingDialog.querySelector('#reading-close').onclick=()=>readingDialog.close();
readingDialog.querySelector('#reading-save').onclick=()=>{
  const parsed=parseReadingQuestions(readingDialog.querySelector('#reading-paste').value);
  const matched=matchPracticeQuestions(parsed.rows,allCollectionCards(),collectionCategory,{purpose:'read'});
  const errors=[...parsed.errors,...matched.errors,...matched.matches.filter(row=>!cardPurposes(row.card).includes('read')).map(row=>`${row.line}행: to read 태그가 없는 카드예요.`)];
  if(errors.length){readingDialog.querySelector('#reading-preview').textContent=errors.join('\n');return}
  for(const row of matched.matches){
    row.card.entry.readingQuestions??=[];
    row.card.entry.readingQuestions.push({id:crypto.randomUUID(),sentence:row.sentence,highlight:row.highlight,answer:row.answer,options:row.options,createdAt:Date.now()});
    savePracticeCard(row.card);
  }
  readingDialog.close();renderWordbook();if(learningMode==='practice'&&learningStep==='setup')clearDraft(learningDraftKey);status(matched.matches.length+'개 읽기 문제를 저장했어요.');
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
  if(learningMode==='practice'&&learningStep==='setup')clearDraft(learningDraftKey);
  status(rows.length+'개 문제를 저장된 카드에 추가했어요.');
};
const learningHub=$('#learning-hub');
learningHub.innerHTML=`<div class="learning-head"><div><small>YOUR LITTLE STUDY DESK</small><h2 id="learning-title">Practice</h2><p id="learning-guide"></p></div><button id="learning-close" type="button">닫기</button></div>
  <nav class="learning-mode" aria-label="학습 종류"><button type="button" data-learning-mode="practice">Practice</button><button type="button" id="learning-weekly-open">이번 주 태스크</button></nav>
  <nav class="learning-purposes" aria-label="연습 태그"><button type="button" data-learning-purpose="read">to read</button><button type="button" data-learning-purpose="write">to write</button><button type="button" data-learning-purpose="speak">to speak</button></nav>
  <div id="learning-setup"><button id="learning-quick-start" type="button">추천 카드로 바로 시작</button><div class="learning-pick"><label>뽑는 방식<select id="learning-pick-mode"><option value="all">전체 랜덤</option><option value="new">신규 · 완료 0회</option><option value="review">복습 · 오래된 순</option></select></label><label>카드 개수<input id="learning-count" type="number" min="1" value="3"></label><button id="learning-random" type="button">🎲 랜덤으로 뽑기</button><button id="learning-clear" type="button">선택 비우기</button></div><p id="learning-available"></p><div id="learning-selected"></div><div id="learning-missing" class="learning-missing" hidden><p id="learning-missing-message"></p></div><div class="learning-actions"><button id="learning-start" type="button">시작하기</button><button id="learning-add-questions" type="button">선택한 카드에 문제 추가</button><button id="learning-copy" type="button">채팅 요청문 복사</button><button id="learning-edit-template" type="button">요청문 틀 수정</button></div><textarea id="learning-prompt" readonly aria-label="채팅 요청문"></textarea><div id="learning-template-editor" hidden><p>선택한 표현은 {표현} 자리에 들어가요.</p><textarea id="learning-template" rows="4" aria-label="요청문 틀"></textarea><div class="learning-actions"><button id="learning-template-save" type="button">틀 저장</button><button id="learning-template-reset" type="button">기본 틀로 되돌리기</button></div></div><div id="learning-mini-editor" hidden><h3>채팅에서 만든 문단 연습 문제 붙여넣기</h3><p id="learning-paste-guide"></p><textarea id="learning-paste" rows="5"></textarea><p id="learning-paste-count" role="status"></p><button id="learning-save-mini" type="button">문단 문제 저장</button><h3>저장한 연습 문제</h3><div id="learning-mini-list"></div></div></div>
  <div id="learning-test" hidden></div>`;
let learningMode=null,learningStep='setup',learningQueue=[],learningSessionCards=[],learningActiveTask=null,learningRecognition=null,learningTimer=null,learningSeconds=120,writingCorrectWordIndices=new Set();
const learningDraftKey='reader:learning-draft';
const miniTaskDraftKey=id=>'mini-task-draft:'+id;
const taskDraftOwnerKey='mini-task-draft-owner';
let draftSyncTimer=null,draftSyncInFlight=false,draftSyncPending=false,draftSyncDone=Promise.resolve();
function taskDraftsForCurrentAccount(){
  const owner=localStorage.getItem(taskDraftOwnerKey)||localStorage.getItem('reader:cloud-owner');
  if(signedIn&&owner&&owner!==signedIn.id)return [];
  const drafts=[];
  for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key.startsWith('mini-task-draft:')){const draft=readDraft(key);if(draft?.taskId)drafts.push(draft)}}
  return drafts;
}
function queueTaskDraftSync(){
  if(!signedIn)return;
  const indicator=learningEl('learning-test').querySelector('.learning-draft-status');if(indicator)indicator.textContent='저장 중…';
  draftSyncPending=true;clearTimeout(draftSyncTimer);draftSyncTimer=setTimeout(syncTaskDrafts,1000);
}
async function syncTaskDrafts(){
  if(!signedIn)return;
  if(draftSyncInFlight){draftSyncPending=true;await draftSyncDone;return}
  let resolveSync;draftSyncDone=new Promise(resolve=>resolveSync=resolve);
  const userId=signedIn.id;draftSyncInFlight=true;draftSyncPending=false;
  try{
    const {data,error}=await cloud.from('learning_task_drafts').select('task_id,draft').eq('user_id',userId);
    if(error)throw error;
    if(signedIn?.id!==userId)return;
    const remote=new Map((data||[]).map(row=>[row.task_id,row.draft]));
    for(const draft of taskDraftsForCurrentAccount()){
      const other=remote.get(draft.taskId);
      if(!other||(draft.updatedAt||0)>(other.updatedAt||0)){
        const result=await cloud.from('learning_task_drafts').upsert({user_id:userId,task_id:draft.taskId,draft,updated_at:new Date(draft.updatedAt).toISOString()});
        if(result.error)throw result.error;
      }
    }
    for(const [taskId,draft] of remote){
      const key=miniTaskDraftKey(taskId),local=readDraft(key);
      if((draft.updatedAt||0)>(local?.updatedAt||0)){
        localStorage.setItem(key,JSON.stringify(draft));
        const current=readDraft(learningDraftKey);
        if(current?.taskId===taskId&&learningStep!=='test'){
          if(draft.deleted)localStorage.removeItem(learningDraftKey);else localStorage.setItem(learningDraftKey,JSON.stringify(draft));
        }
      }
    }
    localStorage.setItem(taskDraftOwnerKey,userId);renderContinuePanel();
    const indicator=learningEl('learning-test').querySelector('.learning-draft-status');if(indicator)indicator.textContent=draftSyncPending?'저장 중…':'계정에 저장됨';
  }catch(error){console.error(error);const indicator=learningEl('learning-test').querySelector('.learning-draft-status');if(indicator)indicator.textContent='기기에 저장됨 · 연결 후 동기화';status('풀이를 기기에 저장했어요. 연결되면 다시 동기화해요.');}
  finally{draftSyncInFlight=false;resolveSync();if(draftSyncPending){clearTimeout(draftSyncTimer);draftSyncTimer=setTimeout(syncTaskDrafts,1000)}}
}
const learningEl=id=>learningHub.querySelector('#'+id);
learningEl('learning-pick-mode').prepend(new Option('이번 주·이월 미완료 우선','weekly'));
const weeklyProgress=document.createElement('div');weeklyProgress.id='learning-weekly-progress';weeklyProgress.hidden=true;learningEl('learning-setup').prepend(weeklyProgress);
function selectedLearningCards(){
  return allCollectionCards().filter(card=>[card.id,...(card.legacyIds||[])].some(id=>selectedCards.has(id))&&cardPurposes(card).includes(collectionPurpose));
}
function saveLearningDraft(){
  if(!learningMode)return;
  if(learningStep==='setup'&&!selectedCards.size&&!learningActiveTask){clearDraft(learningDraftKey);return}
  const wordInputs=[...learningEl('learning-test').querySelectorAll('.learning-writing-word')];
  const draft={mode:learningMode,purpose:collectionPurpose,step:learningStep,cardIds:[...selectedCards],sessionIds:learningSessionCards.map(card=>card.id),queueIds:learningQueue.map(item=>item.card?.id||item.id),queueQuestionIds:learningQueue.map(item=>item.question?.id||null),taskId:learningActiveTask?.id||null,answers:wordInputs.length?wordInputs.map(input=>input.value):[...learningEl('learning-test').querySelectorAll('textarea')].map(input=>input.value),correctWordIndices:[...writingCorrectWordIndices],seconds:learningSeconds,updatedAt:Date.now()};
  if(draft.taskId&&draft.step==='test'){localStorage.setItem(miniTaskDraftKey(draft.taskId),JSON.stringify(draft));queueTaskDraftSync()}
  writeDraft(learningDraftKey,draft);
}
function stopLearningRecognition(){
  if(!learningRecognition)return;
  const session=learningRecognition;learningRecognition=null;
  clearTimeout(session.restartTimer);
  if(session.recognition){session.recognition.onend=null;session.recognition.abort()}
}
function closeLearningHub(){
  if(learningStep==='test')saveLearningDraft();
  stopLearningRecognition();clearInterval(learningTimer);learningTimer=null;
  learningMode=null;learningStep='setup';learningQueue=[];learningSessionCards=[];learningActiveTask=null;
  selectedCards.clear();selectingCards=false;learningHub.hidden=true;renderWordbook();
}
function openLearningHub(mode,draft=null){
  if(!['practice','mini'].includes(mode))return;
  if(compositionMode)closeComposition();
  collectionPurpose=draft?.purpose&&PURPOSES.includes(draft.purpose)?draft.purpose:collectionPurpose==='words'?'read':collectionPurpose;
  learningMode=mode==='practice'&&collectionPurpose==='write'?'mini':mode;learningStep='setup';learningActiveTask=null;
  learningEl('learning-pick-mode').value=learningMode==='mini'?'weekly':'all';
  const savedIds=new Set(draft?.cardIds||[]);
  selectedCards=new Set(allCollectionCards().filter(card=>[card.id,...(card.legacyIds||[])].some(id=>savedIds.has(id))).map(card=>card.id));selectingCards=true;learningHub.hidden=false;
  renderWordbook();if(!draft&&readDraft(learningDraftKey)?.step!=='test')saveLearningDraft();
}
function resumeLearningHub(draft){
  $('#open-wordbook').click();openLearningHub(draft.mode,draft);
  if(draft.step!=='test')return;
  const cards=allCollectionCards(),byId=new Map(cards.flatMap(card=>[card.id,...(card.legacyIds||[])].map(id=>[id,card])));
  learningSessionCards=(draft.sessionIds||[]).map(id=>byId.get(id)).filter(Boolean);
  if(draft.taskId){const task=miniTasks.find(item=>item.id===draft.taskId&&!item.deletedAt);if(task)openMiniTask(task,draft);else clearDraft(learningDraftKey);return}
  learningQueue=(draft.queueIds||[]).map((id,index)=>{
    const card=byId.get(id);if(!card)return null;
    if(draft.purpose==='write')return card;
    const question=(draft.purpose==='read'?cardReadingQuestions(card):cardSpeakingQuestions(card)).find(item=>item.id===draft.queueQuestionIds?.[index]);
    return question?{card,question}:null;
  }).filter(Boolean);
  if(!learningQueue.length){clearDraft(learningDraftKey);return}
  selectedCards.clear();selectingCards=false;
  if(draft.purpose==='read')renderDailyRead();else if(draft.purpose==='speak'){renderDailySpeak();learningEl('learning-test').querySelector('textarea').value=draft.answers?.[0]||''}
}
function renderLearningHub(){
  $('#wordbook-view').dataset.learningTesting=String(learningStep==='test'&&!!learningMode);
  if(!learningMode){learningHub.hidden=true;return}
  if(learningMode==='practice'&&collectionPurpose==='write'&&!$('#practice-panel').hidden){learningHub.hidden=true;return}
  learningHub.hidden=false;
  learningEl('learning-title').textContent='Practice · '+PURPOSE_LABELS[collectionPurpose];
  const descriptions={read:learningMode==='practice'?'밑줄 친 표현이 있는 문장을 읽고, 같은 뜻인 영어 문장을 골라 봐요.':'영어 문단을 읽고 서술형 질문 3~10개에 답해 봐요.',write:learningMode==='practice'?'한국어를 보고 한 문장씩 영작해 봐요.':'고른 표현으로 만든 한국어 문단을 영어로 써 봐요.',speak:learningMode==='practice'?'표현을 사용해 영어 문장 한 개를 말해 봐요.':'고른 표현을 활용해 2분 스피치를 해 봐요.'};
  learningEl('learning-guide').textContent=descriptions[collectionPurpose];
  learningHub.querySelectorAll('[data-learning-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.learningMode==='practice')));
  learningHub.querySelectorAll('[data-learning-purpose]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.learningPurpose===collectionPurpose)));
  learningEl('learning-pick-mode').querySelector('[value="weekly"]').hidden=learningMode!=='mini';
  for(const value of ['new','review'])learningEl('learning-pick-mode').querySelector(`[value="${value}"]`).hidden=learningMode==='mini';
  learningEl('learning-setup').hidden=learningStep!=='setup';learningEl('learning-test').hidden=learningStep!=='test';
  if(learningStep!=='setup')return;
  const mode=learningEl('learning-pick-mode').value,source=$('#source-filter').value,allCards=allCollectionCards();
  const progress=learningMode==='practice'?weeklyPracticeProgress(allCards,collectionPurpose,Date.now(),miniTasks):null;
  const coverage=learningMode==='mini'&&collectionPurpose==='write'?weeklyMiniCoverage(allCards,miniTasks,'write'):null;
  const cards=eligibleCards(allCards,{purpose:collectionPurpose,source,mode,tasks:miniTasks});
  const readyCards=eligibleCards(allCards,{purpose:collectionPurpose,source,mode:'all',tasks:miniTasks}).filter(card=>(collectionPurpose==='read'?cardReadingQuestions(card):collectionPurpose==='write'?cardQuestions(card):cardSpeakingQuestions(card)).length);
  learningEl('learning-quick-start').hidden=learningMode!=='practice';
  learningEl('learning-quick-start').disabled=!readyCards.length;
  weeklyProgress.hidden=!progress&&!coverage;
  if(progress)weeklyProgress.innerHTML=`<strong>이번 주 연습 ${progress.completed}/${progress.total}개</strong><span>이번 주 추가·이월 카드 ${progress.total}개 · 문제 없는 카드 ${progress.total-progress.ready}개 포함</span><progress max="${Math.max(progress.total,1)}" value="${progress.completed}"></progress>`;
  if(coverage)weeklyProgress.innerHTML=`<strong>이번 주 문단 연습 ${coverage.covered}/${coverage.total}개</strong><span>남은 표현 ${coverage.remaining}개 · 문제를 끝까지 풀어야 반영돼요. 완료한 표현도 다시 뽑을 수 있어요.</span><progress max="${Math.max(coverage.total,1)}" value="${coverage.covered}"></progress>`;
  learningEl('learning-available').textContent='조건에 맞는 카드 '+cards.length+'개 · 아래 카드도 직접 눌러 고를 수 있어요.';
  const selected=selectedLearningCards(),root=learningEl('learning-selected');root.replaceChildren();
  for(const card of selected){const chip=document.createElement('button');chip.type='button';chip.textContent=card.form+' ×';chip.onclick=()=>{selectedCards.delete(card.id);renderWordbook();saveLearningDraft()};root.append(chip)}
  const missing=learningMode==='practice'?selected.filter(card=>!(collectionPurpose==='read'?cardReadingQuestions(card):collectionPurpose==='write'?cardQuestions(card):cardSpeakingQuestions(card)).length):[];
  learningEl('learning-missing').hidden=!missing.length;
  learningEl('learning-missing-message').textContent=missing.length+'개 카드에 '+({read:'읽기',write:'영작',speak:'말하기'}[collectionPurpose])+' 문제가 없습니다. 만들어 주세요.';
  learningEl('learning-start').hidden=learningMode==='mini';learningEl('learning-start').disabled=!selected.length||!!missing.length;
  learningEl('learning-add-questions').hidden=learningMode!=='practice'||!missing.length;
  learningEl('learning-mini-editor').hidden=learningMode!=='mini';
  learningEl('learning-copy').disabled=!selected.length;
  const miniPrompt=learningMode==='mini'&&selected.length?miniTaskPrompt(collectionPurpose,selected,miniPromptTemplates[collectionPurpose]?.text||miniTaskTemplate(collectionPurpose)):'';
  learningEl('learning-prompt').value=miniPrompt?`<${({read:'읽기',write:'쓰기',speak:'말하기'})[collectionPurpose]} 연습문제 제작>\n`+miniPrompt.replace(/<to\s+(?:read|write|speak)\s+태그\s+연습문제>\s*/gi,''):'';
  learningEl('learning-prompt').hidden=!learningEl('learning-prompt').value;
  learningEl('learning-copy').hidden=!learningEl('learning-prompt').value;
  learningEl('learning-edit-template').hidden=learningMode!=='mini';
  learningEl('learning-paste-guide').textContent=collectionPurpose==='read'?'제목 | 영어 본문(여러 문단 가능, 근거는 [[1:본문 구절]]) | 질문1 | 답1 | … | 질문N | 답N (3~10문제)':collectionPurpose==='write'?'제목 | 영어 에세이(약 250자) | 한국어 번역':'제목 | 영어 스피치 주제 | 핵심 아이디어';
  updateMiniPasteCount();
  learningEl('learning-save-mini').disabled=false;
  renderMiniTaskList();
}
function renderMiniTaskList(){
  const root=learningEl('learning-mini-list');root.replaceChildren();
  for(const task of miniTasks.filter(item=>!item.deletedAt&&item.purpose===collectionPurpose).sort((a,b)=>b.createdAt-a.createdAt)){
    const row=document.createElement('div'),title=document.createElement('strong'),play=document.createElement('button'),remove=document.createElement('button');
    row.className='learning-mini-row';title.textContent=task.title+(task.purpose==='read'?` · ${task.questions?.length||0}문제`:'');play.textContent='풀기';play.onclick=()=>openMiniTask(task);
    remove.textContent='삭제';remove.onclick=()=>{if(!confirm('이 미니 테스트를 삭제할까요?'))return;task.deletedAt=Date.now();task.updatedAt=task.deletedAt;saveMiniTasks();renderWordbook();materialUI.renderCards()};
    row.append(title,play,remove);root.append(row);
  }
  if(!root.children.length)root.textContent=collectionPurpose==='write'?'문단 연습 문제가 없습니다. 쓰기 카드를 뽑아 만들어 주세요.':'연습 문제가 없습니다. 카드를 고르고 만들어 주세요.';
}
function saveMiniTasks(){localStorage.setItem('reader:mini-tasks',JSON.stringify(miniTasks));queueCloudSave()}
const weeklyEssayPanel=document.createElement('section');weeklyEssayPanel.id='weekly-essay-panel';weeklyEssayPanel.hidden=true;$('#word-list').before(weeklyEssayPanel);
let weeklyEssayOpen=false,weeklyTaskTab='read',weeklyEssayDomain='all';
const weeklyEssayTasks=()=>miniTasks.filter(task=>task.kind==='weekly-essay'&&!task.deletedAt);
const weeklyEssayTopics=()=>miniTasks.filter(task=>task.kind==='essay-topic'&&!task.deletedAt);
function saveWeeklyEssayToMaterials(task){
  if(!task.completedAt||!task.draft?.trim())return;
  const id='weekly-essay:'+task.id;
  if(materials.some(item=>item.id===id||item.sourceTaskId===task.id))return;
  materials.push({
    id,category:'essays',essayOrigin:'mine',sourceTaskId:task.id,
    title:task.prompt,body:task.draft.trim(),url:'',summary:'',
    questions:[],expressions:[],revisions:[],essayReview:'',weeklyExpressions:(task.cards||[]).map(card=>card.form),
    createdAt:task.completedAt,updatedAt:task.completedAt
  });
  localStorage.setItem('reader:materials',JSON.stringify(materials));
  queueCloudSave();
}
function closeWeeklyEssay(){weeklyEssayOpen=false;weeklyEssayPanel.hidden=true;$('#word-list').hidden=false;$('#word-filters').hidden=false;renderWordbook()}
function weeklyTaskCards(purpose){
  const week=koreaWeekStart();
  return allCollectionCards().filter(card=>card.type!=='words'&&cardPurposes(card).includes(purpose)&&card.sources.some(source=>{const entry=source.note||source.entry||{};return Number(entry.createdAt||source.item?.createdAt||0)>=week||Number(entry.practiceLastStudiedByPurpose?.[purpose]||0)>=week}));
}
function renderWeeklyReading(){
  const cards=weeklyTaskCards('read'),info=document.createElement('p'),request=document.createElement('textarea'),copy=document.createElement('button'),paste=document.createElement('textarea'),save=document.createElement('button');
  info.textContent=`이번 주 읽기 표현 ${cards.length}개 · 영어 800단어 내외 · O/X 6문제 · 주관식 6문제 · 요약 1문제`;
  request.className='weekly-task-paste';request.readOnly=true;request.setAttribute('aria-label','읽기 태스크 요청문');
  request.value=`<주간 읽기 태스크 제작>\n표현: ${cards.map(card=>card.form).join(', ')}\n영어 지문 약 800단어. 본문의 표현을 활용하고 문제와 요약은 본문을 그대로 옮기지 말고 패러프레이징하거나 고급 어휘를 사용해. 지문에 근거를 둔 O/X 6개, 영어 3단어 이하로 답할 주관식 6개, 키워드 빈칸이 있는 요약 1개를 만들어. 요약 빈칸은 ____로 표시하고 정답은 빈칸 순서대로 배열에 넣어. 다른 설명 없이 JSON으로만 출력: {"title":"제목","passage":"여러 문단은 \\n\\n으로 구분","questions":[{"type":"ox","question":"질문","answer":"O","evidence":"본문 근거"},{"type":"short","question":"질문","answer":"답","evidence":"본문 근거"}],"summary":{"question":"요약 ____ 문장","answers":["답"]}}. questions에 ox 6개와 short 6개를 넣어.`;
  copy.type='button';copy.textContent='요청문 복사';copy.onclick=async()=>{try{await navigator.clipboard.writeText(request.value);status('요청문을 복사했어요.')}catch{request.focus();request.select();status('요청문을 선택했어요. 복사해 주세요.')}};
  paste.className='weekly-task-paste';paste.placeholder='채팅에서 만든 JSON 붙여넣기';paste.setAttribute('aria-label','읽기 태스크 붙여넣기');save.type='button';save.textContent='읽기 태스크 저장';
  save.onclick=()=>{
    const data=parseWeeklyReading(paste.value);
    if(!data){status('JSON 형식과 O/X 6개, 주관식 6개, 요약 빈칸·정답을 확인해 주세요.');return}
    const qs=data.questions,summary=data.summary;
    const now=Date.now();miniTasks.push({id:crypto.randomUUID(),kind:'weekly-reading',title:data.title.trim(),passage:data.passage.trim(),questions:qs,summary,cardIds:cards.map(card=>card.id),cards:cards.map(card=>({id:card.id,form:card.form})),answers:Array(12).fill(''),summaryAnswers:Array(summary.answers.length).fill(''),createdAt:now,updatedAt:now});saveMiniTasks();renderWeeklyEssay();status('읽기 태스크를 저장했어요.');
  };
  weeklyEssayPanel.append(info,request,copy,paste,save);
  for(const task of miniTasks.filter(item=>item.kind==='weekly-reading'&&!item.deletedAt).sort((a,b)=>b.createdAt-a.createdAt)){
    const section=document.createElement('details'),heading=document.createElement('summary'),passage=document.createElement('p'),questions=document.createElement('div'),grade=document.createElement('button'),result=document.createElement('div');
    heading.textContent=task.title+(task.completedAt?' · 완료':' · 풀기');passage.className='learning-task-text weekly-task-passage';passage.textContent=task.passage;section.append(heading,passage);task.answers??=Array(12).fill('');task.summaryAnswers??=Array(task.summary.answers.length).fill('');
    const persist=()=>{task.updatedAt=Date.now();saveMiniTasks()};
    task.questions.forEach((question,index)=>{
      const label=document.createElement('label'),field=document.createElement(question.type==='ox'?'select':'input');label.className='weekly-task-question';label.append(document.createTextNode(`${index+1}. ${question.question} `));
      if(question.type==='ox'){for(const value of ['', 'O','X']){const option=document.createElement('option');option.value=value;option.textContent=value||'선택';field.append(option)}}else{field.placeholder='영어 3단어 이하';field.setAttribute('aria-label',`${index+1}번 답`)}
      field.value=task.answers[index]||'';field.oninput=()=>{task.answers[index]=field.value;persist()};label.append(field);questions.append(label);
    });
    const summaryHeading=document.createElement('strong'),summaryText=document.createElement('p');summaryHeading.textContent='요약 빈칸 채우기';summaryText.textContent=task.summary.question;questions.append(summaryHeading,summaryText);
    task.summary.answers.forEach((_,index)=>{const label=document.createElement('label'),input=document.createElement('input');label.className='weekly-task-question';label.textContent=`빈칸 ${index+1} `;input.value=task.summaryAnswers[index]||'';input.oninput=()=>{task.summaryAnswers[index]=input.value;persist()};label.append(input);questions.append(label)});
    grade.type='button';grade.textContent='정답 확인';grade.onclick=()=>{
      if(task.questions.some((q,i)=>q.type==='short'&&task.answers[i].trim().split(/\s+/).filter(Boolean).length>3)){status('주관식 답은 영어 3단어 이하로 적어 주세요.');return}
      result.replaceChildren();const normalize=value=>String(value||'').trim().toLowerCase().replace(/[.!?]+$/,'');
      task.questions.forEach((q,i)=>{const p=document.createElement('p');p.textContent=`${i+1}. ${normalize(task.answers[i])===normalize(q.answer)?'맞음':'확인'} · 정답: ${q.answer} · 근거: ${q.evidence}`;result.append(p)});
      task.summary.answers.forEach((answer,i)=>{const p=document.createElement('p');p.textContent=`요약 ${i+1}. ${normalize(task.summaryAnswers[i])===normalize(answer)?'맞음':'확인'} · 정답: ${answer}`;result.append(p)});
      const complete=task.questions.every((_,i)=>task.answers[i]?.trim())&&task.summary.answers.every((_,i)=>task.summaryAnswers[i]?.trim());
      if(complete)task.completedAt=Date.now();persist();status(complete?'읽기 태스크 결과를 저장했어요.':'정답을 확인했어요. 빈 답을 채우면 완료돼요.');
    };
    const remove=document.createElement('button');remove.type='button';remove.textContent='삭제';remove.onclick=()=>{if(confirm('이 읽기 태스크를 삭제할까요?')){task.deletedAt=Date.now();persist();renderWeeklyEssay()}};
    section.append(questions,grade,result,remove);weeklyEssayPanel.append(section);
  }
}
function renderWeeklySpeaking(){
  const intro=document.createElement('p'),add=document.createElement('button');intro.textContent='따로 연습한 말하기의 스크립트와 개선할 점을 기록해요.';add.type='button';add.textContent='말하기 기록 추가';add.onclick=()=>{const now=Date.now();miniTasks.push({id:crypto.randomUUID(),kind:'weekly-speaking',title:'새 말하기 기록',script:'',notes:'',createdAt:now,updatedAt:now});saveMiniTasks();renderWeeklyEssay()};weeklyEssayPanel.append(intro,add);
  for(const task of miniTasks.filter(item=>item.kind==='weekly-speaking'&&!item.deletedAt).sort((a,b)=>b.createdAt-a.createdAt)){
    const section=document.createElement('details'),heading=document.createElement('summary'),title=document.createElement('input'),script=document.createElement('textarea'),notes=document.createElement('textarea'),remove=document.createElement('button');
    section.open=true;heading.textContent=task.title;title.value=task.title;title.setAttribute('aria-label','말하기 주제');script.className=notes.className='weekly-task-paste';script.placeholder='말하기 스크립트';script.value=task.script||'';notes.placeholder='개선할 점 메모';notes.value=task.notes||'';
    const persist=()=>{task.updatedAt=Date.now();saveMiniTasks()};title.oninput=()=>{task.title=title.value;heading.textContent=title.value||'말하기 기록';persist()};script.oninput=()=>{task.script=script.value;persist()};notes.oninput=()=>{task.notes=notes.value;persist()};
    remove.type='button';remove.textContent='삭제';remove.onclick=()=>{if(confirm('이 말하기 기록을 삭제할까요?')){task.deletedAt=Date.now();persist();renderWeeklyEssay()}};section.append(heading,title,script,notes,remove);weeklyEssayPanel.append(section);
  }
}
function openWeeklyEssay(){
  if(compositionMode)closeComposition();
  if(learningMode)closeLearningHub();
  weeklyEssayOpen=true;$('#word-list').hidden=true;$('#word-filters').hidden=true;$('#word-memory-toolbar').hidden=true;renderWeeklyEssay();
}
function renderWeeklyEssay(){
  if(!weeklyEssayOpen)return;
  weeklyEssayPanel.hidden=false;weeklyEssayPanel.replaceChildren();
  const head=document.createElement('div'),title=document.createElement('h2'),close=document.createElement('button');
  head.className='weekly-essay-head';title.textContent='이번 주 태스크';close.type='button';close.textContent='← 목록으로';close.onclick=closeWeeklyEssay;head.append(title,close);weeklyEssayPanel.append(head);
  const tabs=document.createElement('nav');tabs.className='weekly-task-tabs';tabs.setAttribute('aria-label','태스크 종류');
  for(const [key,label] of [['read','읽기'],['write','쓰기'],['speak','말하기']]){const button=document.createElement('button');button.type='button';button.textContent=label;button.setAttribute('aria-pressed',String(weeklyTaskTab===key));button.onclick=()=>{weeklyTaskTab=key;renderWeeklyEssay()};tabs.append(button)}
  weeklyEssayPanel.append(tabs);
  if(weeklyTaskTab==='read'){renderWeeklyReading();return}
  if(weeklyTaskTab==='speak'){renderWeeklySpeaking();return}
  for(const completedTask of weeklyEssayTasks())saveWeeklyEssayToMaterials(completedTask);
  const candidates=weeklyEssayCandidates(allCollectionCards(),miniTasks),week=candidates.weekStart;
  const task=weeklyEssayTasks().filter(item=>!item.completedAt).sort((a,b)=>b.createdAt-a.createdAt)[0];
  if(!task){
    const info=document.createElement('p'),start=document.createElement('button'),domainFilter=document.createElement('select');
    info.textContent='주제를 하나 뽑아 자유롭게 에세이를 쓰고, 이번 주 배운 표현으로 개선할 부분을 첨삭해요.';
    start.type='button';start.textContent='주제 뽑기';
    domainFilter.setAttribute('aria-label','주제 분야');for(const value of ['all',...ESSAY_DOMAINS]){const option=document.createElement('option');option.value=value;option.textContent=value==='all'?'전체 분야':value;domainFilter.append(option)}domainFilter.value=weeklyEssayDomain;domainFilter.onchange=()=>weeklyEssayDomain=domainFilter.value;
    start.onclick=()=>{
      const topics=weeklyEssayTopics().filter(item=>weeklyEssayDomain==='all'||item.domain===weeklyEssayDomain),recent=new Set(weeklyEssayTasks().sort((a,b)=>b.createdAt-a.createdAt).slice(0,10).map(item=>item.topicId));
      const pool=topics.filter(item=>!recent.has(item.id));const topic=(pool.length?pool:topics)[Math.floor(Math.random()*(pool.length||topics.length))];
      const cards=weeklyTaskCards('write'),now=Date.now();
      if(!topic){status('태스크에 사용할 주제가 없어요.');return}
      miniTasks.push({id:crypto.randomUUID(),kind:'weekly-essay',weekStart:week,topicId:topic.id,domain:topic.domain,prompt:topic.prompt,cardIds:cards.map(card=>card.id),cards:cards.map(card=>({id:card.id,form:card.form})),draft:'',usedForms:[],createdAt:now,updatedAt:now});
      saveMiniTasks();renderWeeklyEssay();
    };
    weeklyEssayPanel.append(info,domainFilter,start);
  }else{
    const topic=document.createElement('div'),domain=document.createElement('small'),prompt=document.createElement('h3'),count=document.createElement('p'),formDisclosure=document.createElement('details'),formSummary=document.createElement('summary'),forms=document.createElement('div'),answer=document.createElement('textarea'),submit=document.createElement('button');
    topic.className='weekly-essay-topic';domain.textContent=task.domain+(task.weekStart<week?' · 이월 태스크':'');prompt.textContent=task.prompt;topic.append(domain,prompt);
    count.className='weekly-essay-count';formDisclosure.className='weekly-essay-form-disclosure';formSummary.textContent='이번 주 표현 확인';forms.className='weekly-essay-forms';answer.className='weekly-essay-answer';
    const formChecks=[],usedIds=()=>new Set([...(task.usedForms||[]),...task.cards.filter(card=>expressionUsedInEssay(card.form,task.draft)).map(card=>card.id)]);
    const updateCount=()=>{const used=usedIds();for(const {id,input} of formChecks)input.checked=used.has(id);count.textContent=`표현 ${used.size}/${task.cards.length}개 확인 · 에세이 ${task.draft.trim()?task.draft.trim().split(/\s+/).length:0}단어`};
    for(const card of task.cards){
      const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span');
      input.type='checkbox';input.checked=(task.usedForms||[]).includes(card.id);input.disabled=!!task.completedAt;
      input.onchange=()=>{const used=new Set(task.usedForms||[]);if(input.checked)used.add(card.id);else used.delete(card.id);task.usedForms=[...used];task.updatedAt=Date.now();saveMiniTasks();updateCount()};
      name.textContent=card.form;label.append(input,name);forms.append(label);formChecks.push({id:card.id,input});
    }
    answer.placeholder='주제에 관한 에세이를 영어로 작성해 보세요.';answer.value=task.draft||'';answer.readOnly=!!task.completedAt;
    answer.oninput=()=>{task.draft=answer.value;task.updatedAt=Date.now();saveMiniTasks();updateCount()};
    submit.type='button';submit.textContent=task.completedAt?'완료한 태스크':'에세이 제출';submit.disabled=!!task.completedAt;
    submit.onclick=()=>{
      task.draft=answer.value.trim();
      if(!task.draft){status('에세이를 먼저 작성해 주세요.');return}
      if(!confirm('이 에세이를 제출하고 첨삭할까요?'))return;
      task.completedAt=Date.now();task.updatedAt=task.completedAt;saveMiniTasks();saveWeeklyEssayToMaterials(task);renderWeeklyEssay();status('태스크를 완료하고 내 에세이 목록에 저장했어요. Essays에서 첨삭할 수 있어요.');
    };
    formDisclosure.append(formSummary,forms);updateCount();weeklyEssayPanel.append(topic,count,formDisclosure,answer,submit);
  }
  const completed=weeklyEssayTasks().filter(item=>item.completedAt).sort((a,b)=>b.completedAt-a.completedAt);
  if(completed.length){
    const history=document.createElement('details'),heading=document.createElement('summary');
    history.className='weekly-essay-history';heading.textContent=`완료한 에세이 ${completed.length}개 · Essays에서 첨삭 가능`;history.append(heading);
    for(const item of completed){
      const entry=document.createElement('details'),label=document.createElement('summary'),essay=document.createElement('p');
      label.textContent=`${new Date(item.completedAt).toLocaleDateString('ko-KR')} · ${item.prompt}`;
      essay.textContent=item.draft||'';entry.append(label,essay);history.append(entry);
    }
    weeklyEssayPanel.append(history);
  }
  const manage=document.createElement('details'),summary=document.createElement('summary'),form=document.createElement('div'),domain=document.createElement('select'),prompt=document.createElement('textarea'),add=document.createElement('button'),topics=document.createElement('p'),browse=document.createElement('select'),list=document.createElement('ol');
  manage.className='weekly-essay-topic-manage';summary.textContent=`주제 관리 · ${weeklyEssayTopics().length}개`;form.className='weekly-essay-topic-form';
  for(const value of ESSAY_DOMAINS){const option=document.createElement('option');option.value=value;option.textContent=value;domain.append(option)}
  prompt.placeholder='에세이 주제를 한 줄에 하나씩 붙여넣으세요';prompt.setAttribute('aria-label','새 에세이 주제');add.type='button';add.textContent='주제 추가';
  const copyTopics=document.createElement('button');copyTopics.type='button';copyTopics.textContent='분야별 주제 요청문 복사';copyTopics.onclick=async()=>{const text=`<에세이 주제 제작>\n분야: ${domain.value}\n영어 에세이 주제 10개를 한 줄에 하나씩 출력해 줘.`;try{await navigator.clipboard.writeText(text);status('주제 요청문을 복사했어요.')}catch{status('복사하지 못했어요. 다시 시도해 주세요.')}};
  add.onclick=()=>{const values=prompt.value.split(/\n/).map(value=>value.trim().replace(/^\d+[.)]\s*/,'' )).filter(Boolean);if(!values.length){status('주제를 적어 주세요.');return}const now=Date.now();for(const value of values)miniTasks.push({id:crypto.randomUUID(),kind:'essay-topic',domain:domain.value,prompt:value,createdAt:now,updatedAt:now});saveMiniTasks();renderWeeklyEssay();status(`${values.length}개 주제를 추가했어요.`)};
  topics.textContent=ESSAY_DOMAINS.map(value=>`${value} ${weeklyEssayTopics().filter(item=>item.domain===value).length}개`).join(' · ');
  browse.setAttribute('aria-label','주제 분야 보기');list.className='weekly-essay-topic-list';
  for(const value of ESSAY_DOMAINS){const option=document.createElement('option');option.value=value;option.textContent=value;browse.append(option)}
  const renderTopics=()=>{list.replaceChildren();for(const item of weeklyEssayTopics().filter(topic=>topic.domain===browse.value)){
    const row=document.createElement('li'),remove=document.createElement('button');row.append(document.createTextNode(item.prompt+' '));remove.type='button';remove.textContent='삭제';remove.onclick=()=>{if(confirm('이 주제를 삭제할까요?')){item.deletedAt=Date.now();item.updatedAt=item.deletedAt;saveMiniTasks();renderTopics();topics.textContent=ESSAY_DOMAINS.map(value=>`${value} ${weeklyEssayTopics().filter(topic=>topic.domain===value).length}개`).join(' · ')}};row.append(remove);list.append(row);
  }};
  browse.onchange=renderTopics;renderTopics();
  form.append(domain,copyTopics,prompt,add);manage.append(summary,topics,form,browse,list);weeklyEssayPanel.append(manage);
}
function saveMiniPromptTemplates(){localStorage.setItem('reader:mini-prompt-templates',JSON.stringify(miniPromptTemplates));queueCloudSave()}
function updateMiniPasteCount(){
  const input=learningEl('learning-paste'),count=learningEl('learning-paste-count');
  if(collectionPurpose!=='read'||!input.value.trim()){count.textContent='';return}
  const parsed=parseMiniTask(input.value,'read');
  if(!parsed){count.textContent='질문과 답을 3~10쌍으로 맞추고 [[문제번호:근거]] 표시를 확인해 주세요.';return}
  const linked=new Set(parsed.evidenceRanges.map(range=>range.questionNumber).filter(Boolean));
  const missing=parsed.questions.map((_,index)=>index+1).filter(number=>!linked.has(number));
  count.textContent=`${parsed.questions.length}개 질문과 답, 번호가 연결된 근거 ${parsed.evidenceRanges.filter(range=>range.questionNumber).length}곳을 인식했어요.${missing.length?' 근거 번호가 없는 문제: '+missing.join(', ')+'번.':''}`;
}
learningEl('learning-close').onclick=closeLearningHub;
learningEl('learning-add-questions').onclick=()=>openTaggedQuestionImport(selectedLearningCards(),collectionPurpose);
learningEl('learning-quick-start').onclick=()=>{
  const cards=eligibleCards(allCollectionCards(),{purpose:collectionPurpose,source:$('#source-filter').value,mode:'all',tasks:miniTasks})
    .filter(card=>(collectionPurpose==='read'?cardReadingQuestions(card):collectionPurpose==='write'?cardQuestions(card):cardSpeakingQuestions(card)).length)
    .sort((a,b)=>purposeCompletionStats(a,miniTasks,collectionPurpose).count-purposeCompletionStats(b,miniTasks,collectionPurpose).count||purposeCompletionStats(a,miniTasks,collectionPurpose).lastStudiedAt-purposeCompletionStats(b,miniTasks,collectionPurpose).lastStudiedAt)
    .slice(0,3);
  if(!cards.length){status('연습할 문제가 없습니다. 카드에 문제를 추가해 주세요.');return}
  selectedCards=new Set(cards.map(card=>card.id));renderWordbook();saveLearningDraft();learningEl('learning-start').click();
};
learningHub.querySelectorAll('[data-learning-mode]').forEach(button=>button.onclick=()=>{learningEl('learning-template-editor').hidden=true;learningMode=collectionPurpose==='write'?'mini':'practice';learningEl('learning-pick-mode').value=learningMode==='mini'?'weekly':'all';selectedCards.clear();renderWordbook();saveLearningDraft()});
learningEl('learning-weekly-open').onclick=openWeeklyEssay;
learningHub.querySelectorAll('[data-learning-purpose]').forEach(button=>button.onclick=()=>{learningEl('learning-template-editor').hidden=true;collectionPurpose=button.dataset.learningPurpose;learningMode=collectionPurpose==='write'?'mini':'practice';selectedCards.clear();learningEl('learning-pick-mode').value=learningMode==='mini'?'weekly':'all';renderWordbook();saveLearningDraft()});
learningEl('learning-pick-mode').onchange=renderLearningHub;
learningEl('learning-count').oninput=renderLearningHub;
learningEl('learning-random').onclick=()=>{
  const allCards=allCollectionCards(),mode=learningEl('learning-pick-mode').value;
  const coverage=mode==='weekly'?weeklyMiniCoverage(allCards,miniTasks,collectionPurpose):null;
  const pool=eligibleCards(allCards,{purpose:collectionPurpose,source:$('#source-filter').value,mode,tasks:miniTasks});
  const count=Number(learningEl('learning-count').value);
  if(!Number.isInteger(count)||count<1){status('카드 개수는 1개 이상 적어 주세요.');return}
  if(!pool.length){status('현재 조건에 맞는 카드가 없어요.');return}
  const selectedCount=Math.min(count,pool.length);
  const picked=mode==='weekly'?pickWeeklyPracticeCards(pool,coverage.pendingIds,selectedCount,shufflePracticeQuestions):mode==='review'?pool.slice(0,selectedCount):shufflePracticeQuestions(pool).slice(0,selectedCount);
  selectedCards=new Set(picked.map(card=>card.id));renderWordbook();saveLearningDraft();
  if(count>pool.length)status(`${count}개를 요청했지만 조건에 맞는 카드가 ${pool.length}개라 모두 선택했어요.`);
};
learningEl('learning-clear').onclick=()=>{selectedCards.clear();renderWordbook();saveLearningDraft()};
learningEl('learning-copy').onclick=async()=>{const value=learningEl('learning-prompt').value;if(!value)return;try{await navigator.clipboard.writeText(value);status('채팅 요청문을 복사했어요.')}catch{learningEl('learning-prompt').focus();learningEl('learning-prompt').select();status('요청문을 선택했어요. 복사해 주세요.')}};
learningEl('learning-edit-template').onclick=()=>{
  const editor=learningEl('learning-template-editor');editor.hidden=!editor.hidden;
  if(!editor.hidden){learningEl('learning-template').value=normalizeMiniTaskTemplate(collectionPurpose,miniPromptTemplates[collectionPurpose]?.text||miniTaskTemplate(collectionPurpose));learningEl('learning-template').focus()}
};
learningEl('learning-template-save').onclick=()=>{
  const value=learningEl('learning-template').value.trim();
  if(!value.includes('{표현}')){status('요청문 틀에 {표현}을 넣어 주세요.');return}
  miniPromptTemplates[collectionPurpose]={text:normalizeMiniTaskTemplate(collectionPurpose,value),updatedAt:Date.now()};saveMiniPromptTemplates();
  learningEl('learning-template-editor').hidden=true;renderLearningHub();status('요청문 틀을 저장했어요.');
};
learningEl('learning-template-reset').onclick=()=>{
  miniPromptTemplates[collectionPurpose]={text:miniTaskTemplate(collectionPurpose),updatedAt:Date.now()};saveMiniPromptTemplates();
  learningEl('learning-template').value=miniPromptTemplates[collectionPurpose].text;renderLearningHub();status('기본 요청문 틀로 되돌렸어요.');
};
learningEl('learning-paste').oninput=updateMiniPasteCount;
learningEl('learning-save-mini').onclick=()=>{
  const cards=selectedLearningCards(),parsed=parseMiniTask(learningEl('learning-paste').value,collectionPurpose);
  if(!cards.length){status('먼저 카드를 골라 주세요.');return}
  if(!parsed){status('붙여넣기 양식이 맞지 않아요. 위의 출력 순서를 확인해 주세요.');return}
  const now=Date.now();miniTasks.push({id:crypto.randomUUID(),purpose:collectionPurpose,cardIds:cards.map(card=>card.id),cards:cards.map(card=>({id:card.id,form:card.form})),...parsed,createdAt:now,updatedAt:now,attempts:[]});
  saveMiniTasks();learningEl('learning-paste').value='';selectedCards.clear();renderWordbook();materialUI.renderCards();clearDraft(learningDraftKey);status('문단 연습 문제를 저장했어요.');
};
function recordCardCompletion(card,purpose,at,{countPurpose=true}={}){
  card.entry.practiceCompletions=(card.entry.practiceCompletions||0)+1;
  card.entry.practiceLastCompletedAt=at;card.entry.practiceLastStudiedAt=at;
  if(countPurpose&&PURPOSES.includes(purpose)){
    card.entry.practiceCompletionsByPurpose??={};
    card.entry.practiceCompletionsByPurpose[purpose]=(card.entry.practiceCompletionsByPurpose[purpose]||0)+1;
    card.entry.practiceLastStudiedByPurpose??={};
    card.entry.practiceLastStudiedByPurpose[purpose]=at;
  }
  savePracticeCard(card);
}
function markLearningComplete(cards,{countPurpose=true}={}){
  const now=Date.now();
  for(const card of cards)recordCardCompletion(card,collectionPurpose,now,{countPurpose});
}
function learningTestShell(title){
  learningStep='test';renderLearningHub();
  $('#word-list').hidden=true;$('#word-filters').hidden=true;
  const root=learningEl('learning-test');root.replaceChildren();
  const heading=document.createElement('h3'),back=document.createElement('button'),body=document.createElement('div'),draftStatus=document.createElement('small');
  heading.textContent=title;back.type='button';back.textContent='← 목록으로';back.onclick=()=>{saveLearningDraft();stopLearningRecognition();clearInterval(learningTimer);learningTimer=null;learningStep='setup';learningActiveTask=null;$('#word-list').hidden=false;$('#word-filters').hidden=false;renderLearningHub()};
  draftStatus.className='learning-draft-status';draftStatus.setAttribute('role','status');draftStatus.textContent=signedIn?'계정에 자동 저장':'이 기기에 자동 저장';
  body.className='learning-test-body';root.append(heading,back,draftStatus,body);return body;
}
function finishLearningSession(){
  stopLearningRecognition();clearInterval(learningTimer);learningTimer=null;
  if(learningActiveTask?.id){const taskId=learningActiveTask.id;localStorage.setItem(miniTaskDraftKey(taskId),JSON.stringify({taskId,deleted:true,updatedAt:Date.now()}));queueTaskDraftSync()}
  if(learningMode==='practice')markLearningComplete(learningSessionCards);
  selectedCards.clear();selectingCards=true;learningQueue=[];learningSessionCards=[];learningActiveTask=null;
  learningStep='setup';$('#word-list').hidden=false;$('#word-filters').hidden=false;clearDraft(learningDraftKey);renderWordbook();status(learningMode==='mini'?'문단 연습 결과를 저장했어요.':'선택한 카드의 완료 횟수를 기록했어요.');
}
function renderDailyRead(){
  const item=learningQueue[0];if(!item){finishLearningSession();return}
  const {card,question}=item;
  const body=learningTestShell('to read · 남은 문제 '+learningQueue.length+'개');
  const context=document.createElement('p');context.className='learning-reading-context';
  appendExpressionExample(context,question.sentence,question.highlight);
  const prompt=document.createElement('p');prompt.textContent='위 문장과 같은 뜻인 영어 문장을 고르세요.';
  const options=document.createElement('div');options.className='learning-options';
  const correct=question.answer,choices=shufflePracticeQuestions(question.options);
  const feedback=document.createElement('p'),next=document.createElement('button');next.textContent='다음 문제';next.disabled=true;
  for(const choice of choices){const button=document.createElement('button');button.type='button';button.textContent=choice;button.onclick=()=>{
    const right=choice===correct;feedback.textContent=(right?'맞았어요. ':'다시 볼 카드예요. ')+'정답: '+correct;
    card.entry.practiceLastStudiedAt=Date.now();if(!right){card.entry.practiceMistakes=(card.entry.practiceMistakes||0)+1;learningQueue.push(item)}savePracticeCard(card);
    for(const option of options.querySelectorAll('button'))option.disabled=true;
    next.disabled=false;next.textContent=learningQueue.length===1?'완료하기':'다음 문제';
    body.dataset.wordSaveReady='true';
  };options.append(button)}
  next.onclick=()=>{learningQueue.shift();renderDailyRead()};
  body.append(prompt,context,options,feedback,next);
  saveLearningDraft();
}
function startLearningRecognition(textarea,button,message){
  if(learningRecognition){stopLearningRecognition();button.textContent='🎙️ 영어로 말하기';message.textContent='듣기를 멈췄어요.';return}
  const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SpeechRecognition){message.textContent='이 브라우저에서는 음성 인식을 사용할 수 없어요. 직접 적어도 돼요.';return}
  textarea.value='';saveLearningDraft();
  const session={baseText:'',lastText:'',recognition:null,restartTimer:null};learningRecognition=session;
  const listen=()=>{
    if(learningRecognition!==session)return;
    const recognition=new SpeechRecognition();session.recognition=recognition;session.lastText='';
    recognition.lang='en-US';recognition.continuous=true;recognition.interimResults=true;
    recognition.onstart=()=>{if(learningRecognition===session){button.textContent='듣는 중… 멈추기';message.textContent='잠깐 쉬어도 계속 들을게요.'}};
    recognition.onresult=event=>{
      if(learningRecognition!==session)return;
      session.lastText=recognitionTranscript(session.baseText,event.results).displayText;
      textarea.value=session.lastText;saveLearningDraft();
    };
    recognition.onerror=event=>{
      if(learningRecognition!==session)return;
      if(event.error==='no-speech'){message.textContent='잠깐 쉬어도 괜찮아요. 계속 듣고 있어요.';return}
      stopLearningRecognition();button.textContent='🎙️ 영어로 말하기';
      message.textContent=event.error==='not-allowed'?'마이크 권한을 허용해 주세요.':'음성 인식이 멈췄어요. 다시 눌러 주세요.';
    };
    recognition.onend=()=>{
      if(learningRecognition!==session)return;
      session.baseText=session.lastText||session.baseText;session.recognition=null;
      message.textContent='잠깐 쉬어도 괜찮아요. 계속 듣고 있어요.';
      session.restartTimer=setTimeout(listen,250);
    };
    try{recognition.start()}catch{stopLearningRecognition();button.textContent='🎙️ 영어로 말하기';message.textContent='마이크를 다시 시작하지 못했어요. 다시 눌러 주세요.'}
  };
  listen();
}
function renderDailySpeak(){
  const item=learningQueue[0];if(!item){finishLearningSession();return}
  const {card,question}=item;
  const body=learningTestShell('to speak · 남은 문제 '+learningQueue.length+'개');
  const prompt=document.createElement('p'),expression=document.createElement('p'),answer=document.createElement('textarea'),mic=document.createElement('button'),message=document.createElement('p'),reference=document.createElement('p'),gradeActions=document.createElement('div'),markCorrect=document.createElement('button'),markWrong=document.createElement('button'),done=document.createElement('button');
  prompt.className='speaking-question';prompt.textContent=question.question;
  const guidance=document.createElement('p');guidance.className='speaking-guidance';guidance.textContent=question.guidance;
  const hint=document.createElement('details'),hintLabel=document.createElement('summary');
  hint.className='learning-writing-forms';hintLabel.textContent='사용할 표현 보기';expression.className='speaking-expression';expression.textContent=card.form;hint.append(hintLabel,expression);
  answer.placeholder='말한 내용이 여기에 적혀요. 직접 입력해도 돼요.';
  mic.textContent='🎙️ 영어로 말하기';mic.onclick=()=>startLearningRecognition(answer,mic,message);
  reference.className='speaking-reference';quickMeaningAnswer(reference,question.answer,'모범 답안 · 단어를 눌러 뜻 확인: ');reference.hidden=true;
  gradeActions.className='speaking-grade-actions';gradeActions.hidden=true;
  markCorrect.type='button';markCorrect.textContent='정답으로 수정';markWrong.type='button';markWrong.textContent='오답으로 수정';gradeActions.append(markCorrect,markWrong);
  let correct=false;
  const setGrade=(value,manual=false)=>{
    correct=value;
    message.textContent=(manual?'직접 수정: ':'자동 채점: ')+(correct?'맞았어요.':'틀렸어요. 이 문제는 뒤에서 다시 나와요.');
    markCorrect.setAttribute('aria-pressed',String(correct));markWrong.setAttribute('aria-pressed',String(!correct));
    done.textContent=correct&&learningQueue.length===1?'완료하기':correct?'다음 문제':learningQueue.length===1?'다시 풀기':'다음 문제';
  };
  markCorrect.onclick=()=>setGrade(true,true);markWrong.onclick=()=>setGrade(false,true);
  done.textContent='내 문장 확인';done.onclick=()=>{
    if(!answer.value.trim()){message.textContent='먼저 한 문장을 말하거나 적어 주세요.';return}
    stopLearningRecognition();answer.readOnly=true;mic.disabled=true;
    setGrade(spokenTranscriptMatches(answer.value,question.answer));reference.hidden=false;gradeActions.hidden=false;
    body.dataset.wordSaveReady='true';
    done.onclick=()=>{learningQueue=advancePracticeQueue(learningQueue,correct);renderDailySpeak()};
  };
  answer.oninput=saveLearningDraft;body.append(prompt,guidance,hint,answer,mic,message,reference,gradeActions,done);
  saveLearningDraft();
}
learningEl('learning-start').onclick=()=>{
  const cards=selectedLearningCards();
  if(!cards.length){status('먼저 표현 카드를 골라 주세요.');return}
  if(collectionPurpose==='write'){
    if(cards.some(card=>!cardQuestions(card).length)){renderLearningHub();status('영작 문제가 없습니다. 만들어 주세요.');return}
    learningHub.hidden=true;startSelectedPractice();return;
  }
  if(collectionPurpose==='read'){
    if(cards.some(card=>!cardReadingQuestions(card).length)){renderLearningHub();status('읽기 문제가 없습니다. 만들어 주세요.');return}
  }
  if(collectionPurpose==='speak'&&cards.some(card=>!cardSpeakingQuestions(card).length)){renderLearningHub();status('말하기 문제가 없습니다. 만들어 주세요.');return}
  learningSessionCards=cards;learningQueue=shufflePracticeQuestions(collectionPurpose==='read'?cards.flatMap(card=>cardReadingQuestions(card).map(question=>({card,question}))):collectionPurpose==='speak'?cards.flatMap(card=>cardSpeakingQuestions(card).map(question=>({card,question}))):cards);selectedCards.clear();selectingCards=false;
  if(collectionPurpose==='read')renderDailyRead();else renderDailySpeak();
};
async function openMiniTask(task,draft=null){
  if(learningStep==='test'&&learningActiveTask&&learningActiveTask.id!==task.id)saveLearningDraft();
  if(signedIn)await syncTaskDrafts();
  const saved=readDraft(miniTaskDraftKey(task.id));
  if(saved&&(saved.updatedAt||0)>=(draft?.updatedAt||0))draft=saved;
  if(draft?.deleted)draft=null;
  learningMode='mini';collectionPurpose=task.purpose;learningActiveTask=task;learningSessionCards=allCollectionCards().filter(card=>[card.id,...(card.legacyIds||[])].some(id=>task.cardIds.includes(id)));selectingCards=false;
  writingCorrectWordIndices=new Set(task.purpose==='write'?(draft?.correctWordIndices||[]):[]);
  const body=learningTestShell(PURPOSE_LABELS[task.purpose]+' · '+task.title);
  const answersPanel=task.purpose==='read'?document.createElement('div'):body;
  if(task.purpose==='read'){body.classList.add('learning-mini-read');answersPanel.className='learning-mini-questions'}
  const forms=document.createElement('p');forms.className='learning-task-forms';forms.textContent=(task.purpose==='read'?'활용한 표현: ':'꼭 사용할 표현: ')+task.cards.map(card=>card.form).join(' · ');forms.hidden=task.purpose==='read';
  const content=document.createElement('p');content.className='learning-task-text';content.textContent=task.purpose==='read'?task.paragraph:task.prompt;
  let showEvidence=false,revealEvidence=()=>{},jumpToEvidence=()=>{};
  if(task.purpose==='read'){
    const passage=document.createElement('div'),hint=document.createElement('small');
    passage.className='learning-mini-passage';hint.className='learning-mini-underline-hint';hint.textContent='드래그해서 밑줄 · 밑줄을 누르면 지워져요';
    passage.append(hint,content);body.append(passage,answersPanel);
    const renderPassage=()=>{
      const text=task.paragraph||'',valid=range=>Number.isInteger(range.start)&&Number.isInteger(range.end)&&range.start>=0&&range.end<=text.length&&range.start<range.end;
      const personal=(task.underlines||[]).filter(valid),evidence=showEvidence?(task.evidenceRanges||[]).filter(valid):[];
      const cuts=[...new Set([0,text.length,...personal.flatMap(range=>[range.start,range.end]),...evidence.flatMap(range=>[range.start,range.end])])].sort((a,b)=>a-b);
      content.replaceChildren();
      for(let i=0;i<cuts.length-1;i++){
        const start=cuts[i],end=cuts[i+1],manual=personal.filter(range=>range.start<end&&range.end>start),grounded=evidence.filter(range=>range.start<end&&range.end>start);
        if(!manual.length&&!grounded.length){content.append(document.createTextNode(text.slice(start,end)));continue}
        const span=document.createElement('span');span.textContent=text.slice(start,end);
        if(manual.length){span.classList.add('learning-mini-user-underline');span.dataset.miniUnderlineId=manual.at(-1).id}
        if(grounded.length){
          span.classList.add('learning-mini-evidence-underline');
          const numbers=[...new Set(grounded.map(range=>range.questionNumber).filter(Boolean))];
          if(numbers.length){span.dataset.miniEvidenceNumbers=numbers.join(' ');span.title=numbers.map(number=>number+'번 근거').join(' · ')}
        }
        content.append(span);
      }
    };
    let ignoreUnderlineClick=false;
    content.onpointerup=()=>{
      if(showEvidence)return;
      const selection=window.getSelection();if(!selection||selection.isCollapsed||!selection.rangeCount)return;
      const range=selection.getRangeAt(0);if(!content.contains(range.startContainer)||!content.contains(range.endContainer))return;
      const before=document.createRange(),through=document.createRange();
      before.selectNodeContents(content);before.setEnd(range.startContainer,range.startOffset);
      through.selectNodeContents(content);through.setEnd(range.endContainer,range.endOffset);
      const start=before.toString().length,end=through.toString().length;
      if(start>=end)return;
      task.underlines??=[];
      if(!task.underlines.some(item=>item.start===start&&item.end===end)){
        task.underlines.push({id:crypto.randomUUID(),start,end});task.updatedAt=Date.now();saveMiniTasks();renderPassage();status('밑줄을 저장했어요.');
        ignoreUnderlineClick=true;setTimeout(()=>ignoreUnderlineClick=false,0);
      }
      selection.removeAllRanges();
    };
    content.onclick=event=>{
      if(ignoreUnderlineClick)return;
      const id=event.target.closest?.('[data-mini-underline-id]')?.dataset.miniUnderlineId;
      if(!id||!window.getSelection()?.isCollapsed)return;
      task.underlines=(task.underlines||[]).filter(item=>item.id!==id);task.updatedAt=Date.now();saveMiniTasks();renderPassage();status('밑줄을 지웠어요.');
    };
    renderPassage();
    revealEvidence=()=>{showEvidence=true;renderPassage()};
    jumpToEvidence=number=>content.querySelector(`[data-mini-evidence-numbers~="${number}"]`)?.scrollIntoView({block:'center',behavior:'smooth'});
  }else if(task.purpose==='write'){
    const disclosure=document.createElement('details'),summary=document.createElement('summary');
    disclosure.className='learning-writing-forms';summary.textContent=`사용할 표현 보기 · ${task.cards.length}개`;
    disclosure.append(summary,forms);body.append(disclosure);
  }else{
    const disclosure=document.createElement('details'),summary=document.createElement('summary');disclosure.className='learning-writing-forms';summary.textContent=`사용할 표현 보기 · ${task.cards.length}개`;disclosure.append(summary,forms);body.append(content,disclosure);
  }
  if(task.purpose==='read')answersPanel.append(forms);
  if(task.purpose==='write'){renderParagraphWritingPractice(task,body,draft);saveLearningDraft();return}
  const inputs=[];
  if(task.purpose==='read')for(const [index,question] of task.questions.entries()){
    const label=document.createElement('label'),input=document.createElement('textarea');label.textContent=(index+1)+'. '+question.prompt;input.placeholder='짧게 답해 보세요';input.value=draft?.answers?.[index]||'';input.oninput=saveLearningDraft;label.append(input);answersPanel.append(label);inputs.push(input);
  }
  else{const input=document.createElement('textarea');input.placeholder=task.purpose==='write'?'영어 문단을 적어 보세요.':'2분 동안 말한 내용이 여기에 적혀요.';input.value=draft?.answers?.[0]||draft?.answer||'';input.oninput=saveLearningDraft;body.append(input);inputs.push(input)}
  if(task.purpose==='speak'){
    const clock=document.createElement('strong'),mic=document.createElement('button'),message=document.createElement('p');
    learningSeconds=draft?.seconds??120;clock.textContent=Math.floor(learningSeconds/60)+':'+String(learningSeconds%60).padStart(2,'0');mic.textContent='🎙️ 영어로 말하기';
    mic.onclick=()=>{startLearningRecognition(inputs[0],mic,message);if(learningRecognition&&!learningTimer)learningTimer=setInterval(()=>{learningSeconds--;clock.textContent=Math.floor(learningSeconds/60)+':'+String(learningSeconds%60).padStart(2,'0');if(learningSeconds<=0){stopLearningRecognition();clearInterval(learningTimer);learningTimer=null;mic.disabled=true;message.textContent='2분 스피치를 마쳤어요. 내 말을 확인해 보세요.'}},1000)};
    body.append(clock,mic,message);
  }
  const check=document.createElement('button'),result=document.createElement('div');check.textContent='답 확인';result.className='learning-reference';
  check.onclick=()=>{
    if(inputs.some(input=>!input.value.trim())){status('답을 먼저 적거나 말해 주세요.');return}
    stopLearningRecognition();clearInterval(learningTimer);learningTimer=null;
    forms.hidden=false;
    result.replaceChildren();
    const heading=document.createElement('strong');heading.textContent='참고 답안 · 단어를 눌러 뜻 확인';result.append(heading);
    if(task.purpose==='read'){
      task.questions.forEach((question,index)=>{
        const number=index+1,line=document.createElement('p');quickMeaningAnswer(line,question.answer,number+'. ');result.append(line);
        const grounds=(task.evidenceRanges||[]).filter(range=>range.questionNumber===number);
        if(grounds.length){
          const evidence=document.createElement('button');evidence.type='button';evidence.className='learning-mini-evidence-link';
          evidence.textContent='근거 보기: '+grounds.map(range=>task.paragraph.slice(range.start,range.end)).join(' · ');
          evidence.onclick=()=>jumpToEvidence(number);result.append(evidence);
        }
      });
      const unnumbered=(task.evidenceRanges||[]).filter(range=>!range.questionNumber);
      if(unnumbered.length){const evidence=document.createElement('p');evidence.textContent='본문 근거: '+unnumbered.map(range=>task.paragraph.slice(range.start,range.end)).join(' · ');result.append(evidence)}
      revealEvidence();
    }
    else{const line=document.createElement('p');quickMeaningAnswer(line,task.purpose==='write'?task.english:task.guide||'선택한 표현을 자연스럽게 사용했는지 확인해 보세요.');result.append(line)}
    const done=document.createElement('button');done.textContent='확인 완료';done.onclick=()=>{task.attempts??=[];task.attempts.push({at:Date.now(),answers:inputs.map(input=>input.value),practiceCounted:false});task.updatedAt=Date.now();saveMiniTasks();finishLearningSession()};result.append(done);
    body.dataset.wordSaveReady='true';
    check.disabled=true;saveLearningDraft();
  };
  answersPanel.append(check,result);saveLearningDraft();
}
function renderParagraphWritingPractice(task,body,draft){
  const blocks=parallelWritingParagraphs(task.english,task.korean).map(pair=>({...pair,...paragraphWordParts(pair.english)}));
  const slots=blocks.flatMap(block=>block.slots),paragraph=document.createElement('div'),feedback=document.createElement('div'),progress=document.createElement('p'),check=document.createElement('button'),retry=document.createElement('button'),inputs=[],prompts=[];
  paragraph.className='learning-writing-pairs';paragraph.setAttribute('role','group');paragraph.setAttribute('aria-label','한국어 문단과 영어 문단의 단어별 빈칸');
  feedback.className='learning-writing-feedback';feedback.hidden=true;progress.className='learning-writing-progress';
  let answers=draft?.answers||[];
  if(draft&&!draft.correctWordIndices){
    let cursor=0;
    const previous=draft.writingTemplates?.length?draft.writingTemplates.map((template,index)=>draft.correctIndices?.includes(index)?draft.correctAnswers?.[index]||template:template.replace(/________/g,()=>answers[cursor++]||'')).join(' '):answers.join(' ');
    const previousWords=paragraphWordParts(previous).slots.map(slot=>slot.word);
    if(previousWords.length===slots.length)answers=previousWords;
    else if(previous.trim()){
      const history=document.createElement('details'),summary=document.createElement('summary'),content=document.createElement('p');
      summary.textContent='이전 작성 내용 보기';content.textContent=previous;history.append(summary,content);body.append(history);answers=[];
    }
  }
  body.append(paragraph,feedback,progress,check,retry);
  const focusNext=index=>inputs.slice(index+1).find(input=>!input.readOnly)?.focus();
  const measure=document.createElement('canvas').getContext('2d');
  const resize=input=>{
    const style=getComputedStyle(input);measure.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    input.style.width=Math.max(18,Math.ceil(measure.measureText(input.value).width+2))+'px';
  };
  const fillWords=(index,words)=>{
    let cursor=index;
    for(const word of words){
      while(cursor<inputs.length&&inputs[cursor].readOnly)cursor++;
      if(cursor>=inputs.length)break;
      inputs[cursor].value=word;resize(inputs[cursor]);cursor++;
    }
    inputs.slice(cursor).find(input=>!input.readOnly)?.focus();saveLearningDraft();
  };
  let index=0;
  blocks.forEach((block,blockIndex)=>{
    const pair=document.createElement('section'),korean=document.createElement('div'),english=document.createElement('div');
    pair.className='learning-writing-pair';korean.className='learning-task-text learning-writing-korean';korean.textContent=block.korean;
    english.className='learning-writing-paragraph';english.setAttribute('role','group');english.setAttribute('aria-label',`영어 ${blockIndex+1}문단의 단어별 빈칸`);
    pair.append(korean,english);paragraph.append(pair);prompts.push({korean,block});
    block.slots.forEach(slot=>{
      const slotIndex=index++;
      english.append(document.createTextNode(slot.before));
      const input=document.createElement('input');input.type='text';input.className='learning-writing-word';input.value=answers[slotIndex]||'';
      input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label',`${slotIndex+1}번째 단어`);
      input.readOnly=writingCorrectWordIndices.has(slotIndex);input.classList.toggle('correct',input.readOnly);
      input.onkeydown=event=>{
        if(event.key===' '||event.key==='.'||event.key==='Enter'){
          event.preventDefault();focusNext(slotIndex);
        }
      };
      input.oninput=()=>{
        if(/\s/.test(input.value)){
          const words=input.value.trim().split(/\s+/).filter(Boolean);input.value=words.shift()||'';resize(input);
          if(words.length)fillWords(slotIndex+1,words);else{focusNext(slotIndex);saveLearningDraft()}
        }else{resize(input);saveLearningDraft()}
      };
      input.onpaste=event=>{
        const words=paragraphWordParts(event.clipboardData?.getData('text/plain')||'').slots.map(part=>part.word);
        if(selected.size>1){
          event.preventDefault();const indices=[...selected].sort((a,b)=>a-b);
          indices.forEach(index=>{inputs[index].value='';resize(inputs[index])});clearSelection();fillWords(indices[0],words);return;
        }
        if(words.length>1){event.preventDefault();fillWords(slotIndex,words)}
      };
      english.append(input);inputs.push(input);resize(input);
    });
    english.append(document.createTextNode(block.after));
  });
  const selected=new Set(),clearSelection=()=>{selected.clear();inputs.forEach(input=>input.classList.remove('selected'))};
  const selectRange=(start,end)=>{
    clearSelection();
    for(let index=Math.min(start,end);index<=Math.max(start,end);index++)if(!inputs[index].readOnly){selected.add(index);inputs[index].classList.add('selected')}
  };
  paragraph.onpointerdown=event=>{
    const input=event.target.closest?.('.learning-writing-word');clearSelection();
    if(!input||input.readOnly)return;
    const start=inputs.indexOf(input),pointerId=event.pointerId;
    const move=moveEvent=>{
      if(moveEvent.pointerId!==pointerId)return;
      const hovered=document.elementFromPoint(moveEvent.clientX,moveEvent.clientY)?.closest('.learning-writing-word');
      if(hovered&&paragraph.contains(hovered)&&inputs.indexOf(hovered)!==start){selectRange(start,inputs.indexOf(hovered));window.getSelection()?.removeAllRanges()}
    };
    const end=endEvent=>{if(endEvent.pointerId!==pointerId)return;document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',end);document.removeEventListener('pointercancel',end)};
    document.addEventListener('pointermove',move);document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);
  };
  paragraph.addEventListener('keydown',event=>{
    if(selected.size<2)return;
    const indices=[...selected].sort((a,b)=>a-b),first=inputs[indices[0]];
    if(event.key==='Backspace'||event.key==='Delete'||event.key.length===1&&!event.metaKey&&!event.ctrlKey&&!event.altKey){
      event.preventDefault();indices.forEach(index=>{inputs[index].value='';resize(inputs[index])});
      if(event.key.length===1&&event.key!==' ')first.value=event.key;
      resize(first);clearSelection();first.focus();first.setSelectionRange(first.value.length,first.value.length);saveLearningDraft();
    }
  },true);
  paragraph.addEventListener('focusout',event=>{if(!paragraph.contains(event.relatedTarget))clearSelection()});
  const updateProgress=()=>{progress.textContent=`맞힌 단어 ${writingCorrectWordIndices.size}/${slots.length}개 · 여러 칸은 드래그해 한 번에 지울 수 있어요.`;retry.textContent=writingCorrectWordIndices.size===slots.length?'연습 완료':'틀린 단어 다시 풀기'};
  check.type='button';check.textContent='단어별 채점';retry.type='button';retry.hidden=true;
  check.onclick=()=>{
    clearSelection();
    const graded=gradeParagraphWords(slots,inputs.map(input=>input.value),writingCorrectWordIndices);
    const unresolved=[...graded.wrongIndices,...graded.missingIndices];
    writingCorrectWordIndices=new Set(graded.correctIndices);
    for(const [index,input] of inputs.entries()){
      input.readOnly=true;input.classList.toggle('correct',writingCorrectWordIndices.has(index));input.classList.toggle('wrong',!writingCorrectWordIndices.has(index));
      resize(input);
    }
    prompts.forEach(({korean,block})=>{
      korean.replaceChildren();korean.classList.add('learning-writing-comparison');
      for(const sentence of parallelWritingSentences(block.english,block.korean)){
        const comparison=document.createElement('div'),answer=document.createElement('p'),translation=document.createElement('p');
        comparison.className='learning-writing-sentence';translation.className='learning-writing-translation';translation.textContent=sentence.korean;
        quickMeaningAnswer(answer,sentence.english);comparison.append(answer,translation);korean.append(comparison);
      }
    });
    feedback.replaceChildren();feedback.hidden=!unresolved.length;
    if(unresolved.length){
      const heading=document.createElement('strong');
      heading.textContent=`틀리거나 비운 단어 ${unresolved.length}개 · 위에서 정답을 확인해 보세요`;
      feedback.append(heading);
    }
    check.hidden=true;retry.hidden=false;body.dataset.wordSaveReady='true';updateProgress();saveLearningDraft();
  };
  retry.onclick=()=>{
    if(writingCorrectWordIndices.size===slots.length){
      const now=Date.now();task.attempts??=[];task.attempts.push({at:now,answers:inputs.map(input=>input.value),practiceCounted:false});task.updatedAt=now;saveMiniTasks();markLearningComplete(learningSessionCards,{countPurpose:false});finishLearningSession();return;
    }
    inputs.forEach((input,index)=>{
      if(writingCorrectWordIndices.has(index))return;
      input.value='';resize(input);input.readOnly=false;input.classList.remove('wrong');
    });
    clearSelection();
    prompts.forEach(({korean,block})=>{korean.classList.remove('learning-writing-comparison');korean.textContent=block.korean});
    feedback.replaceChildren();feedback.hidden=true;retry.hidden=true;check.hidden=false;
    inputs.find(input=>!input.readOnly)?.focus();updateProgress();saveLearningDraft();
  };
  updateProgress();
}

const compositionLabel=mode=>mode==='paragraph'?'한 문단':'한 문장';
const compositionSourceLabel={academic:'Academic Articles',news:'Passages',scripts:'Scripts',essays:'Essays',practice:'Practice'};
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
  if(count>available)status(`${count}개를 요청했지만 조건에 맞는 카드가 ${available}개라 모두 선택했어요.`);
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
  if(!signedIn){panel.hidden=true;return}
  const compose=readDraft(compositionDraftKey),setup=readDraft(compositionSetupKey),practice=readDraft(practiceDraftKey),learning=readDraft(learningDraftKey);
  const task=compositionTasks.find(item=>item.id===compose?.taskId&&!item.deletedAt);
  const options=[];
  const passages=unfinishedPassages(materials);
  const recentPassage=passages[0];
  if(recentPassage){const state=passageStudyStatus(recentPassage);options.push([`최근 지문 · ${recentPassage.title} · ${state.label} → ${state.action}`,'passage',()=>materialUI.openQuestions(recentPassage,state.mode),null])}
  if(task)options.push(['작문 이어하기 · '+compositionLabel(task.mode),'composition',()=>{$('#open-wordbook').click();compositionMode=task.mode;$('#composition-open').textContent='작문 닫기';openCompositionTask(task,compose)},()=>clearDraft(compositionDraftKey)]);
  if(setup&&(setup.cardIds?.length||setup.english?.trim()||setup.korean?.trim()||setup.editingId))options.push(['작문 문제 만들기 이어하기','composition',()=>{$('#open-wordbook').click();openCompositionSetup(setup)},()=>clearDraft(compositionSetupKey)]);
  if(practice?.queue?.length)options.push(['카드 문제 이어 풀기 · 남은 '+practice.queue.length+'개','practice',()=>{$('#open-wordbook').click();resumePractice(practice)},()=>clearDraft(practiceDraftKey)]);
  if(learning?.mode&&(learning.step==='test'||learning.cardIds?.length))options.push(['Practice 이어하기 · '+(PURPOSE_LABELS[learning.purpose]||''),'practice',()=>resumeLearningHub(learning),()=>clearDraft(learningDraftKey)]);
  for(const passage of passages.filter(item=>item.id!==recentPassage?.id))options.push(['지문 문제 이어 풀기 · '+passage.title,'passage',()=>materialUI.openQuestions(passage,'solve'),()=>{
    for(const group of passage.questionGroups||[])if(!group.submitted)group.responses={};
    passage.updatedAt=Date.now();localStorage.setItem('reader:materials',JSON.stringify(materials));queueCloudSave();renderContinuePanel();
  }]);
  for(const [label,kind,action,removeAction] of options){
    const row=document.createElement('div'),button=document.createElement('button'),remove=document.createElement('button');
    row.className='continue-item';
    button.type='button';button.dataset.kind=kind;button.textContent=label;button.onclick=action;
    if(removeAction){remove.type='button';remove.className='continue-remove';remove.textContent='×';remove.setAttribute('aria-label',label+' 삭제');remove.onclick=()=>{if(confirm('이 이어하기 기록을 지울까요?'))removeAction()}}
    row.append(button);if(removeAction)row.append(remove);root.append(row);
  }
  panel.hidden=!options.length;
}
renderContinuePanel();
const todayAddedDate=koreaDateKey(Date.now());
$('#added-date-from').value=todayAddedDate;$('#added-date-to').value=todayAddedDate;
$('#added-date-all').onclick=()=>{addedDateMode='all';renderWordbook()};
$('#added-date-range-button').onclick=()=>{addedDateMode='range';renderWordbook()};
$('#added-date-from').onchange=()=>{if($('#added-date-from').value>$('#added-date-to').value)$('#added-date-to').value=$('#added-date-from').value;renderWordbook()};
$('#added-date-to').onchange=()=>{if($('#added-date-to').value<$('#added-date-from').value)$('#added-date-from').value=$('#added-date-to').value;renderWordbook()};
$('#word-memory-pool').onchange=renderWordMemoryToolbar;
$('#word-memory-grade').onclick=gradeWordMemory;
$('#word-memory-retry').onclick=()=>{const visibleOrder=collectionListCards().shown.map(card=>card.id);wordMemorySession=retryWrongWordRound(wordMemorySession,Date.now(),Math.random,visibleOrder);saveWordMemoryState();$('#word-list .word-memory-card input')?.focus()};
$('#word-memory-toggle').onclick=()=>{
  if(wordMemoryMode){wordMemoryMode=false;$('#word-filters').hidden=false;renderWordbook();return}
  if(!wordMemoryActive(wordMemorySession)){
    const candidates=wordMemoryCandidates(collectionListCards().shown,$('#word-memory-pool').value,wordMemoryMastery).filter(card=>wordMeaning(card));
    const count=Number($('#word-memory-count').value);
    if(!candidates.length){status('현재 필터에서 암기할 단어가 없어요.');return}
    if(!Number.isInteger(count)||count<1){status('단어 개수는 1개 이상 적어 주세요.');return}
    wordMemorySession=createWordMemorySession(shufflePracticeQuestions(candidates).slice(0,Math.min(count,candidates.length)),$('#word-memory-pool').value);
    localStorage.setItem('reader:word-memory',JSON.stringify(wordMemorySession));queueCloudSave();
    if(count>candidates.length)status(`${count}개를 요청했지만 조건에 맞는 단어가 ${candidates.length}개라 모두 선택했어요.`);
  }
  selectedCards.clear();selectingCards=false;wordMemoryMode=true;renderWordbook();$('#word-list .word-memory-card input')?.focus();
};
$('#word-search').oninput=renderWordbook;
$('#source-filter').onchange=()=>{collectionCategory=$('#source-filter').value;renderWordbook()};
document.querySelectorAll('#purpose-tabs button').forEach(tab=>tab.onclick=()=>{
  collectionPurpose=tab.dataset.purpose;
  if(collectionPurpose!=='words'){wordMemoryMode=false;$('#word-filters').hidden=false}
  selectedCards.clear();favoriteOnly=false;$('#word-search').value='';renderWordbook();
});
$('#practice-sort').onchange=renderWordbook;
$('#practice-state-filter').onchange=renderWordbook;
$('#favorite-filter').onclick=()=>{favoriteOnly=!favoriteOnly;renderWordbook()};
$('#open-wordbook').onclick=()=>{
  if(compositionMode)closeComposition();
  wordMemoryMode=false;$('#word-filters').hidden=false;
  collectionCategory='all';collectionPurpose='words';favoriteOnly=false;selectedCards.clear();$('#word-search').value='';
  closeEditor();materialUI.close();$('#library').hidden=true;$('#reader-shell').hidden=true;$('#wordbook-view').hidden=false;
  $('#home').hidden=false;$('#toc').hidden=true;$('#prev').hidden=true;$('#next').hidden=true;
  $('#counter').textContent='';$('#title').textContent='';
  closePractice();
  fillMissingWordMeanings().catch(console.error);fillMissingWordContexts().catch(console.error);
};
$('#open-composition-from-home').onclick=()=>{$('#open-wordbook').click();openLearningHub('practice')};
$('#open-mini-tasks-from-home').textContent='이번 주 태스크';
$('#open-mini-tasks-from-home').onclick=()=>{$('#open-wordbook').click();openWeeklyEssay()};
const wordbookPractice=document.createElement('button');wordbookPractice.id='wordbook-practice';wordbookPractice.type='button';wordbookPractice.textContent='✦ 연습하기';wordbookPractice.onclick=()=>openLearningHub('practice');$('#wordbook-view .wordbook-controls').append(wordbookPractice);
const weeklyEssayOpenButton=document.createElement('button');weeklyEssayOpenButton.type='button';weeklyEssayOpenButton.textContent='이번 주 태스크';weeklyEssayOpenButton.onclick=openWeeklyEssay;$('#wordbook-view .wordbook-controls').append(weeklyEssayOpenButton);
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
  if(draft.id)Object.assign(draft,{quote,type,form:selectedType==='memo'?undefined:form,meaning,memo,section,...(type==='word'||type==='memo'?{}:{purposes:entryPurposes(draft,'academic',type==='sentence'?'sentences':'expressions')})});
  else notes.push({...draft,quote,id:crypto.randomUUID(),createdAt:Date.now(),type,form:selectedType==='memo'?undefined:form,meaning,memo,section,...(type==='word'||type==='memo'?{}:{purposes:['read']})});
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
const pdfImportEditor=createExpressionImportEditor({dialog:$('#pdf-expression-import'),textarea:$('#pdf-expression-import-paste'),preview:$('#pdf-expression-import-preview'),saveButton:$('#pdf-expression-import-save'),resolve:rows=>{
  const pageSource=pdfPageText(),matched=locateExpressionImport(rows,pageSource.text),errors=[...matched.errors];
  const notices=[...matched.skipped,...matched.located.filter(row=>row.occurrences>1).map(row=>({line:row.line,reason:`현재 페이지에 ${row.occurrences}곳 있어 첫 등장만 표시해요.`}))];
  for(const row of matched.located){
    row.duplicate=notes.find(note=>note.page===page&&note.type===row.kind&&note.quote.toLocaleLowerCase('en')===row.quote.toLocaleLowerCase('en')
      &&(note.form||note.quote).toLocaleLowerCase('en')===row.form.toLocaleLowerCase('en')&&note.context===row.context);
    if(row.duplicate)notices.push({line:row.line,reason:'이미 저장된 위치예요. 새 태그가 있으면 추가해요.'});
    else if(!pdfRangeFor(row.start,row.end,pageSource.segments))errors.push(`${row.line}행: 현재 PDF 페이지에서 하이라이트 위치를 찾지 못했어요.`);
  }
  return {rows:matched.located,segments:pageSource.segments,errors,notices};
}});
$('#pdf-expression-import-open').onclick=()=>{
  if(!pdf)return;
  pdfImportEditor.reset();
  $('#pdf-expression-import').showModal();$('#pdf-expression-import-paste').focus();
};
$('#pdf-expression-import-close').onclick=()=>$('#pdf-expression-import').close();
$('#pdf-expression-import-save').onclick=()=>{
  const preview=pdfImportEditor.getResult();if(!preview)return;
  const ref=box.getBoundingClientRect(),created=[];let tagged=0;
  for(const row of preview.rows){
    if(row.duplicate){if(row.kind!=='word'){
      const merged=mergePurposeTags(entryPurposes(row.duplicate,'academic','expressions'),row.purposes??['read']);
      if(merged.length>entryPurposes(row.duplicate,'academic','expressions').length){row.duplicate.purposes=merged;tagged++}
    }continue}
    const range=pdfRangeFor(row.start,row.end,preview.segments);
    const rects=[...range.getClientRects()].filter(rect=>rect.width>1).map(rect=>({x:(rect.left-ref.left)/ref.width,y:(rect.top-ref.top)/ref.height,w:rect.width/ref.width,h:rect.height/ref.height}));
    if(!rects.length){$('#pdf-expression-import-preview').textContent=`${row.line}행의 하이라이트 위치를 찾지 못했어요. 저장하지 않았어요.`;return}
    created.push({id:crypto.randomUUID(),type:row.kind,quote:row.quote,form:row.form,meaning:row.meaning,context:row.context,page,rects,createdAt:Date.now(),...(row.kind==='word'?{}:{purposes:row.purposes??['read']})});
  }
  notes.push(...created);
  for(const note of created)if(note.type==='word')wordbook[note.form.toLowerCase()]=note.meaning;
  localStorage.setItem('reader:wordbook',JSON.stringify(wordbook));persist();draw();list();renderTags();
  $('#pdf-expression-import').close();pdfImportEditor.reset();status(`${created.length}개 저장 · 기존 카드 ${tagged}개에 태그 추가`);
};
$('#prev').onclick=()=>{if(page>1){page--;render()}};$('#next').onclick=()=>{if(page<pdf.numPages){page++;render()}};
function returnToLibrary(category){
  wordMemoryMode=false;
  if(compositionMode)closeComposition();
  if(!$('#practice-panel').hidden)closePractice();
  if(learningMode){saveLearningDraft();stopLearningRecognition();clearInterval(learningTimer);learningTimer=null;learningMode=null;learningStep='setup';selectedCards.clear();selectingCards=false;learningHub.hidden=true}
  $('#library').hidden=false;$('#reader-shell').hidden=true;$('#wordbook-view').hidden=true;
  materialUI.close();
  if(category&&category!=='all')materialUI.setCategory(category);
  else materialUI.showArchive();
  $('#home').hidden=true;$('#toc').hidden=true;$('#prev').hidden=true;$('#next').hidden=true;
  $('#counter').textContent='';$('#title').textContent='';closeEditor();
  renderContinuePanel();
}
$('#home').onclick=()=>{
  if(!$('#wordbook-view').hidden&&(learningMode||compositionMode||!$('#practice-panel').hidden)){
    if(compositionMode)closeComposition();
    if(!$('#practice-panel').hidden)closePractice();
    if(learningMode){saveLearningDraft();stopLearningRecognition();clearInterval(learningTimer);learningTimer=null;learningMode=null;learningStep='setup';learningQueue=[];learningSessionCards=[];learningActiveTask=null;selectedCards.clear();selectingCards=false}
    $('#word-list').hidden=false;$('#word-filters').hidden=false;renderWordbook();return;
  }
  returnToLibrary(!$('#reader-shell').hidden?'academic':!$('#material-view').hidden?$('#material-view').dataset.category:null);
};
$('#brand-home').onclick=()=>returnToLibrary(null);
$('#add-form').onsubmit=e=>{e.preventDefault();const raw=$('#pdf-url').value.trim();let url;try{url=new URL(raw);if(!['https:','http:'].includes(url.protocol))throw Error()}catch{status('올바른 PDF 링크를 넣어 주세요.');return}const source=url.href;if(source.includes('10.1073/pnas.2422633122')){$('#pdf-url').value='';openPaper(first).then(()=>status('학술지 PDF 링크가 차단되어 저자가 공개한 PDF로 열었어요.'));return}if(papers.some(p=>p.source===source)){status('이미 추가된 링크예요.');return}const title=decodeURIComponent(url.pathname.split('/').pop()||'새 논문');papers.push({id:crypto.randomUUID(),title,kind:'url',source});savePapers();renderCards();$('#pdf-url').value='';status('논문 카드가 추가됐어요.')};
$('#upload').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.type!=='application/pdf'&&!f.name.toLowerCase().endsWith('.pdf')){status('PDF를 선택해 주세요.');return}try{const id=crypto.randomUUID();await storeFile(id,f);papers.push({id,title:f.name,kind:'file'});savePapers();if(signedIn)await uploadPDF(id,f);renderCards();status('PDF 카드가 저장됐어요.')}catch(error){console.error(error);status('PDF 저장에 실패했어요.')}e.target.value=''};
savePapers();renderCards();
function snapshot(){
  const data={papers,materials,wordbook,favorites,reviewContexts,compositionTasks,miniTasks,miniPromptTemplates,wordMemorySession,wordMemoryMastery,readCompletionResetAt,studyCleanup,notes:{},summaries:{}};
  for(let i=0;i<localStorage.length;i++){
    const entry=localStorage.key(i);
    if(entry.startsWith('reader:summary:')){try{data.summaries[entry.slice(15)]=JSON.parse(localStorage.getItem(entry))}catch{}}
    else if(entry.startsWith('reader:')&&!['reader:papers','reader:materials','reader:wordbook','reader:favorites','reader:review-contexts','reader:composition-tasks','reader:mini-tasks','reader:mini-prompt-templates','reader:word-memory','reader:word-mastery','reader:study-cleanup','reader:learning-draft','reader:practice-draft','reader:composition-draft','reader:composition-setup','reader:cloud-owner'].includes(entry)){
      try{const value=JSON.parse(localStorage.getItem(entry));if(Array.isArray(value))data.notes[entry.slice(7)]=value}catch{}
    }
  }
  migratePurposeTags(data);
  clearOldReadCompletions(data);
  applyStudyCleanup(data);
  compactDeletedMaterials(data);
  backfillUndatedCompletions(data);
  backfillLegacyPurposeCompletions(data);
  return data;
}
function mergeState(remote,local){
  // shortcut: local values win on conflicts; use per-record revisions when editing from multiple devices.
  const combined={papers:[],materials:[],wordbook:{...remote.wordbook,...local.wordbook},favorites:{...remote.favorites},reviewContexts:[],compositionTasks:[],miniTasks:[],miniPromptTemplates:{...remote.miniPromptTemplates},wordMemorySession:mergeWordMemory(remote.wordMemorySession,local.wordMemorySession),wordMemoryMastery:mergeWordMastery(remote.wordMemoryMastery,local.wordMemoryMastery),readCompletionResetAt:Math.max(Number(remote.readCompletionResetAt)||0,Number(local.readCompletionResetAt)||0),studyCleanup:mergeStudyCleanup(remote.studyCleanup,local.studyCleanup),notes:{...remote.notes},summaries:{...remote.summaries}};
  for(const [purpose,template] of Object.entries(local.miniPromptTemplates||{}))if(!combined.miniPromptTemplates[purpose]||(template.updatedAt||0)>=(combined.miniPromptTemplates[purpose].updatedAt||0))combined.miniPromptTemplates[purpose]=template;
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
  compactDeletedMaterials(combined);
  const tasks=new Map();
  for(const task of [...(remote.compositionTasks||[]),...(local.compositionTasks||[])]){
    const previous=tasks.get(task.id);
    if(!previous||(task.updatedAt||task.createdAt)>=(previous.updatedAt||previous.createdAt))tasks.set(task.id,task);
  }
  combined.compositionTasks=[...tasks.values()];
  const minis=new Map();
  for(const task of [...(remote.miniTasks||[]),...(local.miniTasks||[])]){const previous=minis.get(task.id);if(!previous||(task.updatedAt||task.createdAt)>=(previous.updatedAt||previous.createdAt))minis.set(task.id,task)}
  combined.miniTasks=[...minis.values()];
  for(const [id,items] of Object.entries(local.notes||{}))combined.notes[id]=[...new Map([...(remote.notes?.[id]||[]),...items].map(n=>[n.id,n])).values()];
  for(const [id,fields] of Object.entries(local.summaries||{}))combined.summaries[id]={...combined.summaries[id],...fields};
  clearOldReadCompletions(combined);
  applyStudyCleanup(combined);
  backfillUndatedCompletions(combined);
  backfillLegacyPurposeCompletions(combined);
  return combined;
}
function applyState(data){
  migratePurposeTags(data);
  clearOldReadCompletions(data);
  applyStudyCleanup(data);
  compactDeletedMaterials(data);
  backfillUndatedCompletions(data);
  backfillLegacyPurposeCompletions(data);
  studyCleanup=data.studyCleanup||{};localStorage.setItem('reader:study-cleanup',JSON.stringify(studyCleanup));
  readCompletionResetAt=Number(data.readCompletionResetAt)||0;
  localStorage.setItem('reader:read-completion-reset-at',String(readCompletionResetAt));
  papers=data.papers||[first];materials=data.materials||[];wordbook=data.wordbook||{};favorites=data.favorites||{};reviewContexts=data.reviewContexts||[];compositionTasks=data.compositionTasks||[];miniTasks=data.miniTasks||[];miniPromptTemplates=data.miniPromptTemplates||{};wordMemorySession=data.wordMemorySession||null;wordMemoryMastery=restoreWrongWordColors(data.wordMemoryMastery||{},wordMemorySession);
  localStorage.setItem('reader:papers',JSON.stringify(papers));
  localStorage.setItem('reader:materials',JSON.stringify(materials));
  localStorage.setItem('reader:wordbook',JSON.stringify(wordbook));
  localStorage.setItem('reader:favorites',JSON.stringify(favorites));
  localStorage.setItem('reader:review-contexts',JSON.stringify(reviewContexts));
  localStorage.setItem('reader:composition-tasks',JSON.stringify(compositionTasks));renderContinuePanel();
  localStorage.setItem('reader:mini-tasks',JSON.stringify(miniTasks));
  localStorage.setItem('reader:mini-prompt-templates',JSON.stringify(miniPromptTemplates));
  localStorage.setItem('reader:word-memory',JSON.stringify(wordMemorySession));
  localStorage.setItem('reader:word-mastery',JSON.stringify(wordMemoryMastery));
  if(wordMemoryMode&&!wordMemoryActive(wordMemorySession)){wordMemoryMode=false;$('#word-filters').hidden=false}
  for(const [id,items] of Object.entries(data.notes||{}))localStorage.setItem('reader:'+id,JSON.stringify(items));
  questionWords=data.notes?.['question-words']||[];
  for(const [id,fields] of Object.entries(data.summaries||{}))localStorage.setItem('reader:summary:'+id,JSON.stringify(fields));
  materialUI.refresh();renderCards();if(!$('#wordbook-view').hidden)renderWordbook();if(pdf){load();loadSummary();draw()}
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
  const draftOwner=localStorage.getItem(taskDraftOwnerKey)||owner;
  if(draftOwner&&draftOwner!==user.id){for(const key of Object.keys(localStorage))if(key.startsWith('mini-task-draft:'))localStorage.removeItem(key);localStorage.removeItem(learningDraftKey)}
  const local=owner&&owner!==user.id?{papers:[first],materials:[],wordbook:{},favorites:{},reviewContexts:[],compositionTasks:[],miniTasks:[],notes:{},summaries:{}}:snapshot();
  applyState(data?mergeState(data.data,local):local);
  localStorage.setItem('reader:cloud-owner',user.id);
  for(const paper of papers.filter(p=>p.kind==='file')){
    const file=await readFile(paper.id).catch(()=>null);
    if(file)try{await uploadPDF(paper.id,file)}catch(error){console.error(error);status('PDF 파일의 온라인 저장에 실패했어요.')}
  }
  syncing=false;await pushCloud();await syncTaskDrafts();$('#account').textContent='계정';$('#sign-out').hidden=false;
  renderContinuePanel();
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
  clearTimeout(cloudTimer);clearTimeout(draftSyncTimer);await syncTaskDrafts();await pushCloud();await cloud.auth.signOut();signedIn=null;
  $('#account').textContent='로그인';$('#sign-out').hidden=true;$('#auth-dialog').close();
  renderContinuePanel();
  status('로그아웃했어요. 이 기기에는 이전 기록이 남아 있어요.');
};
cloud.auth.getSession().then(({data})=>{if(data.session)syncCloud(data.session.user)});
window.addEventListener('online',()=>{if(signedIn)queueTaskDraftSync()});
document.addEventListener('visibilitychange',()=>{
  if(!signedIn)return;
  if(document.visibilityState==='hidden'&&learningStep==='test'&&learningActiveTask){saveLearningDraft();clearTimeout(draftSyncTimer);syncTaskDrafts()}
  else if(document.visibilityState==='visible'&&learningStep!=='test')syncTaskDrafts();
});
