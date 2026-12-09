import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_ESSAY_TOPICS,essayTopicsWithChanges,weeklyEssayCandidates,pickWeeklyEssayCards,expressionUsedInEssay} from './weekly-essay.js';
import {koreaWeekStart} from './mini-task.js';

const makeCard=(id,createdAt)=>({id,type:'expressions',sources:[{entry:{createdAt}}]});

test('preloaded essay topics span ten domains and can be extended',()=>{
  assert.equal(DEFAULT_ESSAY_TOPICS.length,100);
  assert.equal(new Set(DEFAULT_ESSAY_TOPICS.map(topic=>topic.domain)).size,10);
  assert.equal(essayTopicsWithChanges([{id:'custom',domain:'Education',prompt:'Should libraries stay open longer?'}]).length,101);
});

test('weekly candidates include current cards and unfinished carryovers',()=>{
  const now=Date.UTC(2026,11,9,6),week=koreaWeekStart(now);
  const cards=[makeCard('fresh',week+1000),makeCard('carry',week-1000),makeCard('used',week-2000)];
  const tasks=[
    ...cards.map(card=>({purpose:'write',cardIds:[card.id],attempts:[{at:week+100}]})),
    {kind:'weekly-essay',completedAt:week-3000,cardIds:['used']}
  ];
  const result=weeklyEssayCandidates(cards,tasks,now);
  assert.deepEqual(result.fresh.map(card=>card.id),['fresh']);
  assert.deepEqual(result.carryover.map(card=>card.id),['carry']);
  assert.deepEqual(result.repeated.map(card=>card.id),['used']);
});

test('selection alternates fresh and carryover, using all when fewer than thirty',()=>{
  const candidates={fresh:[makeCard('a',1),makeCard('b',1)],carryover:[makeCard('c',1)]};
  const picked=pickWeeklyEssayCards(candidates,30,()=>0).map(card=>card.id);
  assert.equal(picked[1],'c');
  assert.deepEqual(new Set(picked),new Set(['a','b','c']));
});

test('literal expressions are detected but placeholder patterns need manual confirmation',()=>{
  assert.equal(expressionUsedInEssay('By contrast,','By contrast, the policy worked.'),true);
  assert.equal(expressionUsedInEssay('link A to B','We linked the issue to the policy.'),false);
});

test('completed fresh expressions leave the next weekly task pool',()=>{
  const now=Date.UTC(2026,11,9,6),week=koreaWeekStart(now);
  const cards=[makeCard('done',week+1000),makeCard('next',week+2000)];
  const tasks=[
    ...cards.map(card=>({purpose:'write',cardIds:[card.id],attempts:[{at:week+100}]})),
    {kind:'weekly-essay',completedAt:week+3000,cardIds:['done']}
  ];
  assert.deepEqual(weeklyEssayCandidates(cards,tasks,now).fresh.map(card=>card.id),['next']);
});

test('only completed writing practice qualifies and used cards return after pending cards',()=>{
  const now=Date.UTC(2026,11,9,6),week=koreaWeekStart(now);
  const cards=[makeCard('done',week+1000),makeCard('pending',week+2000),makeCard('incomplete',week+3000)];
  const tasks=[
    {purpose:'write',cardIds:['done','pending'],attempts:[{at:week+100}]},
    {purpose:'write',cardIds:['incomplete'],attempts:[]},
    {kind:'weekly-essay',completedAt:week+4000,cardIds:['done']}
  ];
  const candidates=weeklyEssayCandidates(cards,tasks,now);
  assert.deepEqual(candidates.fresh.map(card=>card.id),['pending']);
  assert.deepEqual(candidates.repeated.map(card=>card.id),['done']);
  assert.deepEqual(pickWeeklyEssayCards(candidates,30,()=>0).map(card=>card.id),['pending','done']);
});
