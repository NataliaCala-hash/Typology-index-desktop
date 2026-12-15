/* documents, spreadsheets and presentations */
const xmlEsc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const clean_=html=>window.DOMPurify?DOMPurify.sanitize(html,{FORBID_TAGS:["style","form","input","button","img","iframe","video","audio"],FORBID_ATTR:["style","class","id","srcset"]}):"";
/* ----- documents ----- */
function docxBlob(root){
  const paras=[];
  const runs=(node,fmt={})=>{
    if(node.nodeType===3)return node.textContent?`<w:r><w:rPr>${fmt.b?"<w:b/>":""}${fmt.i?"<w:i/>":""}${fmt.u?'<w:u w:val="single"/>':""}${fmt.sup?'<w:vertAlign w:val="superscript"/>':""}</w:rPr><w:t xml:space="preserve">${xmlEsc(node.textContent)}</w:t></w:r>`:"";
    const t=node.nodeName;if(t==="BR")return"<w:r><w:br/></w:r>";
    const f={...fmt,b:fmt.b||t==="B"||t==="STRONG",i:fmt.i||t==="I"||t==="EM",u:fmt.u||t==="U",sup:fmt.sup||t==="SUP"};
    return[...node.childNodes].map(c=>runs(c,f)).join("");
  };
  const para=(content,size,bold,prefix="")=>paras.push(`<w:p>${size?`<w:pPr><w:outlineLvl w:val="${size>30?0:1}"/></w:pPr>`:""}${prefix?`<w:r><w:t xml:space="preserve">${prefix}</w:t></w:r>`:""}${size?content.replace(/<w:rPr>/g,`<w:rPr><w:b/><w:sz w:val="${size}"/>`):content}</w:p>`);
  const walk=el=>{let loose="";const flush=()=>{if(loose){para(loose);loose=""}};
    el.childNodes.forEach(c=>{const t=c.nodeName;
      if(/^H[1-3]$/.test(t)){flush();para(runs(c),{H1:36,H2:28,H3:24}[t],true)}
      else if(t==="UL"||t==="OL"){flush();[...c.children].forEach((li,i)=>para(runs(li),0,false,t==="UL"?"•  ":`${i+1}.  `))}
      else if(t==="TABLE"){flush();c.querySelectorAll("tr").forEach(tr=>para([...tr.children].map(td=>runs(td)).join("<w:r><w:tab/></w:r>")))}
      else if(t==="P"||t==="DIV"||t==="BLOCKQUOTE"){flush();if(c.querySelector("h1,h2,h3,ul,ol,p,div,table"))walk(c);else para(runs(c))}
      else loose+=runs(c)});flush()};
  walk(root);
  const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([["[Content_Types].xml",head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ["_rels/.rels",head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ["word/document.xml",head+`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.join("")||"<w:p/>"}</w:body></w:document>`]]);
}
function docEditor(root,f,changed){
  const page=h("div",{class:"docpage",contenteditable:"true",role:"textbox","aria-multiline":"true","aria-label":"Document text",id:"docpage"});
  page.innerHTML=clean_(f.html||"<p><br></p>");
  page.oninput=()=>{f.html=clean_(page.innerHTML);changed()};
  page.onpaste=e=>{e.preventDefault();document.execCommand("insertText",false,e.clipboardData.getData("text/plain"))};
  const cmd=(label,title,c,arg)=>h("button",{title,onmousedown:e=>e.preventDefault(),onclick:()=>{page.focus();document.execCommand(c,false,arg);page.oninput()}},label);
  root.append(h("div",{class:"row small toolbar"},cmd("B","Bold (Ctrl+B)","bold"),cmd("I","Italic (Ctrl+I)","italic"),cmd("U","Underline (Ctrl+U)","underline"),cmd("H1","Heading 1","formatBlock","h1"),cmd("H2","Heading 2","formatBlock","h2"),cmd("H3","Heading 3","formatBlock","h3"),cmd("¶","Body text","formatBlock","p"),cmd("• List","Bulleted list","insertUnorderedList"),cmd("1. List","Numbered list","insertOrderedList"),cmd("x²","Superscript","superscript"),cmd("Undo","Undo (Ctrl+Z)","undo"),cmd("Redo","Redo (Ctrl+Y)","redo"),
    h("button",{onclick:()=>saveFile(safeName(f.name)+".docx",docxBlob(page))},"Export .docx"),h("button",{onclick:()=>saveFile(safeName(f.name)+".html",`<!doctype html><meta charset="utf-8"><title>${xmlEsc(f.name)}</title>${clean_(page.innerHTML)}`)},"Export .html")),page);
}
/* ----- spreadsheet formulas ----- */
const colName=c=>{let s="";for(c++;c;c=Math.floor((c-1)/26))s=String.fromCharCode(65+(c-1)%26)+s;return s};
const colNum=s=>[...s].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;
const ref=(r,c)=>colName(c)+(r+1);
const parseRef=s=>{const m=s.toUpperCase().match(/^\$?([A-Z]{1,2})\$?(\d+)$/);return m&&{c:colNum(m[1]),r:+m[2]-1}};
const shiftFormula=(src,dr,dc)=>!String(src).startsWith("=")?src:src.replace(/("[^"]*")|(\$?)\b([A-Z]{1,2})(\$?)(\d+)\b/g,(m,str,d1,col,d2,row)=>str?str:d1+(d1?col:colName(Math.max(0,colNum(col)+dc)))+d2+(d2?row:Math.max(1,+row+dr)));
class CellError{constructor(code){this.code=code}toString(){return this.code}}
const flat=a=>a.flat(3),nums=a=>flat(a).filter(v=>typeof v==="number");
const num=v=>{if(Array.isArray(v))v=flat(v)[0];if(v instanceof CellError)throw v;if(v===""||v==null)return 0;if(typeof v==="boolean")return+v;const n=Number(v);if(Number.isNaN(n))throw new CellError("#VALUE!");return n};
const mean=a=>{if(!a.length)throw new CellError("#DIV/0!");return a.reduce((s,x)=>s+x,0)/a.length};
const variance=(a,sample)=>{if(a.length<(sample?2:1))throw new CellError("#DIV/0!");const m=mean(a);return a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-(sample?1:0))};
const criterion=c=>{const m=String(c).match(/^(<>|>=|<=|=|>|<)?(.*)$/),op=m[1]||"=",t=m[2],n=t!==""&&!Number.isNaN(+t)?+t:null;return v=>{const a=n!==null&&typeof v==="number"?v:String(v).toLowerCase(),b=n!==null&&typeof v==="number"?n:t.toLowerCase();return op==="="?a===b:op==="<>"?a!==b:op===">"?a>b:op==="<"?a<b:op===">="?a>=b:a<=b}};
const FUNCS={
  SUM:(...a)=>nums(a).reduce((s,x)=>s+x,0),AVERAGE:(...a)=>mean(nums(a)),MIN:(...a)=>nums(a).length?Math.min(...nums(a)):0,MAX:(...a)=>nums(a).length?Math.max(...nums(a)):0,
  COUNT:(...a)=>nums(a).length,COUNTA:(...a)=>flat(a).filter(v=>v!=="").length,COUNTBLANK:(...a)=>flat(a).filter(v=>v==="").length,
  MEDIAN:(...a)=>{const s=nums(a).sort((x,y)=>x-y);if(!s.length)throw new CellError("#NUM!");const m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2},
  MODE:(...a)=>{const c=new Map();nums(a).forEach(x=>c.set(x,(c.get(x)||0)+1));const top=[...c].sort((x,y)=>y[1]-x[1])[0];if(!top||top[1]<2)throw new CellError("#N/A");return top[0]},
  VAR:(...a)=>variance(nums(a),1),VARP:(...a)=>variance(nums(a),0),STDEV:(...a)=>Math.sqrt(variance(nums(a),1)),STDEVP:(...a)=>Math.sqrt(variance(nums(a),0)),
  CORREL:(x,y)=>{const a=nums([x]),b=nums([y]);if(a.length!==b.length||a.length<2)throw new CellError("#N/A");const ma=mean(a),mb=mean(b),d=Math.sqrt(a.reduce((s,v)=>s+(v-ma)**2,0)*b.reduce((s,v)=>s+(v-mb)**2,0));if(!d)throw new CellError("#DIV/0!");return a.reduce((s,v,i)=>s+(v-ma)*(b[i]-mb),0)/d},
  ROUND:(x,d=0)=>{const k=10**num(d);return Math.sign(num(x))*Math.round(Math.abs(num(x))*k)/k},ABS:x=>Math.abs(num(x)),SQRT:x=>{if(num(x)<0)throw new CellError("#NUM!");return Math.sqrt(num(x))},POWER:(a,b)=>num(a)**num(b),LN:x=>Math.log(num(x)),LOG:(x,b=10)=>Math.log(num(x))/Math.log(num(b)),LOG10:x=>Math.log10(num(x)),EXP:x=>Math.exp(num(x)),INT:x=>Math.floor(num(x)),MOD:(a,b)=>{if(!num(b))throw new CellError("#DIV/0!");return((num(a)%num(b))+num(b))%num(b)},
  AND:(...a)=>flat(a).every(v=>num(v)),OR:(...a)=>flat(a).some(v=>num(v)),NOT:x=>!num(x),
  CONCAT:(...a)=>flat(a).join(""),CONCATENATE:(...a)=>flat(a).join(""),LEN:s=>[...String(s)].length,LEFT:(s,n=1)=>[...String(s)].slice(0,num(n)).join(""),RIGHT:(s,n=1)=>num(n)?[...String(s)].slice(-num(n)).join(""):"",MID:(s,a,n)=>[...String(s)].slice(num(a)-1,num(a)-1+num(n)).join(""),UPPER:s=>String(s).toUpperCase(),LOWER:s=>String(s).toLowerCase(),TRIM:s=>String(s).replace(/\s+/g," ").trim(),
  COUNTIF:(r,c)=>flat([r]).filter(criterion(c)).length,
  SUMIF:(r,c,s)=>{const a=flat([r]),b=flat([s||r]),t=criterion(c);return a.reduce((n,v,i)=>n+(t(v)&&typeof b[i]==="number"?b[i]:0),0)},
  AVERAGEIF:(r,c,s)=>{const a=flat([r]),b=flat([s||r]),t=criterion(c);return mean(a.map((v,i)=>t(v)?b[i]:null).filter(v=>typeof v==="number"))},
  VLOOKUP:(v,t,c,approx=true)=>{let found=null;for(const row of t){if(String(row[0]).toLowerCase()===String(v).toLowerCase()){found=row;break}if(num(approx)&&typeof row[0]===typeof v&&row[0]<=v)found=row}if(!found)throw new CellError("#N/A");const x=found[num(c)-1];if(x===undefined)throw new CellError("#REF!");return x},
  INDEX:(t,r,c=1)=>{const x=t.length===1&&arguments.length<3?t[0][num(r)-1]:t[num(r)-1]?.[num(c)-1];if(x===undefined)throw new CellError("#REF!");return x},
  MATCH:(v,r)=>{const i=flat([r]).findIndex(x=>String(x).toLowerCase()===String(v).toLowerCase());if(i<0)throw new CellError("#N/A");return i+1}
};
FUNCS.INDEX=(t,r,c)=>{const x=c===undefined&&t.length===1?t[0][num(r)-1]:t[num(r)-1]?.[c===undefined?0:num(c)-1];if(x===undefined)throw new CellError("#REF!");return x};
function evaluate(src,get){
  const tokens=src.match(/"(?:[^"]|"")*"|\$?[A-Za-z]{1,2}\$?\d+(?![\w(])|\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+|[A-Za-z][A-Za-z0-9.]*|<>|<=|>=|[-+*\/^&=<>(),:%]|\S/g)||[];
  let i=0;const peek=()=>tokens[i],take=()=>tokens[i++],expect=t=>{if(take()!==t)throw new CellError("#ERROR!")};
  const binary=(next,ops)=>()=>{let a=next();while(ops[peek()]){const f=ops[take()],b=next();a=f(a,b)}return a};
  const primary=()=>{
    const t=take();if(t===undefined)throw new CellError("#ERROR!");
    if(t==="("){const v=expr();expect(")");return v}
    if(t[0]==='"')return t.slice(1,-1).replace(/""/g,'"');
    if(/^\d|^\./.test(t))return+t;
    const a=parseRef(t);
    if(a){if(peek()===":"){take();const b=parseRef(take()||"");if(!b)throw new CellError("#REF!");const r1=Math.min(a.r,b.r),r2=Math.max(a.r,b.r),c1=Math.min(a.c,b.c),c2=Math.max(a.c,b.c);if((r2-r1+1)*(c2-c1+1)>20000)throw new CellError("#REF!");return Array.from({length:r2-r1+1},(_,r)=>Array.from({length:c2-c1+1},(_,c)=>get(r1+r,c1+c)))}
      const v=get(a.r,a.c);if(v instanceof CellError)throw v;return v}
    const name=t.toUpperCase();
    if(name==="TRUE"||name==="FALSE")return name==="TRUE";
    if(peek()!=="(")throw new CellError("#NAME?");
    take();
    const args=[];
    // IF and IFERROR only evaluate the branch they need
    if(name==="IF"||name==="IFERROR"){
      const spans=[];let depth=0,start=i;for(;i<tokens.length;i++){const k=tokens[i];if(k==="(")depth++;else if(k===")"){if(!depth)break;depth--}else if(k===","&&!depth){spans.push([start,i]);start=i+1}}
      spans.push([start,i]);const end=i+1;const run=s=>{if(!s)return false;i=s[0];const v=expr();if(i!==s[1])throw new CellError("#ERROR!");return v};
      let out;if(name==="IF")out=run(spans[0]&&spans[0])&&true,out=num(run(spans[0]))?run(spans[1]):run(spans[2]);else{try{out=run(spans[0])}catch(e){if(!(e instanceof CellError))throw e;out=run(spans[1])}}
      i=end;return out;
    }
    if(!Object.hasOwn(FUNCS,name))throw new CellError("#NAME?");
    if(peek()!==")")do args.push(expr());while(peek()===","&&take());
    expect(")");return FUNCS[name](...args);
  };
  const percent=()=>{let v=primary();while(peek()==="%"){take();v=num(v)/100}return v};
  const unary=()=>peek()==="-"?(take(),-num(unary())):peek()==="+"?(take(),unary()):percent();
  const power=binary(unary,{"^":(a,b)=>num(a)**num(b)});
  const term=binary(power,{"*":(a,b)=>num(a)*num(b),"/":(a,b)=>{if(!num(b))throw new CellError("#DIV/0!");return num(a)/num(b)}});
  const sum=binary(term,{"+":(a,b)=>num(a)+num(b),"-":(a,b)=>num(a)-num(b)});
  const join=binary(sum,{"&":(a,b)=>String(a)+String(b)});
  const low=v=>typeof v==="string"?v.toLowerCase():v;
  const expr=binary(join,{"=":(a,b)=>low(a)===low(b),"<>":(a,b)=>low(a)!==low(b),"<":(a,b)=>a<b,">":(a,b)=>a>b,"<=":(a,b)=>a<=b,">=":(a,b)=>a>=b});
  const v=expr();if(i!==tokens.length)throw new CellError("#ERROR!");
  return Array.isArray(v)?flat(v)[0]:v;
}
function calculator(cells){
  const done=new Map(),busy=new Set();
  const get=(r,c)=>{
    const k=ref(r,c);if(done.has(k))return done.get(k);
    const raw=cells[k]?.v??"";let v;
    if(typeof raw==="string"&&raw.startsWith("=")&&raw.length>1){
      if(busy.has(k))return new CellError("#CIRC!");
      busy.add(k);try{v=evaluate(raw.slice(1),get);if(typeof v==="number"&&!Number.isFinite(v))v=new CellError("#NUM!")}catch(e){v=e instanceof CellError?e:new CellError("#ERROR!")}busy.delete(k);
    }else v=raw!==""&&!Number.isNaN(Number(raw))&&String(raw).trim()!==""?Number(raw):raw;
    done.set(k,v);return v;
  };
  return get;
}
const shown=v=>typeof v==="number"?String(+v.toPrecision(12)):typeof v==="boolean"?String(v).toUpperCase():String(v);
/* ----- spreadsheet grid ----- */
function sheetEditor(root,f,changed){
  f.cells||={};f.rows||=40;f.cols||=12;
  let cur={r:0,c:0},anchor={r:0,c:0},editing=null,clip=null;const undo=[],redo=[];
  const bar=h("input",{id:"fbar","aria-label":"Formula bar",style:"flex:1 1 200px;font-family:ui-monospace,monospace"}),where=h("strong",{style:"min-width:70px"});
  const table=h("table",{class:"sheet"}),wrap=h("div",{class:"sheetwrap",tabindex:"0","aria-label":"Spreadsheet grid"},table),stats=h("div",{class:"mute",role:"status"});
  const tds=[];
  function build(){
    tds.length=0;
    table.replaceChildren(h("tr",{},h("th",{}),Array.from({length:f.cols},(_,c)=>h("th",{},colName(c)))),...Array.from({length:f.rows},(_,r)=>{tds[r]=[];return h("tr",{},h("th",{},String(r+1)),Array.from({length:f.cols},(_,c)=>tds[r][c]=h("td",{"data-r":r,"data-c":c})))}));
    paint();
  }
  const range=()=>({r1:Math.min(cur.r,anchor.r),r2:Math.max(cur.r,anchor.r),c1:Math.min(cur.c,anchor.c),c2:Math.max(cur.c,anchor.c)});
  const each=fn=>{const g=range();for(let r=g.r1;r<=g.r2;r++)for(let c=g.c1;c<=g.c2;c++)fn(r,c)};
  function paint(){
    const get=calculator(f.cells),g=range();
    tds.forEach((row,r)=>row.forEach((td,c)=>{
      const cell=f.cells[ref(r,c)],v=get(r,c);
      if(!editing||editing.r!==r||editing.c!==c)td.textContent=shown(v);
      td.className=[r===cur.r&&c===cur.c?"cur":"",r>=g.r1&&r<=g.r2&&c>=g.c1&&c<=g.c2?"sel":"",typeof v==="number"?"n":"",cell?.b?"b":"",cell?.i?"it":"",v instanceof CellError?"err":""].join(" ");
    }));
    where.textContent=ref(cur.r,cur.c);if(document.activeElement!==bar)bar.value=f.cells[ref(cur.r,cur.c)]?.v??"";
    const picked=[];each((r,c)=>{const v=get(r,c);if(typeof v==="number")picked.push(v)});
    stats.textContent=picked.length>1?`Sum ${shown(FUNCS.SUM(picked))} · Average ${shown(mean(picked))} · Count ${picked.length}`:"";
  }
  const snapshot=()=>{undo.push(JSON.stringify(f.cells));if(undo.length>100)undo.shift();redo.length=0};
  const set=(r,c,v,style)=>{const k=ref(r,c),old=f.cells[k]||{},n={...old,...style,v};if(n.v===""&&!n.b&&!n.i)delete f.cells[k];else f.cells[k]=n};
  const commit=()=>{changed();paint()};
  const go=(r,c,extend)=>{cur={r:Math.max(0,Math.min(r,199)),c:Math.max(0,Math.min(c,51))};if(!extend)anchor={...cur};
    if(cur.r>=f.rows){f.rows=cur.r+1;build()}else if(cur.c>=f.cols){f.cols=cur.c+1;build()}else paint();
    tds[cur.r][cur.c].scrollIntoView({block:"nearest",inline:"nearest"})};
  function edit(initial){
    const{r,c}=cur,td=tds[r][c],inp=h("input",{class:"cellin","aria-label":"Edit "+ref(r,c),id:"cellin"});
    inp.value=initial??f.cells[ref(r,c)]?.v??"";editing={r,c};td.replaceChildren(inp);inp.focus();
    const finish=(save,dr,dc)=>{if(!editing)return;editing=null;if(save&&inp.value!==String(f.cells[ref(r,c)]?.v??"")){snapshot();set(r,c,inp.value);changed()}paint();if(dr!==undefined){wrap.focus();go(r+dr,c+dc)}};
    inp.onkeydown=e=>{e.stopPropagation();if(e.key==="Enter"){e.preventDefault();finish(true,e.shiftKey?-1:1,0)}else if(e.key==="Tab"){e.preventDefault();finish(true,0,e.shiftKey?-1:1)}else if(e.key==="Escape"){finish(false,0,0)}};
    inp.onblur=()=>finish(true);
  }
  function fill(down){
    const g=range();snapshot();
    each((r,c)=>{if(down?r===g.r1:c===g.c1)return;const src=f.cells[ref(down?g.r1:r,down?c:g.c1)];set(r,c,shiftFormula(src?.v??"",down?r-g.r1:0,down?0:c-g.c1),{b:src?.b,i:src?.i})});commit();
  }
  const jump=(dr,dc)=>{let{r,c}=cur;const full=(r,c)=>!!f.cells[ref(r,c)]?.v,inside=(r,c)=>r>=0&&c>=0&&r<f.rows&&c<f.cols;
    const start=full(r,c)&&inside(r+dr,c+dc)&&full(r+dr,c+dc);
    while(inside(r+dr,c+dc)){if(start&&!full(r+dr,c+dc))break;r+=dr;c+=dc;if(!start&&full(r,c))break}return[r,c]};
  const toggle=k=>{snapshot();const on=!f.cells[ref(cur.r,cur.c)]?.[k];each((r,c)=>set(r,c,f.cells[ref(r,c)]?.v??"",{[k]:on}));commit()};
  const autosum=()=>{const{r,c}=cur;let a=r-1;while(a>=0&&typeof calculator(f.cells)(a,c)==="number")a--;let text="";
    if(a<r-1)text=`=SUM(${ref(a+1,c)}:${ref(r-1,c)})`;else{let b=c-1;while(b>=0&&typeof calculator(f.cells)(r,b)==="number")b--;if(b<c-1)text=`=SUM(${ref(r,b+1)}:${ref(r,c-1)})`}
    edit(text||"=SUM()")};
  wrap.onkeydown=e=>{
    if(editing)return;const mod=e.ctrlKey||e.metaKey,k=e.key,arrows={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};
    const stop=()=>{e.preventDefault();e.stopPropagation()};
    if(arrows[k]){stop();const[dr,dc]=arrows[k];return mod?go(...jump(dr,dc),e.shiftKey):go(cur.r+dr,cur.c+dc,e.shiftKey)}
    if(k==="Enter"){stop();return go(cur.r+(e.shiftKey?-1:1),cur.c)}
    if(k==="Tab"){stop();return go(cur.r,cur.c+(e.shiftKey?-1:1))}
    if(k==="Home"){stop();return go(mod?0:cur.r,0,e.shiftKey)}
    if(k==="F2"){stop();return edit()}
    if(k==="Delete"||k==="Backspace"){stop();snapshot();each((r,c)=>set(r,c,""));return commit()}
    if(e.altKey&&e.code==="Equal"){stop();return autosum()}
    if(mod){const l=k.toLowerCase();
      if(l==="z"&&!e.shiftKey){stop();if(undo.length){redo.push(JSON.stringify(f.cells));f.cells=JSON.parse(undo.pop());commit()}return}
      if(l==="y"||(l==="z"&&e.shiftKey)){stop();if(redo.length){undo.push(JSON.stringify(f.cells));f.cells=JSON.parse(redo.pop());commit()}return}
      if(l==="a"){stop();anchor={r:0,c:0};cur={r:f.rows-1,c:f.cols-1};return paint()}
      if(l==="d"){stop();return fill(true)}
      if(l==="r"){stop();return fill(false)}
      if(l==="b"){stop();return toggle("b")}
      if(l==="i"){stop();return toggle("i")}
      if(k===";"){stop();return edit(new Date().toLocaleDateString("en-CA"))}
      return;
    }
    if(k.length===1&&!e.altKey){stop();edit(k)}
  };
  const tsv=()=>{const g=range(),get=calculator(f.cells);clip={g,cells:[]};const text=[];for(let r=g.r1;r<=g.r2;r++){const line=[];clip.cells.push([]);for(let c=g.c1;c<=g.c2;c++){line.push(shown(get(r,c)));clip.cells.at(-1).push(f.cells[ref(r,c)]||{v:""})}text.push(line.join("\t"))}return clip.text=text.join("\n")};
  wrap.addEventListener("copy",e=>{if(editing)return;e.preventDefault();e.clipboardData.setData("text/plain",tsv())});
  wrap.addEventListener("cut",e=>{if(editing)return;e.preventDefault();e.clipboardData.setData("text/plain",tsv());clip.cut=true;snapshot();each((r,c)=>set(r,c,""));commit()});
  wrap.addEventListener("paste",e=>{if(editing)return;e.preventDefault();const text=e.clipboardData.getData("text/plain").replace(/\r/g,"").replace(/\n$/,""),own=clip&&clip.text===text;
    const grid=own?clip.cells:text.split("\n").map(l=>l.split("\t").map(v=>({v})));snapshot();
    grid.forEach((row,i)=>row.forEach((cell,j)=>{const r=cur.r+i,c=cur.c+j;if(r>199||c>51)return;f.rows=Math.max(f.rows,r+1);f.cols=Math.max(f.cols,c+1);set(r,c,own&&!clip.cut?shiftFormula(cell.v,cur.r-clip.g.r1,cur.c-clip.g.c1):cell.v,{b:cell.b,i:cell.i})}));build();changed()});
  let dragging=false;
  table.onmousedown=e=>{const td=e.target.closest("td");if(!td||e.target.tagName==="INPUT")return;e.preventDefault();wrap.focus({preventScroll:true});dragging=true;go(+td.dataset.r,+td.dataset.c,e.shiftKey)};
  table.onmouseover=e=>{const td=e.target.closest("td");if(dragging&&td&&e.buttons===1)go(+td.dataset.r,+td.dataset.c,true)};
  table.onmouseup=()=>dragging=false;
  table.ondblclick=e=>{if(e.target.closest("td"))edit()};
  bar.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();snapshot();set(cur.r,cur.c,bar.value);commit();wrap.focus();go(cur.r+1,cur.c)}else if(e.key==="Escape"){wrap.focus();paint()}};
  const file=h("input",{type:"file",accept:".xlsx,.xls,.csv,.tsv",id:"sheet-file",hidden:true,onchange:async e=>{const x=e.target.files[0];if(!x||!window.XLSX)return;
    try{const wb=XLSX.read(await x.arrayBuffer(),{type:"array",raw:true}),ws=wb.Sheets[wb.SheetNames[0]],g=XLSX.utils.decode_range(ws["!ref"]||"A1");snapshot();f.cells={};
      for(let r=0;r<=Math.min(g.e.r,199);r++)for(let c=0;c<=Math.min(g.e.c,51);c++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(cell)f.cells[ref(r,c)]={v:cell.f?"="+cell.f:String(cell.v??"")}}
      f.rows=Math.max(40,Math.min(g.e.r+1,200));f.cols=Math.max(12,Math.min(g.e.c+1,52));build();changed();say(g.e.r>199||g.e.c>51?"Imported the first 200 rows and 52 columns of the first sheet.":"Imported the first sheet.")}catch{say("That file could not be read.")}}});
  function exportXlsx(){
    if(!window.XLSX)return say("Spreadsheet export did not load.");
    const ws={},get=calculator(f.cells);let R=0,C=0;
    for(const[k,cell]of Object.entries(f.cells)){const a=parseRef(k);if(!a||cell.v==="")continue;const v=get(a.r,a.c);R=Math.max(R,a.r);C=Math.max(C,a.c);
      ws[k]={t:typeof v==="number"?"n":typeof v==="boolean"?"b":"s",v:v instanceof CellError?v.code:v,...(String(cell.v).startsWith("=")?{f:cell.v.slice(1)}:{})}}
    ws["!ref"]=XLSX.utils.encode_range({s:{r:0,c:0},e:{r:R,c:C}});
    saveFile(safeName(f.name)+".xlsx",new Blob([XLSX.write({SheetNames:["Sheet1"],Sheets:{Sheet1:ws}},{type:"array",bookType:"xlsx"})]));
  }
  const exportCsv=()=>{const get=calculator(f.cells);let R=0,C=0;Object.keys(f.cells).forEach(k=>{const a=parseRef(k);R=Math.max(R,a.r);C=Math.max(C,a.c)});
    saveFile(safeName(f.name)+".csv",Array.from({length:R+1},(_,r)=>Array.from({length:C+1},(_,c)=>{let s=shown(get(r,c));if(typeof get(r,c)==="string"&&/^[=@+\-]./.test(s))s="'"+s;return/[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s}).join(",")).join("\r\n"))};
  root.append(h("div",{class:"row small toolbar"},h("button",{onclick:()=>toggle("b")},"B"),h("button",{onclick:()=>toggle("i")},"I"),h("button",{onclick:autosum},"Σ AutoSum"),h("button",{onclick:()=>{f.rows=Math.min(200,f.rows+20);build();changed()}},"+ Rows"),h("button",{onclick:()=>{f.cols=Math.min(52,f.cols+4);build();changed()}},"+ Columns"),h("button",{onclick:()=>file.click()},"Import .xlsx or .csv"),file,h("button",{onclick:exportXlsx},"Export .xlsx"),h("button",{onclick:exportCsv},"Export .csv")),
    h("div",{class:"row",style:"margin-block:8px"},where,bar),wrap,stats,
    h("details",{},h("summary",{},"Shortcuts and functions"),h("p",{},"Arrows move; Shift selects; Ctrl/⌘+arrow jumps; Enter, Tab move; F2 edits; Delete clears; Ctrl/⌘+C, X, V copy, cut, paste; Z and Y undo and redo; D and R fill down and right; B and I format; A selects all; ; inserts the date; Alt+= sums; $ locks a reference."),h("p",{class:"mute"},[...Object.keys(FUNCS),"IF","IFERROR"].sort().join(", "))));
  build();
}
/* ----- presentations ----- */
function slideFace(s,big){
  const body=h("div",{class:"sbody"});body.append(renderMd(s.body||""));requestAnimationFrame(()=>{if(body.isConnected)typeset(body)});
  return h("div",{class:"slide"+(s.layout==="title"?" titleslide":"")+(big?" big":"")},h("h2",{},s.title||""),body);
}
function present(deck,start){
  let i=start;const box=h("div",{class:"show",role:"dialog","aria-label":"Presentation",tabindex:"0"});
  const draw=()=>box.replaceChildren(slideFace(deck.slides[i],true),h("div",{class:"row showbar"},h("button",{onclick:()=>move(-1)},"←"),h("span",{},`${i+1} / ${deck.slides.length}`),h("button",{onclick:()=>move(1)},"→"),h("button",{onclick:end},"End (Esc)")));
  const move=d=>{i=Math.max(0,Math.min(deck.slides.length-1,i+d));draw();box.focus()};
  const end=()=>{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});box.remove()};
  box.onkeydown=e=>{e.stopPropagation();if(["ArrowRight","ArrowDown","PageDown"," ","Enter"].includes(e.key)){e.preventDefault();move(1)}else if(["ArrowLeft","ArrowUp","PageUp","Backspace"].includes(e.key)){e.preventDefault();move(-1)}else if(e.key==="Escape")end()};
  document.body.append(box);draw();box.focus();box.requestFullscreen?.().then(()=>{if(!box.isConnected)document.exitFullscreen()}).catch(()=>{});
}
async function exportPptx(f){
  if(!window.PptxGenJS)return say("Presentation export did not load.");
  const p=new PptxGenJS();p.layout="LAYOUT_WIDE";
  for(const s of f.slides){
    const slide=p.addSlide(),title=s.layout==="title";
    slide.addText(s.title||" ",{x:.6,y:title?2:.35,w:12.1,h:title?1.4:1,fontSize:title?40:30,bold:true,align:title?"center":"left"});
    const d=renderMd(s.body||""),parts=[];
    d.querySelectorAll("p,li,h1,h2,h3,pre").forEach(el=>{if(el.tagName==="P"&&el.closest("li"))return;parts.push({text:el.textContent.trim(),options:{bullet:el.tagName==="LI",breakLine:true}})});
    if(parts.length)slide.addText(parts,{x:.6,y:title?3.6:1.6,w:12.1,h:title?2:5.4,fontSize:title?22:20,valign:"top",align:title?"center":"left"});
    if(s.notes)slide.addNotes(s.notes);
  }
  saveFile(safeName(f.name)+".pptx",await p.write({outputType:"blob"}));
}
function deckEditor(root,f,changed){
  f.slides||=[{title:f.name,body:"",notes:"",layout:"title"}];let at=0;
  const rail=h("div",{class:"rail"}),stage=h("div",{style:"min-width:0"}),form=h("div",{style:"min-width:0;display:flex;flex-direction:column;gap:8px"});
  const thumbs=()=>rail.replaceChildren(...f.slides.map((s,i)=>h("button",{"aria-pressed":String(i===at),onclick:()=>{at=i;draw()}},`${i+1}. ${s.title||"Untitled"}`)));
  const preview=()=>stage.replaceChildren(slideFace(f.slides[at]));
  function draw(){
    const s=f.slides[at];
    const field=(k,label,rows)=>{const e=h(rows?"textarea":"input",{id:"slide-"+k,rows:rows||false});e.value=s[k]||"";e.oninput=()=>{s[k]=e.value;changed();preview();if(k==="title")thumbs()};return h("label",{},label,e)};
    const layout=h("select",{id:"slide-layout"},h("option",{value:"content"},"Title and text"),h("option",{value:"title"},"Title slide"));layout.value=s.layout||"content";layout.onchange=()=>{s.layout=layout.value;changed();preview()};
    const act=(label,fn,off)=>h("button",{disabled:!!off,onclick:()=>{fn();changed();draw()}},label);
    form.replaceChildren(field("title","Slide title"),field("body","Text (Markdown; - makes bullets)",8),field("notes","Speaker notes",3),h("label",{},"Layout",layout),
      h("div",{class:"row small"},act("+ Slide",()=>f.slides.splice(++at,0,{title:"",body:"",notes:"",layout:"content"})),act("Duplicate",()=>f.slides.splice(at+1,0,{...f.slides[at++]})),act("↑",()=>{[f.slides[at-1],f.slides[at]]=[f.slides[at],f.slides[at-1]];at--},!at),act("↓",()=>{[f.slides[at+1],f.slides[at]]=[f.slides[at],f.slides[at+1]];at++},at>=f.slides.length-1),act("Delete slide",()=>{f.slides.splice(at,1);at=Math.max(0,at-1)},f.slides.length<2)));
    thumbs();preview();
  }
  root.append(h("div",{class:"row small toolbar"},h("button",{class:"primary",onclick:()=>present(f,at)},"Present"),h("button",{onclick:()=>exportPptx(f)},"Export .pptx")),h("div",{class:"deck"},rail,h("div",{style:"min-width:0"},stage,form)));
  draw();
}
