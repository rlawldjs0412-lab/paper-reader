export function mergeStudyCleanup(remote={},local={}){
  return {
    speakEntryIds:[...new Set([...(remote.speakEntryIds||[]),...(local.speakEntryIds||[])])],
    readWritingQuestionIds:[...new Set([...(remote.readWritingQuestionIds||[]),...(local.readWritingQuestionIds||[])])],
    speakMiniTaskIds:[...new Set([...(remote.speakMiniTaskIds||[]),...(local.speakMiniTaskIds||[])])]
  };
}

export function applyStudyCleanup(data){
  const cleanup=data.studyCleanup||{};
  const removedEntries=new Set(cleanup.speakEntryIds||[]);
  const removedQuestions=new Set(cleanup.readWritingQuestionIds||[]);
  const removedTasks=new Set(cleanup.speakMiniTaskIds||[]);
  let changed=0;
  const cleanEntry=entry=>{
    if(!Array.isArray(entry.practiceQuestions))return;
    const before=entry.practiceQuestions.length;
    entry.practiceQuestions=entry.practiceQuestions.filter(question=>!removedQuestions.has(question.id));
    changed+=before-entry.practiceQuestions.length;
  };
  for(const item of data.materials||[]){
    if(!Array.isArray(item.expressions))continue;
    const before=item.expressions.length;
    item.expressions=item.expressions.filter(entry=>!removedEntries.has(entry.id));
    changed+=before-item.expressions.length;
    for(const entry of item.expressions)cleanEntry(entry);
  }
  for(const notes of Object.values(data.notes||{}))for(const note of notes)cleanEntry(note);
  if(Array.isArray(data.miniTasks)){
    const before=data.miniTasks.length;
    data.miniTasks=data.miniTasks.filter(task=>!removedTasks.has(task.id));
    changed+=before-data.miniTasks.length;
  }
  return changed;
}

export function compactDeletedMaterials(data){
  if(!Array.isArray(data.materials))return 0;
  let changed=0;
  data.materials=data.materials.map(item=>{
    if(!item.deletedAt)return item;
    if(Object.keys(item).length>4)changed++;
    return {id:item.id,category:item.category,deletedAt:item.deletedAt,updatedAt:item.updatedAt};
  });
  return changed;
}
