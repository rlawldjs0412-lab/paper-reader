import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleCards,koreaWeekStart,legacyMiniAttemptCount,miniTasksForCategory,parseMiniPassage,parseMiniTask,weeklyMiniCoverage,weeklyPracticeProgress,pickWeeklyPracticeCards,purposeCompletionStats,backfillLegacyPurposeCompletions} from './mini-task.js';

const card=(id,category,purposes,completions=0,date=0)=>({id,type:'expressions',form:id,sources:[{item:{category},entry:{purposes,practiceCompletions:completions,practiceLastStudiedAt:date,practiceCompletionsByPurpose:Object.fromEntries(purposes.map(purpose=>[purpose,completions])),practiceLastStudiedByPurpose:Object.fromEntries(purposes.map(purpose=>[purpose,date]))}}]});

test('completion counts stay separate for each tag and finished model essays count once',()=>{
  const item=card('shared','news',['read','write'],1,100);
  item.sources[0].entry.practiceCompletionsByPurpose={read:1,write:0};
  item.sources[0].entry.practiceLastStudiedByPurpose={read:100,write:0};
  assert.deepEqual(purposeCompletionStats(item,[],'write'),{count:0,lastStudiedAt:0});
  assert.deepEqual(purposeCompletionStats(item,[],'read'),{count:1,lastStudiedAt:100});
  const tasks=[{purpose:'write',cardIds:['shared'],attempts:[{at:200}]},{purpose:'write',cardIds:['shared'],attempts:[]}];
  assert.deepEqual(purposeCompletionStats(item,tasks,'write'),{count:1,lastStudiedAt:200});
  assert.deepEqual(eligibleCards([item],{purpose:'write',mode:'review',tasks}).map(value=>value.id),['shared']);
});

test('old reading completions are restored without marking writing practice done',()=>{
  const read={kind:'expression',form:'read only',purposes:['read'],practiceCompletions:1,practiceLastCompletedAt:200,readingQuestions:[{id:'q'}]};
  const mixed={kind:'expression',form:'mixed',purposes:['read','write'],practiceCompletions:1,practiceLastCompletedAt:210,readingQuestions:[{id:'q'}]};
  const write={kind:'expression',form:'write only',purposes:['write'],practiceCompletions:1,practiceLastCompletedAt:220};
  const data={materials:[{category:'news',expressions:[read,mixed,write]}],miniTasks:[]};
  assert.equal(backfillLegacyPurposeCompletions(data),2);
  assert.deepEqual(read.practiceCompletionsByPurpose,{read:1});
  assert.deepEqual(mixed.practiceCompletionsByPurpose,{read:1});
  assert.equal(write.practiceCompletionsByPurpose,undefined);
  assert.equal(backfillLegacyPurposeCompletions(data),0);
  assert.equal(purposeCompletionStats({id:'read',sources:[{entry:read}]},[],'read').count,1);
});
test('purpose filtering keeps overlapping tags and new/review card order',()=>{
  const cards=[card('a','news',['read','write']),card('b','essays',['write'],2,100),card('c','scripts',['speak'],1,50),card('d','news',['read'],1,10)];
  assert.deepEqual(eligibleCards(cards,{purpose:'write',mode:'new'}).map(item=>item.id),['a']);
  assert.deepEqual(eligibleCards(cards,{purpose:'read',source:'news'}).map(item=>item.id),['a','d']);
  assert.deepEqual(eligibleCards(cards,{purpose:'write',mode:'review'}).map(item=>item.id),['b']);
});

test('paste formats validate three reading questions and writing/speaking tasks',()=>{
  assert.equal(parseMiniTask('Title | Paragraph | Q1 | A1 | Q2 | A2 | Q3 | A3','read').questions.length,3);
  assert.equal(parseMiniTask('Title | Paragraph | Q1 | A1','read'),null);
  const seven=Array.from({length:7},(_,i)=>`Q${i+1} | A${i+1}`).join(' | ');
  const ten=Array.from({length:10},(_,i)=>`Q${i+1} | A${i+1}`).join(' | ');
  const eleven=Array.from({length:11},(_,i)=>`Q${i+1} | A${i+1}`).join(' | ');
  assert.equal(parseMiniTask(`Title | Paragraph | ${seven}`,'read').questions.length,7);
  assert.equal(parseMiniTask(`Title | Paragraph | ${ten}`,'read').questions.length,10);
  assert.equal(parseMiniTask(`Title | Paragraph | ${eleven}`,'read'),null);
  const marked=parseMiniTask('Title | A [[steady distance]] helps. [[Smooth driving]] matters. | Why? | It helps. | How? | Smoothly. | What matters? | Driving.','read');
  assert.equal(marked.paragraph,'A steady distance helps. Smooth driving matters.');
  assert.deepEqual(marked.evidenceRanges,[{start:2,end:17},{start:25,end:39}]);
  assert.equal(parseMiniPassage('A [[ ]] gap'),null);
  assert.equal(parseMiniPassage('A [[broken gap'),null);
  const numbered=parseMiniTask('Title | First [[1:steady distance]] helps.\n\nSecond [[2:smooth driving]] matters. | Why? | It helps. | How? | Smoothly. | What matters? | Driving.','read');
  assert.equal(numbered.paragraph,'First steady distance helps.\n\nSecond smooth driving matters.');
  assert.deepEqual(numbered.evidenceRanges.map(range=>range.questionNumber),[1,2]);
  assert.equal(parseMiniTask('Title | [[4:Invalid]] text | Q1 | A1 | Q2 | A2 | Q3 | A3','read'),null);
  assert.equal(parseMiniTask('Title | English paragraph. | 한국어 문단.','write').english,'English paragraph.');
  assert.equal(parseMiniTask('Title | 한국어 문단. | English paragraph.','write').english,'English paragraph.');
  assert.equal(parseMiniTask('Title | Topic | Ideas','speak').guide,'Ideas');
});

test('saved mini tasks appear in the matching passage or essay collection',()=>{
  const tasks=[{id:'read-old',purpose:'read',createdAt:1},{id:'write',purpose:'write',createdAt:3},{id:'read-new',purpose:'read',createdAt:2},{id:'removed',purpose:'read',deletedAt:4}];
  assert.deepEqual(miniTasksForCategory(tasks,'news').map(task=>task.id),['read-new','read-old']);
  assert.deepEqual(miniTasksForCategory(tasks,'essays').map(task=>task.id),['write']);
  assert.deepEqual(miniTasksForCategory(tasks,'scripts'),[]);
});

test('mini tasks cover this week and unfinished carryovers without consuming practice counts',()=>{
  const monday=Date.parse('2026-12-06T15:00:00Z');
  const older=card('older','news',['read']),fresh=card('fresh','news',['read']),done=card('done','news',['read']),other=card('other','essays',['write']);
  older.sources[0].entry.createdAt=monday-86400000;
  fresh.sources[0].entry.createdAt=monday+1000;
  done.sources[0].entry.createdAt=monday+2000;
  other.sources[0].entry.createdAt=monday+3000;
  for(const item of [older,fresh,done])item.sources[0].entry.practiceCompletionsByPurpose.read=1;
  const task={purpose:'read',cardIds:['done','older'],attempts:[{at:monday+4000}]};
  const coverage=weeklyMiniCoverage([older,fresh,done,other],[task],'read',monday+5000);
  assert.equal(coverage.total,3);
  assert.equal(coverage.covered,2);
  assert.equal(coverage.practiced,3);
  assert.equal(coverage.readyForMini,true);
  assert.deepEqual([...coverage.pendingIds],['fresh']);
  assert.deepEqual([...coverage.carryoverIds],['older']);
  assert(coverage.relevantIds.has('done'));
  const prior={...task,attempts:[{at:monday-1000},{at:monday+4000}]};
  const next=weeklyMiniCoverage([older,fresh,done],[prior],'read',monday+5000);
  assert.equal(next.total,2);
  assert(!next.activeIds.has('older'));
  assert(next.relevantIds.has('older')); // completed cards remain selectable
});

test('deleted tasks do not cover cards and completed cards can still be picked',()=>{
  const now=Date.parse('2026-12-08T12:00:00Z'),added=koreaWeekStart(now)+1000;
  const item=card('expression','news',['read'],1);item.sources[0].entry.createdAt=added;
  const task={purpose:'read',cardIds:['expression'],attempts:[{at:now}]};
  const done=weeklyMiniCoverage([item],[task],'read',now);
  assert.equal(done.covered,1);
  assert(done.relevantIds.has(item.id));
  const removed=weeklyMiniCoverage([item],[{...task,deletedAt:now+1}],'read',now);
  assert.equal(removed.covered,0);
  assert(removed.pendingIds.has(item.id));
});

test('old mini attempts are removed from practice counts even after task deletion',()=>{
  const task={cardIds:['old-id'],deletedAt:100,attempts:[{at:10},{at:20},{at:30,practiceCounted:false}]};
  assert.equal(legacyMiniAttemptCount([task],['new-id','old-id']),2);
  assert.equal(legacyMiniAttemptCount([task],['other-id']),0);
});

test('grouped card coverage recognizes a legacy card id',()=>{
  const now=Date.parse('2026-12-07T12:00:00Z');
  const grouped=card('new-id','news',['read']);grouped.legacyIds=['old-id'];grouped.sources[0].entry.createdAt=koreaWeekStart(now)-1000;
  assert.equal(weeklyMiniCoverage([grouped],[{purpose:'read',cardIds:['old-id'],attempts:[{at:now}]}],'read',now).remaining,0);
});

test('weekly practice progress updates from current cards and question availability',()=>{
  const monday=Date.parse('2026-12-06T15:00:00Z');
  const old=card('old','news',['read'],1),done=card('done','news',['read'],1),missing=card('missing','news',['read']);
  old.sources[0].entry.readingQuestions=[{id:'q1'}];old.sources[0].entry.practiceLastCompletedAt=monday-1000;
  done.sources[0].entry.readingQuestions=[{id:'q2'}];done.sources[0].entry.practiceLastCompletedAt=monday+1000;
  old.sources[0].entry.practiceLastStudiedByPurpose.read=monday-1000;
  done.sources[0].entry.practiceLastStudiedByPurpose.read=monday+1000;
  assert.deepEqual(weeklyPracticeProgress([old,done,missing],'read',monday+2000),{total:2,ready:1,completed:1});
  assert.deepEqual(weeklyPracticeProgress([done,missing],'read',monday+2000),{total:2,ready:1,completed:1});
});

test('weekly progress uses the selected tag study date',()=>{
  const monday=Date.parse('2026-12-06T15:00:00Z');
  const legacy=card('legacy','essays',['write'],1,monday+1000);
  legacy.sources[0].entry.practiceQuestions=[{id:'q1'}];
  const unfinished=card('unfinished','essays',['write'],0,monday+2000);
  unfinished.sources[0].entry.practiceQuestions=[{id:'q2'}];
  const previousWeek=card('previous','essays',['write'],1,monday-1000);
  previousWeek.sources[0].entry.practiceQuestions=[{id:'q3'}];
  assert.deepEqual(weeklyPracticeProgress([legacy,unfinished,previousWeek],'write',monday+3000),{total:2,ready:2,completed:1});
});

test('weekly progress counts only new cards, carryovers, and cards completed this week',()=>{
  const monday=Date.parse('2026-12-06T15:00:00Z');
  const oldDone=card('old-done','essays',['write'],1,monday-1000);
  const oldUndated=card('old-undated','essays',['write'],1);
  const carried=card('carried','essays',['write']);
  const newMissing=card('new-missing','essays',['write']);newMissing.sources[0].entry.createdAt=monday+1000;
  const justDone=card('just-done','essays',['write'],1,monday+2000);
  for(const item of [oldDone,oldUndated,carried,justDone])item.sources[0].entry.practiceQuestions=[{id:'q'}];
  assert.deepEqual(weeklyPracticeProgress([oldDone,oldUndated,carried,newMissing,justDone],'write',monday+3000),{total:3,ready:2,completed:1});
});

test('an undated completion does not claim this week without a tag study date',()=>{
  const monday=Date.parse('2026-12-06T15:00:00Z');
  const cardAddedNow=card('added-now','essays',['write'],1);
  cardAddedNow.sources[0].entry.createdAt=monday+1000;
  cardAddedNow.sources[0].entry.practiceQuestions=[{id:'q'}];
  assert.deepEqual(weeklyPracticeProgress([cardAddedNow],'write',monday+2000),{total:1,ready:1,completed:0});
});

test('weekly practice prioritizes unfinished cards but keeps completed cards selectable',()=>{
  const cards=[card('done','essays',['write']),card('pending','essays',['write']),card('done-two','essays',['write'])];
  const pending=new Set(['pending']);
  const shuffle=items=>items;
  assert.deepEqual(pickWeeklyPracticeCards(cards,pending,2,shuffle).map(item=>item.id),['pending','done']);
  assert.deepEqual(pickWeeklyPracticeCards(cards,new Set(),3,shuffle).map(item=>item.id),['done','pending','done-two']);
});
