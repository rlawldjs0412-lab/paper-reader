import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyWritingPrompt,dailyReadingPrompt} from './study-prompts.js';

const card=(form,purpose)=>({type:'expressions',form,sources:[{item:{category:purpose==='read'?'news':'essays'},entry:{kind:'expression',form,context:`A sentence with ${form}.`,purposes:[purpose],practiceCompletions:0}}]});

test('bulk writing requests include only to write cards',()=>{
  const prompt=dailyWritingPrompt([card('read only','read'),card('write only','write')]);
  assert.match(prompt,/write only/);
  assert.doesNotMatch(prompt,/read only/);
  assert.match(prompt,/2개씩/);
});

test('bulk reading requests ask for two whole-sentence paraphrase questions',()=>{
  const prompt=dailyReadingPrompt([card('read only','read'),card('write only','write')]);
  assert.match(prompt,/read only/);
  assert.doesNotMatch(prompt,/write only/);
  assert.match(prompt,/2개씩/);
  assert.match(prompt,/같은 뜻의 문장/);
  assert.doesNotMatch(prompt,/A sentence with read only/);
  assert.match(prompt,/\n\nread only$/);
});
