import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWeeklyReading,weeklyReadingToPassage,upgradeWeeklyReadingOptions,weeklyReadingPromptTemplate} from './weekly-reading.js';

const makeTask=()=>({title:'Test',passage:'A paragraph.',questions:[...Array.from({length:6},()=>({type:'ox',question:'True?',answer:'O',evidence:'A paragraph.'})),...Array.from({length:6},()=>({type:'short',question:'What?',answer:'one two three',evidence:'A paragraph.'}))],summary:{question:'A ____ and ____.',answers:['first','second']}});
test('recognizes six O/X and six short questions plus a summary',()=>assert.equal(parseWeeklyReading(JSON.stringify(makeTask())).questions.length,12));
test('rejects missing questions, long answers and mismatched summary blanks',()=>{
  const missing=makeTask();missing.questions.pop();assert.equal(parseWeeklyReading(JSON.stringify(missing)),null);
  const long=makeTask();long.questions[6].answer='one two three four';assert.equal(parseWeeklyReading(JSON.stringify(long)),null);
  const summary=makeTask();summary.summary.answers.pop();assert.equal(parseWeeklyReading(JSON.stringify(summary)),null);
  assert.equal(parseWeeklyReading('{"questions":{}}'),null);
});
test('converts saved task and answers to a passage without losing evidence',()=>{
  const task={...makeTask(),id:'old',createdAt:1,answers:['X'],summaryAnswers:['first']};
  const passage=weeklyReadingToPassage(task),[ox,short,summary]=passage.questionGroups;
  assert.equal(passage.id,'weekly-reading:old');assert.equal(ox.responses[ox.items[0].id],'X');
  assert.equal(short.items[0].wordLimit,3);assert.equal(summary.template,'A {{13}} and {{14}}.');
  assert.equal(summary.responses[summary.items[0].id],'first');assert.equal(passage.evidenceMarks[0].quote,'A paragraph.');
});
test('supports Not Given answers without inventing passage evidence',()=>{
  const task={...makeTask(),id:'test'};task.questions[0].answer='Not Given';task.questions[0].evidence='';
  assert.ok(parseWeeklyReading(JSON.stringify(task)));const entry=weeklyReadingToPassage(task).questionGroups[0].items[0];
  assert.equal(entry.answer,'NG');assert.ok(entry.options.some(option=>option.key==='NG'));assert.match(weeklyReadingPromptTemplate,/\{표현\}/);
});
test('adds Not Given to old weekly passage without altering saved answers',()=>{
  const task={...makeTask(),id:'old',answers:['O']},passage=weeklyReadingToPassage(task),group=passage.questionGroups[0];
  for(const item of group.items)item.options=item.options.filter(option=>option.key!=='NG');
  assert.equal(upgradeWeeklyReadingOptions(passage),true);assert.equal(group.responses[group.items[0].id],'O');
  assert.equal(upgradeWeeklyReadingOptions(passage),false);
});
