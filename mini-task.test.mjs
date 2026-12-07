import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleCards,parseMiniTask} from './mini-task.js';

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
