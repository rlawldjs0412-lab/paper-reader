import test from 'node:test';
import assert from 'node:assert/strict';
import {paragraphWordParts,gradeParagraphWords} from './paragraph-practice.js';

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
