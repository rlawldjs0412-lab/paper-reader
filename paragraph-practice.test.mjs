import test from 'node:test';
import assert from 'node:assert/strict';
import {parallelWritingParagraphs,parallelWritingSentences,paragraphWordParts,gradeParagraphWords} from './paragraph-practice.js';

test('answer review pairs English and Korean sentences inside one paragraph',()=>{
  assert.deepEqual(parallelWritingSentences('First sentence. Second sentence.','첫 문장이다. 두 번째 문장이다.'),[
    {english:'First sentence.',korean:'첫 문장이다.'},
    {english:'Second sentence.',korean:'두 번째 문장이다.'}
  ]);
});

test('answer review keeps a paragraph together when sentence counts differ',()=>{
  assert.deepEqual(parallelWritingSentences('First. Second.','한 문장으로 번역했다.'),[
    {english:'First. Second.',korean:'한 문장으로 번역했다.'}
  ]);
});

test('Korean and English paragraphs stay paired in source order',()=>{
  const english='First one.\n\nSecond two.',korean='첫째.\n\n둘째.';
  const pairs=parallelWritingParagraphs(english,korean);
  assert.deepEqual(pairs,[
    {english:'First one.',korean:'첫째.'},
    {english:'Second two.',korean:'둘째.'}
  ]);
  assert.deepEqual(pairs.flatMap(pair=>paragraphWordParts(pair.english).slots.map(slot=>slot.word)),paragraphWordParts(english).slots.map(slot=>slot.word));
});

test('unequal paragraph counts stay together instead of pairing the wrong text',()=>{
  assert.deepEqual(parallelWritingParagraphs('First.\n\nSecond.','한 문단.'),[
    {english:'First.\n\nSecond.',korean:'한 문단.'}
  ]);
});

test('reference text creates one word slot per word and preserves punctuation',()=>{
  const {slots,after}=paragraphWordParts('A rise in costs. It helped.');
  assert.deepEqual(slots.map(slot=>slot.word),['A','rise','in','costs','It','helped']);
  assert.equal(slots[4].before,'. ');
  assert.equal(after,'.');
});

test('each word is graded separately and correct words survive a retry',()=>{
  const {slots}=paragraphWordParts('There was a rise in costs.');
  const first=gradeParagraphWords(slots,['There','was','a','rise','in','prices']);
  assert.deepEqual(first.correctIndices,[0,1,2,3,4]);
  assert.deepEqual(first.wrongIndices,[5]);
  const second=gradeParagraphWords(slots,['There','was','a','rise','in','costs'],first.correctIndices);
  assert.deepEqual(second.correctIndices,[0,1,2,3,4,5]);
});

test('empty word slots are reported before grading',()=>{
  const {slots}=paragraphWordParts('A rise in costs.');
  assert.deepEqual(gradeParagraphWords(slots,['A','rise','','costs']).missingIndices,[2]);
});
