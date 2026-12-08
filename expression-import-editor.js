import {parseExpressionImport} from './expression-import.js?v=20261208-editable-import';

const kinds={word:'단어',expression:'표현',sentence:'문장'};
const columns=[['quote','본문형 / 하이라이트'],['original','포함된 문장'],['form','원형 / 형태'],['meaning','뜻'],['tags','학습 태그']];

export function createExpressionImportEditor({dialog,textarea,preview,saveButton,resolve}){
  const wrap=document.createElement('div');wrap.className='expression-import-table-wrap';wrap.hidden=true;preview.before(wrap);
  let drafts=[],result=null;
  function validate(){
    if(!drafts.length){result=null;saveButton.disabled=true;preview.textContent='붙여넣을 항목을 적어 주세요.';return null}
    const serialized=drafts.map(row=>[row.kind,row.quote,row.original,row.form,row.meaning,...(row.kind==='word'?[]:[row.tags])].join(' | ')).join('\n');
    const parsed=parseExpressionImport(serialized),resolved=resolve(parsed.rows);
    const errors=[...parsed.errors,...resolved.errors],issues=new Map(),notices=new Map();
    for(const error of errors){const match=error.match(/^(\d+)행:\s*(.*)$/);if(match)issues.set(Number(match[1]),match[2])}
    for(const notice of resolved.notices||[])notices.set(notice.line,notice.reason);
    for(const [index,row] of [...wrap.querySelectorAll('tbody tr')].entries()){
      const issue=issues.get(index+1),message=row.querySelector('.expression-import-row-status');
      row.classList.toggle('invalid',!!issue);message.textContent=issue||notices.get(index+1)||'저장 가능';
    }
    saveButton.disabled=!!errors.length||!resolved.rows.length;
    preview.textContent=errors.length?`${drafts.length}행 중 ${issues.size}행을 고쳐 주세요. 표에서 바로 수정할 수 있어요.`:`${drafts.length}행 확인 · ${resolved.rows.length}개 저장 또는 태그 반영`;
    result=errors.length?null:resolved;
    return result;
  }
  function render(){
    wrap.replaceChildren();wrap.hidden=!drafts.length;if(!drafts.length){validate();return}
    const table=document.createElement('table'),head=document.createElement('thead'),body=document.createElement('tbody'),titles=document.createElement('tr');
    for(const title of ['행','종류',...columns.map(column=>column[1]),'확인']){const cell=document.createElement('th');cell.textContent=title;titles.append(cell)}
    head.append(titles);table.append(head);
    drafts.forEach((draft,index)=>{
      const row=document.createElement('tr'),line=document.createElement('th'),kindCell=document.createElement('td'),kind=document.createElement('select');
      line.scope='row';line.textContent=String(draft.line);row.append(line);
      for(const [value,label] of Object.entries({'':'종류 선택',...kinds})){const option=document.createElement('option');option.value=value;option.textContent=label;kind.append(option)}
      kind.value=draft.kind;kind.setAttribute('aria-label',`${draft.line}행 종류`);kind.onchange=()=>{draft.kind=kind.value;validate()};kindCell.append(kind);row.append(kindCell);
      for(const [field,label] of columns){
        const cell=document.createElement('td'),input=field==='original'?document.createElement('textarea'):document.createElement('input');
        if(field==='original')input.rows=2;else input.type='text';
        input.value=draft[field]||'';input.setAttribute('aria-label',`${draft.line}행 ${label}`);
        input.oninput=()=>{draft[field]=input.value;validate()};cell.append(input);row.append(cell);
      }
      const status=document.createElement('td');status.className='expression-import-row-status';row.append(status);body.append(row);
    });
    table.append(body);wrap.append(table);validate();
  }
  textarea.oninput=()=>{
    drafts=textarea.value.split(/\r?\n/).flatMap((line,index)=>{
      if(!line.trim())return [];
      const parts=line.split(line.includes('|')?'|':'\t').map(part=>part.trim());
      const kind=({단어:'word',표현:'expression',문장:'sentence',word:'word',expression:'expression',sentence:'sentence'})[parts[0]?.toLowerCase()]||'';
      return [{line:index+1,kind,quote:parts[1]||'',original:parts[2]||'',form:parts[3]||'',meaning:parts[4]||'',tags:parts.slice(5).join(' | ')}];
    });
    render();
  };
  return {getResult:validate,reset(){textarea.value='';drafts=[];wrap.replaceChildren();wrap.hidden=true;result=null;saveButton.disabled=true;preview.textContent='한 줄씩 붙여넣으면 아래 표에서 바로 고칠 수 있어요.'},get rows(){return result?.rows||[]}};
}
