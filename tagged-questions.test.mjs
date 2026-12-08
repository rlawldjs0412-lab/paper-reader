import test from 'node:test';
import assert from 'node:assert/strict';
import {matchPracticeQuestions,parseTaggedQuestions} from './practice-questions.js';

test('one paste accepts reading, writing and speaking questions',()=>{
  const parsed=parseTaggedQuestions('to read | reduce waste | Cities [[reduce waste]] by recycling. | Recycling helps cities make less waste. | Cities grow larger. | Recycling stops. | Cities need waste.\nto write | reduce waste | We should reduce waste. | 우리는 쓰레기를 줄여야 한다.\nto speak | reduce waste | How do you reduce waste at home? | I reduce waste by recycling at home. | 집에서 재활용하는 방법을 한 문장으로 답하세요.');
  assert.deepEqual(parsed.errors,[]);
  assert.deepEqual(parsed.rows.map(row=>row.purpose),['read','write','speak']);
  assert.equal(parsed.rows[2].question,'How do you reduce waste at home?');
  assert.equal(parsed.rows[2].guidance,'집에서 재활용하는 방법을 한 문장으로 답하세요.');
  assert.equal(parsed.rows[2].answer,'I reduce waste by recycling at home.');
});

test('speaking paste requires an English question, Korean guidance, and an English answer',()=>{
  const parsed=parseTaggedQuestions('to speak | reduce waste | 집에서는 어떻게 줄이나요? | 재활용한다고 답하세요. | I recycle.\nto speak | reduce waste | How do you reduce waste? | 재활용한다고 답하세요.');
  assert.equal(parsed.errors.length,2);
  assert.deepEqual(parsed.rows,[]);
});

test('a pasted writing question matches a card even when its tag differs and it has questions',()=>{
  const parsed=parseTaggedQuestions('to write | reduce waste | We should reduce waste. | 우리는 쓰레기를 줄여야 한다.');
  const card={id:'card',type:'expressions',category:'news',form:'reduce waste',sources:[{item:{category:'news'},entry:{purposes:['read'],practiceQuestions:[{id:'existing'}]}}]};
  assert.equal(matchPracticeQuestions(parsed.rows,[card],'all').matches.length,1);
});

test('legacy speaking paste still maps guidance and answer correctly',()=>{
  const parsed=parseTaggedQuestions('to speak | reduce waste | How do you reduce waste? | 재활용한다고 답하세요. | I recycle.');
  assert.deepEqual(parsed.errors,[]);
  assert.equal(parsed.rows[0].guidance,'재활용한다고 답하세요.');
  assert.equal(parsed.rows[0].answer,'I recycle.');
});
