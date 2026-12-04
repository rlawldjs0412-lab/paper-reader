const cardEntries=card=>card.sources.map(source=>source.note||source.entry);

export const cardMetric=(card,field)=>cardEntries(card).reduce((sum,entry)=>sum+(entry[field]||0),0);
const cardCreatedAt=card=>Math.max(0,...card.sources.map(source=>(source.note||source.entry).createdAt||source.item?.createdAt||0));
const cardLastCompletedAt=card=>Math.max(0,...cardEntries(card).map(entry=>entry.practiceLastCompletedAt||0));

export function compareStudyCards(a,b,mode){
  const completedA=cardMetric(a,'practiceCompletions'),completedB=cardMetric(b,'practiceCompletions');
  if(mode==='new-first'){
    const countDiff=completedA-completedB;
    if(countDiff)return countDiff;
  }
  if(mode==='review-first'){
    if(!completedA&&completedB)return 1;
    if(completedA&&!completedB)return -1;
    if(completedA&&completedB){
      // Older saved cards provide a stable fallback when no completion date was recorded yet.
      const ageDiff=(cardLastCompletedAt(a)||cardCreatedAt(a))-(cardLastCompletedAt(b)||cardCreatedAt(b));
      if(ageDiff)return ageDiff;
      const countDiff=completedA-completedB;
      if(countDiff)return countDiff;
    }
  }
  const factor=mode==='oldest'?1:-1;
  return factor*(cardCreatedAt(a)-cardCreatedAt(b))||a.form.localeCompare(b.form,'en');
}
