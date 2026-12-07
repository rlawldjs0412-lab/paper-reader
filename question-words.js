import {isSingleWord} from './expression-import.js';

export const isEnglishWord=value=>isSingleWord(value)&&/^[A-Za-z]+(?:[-’'][A-Za-z]+)*$/.test(String(value||'').trim());

export function saveQuestionWord(words,{quote,form,meaning,context},now=Date.now()){
  const surface=String(quote||'').trim(),lemma=String(form||'').trim(),definition=String(meaning||'').trim(),sentence=String(context||'').trim();
  if(!isEnglishWord(surface)||!isEnglishWord(lemma))throw Error('본문형과 원형에는 영어 단어 하나씩 적어 주세요.');
  const key=[lemma,surface,sentence].map(value=>value.toLocaleLowerCase('en')).join('|');
  const previous=words.find(word=>word.id===key);
  if(previous){Object.assign(previous,{meaning:definition,updatedAt:now});return previous}
  const word={id:key,kind:'word',quote:surface,form:lemma,meaning:definition,context:sentence,createdAt:now,updatedAt:now};
  words.push(word);
  return word;
}
