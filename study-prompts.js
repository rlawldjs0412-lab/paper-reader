import {cardPurposes} from './purpose-tags.js';

export const isSpeakingQuestion=question=>/[A-Za-z]/.test(question?.question||'')&&Boolean(question?.guidance?.trim())&&/[A-Za-z]/.test(question?.answer||'');
const questionCount=(card,field)=>card.sources.reduce((count,source)=>count+((source.note||source.entry)?.[field]?.filter(question=>field!=='speakingQuestions'||isSpeakingQuestion(question)).length||0),0);
const questionField={read:'readingQuestions',write:'practiceQuestions',speak:'speakingQuestions'};

export function missingQuestionTags(card){
  if(card.type==='words')return [];
  return cardPurposes(card).filter(purpose=>questionCount(card,questionField[purpose])===0);
}

export function bulkTaggedQuestionPrompt(cards,purpose=null){
  const lines=cards.map(card=>({form:card.form,tags:missingQuestionTags(card).filter(tag=>!purpose||tag===purpose)})).filter(row=>row.tags.length)
    .map(row=>`${row.form} (${row.tags.map(tag=>`to ${tag}`).join(', ')})`);
  return `양식 (태그마다 2문제, 한 문제 한 줄):\nto read | 표현 형태 | [[밑줄 부분]]이 있는 영어 문장 | 같은 뜻의 문장 | 오답1 | 오답2 | 오답3\nto write | 표현 형태 | 영어 문장 | 한국어 번역\nto speak | 표현 형태 | 영어 질문 | 영어 한 문장 답 | 한국어 답변 방향\n표현(태그):\n${lines.join('\n')}`;
}

export function dailyWritingPrompt(cards){
  const fresh=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes('write')&&questionCount(card,'practiceQuestions')===0);
  const lines=fresh.map(card=>card.form);
  return `양식 (표현마다 2문제, 한 문제 한 줄): 표현 형태 | 영어 문장 | 한국어 번역\n표현:\n${lines.join('\n')}`;
}

export function dailyReadingPrompt(cards){
  const lines=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes('read')&&questionCount(card,'readingQuestions')===0).map(card=>card.form);
  return `양식 (표현마다 2문제, 한 문제 한 줄): 표현 형태 | [[밑줄 부분]]이 있는 영어 문장 | 같은 뜻의 문장 | 오답1 | 오답2 | 오답3\n표현:\n${lines.join('\n')}`;
}

export function miniTaskTemplate(purpose){
  if(purpose==='read')return '양식 (본문에 맞춰 3~10문제): 제목 | 영어 본문(200~900단어, 여러 문단 가능, 각 문제 근거는 [[문제번호:본문 구절]]) | 질문1 | 답1 | … | 질문N | 답N\n표현: {표현}';
  if(purpose==='write')return '선택한 표현을 모두 사용해 공백 포함 약 250자의 자연스러운 영어 에세이를 쓰고, 한국어 번역을 붙여 주세요. 두 본문의 문단 구분을 맞춰 주세요.\n양식: 제목 | 영어 문단 | 한국어 문단\n표현: {표현}';
  return '양식 (2분 스피치): 제목 | 영어 스피치 주제 | 핵심 아이디어\n표현: {표현}';
}
export function normalizeMiniTaskTemplate(purpose,template){
  const source=String(template||miniTaskTemplate(purpose));
  if(purpose!=='write')return source;
  const oldDefault=`양식: 제목 | 영어 문단 | 한국어 문단 (영어를 먼저 쓰고 한국어로 문장별 번역, 문장 수 동일)
표현: {표현}`;
  const oldPrefix='영어 문단을 먼저 작성하고 한국어 문단은 이를 문장별로 번역하세요.\n';
  if(source===oldDefault||source===oldPrefix+oldDefault)return miniTaskTemplate('write');
  const previousEssayDefault='선택한 표현을 모두 사용해 공백 포함 약 250자의 자연스러운 영어 에세이를 쓰고, 문장별 한국어 번역을 붙여 주세요.\n양식: 제목 | 영어 문단 | 한국어 문단\n표현: {표현}';
  if(source===previousEssayDefault)return miniTaskTemplate('write');
  if(source===miniTaskTemplate('write'))return source;
  const reordered=source.replace(/한국어\s*문단\s*\|\s*영어\s*문단/g,'영어 문단 | 한국어 문단').replace(/한국어[·∙/]영어\s*문장\s*수/g,'영어·한국어 문장 수');
  return /영어(?:\s*문단)?(?:을|를)?\s*먼저/.test(reordered)?reordered:'영어 문단을 먼저 작성하고 한국어 문단은 이를 문장별로 번역하세요.\n'+reordered;
}
export function miniTaskPrompt(purpose,cards,template=miniTaskTemplate(purpose)){
  return normalizeMiniTaskTemplate(purpose,template).replaceAll('{표현}',cards.map(card=>card.form).join(', '));
}
