import test from 'node:test';
import assert from 'node:assert/strict';
import {parseIeltsPaste} from './ielts-paste.js';
import {gradeIeltsAnswer,parseIeltsAnswerPaste,locateIeltsEvidence,applyIeltsAnswerRows,canGradeIelts,defaultIeltsInstructions} from './ielts-questions.js';

test('saved answers allow direct grading and individual questions have instructions',()=>{
  const groups=[{items:[{answer:'A'},{answer:'B'}]}];
  assert.equal(canGradeIelts(groups),true);
  groups[0].items[1].answer='';
  assert.equal(canGradeIelts(groups),false);
  assert.ok(defaultIeltsInstructions.mcq);
  assert.ok(defaultIeltsInstructions.short);
});

const sample=`[GROUP: TFNG]
INSTRUCTIONS: Write TRUE, FALSE or NOT GIVEN.
1. First statement
2. Second statement

[GROUP: MC_SINGLE]
INSTRUCTIONS: Choose the correct letter.
3. First question
A. First question option
B. Another first question option
4. Second question
A. Second question option
B. Another second question option

[GROUP: WORD_BANK]
INSTRUCTIONS: Choose the correct letter for each gap.
BANK:
A. First phrase
B. Second phrase
TEXT:
The first change was {{5}}. This led to {{6}}.`;

test('splits one paste into numbered groups with per-question options',()=>{
  const parsed=parseIeltsPaste(sample);
  assert.deepEqual(parsed.errors,[]);
  assert.deepEqual(parsed.preview.map(x=>[x.code,x.count,x.first,x.last]),[
    ['TFNG',2,1,2],['MC_SINGLE',2,3,4],['WORD_BANK',2,5,6]
  ]);
  assert.notDeepEqual(parsed.groups[1].items[0].options,parsed.groups[1].items[1].options);
  assert.equal(parsed.groups[2].items[0].number,5);
  assert.equal(parsed.groups[2].items[0].answer,'');
});

test('rejects collisions, gaps, missing options, and unknown types with lines',()=>{
  const collision=parseIeltsPaste(sample,[1]);
  assert(collision.errors.some(error=>error.line===3&&error.message.includes('중복')));
  const gap=parseIeltsPaste('[GROUP: TFNG]\nINSTRUCTIONS: Decide.\n1. First\n3. Third');
  assert(gap.errors.some(error=>error.message.includes('2번 문항이 누락')));
  const missing=parseIeltsPaste('[GROUP: MC_SINGLE]\nINSTRUCTIONS: Choose.\n1. Question');
  assert(missing.errors.some(error=>error.line===3&&error.message.includes('보기가 부족')));
  const unknown=parseIeltsPaste('[GROUP: UNKNOWN]\nINSTRUCTIONS: Choose.\n1. Question');
  assert(unknown.errors.some(error=>error.line===1&&error.message.includes('알 수 없는 유형')));
});

test('recognizes the remaining IELTS group formats and multi-number questions',()=>{
  const samples=[
    ['MC_MULTI','6–7. Pick two\nA. Heat\nB. Demand\nSELECT: 2',[1,2,3,4,5]],
    ['MATCH_HEADINGS','BANK:\ni. Causes\nii. Effects\n1. Paragraph A\n2. Paragraph B'],
    ['MATCH_INFORMATION','REUSE: NO\nBANK:\nA. First paragraph\nB. Second paragraph\n1. Description one'],
    ['MATCH_FEATURES','BANK:\nA. Alice\nB. Bob\n1. Discovery'],
    ['MATCH_ENDINGS','BANK:\nA. to increase\nB. to reduce\n1. The change appears'],
    ['TEXT_COMPLETION','FORMAT: TABLE\nTEXT:\nStage | Change\nOne | {{1}}\nTwo | {{2}}'],
    ['DIAGRAM_LABEL','DIAGRAM:\nTop {{1}}\n  ↓\nBottom {{2}}'],
    ['SHORT_ANSWER','1. What changed?']
  ];
  for(const [code,body,existing=[]] of samples){
    const parsed=parseIeltsPaste(`[GROUP: ${code}]\nINSTRUCTIONS: Answer the questions.\n${body}`,existing);
    assert.deepEqual(parsed.errors,[],code);
  }
});

test('grades only keyed items and applies the specified comparisons',()=>{
  assert.equal(gradeIeltsAnswer(['C','A'],{answer:'A, C',pickCount:2},{type:'mcq'}),true);
  assert.equal(gradeIeltsAnswer('true',{answer:'TRUE'},{type:'tfng',variant:'tfng'}),true);
  assert.equal(gradeIeltsAnswer('a',{answer:'A'},{type:'mcq'}),true);
  assert.equal(gradeIeltsAnswer('  Sunlight  ',{answer:'sunlight',wordLimit:2},{type:'direct'}),true);
  assert.equal(gradeIeltsAnswer('Solar Energy',{answer:'sunlight',alternatives:'solar energy',wordLimit:2},{type:'direct'}),true);
  assert.equal(gradeIeltsAnswer('sun light',{answer:'sunlight',alternatives:'solar energy',wordLimit:2},{type:'direct'}),false);
  assert.equal(gradeIeltsAnswer('anything',{answer:''},{type:'short'}),null);
});

test('previews numbered answers without changing questions and rejects incomplete pastes',()=>{
  const groups=parseIeltsPaste(sample).groups;
  const parsed=parseIeltsAnswerPaste('1, true\n2, NOT GIVEN\n3, a\n4, B\n5, b\n6, A',groups);
  assert.deepEqual(parsed.errors,[]);
  assert.equal(parsed.rows.length,6);
  assert.equal(groups[0].items[0].answer,'');
  assert.deepEqual(parseIeltsAnswerPaste('1, TRUE\n1, FALSE\n9, A',groups).errors.length,2);
  assert.equal(parseIeltsAnswerPaste('3, Z',groups).errors.length,1);
  const multi=parseIeltsPaste('[GROUP: MC_MULTI]\nINSTRUCTIONS: Choose TWO.\n6–7. Pick two reasons\nA. Heat\nB. Demand\nC. Cost\nSELECT: 2',[1,2,3,4,5]).groups;
  const combined=parseIeltsAnswerPaste('6–7, a, C',multi);
  assert.deepEqual(combined.errors,[]);
  assert.equal(gradeIeltsAnswer(['C','A'],{...combined.rows[0].entry,answer:combined.rows[0].answer},multi[0]),true);
});

test('answer paste keeps optional evidence and explanation for reveal after grading',()=>{
  const groups=parseIeltsPaste(sample).groups;
  const parsed=parseIeltsAnswerPaste('1 | TRUE | The first sentence. / The second sentence. | 두 문장이 근거예요.\n2 | NOT GIVEN | | 언급되지 않아요.\n3, A',groups);
  assert.deepEqual(parsed.errors,[]);
  assert.deepEqual(parsed.rows.map(row=>[row.answer,row.evidence,row.explanation]),[
    ['TRUE','The first sentence.\nThe second sentence.','두 문장이 근거예요.'],
    ['NOT GIVEN','','언급되지 않아요.'],
    ['A',null,null],
  ]);
  assert.equal(groups[0].items[0].explanation,'');
  assert.equal(parseIeltsAnswerPaste('1 | TRUE | evidence | explanation | extra',groups).errors.length,1);
});

test('pasting again replaces grading evidence and explanation while keeping draft evidence',()=>{
  const groups=parseIeltsPaste(sample).groups,entry=groups[0].items[0];
  const body='A unique evidence sentence. Another supporting sentence.';
  const news={body,evidenceMarks:[
    {questionId:entry.id,start:0,end:4,phase:'draft'},
    {questionId:entry.id,start:10,end:18,phase:'corrected',source:'answer-paste'},
  ]};
  entry.evidence='Old evidence.';entry.explanation='Old explanation.';
  const parsed=parseIeltsAnswerPaste('1 | TRUE | A unique evidence sentence. / Another supporting sentence. | New explanation.',groups);
  assert.deepEqual(parsed.errors,[]);
  assert.deepEqual(applyIeltsAnswerRows(news,parsed.rows),{located:2,unmatched:0});
  assert.equal(entry.explanation,'New explanation.');
  assert.equal(entry.evidence,'A unique evidence sentence.\nAnother supporting sentence.');
  assert.equal(news.evidenceMarks.filter(mark=>mark.phase==='draft').length,1);
  assert.equal(news.evidenceMarks.filter(mark=>mark.phase==='corrected').length,2);
  assert.equal(news.evidenceMarks.some(mark=>mark.start===10&&mark.end===18),false);
  assert.deepEqual(locateIeltsEvidence('Repeated. Repeated.','Repeated.').unmatched,[{sentence:'Repeated.',count:2}]);
});
