import test from 'node:test';
import assert from 'node:assert/strict';
import {cardLastStudiedAt,cardMetric,compareStudyCards} from './study-sort.js';

const card=(form,completions,createdAt,lastCompletedAt=0,mistakes=0)=>({
  form,sources:[{entry:{createdAt,practiceCompletions:completions,practiceLastCompletedAt:lastCompletedAt,practiceMistakes:mistakes}}]
});
const sorted=(cards,mode)=>cards.sort((a,b)=>compareStudyCards(a,b,mode)).map(item=>item.form);

test('new expressions sort by completion count, then newest saved card',()=>{
  const cards=[card('twice',2,50),card('once',1,200),card('new old',0,100,0,8),card('new recent',0,300)];
  assert.deepEqual(sorted(cards,'new-first'),['new recent','new old','once','twice']);
});

test('zero-completion cards can sort oldest first',()=>{
  const cards=[card('recent',0,300),card('practiced',1,50),card('old',0,100)];
  assert.deepEqual(sorted(cards,'new-oldest'),['old','recent','practiced']);
});

test('review sorts completed cards by oldest completion, with untouched cards afterward',()=>{
  const cards=[card('new',0,300),card('recent',1,50,3000),card('oldest',3,200,1000),card('middle',1,400,2000)];
  assert.deepEqual(sorted(cards,'review-first'),['oldest','middle','recent','new']);
});

test('legacy completions without a date stay sortable using saved date',()=>{
  const cards=[card('new',0,400),card('legacy later',1,200),card('dated',1,300,5000),card('legacy earlier',2,100)];
  assert.deepEqual(sorted(cards,'review-first'),['legacy earlier','legacy later','dated','new']);
});

test('legacy material cards use their last saved activity when completion time is missing',()=>{
  const older=card('older',1,100),newer=card('newer',1,200);
  older.sources[0].item={updatedAt:3000};
  newer.sources[0].item={updatedAt:2000};
  assert.deepEqual(sorted([older,newer],'review-first'),['newer','older']);
});

test('last study date uses the newest attempt across examples and an older completion date if needed',()=>{
  const grouped=card('grouped',1,100,500);
  grouped.sources.push({entry:{practiceLastStudiedAt:900}});
  assert.equal(cardLastStudiedAt(grouped),900);
  assert.equal(cardLastStudiedAt(card('legacy',1,100,500)),500);
  assert.equal(cardLastStudiedAt(card('new',0,100)),0);
});

test('priority sort shows untouched old cards, then longest-unreviewed cards',()=>{
  const cards=[card('recent study',1,90,9000),card('newer untouched',0,300),card('old study',3,100,1000),card('old untouched',0,50)];
  assert.deepEqual(sorted(cards,'priority'),['old untouched','newer untouched','old study','recent study']);
});

test('legacy mini task attempts do not count as ordinary card practice',()=>{
  const onlyTask=card('only task',2,100,2000);onlyTask.legacyMiniCompletions=2;
  const both=card('both',3,100,3000);both.legacyMiniCompletions=2;
  assert.equal(cardMetric(onlyTask,'practiceCompletions'),0);
  assert.equal(cardLastStudiedAt(onlyTask),0);
  assert.equal(cardMetric(both,'practiceCompletions'),1);
});
