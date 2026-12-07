import test from 'node:test';
import assert from 'node:assert/strict';
import {applyStudyCleanup,compactDeletedMaterials,mergeStudyCleanup} from './study-cleanup.js';

test('remote cleanup survives stale local data and keeps unrelated questions',()=>{
  const studyCleanup=mergeStudyCleanup({speakEntryIds:['speak'],readWritingQuestionIds:['read-q']},{});
  const data={studyCleanup,materials:[{expressions:[
    {id:'speak',practiceQuestions:[{id:'speak-q'}]},
    {id:'read',practiceQuestions:[{id:'read-q'}],readingQuestions:[{id:'reading-q'}]},
    {id:'write',practiceQuestions:[{id:'write-q'}]}
  ]}]};
  assert.equal(applyStudyCleanup(data),2);
  assert.deepEqual(data.materials[0].expressions.map(entry=>entry.id),['read','write']);
  assert.deepEqual(data.materials[0].expressions[0].practiceQuestions,[]);
  assert.deepEqual(data.materials[0].expressions[0].readingQuestions,[{id:'reading-q'}]);
  assert.deepEqual(data.materials[0].expressions[1].practiceQuestions,[{id:'write-q'}]);
});

test('deleted materials keep only fields needed to block an older copy',()=>{
  const data={materials:[{id:'old',category:'news',deletedAt:20,updatedAt:20,body:'private text',expressions:[{id:'e'}]},{id:'live',category:'essays',body:'keep'}]};
  assert.equal(compactDeletedMaterials(data),1);
  assert.deepEqual(data.materials[0],{id:'old',category:'news',deletedAt:20,updatedAt:20});
  assert.equal(data.materials[1].body,'keep');
});
