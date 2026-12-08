const KOREA_OFFSET=9*60*60*1000;

export function koreaDateKey(timestamp){
  const value=Number(timestamp);
  return Number.isFinite(value)&&value>0?new Date(value+KOREA_OFFSET).toISOString().slice(0,10):'';
}

export function cardAddedInRange(card,from,to){
  if(!from||!to||from>to)return false;
  return card.sources.some(source=>{
    const entry=source.note||source.entry;
    const date=koreaDateKey(entry?.createdAt||source.item?.createdAt);
    return date&&date>=from&&date<=to;
  });
}
