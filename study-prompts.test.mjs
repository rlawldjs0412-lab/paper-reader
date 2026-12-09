import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyWritingPrompt,dailyReadingPrompt,missingQuestionTags,bulkTaggedQuestionPrompt,miniTaskPrompt,miniTaskTemplate,normalizeMiniTaskTemplate} from './study-prompts.js';

test('selected tag prompt excludes other missing tags on the same card',()=>{
  const card={type:'expressions',form:'make a difference',sources:[{item:{category:'scripts'},entry:{purposes:['read','speak']}}]};
  const prompt=bulkTaggedQuestionPrompt([card],'speak');
  assert.match(prompt,/make a difference \(to speak\)/);
  assert.doesNotMatch(prompt,/make a difference \(to read/);
});

test('writing model request stays short and migrates the previous default',()=>{
  const current=miniTaskPrompt('write',[card('make a difference','write')]);
  assert.match(current,/약 250자/);
  assert.match(current,/문단 구분을 맞춰/);
  assert.match(current,/양식: 제목 \| 영어 문단 \| 한국어 문단/);
  assert.doesNotMatch(current,/영어 문단을 먼저 작성/);
  const previous=`양식: 제목 | 영어 문단 | 한국어 문단 (영어를 먼저 쓰고 한국어로 문장별 번역, 문장 수 동일)
표현: {표현}`;
  assert.equal(normalizeMiniTaskTemplate('write',previous),miniTaskTemplate('write'));
  const previousEssayDefault='선택한 표현을 모두 사용해 공백 포함 약 250자의 자연스러운 영어 에세이를 쓰고, 문장별 한국어 번역을 붙여 주세요.\n양식: 제목 | 영어 문단 | 한국어 문단\n표현: {표현}';
  assert.equal(normalizeMiniTaskTemplate('write',previousEssayDefault),miniTaskTemplate('write'));
});

const card=(form,purpose,{completions=0,writing=[],reading=[]}={})=>({type:'expressions',form,sources:[{item:{category:purpose==='read'?'news':'essays'},entry:{kind:'expression',form,context:`A sentence with ${form}.`,purposes:[purpose],practiceCompletions:completions,practiceQuestions:writing,readingQuestions:reading}}]});

test('bulk writing requests include only to write cards',()=>{
  const prompt=dailyWritingPrompt([card('read only','read'),card('write only','write',{completions:3})]);
  assert.match(prompt,/write only/);
  assert.doesNotMatch(prompt,/read only/);
  assert.match(prompt,/2문제/);
  assert.match(prompt,/표현:\nwrite only$/);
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
  assert.match(prompt,/표현: speak only$/);
  assert.doesNotMatch(prompt,/\(to speak\)|A sentence with/);
});

test('reading mini task request allows a variable number of questions',()=>{
  const forms=Array.from({length:12},(_,index)=>card(`expression ${index}`,'read'));
  for(const count of [1,5,12]){
    const prompt=miniTaskPrompt('read',forms.slice(0,count));
    assert.match(prompt,/^양식/);
    assert.match(prompt,/표현: expression 0/);
    assert.match(prompt,/200~900단어/);
    assert.match(prompt,/3~10문제/);
    assert.match(prompt,/여러 문단 가능/);
    assert.match(prompt,/\[\[문제번호:본문 구절\]\]/);
    assert.match(prompt,/질문N \| 답N/);
    assert.doesNotMatch(prompt,/양식 \(10문제/);
  }
});

test('edited mini task template keeps the selected expressions',()=>{
  assert.match(miniTaskTemplate('read'),/3~10문제/);
  assert.match(miniTaskTemplate('write'),/제목 \| 영어 문단 \| 한국어 문단/);
  assert.equal(miniTaskPrompt('read',[card('one','read'),card('two','read')],'내 틀: {표현}'),'내 틀: one, two');
});

test('bulk reading requests ask for two whole-sentence paraphrase questions',()=>{
  const prompt=dailyReadingPrompt([card('read only','read'),card('write only','write')]);
  assert.match(prompt,/read only/);
  assert.doesNotMatch(prompt,/write only/);
  assert.match(prompt,/2문제/);
  assert.match(prompt,/같은 뜻의 문장/);
  assert.doesNotMatch(prompt,/A sentence with read only/);
  assert.match(prompt,/표현:\nread only$/);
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
  assert.match(bulkTaggedQuestionPrompt([multi]),/to speak \| 표현 형태 \| 영어 질문 \| 영어 한 문장 답 \| 한국어 답변 방향/);
});

test('saved Korean-first writing template is shown and copied English-first',()=>{
  const old='<to write 태그 연습문제>\n양식: 제목|한국어 문단 | 영어 문단 (한국어·영어 문장 수 동일)\n표현: {표현}';
  const normalized=normalizeMiniTaskTemplate('write',old);
  assert.match(normalized,/제목\|영어 문단 \| 한국어 문단/);
  assert.doesNotMatch(normalized,/제목\|한국어 문단/);
  assert.match(normalized,/영어 문단을 먼저 작성/);
  assert.match(miniTaskPrompt('write',[card('make a difference','write')],old),/make a difference/);
});
