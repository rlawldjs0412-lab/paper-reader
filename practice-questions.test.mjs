import test from 'node:test';
import assert from 'node:assert/strict';
import {groupCollectionCards,parsePracticeQuestions,parseReadingQuestions,matchPracticeQuestions,shufflePracticeQuestions,advancePracticeQueue,pickRandomCards,compositionCardPool,pickCompositionCards,validateCompositionTask,restorePracticeQueue,unfinishedPassages,passageStudyStatus} from './practice-questions.js';

test('passage list action follows saved question progress',()=>{
  const empty={questionGroups:[]};
  assert.deepEqual(passageStudyStatus(empty),{total:0,answered:0,graded:false,label:'문제 없음',action:'이 지문의 IELTS 문제 추가',mode:'paste'});
  const passage={questionGroups:[{items:[{id:'a'},{id:'b'}],responses:{a:'A'},submitted:false}]};
  assert.equal(passageStudyStatus(passage).label,'1/2문제 풂');
  assert.equal(passageStudyStatus(passage).action,'이어 풀기');
  passage.questionGroups[0].submitted=true;
  assert.equal(passageStudyStatus(passage).action,'결과 보기');
});

test('the same expression saved as a phrase and a sentence becomes one tagged card',()=>{
  const source=(kind,category)=>({item:{category},entry:{kind,purposes:['read']}});
  const cards=groupCollectionCards([
    {id:'news:sentence',type:'sentences',category:'news',form:'have no idea that + clause',sources:[source('sentence','news')]},
    {id:'news:expression',type:'expressions',category:'news',form:'have no idea that + clause',sources:[source('expression','news')]}
  ]);
  assert.equal(cards.length,1);
  assert.equal(cards[0].sources.length,2);
  assert.equal(cards[0].type,'expressions');
  const result=matchPracticeQuestions([{line:21,form:'have no idea that + clause'}],cards,'news',{purpose:'read'});
  assert.deepEqual(result.errors,[]);
  assert.equal(result.matches[0].card,cards[0]);
});

test('purpose filtering chooses the tagged phrase when a word has the same form',()=>{
  const form='record';
  const cards=groupCollectionCards([
    {id:'word',type:'words',category:'news',form,sources:[{item:{category:'news'},entry:{kind:'word'}}]},
    {id:'phrase',type:'expressions',category:'news',form,sources:[{item:{category:'news'},entry:{kind:'expression',purposes:['write']}}]}
  ]);
  const result=matchPracticeQuestions([{line:1,form}],cards,'news',{purpose:'write'});
  assert.deepEqual(result.errors,[]);
  assert.equal(result.matches[0].card.type,'expressions');
});

test('reading paste keeps separate paraphrase questions for each context',()=>{
  const parsed=parseReadingQuestions('reduce waste | Cities can [[reduce waste]] by recycling. | Recycling helps cities produce less waste. | Recycling makes cities larger. | Cities need more waste. | Waste cannot be recycled.\nreduce waste | Schools [[reduce waste]] when they reuse paper. | Reusing paper helps schools create less waste. | Paper use grows at school. | Schools stop recycling. | Reusing paper causes more waste.');
  assert.deepEqual(parsed.errors,[]);
  assert.equal(parsed.rows.length,2);
  assert.equal(parsed.rows[0].highlight,'reduce waste');
  assert.equal(parsed.rows[1].sentence,'Schools reduce waste when they reuse paper.');
  assert.notEqual(parsed.rows[0].answer,parsed.rows[1].answer);
  assert.equal(parseReadingQuestions('reduce waste | A | B | C | D | E').errors.length,1);
});

test('bulk rows attach multiple questions to one saved form',()=>{
  const parsed=parsePracticeQuestions('A is used to calculate B | This formula is used to calculate speed. | 이 공식은 속도를 계산한다.\nA is used to calculate B | This method is used to calculate costs. | 이 방법은 비용을 계산한다.');
  assert.deepEqual(parsed.errors,[]);
  const card={form:'A is used to calculate B'};
  const matched=matchPracticeQuestions(parsed.rows,[card]);
  assert.deepEqual(matched.errors,[]);
  assert.equal(matched.matches.length,2);
  assert.ok(matched.matches.every(row=>row.card===card));
});

test('bad rows and unmatched forms block import',()=>{
  assert.equal(parsePracticeQuestions('form | only two').errors.length,1);
  const parsed=parsePracticeQuestions('other\tAn English sentence.\t한국어 번역');
  assert.equal(matchPracticeQuestions(parsed.rows,[{form:'saved'}]).errors.length,1);
});

test('exact forms can match cards from either collection tab',()=>{
  const rows=parsePracticeQuestions('Once + clause | Once the rain stops, we can go. | 비가 그치면 갈 수 있다.\nno apparent cause | There was no apparent cause. | 뚜렷한 원인이 없었다.').rows;
  const sentence={id:'sentence',form:'Once + clause'},term={id:'term',form:'no apparent cause'};
  const result=matchPracticeQuestions(rows,[sentence,term]);
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.matches.map(row=>row.card.id),['sentence','term']);
  assert.equal(matchPracticeQuestions([{line:1,form:'no apparent + noun'}],[sentence,term]).errors.length,1);
});

test('bulk questions search every category and all three saved card types',()=>{
  const rows=parsePracticeQuestions('outweigh | The benefits outweigh the costs. | 이점이 비용보다 크다.\nOnce + clause | Once the rain stops, we can go. | 비가 그치면 갈 수 있다.').rows;
  const cards=[{category:'news',form:'outweigh',id:'word'},{category:'scripts',form:'Once + clause',id:'sentence'}];
  const result=matchPracticeQuestions(rows,cards,'essays');
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.matches.map(row=>row.card.id),['word','sentence']);
});

test('a form saved in the current category wins over the same form elsewhere',()=>{
  const rows=parsePracticeQuestions('outweigh | The benefits outweigh the costs. | 이점이 비용보다 크다.').rows;
  const result=matchPracticeQuestions(rows,[{category:'news',form:'outweigh',id:'news'},{category:'essays',form:'outweigh',id:'essays'}],'essays');
  assert.deepEqual(result.errors,[]);
  assert.equal(result.matches[0].card.id,'essays');
});

test('three-line entries can be pasted without separators',()=>{
  const parsed=parsePracticeQuestions('saved form\nI use this phrase.\n나는 이 표현을 쓴다.\n\nsaved form\nI used it again.\n나는 다시 썼다.');
  assert.equal(parsed.rows.length,2);
  assert.deepEqual(parsed.errors,[]);
});

test('practice order is shuffled and wrong questions return until correct',()=>{
  const original=['one','two','three'];
  assert.deepEqual(shufflePracticeQuestions(original,()=>0),['two','three','one']);
  assert.deepEqual(original,['one','two','three']);
  assert.deepEqual(advancePracticeQueue(['one','two','three'],false),['two','three','one']);
  assert.deepEqual(advancePracticeQueue(['one','two','three'],true),['two','three']);
  assert.deepEqual(advancePracticeQueue(['one'],false),['one']);
  assert.deepEqual(advancePracticeQueue(['one'],true),[]);
});

test('bulk questions match an existing spelling variant of a grouped card',()=>{
  const card={form:'have/has a negative impact on + noun',forms:['have/has negative impact on + noun','have/has a negative impact on + noun']};
  const rows=parsePracticeQuestions('have/has negative impact on + noun | It has a negative impact on health. | 건강에 악영향을 미친다.').rows;
  const matched=matchPracticeQuestions(rows,[card]);
  assert.deepEqual(matched.errors,[]);
  assert.equal(matched.matches[0].card,card);
});

test('composition can select unique cards across categories and validate both language versions',()=>{
  const cards=[{id:'academic:word'},{id:'essays:expression'},{id:'scripts:sentence'}];
  assert.deepEqual(pickRandomCards(cards,2,()=>0).map(card=>card.id),['essays:expression','scripts:sentence']);
  assert.deepEqual(pickRandomCards(cards,4,()=>0).map(card=>card.id),['essays:expression','scripts:sentence','academic:word']);
  assert.deepEqual(pickRandomCards([...cards,cards[0]],4,()=>0).map(card=>card.id),['essays:expression','scripts:sentence','academic:word']);
  assert.equal(validateCompositionTask({mode:'paragraph',cards,english:'I write a paragraph.',korean:'나는 문단을 쓴다.'}),'');
  assert.match(validateCompositionTask({mode:'sentence',cards:[],english:'English',korean:'한국어'}),/카드/);
});

test('composition picker uses all areas when none are checked and supports multiple areas',()=>{
  const cards=[
    {id:'a',category:'academic',form:'A',sources:[{entry:{practiceCompletions:0}}]},
    {id:'n',category:'news',form:'N',sources:[{entry:{practiceCompletions:0}}]},
    {id:'s',category:'scripts',form:'S',sources:[{entry:{practiceCompletions:0}}]},
    {id:'e',category:'essays',form:'E',sources:[{entry:{practiceCompletions:0}}]}
  ];
  assert.equal(compositionCardPool(cards,{categories:[]}).length,4);
  assert.deepEqual(compositionCardPool(cards,{categories:['academic','scripts']}).map(card=>card.id),['a','s']);
  assert.deepEqual(pickCompositionCards(cards,2,{categories:['academic','scripts']},()=>0).map(card=>card.id),['s','a']);
  assert.deepEqual(pickCompositionCards(cards,10,{categories:['academic','scripts']},()=>0).map(card=>card.id),['s','a']);
});

test('new cards have zero completions and review cards come from oldest study date',()=>{
  const make=(id,category,completions,studiedAt)=>({id,category,form:id,sources:[{entry:{practiceCompletions:completions,practiceLastStudiedAt:studiedAt}}]});
  const cards=[make('new','news',0,0),make('recent','essays',2,300),make('old','academic',1,100),make('middle','scripts',1,200)];
  assert.deepEqual(compositionCardPool(cards,{mode:'new'}).map(card=>card.id),['new']);
  assert.deepEqual(pickCompositionCards(cards,2,{mode:'review'}).map(card=>card.id),['old','middle']);
  assert.deepEqual(pickCompositionCards(cards,1,{categories:['essays'],mode:'review'}).map(card=>card.id),['recent']);
  assert.deepEqual(pickCompositionCards(cards,2,{mode:'new'}).map(card=>card.id),['new']);
  assert.deepEqual(pickCompositionCards(cards,10,{mode:'review'}).map(card=>card.id),['old','middle','recent']);
});

test('a paused card quiz restores its question order and skips removed questions',()=>{
  const card={id:'scripts:word:one',sources:[{entry:{practiceQuestions:[{id:'q1',english:'One',korean:'하나'}]}}]};
  const draft={queue:[{cardId:card.id,questionId:'q1'},{cardId:card.id,questionId:'removed'}],cardIds:[card.id],total:2};
  const restored=restorePracticeQueue(draft,[card]);
  assert.deepEqual(restored.queue.map(row=>row.question.id),['q1']);
  assert.deepEqual(restored.sessionCards,[card]);
});

test('home shows only unfinished passages with a saved answer',()=>{
  const materials=[
    {id:'empty',category:'news',questionGroups:[{submitted:false,responses:{}}],updatedAt:3},
    {id:'started',category:'news',questionGroups:[{submitted:false,responses:{a:'True'}}],updatedAt:2},
    {id:'complete',category:'news',questionGroups:[{submitted:true,responses:{a:'True'}}],updatedAt:4},
    {id:'multi',category:'news',questionGroups:[{submitted:false,responses:{a:['A','B']}}],updatedAt:5}
  ];
  assert.deepEqual(unfinishedPassages(materials).map(item=>item.id),['multi','started']);
});
