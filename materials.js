import {createIeltsQuestionsUI} from './ielts-questions.js?v=20261208-study-flow';
import {passageStudyStatus} from './practice-questions.js?v=20261208-study-flow';
import {miniTasksForCategory} from './mini-task.js?v=20261208-variable-read-mini';
import {locateExpressionImport,studyEntryType,isSingleWord} from './expression-import.js?v=20261208-editable-import';
import {createExpressionImportEditor} from './expression-import-editor.js?v=20261208-editable-import';
import {entryPurposes,PURPOSES,PURPOSE_LABELS,mergePurposeTags} from './purpose-tags.js';
const $=selector=>document.querySelector(selector);
export const evidenceVisible=(entry,group)=>entry.source!=='answer-paste'||!!group?.submitted;
const labels={news:'Passages · 읽기 지문',scripts:'Scripts · 유튜브',essays:'Essays · 모범 에세이'};
const folders={
  academic:['ACADEMIC FILES','Academic Articles','PDF로 논문을 읽고 질문, 방법, 결과를 기록하세요.'],
  news:['READING FILES','Passages','본문을 붙여넣어 지문을 읽고, 필요하면 출처 링크와 문제를 추가하세요.'],
  scripts:['SPOKEN FILES','Scripts','유튜브 스크립트에서 표현과 따라할 문장을 모으세요.'],
  essays:['WRITING FILES','Essays','태스크에서 쓴 글을 첨삭하고, 다른 에세이도 가져와 표현을 공부하세요.']
};
const saveGuides={
  news:'핵심 원인·변화를 설명하는 개념과 다시 쓸 어휘 조합을 저장해요. 예: drive up energy demand',
  scripts:'들으면 알지만 직접 말할 때 안 나오는 표현 덩어리를 저장해요. 예: get butterflies in my stomach',
  essays:'주장·이유·반론을 더 정확히 쓰게 해 주는 표현을 저장해요. 예: put a strain on household budgets'
};
const revisionTypes={spelling:'스펠링 오류',grammar:'문법 오류',context:'맥락 정리'};
const evidenceColors=['#c88a0a','#24815a','#3677c8','#8d58ad','#cf6650'];
const evidenceTypes={mcq:'객관식',tfng:'판단형',headings:'제목 연결',information:'정보 연결',people:'인물·기관 연결',endings:'문장 끝 연결',bank:'보기 상자 빈칸',direct:'직접 입력 빈칸',diagram:'도식 라벨',short:'Short Answer'};
export function revisedEssayText(body,revisions=[]){
  const text=body||'';
  const valid=revisions.filter(entry=>Number.isInteger(entry.start)&&Number.isInteger(entry.end)
    &&entry.start>=0&&entry.end<=text.length&&entry.end>=entry.start
    &&((entry.kind==='insertion'&&entry.start===entry.end)||(entry.kind==='revision'&&entry.end>entry.start&&text.slice(entry.start,entry.end)===entry.quote)));
  const accepted=[];
  for(const entry of [...valid].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))){
    const conflicts=accepted.some(other=>entry.kind==='insertion'
      ?other.kind==='revision'&&other.start<entry.start&&entry.start<other.end
      :other.kind==='insertion'?entry.start<other.start&&other.start<entry.end:entry.start<other.end&&other.start<entry.end);
    if(!conflicts)accepted.push(entry);
  }
  accepted.sort((a,b)=>a.start-b.start||(a.kind===b.kind?(a.createdAt||0)-(b.createdAt||0):a.kind==='insertion'?-1:1));
  let result='',cursor=0;
  for(const entry of accepted){
    if(entry.start<cursor)continue;
    result+=text.slice(cursor,entry.start);
    const replacement=entry.replacement||'';
    if(replacement){
      const next=text[entry.end]||'';
      if(/[\p{L}\p{N}]$/u.test(result)&&/^[\p{L}\p{N}]/u.test(replacement))result+=' ';
      result+=replacement;
      if(/[\p{L}\p{N}]$/u.test(replacement)&&/^[\p{L}\p{N}]/u.test(next))result+=' ';
    }
    cursor=entry.end;
  }
  return (result+text.slice(cursor)).replace(/[ \t]{2,}/g,' ').replace(/[ \t]+([,.!?;:])/g,'$1');
}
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

export function passageParagraphStarts(text){
  const body=String(text||'');
  const starts=[];
  let cursor=0;
  for(const part of body.split(/\r?\n[ \t]*\r?\n/)){
    const start=body.indexOf(part,cursor);
    if(part.trim())starts.push(start+part.search(/\S/));
    cursor=start+part.length;
  }
  return starts;
}

export const spokenTextKey=value=>String(value||'').normalize('NFKC').toLocaleLowerCase('en')
  .replace(/['’‘]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
export const spokenTranscriptMatches=(heard,original)=>!!spokenTextKey(heard)&&spokenTextKey(heard)===spokenTextKey(original);

export const expressionFormKey=value=>String(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('en')
  .replace(/\b(have\/has|have|has|had) (?:a|an) (?=\S)/g,'$1 ');

export function groupExpressionSources(entries){
  const groups=new Map();
  for(const source of entries){
    const form=source.entry.form||source.entry.quote,key=expressionFormKey(form);
    if(!groups.has(key))groups.set(key,{form,sources:[]});
    const group=groups.get(key);
    if(/\b(?:have\/has|have|has|had) (?:a|an) \S/i.test(form)
      && !/\b(?:have\/has|have|has|had) (?:a|an) \S/i.test(group.form))group.form=form;
    group.sources.push(source);
  }
  return [...groups.values()];
}

export function sameFormAtSelection(entry,kind,selection,form){
  const sameKind=kind==='sentence'||kind==='mimic'?['sentence','mimic'].includes(entry.kind):entry.kind===kind;
  return sameKind&&(entry.view||'annotated')===(selection.view||'annotated')&&entry.start===selection.start&&entry.end===selection.end
    &&expressionFormKey(entry.form||entry.quote)===expressionFormKey(form||selection.quote);
}

export function appendExpressionExample(target,context,quote){
  const text=String(context||''),selected=String(quote||'');
  const index=selected?text.toLocaleLowerCase('en').indexOf(selected.toLocaleLowerCase('en')):-1;
  if(index<0){target.textContent=text;return}
  target.append(document.createTextNode(text.slice(0,index)));
  const mark=document.createElement('mark');mark.textContent=text.slice(index,index+selected.length);target.append(mark,document.createTextNode(text.slice(index+selected.length)));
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

export function createMaterialUI({getItems,addItem,saveItems,deleteItem,getMiniTasks=()=>[],openMiniTask=()=>{},onWeeklyEssaySave=()=>{},status,activate,translate,speak,findSaved,openSaved,renderAcademicCards}){
  let category='academic',current=null,pending=null,loadingId=0,materialPanel='study',selectedDuplicate=null,selectedTerm=null,essayView='annotated',lastCleanText='',taskCollectionOpen=false,weeklyCollectionOpen=false;
  let activeRecognition=null,activeSpeechEntry=null;
  const speechDialog=document.createElement('dialog');speechDialog.id='script-speech-dialog';
  speechDialog.innerHTML='<div class="script-speech-head"><h2>영어로 말하고 확인</h2><button type="button" data-close aria-label="연습 닫기">×</button></div><p class="script-speech-guide">마이크를 누르면 영어로 인식해요. 인식된 글을 고친 뒤 원문과 비교할 수 있어요.</p><p class="script-speech-prompt"></p><label for="script-speech-transcript">내가 말한 내용</label><textarea id="script-speech-transcript" placeholder="마이크를 누르거나 영어 문장을 직접 적어보세요"></textarea><p class="script-speech-status" role="status"></p><div class="script-speech-actions"><button type="button" data-mic>🎙️ 영어로 말하기</button><button type="button" data-check>정답 확인</button></div><div class="script-speech-result" hidden><p class="script-speech-feedback"></p><p class="script-speech-answer"></p><button type="button" data-listen>🔊 정답 듣기</button></div>';
  document.body.append(speechDialog);
  const speechTranscript=speechDialog.querySelector('#script-speech-transcript'),speechStatus=speechDialog.querySelector('.script-speech-status'),speechResult=speechDialog.querySelector('.script-speech-result'),speechMic=speechDialog.querySelector('[data-mic]');
  function stopSpeechRecognition(){
    const recognition=activeRecognition;activeRecognition=null;
    if(recognition)recognition.abort();
    speechMic.textContent='🎙️ 영어로 말하기';
  }
  function openSpeechPractice(entry){
    stopSpeechRecognition();activeSpeechEntry=entry;
    speechDialog.querySelector('.script-speech-prompt').textContent=entry.meaning?.trim()||'한국어 뜻이 없어요. 원문을 기억해 영어로 말해 보세요.';
    speechTranscript.value='';speechResult.hidden=true;speechStatus.textContent='';speechDialog.showModal();
  }
  speechMic.onclick=()=>{
    if(activeRecognition){stopSpeechRecognition();speechStatus.textContent='듣기를 멈췄어요.';return}
    const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SpeechRecognition){speechStatus.textContent='이 브라우저는 음성 인식을 지원하지 않아요. 영어로 직접 적어 확인할 수 있어요.';return}
    const recognition=new SpeechRecognition();activeRecognition=recognition;
    recognition.lang='en-US';recognition.continuous=false;recognition.interimResults=false;recognition.maxAlternatives=1;
    recognition.onstart=()=>{if(activeRecognition===recognition){speechMic.textContent='듣는 중… 멈추기';speechStatus.textContent='영어로 말해 보세요.'}};
    recognition.onresult=event=>{
      if(activeRecognition!==recognition)return;
      speechTranscript.value=event.results?.[0]?.[0]?.transcript||'';
      speechResult.hidden=true;speechStatus.textContent='영어로 인식했어요. 내용을 확인하고 정답을 눌러 주세요.';
    };
    recognition.onerror=event=>{
      if(activeRecognition!==recognition)return;
      speechStatus.textContent=({'not-allowed':'마이크 권한을 허용해 주세요.','audio-capture':'마이크를 찾지 못했어요.','no-speech':'목소리가 들리지 않았어요. 다시 시도해 주세요.','network':'음성 인식 연결에 실패했어요. 다시 시도해 주세요.'})[event.error]||'음성 인식에 실패했어요. 다시 시도해 주세요.';
    };
    recognition.onend=()=>{if(activeRecognition===recognition){activeRecognition=null;speechMic.textContent='🎙️ 영어로 말하기'}};
    try{recognition.start()}catch{activeRecognition=null;speechMic.textContent='🎙️ 영어로 말하기';speechStatus.textContent='마이크를 시작하지 못했어요. 다시 시도해 주세요.'}
  };
  speechTranscript.oninput=()=>{speechResult.hidden=true};
  speechDialog.querySelector('[data-check]').onclick=()=>{
    const heard=speechTranscript.value.trim(),original=activeSpeechEntry?.quote||'';
    if(!heard){speechStatus.textContent='먼저 영어로 말하거나 문장을 적어 주세요.';speechTranscript.focus();return}
    speechResult.querySelector('.script-speech-feedback').textContent=spokenTranscriptMatches(heard,original)?'원문과 같아요.':'인식된 글과 원문이 달라요. 비교해 보세요.';
    speechResult.querySelector('.script-speech-answer').textContent='원문: '+original;
    speechResult.hidden=false;speechStatus.textContent='';
  };
  speechDialog.querySelector('[data-listen]').onclick=()=>{if(activeSpeechEntry?.quote)speak(activeSpeechEntry.quote)};
  speechDialog.querySelector('[data-close]').onclick=()=>speechDialog.close();
  speechDialog.addEventListener('close',()=>{stopSpeechRecognition();activeSpeechEntry=null});
  const save=()=>{if(!current)return;current.updatedAt=Date.now();renderDisplayBody();ieltsUI.markSections();renderEvidence();saveItems()};
  const ieltsUI=createIeltsQuestionsUI({getItem:()=>current,save,status,evidenceForItem:renderQuestionEvidence});
  const evidenceRecord=document.createElement('details');evidenceRecord.id='passage-evidence-record';evidenceRecord.hidden=true;
  evidenceRecord.innerHTML='<summary>문제 번호가 없는 이전 근거 <span id="evidence-count">0</span>개</summary><div id="evidence-list"></div>';
  $('#ielts-record').after(evidenceRecord);
  const evidencePicker=document.createElement('div');evidencePicker.id='passage-evidence-picker';evidencePicker.hidden=true;
  evidencePicker.innerHTML='<label for="evidence-number">문제 번호</label><input id="evidence-number" type="number" min="1" step="1" inputmode="numeric" placeholder="예: 3"><span id="evidence-number-hint"></span><button id="evidence-save" type="button">근거 밑줄 저장</button>';
  $('#material-selection-actions').append(evidencePicker);
  const expressionDialog=document.createElement('dialog');expressionDialog.id='expression-form-dialog';
  expressionDialog.innerHTML='<form><h2>표현 저장</h2><p>본문에서 선택한 말은 예문에 남고, 표현 형태는 모음집의 제목이 돼요.</p><label>표현 형태<input name="form" required placeholder="예: A is used to calculate B"></label><label>한국어 뜻<input name="meaning" required placeholder="예: A는 B를 계산하는 데 쓰인다"></label><fieldset class="purpose-editor"><legend>학습 태그</legend><label><input type="checkbox" name="purpose" value="read">to read</label><label><input type="checkbox" name="purpose" value="write">to write</label><label><input type="checkbox" name="purpose" value="speak">to speak</label></fieldset><div class="expression-example"><strong>본문 예문</strong><p></p></div><p class="expression-form-match" hidden></p><div class="expression-form-actions"><button type="button" data-cancel>취소</button><button type="submit">저장</button></div></form>';
  document.body.append(expressionDialog);
  const expressionFormInput=expressionDialog.querySelector('[name="form"]'),expressionMeaningInput=expressionDialog.querySelector('[name="meaning"]');
  let formKind='expression';
  const matchingForm=(key,kind)=>getItems().filter(item=>!item.deletedAt).flatMap(item=>item.expressions||[]).find(entry=>(kind==='word'?studyEntryType(entry)==='words':kind==='expression'?studyEntryType(entry)==='expressions':['sentence','mimic'].includes(entry.kind))&&expressionFormKey(entry.form||entry.quote)===key);
  function openExpressionForm(kind='expression',newForm=false){
    if(!current||!pending)return;
    formKind=kind;
    expressionDialog.style.setProperty('--accent',({news:'#d64141',scripts:'#168c7b',essays:'#d99929'})[current.category]||'#324ddd');
    const sentence=kind==='sentence'||kind==='mimic',word=kind==='word';
    expressionDialog.querySelector('h2').textContent=word?'단어 저장':sentence?'문장 형태 저장':'표현 저장';
    expressionDialog.querySelector('form > p').textContent=word?'본문의 단어는 그대로 하이라이트하고, 입력한 원형 아래에 예문을 모아요.':sentence?'공부할 문장 형태를 적으세요. 본문 문장은 이 형태 아래 예문으로 모여요.':'본문에서 선택한 말은 예문에 남고, 표현 형태는 모음집의 제목이 돼요.';
    expressionFormInput.closest('label').firstChild.textContent=word?'원형':sentence?'문장 형태':'표현 형태';
    expressionFormInput.placeholder=word?'예: car':sentence?'예: Once A is formed, it is difficult to B':'예: A is used to calculate B';
    const sourceText=pending.view==='clean'?revisedEssayText(current.body,current.revisions):current.body;
    expressionFormInput.value=newForm?'':pending.quote.trim();expressionMeaningInput.value='';
    for(const checkbox of expressionDialog.querySelectorAll('[name="purpose"]'))checkbox.checked=!word&&entryPurposes({},current.category,'expressions').includes(checkbox.value);
    expressionDialog.querySelector('.purpose-editor').hidden=word;
    const example=expressionDialog.querySelector('.expression-example p');example.replaceChildren();
    appendExpressionExample(example,sentenceAround(sourceText,pending.start,pending.end),pending.quote);
    updateExpressionMatch();expressionDialog.showModal();expressionFormInput.focus();expressionFormInput.select();
  }
  function updateExpressionMatch(){
    const matched=matchingForm(expressionFormKey(expressionFormInput.value),formKind);
    const hint=expressionDialog.querySelector('.expression-form-match');hint.hidden=!matched;
    hint.textContent=matched?'이미 저장된 형태예요. 같은 위치라면 새 태그만 추가하고, 다른 문장이라면 예문을 추가해요.':'';
    if(matched&&!expressionMeaningInput.value.trim())expressionMeaningInput.value=matched.meaning||'';
  }
  expressionFormInput.addEventListener('input',updateExpressionMatch);
  expressionDialog.querySelector('[data-cancel]').onclick=()=>expressionDialog.close();
  expressionDialog.querySelector('form').onsubmit=event=>{
    event.preventDefault();const form=expressionFormInput.value.trim(),meaning=expressionMeaningInput.value.trim();
    if(!form||!meaning)return;
    if(formKind==='word'&&!isSingleWord(form)){status('원형에는 단어 하나를 적어 주세요.');expressionFormInput.focus();return}
    const purposes=[...expressionDialog.querySelectorAll('[name="purpose"]:checked')].map(input=>input.value);
    if(saveSelection(formKind,{form,meaning,purposes}))expressionDialog.close();
  };
  const mixedImportDialog=$('#expression-import');
  const mixedImportEditor=createExpressionImportEditor({dialog:mixedImportDialog,textarea:$('#expression-import-paste'),preview:$('#expression-import-preview'),saveButton:$('#expression-import-save'),resolve:rows=>{
    const view=current?.category==='essays'&&current.essayOrigin==='mine'&&essayView==='clean'?'clean':'annotated';
    const source=view==='clean'?revisedEssayText(current?.body,current?.revisions):current?.body||'';
    const matched=locateExpressionImport(rows,source,view,current?.expressions||[]);
    const notices=[...matched.skipped,...matched.located.filter(row=>row.occurrences>1).map(row=>({line:row.line,reason:`본문에 ${row.occurrences}곳 있어 첫 등장만 표시해요.`}))];
    return {rows:matched.located,errors:matched.errors,notices};
  }});
  $('#expression-import-close').onclick=()=>mixedImportDialog.close();
  $('#expression-import-save').onclick=()=>{
    const result=mixedImportEditor.getResult();if(!result)return;
    const rows=result.rows;
    current.expressions??=[];
    let added=0,tagged=0;
    for(const row of rows){
      if(row.duplicate){
        if(row.kind!=='word'){
          const merged=mergePurposeTags(entryPurposes(row.duplicate,current.category,'expressions'),row.purposes??entryPurposes({},current.category,'expressions'));
          if(merged.length>entryPurposes(row.duplicate,current.category,'expressions').length){row.duplicate.purposes=merged;tagged++}
        }
        continue;
      }
      current.expressions.push({id:crypto.randomUUID(),kind:row.kind,studyType:row.kind,quote:row.quote,start:row.start,end:row.end,view:row.view,context:row.context,form:row.form,meaning:row.meaning,...(row.kind==='word'?{}:{purposes:row.purposes??entryPurposes({},current.category,'expressions')}),memo:'',refined:'',createdAt:Date.now()});added++;
    }
    mixedImportDialog.close();mixedImportEditor.reset();
    if(added||tagged)save();renderExpressions();status(`${added}개 저장 · 기존 카드 ${tagged}개에 태그 추가`);
  };
  $('#expression-import-open').onclick=()=>{
    if(!current)return;
    mixedImportEditor.reset();
    mixedImportDialog.showModal();$('#expression-import-paste').focus();
  };
  const expressionChoices=document.createElement('dialog');expressionChoices.id='expression-choices-dialog';document.body.append(expressionChoices);
  function openExpressionChoices(entries){
    const saved=entries.filter(entry=>entry.kind!=='revision');
    if(saved.length===1){openExpression(saved[0].id);return}
    if(!saved.length)return;
    expressionChoices.replaceChildren();
    const heading=document.createElement('h2');heading.textContent='이 부분에 저장한 형태';expressionChoices.append(heading);
    for(const entry of saved)expressionChoices.append(button(entry.form||entry.quote,()=>{expressionChoices.close();openExpression(entry.id)}));
    expressionChoices.append(button('닫기',()=>expressionChoices.close()));expressionChoices.showModal();
  }
  const evidenceGroups=()=>current?.questionGroups||[];
  const findQuestion=number=>{
    if(!Number.isInteger(number)||number<1)return null;
    for(const group of evidenceGroups())for(const item of group.items||[]){
      const first=Number(item.number),last=Number(item.numberEnd)||first;
      if(number>=first&&number<=last)return {group,item,number};
    }
    return null;
  };
  const resolveEvidenceQuestion=entry=>{
    if(entry.questionId){
      for(const group of evidenceGroups())for(const item of group.items||[])
        if(item.id===entry.questionId)return {group,item,number:Number(item.number)+(entry.questionOffset||0)};
      return null;
    }
    if(!entry.questionNumber&&entry.groupId){
      const group=evidenceGroups().find(value=>value.id===entry.groupId),item=group?.items?.[0];
      if(group?.items?.length===1&&item&&!item.numberEnd)return {group,item,number:Number(item.number)};
    }
    return findQuestion(Number(entry.questionNumber));
  };
  const evidenceColor=id=>{const index=evidenceGroups().findIndex(group=>group.id===id);return index<0?'#787d87':evidenceColors[index%evidenceColors.length]};
  const evidenceLabel=entry=>{const found=resolveEvidenceQuestion(entry);return found?`${found.number}번 · ${evidenceTypes[found.group.type]||found.group.type}`:'번호 미지정'};
  const evidenceFaded=entry=>{const group=resolveEvidenceQuestion(entry)?.group;return !!(group?.everGraded||group?.submitted)&&entry.phase!=='corrected'};
  const visibleEvidence=entry=>evidenceVisible(entry,resolveEvidenceQuestion(entry)?.group);
  const evidenceInk=entry=>evidenceColor(resolveEvidenceQuestion(entry)?.group.id||entry.groupId)+(evidenceFaded(entry)?'66':'');
  const input=(label,value,change,tag='textarea')=>{
    const wrapper=document.createElement('label'),caption=document.createElement('span'),field=document.createElement(tag);
    caption.textContent=label;field.value=value||'';field.oninput=()=>change(field.value,field);
    wrapper.append(caption,field);return wrapper;
  };
  const button=(text,click)=>{const element=document.createElement('button');element.type='button';element.textContent=text;element.onclick=click;return element};
  const wordCount=text=>`단어 수 ${text.trim()?text.trim().split(/\s+/).length:0}개`;
  function updateEssayCounts(){
    $('#essay-draft-count').textContent=wordCount($('#material-text').value);
    $('#essay-edit-count').textContent=wordCount($('#material-edit-text').value);
    $('#essay-read-count').textContent=wordCount(essayView==='clean'&&current?.category==='essays'&&current?.essayOrigin==='mine'?revisedEssayText(current.body,current.revisions):current?.body||'');
  }
  function setEssayView(view){
    essayView=view;
    $('#material-view').dataset.essayView=view;
    for(const button of document.querySelectorAll('#essay-view-toggle button'))button.setAttribute('aria-pressed',String(button.dataset.essayView===view));
    $('#save-revision').hidden=view==='clean'||current?.category!=='essays'||current?.essayOrigin!=='mine';
    pending=null;window.getSelection()?.removeAllRanges();$('#material-selection-actions').hidden=true;
    renderDisplayBody();
  }
  function updateEssayForm(origin){
    $('#library').dataset.essayOrigin=origin;
    $('#material-text-label').firstChild.textContent=origin==='mine'?'내 에세이 본문':'가져온 에세이 본문';
    $('#material-text').placeholder=origin==='mine'?'여기에서 내 에세이를 작성해 보세요.':'다른 에세이의 본문을 붙여넣으세요.';
    $('#material-form-hint').textContent=origin==='mine'?'내 글은 언제든 제목·본문 수정에서 이어 쓸 수 있어요.':'다른 에세이의 본문을 붙여넣어 저장하세요.';
    $('#essay-draft-count').hidden=origin!=='mine';updateEssayCounts();
  }

  function setCategoryView(view){
    $('#category-shell').dataset.view=view;
    document.querySelectorAll('#category-actions button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.categoryView===view)));
  }
  function setCategory(next,view='list'){
    taskCollectionOpen=false;weeklyCollectionOpen=false;
    category=next;
    $('#library').dataset.category=category;
    $('#archive-home').hidden=true;$('#category-shell').hidden=false;
    $('#category-kicker').textContent=folders[category][0];
    $('#category-heading').textContent=folders[category][1];
    $('#category-description').textContent=folders[category][2];
    for(const tab of document.querySelectorAll('#library-tabs .archive-folder-main')){
      const selected=tab.dataset.category===category;
      tab.classList.toggle('active',selected);tab.setAttribute('aria-selected',String(selected));
    }
    $('#add-form').hidden=category!=='academic';
    $('#academic-tools').hidden=category!=='academic';
    $('#material-form').hidden=category==='academic';
    $('#pdf-upload').hidden=category!=='academic';
    $('#material-url-label').hidden=category==='essays';
    $('#material-text-label').hidden=!['news','essays'].includes(category);
    $('#essay-source-choice').hidden=true;
    $('#material-url').required=category==='scripts';
    $('#material-text').required=category==='news'||category==='essays';
    $('#material-title-label').firstChild.textContent=category==='essays'?'제목':'제목 (선택)';
    $('#material-title').required=category==='essays';
    $('#material-form-hint').textContent=category==='news'?'지문 본문을 먼저 붙여넣으세요. 출처 링크는 선택 사항이며 저장한 뒤에도 추가할 수 있어요.':category==='scripts'?'유튜브 링크를 추가한 뒤 스크립트를 직접 붙여넣으세요.':'';
    if(category==='essays')updateEssayForm(document.querySelector('input[name="essay-origin"]:checked')?.value||'reference');
    $('#material-url-label').firstChild.textContent=category==='scripts'?'유튜브 링크':'출처 링크 (선택, 나중에 추가 가능)';
    if(category==='news'){$('#material-text-label').firstChild.textContent='지문 본문';$('#material-text').placeholder='읽을 지문을 여기에 붙여넣으세요.'}
    $('#material-submit').textContent=category==='news'?'지문 추가하기':'추가하기';
    setCategoryView(view);
    if(category==='academic')renderAcademicCards();else renderCards();
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      $('#category-shell').animate([{opacity:.55,transform:'translateY(-20px) rotate(-.5deg)'},{opacity:1,transform:'translateY(0) rotate(0)'}],{duration:400,easing:'cubic-bezier(.2,.7,.2,1)'});
    }
  }
  function showArchive(){
    $('#archive-home').hidden=false;$('#category-shell').hidden=true;$('#pdf-upload').hidden=true;
    closeArchiveMenus();
    document.querySelectorAll('#library-tabs .archive-folder-main').forEach(tab=>{tab.classList.remove('active');tab.setAttribute('aria-selected','false')});
    status('폴더를 열어 자료를 추가해 보세요.');
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      $('#archive-home').animate([{opacity:.5,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:320,easing:'ease-out'});
    }
  }
  function renderCards(){
    if(category==='academic')return;
    const root=$('#cards');root.replaceChildren();
    const taskPurpose=category==='news'?'read':category==='essays'?'write':null;
    const taskTitle=category==='news'?'문제 지문 컬렉션':'연습 에세이들';
    const weeklyItems=category==='news'?getItems().filter(item=>item.category==='news'&&!item.deletedAt&&item.id?.startsWith('weekly-reading:')):[];
    if(weeklyCollectionOpen&&category==='news'){
      const back=button('← Passages 목록',()=>{weeklyCollectionOpen=false;renderCards()});back.className='material-collection-back';root.append(back);
      for(const item of weeklyItems){
        const card=document.createElement('div'),title=button('',()=>openQuestions(item,passageStudyStatus(item).mode)),name=document.createElement('strong'),detail=document.createElement('span'),state=passageStudyStatus(item);
        card.className='card material-card';title.className='material-card-main';name.textContent=item.title;detail.className='material-card-status';detail.textContent=state.label;title.append(name,detail);card.append(title,button(state.action,()=>openQuestions(item,state.mode)));card.lastChild.className='material-card-action';root.append(card);
      }
      if(!weeklyItems.length){const empty=document.createElement('p');empty.className='library-empty';empty.textContent='저장한 주간 읽기 태스크가 없어요.';root.append(empty)}
      return;
    }
    if(taskCollectionOpen&&taskPurpose){
      const back=button('← '+folders[category][1]+' 목록',()=>{taskCollectionOpen=false;renderCards()});
      back.className='material-collection-back';root.append(back);
      const tasks=miniTasksForCategory(getMiniTasks(),category);
      for(const task of tasks){
        const card=document.createElement('div'),title=button('',()=>openMiniTask(task)),name=document.createElement('strong'),detail=document.createElement('span');
        card.className='card material-card';title.className='material-card-main';name.textContent=task.title;
        detail.className='material-card-status';detail.textContent=(taskPurpose==='read'?`${task.questions?.length||0}문제`:'문단 영작')+` · 완료 ${task.attempts?.length||0}회`;
        title.append(name,detail);card.append(title,button('풀기',()=>openMiniTask(task)));
        card.lastChild.className='material-card-action';card.style.setProperty('--stack-order',root.children.length);root.append(card);
      }
      if(!tasks.length){const empty=document.createElement('p');empty.className='library-empty';empty.textContent='아직 저장한 연습 문제가 없어요. Practice에서 만들어 붙여넣으면 여기에 모입니다.';root.append(empty)}
      return;
    }
    if(taskPurpose){
      const tasks=miniTasksForCategory(getMiniTasks(),category);
      const collection=document.createElement('div'),open=button('',()=>{taskCollectionOpen=true;renderCards()}),name=document.createElement('strong'),detail=document.createElement('span');
      collection.className='card material-card material-task-folder';open.className='material-card-main';name.textContent='📁 '+taskTitle;
      detail.className='material-card-status';detail.textContent=`저장된 연습 문제 ${tasks.length}개`;
      open.append(name,detail);collection.append(open);collection.style.setProperty('--stack-order',root.children.length);root.append(collection);
    }
    if(category==='news'){
      const collection=document.createElement('div'),open=button('',()=>{weeklyCollectionOpen=true;renderCards()}),name=document.createElement('strong'),detail=document.createElement('span');
      collection.className='card material-card material-task-folder';open.className='material-card-main';name.textContent='📁 주간 태스크 지문';detail.className='material-card-status';detail.textContent=`저장된 지문 ${weeklyItems.length}개`;open.append(name,detail);collection.append(open);collection.style.setProperty('--stack-order',root.children.length);root.append(collection);
    }
    for(const item of getItems().filter(value=>value.category===category&&!value.deletedAt&&!(category==='news'&&value.id?.startsWith('weekly-reading:')))){
      const card=document.createElement('div');
      card.className='card material-card';
      const title=button('',()=>open(item));title.className='material-card-main';
      const name=document.createElement('strong');name.textContent=item.title;title.append(name);
      card.append(title);
      if(item.category==='news'){
        const state=passageStudyStatus(item),badge=document.createElement('span'),action=button(state.action,()=>openQuestions(item,state.mode));
        badge.className='material-card-status';badge.textContent=state.label;action.className='material-card-action';
        title.append(badge);card.append(action);
      }
      card.style.setProperty('--stack-order',root.children.length);root.append(card);
    }
    if(root.children.length===(taskPurpose?1:0)+(category==='news'?1:0)){
      const empty=document.createElement('p');empty.className='library-empty';
      empty.textContent=category==='news'?'지문 본문을 붙여넣어 추가해 보세요.':category==='scripts'?'유튜브 영상을 추가해 보세요.':'태스크에서 쓴 에세이를 첨삭하거나 다른 에세이를 가져와 보세요.';
      root.append(empty);
    }
  }
  function close(){
    if(speechDialog.open)speechDialog.close();
    current=null;pending=null;selectedDuplicate=null;selectedTerm=null;loadingId++;
    if(expressionDialog.open)expressionDialog.close();
    if(expressionChoices.open)expressionChoices.close();
    $('#material-view').hidden=true;
  }
  function setMaterialPanel(panel){
    materialPanel=panel;
    $('#material-save-guide').hidden=panel==='ielts';
    $('#material-save-guide').textContent=panel==='revisions'?'스펠링·문법·맥락 정리를 골라 첨삭하세요. 색과 이름이 본문과 기록에 함께 표시돼요.':saveGuides[current?.category]||'';
    for(const tab of document.querySelectorAll('#material-record-tabs button')){
      const selected=tab.dataset.materialPanel===panel;
      tab.classList.toggle('active',selected);tab.setAttribute('aria-selected',String(selected));
    }
    $('#news-record').hidden=panel!=='study'||current?.category!=='news';
    $('#ielts-record').hidden=panel!=='ielts'||current?.category!=='news';
    evidenceRecord.hidden=panel!=='ielts'||current?.category!=='news'||!(current?.evidenceMarks||[]).some(entry=>visibleEvidence(entry)&&!resolveEvidenceQuestion(entry));
    $('#study-record').hidden=panel!=='study'||current?.category==='news';
    $('#expression-record').hidden=panel!=='expressions';
    $('#revision-record').hidden=panel!=='revisions';
  }
  function open(item){
    if(speechDialog.open)speechDialog.close();
    if(expressionDialog.open)expressionDialog.close();
    if(expressionChoices.open)expressionChoices.close();
    current=item;category=item.category;$('#library').dataset.category=category;
    ieltsUI.reset();
    lastCleanText=item.category==='essays'&&item.essayOrigin==='mine'?revisedEssayText(item.body,item.revisions):'';
    pending=null;selectedDuplicate=null;selectedTerm=null;activate(item);
    $('#material-view').hidden=false;
    essayView='annotated';$('#material-view').dataset.essayView=essayView;
    for(const button of document.querySelectorAll('#essay-view-toggle button'))button.setAttribute('aria-pressed',String(button.dataset.essayView===essayView));
    $('#material-view').dataset.category=item.category;
    const hasQuestions=item.category==='news'&&passageStudyStatus(item).total>0;
    $('#material-view').dataset.newsView=hasQuestions?'questions':'passage';
    for(const control of document.querySelectorAll('#news-mobile-switch button'))control.setAttribute('aria-pressed',String(control.dataset.newsView===(hasQuestions?'questions':'passage')));
    $('#ielts-tab').hidden=item.category!=='news';
    $('#material-view').dataset.essayOrigin=item.essayOrigin||'reference';
    $('#material-heading').textContent=item.title;
    $('#material-kind').textContent=item.category==='essays'?(item.essayOrigin==='mine'?'Essays · 내가 작성':'Essays · 가져온 에세이'):labels[item.category];
    $('#material-edit').textContent=item.category==='news'?'제목·본문·출처 수정':'제목·본문 수정';
    $('#material-source').hidden=!item.url;
    if(item.url)$('#material-source').href=item.url;
    $('#material-selection-actions').hidden=true;
    evidencePicker.hidden=true;
    $('#save-note').textContent=item.category==='news'?'근거 밑줄':'메모 밑줄';
    $('#save-mimic').hidden=item.category!=='scripts';
    const ownEssay=item.category==='essays'&&item.essayOrigin==='mine';
    $('#essay-view-toggle').hidden=!ownEssay;
    $('#save-revision').hidden=!ownEssay;
    $('#revision-tab').hidden=!ownEssay;
    $('#essay-read-count').hidden=!ownEssay;
    const video=$('#material-video');video.replaceChildren();video.hidden=item.category!=='scripts';
    if(item.category==='scripts'&&item.videoId){
      const iframe=document.createElement('iframe');iframe.src='https://www.youtube-nocookie.com/embed/'+item.videoId;
      iframe.title=item.title;iframe.loading='lazy';iframe.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.allowFullscreen=true;video.append(iframe);
    }
    $('#material-save-guide').textContent=saveGuides[item.category]||'';
    $('#material-selection-guide').textContent=saveGuides[item.category]||'';
    setMaterialPanel(item.category==='news'?(hasQuestions?'ielts':'study'):'expressions');
    $('#expression-heading').textContent=item.category==='essays'?'Essay Expressions':item.category==='news'?'Passage Expressions':'Saved Expressions';
    $('#expression-hint').textContent=item.category==='essays'?'본문에서 표현을 선택해 메모와 더 세련된 표현을 남겨보세요.':item.category==='news'?'지문에서 배우고 싶은 단어나 표현을 선택해 저장하세요.':'스크립트에서 표현이나 따라하고 싶은 문장을 선택해 저장하세요.';
    renderBody();renderNotes();updateEssayCounts();
    $('#material-edit-panel').hidden=true;
    if(item.category==='essays'&&item.sourceTaskId&&(item.weeklyDraft!=null||!item.body?.trim()))showEditPanel('body');
  }
  function renderBody(){
    if(!current)return;
    const body=$('#material-body'),empty=$('#material-empty');
    body.hidden=!current.body?.trim();empty.hidden=!!current.body?.trim();
    $('#material-empty-message').textContent=current.category==='news'?'본문이 비어 있어요. 아래의 ‘제목·본문 수정’에서 지문을 붙여넣어 주세요.':current.category==='scripts'?'스크립트를 붙여넣으면 표현을 선택해 저장할 수 있어요.':'에세이 본문을 붙여넣어 주세요.';
    $('#material-retry').hidden=current.category!=='news';
    renderDisplayBody();ieltsUI.markSections();
  }
  function renderDisplayBody(){
    if(!current)return;
    const ownEssay=current.category==='essays'&&current.essayOrigin==='mine';
    const cleanText=ownEssay?revisedEssayText(current.body,current.revisions):'';
    if(ownEssay){
      if(cleanText!==lastCleanText){
        for(const entry of current.expressions||[]){
          if(entry.view!=='clean'||!entry.quote||cleanText.slice(entry.start,entry.end)===entry.quote)continue;
          let match=cleanText.indexOf(entry.quote),nearest=-1;
          while(match>=0){if(nearest<0||Math.abs(match-entry.start)<Math.abs(nearest-entry.start))nearest=match;match=cleanText.indexOf(entry.quote,match+1)}
          if(nearest>=0){entry.start=nearest;entry.end=nearest+entry.quote.length;entry.context=sentenceAround(cleanText,entry.start,entry.end)}
        }
        lastCleanText=cleanText;
      }
    }
    if(essayView==='clean'&&ownEssay)renderCleanBody(cleanText);
    else renderMarks();
    updateEssayCounts();
  }
  function renderCleanBody(text){
    const root=$('#material-body'),marks=(current.expressions||[]).filter(entry=>entry.view==='clean'
      &&Number.isInteger(entry.start)&&Number.isInteger(entry.end)&&entry.end>entry.start&&text.slice(entry.start,entry.end)===entry.quote);
    root.replaceChildren();
    const points=[...new Set([0,text.length,...marks.flatMap(entry=>[entry.start,entry.end])])].sort((a,b)=>a-b);
    for(let i=0;i<points.length-1;i++){
      const start=points[i],end=points[i+1],active=marks.filter(entry=>entry.start<=start&&entry.end>=end);
      if(!active.length){root.append(document.createTextNode(text.slice(start,end)));continue}
      const mark=document.createElement('mark');mark.textContent=text.slice(start,end);
      mark.className=active.map(entry=>entry.kind||'expression').join(' ');
      mark.dataset.entryIds=active.map(entry=>entry.id).join(',');
      mark.onclick=()=>openExpressionChoices(active);
      root.append(mark);
    }
  }
  function showEditPanel(focus='title'){
    if(!current)return;
    $('#material-edit-title').value=current.title||'';
    $('#material-edit-url-wrap').hidden=current.category!=='news';
    $('#material-edit-url').value=current.category==='news'?current.url||'':'';
    $('#material-edit-essay-origin-wrap').hidden=current.category!=='essays';
    $('#material-edit-essay-origin').value=current.essayOrigin||'reference';
    $('#material-edit-text').value=current.weeklyDraft??current.body??'';
    $('#material-edit-panel').hidden=false;
    $('#essay-edit-count').hidden=current.category!=='essays'||$('#material-edit-essay-origin').value!=='mine';updateEssayCounts();
    $(focus==='body'?'#material-edit-text':'#material-edit-title').focus();
  }
  function renderMarks(){
    if(!current)return;
    const root=$('#material-body'),text=current.body||'',revisions=current.category==='essays'&&current.essayOrigin==='mine'?(current.revisions||[]):[],marks=[...(current.expressions||[]).filter(entry=>entry.view!=='clean'),...revisions]
      .filter(entry=>Number.isInteger(entry.start)&&Number.isInteger(entry.end)&&entry.end>entry.start&&text.slice(entry.start,entry.end)===entry.quote);
    const evidence=current.category==='news'?(current.evidenceMarks||[]).filter(entry=>visibleEvidence(entry)&&Number.isInteger(entry.start)&&Number.isInteger(entry.end)&&entry.end>entry.start&&text.slice(entry.start,entry.end)===entry.quote):[];
    const paragraphNumbers=new Map((current.category==='news'?passageParagraphStarts(text):[]).map((start,index)=>[start,index+1]));
    root.replaceChildren();
    const insertions=revisions.filter(entry=>entry.kind==='insertion'&&Number.isInteger(entry.start)&&entry.start>=0&&entry.start<=text.length);
    const points=[...new Set([0,text.length,...paragraphNumbers.keys(),...marks.flatMap(entry=>[entry.start,entry.end]),...evidence.flatMap(entry=>[entry.start,entry.end]),...insertions.map(entry=>entry.start)])].sort((a,b)=>a-b);
    const addition=entry=>{
      const span=document.createElement('span');span.className='essay-addition';
      span.dataset.revisionId=entry.id;span.dataset.addition=entry.replacement||'';
      span.dataset.revisionType=entry.revisionType||'other';
      span.dataset.empty=String(!entry.replacement);span.setAttribute('role','button');span.tabIndex=0;
      span.setAttribute('aria-label',entry.replacement?`추가한 내용 ${entry.replacement} 첨삭 열기`:'빠진 말 첨삭 열기');
      span.onclick=()=>openRevision(entry.id);
      span.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openRevision(entry.id)}};
      root.append(span);
    };
    for(let i=0;i<points.length-1;i++){
      const start=points[i],end=points[i+1],active=marks.filter(entry=>entry.start<=start&&entry.end>=end);
      if(paragraphNumbers.has(start)){
        const number=document.createElement('span');number.className='passage-paragraph-number';
        number.dataset.number=String(paragraphNumbers.get(start));number.setAttribute('aria-label',`${paragraphNumbers.get(start)}번 문단`);
        root.append(number);
      }
      const underlines=evidence.filter(entry=>entry.start<=start&&entry.end>=end).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0));
      for(const entry of insertions.filter(entry=>entry.start===start))addition(entry);
      let content=document.createTextNode(text.slice(start,end));
      if(underlines.length){
        const underline=document.createElement('span');underline.className='evidence-underline';
        underline.dataset.evidenceIds=underlines.map(entry=>entry.id).join(',');
        const starting=underlines.filter(entry=>entry.start===start);
        underline.dataset.evidenceNumbers=[...new Set(starting.map(entry=>resolveEvidenceQuestion(entry)?.number).filter(Number.isInteger))].sort((a,b)=>a-b).map(number=>number+'.').join(' ');
        underline.style.setProperty('--evidence-number-color',evidenceColor(starting[0]?.groupId||underlines[0].groupId));
        underline.style.paddingBottom=`${underlines.length*5+2}px`;
        underline.style.lineHeight=`${1.85+underlines.length*.25}`;
        underline.style.backgroundImage=underlines.map((entry,index)=>{
          const bottom=2+(underlines.length-1-index)*5,color=evidenceInk(entry);
          return `linear-gradient(to bottom, transparent calc(100% - ${bottom+2}px), ${color} calc(100% - ${bottom+2}px), ${color} calc(100% - ${bottom}px), transparent calc(100% - ${bottom}px))`;
        }).join(',');
        underline.title=underlines.map(entry=>evidenceLabel(entry)).join(' · ')+' · 근거 밑줄';
        underline.onclick=event=>{event.stopPropagation();openEvidence(underlines.at(-1).id)};
        underline.append(content);content=underline;
      }
      if(active.length){
        const mark=document.createElement('mark');mark.append(content);
        mark.className=active.map(entry=>entry.kind||'expression').join(' ');
        mark.dataset.entryIds=active.map(entry=>entry.id).join(',');
        mark.dataset.revisionType=active.find(entry=>entry.kind==='revision')?.revisionType||'other';
        mark.onclick=()=>{const revision=active.find(entry=>entry.kind==='revision');if(revision)openRevision(revision.id);else openExpressionChoices(active)};
        root.append(mark);
      }else root.append(content);
      for(const entry of revisions.filter(entry=>entry.kind==='revision'&&entry.end===end&&entry.replacement&&marks.includes(entry)))addition(entry);
    }
    for(const entry of insertions.filter(entry=>entry.start===text.length))addition(entry);
  }
  function renderNotes(){
    if(!current)return;
    if(current.category==='news')renderNews();
    else renderStudy();
    renderExpressions();
    renderRevisions();
    renderEvidence();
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
    ieltsUI.render();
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
  function jumpToEvidence(entry){
    const marker=[...$('#material-body').querySelectorAll('[data-evidence-ids]')].find(node=>node.dataset.evidenceIds.split(',').includes(entry.id));
    if(matchMedia('(max-width:850px)').matches){
      $('#material-view').dataset.newsView='passage';
      for(const control of document.querySelectorAll('#news-mobile-switch button'))control.setAttribute('aria-pressed',String(control.dataset.newsView==='passage'));
    }
    marker?.scrollIntoView({block:'center',behavior:'smooth'});
  }
  function updateEvidenceNumber(entry,value){
    const found=findQuestion(Number(value));
    if(!found){status('등록된 문제 번호를 입력해 주세요.');return false}
    entry.questionNumber=found.number;entry.questionId=found.item.id;
    entry.questionOffset=found.number-Number(found.item.number);entry.groupId=found.group.id;
    save();ieltsUI.render();return true;
  }
  function evidenceRow(entry){
    const row=document.createElement('div'),quote=button(entry.quote.replace(/\s+/g,' ').trim(),()=>{}),detail=document.createElement('div');
    row.className='question-evidence';row.dataset.evidenceId=entry.id;row.style.setProperty('--evidence-color',evidenceColor(resolveEvidenceQuestion(entry)?.group.id||entry.groupId));
    row.dataset.faded=String(evidenceFaded(entry));
    quote.className='question-evidence-quote';quote.title='클릭하면 본문으로 이동 · 더블클릭하면 상세 풀이';
    let clickTimer;
    quote.onclick=()=>{clearTimeout(clickTimer);clickTimer=setTimeout(()=>jumpToEvidence(entry),450)};
    quote.ondblclick=()=>{clearTimeout(clickTimer);detail.hidden=!detail.hidden;if(!detail.hidden)detail.querySelector('textarea')?.focus()};
    const edit=button('✎',()=>{detail.hidden=!detail.hidden;if(!detail.hidden)detail.querySelector('textarea')?.focus()});
    edit.className='question-evidence-edit';edit.title='상세 풀이 열기';edit.setAttribute('aria-label','근거 상세 풀이 열기');
    row.append(quote,edit);
    detail.className='question-evidence-detail';detail.hidden=true;
    const numberLabel=document.createElement('label'),numberInput=document.createElement('input');
    numberLabel.textContent='문제 번호';numberInput.type='number';numberInput.min='1';numberInput.value=resolveEvidenceQuestion(entry)?.number||entry.questionNumber||'';
    numberInput.setAttribute('aria-label','근거 문제 번호 변경');numberInput.onchange=()=>{if(!updateEvidenceNumber(entry,numberInput.value))numberInput.value=resolveEvidenceQuestion(entry)?.number||''};
    numberLabel.append(numberInput);detail.append(numberLabel);
    const noteLabel=document.createElement('label'),note=document.createElement('textarea');noteLabel.textContent='상세 풀이';
    note.value=entry.memo||'';note.placeholder='이 문장이 답의 근거인 이유를 적어보세요.';
    note.oninput=()=>{entry.memo=note.value;current.updatedAt=Date.now();saveItems()};noteLabel.append(note);detail.append(noteLabel);
    detail.append(button('밑줄 삭제',()=>{current.evidenceMarks=current.evidenceMarks.filter(value=>value.id!==entry.id);save();ieltsUI.render()}));
    row.append(detail);return row;
  }
  function renderQuestionEvidence(group,item){
    const entries=(current?.evidenceMarks||[]).filter(entry=>visibleEvidence(entry)&&resolveEvidenceQuestion(entry)?.item.id===item.id);
    if(!entries.length)return null;
    const list=document.createElement('div');list.className='question-evidence-list';list.dataset.questionId=item.id;
    for(const entry of entries)list.append(evidenceRow(entry));
    return list;
  }
  function renderEvidence(){
    if(!current||current.category!=='news')return;
    const unresolved=(current.evidenceMarks||[]).filter(entry=>visibleEvidence(entry)&&!resolveEvidenceQuestion(entry)),root=$('#evidence-list');
    $('#evidence-count').textContent=unresolved.length;root.replaceChildren();
    evidenceRecord.hidden=materialPanel!=='ielts'||!unresolved.length;
    for(const entry of unresolved)root.append(evidenceRow(entry));
  }
  function openEvidence(id){
    const entry=(current?.evidenceMarks||[]).find(value=>value.id===id),found=entry&&resolveEvidenceQuestion(entry);
    setMaterialPanel('ielts');
    $('#material-view').dataset.newsView='questions';
    for(const control of document.querySelectorAll('#news-mobile-switch button'))control.setAttribute('aria-pressed',String(control.dataset.newsView==='questions'));
    if(found)ieltsUI.focusQuestion(found.item.id);
    else{evidenceRecord.open=true;evidenceRecord.querySelector(`[data-evidence-id="${CSS.escape(id)}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'})}
  }
  function showEvidencePicker(){
    if(!current||current.category!=='news'||!pending)return;
    const numbers=evidenceGroups().flatMap(group=>(group.items||[]).flatMap(item=>Array.from({length:Math.max(1,(Number(item.numberEnd)||Number(item.number))-Number(item.number)+1)},(_,offset)=>Number(item.number)+offset))).filter(Number.isInteger);
    $('#evidence-number').value='';
    $('#evidence-number-hint').textContent=numbers.length?'등록된 번호: '+numbers.join(', '):'먼저 문제를 추가해 주세요.';
    $('#evidence-save').disabled=!numbers.length;
    evidencePicker.hidden=false;$('#evidence-number').focus();
  }
  function saveEvidence(){
    if(!current||current.category!=='news'||!pending)return;
    const found=findQuestion(Number($('#evidence-number').value));
    if(!found){status('등록된 문제 번호를 입력해 주세요.');$('#evidence-number').focus();return}
    current.evidenceMarks??=[];
    const corrected=!!(found.group.everGraded||found.group.submitted);
    const existing=current.evidenceMarks.find(entry=>{
      if(!visibleEvidence(entry))return false;
      const linked=resolveEvidenceQuestion(entry);
      return linked?.item.id===found.item.id&&linked.number===found.number&&entry.start===pending.start&&entry.end===pending.end&&entry.quote===pending.quote;
    });
    if(existing){
      if(corrected)existing.phase='corrected';
      pending=null;window.getSelection()?.removeAllRanges();evidencePicker.hidden=true;$('#material-selection-actions').hidden=true;
      save();openEvidence(existing.id);
      status(corrected?'같은 구절의 밑줄을 진한 수정 근거로 바꿨어요.':'이 문제에 같은 근거 밑줄이 이미 있어요.');
      return;
    }
    const entry={id:crypto.randomUUID(),start:pending.start,end:pending.end,quote:pending.quote,groupId:found.group.id,questionId:found.item.id,questionNumber:found.number,questionOffset:found.number-Number(found.item.number),phase:corrected?'corrected':'draft',memo:'',createdAt:Date.now()};
    current.evidenceMarks.push(entry);pending=null;window.getSelection()?.removeAllRanges();
    evidencePicker.hidden=true;$('#material-selection-actions').hidden=true;
    save();openEvidence(entry.id);
    status(`${found.number}번 ${corrected?'수정 근거':'내 근거'} 밑줄을 저장했어요.`);
  }
  function openExpression(id){
    const entry=(current?.expressions||[]).find(value=>value.id===id);
    if(entry?.view==='clean'&&essayView!=='clean')setEssayView('clean');
    else if(entry?.view!=='clean'&&essayView==='clean')setEssayView('annotated');
    setMaterialPanel('expressions');
    const row=[...$('#expression-list').querySelectorAll('[data-saved-id]')].find(element=>element.dataset.savedId===id);
    if(!row)return;
    for(const other of $('#expression-list').querySelectorAll('.material-note-row')){
      const selected=other===row;other.classList.toggle('open',selected);
      other.querySelector('.material-note-detail').hidden=!selected;
      other.querySelector('.material-note-summary').setAttribute('aria-expanded',String(selected));
    }
    row.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  function openRevision(id){
    if(essayView==='clean')setEssayView('annotated');
    setMaterialPanel('revisions');
    for(const row of $('#revision-list').querySelectorAll('[data-revision-id]')){
      const selected=row.dataset.revisionId===id;
      row.classList.toggle('open',selected);
      row.querySelector('.material-note-detail').hidden=!selected;
      row.querySelector('.material-note-summary').setAttribute('aria-expanded',String(selected));
      if(selected)row.scrollIntoView({block:'nearest',behavior:'smooth'});
    }
  }
  function renderRevisions(openId){
    const root=$('#revision-list');root.replaceChildren();
    if(current.category!=='essays'||current.essayOrigin!=='mine')return;
    $('#essay-overall-review').value=current.essayReview||'';
    if(current.weeklyExpressions?.length){
      const section=document.createElement('details'),heading=document.createElement('summary');heading.textContent='이번 주 표현 · 첨삭에 활용할 표현 체크';section.append(heading);
      for(const form of current.weeklyExpressions){const label=document.createElement('label'),check=document.createElement('input');label.className='weekly-correction-expression';check.type='checkbox';check.checked=(current.weeklyExpressionChecks||[]).includes(form);check.onchange=()=>{const selected=new Set(current.weeklyExpressionChecks||[]);if(check.checked)selected.add(form);else selected.delete(form);current.weeklyExpressionChecks=[...selected];save()};label.append(check,document.createTextNode(' '+form));section.append(label)}
      root.append(section);
    }
    const legend=document.createElement('p');legend.className='revision-legend';
    for(const [type,label] of Object.entries(revisionTypes)){
      const key=document.createElement('span');key.dataset.revisionType=type;key.textContent=label;legend.append(key);
    }
    root.append(legend);
    for(const entry of current.revisions||[]){
      const card=document.createElement('div'),summary=button('',()=>{
        if(card.classList.contains('open')){card.classList.remove('open');detail.hidden=true;summary.setAttribute('aria-expanded','false')}
        else openRevision(entry.id);
      }),detail=document.createElement('div'),label=document.createElement('small'),quote=document.createElement('strong'),preview=document.createElement('span'),actions=document.createElement('div');
      card.className='material-note material-note-row'+(openId===entry.id?' open':'');card.dataset.revisionId=entry.id;card.dataset.revisionKind=entry.kind;card.dataset.revisionType=entry.revisionType||'other';
      summary.className='material-note-summary';summary.setAttribute('aria-expanded',String(openId===entry.id));
      const insertion=entry.kind==='insertion';
      label.textContent=(revisionTypes[entry.revisionType]||'분류 전')+' · '+(insertion?'빠진 말 추가':'취소선');
      quote.textContent=insertion?`…${(current.body||'').slice(Math.max(0,entry.start-18),entry.start)}│${(current.body||'').slice(entry.start,entry.start+18)}…`:entry.quote;
      preview.textContent=entry.replacement||entry.memo||(insertion?'추가할 말과 메모를 적어보세요.':'고칠 문장과 메모를 적어보세요.');
      summary.append(label,quote,preview);card.append(summary);
      detail.className='material-note-detail';detail.hidden=openId!==entry.id;
      const typeLabel=document.createElement('label'),typeCaption=document.createElement('span'),typeSelect=document.createElement('select');
      typeCaption.textContent='첨삭 종류';typeSelect.setAttribute('aria-label','첨삭 종류');
      typeSelect.add(new Option('종류 선택',''));
      for(const [type,name] of Object.entries(revisionTypes))typeSelect.add(new Option(name,type));
      typeSelect.value=entry.revisionType||'';
      typeSelect.onchange=()=>{entry.revisionType=typeSelect.value;card.dataset.revisionType=entry.revisionType||'other';label.textContent=(revisionTypes[entry.revisionType]||'분류 전')+' · '+(insertion?'빠진 말 추가':'취소선');save()};
      typeLabel.append(typeCaption,typeSelect);detail.append(typeLabel);
      detail.append(input(insertion?'추가할 단어·문장':'고칠 문장',entry.replacement,value=>{entry.replacement=value;preview.textContent=value||entry.memo||'추가할 말과 메모를 적어보세요.';save()}));
      detail.append(input('첨삭 메모',entry.memo,value=>{entry.memo=value;preview.textContent=entry.replacement||value||'첨삭 메모를 적어보세요.';save()}));
      actions.className='material-note-actions';
      actions.append(button('본문에서 보기',()=>{if(essayView==='clean')setEssayView('annotated');const marker=insertion?$('#material-body [data-revision-id="'+entry.id+'"]'):[...$('#material-body').querySelectorAll('mark')].find(element=>element.dataset.entryIds.split(',').includes(entry.id));marker?.scrollIntoView({block:'center',behavior:'smooth'})}));
      actions.append(button('삭제',()=>{current.revisions=current.revisions.filter(item=>item.id!==entry.id);save();renderRevisions()}));
      detail.append(actions);card.append(detail);root.append(card);
    }
    if(!(current.revisions||[]).length){const hint=document.createElement('p');hint.className='hint';hint.textContent='본문에서 고칠 부분을 드래그해 취소선·첨삭을 선택하세요.';root.append(hint)}
  }
  function renderExpressions(openId){
    const root=$('#expression-list');
    openId??=root.querySelector('.material-note-row.open')?.dataset.savedId;
    root.replaceChildren();
    for(const entry of current.expressions||[]){
      const card=document.createElement('div'),summary=button('',()=>{
        if(card.classList.contains('open')){card.classList.remove('open');detail.hidden=true;summary.setAttribute('aria-expanded','false')}
        else openExpression(entry.id);
      }),detail=document.createElement('div'),actions=document.createElement('div');
      card.className='material-note material-note-row'+(openId===entry.id?' open':'');card.dataset.savedId=entry.id;
      summary.className='material-note-summary';summary.setAttribute('aria-expanded',String(openId===entry.id));
      const label=document.createElement('small'),quote=document.createElement('strong'),meaning=document.createElement('span');
      label.textContent=(entry.view==='clean'?'수정본 · ':'')+(({word:'단어',mimic:'따라할 문장',sentence:'문장',memo:'메모 밑줄',expression:'표현'})[entry.kind]||'표현');
      quote.textContent=entry.kind==='memo'?entry.quote:(entry.form||entry.quote);
      meaning.textContent=entry.kind==='memo'?(entry.memo||'메모 보기'):(entry.meaning||'한국어 뜻·해석 미입력');
      summary.append(label,quote,meaning);card.append(summary);
      if(entry.kind!=='memo'){
        const listen=button('🔊',()=>speak(entry.quote));listen.className='material-note-listen';
        listen.title=entry.quote+' 발음 듣기';listen.setAttribute('aria-label',entry.quote+' 발음 듣기');card.append(listen);
      }
      detail.className='material-note-detail';detail.hidden=openId!==entry.id;
      if(entry.kind!=='memo'){
        detail.append(input(studyEntryType(entry)==='words'?'원형':entry.kind==='expression'?'표현 형태':'문장 형태',entry.form||entry.quote,(value,field)=>{
          if(studyEntryType(entry)==='words'&&value.trim()&&!isSingleWord(value)){field.value=entry.form||entry.quote;status('원형에는 단어 하나를 적어 주세요.');return}
          entry.form=value;quote.textContent=value||entry.quote;save();
        },'input'));
        detail.append(input('한국어 뜻·해석',entry.meaning,value=>{entry.meaning=value;meaning.textContent=value||'한국어 뜻·해석 미입력';save()}));
        if(studyEntryType(entry)!=='words'){
          const tags=document.createElement('fieldset'),legend=document.createElement('legend');tags.className='purpose-editor';legend.textContent='학습 태그';tags.append(legend);
          for(const purpose of PURPOSES){const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=entryPurposes(entry,current.category,studyEntryType(entry)).includes(purpose);check.onchange=()=>{entry.purposes=PURPOSES.filter(value=>tags.querySelector(`input[data-purpose="${value}"]`)?.checked);save()};check.dataset.purpose=purpose;label.append(check,document.createTextNode(PURPOSE_LABELS[purpose]));tags.append(label)}
          detail.append(tags);
        }
        const context=document.createElement('p');context.className='material-context';
        appendExpressionExample(context,entry.context||sentenceAround(entry.view==='clean'?revisedEssayText(current.body,current.revisions):current.body,entry.start,entry.end),entry.quote);
        detail.append(context);
        if(current.category==='scripts')detail.append(button('🎙️ 영어로 말하고 확인',()=>openSpeechPractice(entry)));
      }
      detail.append(input('내 메모',entry.memo,value=>{entry.memo=value;if(entry.kind==='memo')meaning.textContent=value||'메모 보기';save()}));
      if(entry.kind==='sentence'||entry.kind==='mimic'){
        const otherForms=(current.expressions||[]).filter(other=>other.id!==entry.id&&['sentence','mimic'].includes(other.kind)
          &&other.view===entry.view&&other.start===entry.start&&other.end===entry.end);
        if(otherForms.length){
          const related=document.createElement('div');related.className='material-related-forms';
          related.append(document.createTextNode('같은 본문의 다른 형태: '));
          otherForms.forEach(other=>related.append(button(other.form||other.quote,()=>openExpression(other.id))));
          detail.append(related);
        }
        detail.append(button('+ 이 문장에서 다른 형태 저장',()=>{
          pending={start:entry.start,end:entry.end,quote:entry.quote,view:entry.view};
          openExpressionForm(entry.kind,true);
        }));
      }
      if(current.category==='essays'&&entry.kind!=='memo')detail.append(input('더 세련된 표현',entry.refined,value=>{entry.refined=value;save()}));
      actions.className='material-note-actions';
      actions.append(button('본문에서 보기',()=>{
        if(entry.view==='clean'&&essayView!=='clean')setEssayView('clean');
        else if(entry.view!=='clean'&&essayView==='clean')setEssayView('annotated');
        const mark=[...$('#material-body').querySelectorAll('mark')].find(element=>element.dataset.entryIds.split(',').includes(entry.id));
        mark?.scrollIntoView({block:'center',behavior:'smooth'});mark?.focus();
      }));
      actions.append(button('삭제',()=>{current.expressions=current.expressions.filter(item=>item.id!==entry.id);save();renderExpressions()}));
      detail.append(actions);card.append(detail);root.append(card);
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
    const view=essayView==='clean'?'clean':'annotated';
    const quote=(view==='clean'?revisedEssayText(current?.body,current?.revisions):current?.body||'').slice(start,end);
    return quote.trim()?{start,end,quote,view}:null;
  }
  function updatePendingDuplicate(){
    selectedTerm=pending?findSaved('term',pending.quote):null;
    const selectedSentence=pending?findSaved('sentence',pending.quote):null;
    selectedDuplicate=selectedTerm||selectedSentence;
    $('#save-word').disabled=!isSingleWord(pending?.quote);
    $('#save-expression').disabled=false;
    $('#save-sentence').disabled=false;
    $('#save-mimic').disabled=false;
    $('#material-duplicate-hint').hidden=!selectedDuplicate;
    if(!selectedDuplicate)return;
    $('#material-duplicate-hint').firstChild.textContent=selectedSentence?'이미 저장한 문장이에요. 다른 형태를 이 문장에 추가할 수 있어요. ':selectedTerm?'이미 저장한 표현이에요. 같은 형태의 새 예문으로 추가할 수 있어요. ':'이미 저장한 내용이에요. ';
  }
  function saveSelection(kind,details={}){
    if(!current||!pending)return false;
    const source=current;
    const existingForm=details.form?matchingForm(expressionFormKey(details.form),kind):null;
    current.expressions??=[];
    const saved=kind==='memo'?null:findSaved(kind==='word'||kind==='expression'?'term':'sentence',pending.quote);
    const duplicate=kind==='memo'?null:current.expressions.find(entry=>sameFormAtSelection(entry,kind,pending,details.form));
    if(duplicate){
      const before=entryPurposes(duplicate,current.category,studyEntryType(duplicate));
      const merged=mergePurposeTags(before,details.purposes??entryPurposes({},current.category,'expressions'));
      pending=null;window.getSelection()?.removeAllRanges();$('#material-selection-actions').hidden=true;
      if(merged.length>before.length){duplicate.purposes=merged;save();renderExpressions(duplicate.id);status('기존 카드에 새 학습 태그를 추가했어요.');}
      else status('이미 저장된 카드와 학습 태그예요.');
      return true;
    }
    if(saved&&!details.form){updatePendingDuplicate();status('형태를 적어 저장해 주세요.');return false}
    const sourceText=pending.view==='clean'?revisedEssayText(current.body,current.revisions):current.body;
    const entry={id:crypto.randomUUID(),kind,studyType:kind,...pending,createdAt:Date.now(),context:sentenceAround(sourceText,pending.start,pending.end),form:kind!=='memo'?details.form?.trim()||pending.quote:undefined,meaning:details.meaning||'',...(kind==='word'||kind==='memo'?{}:{purposes:details.purposes??entryPurposes({},current.category,'expressions')}),memo:'',refined:''};
    current.expressions.push(entry);
    pending=null;window.getSelection()?.removeAllRanges();
    $('#material-selection-actions').hidden=true;updatePendingDuplicate();
    save();renderExpressions(entry.id);openExpression(entry.id);
    status(kind==='memo'?'메모 밑줄을 저장했어요.':existingForm?'같은 형태에 본문 예문을 추가했어요.':kind==='mimic'?'따라할 문장을 저장했어요.':'표현을 저장했어요.');
    if(kind!=='memo'&&!entry.meaning&&translate&&entry.quote.length<250&&/[A-Za-z]/.test(entry.quote)){
      translate(entry.quote).then(value=>{
        const item=getItems().find(value=>value.id===source.id),saved=item?.expressions?.find(value=>value.id===entry.id);
        if(!value||!saved||saved.meaning)return;
        saved.meaning=value;item.updatedAt=Date.now();saveItems();
        if(current?.id===item.id)renderExpressions();
      }).catch(console.warn);
    }
    return true;
  }
  function saveRevision(){
    if(!current||current.category!=='essays'||current.essayOrigin!=='mine'||essayView==='clean'||!pending)return;
    current.revisions??=[];
    const entry={id:crypto.randomUUID(),kind:'revision',...pending,replacement:'',memo:'',createdAt:Date.now()};
    current.revisions.push(entry);pending=null;window.getSelection()?.removeAllRanges();
    $('#material-selection-actions').hidden=true;updatePendingDuplicate();
    save();renderRevisions(entry.id);openRevision(entry.id);
    $('#revision-list .material-note-row.open select')?.focus();
    status('취소선을 긋고 첨삭 기록을 만들었어요.');
  }
  function addInsertion(index){
    if(!current||current.category!=='essays'||current.essayOrigin!=='mine')return;
    const text=current.body||'';
    current.revisions??=[];
    const entry={id:crypto.randomUUID(),kind:'insertion',start:index,end:index,quote:'',before:text.slice(Math.max(0,index-24),index),after:text.slice(index,index+24),replacement:'',memo:'',createdAt:Date.now()};
    current.revisions.push(entry);pending=null;window.getSelection()?.removeAllRanges();
    $('#material-selection-actions').hidden=true;updatePendingDuplicate();
    save();renderRevisions(entry.id);openRevision(entry.id);
    $('#revision-list .material-note-row.open select')?.focus();
    status('빠진 말을 넣을 자리를 표시했어요.');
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
  function closeArchiveMenus(except){
    document.querySelectorAll('#library-tabs .archive-folder').forEach(folder=>{
      if(folder===except)return;
      folder.classList.remove('open');folder.querySelector('.archive-folder-main').setAttribute('aria-expanded','false');
    });
  }
  document.querySelectorAll('#library-tabs .archive-folder').forEach(folder=>{
    const main=folder.querySelector('.archive-folder-main');
    main.onclick=()=>{
      const opening=!folder.classList.contains('open');closeArchiveMenus();
      folder.classList.toggle('open',opening);main.setAttribute('aria-expanded',String(opening));
    };
    folder.addEventListener('pointerenter',()=>closeArchiveMenus(folder));
    folder.addEventListener('focusin',()=>closeArchiveMenus(folder));
  });
  document.addEventListener('pointerdown',event=>{if(!event.target.closest('#library-tabs'))closeArchiveMenus()});
  document.querySelectorAll('#library-tabs .archive-folder-actions button[data-category][data-action]').forEach(button=>button.onclick=()=>setCategory(button.dataset.category,button.dataset.action));
  document.querySelectorAll('#category-actions button').forEach(button=>button.onclick=()=>setCategoryView(button.dataset.categoryView));
  document.querySelectorAll('input[name="essay-origin"]').forEach(radio=>radio.onchange=()=>updateEssayForm(radio.value));
  $('#material-edit-essay-origin').onchange=event=>{$('#material-view').dataset.essayOrigin=event.target.value;$('#essay-edit-count').hidden=event.target.value!=='mine'};
  $('#material-text').oninput=updateEssayCounts;
  $('#material-edit-text').oninput=()=>{updateEssayCounts();if(current?.category==='essays'&&current.sourceTaskId){current.weeklyDraft=$('#material-edit-text').value;current.updatedAt=Date.now();saveItems()}};
  document.querySelectorAll('#material-record-tabs button').forEach(tab=>tab.onclick=()=>setMaterialPanel(tab.dataset.materialPanel));
  document.querySelectorAll('#essay-view-toggle button').forEach(button=>button.onclick=()=>setEssayView(button.dataset.essayView));
  $('#study-note').oninput=event=>{if(!current)return;current.studyNote=event.target.value;save()};
  $('#essay-overall-review').oninput=event=>{
    if(current?.category!=='essays'||current.essayOrigin!=='mine')return;
    current.essayReview=event.target.value;
    current.updatedAt=Date.now();
    saveItems();
  };
  $('#archive-back').onclick=showArchive;
  $('#material-form').onsubmit=event=>{
    event.preventDefault();
    const url=$('#material-url').value.trim(),providedTitle=$('#material-title').value.trim(),body=$('#material-text').value.trim();
    if(category==='scripts'&&!youtubeId(url)){status('올바른 유튜브 링크를 넣어 주세요.');return}
    if(category==='news'&&url){try{const parsed=new URL(url);if(!['https:','http:'].includes(parsed.protocol))throw Error()}catch{status('올바른 출처 링크를 넣어 주세요.');return}}
    if(category==='news'&&!body){status('지문 본문을 붙여넣어 주세요.');$('#material-text').focus();return}
    if(category==='news'&&url&&getItems().some(item=>item.category==='news'&&!item.deletedAt&&item.url===url)){status('이 출처 링크로 추가한 지문이 이미 있어요.');return}
    const essayOrigin=category==='essays'?document.querySelector('input[name="essay-origin"]:checked')?.value||'reference':null;
    const item={id:crypto.randomUUID(),category,title:providedTitle||(category==='news'?body.split(/\n/).find(line=>line.trim())?.trim().slice(0,100)||'새 지문':'YouTube Script'),url:category==='essays'?'':url,body:['news','essays'].includes(category)?body:'',essayOrigin,videoId:category==='scripts'?youtubeId(url):null,summary:'',questions:[],concepts:category==='news'?[{id:crypto.randomUUID(),term:'',explanation:''}]:[],expressions:[],updatedAt:Date.now()};
    addItem(item);$('#material-form').reset();if(category==='essays')updateEssayForm('reference');open(item);
    if(category==='news')status('지문을 추가했어요. 출처 링크는 제목·본문 수정에서 나중에도 넣을 수 있어요.');
    else if(category==='scripts')showEditPanel('body');
  };
  $('#material-body').addEventListener('mouseup',()=>{
    if(!current)return;
    pending=selectedText();
    evidencePicker.hidden=true;
    $('#material-selection-actions').hidden=!pending;
    if(pending)$('#material-selection-quote').textContent='“'+pending.quote.slice(0,80)+'”';
    updatePendingDuplicate();
  });
  $('#material-body').addEventListener('dblclick',event=>{
    if(current?.category!=='essays'||current.essayOrigin!=='mine'||essayView==='clean'||event.target.closest('.essay-addition'))return;
    const root=$('#material-body');
    const caret=document.caretPositionFromPoint?.(event.clientX,event.clientY);
    const range=caret?{startContainer:caret.offsetNode,startOffset:caret.offset}:document.caretRangeFromPoint?.(event.clientX,event.clientY);
    if(!range||!root.contains(range.startContainer))return;
    const prefix=document.createRange();prefix.selectNodeContents(root);prefix.setEnd(range.startContainer,range.startOffset);
    const index=prefix.toString().length,text=current.body||'';
    if(index>0&&index<text.length&&!/\s/.test(text[index])&&!/\s/.test(text[index-1]))return;
    event.preventDefault();addInsertion(index);
  });
  $('#material-duplicate-open').onclick=()=>openSaved(selectedDuplicate);
  $('#save-expression').onclick=()=>openExpressionForm('expression');
  $('#save-word').onclick=()=>openExpressionForm('word');
  $('#save-sentence').onclick=()=>openExpressionForm('sentence');
  $('#save-note').onclick=()=>current?.category==='news'?showEvidencePicker():saveSelection('memo');
  $('#evidence-save').onclick=saveEvidence;
  $('#save-revision').onclick=saveRevision;
  $('#save-mimic').onclick=()=>openExpressionForm('mimic');
  $('#add-concept').onclick=()=>{if(!current)return;current.concepts??=[];current.concepts.push({id:crypto.randomUUID(),term:'',explanation:''});save();renderNews();$('#news-concepts').lastElementChild?.querySelector('input')?.focus()};
  document.querySelectorAll('#news-mobile-switch button').forEach(control=>control.onclick=()=>{
    const view=control.dataset.newsView;$('#material-view').dataset.newsView=view;
    for(const button of document.querySelectorAll('#news-mobile-switch button'))button.setAttribute('aria-pressed',String(button===control));
    if(view==='questions')setMaterialPanel('ielts');
  });
  $('#material-edit').onclick=()=>showEditPanel();
  $('#material-edit-save').onclick=()=>{
    if(!current)return;
    const title=$('#material-edit-title').value.trim(),body=$('#material-edit-text').value.trim(),sourceUrl=$('#material-edit-url').value.trim();
    if(!title){status('제목을 적어 주세요.');$('#material-edit-title').focus();return}
    if(current.category==='news'&&sourceUrl){try{const parsed=new URL(sourceUrl);if(!['https:','http:'].includes(parsed.protocol))throw Error()}catch{status('올바른 출처 링크를 넣어 주세요.');$('#material-edit-url').focus();return}}
    current.title=title;
    if(current.category==='news'){
      current.url=sourceUrl;
      $('#material-source').hidden=!sourceUrl;
      if(sourceUrl)$('#material-source').href=sourceUrl;
    }
    if(current.category==='essays'){
      current.essayOrigin=$('#material-edit-essay-origin').value;
      $('#material-view').dataset.essayOrigin=current.essayOrigin;
      $('#material-kind').textContent=current.essayOrigin==='mine'?'Essays · 내가 작성':'Essays · 가져온 에세이';
      const ownEssay=current.essayOrigin==='mine';
      $('#essay-view-toggle').hidden=!ownEssay;
      if(!ownEssay&&essayView==='clean')setEssayView('annotated');
      $('#save-revision').hidden=!ownEssay;$('#revision-tab').hidden=!ownEssay;$('#essay-read-count').hidden=!ownEssay;
      if(!ownEssay&&materialPanel==='revisions')setMaterialPanel('expressions');
    }
    if(body!==current.body){
      current.body=body;
      for(const entry of current.expressions||[]){
        if(entry.view==='clean')continue;
        if(current.body.slice(entry.start,entry.end)!==entry.quote){
          const index=current.body.indexOf(entry.quote);entry.start=index;entry.end=index<0?-1:index+entry.quote.length;
        }
        entry.context=sentenceAround(current.body,entry.start,entry.end);
      }
      for(const entry of current.evidenceMarks||[]){
        if(current.body.slice(entry.start,entry.end)===entry.quote)continue;
        const index=current.body.indexOf(entry.quote);entry.start=index;entry.end=index<0?-1:index+entry.quote.length;
      }
      for(const entry of current.revisions||[]){
        if(entry.kind==='insertion'){
          const before=entry.before||'',after=entry.after||'';
          const both=before&&after?current.body.indexOf(before+after):-1;
          const left=both<0&&before?current.body.indexOf(before):-1;
          const right=both<0&&left<0&&after?current.body.indexOf(after):-1;
          entry.start=both>=0?both+before.length:left>=0?left+before.length:right>=0?right:Math.min(entry.start,current.body.length);
          entry.end=entry.start;entry.before=current.body.slice(Math.max(0,entry.start-24),entry.start);entry.after=current.body.slice(entry.start,entry.start+24);
          continue;
        }
        if(current.body.slice(entry.start,entry.end)!==entry.quote){
          const index=current.body.indexOf(entry.quote);entry.start=index;entry.end=index<0?-1:index+entry.quote.length;
        }
      }
    }
    if(current.category==='essays'&&current.sourceTaskId){delete current.weeklyDraft;if(current.body?.trim())onWeeklyEssaySave(current)}
    save();$('#material-heading').textContent=title;document.querySelector('header #title').textContent=title;
    renderBody();renderCards();renderRevisions();$('#material-edit-panel').hidden=true;status('제목과 본문을 저장했어요.');
  };
  $('#material-edit-cancel').onclick=()=>{if(current)$('#material-view').dataset.essayOrigin=current.essayOrigin||'reference';$('#material-edit-panel').hidden=true};
  $('#material-retry').onclick=()=>retrieve(current);
  $('#material-delete').onclick=()=>{
    if(!current||!confirm('이 자료와 기록을 삭제할까요?'))return;
    const deleted=current;close();deleteItem(deleted.id);activate(null);setCategory(deleted.category);status('자료를 삭제했어요.');
  };
  function openQuestions(item,mode){
    open(item);setMaterialPanel('ielts');if(mode)ieltsUI.openMode(mode);else ieltsUI.render();
    $('#material-view').dataset.newsView='questions';
    document.querySelectorAll('#news-mobile-switch button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.newsView==='questions')));
  }
  return {setCategory,showArchive,renderCards,open,close,getCategory:()=>category,openQuestions,openEntry:(item,entry)=>{open(item);openExpression(entry.id);const mark=[...$('#material-body').querySelectorAll('mark')].find(element=>element.dataset.entryIds.split(',').includes(entry.id));mark?.scrollIntoView({block:'center',behavior:'smooth'});document.querySelector('[data-saved-id="'+entry.id+'"]')?.classList.add('selected')},refresh:()=>{if(current){const next=getItems().find(item=>item.id===current.id&&!item.deletedAt);if(next)open(next);else close()}renderCards()}};
}
