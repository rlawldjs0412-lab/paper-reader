import test from 'node:test';
import assert from 'node:assert/strict';
import {saveQuestionWord} from './question-words.js';

test('question words keep the observed form and group under a lemma',()=>{
  const words=[];
  const saved=saveQuestionWord(words,{quote:'went',form:'go',meaning:'가다',context:'She went home.'},100);
  assert.equal(saved.quote,'went');assert.equal(saved.form,'go');assert.equal(saved.context,'She went home.');
  saveQuestionWord(words,{quote:'went',form:'go',meaning:'이동하다',context:'She went home.'},200);
  assert.equal(words.length,1);assert.equal(words[0].meaning,'이동하다');
  assert.equal(saveQuestionWord(words,{quote:'goes',form:'go',context:'She goes home.'}).meaning,'');
  assert.throws(()=>saveQuestionWord(words,{quote:'two words',form:'go',meaning:'가다'}));
  assert.throws(()=>saveQuestionWord(words,{quote:'갔다',form:'go',meaning:'가다'}));
});
