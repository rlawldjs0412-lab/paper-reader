import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTaggedQuestions} from './practice-questions.js';

test('one paste accepts reading, writing and speaking questions',()=>{
  const parsed=parseTaggedQuestions('to read | reduce waste | Cities [[reduce waste]] by recycling. | Recycling helps cities make less waste. | Cities grow larger. | Recycling stops. | Cities need waste.\nto write | reduce waste | We should reduce waste. | 우리는 쓰레기를 줄여야 한다.\nto speak | reduce waste | 친구와 쓰레기를 줄이는 방법을 이야기해 보세요.');
  assert.deepEqual(parsed.errors,[]);
  assert.deepEqual(parsed.rows.map(row=>row.purpose),['read','write','speak']);
  assert.equal(parsed.rows[2].prompt,'친구와 쓰레기를 줄이는 방법을 이야기해 보세요.');
});
