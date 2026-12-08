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
  return `다음 표현마다 괄호 안에 적힌 각 태그의 문제를 2개씩 만들어줘. 이미 문제가 있는 태그는 목록에서 빠져 있어. 한 카드에 태그가 여러 개면 각 태그별로 2개씩 만들어줘. 표현만 보고 새 문장을 만들어줘.\nto speak는 실제 대화에서 자연스럽게 들리는 영어 질문, 그 아래 보여줄 한국어 답변 방향, 해당 표현을 사용한 짧고 구어체인 영어 한 문장 모범 답안을 만들어줘. 학습자는 먼저 답을 말하고 모범 답안과 비교할 거야.\n형식은 한 문제에 한 줄씩, 태그를 첫 칸에 넣어줘.\nto read | 표현 형태 | [[밑줄 부분]]이 있는 영어 문장 | 같은 뜻의 문장 | 오답1 | 오답2 | 오답3\nto write | 표현 형태 | 영어 문장 | 한국어 번역\nto speak | 표현 형태 | 영어 질문 | 한국어 답변 방향 | 영어 모범 답안\n설명이나 번호 없이 복붙할 줄만 보내줘.\n\n${lines.join('\n')}`;
}

export function dailyWritingPrompt(cards){
  const fresh=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes('write')&&questionCount(card,'practiceQuestions')===0);
  const lines=fresh.map(card=>card.form);
  return `다음 to write 표현·문장마다 영작할 문장 2개씩 만들어줘. 복붙 형식: 표현 형태 | 영어 문장 | 한국어 번역\n\n${lines.join('\n')}`;
}

export function dailyReadingPrompt(cards){
  const lines=cards.filter(card=>card.type!=='words'&&cardPurposes(card).includes('read')&&questionCount(card,'readingQuestions')===0).map(card=>card.form);
  return `다음 to read 표현마다 독해 문제 2개씩 만들어줘. 복붙 형식: 표현 형태 | [[밑줄 부분]]이 있는 영어 문장 | 같은 뜻의 문장 | 오답1 | 오답2 | 오답3\n\n${lines.join('\n')}`;
}

export function miniTaskPrompt(purpose,cards){
  const forms=cards.map(card=>card.form).join(', ');
  const intro=`${forms}를 활용해서 `;
  if(purpose==='read'){
    const questionCount=Math.min(10,Math.max(3,cards.length));
    return intro+`최소 200단어, 최대 900단어의 영어 독해 문단 1개와 간단한 영어 서술형 질문·답을 정확히 ${questionCount}쌍 만들어줘. 선택한 표현 ${cards.length}개에 맞춰 문단 길이를 조절하고, 표현은 자연스럽게 배치해줘. 복붙할 수 있도록 전체를 한 줄로 출력하고 각 칸은 | 로 구분해줘. 형식: 제목 | 영어 문단 | 질문1 | 답1 | 질문2 | 답2 | ... | 질문${questionCount} | 답${questionCount}. 질문·답 쌍은 빠짐없이 ${questionCount}개만 넣어줘. 제목·문단·질문·답 안에는 | 문자를 쓰지 마.`;
  }
  if(purpose==='write')return intro+'문단 영작 문제를 만들어줘. 복붙 형식: 제목 | 한국어 문단 | 영어 문단';
  return intro+'2분 스피치 주제를 만들어줘. 복붙 형식: 제목 | 영어 스피치 주제 | 핵심 아이디어';
}
