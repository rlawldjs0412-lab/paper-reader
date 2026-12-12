import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWeeklyReading} from './weekly-reading.js';

const makeTask=()=>({title:'Test',passage:'A paragraph.',questions:[...Array.from({length:6},()=>({type:'ox',question:'True?',answer:'O',evidence:'A paragraph.'})),...Array.from({length:6},()=>({type:'short',question:'What?',answer:'one two three',evidence:'A paragraph.'}))],summary:{question:'A ____ and ____.',answers:['first','second']}});
test('recognizes six O/X and six short questions plus a summary',()=>assert.equal(parseWeeklyReading(JSON.stringify(makeTask())).questions.length,12));
test('rejects missing questions, long answers and mismatched summary blanks',()=>{
  const missing=makeTask();missing.questions.pop();assert.equal(parseWeeklyReading(JSON.stringify(missing)),null);
  const long=makeTask();long.questions[6].answer='one two three four';assert.equal(parseWeeklyReading(JSON.stringify(long)),null);
  const summary=makeTask();summary.summary.answers.pop();assert.equal(parseWeeklyReading(JSON.stringify(summary)),null);
  assert.equal(parseWeeklyReading('{"questions":{}}'),null);
});
