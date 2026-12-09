import test from 'node:test';
import assert from 'node:assert/strict';
import {splitParagraphSentences,paragraphSentencePairs,normalizedWritingAnswer,gradeParagraphSentences,sentenceRetryText,paragraphRetryText} from './paragraph-practice.js';

test('a paragraph keeps context while answers align by sentence',()=>{
  assert.deepEqual(splitParagraphSentences('첫 문장입니다. 두 번째 문장입니다.'),['첫 문장입니다.','두 번째 문장입니다.']);
  const pairs=paragraphSentencePairs('첫 문장입니다. 두 번째 문장입니다.','This is first. This is second.');
  assert.equal(pairs.length,2);
  assert.equal(pairs[1].english,'This is second.');
});

test('legacy paragraphs with different sentence counts stay usable',()=>{
  const pairs=paragraphSentencePairs('하나. 둘.','One combined sentence.');
  assert.equal(pairs.length,1);
  assert.equal(pairs[0].combined,true);
});

test('exact answer checks ignore case and punctuation',()=>{
  assert.equal(normalizedWritingAnswer('  It’s useful! '),normalizedWritingAnswer("it's useful."));
});

test('grading retains right sentences and retries only wrong ones',()=>{
  const pairs=paragraphSentencePairs('첫째. 둘째. 셋째.','First. Second. Third.');
  const first=gradeParagraphSentences(pairs,['First.','Other.','Third.']);
  assert.deepEqual(first.correctIndices,[0,2]);
  assert.deepEqual(first.wrongIndices,[1]);
  const second=gradeParagraphSentences(pairs,['First.','Second.','Third.'],first.correctIndices);
  assert.deepEqual(second.correctIndices,[0,1,2]);
  assert.deepEqual(second.wrongIndices,[]);
});

test('one paragraph keeps correct sentences and blanks only wrong positions',()=>{
  const pairs=paragraphSentencePairs('첫째. 둘째. 셋째.','First. Second. Third.');
  const first=splitParagraphSentences('First. Other. Third.');
  const grade=gradeParagraphSentences(pairs,first);
  const retry=paragraphRetryText(pairs,first,grade.correctIndices);
  assert.equal(retry,'First. ________. Third.');
  const second=splitParagraphSentences(retry.replace('________.', 'Second.'));
  assert.deepEqual(gradeParagraphSentences(pairs,second,grade.correctIndices).correctIndices,[0,1,2]);
});

test('retry keeps matching phrases inside a wrong sentence',()=>{
  assert.equal(sentenceRetryText('There was a rise in prices.','There was a rise in costs.'),'There was a rise in ________.');
  assert.equal(sentenceRetryText('There was a sharp rise in costs.','There was a rise in costs.'),'There was a ________ rise in costs.');
  const pairs=paragraphSentencePairs('하나. 둘.','There was a rise in costs. It helped.');
  const retry=paragraphRetryText(pairs,[],[],['There was a rise in prices.','It hurt.']);
  assert.equal(retry,'There was a rise in ________. It ________.');
  assert.deepEqual(gradeParagraphSentences(pairs,splitParagraphSentences(retry)).missingIndices,[0,1]);
});

test('an empty underlined sentence is still missing despite fixed punctuation',()=>{
  const pairs=paragraphSentencePairs('한 문장.','One sentence.');
  assert.deepEqual(gradeParagraphSentences(pairs,['.']).missingIndices,[0]);
});
