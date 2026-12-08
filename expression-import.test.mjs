import test from 'node:test';
import assert from 'node:assert/strict';
import {parseExpressionImport,locateExpressionImport,studyEntryType} from './expression-import.js';
import {revisedEssayText,groupExpressionSources} from './materials.js';

test('mixed paste separates words, expressions, and sentences',()=>{
  const parsed=parseExpressionImport('단어 | impact | It has an impact. | impact | 영향\n표현 | has an impact | It has an impact. | have an impact on + 명사 | ~에 영향을 주다\n문장 | It has an impact. | It has an impact. | It has an impact. | 영향을 준다');
  assert.deepEqual(parsed.errors,[]);
  assert.deepEqual(parsed.rows.map(row=>row.kind),['word','expression','sentence']);
  const result=locateExpressionImport(parsed.rows,'It has an impact.');
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.located.map(row=>row.quote),['impact','has an impact','It has an impact.']);
  assert.equal(result.located[0].context,'It has an impact.');
  assert.equal(result.located[0].end-result.located[0].start,'impact'.length);
  assert.equal(result.located[1].end-result.located[1].start,'has an impact'.length);
});

test('paste rejects malformed rows and missing text, but uses first repeated position',()=>{
  assert.equal(parseExpressionImport('표현 | no form | source | meaning').errors.length,1);
  const row=parseExpressionImport('단어 | impact | It has an impact. | impact | 영향').rows;
  assert.equal(locateExpressionImport(row,'It has an effect.').errors.length,1);
  const repeated=locateExpressionImport(row,'It has an impact. It has an impact.');
  assert.deepEqual(repeated.errors,[]);
  assert.equal(repeated.located[0].start,10);
  assert.equal(repeated.located[0].occurrences,2);
  const duplicate=locateExpressionImport(row,'It has an impact.','annotated',[{kind:'word',quote:'impact',form:'impact',start:10,end:16}]);
  assert.deepEqual(duplicate.errors,[]);
  assert.equal(duplicate.located[0].duplicate.form,'impact');
  assert.equal(locateExpressionImport(row,'It has an effect.','clean').errors[0].includes('수정본'),true);
});

test('different source sentences share a form while duplicate pasted rows merge',()=>{
  const rows=parseExpressionImport('표현 | made a difference | She made a difference. | make a difference | 변화를 만들다 | to write\n표현 | made a difference | She made a difference. | make a difference | 변화를 만들다 | to speak\n표현 | make a difference | We can make a difference. | make a difference | 변화를 만들다 | to write').rows;
  const matched=locateExpressionImport(rows,'She made a difference. We can make a difference.');
  assert.deepEqual(matched.errors,[]);
  assert.equal(matched.located.length,2);
  assert.equal(matched.skipped.length,1);
  assert.deepEqual(matched.located[0].purposes,['write','speak']);
  const groups=groupExpressionSources(matched.located.map(entry=>({item:{},entry})));
  assert.equal(groups.length,1);
  assert.equal(groups[0].sources.length,2);
});

test('inflected words keep their passage text and group under one lemma',()=>{
  const rows=parseExpressionImport('단어 | cars | Several cars passed. | car | 자동차\n단어 | car | A car stopped. | car | 자동차').rows;
  const located=locateExpressionImport(rows,'Several cars passed. A car stopped.');
  assert.deepEqual(located.errors,[]);
  assert.deepEqual(located.located.map(row=>row.quote),['cars','car']);
  const groups=groupExpressionSources(located.located.map(entry=>({item:{},entry})));
  assert.equal(groups.length,1);
  assert.equal(groups[0].form,'car');
  assert.equal(groups[0].sources.length,2);
  assert.equal(parseExpressionImport('단어 | cars | Several cars passed. | car cars | 자동차').errors.length,1);
});

test('legacy single words and new words appear together in the word category',()=>{
  assert.equal(studyEntryType({kind:'word',quote:'impact'}),'words');
  assert.equal(studyEntryType({kind:'expression',quote:'impact'}),'words');
  assert.equal(studyEntryType({kind:'expression',quote:'have an impact'}),'expressions');
  assert.equal(studyEntryType({kind:'expression',studyType:'expression',quote:'impact'}),'expressions');
  assert.equal(studyEntryType({kind:'sentence',quote:'It has an impact.'}),'sentences');
});

test('essay import follows the currently displayed revision view',()=>{
  const original='It has an impact on health.';
  const start=original.indexOf('an impact');
  const clean=revisedEssayText(original,[{kind:'revision',start,end:start+'an impact'.length,quote:'an impact',replacement:'a negative impact',createdAt:1}]);
  const cleanRow=parseExpressionImport('표현 | a negative impact | It has a negative impact on health. | have a negative impact on + 명사 | 부정적인 영향을 미치다').rows;
  const located=locateExpressionImport(cleanRow,clean,'clean');
  assert.deepEqual(located.errors,[]);
  assert.equal(located.located[0].view,'clean');
  assert.equal(clean.slice(located.located[0].start,located.located[0].end),'a negative impact');
  assert.equal(locateExpressionImport(cleanRow,original,'annotated').errors.length,1);
});
