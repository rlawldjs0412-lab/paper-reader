import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePracticeQuestions,matchPracticeQuestions,blankPracticeSentence} from './practice-questions.js';

test('bulk rows attach multiple questions to one saved form',()=>{
  const parsed=parsePracticeQuestions('A is used to calculate B | This formula is used to calculate speed. | 이 공식은 속도를 계산한다.\nA is used to calculate B | This method is used to calculate costs. | 이 방법은 비용을 계산한다.');
  assert.deepEqual(parsed.errors,[]);
  const card={form:'A is used to calculate B'};
  const matched=matchPracticeQuestions(parsed.rows,[card]);
  assert.deepEqual(matched.errors,[]);
  assert.equal(matched.matches.length,2);
  assert.ok(matched.matches.every(row=>row.card===card));
});

test('bad rows and unmatched forms block import',()=>{
  assert.equal(parsePracticeQuestions('form | only two').errors.length,1);
  const parsed=parsePracticeQuestions('other\tAn English sentence.\t한국어 번역');
  assert.equal(matchPracticeQuestions(parsed.rows,[{form:'saved'}]).errors.length,1);
});

test('three-line entries can be pasted without separators',()=>{
  const parsed=parsePracticeQuestions('saved form\nI use this phrase.\n나는 이 표현을 쓴다.\n\nsaved form\nI used it again.\n나는 다시 썼다.');
  assert.equal(parsed.rows.length,2);
  assert.deepEqual(parsed.errors,[]);
});

test('saved phrase becomes a blank only when it appears in the sentence',()=>{
  assert.equal(blankPracticeSentence('We wait it out.', 'wait it out'),'We ____.');
  assert.equal(blankPracticeSentence('We wait it out.', 'A is used to calculate B'),null);
});
