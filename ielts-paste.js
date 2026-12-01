// Parses question text for the currently open News article. No article data is read here.
export const IELTS_CODES={
  MC_SINGLE:'mcq',MC_MULTI:'mcq',TFNG:'tfng',YNNG:'tfng',
  MATCH_HEADINGS:'headings',MATCH_INFORMATION:'information',
  MATCH_FEATURES:'people',MATCH_ENDINGS:'endings',
  WORD_BANK:'bank',TEXT_COMPLETION:'direct',DIAGRAM_LABEL:'diagram',SHORT_ANSWER:'short'
};
const id=()=>crypto.randomUUID();
const trim=value=>String(value||'').trim();
const makeItem=(number,line)=>({id:id(),number,sourceLine:line,prompt:'',options:[],answer:'',alternatives:'',evidence:'',explanation:'',wordLimit:0,pickCount:1});
const numbered=/^(\d+)(?:\s*[–—-]\s*(\d+))?\s*[.)]\s*(.*)$/;
const choice=/^([A-H]|[ivxlcdm]+)\s*[.)]\s*(.*)$/;
const keyLine=/^(INSTRUCTIONS|REUSE|SELECT|FORMAT|LAYOUT|BANK|TEXT|DIAGRAM)\s*:\s*(.*)$/i;
const slots=text=>[...text.matchAll(/\{\{(\d+)\}\}/g)].map(match=>Number(match[1]));
const wordNumbers={ONE:1,TWO:2,THREE:3,FOUR:4,FIVE:5,SIX:6,SEVEN:7,EIGHT:8,NINE:9,TEN:10};
function instructionLimit(text){
  const match=text.match(/NO MORE THAN\s+(\d+|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN)\s+WORDS?/i);
  return match?Number(match[1])||wordNumbers[match[1].toUpperCase()]:0;
}
function readBank(line,entries,errors){
  const text=trim(line.text);if(!text)return;
  const match=text.match(choice);
  const key=match?match[1]:String.fromCharCode(65+entries.length);
  const value=match?trim(match[2]):text;
  if(!value&&key.length>1)errors.push({line:line.number,message:'보기 내용을 입력해 주세요.'});
  if(entries.some(entry=>entry.key.toLowerCase()===key.toLowerCase()))errors.push({line:line.number,message:`보기 ${key}가 중복됐어요.`});
  entries.push({key,text:value||key});
}
function inferLayout(text){
  if(text.split('\n').some(line=>line.includes('|')))return 'table';
  if(text.includes('→')||text.includes('↓'))return 'flowchart';
  return 'summary';
}
function parseBlock(block,errors){
  const code=block.code,type=IELTS_CODES[code];
  if(!type){errors.push({line:block.line,message:`알 수 없는 유형 ${code}`});return null}
  const g={id:id(),type,sourceCode:code,sourceLine:block.line,instructions:'',options:[],bankEntries:[],reuseOptions:true,
    sections:[],template:'',layout:'summary',diagramKind:'text',diagramText:'',diagramImage:'',items:[],responses:{},marks:{},reviewNotes:{},submitted:false};
  if(code==='YNNG')g.variant='ynng';else if(code==='TFNG')g.variant='tfng';
  let section='questions',current=null,defaultPick=code==='MC_MULTI'?0:1,explicitFormat='';
  const textLines=[],diagramLines=[],slotLines=new Map();
  const remember=(value,line)=>{for(const number of slots(value))if(!slotLines.has(number))slotLines.set(number,line)};
  for(const line of block.lines){
    const raw=line.text,text=trim(raw),directive=text.match(keyLine);
    if(directive){
      const key=directive[1].toUpperCase(),value=trim(directive[2]);
      if(key==='INSTRUCTIONS'){g.instructions=value;section='questions';continue}
      if(key==='REUSE'){if(!/^(YES|NO)$/i.test(value))errors.push({line:line.number,message:'REUSE는 YES 또는 NO여야 해요.'});else g.reuseOptions=value.toUpperCase()==='YES';continue}
      if(key==='SELECT'){
        const count=Number(value);if(!Number.isInteger(count)||count<1)errors.push({line:line.number,message:'SELECT에는 1 이상의 숫자를 적어 주세요.'});
        else if(current)current.pickCount=count;else defaultPick=count;
        continue;
      }
      if(key==='FORMAT'||key==='LAYOUT'){explicitFormat=value.toLowerCase();continue}
      if(key==='BANK'){section='bank';if(value)readBank({number:line.number,text:value},g.bankEntries,errors);continue}
      if(key==='TEXT'){section='text';if(value){textLines.push(value);remember(value,line.number)}continue}
      if(key==='DIAGRAM'){section='diagram';if(value){diagramLines.push(value);remember(value,line.number)}continue}
    }
    if(section==='bank'&&!numbered.test(text)){if(text)readBank(line,g.bankEntries,errors);continue}
    if(section==='bank')section='questions';
    if(section==='text'){textLines.push(raw);remember(raw,line.number);continue}
    if(section==='diagram'){diagramLines.push(raw);remember(raw,line.number);continue}
    if(!text)continue;
    const question=text.match(numbered);
    if(question){
      const first=Number(question[1]),last=question[2]?Number(question[2]):first;
      if(last<first)errors.push({line:line.number,message:'번호 범위의 끝이 시작보다 작아요.'});
      if(last-first>20)errors.push({line:line.number,message:'한 문항의 번호 범위가 너무 길어요.'});
      current=makeItem(first,line.number);if(last!==first)current.numberEnd=last;
      current.prompt=trim(question[3]);current.pickCount=defaultPick||Math.max(1,last-first+1);
      g.items.push(current);continue;
    }
    const option=text.match(choice);
    if(option&&type==='mcq'&&current){
      if(current.options.some(entry=>entry.key===option[1]))errors.push({line:line.number,message:`${current.number}번 보기 ${option[1]}가 중복됐어요.`});
      current.options.push({key:option[1],text:trim(option[2])});continue;
    }
    if(current)current.prompt+=(current.prompt?'\n':'')+raw;
    else if(g.instructions)g.instructions+='\n'+text;
    else errors.push({line:line.number,message:'문항 번호 또는 지시문을 읽을 수 없어요.'});
  }
  if(!g.instructions)errors.push({line:block.line,message:'INSTRUCTIONS가 없어요.'});
  g.bankEntries=g.bankEntries.filter(entry=>entry.text);
  g.options=g.bankEntries.map(entry=>entry.text);
  if(type==='bank'||type==='direct'||type==='diagram'){
    g.template=(type==='diagram'?diagramLines:textLines).join('\n').replace(/^\n+|\n+$/g,'');
    if(type==='diagram')g.diagramText=g.template;
    const found=slots(g.template),unique=new Set(found);
    if(!found.length)errors.push({line:block.line,message:`${type==='diagram'?'DIAGRAM':'TEXT'}에 {{번호}} 빈칸이 없어요.`});
    if(unique.size!==found.length)errors.push({line:block.line,message:'같은 빈칸 번호가 두 번 나왔어요.'});
    if(g.items.length)errors.push({line:block.line,message:'이 유형은 TEXT/DIAGRAM의 {{번호}}로 문항을 지정해 주세요.'});
    g.items=[...unique].map(number=>makeItem(number,slotLines.get(number)||block.line));
    g.layout=explicitFormat||inferLayout(g.template);
  }
  if(!g.items.length)errors.push({line:block.line,message:'문항이 없어요.'});
  if(['bank','headings','information','people','endings'].includes(type)&&!g.bankEntries.length)errors.push({line:block.line,message:'BANK 보기가 없어요.'});
  if(type==='mcq')for(const entry of g.items){
    if(entry.options.length<2)errors.push({line:entry.sourceLine,message:`${entry.number}번 보기가 부족해요.`});
    if(code==='MC_SINGLE'&&entry.numberEnd)errors.push({line:entry.sourceLine,message:'MC_SINGLE에는 번호 범위를 쓸 수 없어요.'});
    if(code==='MC_MULTI'){
      if(entry.pickCount<2)errors.push({line:entry.sourceLine,message:`${entry.number}번은 SELECT: 2처럼 선택 개수를 적어 주세요.`});
      if(entry.numberEnd&&entry.pickCount!==entry.numberEnd-entry.number+1)errors.push({line:entry.sourceLine,message:'번호 범위와 SELECT 개수가 달라요.'});
    }
  }
  if(type==='information')g.sections=g.bankEntries.map(entry=>({label:entry.key,start:entry.text}));
  if(type==='headings')g.sections=g.items.map(entry=>({label:trim(entry.prompt).replace(/^Paragraph\s+/i,''),start:''}));
  const limit=instructionLimit(g.instructions);
  if(limit&&['direct','short','diagram'].includes(type))for(const entry of g.items)entry.wordLimit=limit;
  g.allowNumber=/\b(?:A\s+)?NUMBER\b/i.test(g.instructions);
  for(const entry of g.items)if(!entry.prompt&&!['bank','direct','diagram'].includes(type))errors.push({line:entry.sourceLine,message:`${entry.number}번 문항 내용이 없어요.`});
  const numbers=g.items.flatMap(entry=>Array.from({length:Math.max(1,Math.min(21,(entry.numberEnd||entry.number)-entry.number+1))},(_,index)=>entry.number+index));
  return {group:g,numbers,summary:{code,type,count:numbers.length,first:Math.min(...numbers),last:Math.max(...numbers),line:block.line}};
}
export function parseIeltsPaste(source,existingNumbers=[]){
  const rows=String(source||'').replace(/\r\n?/g,'\n').split('\n').map((text,index)=>({number:index+1,text}));
  const errors=[],blocks=[];let active=null;
  for(const line of rows){
    const match=trim(line.text).match(/^\[GROUP:\s*([^\]]+)\]$/i);
    if(match){active={code:trim(match[1]).toUpperCase(),line:line.number,lines:[]};blocks.push(active);continue}
    if(active)active.lines.push(line);
    else if(trim(line.text))errors.push({line:line.number,message:'[GROUP: 유형코드] 앞에 텍스트가 있어요.'});
  }
  if(!blocks.length)errors.push({line:1,message:'[GROUP: 유형코드]를 찾지 못했어요.'});
  const parsed=blocks.map(block=>parseBlock(block,errors)).filter(Boolean);
  const used=new Map();for(const number of existingNumbers)used.set(number,0);
  for(const part of parsed)for(const entry of part.group.items)for(let number=entry.number;number<=Math.min(entry.numberEnd||entry.number,entry.number+20);number++){
    const line=entry.sourceLine||part.summary.line;
    if(!Number.isInteger(number)||number<1||number>200){errors.push({line,message:'번호는 1부터 200까지 입력해 주세요.'});continue}
    if(used.has(number))errors.push({line,message:`${number}번이 ${used.get(number)===0?'기존 문제와':'붙여넣은 문제 안에서'} 중복돼요.`});
    else used.set(number,line);
  }
  const ordered=[...used.keys()].sort((a,b)=>a-b);
  for(let expected=1;expected<=Math.min(200,ordered.at(-1)||0);expected++)if(!used.has(expected))errors.push({line:parsed[0]?.summary.line||1,message:`${expected}번 문항이 누락됐어요.`});
  return {groups:parsed.map(part=>part.group),preview:parsed.map(part=>part.summary),errors};
}
