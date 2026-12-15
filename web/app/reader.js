/* PDF reader with highlights, comments, notes and manual feature entry */
const PDFJS="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const localPdfs=new Map(),COLORS={yellow:"#ffd84d",green:"#7fe08a",pink:"#ff9ec4"};
let reader=null;
const notesOf=id=>{const n=state.notes.find(x=>x.id===id);return n?JSON.parse(JSON.stringify(n)):{id,note:"",highlights:[]}};
function openReader(paper){
  const R=reader={paper,data:notesOf(paper.id),scale:1.25,doc:null,selection:null,tab:"notes",queue:Promise.resolve(),timer:0,observer:null};
  const pages=h("div",{class:"pages"}),side=h("div",{class:"side"}),float=h("div",{class:"float",hidden:true}),status=h("span",{class:"mute",role:"status"});
  R.saveNotes=()=>{clearTimeout(R.timer);R.timer=setTimeout(()=>{const{id,...body}=R.data;const copy=JSON.parse(JSON.stringify(body));const i=state.notes.findIndex(x=>x.id===id);i<0?state.notes.push({id,...copy}):state.notes[i]={id,...copy};R.queue=R.queue.then(()=>db?db.collection("notes").doc(id).set(copy):null).then(()=>status.textContent="Notes saved",()=>status.textContent="Notes not saved")},700)};
  const file=h("input",{type:"file",accept:"application/pdf,.pdf",id:"pdf-file",hidden:true,onchange:async e=>{const f=e.target.files[0];if(!f)return;
    localPdfs.set(paper.id,await f.arrayBuffer());load();
    if(assets){status.textContent="Storing the PDF…";try{const up=await assets.upload(f,{type:"application/pdf"});const{id,...body}=state.papers.find(p=>p.id===paper.id)||paper;R.paper={id,...body,pdfAsset:up.id};await save("papers",id,{...body,pdfAsset:up.id},true);status.textContent="PDF stored with this paper"}catch(err){status.textContent=err.code==="too_large"?"Over 32 MB, so it is open for this visit only.":"Could not store it; it is open for this visit only."}}
    else status.textContent="Open for this visit only; this view cannot store files."}});
  const zoom=d=>{R.scale=Math.min(2.5,Math.max(.6,R.scale+d));render_()};
  const close=()=>{R.observer?.disconnect();document.removeEventListener("keydown",esc);$("reader").hidden=true;$("reader").replaceChildren();document.body.style.overflow="";reader=null;if(state.section==="library")render()};
  const esc=e=>{if(e.key==="Escape"&&$("palette").hidden)close()};
  document.addEventListener("keydown",esc);
  const box=$("reader");box.hidden=false;document.body.style.overflow="hidden";
  box.replaceChildren(h("div",{class:"row between rbar"},h("strong",{class:"rtitle"},paper.title),h("div",{class:"row small"},status,h("button",{onclick:()=>zoom(-.2),"aria-label":"Zoom out"},"−"),h("button",{onclick:()=>zoom(.2),"aria-label":"Zoom in"},"+"),h("button",{onclick:()=>file.click()},"Choose PDF"),file,h("button",{class:"primary",onclick:close},"Close"))),h("div",{class:"rbody"},pages,side),float);

  async function load(){
    pages.replaceChildren(h("p",{class:"mute"},"Loading the PDF…"));
    try{
      let bytes=localPdfs.get(R.paper.id);
      if(!bytes&&R.paper.pdfAsset&&/^[0-9a-f]{32}$/.test(R.paper.pdfAsset)){const res=await fetch("/_blob/"+R.paper.pdfAsset);if(!res.ok)throw 0;bytes=await res.arrayBuffer();localPdfs.set(R.paper.id,bytes)}
      if(!bytes){pages.replaceChildren(h("p",{class:"mute"},"No PDF attached yet. Choose “Choose PDF” to read and highlight it. Notes and features on the right work without one."));return}
      pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS;
      R.doc=await pdfjsLib.getDocument({data:bytes.slice(0)}).promise;
      if(reader===R)await render_();
    }catch{pages.replaceChildren(h("p",{},h("span",{class:"flag"},"This PDF could not be opened.")))}
  }
  async function render_(){
    if(!R.doc)return;R.observer?.disconnect();
    const first=(await R.doc.getPage(1)).getViewport({scale:R.scale});
    R.observer=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting&&!e.target.dataset.done){e.target.dataset.done=1;draw(e.target)}}),{root:pages,rootMargin:"600px"});
    const divs=Array.from({length:R.doc.numPages},(_,i)=>h("div",{class:"pdfpage","data-page":i+1,style:`width:${first.width}px;height:${first.height}px;--scale-factor:${R.scale}`}));
    pages.replaceChildren(...divs);divs.forEach(d=>R.observer.observe(d));
  }
  async function draw(div){
    const page=await R.doc.getPage(+div.dataset.page),vp=page.getViewport({scale:R.scale}),ratio=Math.min(2,devicePixelRatio||1);
    div.style.width=vp.width+"px";div.style.height=vp.height+"px";
    const canvas=h("canvas",{width:Math.floor(vp.width*ratio),height:Math.floor(vp.height*ratio),style:`width:${vp.width}px;height:${vp.height}px`});
    const marks=h("div",{class:"marks"}),text=h("div",{class:"textLayer"});div.replaceChildren(canvas,marks,text);paint(div);
    await page.render({canvasContext:canvas.getContext("2d"),viewport:vp,transform:[ratio,0,0,ratio,0,0]}).promise;
    await pdfjsLib.renderTextLayer({textContentSource:await page.getTextContent(),container:text,viewport:vp}).promise;
  }
  function paint(div){
    const n=+div.dataset.page,marks=div.querySelector(".marks");if(!marks)return;
    marks.replaceChildren(...R.data.highlights.filter(x=>x.page===n).flatMap(x=>x.rects.map(([l,t,w,ht])=>h("div",{style:`left:${l*100}%;top:${t*100}%;width:${w*100}%;height:${ht*100}%;background:${COLORS[x.color]||COLORS.yellow}`}))));
  }
  const repaint=()=>pages.querySelectorAll(".pdfpage").forEach(paint);
  function capture(){
    const s=getSelection();if(!s.rangeCount||s.isCollapsed){float.hidden=true;return}
    const range=s.getRangeAt(0),start=(range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement)?.closest(".pdfpage");
    if(!start){float.hidden=true;return}
    const base=start.getBoundingClientRect();
    const rects=[...range.getClientRects()].filter(r=>r.width>1&&r.height>1&&r.top>=base.top-2&&r.bottom<=base.bottom+2&&r.width<base.width*.97).map(r=>[(r.left-base.left)/base.width,(r.top-base.top)/base.height,r.width/base.width,r.height/base.height].map(v=>+v.toFixed(4)));
    if(!rects.length){float.hidden=true;return}
    R.selection={page:+start.dataset.page,text:s.toString().replace(/\s+/g," ").trim().slice(0,1500),rects};
    float.hidden=false;
    float.replaceChildren(...Object.keys(COLORS).map(c=>h("button",{title:"Highlight "+c,"aria-label":"Highlight "+c,style:`background:${COLORS[c]};width:30px;height:28px`,onmousedown:e=>e.preventDefault(),onclick:()=>add(c)})),
      h("button",{onmousedown:e=>e.preventDefault(),onclick:()=>{add("yellow");R.tab="highlights";panel();side.querySelector("textarea:last-of-type")?.focus();side.querySelectorAll("textarea")[side.querySelectorAll("textarea").length-1]?.focus()}},"Comment"),
      h("button",{onmousedown:e=>e.preventDefault(),onclick:()=>{const sel=R.selection;add("green");R.tab="features";R.prefill={evidence:sel.text,location:"p. "+sel.page};panel()}},"Add as feature"));
  }
  function add(color){
    if(!R.selection)return;
    R.data.highlights.push({id:newId(),color,comment:"",...R.selection});R.selection=null;float.hidden=true;getSelection().removeAllRanges();R.saveNotes();repaint();panel();
  }
  pages.addEventListener("mouseup",()=>setTimeout(capture,10));pages.addEventListener("touchend",()=>setTimeout(capture,300));
  function panel(){
    const tabs=h("div",{class:"tabs",style:"margin-top:0"},[["notes","Notes"],["highlights",`Highlights (${R.data.highlights.length})`],["features",`Features (${list(R.paper.features).length})`]].map(([k,n])=>h("button",{"aria-pressed":String(R.tab===k),onclick:()=>{R.tab=k;panel()}},n)));
    const body=h("div",{});
    if(R.tab==="notes"){
      const t=h("textarea",{id:"pnote",rows:18,placeholder:"Notes on this paper","aria-label":"Notes"});t.value=R.data.note||"";t.oninput=()=>{R.data.note=t.value;R.saveNotes()};body.append(t);
    }else if(R.tab==="highlights"){
      if(!R.data.highlights.length)body.append(h("p",{class:"mute"},"Select text in the PDF, then pick a colour or “Comment”."));
      [...R.data.highlights].sort((a,b)=>a.page-b.page).forEach(x=>{
        const c=h("textarea",{id:"hl-"+x.id,rows:2,placeholder:"Comment","aria-label":"Comment on highlight"});c.value=x.comment||"";c.oninput=()=>{x.comment=c.value;R.saveNotes()};
        body.append(h("div",{class:"hl",style:`border-color:${COLORS[x.color]||COLORS.yellow}`},h("q",{},x.text),h("div",{class:"row small"},h("button",{onclick:()=>pages.querySelector(`[data-page="${+x.page}"]`)?.scrollIntoView({block:"start"})},"p. "+x.page),h("button",{onclick:()=>{R.data.highlights=R.data.highlights.filter(y=>y!==x);R.saveNotes();repaint();panel()}},"Remove")),c));
      });
    }else{
      const pre=R.prefill||{};
      const inp=(k,label,extra={})=>{const e=h("input",{id:"rf-"+k,...extra});e.value=pre[k]||"";return[e,h("label",{},label,e)]};
      const[lang,l1]=inp("language","Language",{list:"rlangs"}),[feat,l2]=inp("feature","Feature",{list:"rfeats"}),[value,l3]=inp("value","Value"),[ev,l4]=inp("evidence","Evidence"),[loc,l5]=inp("location","Page or section");
      const field=h("select",{id:"rf-field"},FIELDS.map(f=>h("option",{value:f},cap(f))));
      feat.onchange=()=>{const i=info(feat.value);if(i)field.value=i.field};
      if(!pre.language&&list(R.paper.languages).length===1)lang.value=R.paper.languages[0];
      const store=async features=>{const{id,...body}=R.paper;const languages=[...new Set([...list(body.languages),...features.map(f=>f.language).filter(Boolean)])];if(await save("papers",id,{...body,features,languages})){R.paper={id,...body,features,languages};R.prefill=null;panel()}};
      body.append(h("form",{style:"display:flex;flex-direction:column;gap:8px",onsubmit:e=>{e.preventDefault();if(!feat.value.trim()||!value.value.trim())return say("Enter a feature and a value.");store([...list(R.paper.features),{language:lang.value.trim(),glottocode:"",feature:feat.value.trim(),field:field.value,value:value.value.trim(),evidence:ev.value.trim(),location:loc.value.trim()}])}},
        l1,l2,h("label",{},"Field",field),l3,l4,l5,h("button",{class:"primary"},"Add feature"),h("datalist",{id:"rfeats"},catalogue().map(c=>h("option",{value:c.name}))),h("datalist",{id:"rlangs"},list(R.paper.languages).map(x=>h("option",{value:x})))),
        ...list(R.paper.features).map((f,i)=>h("div",{class:"row between small feat"},h("span",{},`${f.language||"?"}: ${f.feature} = ${f.value}`),h("button",{onclick:()=>store(R.paper.features.filter((_,k)=>k!==i))},"Remove"))));
    }
    side.replaceChildren(tabs,body);
  }
  panel();load();
}
