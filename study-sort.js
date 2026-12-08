const cardEntries=card=>card.sources.map(source=>source.note||source.entry);

export const cardMetric=(card,field)=>Math.max(0,cardEntries(card).reduce((sum,entry)=>sum+(Number(entry[field])||0),0)-(field==='practiceCompletions'?(card.legacyMiniCompletions||0):0));
const cardCreatedAt=card=>Math.max(0,...card.sources.map(source=>(source.note||source.entry).createdAt||source.item?.createdAt||0));
const cardLastCompletedAt=card=>cardMetric(card,'practiceCompletions')?Math.max(0,...cardEntries(card).map(entry=>entry.practiceLastCompletedAt||0)):0;
export const cardLastStudiedAt=card=>card.legacyMiniCompletions&&!cardMetric(card,'practiceCompletions')?0:Math.max(0,...cardEntries(card).flatMap(entry=>[entry.practiceLastStudiedAt||0,entry.practiceLastCompletedAt||0]));
const cardLegacyActivityAt=card=>Math.max(cardCreatedAt(card),...card.sources.map(source=>source.item?.updatedAt||source.note?.updatedAt||source.entry?.updatedAt||0));

export function compareStudyCards(a,b,mode){
  const completedA=cardMetric(a,'practiceCompletions'),completedB=cardMetric(b,'practiceCompletions');
  if(mode==='priority'){
    if(!completedA&&completedB)return -1;
    if(completedA&&!completedB)return 1;
    if(!completedA&&!completedB)return cardCreatedAt(a)-cardCreatedAt(b)||a.form.localeCompare(b.form,'en');
    return (cardLastCompletedAt(a)||cardLegacyActivityAt(a))-(cardLastCompletedAt(b)||cardLegacyActivityAt(b))||a.form.localeCompare(b.form,'en');
  }
  if(mode==='new-first'||mode==='new-oldest'){
    const countDiff=completedA-completedB;
    if(countDiff)return countDiff;
  }
  if(mode==='review-first'){
    if(!completedA&&completedB)return 1;
    if(completedA&&!completedB)return -1;
    if(completedA&&completedB){
      // Older cards have no completion timestamp; use their latest saved activity as a fallback.
      const ageDiff=(cardLastCompletedAt(a)||cardLegacyActivityAt(a))-(cardLastCompletedAt(b)||cardLegacyActivityAt(b));
      if(ageDiff)return ageDiff;
      const countDiff=completedA-completedB;
      if(countDiff)return countDiff;
    }
  }
  const factor=mode==='oldest'||mode==='new-oldest'?1:-1;
  return factor*(cardCreatedAt(a)-cardCreatedAt(b))||a.form.localeCompare(b.form,'en');
}
