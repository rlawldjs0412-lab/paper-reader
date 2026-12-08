import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyWritingPrompt,dailyReadingPrompt,missingQuestionTags,bulkTaggedQuestionPrompt,miniTaskPrompt} from './study-prompts.js';

const card=(form,purpose,{completions=0,writing=[],reading=[]}={})=>({type:'expressions',form,sources:[{item:{category:purpose==='read'?'news':'essays'},entry:{kind:'expression',form,context:`A sentence with ${form}.`,purposes:[purpose],practiceCompletions:completions,practiceQuestions:writing,readingQuestions:reading}}]});

test('bulk writing requests include only to write cards',()=>{
  const prompt=dailyWritingPrompt([card('read only','read'),card('write only','write',{completions:3})]);
  assert.match(prompt,/write only/);
  assert.doesNotMatch(prompt,/read only/);
  assert.match(prompt,/2개씩/);
  assert.match(prompt,/\n\nwrite only$/);
});

test('writing requests use question count rather than completion count across sources',()=>{
  const done=card('already has a question','write',{writing:[{id:'one'}]});
  const grouped=card('another source has a question','write');
  grouped.sources.push({item:{category:'news'},entry:{kind:'expression',purposes:['write'],practiceQuestions:[{id:'two'}]}});
  const prompt=dailyWritingPrompt([done,grouped,card('studied without questions','write',{completions:4})]);
  assert.match(prompt,/studied without questions/);
  assert.doesNotMatch(prompt,/already has a question|another source has a question/);
});

test('mini task requests list forms without source sentences or tag suffixes',()=>{
  const prompt=miniTaskPrompt('speak',[card('speak only','speak')]);
  assert.match(prompt,/^speak only를 활용해서/);
  assert.doesNotMatch(prompt,/\(to speak\)|A sentence with/);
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

test('reading requests omit cards with any saved reading question',()=>{
  const prompt=dailyReadingPrompt([card('studied without questions','read',{completions:2}),card('has a question','read',{reading:[{id:'q'}]})]);
  assert.match(prompt,/studied without questions/);
  assert.doesNotMatch(prompt,/has a question/);
});

test('multi-tag cards request only tags with zero questions',()=>{
  const multi=card('have it figured out','read',{reading:[{id:'read-one'}]});
  multi.sources[0].entry.purposes=['read','write','speak'];
  assert.deepEqual(missingQuestionTags(multi),['write','speak']);
  const prompt=bulkTaggedQuestionPrompt([multi]);
  assert.match(prompt,/have it figured out \(to write, to speak\)/);
  assert.doesNotMatch(prompt,/have it figured out \(to read/);
});

test('question count is aggregated across all sources of a grouped card',()=>{
  const multi=card('across sources','read');
  multi.sources[0].entry.purposes=['read','write','speak'];
  multi.sources.push({item:{category:'essays'},entry:{kind:'expression',purposes:['write'],practiceQuestions:[{id:'write-one'}],speakingQuestions:[{id:'speak-one'}]}});
  assert.deepEqual(missingQuestionTags(multi),['read']);
});
