import {cardMetric} from './study-sort.js';
import {cardPurposes,PURPOSE_LABELS} from './purpose-tags.js';

export function dailyWritingPrompt(cards){
  const fresh=cards.filter(card=>card.type!=='words'&&cardMetric(card,'practiceCompletions')===0);
  const lines=fresh.map(card=>`${card.form} (${cardPurposes(card).map(purpose=>PURPOSE_LABELS[purpose]).join(', ')})`);
  return `다음 표현·문장마다 영작할 문장 2개씩 만들어줘. 복붙 형식: 표현 형태 | 영어 문장 | 한국어 번역\n\n${lines.join('\n')}`;
}

export function miniTaskPrompt(purpose,cards){
  const forms=cards.map(card=>`${card.form} (${cardPurposes(card).map(tag=>PURPOSE_LABELS[tag]).join(', ')})`).join(', ');
  const intro=`${forms}를 활용해서 `;
  if(purpose==='read')return intro+'독해 문단과 간단한 서술형 질문 3개를 만들어줘. 복붙 형식: 제목 | 영어 문단 | 질문1 | 답1 | 질문2 | 답2 | 질문3 | 답3';
  if(purpose==='write')return intro+'문단 영작 문제를 만들어줘. 복붙 형식: 제목 | 한국어 문단 | 영어 문단';
  return intro+'2분 스피치 주제를 만들어줘. 복붙 형식: 제목 | 영어 스피치 주제 | 핵심 아이디어';
}
