import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleCards,koreaWeekStart,parseMiniTask,weeklyMiniCoverage} from './mini-task.js';

const card=(id,category,purposes,completions=0,date=0)=>({id,type:'expressions',form:id,sources:[{item:{category},entry:{purposes,practiceCompletions:completions,practiceLastStudiedAt:date}}]});
test('purpose filtering keeps overlapping tags and new/review card order',()=>{
  const cards=[card('a','news',['read','write']),card('b','essays',['write'],2,100),card('c','scripts',['speak'],1,50),card('d','news',['read'],1,10)];
  assert.deepEqual(eligibleCards(cards,{purpose:'write',mode:'new'}).map(item=>item.id),['a']);
  assert.deepEqual(eligibleCards(cards,{purpose:'read',source:'news'}).map(item=>item.id),['a','d']);
  assert.deepEqual(eligibleCards(cards,{purpose:'write',mode:'review'}).map(item=>item.id),['b']);
});

test('paste formats validate three reading questions and writing/speaking tasks',()=>{
  assert.equal(parseMiniTask('Title | Paragraph | Q1 | A1 | Q2 | A2 | Q3 | A3','read').questions.length,3);
  assert.equal(parseMiniTask('Title | Paragraph | Q1 | A1','read'),null);
  assert.equal(parseMiniTask('Title | 한국어 | English','write').english,'English');
  assert.equal(parseMiniTask('Title | Topic | Ideas','speak').guide,'Ideas');
});

test('weekly coverage counts completed tasks, carries unfinished cards, and allows repeated cards',()=>{
  const monday=Date.parse('2026-12-06T15:00:00Z');
  assert.equal(koreaWeekStart(Date.parse('2026-12-06T14:59:59Z')),monday-7*86400000);
  assert.equal(koreaWeekStart(monday),monday);
  const older=card('older','news',['read']),fresh=card('fresh','news',['read']),done=card('done','news',['read']),other=card('other','essays',['write']);
  older.sources[0].entry.createdAt=monday-86400000;
  fresh.sources[0].entry.createdAt=monday+1000;
  done.sources[0].entry.createdAt=monday+2000;
  other.sources[0].entry.createdAt=monday+3000;
  const task={purpose:'read',cardIds:['done','older'],attempts:[{at:monday+4000}]};
  const coverage=weeklyMiniCoverage([older,fresh,done,other],[task,{...task,attempts:[]}],'read',monday+5000,0);
  assert.equal(coverage.addedThisWeek,2);
  assert.equal(coverage.coveredThisWeek,1);
  assert.equal(coverage.carryover,0);
  assert.deepEqual([...coverage.pendingIds],['fresh']);
  assert.equal(weeklyMiniCoverage([older,fresh,done],[],'read',monday+5000,0).carryover,1);
  assert.equal(weeklyMiniCoverage([older,fresh,done],[],'read',monday+5000).carryover,0);
});

test('grouped card coverage recognizes a legacy card id',()=>{
  const now=Date.parse('2026-12-07T12:00:00Z');
  const grouped=card('new-id','news',['read']);grouped.legacyIds=['old-id'];grouped.sources[0].entry.createdAt=now-1000;
  assert.equal(weeklyMiniCoverage([grouped],[{purpose:'read',cardIds:['old-id'],attempts:[{at:now}]}],'read',now).remaining,0);
});
