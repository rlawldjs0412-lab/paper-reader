import test from 'node:test';
import assert from 'node:assert/strict';
import {backfillUndatedCompletions} from './completion-backfill.js';

test('missing completion dates are set once to today without changing known dates',()=>{
  const today=Date.parse('2026-12-08T10:00:00Z');
  const data={materials:[{expressions:[
    {practiceCompletions:1},
    {practiceCompletions:2,practiceLastStudiedAt:1},
    {practiceCompletions:1,practiceLastCompletedAt:123},
    {practiceCompletions:0}
  ]}],notes:{paper:[{practiceCompletions:3}]}};
  assert.equal(backfillUndatedCompletions(data,today),3);
  assert.equal(data.materials[0].expressions[0].practiceLastCompletedAt,today);
  assert.equal(data.materials[0].expressions[1].practiceLastCompletedAt,today);
  assert.equal(data.materials[0].expressions[1].practiceLastStudiedAt,1);
  assert.equal(data.materials[0].expressions[2].practiceLastCompletedAt,123);
  assert.equal(data.materials[0].expressions[3].practiceLastCompletedAt,undefined);
  assert.equal(data.notes.paper[0].practiceLastCompletedAt,today);
  assert.equal(backfillUndatedCompletions(data,today+1000),0);
});
