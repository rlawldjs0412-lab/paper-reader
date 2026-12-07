export const PURPOSES=['read','write','speak'];
export const PURPOSE_LABELS={read:'to read',write:'to write',speak:'to speak'};
const SOURCE_DEFAULT={academic:'read',news:'read',essays:'write',scripts:'speak'};

export function normalizePurposes(value){
  const items=Array.isArray(value)?value:[];
  return PURPOSES.filter(purpose=>items.includes(purpose));
}

export function mergePurposeTags(existing,incoming){
  return normalizePurposes([...(existing||[]),...(incoming||[])]);
}

export function parsePurposeTags(value){
  if(!String(value||'').trim())return [];
  const tokens=String(value).toLowerCase().split(/[,;/]+/).map(part=>part.trim());
  const map={'to read':'read',read:'read','읽기':'read','to write':'write',write:'write','쓰기':'write','to speak':'speak',speak:'speak','말하기':'speak'};
  const parsed=tokens.map(token=>map[token]);
  if(parsed.some(token=>!token))return null;
  return normalizePurposes(parsed);
}

export function entryPurposes(entry,category,type){
  if(type==='words'||entry?.kind==='word')return [];
  if(Array.isArray(entry?.purposes))return normalizePurposes(entry.purposes);
  return SOURCE_DEFAULT[category]?[SOURCE_DEFAULT[category]]:[];
}

export function cardPurposes(card){
  if(card.type==='words')return [];
  return PURPOSES.filter(purpose=>card.sources.some(source=>entryPurposes(source.note||source.entry,source.item?.category||card.category,card.type).includes(purpose)));
}

export function setCardPurposes(card,purposes){
  if(card.type==='words')return [];
  const normalized=normalizePurposes(purposes);
  for(const source of card.sources)(source.note||source.entry).purposes=[...normalized];
  return normalized;
}

export function migratePurposeTags(data){
  let count=0;
  for(const item of data.materials||[]){
    for(const entry of item.expressions||[]){
      if('englishDefinition' in entry){delete entry.englishDefinition;count++}
      const type=entry.kind==='memo'||entry.kind==='revision'?null:entry.kind==='sentence'||entry.kind==='mimic'?'sentences':entry.kind==='word'||entry.kind==='expression'&&entry.studyType!=='expression'&&/^[\p{L}-]+$/u.test(entry.quote||'')?'words':'expressions';
      if(type==='words'){if('purposes' in entry){delete entry.purposes;count++}continue}
      if(!type)continue;
      if(!Array.isArray(entry.purposes)){entry.purposes=entryPurposes(entry,item.category,type);count++}
    }
  }
  for(const [id,notes] of Object.entries(data.notes||{})){
    for(const note of notes){
      if('englishDefinition' in note){delete note.englishDefinition;count++}
      if(note.type==='word'){if('purposes' in note){delete note.purposes;count++}continue}
      if(!['expression','sentence'].includes(note.type)||Array.isArray(note.purposes))continue;
      note.purposes=['read'];count++;
    }
  }
  return count;
}
