import {entryPurposes} from './purpose-tags.js';

export function clearOldReadCompletions(data){
  const resetAt=Number(data.readCompletionResetAt)||0;
  if(!resetAt)return 0;
  let changed=0;
  const clear=(entry,category,type)=>{
    if(!entryPurposes(entry,category,type).includes('read'))return;
    const completedAt=Number(entry.practiceLastCompletedAt)||0;
    if(completedAt>resetAt)return;
    if('practiceCompletions' in entry||'practiceLastCompletedAt' in entry){
      delete entry.practiceCompletions;
      delete entry.practiceLastCompletedAt;
      changed++;
    }
    if((Number(entry.practiceLastStudiedAt)||0)<=resetAt)delete entry.practiceLastStudiedAt;
  };
  for(const item of data.materials||[])for(const entry of item.expressions||[])clear(entry,item.category,'expressions');
  for(const notes of Object.values(data.notes||{}))for(const note of notes)clear(note,'academic',note.type==='word'?'words':'expressions');
  return changed;
}
