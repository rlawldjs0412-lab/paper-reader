import test from 'node:test';
import assert from 'node:assert/strict';
import {koreaDateKey,cardAddedInRange} from './added-date-filter.js';

const date=value=>Date.parse(value);
const card=(...dates)=>({sources:dates.map(createdAt=>({entry:{createdAt}}))});

test('today uses Korea dates across the UTC midnight boundary',()=>{
  assert.equal(koreaDateKey(date('2026-12-07T15:00:00Z')),'2026-12-08');
  assert.equal(koreaDateKey(date('2026-12-08T14:59:59Z')),'2026-12-08');
  assert.equal(koreaDateKey(date('2026-12-08T15:00:00Z')),'2026-12-09');
});

test('one day and several day ranges include cards with any source added then',()=>{
  const grouped=card(date('2026-12-06T10:00:00Z'),date('2026-12-08T01:00:00Z'));
  assert.equal(cardAddedInRange(grouped,'2026-12-08','2026-12-08'),true);
  assert.equal(cardAddedInRange(grouped,'2026-12-07','2026-12-08'),true);
  assert.equal(cardAddedInRange(grouped,'2026-12-09','2026-12-09'),false);
});
