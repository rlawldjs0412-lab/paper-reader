import test from 'node:test';
import assert from 'node:assert/strict';
import {createWordMemorySession,wordMemoryStatus,wordMemoryActive,completeWordMemorySession,wordAnswerMatches,updateWordMemory,gradeWordMemoryRound,retryWrongWordRound,mergeWordMemory,wordMemoryCandidates,wordMasteryColor,updateWordMastery,mergeWordMastery,restoreWrongWordColors} from './word-memory.js';

const words=(...ids)=>ids.map(id=>({id,type:'words'}));

test('batch grading removes correct words and retries wrong words together',()=>{
  const cards=[{id:'a',type:'words',form:'counter'},{id:'b',type:'words',form:'disparity'}];
  const start=createWordMemorySession(cards,'new',100,'batch');
  const first=gradeWordMemoryRound(start,{},cards,{a:'counter',b:'wrong'},200);
  assert.deepEqual(first.session.cardIds.filter(id=>wordMemoryStatus(first.session,id)!=='done'),['b']);
  assert.equal(first.mastery.a.color,'green');
  assert.equal(first.mastery.b.color,'yellow');
  const retried=retryWrongWordRound(first.session,300);
  assert.equal(wordMemoryStatus(retried,'b'),'pending');
  const second=gradeWordMemoryRound(retried,first.mastery,cards,{b:'disparity'},400);
  assert.deepEqual(second.session.cardIds.filter(id=>wordMemoryStatus(second.session,id)!=='done'),[]);
  assert.equal(second.mastery.b.color,'yellow');
});

test('retry shuffles wrong cards and preserves their order when syncing',()=>{
  const cards=words('a','b','c','d');
  let session=createWordMemorySession(cards,'new',100,'shuffled');
  for(const id of ['a','b','c'])session=updateWordMemory(session,id,'wrong',200);
  const retried=retryWrongWordRound(session,300,()=>0.999,['c','a','b']);
  assert.deepEqual(retried.roundOrder,['a','b','c']);
  assert.notDeepEqual(retried.roundOrder,['c','a','b']);
  assert.equal(wordMemoryStatus(retried,'d'),'pending');
  assert.deepEqual(mergeWordMemory(session,retried).roundOrder,retried.roundOrder);
});

test('session freezes current words and resumes results without adding later words',()=>{
  const session=createWordMemorySession(words('a','b'),'new',100,'session');
  const graded=updateWordMemory(session,'a','done',200);
  assert.deepEqual(graded.cardIds,['a','b']);
  assert.equal(wordMemoryStatus(graded,'a'),'done');
  assert.equal(wordMemoryStatus(graded,'b'),'pending');
  assert.equal(wordMemoryActive(graded),true);
  assert.equal(updateWordMemory(graded,'new','done',300),graded);
  assert.deepEqual(createWordMemorySession(words('a','b','new'),'new',400,'new-session').cardIds,['a','b','new']);
});

test('completed session closes without reviving after sync',()=>{
  const session=createWordMemorySession(words('a'),'new',100,'session');
  const completed=completeWordMemorySession(updateWordMemory(session,'a','done',200),300);
  assert.equal(wordMemoryActive(completed),false);
  assert.equal(wordMemoryActive(mergeWordMemory(session,completed)),false);
});

test('wrong answer stays visible until retry and exact word matches ignore case and spaces',()=>{
  const session=updateWordMemory(createWordMemorySession(words('a'),'new',100,'session'),'a','wrong',200);
  assert.equal(wordMemoryStatus(session,'a'),'wrong');
  assert.equal(restoreWrongWordColors({},session).a.color,'yellow');
  assert.equal(wordMemoryStatus(updateWordMemory(session,'a','pending',300),'a'),'pending');
  assert.equal(wordAnswerMatches('  DISPARITY  ','disparity'),true);
  assert.equal(wordAnswerMatches('different','disparity'),false);
});

test('sync merges grades from the same session by update time',()=>{
  const base=createWordMemorySession(words('a','b'),'new',100,'session');
  const remote=updateWordMemory(base,'a','done',200);
  const local=updateWordMemory(base,'b','wrong',250);
  const merged=mergeWordMemory(remote,local);
  assert.equal(wordMemoryStatus(merged,'a'),'done');
  assert.equal(wordMemoryStatus(merged,'b'),'wrong');
});

test('first try is green, mistakes stay yellow, and green review can demote',()=>{
  const base=createWordMemorySession(words('a','b'),'new',100,'session');
  const first=updateWordMemory(base,'a','done',200);
  const retry=updateWordMemory(updateWordMemory(base,'b','wrong',210),'b','done',220);
  let mastery=updateWordMastery({},first,'a',230);
  mastery=updateWordMastery(mastery,retry,'b',240);
  assert.equal(wordMasteryColor(mastery,'a'),'green');
  assert.equal(wordMasteryColor(mastery,'b'),'yellow');
  assert.equal(wordMasteryColor(mastery,'new'),'unseen');
  assert.deepEqual(wordMemoryCandidates(words('a','b'),'green',mastery).map(card=>card.id),['a']);
  assert.deepEqual(wordMemoryCandidates(words('a','b'),'yellow',mastery).map(card=>card.id),['b']);
  assert.deepEqual(wordMemoryCandidates(words('a','b','new'),'yellow',mastery).map(card=>card.id),['b']);
  assert.deepEqual(wordMemoryCandidates(words('a','b','new'),'new',mastery).map(card=>card.id),['new']);
  const greenReview=updateWordMemory(updateWordMemory(createWordMemorySession(words('a'),'green',300,'review'),'a','wrong',310),'a','done',320);
  mastery=updateWordMastery(mastery,greenReview,'a',330);
  assert.equal(wordMasteryColor(mastery,'a'),'yellow');
  assert.equal(mergeWordMastery({a:{color:'green',updatedAt:200}},mastery).a.color,'yellow');
});
