import test from 'node:test';
import assert from 'node:assert/strict';
import {addWritingQuestion,deleteWritingQuestion,updateWritingQuestion,writingQuestionRows} from './writing-question-management.js';
import {applyStudyCleanup,mergeStudyCleanup} from './study-cleanup.js';

test('questions from every source of a card can be edited and deleted separately',()=>{
  const first={practiceQuestions:[{id:'q1',english:'Old',korean:'옛 문장'}]};
  const second={practiceQuestions:[{id:'q2',english:'Second',korean:'둘째'}]};
  const card={sources:[{entry:first},{entry:second}]};
  assert.deepEqual(writingQuestionRows(card).map(row=>row.question.id),['q1','q2']);
  assert(updateWritingQuestion(second.practiceQuestions[0],' Revised ',' 수정 ',12));
  assert.equal(second.practiceQuestions[0].english,'Revised');
  assert.equal(addWritingQuestion(first,' New ',' 새 문장 ','q3',15)?.id,'q3');
  const cleanup={};
  assert(deleteWritingQuestion(first,'q1',cleanup));
  assert.deepEqual(first.practiceQuestions.map(question=>question.id),['q3']);
  assert.deepEqual(cleanup.readWritingQuestionIds,['q1']);
  const stale={studyCleanup:mergeStudyCleanup(cleanup,{}),materials:[{expressions:[{practiceQuestions:[{id:'q1'},{id:'q3'}]}]}]};
  applyStudyCleanup(stale);
  assert.deepEqual(stale.materials[0].expressions[0].practiceQuestions,[{id:'q3'}]);
});

test('blank questions cannot be added or saved',()=>{
  const entry={practiceQuestions:[]};
  assert.equal(addWritingQuestion(entry,' ','한국어','q1'),null);
  assert.equal(entry.practiceQuestions.length,0);
  const question={english:'Original',korean:'원래'};
  assert.equal(updateWritingQuestion(question,'New',' '),false);
  assert.equal(question.english,'Original');
});
