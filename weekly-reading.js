export const weeklyReadingPromptTemplate=`<주간 읽기 태스크 제작>\n표현: {표현}\n영어 지문 약 800단어. 본문의 표현을 활용하고 문제와 요약은 본문을 그대로 옮기지 말고 패러프레이징하거나 고급 어휘를 사용해. 지문에 근거한 O / X / Not Given 6문제, 영어 3단어 이하로 답할 주관식 6문제, 키워드 빈칸이 있는 요약 1문제를 만들어. O는 True, X는 False, NG는 지문에 근거가 없는 Not Given이야. NG 정답도 포함하고 정답이 NG일 때 evidence는 빈 문자열로 둬. 요약 빈칸은 ____로 표시하고 정답은 빈칸 순서대로 배열에 넣어. 다른 설명 없이 JSON으로만 출력: {"title":"제목","passage":"여러 문단은 \\n\\n으로 구분","questions":[{"type":"ox","question":"질문","answer":"O 또는 X 또는 NG","evidence":"본문 근거"},{"type":"short","question":"질문","answer":"답","evidence":"본문 근거"}],"summary":{"question":"요약 ____ 문장","answers":["답"]}}. questions에 ox 6개와 short 6개를 넣어.`;
const oxAnswer=value=>({'O':'O','TRUE':'O','X':'X','FALSE':'X','NG':'NG','NOT GIVEN':'NG'})[String(value||'').trim().toUpperCase()];
export function parseWeeklyReading(input){
  let data;try{data=JSON.parse(String(input||'').trim().replace(/^```(?:json)?\s*|\s*```$/gi,''))}catch{return null}
  const qs=data?.questions,ox=Array.isArray(qs)?qs.filter(q=>q?.type==='ox'):[],short=Array.isArray(qs)?qs.filter(q=>q?.type==='short'):[],summary=data?.summary;
  const nonempty=value=>typeof value==='string'&&!!value.trim();
  if(!nonempty(data?.title)||!nonempty(data?.passage)||!Array.isArray(qs)||qs.length!==12||ox.length!==6||short.length!==6||qs.some(q=>!q||!nonempty(q.question)||!nonempty(q.answer)||(q.type==='ox'&&oxAnswer(q.answer)==='NG'?q.evidence!=null&&typeof q.evidence!=='string':!nonempty(q.evidence)))||ox.some(q=>!oxAnswer(q.answer))||short.some(q=>q.answer.trim().split(/\s+/).length>3)||!nonempty(summary?.question)||!Array.isArray(summary.answers)||summary.answers.some(answer=>!nonempty(answer))||!summary.answers.length||(summary.question.match(/_{2,}/g)||[]).length!==summary.answers.length)return null;
  return data;
}

export function weeklyReadingToPassage(task){
  const created=task.createdAt||Date.now(),submitted=!!task.completedAt,groups=[],evidenceMarks=[];
  const base=(type,label,instructions)=>({id:`weekly:${task.id}:${type}`,type,sourceCode:label,instructions,options:[],sections:[],items:[],responses:{},marks:{},reviewNotes:{},submitted,everGraded:submitted});
  const ox=base('mcq','O / X / Not Given','Choose O, X or Not Given.'),short=base('short','Short Answer','Answer in no more than three words.'),summary=base('direct','Summary Completion','Complete the summary.');
  let number=0;
  for(const [index,q] of task.questions.entries()){
    const g=q.type==='ox'?ox:short,id=`weekly:${task.id}:question:${index}`;
    const entry={id,number:++number,prompt:q.question,answer:q.type==='ox'?oxAnswer(q.answer):q.answer,alternatives:'',evidence:q.evidence||'',explanation:'',wordLimit:q.type==='short'?3:0,pickCount:1,options:q.type==='ox'?[{key:'O',text:'True'},{key:'X',text:'False'},{key:'NG',text:'Not Given'}]:[]};
    g.items.push(entry);if(task.answers?.[index])g.responses[id]=task.answers[index];
    const start=task.passage.indexOf(q.evidence||'');
    if(q.evidence&&start>=0&&task.passage.indexOf(q.evidence,start+1)<0)evidenceMarks.push({id:`${id}:evidence`,groupId:g.id,questionId:id,questionNumber:number,questionOffset:0,quote:q.evidence,start,end:start+q.evidence.length,phase:'corrected',source:'answer-paste',memo:'',createdAt:created});
  }
  let blank=0;summary.template=task.summary.question.replace(/_{2,}/g,()=>`{{${number+(++blank)}}}`);summary.layout='sentence';
  task.summary.answers.forEach((answer,index)=>{const id=`weekly:${task.id}:summary:${index}`;summary.items.push({id,number:++number,prompt:'',answer,alternatives:'',evidence:'',explanation:'',wordLimit:0,pickCount:1});if(task.summaryAnswers?.[index])summary.responses[id]=task.summaryAnswers[index]});
  groups.push(ox,short,summary);
  return {id:`weekly-reading:${task.id}`,sourceTaskId:task.id,category:'news',title:task.title,body:task.passage,url:'',summary:'',questions:[],questionGroups:groups,expressions:[],evidenceMarks,createdAt:created,updatedAt:task.updatedAt||created};
}

export function upgradeWeeklyReadingOptions(passage){
  if(passage?.category!=='news'||!passage.id?.startsWith('weekly-reading:'))return false;
  let changed=false;
  for(const group of passage.questionGroups||[]){
    if(group.type!=='mcq'||!group.id?.startsWith('weekly:'))continue;
    for(const entry of group.items||[]){
      if(!Array.isArray(entry.options)||!entry.options.some(option=>option.key==='O')||!entry.options.some(option=>option.key==='X')||entry.options.some(option=>option.key==='NG'))continue;
      entry.options.push({key:'NG',text:'Not Given'});changed=true;
    }
    if(changed){group.sourceCode='O / X / Not Given';group.instructions='Choose O, X or Not Given.'}
  }
  return changed;
}
