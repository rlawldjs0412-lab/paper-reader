export function writingQuestionRows(card){
  return card.sources.flatMap(source=>(source.note||source.entry).practiceQuestions?.map(question=>({source,question}))||[]);
}

export function addWritingQuestion(entry,english,korean,id,createdAt=Date.now()){
  const question={id,english:english.trim(),korean:korean.trim(),createdAt};
  if(!question.english||!question.korean)return null;
  entry.practiceQuestions??=[];
  entry.practiceQuestions.push(question);
  return question;
}

export function updateWritingQuestion(question,english,korean,updatedAt=Date.now()){
  if(!english.trim()||!korean.trim())return false;
  question.english=english.trim();question.korean=korean.trim();question.updatedAt=updatedAt;
  return true;
}

export function deleteWritingQuestion(entry,id,cleanup){
  const before=entry.practiceQuestions?.length||0;
  entry.practiceQuestions=(entry.practiceQuestions||[]).filter(question=>question.id!==id);
  if(entry.practiceQuestions.length===before)return false;
  cleanup.readWritingQuestionIds=[...new Set([...(cleanup.readWritingQuestionIds||[]),id])];
  return true;
}
