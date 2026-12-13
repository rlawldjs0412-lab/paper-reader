import test from 'node:test';
import assert from 'node:assert/strict';
import {evidenceVisible,groupExpressionSources,expressionFormKey,sameFormAtSelection,sentenceAround,spokenTranscriptMatches,passageParagraphStarts} from './materials.js';

test('answer evidence appears after grading while learner underlines remain visible',()=>{
  const answer={source:'answer-paste'},learner={phase:'draft'};
  assert.equal(evidenceVisible(answer,{submitted:false}),false);
  assert.equal(evidenceVisible(answer,{submitted:true}),true);
  assert.equal(evidenceVisible(answer,{submitted:false,everGraded:true}),false);
  assert.equal(evidenceVisible(learner,{submitted:false}),true);
});

test('passage numbers start at each nonempty paragraph without changing text offsets',()=>{
  const body='  First paragraph.\nStill first.\n\nSecond paragraph.\n \n  Third paragraph.';
  assert.deepEqual(passageParagraphStarts(body),[2,body.indexOf('Second'),body.indexOf('Third')]);
  assert.deepEqual(passageParagraphStarts('One line.\nAnother line.'),[0]);
  assert.deepEqual(passageParagraphStarts('\n \n'),[]);
});

test('groups expression examples by study form while preserving each passage quote',()=>{
  const sources=[
    {item:{id:'first'},entry:{form:'A is used to calculate B',quote:'are used to calculate',meaning:'계산에 사용된다'}},
    {item:{id:'second'},entry:{form:'  a  is used to calculate b  ',quote:'was used to calculate',meaning:'계산에 사용된다'}},
    {item:{id:'third'},entry:{form:'Once A is formed, B follows',quote:'Once such a jam is formed, it spreads'}},
  ];
  const groups=groupExpressionSources(sources);
  assert.equal(groups.length,2);
  assert.deepEqual(groups[0].sources.map(source=>source.entry.quote),['are used to calculate','was used to calculate']);
  assert.equal(groups[0].sources[0].item.id,'first');
  assert.equal(expressionFormKey(groups[0].form),expressionFormKey(sources[1].entry.form));
});

test('groups different full sentences under one sentence pattern',()=>{
  const groups=groupExpressionSources([
    {item:{id:'one'},entry:{kind:'sentence',form:'Once A is formed, B follows',quote:'Once the jam is formed, drivers wait.'}},
    {item:{id:'two'},entry:{kind:'sentence',form:'once a is formed, b follows',quote:'Once a habit is formed, change is difficult.'}},
  ]);
  assert.equal(groups.length,1);
  assert.equal(groups[0].sources.length,2);
});

test('allows a second form on one sentence but rejects the same form twice',()=>{
  const selection={start:20,end:75,view:'annotated',quote:'Once such a jam is formed, drivers wait.'};
  const saved={...selection,kind:'sentence',form:'Once A is formed, B follows'};
  assert.equal(sameFormAtSelection(saved,'sentence',selection,'Once A is formed, B follows'),true);
  assert.equal(sameFormAtSelection(saved,'sentence',selection,'It is difficult to break up A'),false);
  assert.equal(sameFormAtSelection(saved,'mimic',selection,'Once A is formed, B follows'),true);
  assert.equal(sameFormAtSelection(saved,'sentence',{...selection,start:21},'Once A is formed, B follows'),false);
});

test('keeps a selected excerpt linked to its original sentence',()=>{
  const body='The figures changed. Variables are used to calculate the result. This was important.';
  const start=body.indexOf('are used to calculate');
  assert.equal(sentenceAround(body,start,start+'are used to calculate'.length),'Variables are used to calculate the result.');
});

test('groups article variants under one expression and keeps both examples',()=>{
  const groups=groupExpressionSources([
    {item:{id:'one'},entry:{form:'have/has negative impact on + noun',quote:'has negative impact on health'}},
    {item:{id:'two'},entry:{form:'have/has a negative impact on + noun',quote:'has a negative impact on learning'}},
  ]);
  assert.equal(groups.length,1);
  assert.equal(groups[0].form,'have/has a negative impact on + noun');
  assert.deepEqual(groups[0].sources.map(source=>source.entry.quote),['has negative impact on health','has a negative impact on learning']);
});

test('spoken sentence comparison ignores case and punctuation but keeps the words',()=>{
  assert.equal(spokenTranscriptMatches("It's a good idea!","its a good idea."),true);
  assert.equal(spokenTranscriptMatches('I AM READY TO GO','I am ready to go.'),true);
  assert.equal(spokenTranscriptMatches('"Hello," she said.','Hello she said'),true);
  assert.equal(spokenTranscriptMatches('Yes, I agree.','yes i agree'),true);
  assert.equal(spokenTranscriptMatches('I went to school','I want to school'),false);
  assert.equal(spokenTranscriptMatches('','I went to school'),false);
});
