const $=selector=>document.querySelector(selector);
const labels={news:'News · 해설기사',scripts:'Scripts · 유튜브',essays:'Essays · 모범 에세이'};
const folders={
  academic:['ACADEMIC FILES','Academic Articles','PDF로 논문을 읽고 질문, 방법, 결과를 기록하세요.'],
  news:['EXPLAINER FILES','News','해설기사를 읽고 네 문장 요약과 개념 해설을 남기세요.'],
  scripts:['SPOKEN FILES','Scripts','유튜브 스크립트에서 표현과 따라할 문장을 모으세요.'],
  essays:['WRITING FILES','Essays','모범 에세이에서 표현을 찾고 내 문장으로 다듬어 보세요.']
};
const saveGuides={
  news:'핵심 원인·변화를 설명하는 개념과 다시 쓸 어휘 조합을 저장해요. 예: drive up energy demand',
  scripts:'들으면 알지만 직접 말할 때 안 나오는 표현 덩어리를 저장해요. 예: get butterflies in my stomach',
  essays:'주장·이유·반론을 더 정확히 쓰게 해 주는 표현을 저장해요. 예: put a strain on household budgets'
};
export function sentenceAround(text,start,end){
  if(!text||start<0)return '';
  if(Intl.Segmenter){
    const segments=new Intl.Segmenter('en',{granularity:'sentence'}).segment(text);
    for(const part of segments)if(part.index<=start&&part.index+part.segment.length>=end){
      const sentence=part.segment.trim();
      if(sentence.length<=500)return sentence;
      break;
    }
  }
  const left=Math.max(0,text.lastIndexOf('\n',start-1)+1),right=text.indexOf('\n',end);
  return text.slice(left,right<0?Math.min(text.length,left+500):right).trim();
}

export function youtubeId(source){
  try{
    const url=new URL(source);
    const host=url.hostname.replace(/^www\./,'').replace(/^m\./,'');
    if(host==='youtu.be')return /^[\w-]{11}$/.test(url.pathname.slice(1))?url.pathname.slice(1):null;
    if(!['youtube.com','youtube-nocookie.com'].includes(host))return null;
    const id=url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/)?.[1];
    return /^[\w-]{11}$/.test(id||'')?id:null;
  }catch{return null}
}

function extractHtml(html){
  const doc=new DOMParser().parseFromString(html,'text/html');
  const title=doc.querySelector('meta[property="og:title"]')?.content||doc.querySelector('h1')?.textContent||doc.title;
  const root=doc.querySelector('article')||doc.querySelector('main')||doc.body;
  if(!root)return null;
  root.querySelectorAll('script,style,nav,footer,header,aside,form,button,svg').forEach(node=>node.remove());
  const blocks=[...root.querySelectorAll('h1,h2,h3,p,blockquote,li')].map(node=>node.textContent.replace(/\s+/g,' ').trim()).filter(text=>text.length>25);
  const body=blocks.join('\n\n');
  return body.length>250?{title:title?.trim(),body}:null;
}

async function fetchArticle(url){
  const request=async(target,options={},timeout=18000)=>{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
    try{return await fetch(target,{...options,signal:controller.signal})}
    finally{clearTimeout(timer)}
  };
  try{
    const response=await request(url,{},4000);
    if(response.ok){const direct=extractHtml(await response.text());if(direct)return direct}
  }catch{}
  const response=await request('https://r.jina.ai/'+url,{headers:{Accept:'application/json'}});
    if(!response.ok)throw Error('article unavailable');
    const data=await response.json();
    const body=(data.data?.content||data.content||'').trim();
    if(body.length<250)throw Error('article body missing');
    return {title:(data.data?.title||data.title||'').trim(),body};
}

export function createMaterialUI({getItems,addItem,saveItems,deleteItem,status,activate,translate,speak}){
  let category='academic',current=null,pending=null,loadingId=0,materialPanel='study';
  const save=()=>{if(!current)return;current.updatedAt=Date.now();saveItems();renderMarks()};
  const input=(label,value,change,tag='textarea')=>{
    const wrapper=document.createElement('label'),caption=document.createElement('span'),field=document.createElement(tag);
    caption.textContent=label;field.value=value||'';field.oninput=()=>change(field.value);
    wrapper.append(caption,field);return wrapper;
  };
  const button=(text,click)=>{const element=document.createElement('button');element.type='button';element.textContent=text;element.onclick=click;return element};

  function setCategory(next){
    category=next;
    $('#library').dataset.category=category;
    $('#archive-home').hidden=true;$('#category-shell').hidden=false;
    $('#category-kicker').textContent=folders[category][0];
    $('#category-heading').textContent=folders[category][1];
    $('#category-description').textContent=folders[category][2];
    for(const tab of document.querySelectorAll('#library-tabs button')){
      const selected=tab.dataset.category===category;
      tab.classList.toggle('active',selected);tab.setAttribute('aria-selected',String(selected));
    }
    $('#add-form').hidden=category!=='academic';
    $('#academic-tools').hidden=category!=='academic';
    $('#material-form').hidden=category==='academic';
    $('#pdf-upload').hidden=category!=='academic';
    $('#material-url-label').hidden=category==='essays';
    $('#material-text-label').hidden=category!=='essays';
    $('#material-url').required=category==='news'||category==='scripts';
    $('#material-text').required=category==='essays';
    $('#material-title-label').firstChild.textContent=category==='essays'?'제목':'제목 (선택)';
    $('#material-title').required=category==='essays';
    $('#material-form-hint').textContent=category==='news'?'기사 링크로 본문을 추출합니다. 열리지 않으면 직접 붙여넣을 수 있어요.':category==='scripts'?'유튜브 링크를 추가한 뒤 스크립트를 직접 붙여넣으세요.':category==='essays'?'모범 에세이 본문을 붙여넣으세요.':'';
    $('#material-url-label').firstChild.textContent=category==='scripts'?'유튜브 링크':'기사 링크';
    $('#material-submit').textContent=category==='news'?'기사 가져오기':'추가하기';
    renderCards();
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      $('#category-shell').animate([{opacity:.55,transform:'translateY(-20px) rotate(-.5deg)'},{opacity:1,transform:'translateY(0) rotate(0)'}],{duration:400,easing:'cubic-bezier(.2,.7,.2,1)'});
    }
  }
  function showArchive(){
    $('#archive-home').hidden=false;$('#category-shell').hidden=true;$('#pdf-upload').hidden=true;
    document.querySelectorAll('#library-tabs button').forEach(tab=>{tab.classList.remove('active');tab.setAttribute('aria-selected','false')});
    status('폴더를 열어 자료를 추가해 보세요.');
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      $('#archive-home').animate([{opacity:.5,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:320,easing:'ease-out'});
    }
  }
  function renderCards(){
    if(category==='academic')return;
    const root=$('#cards');root.replaceChildren();
    for(const item of getItems().filter(value=>value.category===category&&!value.deletedAt)){
      const card=button('',()=>open(item));
      card.className='card material-card';
      const label=document.createElement('small'),title=document.createElement('strong'),detail=document.createElement('span');
      label.textContent=labels[item.category];title.textContent=item.title;
      detail.textContent=item.body?.trim()?item.body.trim().slice(0,130):'본문을 추가해 주세요';
      card.append(label,title,detail);root.append(card);
    }
    if(!root.children.length){
      const empty=document.createElement('p');empty.className='library-empty';
      empty.textContent=category==='news'?'기사 링크를 추가해 보세요.':category==='scripts'?'유튜브 영상을 추가해 보세요.':'모범 에세이를 추가해 보세요.';
      root.append(empty);
    }
  }
  function close(){
    current=null;pending=null;loadingId++;
    $('#material-view').hidden=true;
  }
  function setMaterialPanel(panel){
    materialPanel=panel;
    for(const tab of document.querySelectorAll('#material-record-tabs button')){
      const selected=tab.dataset.materialPanel===panel;
      tab.classList.toggle('active',selected);tab.setAttribute('aria-selected',String(selected));
    }
    $('#news-record').hidden=panel!=='study'||current?.category!=='news';
    $('#study-record').hidden=panel!=='study'||current?.category==='news';
    $('#expression-record').hidden=panel!=='expressions';
  }
  function open(item){
    current=item;pending=null;activate(item);
    $('#material-view').hidden=false;
    $('#material-view').dataset.category=item.category;
    $('#material-heading').textContent=item.title;
    $('#material-kind').textContent=labels[item.category];
    $('#material-source').hidden=!item.url;
    if(item.url)$('#material-source').href=item.url;
    $('#material-selection-actions').hidden=true;
    $('#save-mimic').hidden=item.category!=='scripts';
    const video=$('#material-video');video.replaceChildren();video.hidden=item.category!=='scripts';
    if(item.category==='scripts'&&item.videoId){
      const iframe=document.createElement('iframe');iframe.src='https://www.youtube-nocookie.com/embed/'+item.videoId;
      iframe.title=item.title;iframe.loading='lazy';iframe.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.allowFullscreen=true;video.append(iframe);
    }
    $('#material-save-guide').textContent=saveGuides[item.category]||'';
    $('#material-selection-guide').textContent=saveGuides[item.category]||'';
    setMaterialPanel(item.category==='news'?'study':'expressions');
    $('#expression-heading').textContent=item.category==='essays'?'Essay Expressions':item.category==='news'?'Article Expressions':'Saved Expressions';
    $('#expression-hint').textContent=item.category==='essays'?'본문에서 표현을 선택해 메모와 더 세련된 표현을 남겨보세요.':item.category==='news'?'기사에서 배우고 싶은 단어나 표현을 선택해 저장하세요.':'스크립트에서 표현이나 따라하고 싶은 문장을 선택해 저장하세요.';
    renderBody();renderNotes();
    $('#material-edit-panel').hidden=true;
  }
  function renderBody(){
    if(!current)return;
    const body=$('#material-body'),empty=$('#material-empty');
    body.hidden=!current.body?.trim();empty.hidden=!!current.body?.trim();
    $('#material-empty-message').textContent=current.category==='news'?'기사 본문을 가져오지 못했어요. 원문을 열어 본문을 복사한 뒤 아래의 ‘본문 수정’에 붙여넣어 주세요.':current.category==='scripts'?'스크립트를 붙여넣으면 표현을 선택해 저장할 수 있어요.':'에세이 본문을 붙여넣어 주세요.';
    $('#material-retry').hidden=current.category!=='news';
    renderMarks();
  }
  function renderMarks(){
    if(!current)return;
    const root=$('#material-body'),text=current.body||'',marks=(current.expressions||[])
      .filter(entry=>Number.isInteger(entry.start)&&Number.isInteger(entry.end)&&entry.end>entry.start&&text.slice(entry.start,entry.end)===entry.quote);
    root.replaceChildren();
    const points=[...new Set([0,text.length,...marks.flatMap(entry=>[entry.start,entry.end])])].sort((a,b)=>a-b);
    for(let i=0;i<points.length-1;i++){
      const start=points[i],end=points[i+1],active=marks.filter(entry=>entry.start<=start&&entry.end>=end);
      if(!active.length){root.append(document.createTextNode(text.slice(start,end)));continue}
      const mark=document.createElement('mark');mark.textContent=text.slice(start,end);
      mark.className=active.map(entry=>entry.kind||'expression').join(' ');
      mark.dataset.entryIds=active.map(entry=>entry.id).join(',');
      mark.onclick=()=>document.querySelector('[data-saved-id="'+active[0].id+'"]')?.scrollIntoView({block:'center',behavior:'smooth'});
      root.append(mark);
    }
  }
  function renderNotes(){
    if(!current)return;
    if(current.category==='news')renderNews();
    else renderStudy();
    renderExpressions();
  }
  function renderStudy(){
    $('#study-heading').textContent=current.category==='scripts'?'Speaking Notes':'Writing Notes';
    $('#study-hint').textContent=current.category==='scripts'?'새 표현을 내 이야기로 말해본 내용을 적어보세요.':'내 글에 적용하고 싶은 주장이나 표현을 적어보세요.';
    $('#study-note').value=current.studyNote||'';
  }
  function renderNews(){
    const summary=$('#news-summary');summary.replaceChildren();
    if(Array.isArray(current.summary))current.summary=current.summary.filter(Boolean).join('\n');
    current.summary??='';
    summary.append(input('내 기록',current.summary,value=>{current.summary=value;save()}));
    summary.querySelector('textarea').placeholder='요약, 궁금한 점, 내 생각을 자유롭게 적어보세요.';
    const concepts=$('#news-concepts');concepts.replaceChildren();
    const updateConceptStatus=()=>{
      const completed=(current.concepts||[]).filter(entry=>entry.term?.trim()&&entry.explanation?.trim()).length;
      $('#news-concept-status').textContent=completed?completed+'개 개념 해설 작성됨':'개념 해설을 한 개 이상 작성해 보세요.';
    };
    updateConceptStatus();
    for(const entry of current.concepts||[]){
      const card=document.createElement('div');card.className='material-note';
      card.append(input('개념',entry.term,value=>{entry.term=value;save();updateConceptStatus()},'input'));
      card.append(input('내 해설',entry.explanation,value=>{entry.explanation=value;save();updateConceptStatus()}));
      card.append(button('삭제',()=>{current.concepts=current.concepts.filter(item=>item.id!==entry.id);save();renderNews()}));
      concepts.append(card);
    }
  }
  function renderExpressions(){
    const root=$('#expression-list');root.replaceChildren();
    for(const entry of current.expressions||[]){
      const card=document.createElement('div'),quote=document.createElement('blockquote'),actions=document.createElement('div');
      card.className='material-note';card.dataset.savedId=entry.id;
      quote.textContent=({mimic:'따라할 문장',sentence:'문장',memo:'메모 밑줄',expression:'단어·표현'})[entry.kind]+' · '+entry.quote;
      card.append(quote);
      if(entry.kind!=='memo'){
        card.append(input('한국어 뜻·해석',entry.meaning,value=>{entry.meaning=value;save()}));
        const context=document.createElement('p');context.className='material-context';
        context.textContent=entry.context||sentenceAround(current.body,entry.start,entry.end);
        card.append(context);
      }
      card.append(input('내 메모',entry.memo,value=>{entry.memo=value;save()}));
      if(current.category==='essays'&&entry.kind!=='memo')card.append(input('더 세련된 표현',entry.refined,value=>{entry.refined=value;save()}));
      actions.className='material-note-actions';
      if(entry.kind!=='memo'){
        const listen=button('🔊 듣기',()=>speak(entry.quote));
        listen.title=entry.quote+' 발음 듣기';listen.setAttribute('aria-label',entry.quote+' 발음 듣기');
        actions.append(listen);
      }
      actions.append(button('본문에서 보기',()=>{
        const mark=[...$('#material-body').querySelectorAll('mark')].find(element=>element.dataset.entryIds.split(',').includes(entry.id));
        mark?.scrollIntoView({block:'center',behavior:'smooth'});mark?.focus();
      }));
      actions.append(button('삭제',()=>{current.expressions=current.expressions.filter(item=>item.id!==entry.id);save();renderExpressions()}));
      card.append(actions);root.append(card);
    }
    if(!root.children.length){const hint=document.createElement('p');hint.className='hint';hint.textContent='본문에서 글을 드래그하면 여기에 저장할 수 있어요.';root.append(hint)}
  }
  function selectedText(){
    const selection=window.getSelection();
    if(!selection||selection.isCollapsed||!selection.rangeCount)return null;
    const root=$('#material-body'),range=selection.getRangeAt(0);
    if(!root.contains(range.startContainer)||!root.contains(range.endContainer))return null;
    const from=document.createRange();from.selectNodeContents(root);from.setEnd(range.startContainer,range.startOffset);
    const to=document.createRange();to.selectNodeContents(root);to.setEnd(range.endContainer,range.endOffset);
    const start=from.toString().length,end=to.toString().length;
    const quote=(current?.body||'').slice(start,end);
    return quote.trim()?{start,end,quote}:null;
  }
  function saveSelection(kind){
    if(!current||!pending)return;
    const source=current;
    current.expressions??=[];
    if(current.expressions.some(entry=>entry.start===pending.start&&entry.end===pending.end&&entry.kind===kind)){
      status('이미 저장한 표현이에요.');return;
    }
    const entry={id:crypto.randomUUID(),kind,...pending,context:sentenceAround(current.body,pending.start,pending.end),meaning:'',memo:'',refined:''};
    current.expressions.push(entry);
    pending=null;window.getSelection()?.removeAllRanges();
    $('#material-selection-actions').hidden=true;
    save();renderExpressions();setMaterialPanel('expressions');
    $('#expression-list').lastElementChild?.scrollIntoView({block:'nearest',behavior:'smooth'});
    status(kind==='memo'?'메모 밑줄을 저장했어요.':kind==='mimic'?'따라할 문장을 저장했어요.':'표현을 저장했어요.');
    if(kind!=='memo'&&translate&&entry.quote.length<250&&/[A-Za-z]/.test(entry.quote)){
      translate(entry.quote).then(value=>{
        const item=getItems().find(value=>value.id===source.id),saved=item?.expressions?.find(value=>value.id===entry.id);
        if(!value||!saved||saved.meaning)return;
        saved.meaning=value;item.updatedAt=Date.now();saveItems();
        if(current?.id===item.id)renderExpressions();
      }).catch(console.warn);
    }
  }
  async function retrieve(item){
    if(!item?.url||item.category!=='news')return;
    const request=++loadingId;status('기사 본문을 가져오는 중…');
    try{
      const result=await fetchArticle(item.url);
      if(request!==loadingId)return;
      item.body=result.body;
      if(result.title&&(!item.title||item.title===new URL(item.url).hostname))item.title=result.title;
      item.updatedAt=Date.now();saveItems();
      if(current?.id===item.id){$('#material-heading').textContent=item.title;renderBody()}
      status('기사 본문을 가져왔어요.');
    }catch(error){
      console.warn('Article extraction failed',error);
      if(request!==loadingId)return;
      status('본문을 가져오지 못했어요. 본문 수정에서 직접 붙여넣어 주세요.');
      if(current?.id===item.id)renderBody();
    }
  }
  document.querySelectorAll('#library-tabs button').forEach(tab=>tab.onclick=()=>setCategory(tab.dataset.category));
  document.querySelectorAll('#material-record-tabs button').forEach(tab=>tab.onclick=()=>setMaterialPanel(tab.dataset.materialPanel));
  $('#study-note').oninput=event=>{if(!current)return;current.studyNote=event.target.value;save()};
  $('#archive-back').onclick=showArchive;
  $('#material-form').onsubmit=event=>{
    event.preventDefault();
    const url=$('#material-url').value.trim(),providedTitle=$('#material-title').value.trim(),body=$('#material-text').value.trim();
    if(category==='scripts'&&!youtubeId(url)){status('올바른 유튜브 링크를 넣어 주세요.');return}
    if(category==='news'){try{const parsed=new URL(url);if(!['https:','http:'].includes(parsed.protocol))throw Error()}catch{status('올바른 기사 링크를 넣어 주세요.');return}}
    if(category==='news'&&getItems().some(item=>item.category==='news'&&!item.deletedAt&&item.url===url)){status('이미 추가한 기사예요.');return}
    const item={id:crypto.randomUUID(),category,title:providedTitle||(category==='news'?new URL(url).hostname:'YouTube Script'),url:category==='essays'?'':url,body:category==='essays'?body:'',videoId:category==='scripts'?youtubeId(url):null,summary:'',concepts:category==='news'?[{id:crypto.randomUUID(),term:'',explanation:''}]:[],expressions:[],updatedAt:Date.now()};
    addItem(item);$('#material-form').reset();open(item);
    if(category==='news')retrieve(item);
    else if(category==='scripts'){$('#material-edit-panel').hidden=false;$('#material-edit-text').value='';$('#material-edit-text').focus()}
  };
  $('#material-body').addEventListener('mouseup',()=>{
    if(!current)return;
    pending=selectedText();
    $('#material-selection-actions').hidden=!pending;
    if(pending)$('#material-selection-quote').textContent='“'+pending.quote.slice(0,80)+'”';
  });
  $('#save-expression').onclick=()=>saveSelection('expression');
  $('#save-sentence').onclick=()=>saveSelection('sentence');
  $('#save-note').onclick=()=>saveSelection('memo');
  $('#save-mimic').onclick=()=>saveSelection('mimic');
  $('#add-concept').onclick=()=>{if(!current)return;current.concepts??=[];current.concepts.push({id:crypto.randomUUID(),term:'',explanation:''});save();renderNews();$('#news-concepts').lastElementChild?.querySelector('input')?.focus()};
  $('#material-edit').onclick=()=>{if(!current)return;$('#material-edit-panel').hidden=false;$('#material-edit-text').value=current.body||'';$('#material-edit-text').focus()};
  $('#material-edit-cancel').onclick=()=>$('#material-edit-panel').hidden=true;
  $('#material-edit-save').onclick=()=>{
    if(!current)return;
    current.body=$('#material-edit-text').value.trim();
    for(const entry of current.expressions||[]){
      if(current.body.slice(entry.start,entry.end)!==entry.quote){
        const index=current.body.indexOf(entry.quote);entry.start=index;entry.end=index<0?-1:index+entry.quote.length;
      }
      entry.context=sentenceAround(current.body,entry.start,entry.end);
    }
    save();renderBody();$('#material-edit-panel').hidden=true;status('본문을 저장했어요.');
  };
  $('#material-retry').onclick=()=>retrieve(current);
  $('#material-delete').onclick=()=>{
    if(!current||!confirm('이 자료와 기록을 삭제할까요?'))return;
    const deleted=current;close();deleteItem(deleted.id);activate(null);setCategory(deleted.category);status('자료를 삭제했어요.');
  };
  return {setCategory,showArchive,renderCards,open,close,getCategory:()=>category,openEntry:(item,entry)=>{open(item);setMaterialPanel('expressions');const mark=[...$('#material-body').querySelectorAll('mark')].find(element=>element.dataset.entryIds.split(',').includes(entry.id));mark?.scrollIntoView({block:'center',behavior:'smooth'});document.querySelector('[data-saved-id="'+entry.id+'"]')?.classList.add('selected')},refresh:()=>{if(current){const next=getItems().find(item=>item.id===current.id&&!item.deletedAt);if(next)open(next);else close()}renderCards()}};
}
