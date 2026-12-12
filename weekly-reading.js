export function parseWeeklyReading(input){
  let data;try{data=JSON.parse(String(input||'').trim().replace(/^```(?:json)?\s*|\s*```$/gi,''))}catch{return null}
  const qs=data?.questions,ox=Array.isArray(qs)?qs.filter(q=>q?.type==='ox'):[],short=Array.isArray(qs)?qs.filter(q=>q?.type==='short'):[],summary=data?.summary;
  const nonempty=value=>typeof value==='string'&&!!value.trim();
  if(!nonempty(data?.title)||!nonempty(data?.passage)||!Array.isArray(qs)||qs.length!==12||ox.length!==6||short.length!==6||qs.some(q=>!q||!nonempty(q.question)||!nonempty(q.answer)||!nonempty(q.evidence))||ox.some(q=>!['O','X'].includes(q.answer.trim().toUpperCase()))||short.some(q=>q.answer.trim().split(/\s+/).length>3)||!nonempty(summary?.question)||!Array.isArray(summary.answers)||summary.answers.some(answer=>!nonempty(answer))||!summary.answers.length||(summary.question.match(/_{2,}/g)||[]).length!==summary.answers.length)return null;
  return data;
}
