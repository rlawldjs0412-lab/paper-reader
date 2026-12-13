import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_ESSAY_TOPICS,essayTopicDomains,parseEssayTopics,essayTopicsWithChanges,weeklyEssayCandidates,pickWeeklyEssayCards,expressionUsedInEssay} from './weekly-essay.js';
import {koreaWeekStart} from './mini-task.js';

const makeCard=(id,createdAt)=>({id,type:'expressions',sources:[{entry:{createdAt}}]});

test('topic lines support multiple tags and old single-tag topics',()=>{
  const parsed=parseEssayTopics('Education, Technology | Should schools use AI?\nHealth | Is sleep important?');
  assert.deepEqual(parsed.errors,[]);assert.deepEqual(parsed.topics[0].domains,['Education','Technology']);
  assert.deepEqual(essayTopicDomains({domain:'Education'}),['Education']);
  assert.ok(essayTopicDomains(parsed.topics[0]).includes('Technology'));
});
test('topic paste permits new tags and rejects malformed rows',()=>{
  assert.deepEqual(parseEssayTopics('Education, Culture | Question?').topics[0].domains,['Education','Culture']);
  assert.equal(parseEssayTopics('Question without tags').errors.length,1);
});

test('essay topics start empty and accept user-created topics',()=>{
  assert.equal(DEFAULT_ESSAY_TOPICS.length,0);
  assert.equal(essayTopicsWithChanges([{id:'custom',domain:'Education',prompt:'Should libraries stay open longer?'}]).length,1);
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
