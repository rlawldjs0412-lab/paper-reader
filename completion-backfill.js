export function backfillUndatedCompletions(data,completedAt=Date.now()){
  let changed=0;
  const fill=entry=>{
    if((Number(entry?.practiceCompletions)||0)<1||Number(entry.practiceLastCompletedAt)>0)return;
    entry.practiceLastCompletedAt=completedAt;
    changed++;
  };
  for(const item of data.materials||[]){
    if(item.deletedAt)continue;
    for(const entry of item.expressions||[])fill(entry);
  }
  for(const entries of Object.values(data.notes||{}))for(const entry of entries||[])fill(entry);
  return changed;
}
