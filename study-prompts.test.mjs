import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyWritingPrompt,dailyReadingPrompt,missingQuestionTags,bulkTaggedQuestionPrompt,miniTaskPrompt} from './study-prompts.js';

test('selected tag prompt excludes other missing tags on the same card',()=>{
  const card={type:'expressions',form:'make a difference',sources:[{item:{category:'scripts'},entry:{purposes:['read','speak']}}]};
  const prompt=bulkTaggedQuestionPrompt([card],'speak');
  assert.match(prompt,/make a difference \(to speak\)/);
  assert.doesNotMatch(prompt,/make a difference \(to read/);
});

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

test('reading mini task request allows a variable number of questions',()=>{
  const forms=Array.from({length:12},(_,index)=>card(`expression ${index}`,'read'));
  for(const [count,expected] of [[1,3],[5,5],[12,10]]){
    const prompt=miniTaskPrompt('read',forms.slice(0,count));
    assert.match(prompt,/^표현:/);
    assert.match(prompt,/200~900단어/);
    assert.match(prompt,/\[\[본문 구절\]\]/);
    assert.match(prompt,new RegExp(`양식 \\(${expected}문제`));
    assert.match(prompt,new RegExp(`질문${expected} \\| 답${expected}`));
  }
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
  multi.sources.push({item:{category:'essays'},entry:{kind:'expression',purposes:['write'],practiceQuestions:[{id:'write-one'}],speakingQuestions:[{id:'speak-one',question:'Did someone help you?',guidance:'친구가 도와줬다고 답하세요.',answer:'Yes, my friend helped me.'}]}});
  assert.deepEqual(missingQuestionTags(multi),['read']);
});

test('old speaking prompts need question, guidance, and answer',()=>{
  const multi=card('make a difference','speak');
  multi.sources[0].entry.speakingQuestions=[{id:'old',prompt:'친구에 관해 말해 보세요.'}];
  assert.deepEqual(missingQuestionTags(multi),['speak']);
  assert.match(bulkTaggedQuestionPrompt([multi]),/to speak \| 표현 형태 \| 영어 질문 \| 한국어 답변 방향 \| 영어 모범 답안/);
});
