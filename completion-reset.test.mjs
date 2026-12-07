import test from 'node:test';
import assert from 'node:assert/strict';
import {clearOldReadCompletions} from './completion-reset.js';

test('old read completions cannot return through a stale local copy',()=>{
  const data={readCompletionResetAt:200,materials:[{category:'news',expressions:[
    {purposes:['read'],practiceCompletions:2,practiceLastCompletedAt:100,practiceLastStudiedAt:110},
    {purposes:['write'],practiceCompletions:3,practiceLastCompletedAt:100},
    {purposes:['read','write'],practiceCompletions:1,practiceLastCompletedAt:250,practiceLastStudiedAt:250}
  ]}]};
  assert.equal(clearOldReadCompletions(data),1);
  assert.equal(data.materials[0].expressions[0].practiceCompletions,undefined);
  assert.equal(data.materials[0].expressions[0].practiceLastStudiedAt,undefined);
  assert.equal(data.materials[0].expressions[1].practiceCompletions,3);
  assert.equal(data.materials[0].expressions[2].practiceCompletions,1);
});
