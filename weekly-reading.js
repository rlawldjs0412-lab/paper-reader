export function parseWeeklyReading(input){
  let data;try{data=JSON.parse(String(input||'').trim().replace(/^```(?:json)?\s*|\s*```$/gi,''))}catch{return null}
  const qs=data?.questions,ox=Array.isArray(qs)?qs.filter(q=>q?.type==='ox'):[],short=Array.isArray(qs)?qs.filter(q=>q?.type==='short'):[],summary=data?.summary;
  const nonempty=value=>typeof value==='string'&&!!value.trim();
  if(!nonempty(data?.title)||!nonempty(data?.passage)||!Array.isArray(qs)||qs.length!==12||ox.length!==6||short.length!==6||qs.some(q=>!q||!nonempty(q.question)||!nonempty(q.answer)||!nonempty(q.evidence))||ox.some(q=>!['O','X'].includes(q.answer.trim().toUpperCase()))||short.some(q=>q.answer.trim().split(/\s+/).length>3)||!nonempty(summary?.question)||!Array.isArray(summary.answers)||summary.answers.some(answer=>!nonempty(answer))||!summary.answers.length||(summary.question.match(/_{2,}/g)||[]).length!==summary.answers.length)return null;
  return data;
}

export function weeklyReadingToPassage(task){
  const created=task.createdAt||Date.now(),submitted=!!task.completedAt,groups=[],evidenceMarks=[];
  const base=(type,label,instructions)=>({id:`weekly:${task.id}:${type}`,type,sourceCode:label,instructions,options:[],sections:[],items:[],responses:{},marks:{},reviewNotes:{},submitted,everGraded:submitted});
  const ox=base('mcq','O / X','Choose O or X.'),short=base('short','Short Answer','Answer in no more than three words.'),summary=base('direct','Summary Completion','Complete the summary.');
  let number=0;
  for(const [index,q] of task.questions.entries()){
    const g=q.type==='ox'?ox:short,id=`weekly:${task.id}:question:${index}`;
    const entry={id,number:++number,prompt:q.question,answer:q.type==='ox'?q.answer.trim().toUpperCase():q.answer,alternatives:'',evidence:q.evidence||'',explanation:'',wordLimit:q.type==='short'?3:0,pickCount:1,options:q.type==='ox'?[{key:'O',text:'True'},{key:'X',text:'False'}]:[]};
    g.items.push(entry);if(task.answers?.[index])g.responses[id]=task.answers[index];
    const start=task.passage.indexOf(q.evidence||'');
    if(q.evidence&&start>=0&&task.passage.indexOf(q.evidence,start+1)<0)evidenceMarks.push({id:`${id}:evidence`,groupId:g.id,questionId:id,questionNumber:number,questionOffset:0,quote:q.evidence,start,end:start+q.evidence.length,phase:'corrected',source:'answer-paste',memo:'',createdAt:created});
  }
  let blank=0;summary.template=task.summary.question.replace(/_{2,}/g,()=>`{{${number+(++blank)}}}`);summary.layout='sentence';
  task.summary.answers.forEach((answer,index)=>{const id=`weekly:${task.id}:summary:${index}`;summary.items.push({id,number:++number,prompt:'',answer,alternatives:'',evidence:'',explanation:'',wordLimit:0,pickCount:1});if(task.summaryAnswers?.[index])summary.responses[id]=task.summaryAnswers[index]});
  groups.push(ox,short,summary);
  return {id:`weekly-reading:${task.id}`,sourceTaskId:task.id,category:'news',title:task.title,body:task.passage,url:'',summary:'',questions:[],questionGroups:groups,expressions:[],evidenceMarks,createdAt:created,updatedAt:task.updatedAt||created};
}
