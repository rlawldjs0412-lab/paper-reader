import * as pdfjs from './pdf.min.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = './pdf.worker.min.mjs';
const $=s=>document.querySelector(s), box=$('#page'), stage=$('#stage'), canvas=$('#canvas'), layer=$('#text'), marks=$('#marks'), editor=$('#editor');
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
let wordbook={};
try{wordbook=JSON.parse(localStorage.getItem('reader:wordbook'))||{}}catch{wordbook={}}
for(let i=0;i<localStorage.length;i++){const itemKey=localStorage.key(i);if(!itemKey.startsWith('reader:')||itemKey.startsWith('reader:summary:'))continue;try{const items=JSON.parse(localStorage.getItem(itemKey));if(Array.isArray(items))for(const item of items)if(item.type==='word'&&item.meaning&&/^[a-zA-Z-]+$/.test(item.quote))wordbook[item.quote.toLowerCase()]??=item.meaning}catch{}}
localStorage.setItem('reader:wordbook',JSON.stringify(wordbook));
try{papers=JSON.parse(localStorage.getItem('reader:papers'))||[]}catch{papers=[]}
if(!papers.some(p=>p.id===first.id))papers.unshift(first);
function savePapers(){localStorage.setItem('reader:papers',JSON.stringify(papers));queueCloudSave()}
function renderCards(){
  const root=$('#cards');root.replaceChildren();
  for(const paper of papers){
    const card=document.createElement('button');card.className='card';
    const label=document.createElement('small'),title=document.createElement('strong'),detail=document.createElement('span');
    label.textContent=paper.kind==='file'?'업로드한 PDF':'PDF 링크';title.textContent=paper.title;detail.textContent=paper.kind==='file'?'기기에 저장됨':paper.source;
    card.append(label,title,detail);card.onclick=()=>openPaper(paper);root.append(card);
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
async function open(source,id,title){try{pdf=await pdfjs.getDocument(source).promise;key=id;page=1;$('#title').textContent=title;$('#library').hidden=true;$('#wordbook-view').hidden=true;$('#reader-shell').hidden=false;$('#home').hidden=false;$('#toc').hidden=false;$('#prev').hidden=false;$('#next').hidden=false;load();loadSummary();await render();renderToc(pdf).catch(error=>{console.error(error);$('#toc').replaceChildren(new Option('목차를 읽지 못했어요',''))});status('본문에서 텍스트를 선택해 보세요.')}catch(e){console.error(e);status('이 링크의 PDF를 열지 못했어요. PDF 파일로 추가해 주세요.')}}
async function render(){
  if(!pdf)return;closeEditor();
  const current=page, p=await pdf.getPage(page);if(current!==page)return;
  const width=p.getViewport({scale:1}).width, v=p.getViewport({scale:Math.min(1.5,Math.max(300,stage.clientWidth-40)/width)});
  box.style.setProperty('--total-scale-factor',String(v.scale));
  box.style.width=v.width+'px';box.style.height=v.height+'px';
  const d=devicePixelRatio||1;canvas.width=Math.ceil(v.width*d);canvas.height=Math.ceil(v.height*d);canvas.style.width=v.width+'px';canvas.style.height=v.height+'px';
  await p.render({canvasContext:canvas.getContext('2d'),viewport:v,transform:[d,0,0,d,0,0]}).promise;
  layer.replaceChildren();await new pdfjs.TextLayer({textContentSource:p.streamTextContent(),container:layer,viewport:v}).render();
  $('#counter').textContent=page+' / '+pdf.numPages;$('#prev').disabled=page===1;$('#next').disabled=page===pdf.numPages;draw();stage.scrollTop=0;
}
function addMark(note,r){const b=document.createElement('span');b.className='mark '+note.type;b.title=note.meaning||note.memo||note.quote;b.style.cssText='left:'+r.x*100+'%;top:'+r.y*100+'%;width:'+r.w*100+'%;height:'+r.h*100+'%';b.note=note;marks.append(b);return b}
function draw(){
  marks.replaceChildren();
  const pageRect=box.getBoundingClientRect();
  for(const span of layer.querySelectorAll('span')){
    const node=span.firstChild;if(!node||node.nodeType!==Node.TEXT_NODE)continue;
    for(const [word,meaning] of Object.entries(wordbook)){
      if(!/^[a-zA-Z-]+$/.test(word))continue;
      const pattern=new RegExp('(^|[^A-Za-z])('+word+')(?=$|[^A-Za-z])','gi');
      for(const match of node.textContent.matchAll(pattern)){
        const start=match.index+match[1].length,range=document.createRange();range.setStart(node,start);range.setEnd(node,start+match[2].length);
        for(const rect of range.getClientRects())if(rect.width>1){const r={x:(rect.left-pageRect.left)/pageRect.width,y:(rect.top-pageRect.top)/pageRect.height,w:rect.width/pageRect.width,h:rect.height/pageRect.height};addMark({quote:match[2],meaning,type:'word',page,rects:[r]},r)}
      }
    }
  }
  for(const note of notes.filter(n=>n.page===page)){
    if(note.type==='word'&&wordbook[note.quote.toLowerCase()]&&[...marks.children].some(mark=>mark.classList.contains('word')&&Math.abs(parseFloat(mark.style.left)/100-note.rects[0].x)<0.01))continue;
    for(const r of note.rects)addMark(note,r);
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
function list(){const root=$('#notes');root.replaceChildren();for(const n of notes){const b=document.createElement('button');b.className='note';const a=document.createElement('small'),q=document.createElement('strong'),m=document.createElement('span');a.textContent=({word:'단어',sentence:'문장',memo:'메모'})[n.type]+' · '+n.page+'쪽';q.textContent=n.quote;m.textContent=n.type==='word'?(wordbook[n.quote.toLowerCase()]||n.meaning||n.memo||'한국어 뜻 미입력'):n.type==='sentence'?(n.meaning||n.memo||'해석 미입력'):(n.memo||'연결한 논문 정리에서 확인');b.append(a,q,m);b.onclick=()=>jumpNote(n);root.append(b)}}
let hideMeanings=true;
function collectedWords(){
  const found=new Map();
  for(const paper of papers){
    const paperKey=paper.source?.includes?.('10.1073/pnas.2422633122')?'first-paper':paper.id;
    let items=[];try{items=JSON.parse(localStorage.getItem('reader:'+paperKey))||[]}catch{}
    for(const note of items){
      if(note.type!=='word'||!note.quote?.trim())continue;
      const id=note.quote.trim().toLowerCase();
      if(!found.has(id))found.set(id,{word:note.quote.trim(),meaning:'',sources:[]});
      const item=found.get(id);item.meaning=wordbook[id]||item.meaning||note.meaning||'';
      item.sources.push({paper,note});
    }
  }
  return [...found.values()].sort((a,b)=>a.word.localeCompare(b.word,'en'));
}
function renderWordbook(){
  const words=collectedWords(),query=$('#word-search').value.trim().toLowerCase(),shown=words.filter(w=>w.word.toLowerCase().includes(query)||w.meaning.toLowerCase().includes(query));
  $('#word-count').textContent=words.length+'개 단어 · 하이라이트한 단어를 모았어요';
  $('#study-toggle').textContent=hideMeanings?'뜻 모두 보기':'뜻 가리기';
  const root=$('#word-list');root.replaceChildren();
  if(!shown.length){root.textContent=query?'검색 결과가 없어요.':'하이라이트한 단어가 아직 없어요.';return}
  for(const item of shown){
    const card=document.createElement('article'),word=document.createElement('strong'),meaning=document.createElement('p'),source=document.createElement('small'),actions=document.createElement('div');
    card.className='word-card';actions.className='word-actions';word.textContent=item.word;meaning.textContent=item.meaning||'뜻 미입력';meaning.hidden=hideMeanings&&!!item.meaning;
    const firstSource=item.sources[0];source.textContent=firstSource.paper.title+' · '+firstSource.note.page+'쪽'+(item.sources.length>1?' 외 '+(item.sources.length-1)+'곳':'');
    card.append(word,meaning,source);
    if(meaning.hidden){const reveal=document.createElement('button');reveal.textContent='뜻 보기';reveal.onclick=()=>{meaning.hidden=false;reveal.hidden=true};actions.append(reveal)}
    const original=document.createElement('button');original.textContent='본문으로';original.onclick=async()=>{await openPaper(firstSource.paper);if(key===firstSource.paper.id||key==='first-paper'&&firstSource.paper.source?.includes?.('10.1073/pnas.2422633122'))await jumpNote(firstSource.note)};actions.append(original);card.append(actions);root.append(card);
  }
}
$('#word-search').oninput=renderWordbook;
$('#study-toggle').onclick=()=>{hideMeanings=!hideMeanings;renderWordbook()};
$('#open-wordbook').onclick=()=>{closeEditor();$('#library').hidden=true;$('#reader-shell').hidden=true;$('#wordbook-view').hidden=false;$('#home').hidden=false;$('#toc').hidden=true;$('#prev').hidden=true;$('#next').hidden=true;$('#counter').textContent='';$('#title').textContent='';renderWordbook();fillMissingWordMeanings().catch(console.error)};
let lookupId=0,translationPromise=Promise.resolve(''),fillingWords=false;
async function translateWord(word){
  try{
    const params=new URLSearchParams({q:word,langpair:'en|ko'});
    const response=await fetch('https://api.mymemory.translated.net/get?'+params);
    if(!response.ok)throw Error('Translation unavailable');
    const data=await response.json(),translated=data.responseData?.translatedText?.trim()||'';
    return /[가-힣]/.test(translated)?translated:'';
  }catch{return ''}
}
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
function edit(n,rect){draft=n;$('#quote').textContent='“'+n.quote+'”';$('#meaning').value=n.meaning||(n.type==='word'?wordbook[n.quote.toLowerCase()]||'':'');$('#memo').value=n.memo||'';$('#tag-search').value=sections.find(s=>s[0]===n.section)?.[1]||'';$('#remove').hidden=!n.id;editor.hidden=false;choose(n.type);const side=$('aside').getBoundingClientRect(),desktop=side.width>=300;editor.style.left=(desktop?Math.min(innerWidth-editor.offsetWidth-10,side.left+8):Math.max(10,Math.min(rect.left,innerWidth-editor.offsetWidth-10)))+'px';editor.style.top=desktop?'70px':'10px';editor.style.maxHeight=desktop?'calc(100dvh - 80px)':'calc(100dvh - 20px)';editor.scrollTop=0}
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
  edit({quote,page,rects,type:/^[a-zA-Z-]+$/.test(quote)?'word':'sentence',memo:''},range.getBoundingClientRect());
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
document.addEventListener('pointerdown',event=>{if(!editor.hidden&&!editor.contains(event.target))closeEditor()});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeEditor()});
$('#save').onclick=async()=>{if(!draft)return;const selectedDraft=draft,selectedType=type,selectedLookup=lookupId;let meaning=type==='memo'?'':$('#meaning').value.trim();if(type==='word'&&!meaning){$('#save').disabled=true;try{meaning=await translationPromise}finally{$('#save').disabled=false}if(draft!==selectedDraft||type!==selectedType||lookupId!==selectedLookup)return;meaning=$('#meaning').value.trim()||meaning}const memo=type==='memo'?$('#memo').value.trim():(draft.memo||'');let section=draft.section||'';if(type==='memo'){const tagText=$('#tag-search').value.trim(),tag=sections.find(s=>s[1].toLowerCase()===tagText.toLowerCase());if(tagText&&!tag){status('목록에서 태그를 선택해 주세요.');$('#tag-search').focus();return}section=tag?.[0]||'';if(!memo&&!section){status('메모를 적거나 논문 정리 태그를 선택해 주세요.');return}}if(draft.id){Object.assign(draft,{type,meaning,memo,section})}else notes.push({...draft,id:crypto.randomUUID(),type,meaning,memo,section});if(type==='word'&&meaning&&/^[a-zA-Z-]+$/.test(draft.quote)){wordbook[draft.quote.toLowerCase()]=meaning;localStorage.setItem('reader:wordbook',JSON.stringify(wordbook))}persist();draw();list();renderTags();closeEditor();status('본문에 저장했어요.')};
$('#remove').onclick=()=>{notes=notes.filter(n=>n.id!==draft?.id);persist();draw();list();renderTags();closeEditor()};
$('#prev').onclick=()=>{if(page>1){page--;render()}};$('#next').onclick=()=>{if(page<pdf.numPages){page++;render()}};
$('#home').onclick=()=>{$('#library').hidden=false;$('#reader-shell').hidden=true;$('#wordbook-view').hidden=true;$('#home').hidden=true;$('#toc').hidden=true;$('#prev').hidden=true;$('#next').hidden=true;$('#counter').textContent='';$('#title').textContent='';closeEditor();renderCards()};
$('#add-form').onsubmit=e=>{e.preventDefault();const raw=$('#pdf-url').value.trim();let url;try{url=new URL(raw);if(!['https:','http:'].includes(url.protocol))throw Error()}catch{status('올바른 PDF 링크를 넣어 주세요.');return}const source=url.href;if(source.includes('10.1073/pnas.2422633122')){$('#pdf-url').value='';openPaper(first).then(()=>status('학술지 PDF 링크가 차단되어 저자가 공개한 PDF로 열었어요.'));return}if(papers.some(p=>p.source===source)){status('이미 추가된 링크예요.');return}const title=decodeURIComponent(url.pathname.split('/').pop()||'새 논문');papers.push({id:crypto.randomUUID(),title,kind:'url',source});savePapers();renderCards();$('#pdf-url').value='';status('논문 카드가 추가됐어요.')};
$('#upload').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.type!=='application/pdf'&&!f.name.toLowerCase().endsWith('.pdf')){status('PDF를 선택해 주세요.');return}try{const id=crypto.randomUUID();await storeFile(id,f);papers.push({id,title:f.name,kind:'file'});savePapers();if(signedIn)await uploadPDF(id,f);renderCards();status('PDF 카드가 저장됐어요.')}catch(error){console.error(error);status('PDF 저장에 실패했어요.')}e.target.value=''};
savePapers();renderCards();
function snapshot(){
  const data={papers,wordbook,notes:{},summaries:{}};
  for(let i=0;i<localStorage.length;i++){
    const entry=localStorage.key(i);
    if(entry.startsWith('reader:summary:')){try{data.summaries[entry.slice(15)]=JSON.parse(localStorage.getItem(entry))}catch{}}
    else if(entry.startsWith('reader:')&&!['reader:papers','reader:wordbook','reader:cloud-owner'].includes(entry)){
      try{const value=JSON.parse(localStorage.getItem(entry));if(Array.isArray(value))data.notes[entry.slice(7)]=value}catch{}
    }
  }
  return data;
}
function mergeState(remote,local){
  // shortcut: local values win on conflicts; use per-record revisions when editing from multiple devices.
  const combined={papers:[],wordbook:{...remote.wordbook,...local.wordbook},notes:{...remote.notes},summaries:{...remote.summaries}};
  const cards=new Map([...(remote.papers||[]),...(local.papers||[])].map(p=>[p.id,p]));
  combined.papers=[...cards.values()];
  for(const [id,items] of Object.entries(local.notes||{}))combined.notes[id]=[...new Map([...(remote.notes?.[id]||[]),...items].map(n=>[n.id,n])).values()];
  for(const [id,fields] of Object.entries(local.summaries||{}))combined.summaries[id]={...combined.summaries[id],...fields};
  return combined;
}
function applyState(data){
  papers=data.papers||[first];wordbook=data.wordbook||{};
  localStorage.setItem('reader:papers',JSON.stringify(papers));
  localStorage.setItem('reader:wordbook',JSON.stringify(wordbook));
  for(const [id,items] of Object.entries(data.notes||{}))localStorage.setItem('reader:'+id,JSON.stringify(items));
  for(const [id,fields] of Object.entries(data.summaries||{}))localStorage.setItem('reader:summary:'+id,JSON.stringify(fields));
  renderCards();if(pdf){load();loadSummary();draw()}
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
  const local=owner&&owner!==user.id?{papers:[first],wordbook:{},notes:{},summaries:{}}:snapshot();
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
