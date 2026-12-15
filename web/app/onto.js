/* RDF: vocabulary shortcuts, Turtle blocks, and an ontology modeller with a rule-based reasoner */
const RDF="http://www.w3.org/1999/02/22-rdf-syntax-ns#",RDFS="http://www.w3.org/2000/01/rdf-schema#",OWL="http://www.w3.org/2002/07/owl#",SKOS="http://www.w3.org/2004/02/skos/core#",XSD="http://www.w3.org/2001/XMLSchema#";
let vocab=null,vocabLoading=null;
const loadVocab=()=>vocabLoading||=fetch("app/vocab.json").then(r=>{if(!r.ok)throw 0;return r.json()}).then(v=>vocab=v).catch(()=>{vocabLoading=null;return null});
const VOCAB_GROUPS=["RDF","RDFS","OWL","SKOS","BFO","OBO","DUL","CCO","DLP"];
const GROUP_NOTE={OBO:"OBO Relations",DUL:"DOLCE+DnS Ultralite",CCO:"Common Core",DLP:"DOLCE-Lite"};
function vocabMatch(q,groups,limit,kind){
  if(!vocab)return[];q=q.toLowerCase();const scored=[];
  for(const t of vocab.terms){
    const[g,curie,label,k]=t;if(groups&&!groups.includes(g))continue;if(kind&&!k.includes(kind))continue;
    const c=curie.toLowerCase(),l=label.toLowerCase(),s=!q?5:c===q||l===q?0:l.startsWith(q)||c.startsWith(q)||c.split(":")[1].startsWith(q)?1:l.includes(q)||c.includes(q)?2:-1;
    if(s>=0){scored.push([s,l.length,t])}
  }
  return scored.sort((a,b)=>a[0]-b[0]||(q?a[1]-b[1]:0)).slice(0,limit).map(x=>x[2]);
}
const termOfCurie=c=>vocab?.terms.find(t=>t[1]===c);
const prefixIri=p=>vocab?.prefixes[p]||{rdf:RDF,rdfs:RDFS,owl:OWL,skos:SKOS,xsd:XSD}[p];
function withPrefix(src,curie){
  const p=curie.split(":")[0],iri=prefixIri(p);
  return!iri||new RegExp(`(^|\\n)\\s*@?prefix\\s+${p}:`,"i").test(src)?src:`@prefix ${p}: <${iri}> .\n`+src;
}
/* browsable list of terms */
function vocabPanel(onPick){
  const q=h("input",{type:"search",placeholder:"Search by name or CURIE, such as part of","aria-label":"Search vocabulary",id:"vq"+newId()}),out=h("div",{class:"vlist"}),kind=h("select",{"aria-label":"Kind",id:"vk"+newId()},h("option",{value:""},"Classes and properties"),h("option",{value:"class"},"Classes"),h("option",{value:"property"},"Properties"));
  let group="BFO";
  const tabs=h("div",{class:"row small",style:"margin-block:6px"});
  const draw=()=>{
    tabs.replaceChildren(...["All",...VOCAB_GROUPS].map(g=>h("button",{type:"button","aria-pressed":String(g===group),title:GROUP_NOTE[g]||g,onclick:()=>{group=g;draw()}},g)));
    if(!vocab)return out.replaceChildren(h("p",{class:"mute"},"Loading the term lists…"));
    const found=vocabMatch(q.value.trim(),group==="All"?null:[group],120,kind.value);
    out.replaceChildren(...found.map(([g,curie,label,k,def])=>h("button",{type:"button",class:"vterm",title:def||label,onmousedown:e=>e.preventDefault(),onclick:()=>onPick(curie,label,k)},h("strong",{},label),h("code",{},curie),h("span",{class:"mute"},k))),...(found.length===120?[h("p",{class:"mute"},"Showing the first 120. Search to narrow.")]:found.length?[]:[h("p",{class:"mute"},"No match in this list.")]));
  };
  q.oninput=draw;kind.onchange=draw;
  const d=h("details",{class:"vpanel",ontoggle:()=>{if(d.open)loadVocab().then(v=>{v?draw():out.replaceChildren(h("p",{class:"mute"},"The term lists could not be loaded."))})}},h("summary",{},"RDF, RDFS, OWL, SKOS, BFO/OBO, DUL, CCO and DOLCE-Lite terms"),h("div",{class:"row",style:"margin-top:6px"},q,kind),tabs,out);
  draw();return d;
}
/* suggestions while typing Turtle: Tab accepts the first one */
function turtleAssist(ta){
  const box=h("div",{class:"row small suggest"});let items=[],from=0;
  const word=()=>{const before=ta.value.slice(0,ta.selectionStart),m=before.match(/[A-Za-z][\w-]*(:[\w-]*)?$/);return m&&!/[<"@#]\S*$/.test(before)?m[0]:""};
  const accept=t=>{const at=ta.selectionStart;ta.setRangeText(t[1],from,at,"end");const pos=ta.selectionStart,next=withPrefix(ta.value,t[1]);if(next!==ta.value){const add=next.length-ta.value.length;ta.value=next;ta.setSelectionRange(pos+add,pos+add)}ta.focus();ta.dispatchEvent(new Event("input",{bubbles:true}));items=[];box.replaceChildren()};
  const update=()=>{
    const w=word();from=ta.selectionStart-w.length;
    if(w.length<2||!vocab){items=[];return box.replaceChildren()}
    const[p,local]=w.split(":");
    items=local!==undefined?vocab.terms.filter(t=>t[1].startsWith(p+":")&&(t[1].slice(p.length+1).toLowerCase().startsWith(local.toLowerCase())||t[2].toLowerCase().startsWith(local.toLowerCase()))&&t[1]!==w).slice(0,6):w.length>2?vocabMatch(w,null,6):[];
    box.replaceChildren(...items.map((t,i)=>h("button",{type:"button",title:t[4]||"",onmousedown:e=>e.preventDefault(),onclick:()=>accept(t)},`${t[2]} · ${t[1]}${i?"":"  ⇥"}`)));
  };
  ta.addEventListener("keydown",e=>{if(e.key==="Tab"&&!e.shiftKey&&items.length){e.preventDefault();e.stopPropagation();accept(items[0])}else if(e.key==="Escape"&&items.length){items=[];box.replaceChildren()}});
  ta.addEventListener("input",()=>loadVocab().then(update));
  ta.addEventListener("blur",()=>setTimeout(()=>{items=[];box.replaceChildren()},150));
  return{box,accept:curie=>{from=ta.selectionStart;const before=ta.value[from-1];if(before&&!/\s/.test(before)){ta.setRangeText(" ",from,from,"end");from++}accept([0,curie])}};
}
const parseTurtle=(src,format)=>new N3.Parser({format:format||"text/turtle",baseIRI:"http://example.org/base"}).parse(src);
function checkTurtle(src){
  if(!window.N3)return{ok:false,msg:"The Turtle checker did not load."};
  if(!src.trim())return{ok:true,msg:""};
  try{const q=parseTurtle(src);return{ok:true,msg:`Valid Turtle: ${q.length} triples`,quads:q}}catch(e){return{ok:false,msg:e.message}}
}
const turtleStart=()=>`@prefix : <http://example.org/typology#> .\n@prefix rdf: <${RDF}> .\n@prefix rdfs: <${RDFS}> .\n@prefix owl: <${OWL}> .\n@prefix skos: <${SKOS}> .\n\n`;
const ttlName=b=>safeName(b.name).replace(/\.ttl$/i,"")+".ttl";
function turtleBlock(b,i,controls){
  const name=h("input",{id:"ttlname-"+b.id,class:"ttlname",placeholder:"Name this file",  "aria-label":"Turtle file name"});name.value=b.name||"";
  const ta=h("textarea",{id:"src-"+b.id,class:"src","data-type":"ttl",rows:8,spellcheck:"false","aria-label":"Turtle block"});ta.value=b.src;
  const msg=h("div",{class:"mute",role:"status"});
  const exp=h("button",{class:"primary",onclick:()=>{
    if(!(b.name||"").trim()){name.focus();return msg.textContent="Give this block a file name before exporting."}
    if(nb.blocks.some(x=>x!==b&&x.type==="ttl"&&(x.name||"").trim()&&ttlName(x).toLowerCase()===ttlName(b).toLowerCase()))return msg.textContent="Another block already uses this name.";
    const c=checkTurtle(b.src);if(!c.ok)return msg.textContent="Fix this first: "+c.msg;
    saveFile(ttlName(b),b.src);
  }},"Export .ttl");
  const check=()=>{const c=checkTurtle(b.src);msg.replaceChildren(c.ok?c.msg:h("span",{class:"flag"},c.msg))};
  const assist=turtleAssist(ta);let t=0;
  name.oninput=()=>{b.name=name.value;saveSoon()};
  ta.oninput=()=>{b.src=ta.value;grow(ta);saveSoon();clearTimeout(t);t=setTimeout(check,500)};
  const toOnto=h("button",{onclick:async()=>{if(!checkTurtle(b.src).ok)return check();const x={id:newId(),projectId:nb.id,kind:"onto",name:(b.name||"Ontology").trim(),ttl:b.src};if(!db)state.files.push(x);await writeFileDoc(x);if(!state.files.some(y=>y.id===x.id))state.files.push(x);openFiles[nb.id+"onto"]=JSON.parse(JSON.stringify(x));setProjectView("onto")}},"Open in modeller");
  const box=h("div",{class:"block paper"},h("div",{class:"row between"},h("div",{class:"row"},h("strong",{},"RDF Turtle"),name,h("span",{class:"mute"},".ttl")),h("div",{class:"row small"},exp,toOnto,controls)),ta,assist.box,msg,vocabPanel(assist.accept));
  box.preview=check;box.run=check;loadVocab();return box;
}
/* ----- RDF/XML reader (enough for OWL files) ----- */
let xmlParses=0;
function parseRdfXml(text){
  const doc=new DOMParser().parseFromString(text,"application/xml");
  if(doc.querySelector("parsererror"))throw new Error("The XML is not well formed.");
  const F=N3.DataFactory,out=[],XML="http://www.w3.org/XML/1998/namespace";
  const tag=++xmlParses;let blanks=0;const blank=()=>F.blankNode(`x${tag}_${++blanks}`);
  const baseOf=el=>{for(let e=el;e&&e.nodeType===1;e=e.parentNode){const b=e.getAttributeNS(XML,"base");if(b)return b}return"http://example.org/base"};
  const iri=(v,el)=>{try{return F.namedNode(new URL(v,baseOf(el)).href)}catch{return F.namedNode(v)}};
  const langOf=el=>{for(let e=el;e&&e.nodeType===1;e=e.parentNode){if(e.hasAttributeNS(XML,"lang"))return e.getAttributeNS(XML,"lang")}return""};
  const nodeFor=el=>el.hasAttributeNS(RDF,"about")?iri(el.getAttributeNS(RDF,"about"),el):el.hasAttributeNS(RDF,"ID")?iri("#"+el.getAttributeNS(RDF,"ID"),el):el.hasAttributeNS(RDF,"nodeID")?F.blankNode(`n${tag}_`+el.getAttributeNS(RDF,"nodeID")):blank();
  const attrs=(el,s)=>{for(const a of el.attributes){if(!a.namespaceURI||a.namespaceURI===XML||a.namespaceURI==="http://www.w3.org/2000/xmlns/"||a.namespaceURI===RDF&&["about","ID","nodeID","resource","datatype","parseType"].includes(a.localName))continue;const p=a.namespaceURI+a.localName;out.push(F.quad(s,F.namedNode(p),p===RDF+"type"?iri(a.value,el):F.literal(a.value,langOf(el))))}};
  function node(el){
    const s=nodeFor(el),type=el.namespaceURI+el.localName;
    if(type!==RDF+"Description")out.push(F.quad(s,F.namedNode(RDF+"type"),F.namedNode(type)));
    attrs(el,s);for(const c of el.children)property(c,s);return s;
  }
  function list_(items){let head=F.namedNode(RDF+"nil");for(let i=items.length-1;i>=0;i--){const n=blank();out.push(F.quad(n,F.namedNode(RDF+"first"),items[i]),F.quad(n,F.namedNode(RDF+"rest"),head));head=n}return head}
  function property(el,s){
    const p=F.namedNode(el.namespaceURI+el.localName),pt=el.getAttributeNS(RDF,"parseType");
    let o;
    if(el.hasAttributeNS(RDF,"resource"))o=iri(el.getAttributeNS(RDF,"resource"),el);
    else if(el.hasAttributeNS(RDF,"nodeID"))o=F.blankNode(`n${tag}_`+el.getAttributeNS(RDF,"nodeID"));
    else if(pt==="Collection")o=list_([...el.children].map(node));
    else if(pt==="Resource"){o=blank();for(const c of el.children)property(c,o)}
    else if(pt==="Literal")o=F.literal(el.innerHTML,F.namedNode(RDF+"XMLLiteral"));
    else if(el.children.length)o=node(el.children[0]);
    else{const dt=el.getAttributeNS(RDF,"datatype");o=F.literal(el.textContent,dt?F.namedNode(dt):langOf(el))}
    out.push(F.quad(s,p,o));
  }
  const root=doc.documentElement;
  if(root.namespaceURI+root.localName===RDF+"RDF")for(const c of root.children)node(c);else node(root);
  return out;
}
const parseAny=(text,filename="")=>/^\s*(<\?xml|<!DOCTYPE|<rdf:RDF|<!--)/i.test(text)||/\.(rdf|owl|xml)$/i.test(filename)&&/^\s*</.test(text)?parseRdfXml(text):parseTurtle(text,/\.nt$/i.test(filename)?"N-Triples":/\.trig$/i.test(filename)?"application/trig":"text/turtle");
/* ----- reasoner: forward chaining over RDFS and part of OWL 2 RL ----- */
function reason(quads){
  const key=t=>t.termType==="Literal"?`"${t.value}"${t.language}^${t.datatype.value}`:t.termType==="BlankNode"?"_:"+t.value:t.value;
  const terms=new Map(),spo=new Map(),byP=new Map(),all=[],inferred=[],problems=new Set();
  const R=RDF+"type",SC=RDFS+"subClassOf",SP=RDFS+"subPropertyOf",DOM=RDFS+"domain",RNG=RDFS+"range",EC=OWL+"equivalentClass",EP=OWL+"equivalentProperty",INV=OWL+"inverseOf",SAME=OWL+"sameAs",ON=OWL+"onProperty";
  const intern=t=>{const k=key(t);if(!terms.has(k))terms.set(k,t);return k};
  const has=(s,p,o)=>spo.get(s)?.get(p)?.has(o);
  const objects=(s,p)=>[...spo.get(s)?.get(p)||[]];
  const pairs=p=>byP.get(p)||[];
  function add(s,p,o,why){
    if(has(s,p,o)||all.length>150000)return;
    if(!spo.has(s))spo.set(s,new Map());const m=spo.get(s);if(!m.has(p))m.set(p,new Set());m.get(p).add(o);
    if(!byP.has(p))byP.set(p,[]);byP.get(p).push([s,o]);all.push(1);changed=true;
    if(why)inferred.push({s,p,o,why});
  }
  let changed=false;
  for(const q of quads)add(intern(q.subject),intern(q.predicate),intern(q.object));
  const items=head=>{const out=[];const seen=new Set();while(head&&head!==RDF+"nil"&&!seen.has(head)){seen.add(head);const f=objects(head,RDF+"first")[0];if(f)out.push(f);head=objects(head,RDF+"rest")[0]}return out};
  const isLit=k=>terms.get(k)?.termType==="Literal";
  const index=p=>{const m=new Map();for(const[s,o]of pairs(p)){if(!m.has(o))m.set(o,[]);m.get(o).push(s)}return m};
  let rounds=0;
  do{
    changed=false;rounds++;
    for(const[a,b]of[...pairs(EC)]){add(a,SC,b,"equivalent class");add(b,SC,a,"equivalent class")}
    for(const[a,b]of[...pairs(EP)]){add(a,SP,b,"equivalent property");add(b,SP,a,"equivalent property")}
    for(const rel of[SC,SP])for(const[a,b]of[...pairs(rel)])for(const c of objects(b,rel))if(a!==c)add(a,rel,c,rel===SC?"subclass chain":"subproperty chain");
    let types=index(R);
    for(const[c,d]of[...pairs(SC)])for(const x of types.get(c)||[])add(x,R,d,"subclass");
    for(const[p,q]of[...pairs(SP)])if(p!==q)for(const[x,y]of[...pairs(p)])add(x,q,y,"subproperty");
    for(const[p,c]of[...pairs(DOM)])for(const[x]of[...pairs(p)])add(x,R,c,"domain");
    for(const[p,c]of[...pairs(RNG)])for(const[,y]of[...pairs(p)])if(!isLit(y))add(y,R,c,"range");
    for(const[p,q]of[...pairs(INV)]){for(const[x,y]of[...pairs(p)])if(!isLit(y))add(y,q,x,"inverse");for(const[x,y]of[...pairs(q)])if(!isLit(y))add(y,p,x,"inverse")}
    types=index(R);
    for(const p of types.get(OWL+"SymmetricProperty")||[])for(const[x,y]of[...pairs(p)])if(!isLit(y))add(y,p,x,"symmetric");
    for(const p of types.get(OWL+"TransitiveProperty")||[])for(const[x,y]of[...pairs(p)])for(const z of objects(y,p))add(x,p,z,"transitive");
    for(const p of types.get(OWL+"FunctionalProperty")||[])for(const[x,y]of[...pairs(p)])for(const z of objects(x,p))if(y!==z){if(isLit(y)&&isLit(z))problems.add(`functional|${x}|${p}`);else if(!isLit(y)&&!isLit(z))add(y,SAME,z,"functional")}
    for(const p of types.get(OWL+"InverseFunctionalProperty")||[]){const seen=new Map();for(const[x,y]of[...pairs(p)]){if(seen.has(y)&&seen.get(y)!==x)add(x,SAME,seen.get(y),"inverse functional");else seen.set(y,x)}}
    for(const[a,b]of[...pairs(SAME)]){if(a===b)continue;add(b,SAME,a,"sameAs");for(const[p,os]of[...spo.get(a)||[]])if(p!==SAME)for(const o of[...os])add(b,p,o,"sameAs")}
    for(const[c,l]of[...pairs(OWL+"propertyChainAxiom")]){const chain=items(l);if(chain.length!==2)continue;for(const[x,y]of[...pairs(chain[0])])for(const z of objects(y,chain[1]))add(x,c,z,"property chain")}
    types=index(R);
    for(const[c,l]of[...pairs(OWL+"intersectionOf")]){const parts=items(l);for(const part of parts)add(c,SC,part,"intersection");if(parts.length)for(const x of types.get(parts[0])||[])if(parts.every(k=>has(x,R,k)))add(x,R,c,"intersection")}
    for(const[c,l]of[...pairs(OWL+"unionOf")])for(const part of items(l))add(part,SC,c,"union");
    types=index(R);
    for(const[r,p]of[...pairs(ON)]){
      for(const c of objects(r,OWL+"someValuesFrom"))for(const[x,y]of[...pairs(p)])if(c===OWL+"Thing"||has(y,R,c))add(x,R,r,"some-values restriction");
      for(const v of objects(r,OWL+"hasValue")){for(const x of types.get(r)||[])add(x,p,v,"has-value restriction");for(const[x,y]of[...pairs(p)])if(y===v)add(x,R,r,"has-value restriction")}
      for(const c of objects(r,OWL+"allValuesFrom"))for(const x of types.get(r)||[])for(const y of objects(x,p))if(!isLit(y))add(y,R,c,"all-values restriction");
    }
  }while(changed&&rounds<60&&all.length<=150000);
  const types=index(R);
  const disjoint=(a,b)=>{for(const x of types.get(a)||[])if(has(x,R,b))problems.add(`disjoint|${x}|${a}|${b}`)};
  for(const[a,b]of pairs(OWL+"disjointWith")){disjoint(a,b);for(const[c,sup]of pairs(SC))if(sup===a&&(c===b||has(c,SC,b)))problems.add(`empty|${c}|${a}|${b}`)}
  for(const d of types.get(OWL+"AllDisjointClasses")||[]){const m=items(objects(d,OWL+"members")[0]);m.forEach((a,i)=>m.slice(i+1).forEach(b=>disjoint(a,b)))}
  for(const x of types.get(OWL+"Nothing")||[])problems.add(`nothing|${x}`);
  for(const[a,b]of pairs(OWL+"differentFrom"))if(a===b||has(a,SAME,b))problems.add(`different|${a}|${b}`);
  for(const p of types.get(OWL+"IrreflexiveProperty")||[])for(const[x,y]of pairs(p))if(x===y)problems.add(`irreflexive|${x}|${p}`);
  for(const p of types.get(OWL+"AsymmetricProperty")||[])for(const[x,y]of pairs(p))if(has(y,p,x))problems.add(`asymmetric|${x}|${p}`);
  return{inferred,problems:[...problems].map(s=>s.split("|")),terms,truncated:all.length>150000||rounds>=60};
}
/* ----- modeller ----- */
const UPPER={BFO:"app/bfo.txt",DUL:"app/dul.txt","DOLCE-Lite":"app/dlp.txt",CCO:"app/cco.txt"};
const upperCache={};
const upperQuads=async k=>upperCache[k]||=await fetch(UPPER[k]).then(r=>{if(!r.ok)throw new Error("Could not load "+k);return r.text()}).then(t=>parseAny(t,k==="DUL"||k==="DOLCE-Lite"?"x.owl":"x.ttl"));
const localName=iri=>{const m=String(iri).match(/[^#\/:]+$/);return m?m[0]:iri};
const RELATIONS={
  class:[["SubClass of",RDFS+"subClassOf","class"],["Equivalent to",OWL+"equivalentClass","class"],["Disjoint with",OWL+"disjointWith","class"],["Broader (SKOS)",SKOS+"broader","any"]],
  property:[["Subproperty of",RDFS+"subPropertyOf","property"],["Domain",RDFS+"domain","class"],["Range",RDFS+"range","class"],["Inverse of",OWL+"inverseOf","property"],["Equivalent to",OWL+"equivalentProperty","property"]],
  individual:[["Type",RDF+"type","class"],["Same as",OWL+"sameAs","individual"],["Different from",OWL+"differentFrom","individual"]]};
const CHARACTERISTICS=["Functional","InverseFunctional","Transitive","Symmetric","Asymmetric","Reflexive","Irreflexive"];
function ontoEditor(root,f,changed){
  if(!window.N3)return root.append(h("p",{},h("span",{class:"flag"},"The RDF library did not load.")));
  const F=N3.DataFactory,named=F.namedNode;
  let quads=[],prefixes={},selected=null,view="class",results=null,failed="";
  const read=()=>{const p=new N3.Parser({baseIRI:"http://example.org/base"});const out=p.parse(f.ttl||"",null,(k,v)=>{prefixes[k]=v.value??v});quads=out;failed=""};
  try{read()}catch(e){failed=e.message;view="source"}
  const base=()=>prefixes[""]||"http://example.org/ontology#";
  const allPrefixes=()=>({"":base(),rdf:RDF,rdfs:RDFS,owl:OWL,skos:SKOS,xsd:XSD,...vocab?.prefixes,...prefixes});
  const write=()=>{
    const used=new Set();quads.forEach(q=>[q.subject,q.predicate,q.object,q.object.datatype].forEach(t=>{if(t?.termType==="NamedNode")for(const[k,v]of Object.entries(allPrefixes()))if(t.value.startsWith(v))used.add(k)}));
    const keep=Object.fromEntries(Object.entries(allPrefixes()).filter(([k])=>used.has(k)||k===""));
    const w=new N3.Writer({prefixes:keep});w.addQuads(quads);w.end((e,out)=>{if(!e){f.ttl=out;prefixes={...prefixes,...keep};changed()}});
  };
  const curie=iri=>{for(const[k,v]of Object.entries(allPrefixes()))if(iri.startsWith(v)&&/^[\w.-]*$/.test(iri.slice(v.length)))return k+":"+iri.slice(v.length);return`<${iri}>`};
  const label=iri=>quads.find(q=>q.subject.value===iri&&(q.predicate.value===RDFS+"label"||q.predicate.value===SKOS+"prefLabel"))?.object.value||(vocab&&termOfCurie(curie(iri))?.[2])||localName(iri);
  const show=t=>{
    if(t.termType==="Literal")return`“${t.value}”${t.language?" @"+t.language:""}`;
    if(t.termType==="NamedNode")return label(t.value);
    const about=p=>quads.find(q=>q.subject.equals(t)&&q.predicate.value===p)?.object;
    const on=about(OWL+"onProperty");
    if(on){for(const[k,w]of[["someValuesFrom","some"],["allValuesFrom","only"],["hasValue","value"],["minCardinality","min"],["maxCardinality","max"],["cardinality","exactly"]]){const v=about(OWL+k);if(v)return`${show(on)} ${w} ${v.termType==="Literal"?v.value:show(v)}`}}
    for(const[k,w]of[["intersectionOf"," and "],["unionOf"," or "]]){let l=about(OWL+k);if(l){const out=[];for(let i=0;l&&l.value!==RDF+"nil"&&i<40;i++){const first=quads.find(q=>q.subject.equals(l)&&q.predicate.value===RDF+"first")?.object;if(first)out.push(show(first));l=quads.find(q=>q.subject.equals(l)&&q.predicate.value===RDF+"rest")?.object}return`(${out.join(w)})`}}
    return"(anonymous)";
  };
  const kindsOf={class:[OWL+"Class",RDFS+"Class",SKOS+"Concept"],property:[OWL+"ObjectProperty",OWL+"DatatypeProperty",OWL+"AnnotationProperty",RDF+"Property"]};
  function entities(kind){
    const out=new Set();
    for(const q of quads){
      const p=q.predicate.value,s=q.subject,o=q.object,iri=t=>t.termType==="NamedNode"&&!t.value.startsWith(OWL)&&!t.value.startsWith(RDF)&&!t.value.startsWith(RDFS);
      if(kind==="class"){if(p===RDF+"type"&&kindsOf.class.includes(o.value)&&iri(s))out.add(s.value);if(p===RDFS+"subClassOf"){if(iri(s))out.add(s.value);if(iri(o))out.add(o.value)}}
      else if(kind==="property"){if(p===RDF+"type"&&(kindsOf.property.includes(o.value)||/Property$/.test(o.value))&&iri(s))out.add(s.value);if(p===RDFS+"subPropertyOf"){if(iri(s))out.add(s.value);if(iri(o))out.add(o.value)}}
      else if(p===RDF+"type"&&iri(s)&&(o.value===OWL+"NamedIndividual"||!o.value.startsWith(OWL)&&!o.value.startsWith(RDF)&&!o.value.startsWith(RDFS)&&!o.value.startsWith(SKOS)))out.add(s.value);
    }
    return[...out];
  }
  /* turns typed text into an IRI: a CURIE, a full IRI, a label, or a new local name */
  function resolve(text){
    text=text.trim();if(!text)return null;
    const m=text.match(/^<(.+)>$/)||text.match(/^(https?:\/\/\S+)$/);if(m)return m[1];
    const c=text.match(/^([\w-]*):([\w.-]+)$/);if(c&&allPrefixes()[c[1]]!==undefined)return allPrefixes()[c[1]]+c[2];
    for(const k of["class","property","individual"]){const hit_=entities(k).find(i=>label(i).toLowerCase()===text.toLowerCase());if(hit_)return hit_}
    const v=vocab?.terms.find(t=>t[2].toLowerCase()===text.toLowerCase());if(v){const[p,l]=v[1].split(":");return allPrefixes()[p]+l}
    if(c)return null;
    return base()+text.replace(/(?:^|\s+)(\S)/g,(_,x,at)=>at?x.toUpperCase():x).replace(/[^\p{L}\p{N}_.-]/gu,"");
  }
  const addQuad=(s,p,o)=>{if(!quads.some(q=>q.subject.equals(s)&&q.predicate.equals(p)&&q.object.equals(o)))quads.push(F.quad(s,p,o))};
  const vocabInfo=iri=>vocab&&termOfCurie(curie(iri));
  /* a reused term keeps a label and type here so the hierarchy stays readable */
  function declare(iri,kind){
    const s=named(iri),t=vocabInfo(iri);if(quads.some(q=>q.subject.value===iri&&q.predicate.value===RDF+"type"))return;
    if(t&&["RDF","RDFS","OWL","SKOS"].includes(t[0]))return;
    const type=kind==="class"?OWL+"Class":kind==="individual"?OWL+"NamedIndividual":t&&/data/.test(t[3])?OWL+"DatatypeProperty":t&&/annotation/.test(t[3])?OWL+"AnnotationProperty":OWL+"ObjectProperty";
    addQuad(s,named(RDF+"type"),named(type));
    if(t&&!quads.some(q=>q.subject.value===iri&&q.predicate.value===RDFS+"label"))addQuad(s,named(RDFS+"label"),F.literal(t[2],"en"));
  }
  const dl=h("datalist",{id:"onto-terms"}),dlp_=h("datalist",{id:"onto-props"});
  const options=()=>{
    const local=[...entities("class"),...entities("property"),...entities("individual")].map(i=>h("option",{value:curie(i)},label(i)));
    dl.replaceChildren(...local,...(vocab?vocab.terms.map(t=>h("option",{value:t[1]},t[2])):[]));
    dlp_.replaceChildren(...entities("property").map(i=>h("option",{value:curie(i)},label(i))),...(vocab?vocab.terms.filter(t=>t[3].includes("property")).map(t=>h("option",{value:t[1]},t[2])):[]));
  };
  const main=h("div",{style:"min-width:0"}),status=h("div",{class:"mute",role:"status"});
  const commit=()=>{write();results=null;draw()};
  function tree(kind){
    const all=entities(kind),rel=kind==="class"?RDFS+"subClassOf":kind==="property"?RDFS+"subPropertyOf":RDF+"type";
    const set=new Set(all),kids=new Map(),child=new Set();
    for(const q of quads)if(q.predicate.value===rel&&q.object.termType==="NamedNode"&&set.has(q.subject.value)&&q.subject.value!==q.object.value){
      if(kind==="individual"&&q.object.value.startsWith(OWL))continue;
      if(!kids.has(q.object.value))kids.set(q.object.value,[]);kids.get(q.object.value).push(q.subject.value);child.add(q.subject.value);if(kind!=="individual")set.add(q.object.value)}
    const roots=(kind==="individual"?[...new Set([...kids.keys(),...all.filter(i=>!child.has(i))])]:[...set].filter(i=>!child.has(i)));
    const seen=new Set();
    const row=(iri,path)=>{seen.add(iri);const sub=(kids.get(iri)||[]).filter(k=>!path.has(k)).sort((a,b)=>label(a).localeCompare(label(b)));
      return h("li",{},h("button",{class:"ent","aria-pressed":String(selected===iri),title:curie(iri),onclick:()=>{selected=iri;draw()}},label(iri)),sub.length&&path.size<12?h("ul",{},sub.map(k=>row(k,new Set([...path,iri])))):null)};
    const top=roots.sort((a,b)=>label(a).localeCompare(label(b))).map(i=>row(i,new Set()));
    for(const i of set)if(!seen.has(i))top.push(row(i,new Set()));
    return top.length?h("ul",{class:"tree"},top):h("p",{class:"mute"},`No ${kind==="property"?"properties":kind==="class"?"classes":"individuals"} yet.`);
  }
  function detail(){
    if(!selected)return h("p",{class:"mute"},"Select an item to edit its axioms, or create one.");
    const iri=selected,s=named(iri),mine=quads.filter(q=>q.subject.value===iri&&q.subject.termType==="NamedNode");
    const kind=entities("property").includes(iri)?"property":entities("individual").includes(iri)?"individual":"class";
    const note=(p,lab,area)=>{const e=h(area?"textarea":"input",{id:"ont-"+localName(p),rows:area?3:false});e.value=mine.find(q=>q.predicate.value===p)?.object.value||"";
      e.onchange=()=>{quads=quads.filter(q=>!(q.subject.value===iri&&q.predicate.value===p));if(e.value.trim())addQuad(s,named(p),F.literal(e.value.trim(),"en"));commit()};return h("label",{},lab,e)};
    const def=vocabInfo(iri)?.[4];
    const rel=h("select",{id:"ont-rel","aria-label":"Relation"},RELATIONS[kind].map(([n],i)=>h("option",{value:i},n)));
    const obj=h("input",{id:"ont-obj",list:"onto-terms",placeholder:"Term, CURIE or new name","aria-label":"Target"});
    const addAxiom=e=>{e.preventDefault();const[,p,want]=RELATIONS[kind][rel.value],o=resolve(obj.value);if(!o)return status.textContent="That prefix is not known.";if(want!=="any")declare(o,want);addQuad(s,named(p),named(o));commit()};
    const parts=[h("h3",{},label(iri)),h("code",{class:"mute"},curie(iri)),h("div",{},h("button",{onclick:()=>openTerm({type:"term",id:termOfCurie(curie(iri))?curie(iri):iri})},"Open term page")),def?h("p",{class:"mute"},def):null,note(RDFS+"label","Label"),note(SKOS+"definition","Definition",true),note(RDFS+"comment","Comment",true),
      h("h4",{},"Axioms"),...mine.filter(q=>![RDFS+"label",SKOS+"definition",RDFS+"comment"].includes(q.predicate.value)).map(q=>h("div",{class:"row between axiom"},h("span",{},h("strong",{},label(q.predicate.value))," ",show(q.object)),h("button",{"aria-label":"Remove axiom",onclick:()=>{const drop=[q];if(q.object.termType==="BlankNode"){const walk=b=>quads.filter(x=>x.subject.equals(b)).forEach(x=>{drop.push(x);if(x.object.termType==="BlankNode")walk(x.object)});walk(q.object)}quads=quads.filter(x=>!drop.includes(x));commit()}},"×"))),
      h("form",{class:"row",onsubmit:addAxiom},rel,obj,h("button",{},"Add"))];
    if(kind==="class"){
      const p=h("input",{id:"ont-rp",list:"onto-props",placeholder:"property","aria-label":"Restriction property"}),q=h("select",{id:"ont-rq","aria-label":"Quantifier"},h("option",{value:"someValuesFrom"},"some"),h("option",{value:"allValuesFrom"},"only"),h("option",{value:"hasValue"},"value")),c=h("input",{id:"ont-rc",list:"onto-terms",placeholder:"class or individual","aria-label":"Restriction filler"});
      parts.push(h("h4",{},"Restriction"),h("form",{class:"row",onsubmit:e=>{e.preventDefault();const pi=resolve(p.value),ci=resolve(c.value);if(!pi||!ci)return status.textContent="Enter a property and a filler.";declare(pi,"property");declare(ci,q.value==="hasValue"?"individual":"class");const b=F.blankNode("r"+newId());addQuad(b,named(RDF+"type"),named(OWL+"Restriction"));addQuad(b,named(OWL+"onProperty"),named(pi));addQuad(b,named(OWL+q.value),named(ci));addQuad(s,named(RDFS+"subClassOf"),b);commit()}},h("span",{},"SubClass of"),p,q,c,h("button",{},"Add")));
    }
    if(kind==="property")parts.push(h("h4",{},"Characteristics"),h("div",{class:"row"},CHARACTERISTICS.map(n=>{const t=named(OWL+n+"Property"),on=mine.some(q=>q.object.equals(t));return h("label",{class:"check"},h("input",{type:"checkbox",id:"ont-c-"+n,checked:on,onchange:e=>{if(e.target.checked)addQuad(s,named(RDF+"type"),t);else quads=quads.filter(q=>!(q.subject.value===iri&&q.object.equals(t)));commit()}}),n)})));
    if(kind==="individual"){
      const p=h("input",{id:"ont-ap",list:"onto-props",placeholder:"property","aria-label":"Assertion property"}),o=h("input",{id:"ont-ao",list:"onto-terms",placeholder:'individual or "text"',"aria-label":"Assertion value"});
      parts.push(h("h4",{},"Assertion"),h("form",{class:"row",onsubmit:e=>{e.preventDefault();const pi=resolve(p.value),v=o.value.trim();if(!pi||!v)return status.textContent="Enter a property and a value.";const lit=v.match(/^"(.*)"$/),num_=/^-?\d+(\.\d+)?$/.test(v);let target;if(lit)target=F.literal(lit[1]);else if(num_)target=F.literal(v,named(XSD+(v.includes(".")?"decimal":"integer")));else{const i=resolve(v);if(!i)return status.textContent="That prefix is not known.";declare(i,"individual");target=named(i)}
        const existing=quads.some(x=>x.subject.value===pi&&x.predicate.value===RDF+"type");if(!existing){declare(pi,"property");if(target.termType==="Literal"&&!vocabInfo(pi))quads=quads.map(x=>x.subject.value===pi&&x.object.value===OWL+"ObjectProperty"?F.quad(x.subject,x.predicate,named(OWL+"DatatypeProperty")):x)}addQuad(s,named(pi),target);commit()}},p,o,h("button",{},"Add")));
    }
    const del=h("button",{onclick:()=>{if(!del.dataset.sure){del.dataset.sure=1;del.textContent="Confirm: remove every triple that uses it";return}quads=quads.filter(q=>q.subject.value!==iri&&q.object.value!==iri&&q.predicate.value!==iri);selected=null;commit()}},"Delete "+kind);
    parts.push(del);
    return h("div",{class:"detail"},parts);
  }
  const include=new Set();
  function reasonerView(){
    const out=h("div",{});
    const run=h("button",{class:"primary",onclick:async()=>{
      run.disabled=true;out.replaceChildren(h("p",{class:"mute"},"Reasoning…"));
      try{
        let extra=[];for(const k of include)extra=extra.concat(await upperQuads(k));
        await new Promise(r=>setTimeout(r,30));
        const mine=new Set(quads.flatMap(q=>q.subject.termType==="NamedNode"?[q.subject.value]:[]));
        const r=reason([...quads,...extra]);
        const t=k=>r.terms.get(k),name=k=>t(k).termType==="NamedNode"?label(t(k).value)===localName(t(k).value)&&extra.length?extra.find(q=>q.subject.value===k&&q.predicate.value===RDFS+"label")?.object.value||localName(k):label(t(k).value):t(k).termType==="Literal"?`“${t(k).value}”`:show(t(k));
        const useful=r.inferred.filter(x=>mine.has(x.s)&&t(x.o).termType!=="BlankNode"&&x.s!==x.o&&x.o!==OWL+"Thing");
        results={useful,extra:extra.length};
        const text={disjoint:p=>`${name(p[1])} is in two disjoint classes: ${name(p[2])} and ${name(p[3])}.`,empty:p=>`${name(p[1])} can have no members: it falls under disjoint classes ${name(p[2])} and ${name(p[3])}.`,nothing:p=>`${name(p[1])} is typed as owl:Nothing.`,different:p=>`${name(p[1])} and ${name(p[2])} are declared different but inferred to be the same.`,irreflexive:p=>`${name(p[1])} relates to itself by irreflexive ${name(p[2])}.`,asymmetric:p=>`${name(p[1])} breaks the asymmetry of ${name(p[2])}.`,functional:p=>`${name(p[1])} has two values for functional ${name(p[2])}.`};
        out.replaceChildren(h("p",{},h("strong",{},r.problems.length?`Inconsistencies found: ${r.problems.length}`:"No inconsistency found by these rules."),r.truncated?" The run stopped at its size limit, so results are incomplete.":""),
          ...r.problems.slice(0,50).map(p=>h("p",{},h("span",{class:"flag"},text[p[0]](p)))),
          h("h4",{},`Inferred about your terms (${useful.length})`),h("div",{class:"scroll"},h("table",{},useful.slice(0,300).map(x=>h("tr",{},h("td",{},name(x.s)),h("td",{},name(x.p)),h("td",{},name(x.o)),h("td",{class:"mute"},x.why))))),
          useful.length?h("button",{onclick:()=>{useful.forEach(x=>addQuad(t(x.s),t(x.p),t(x.o)));commit();status.textContent=`Added ${useful.length} inferred triples.`}},"Add inferred triples to the ontology"):null);
      }catch(e){out.replaceChildren(h("p",{},h("span",{class:"flag"},e.message||"Reasoning failed.")))}
      run.disabled=false;
    }},"Run reasoner");
    return h("div",{},h("p",{class:"mute"},"Applies RDFS and a subset of OWL 2 RL rules: hierarchies, domain and range, property characteristics, restrictions, intersections, unions and disjointness. It is not a full description logic reasoner such as HermiT, so finding no problem does not prove the ontology consistent."),
      h("fieldset",{},h("legend",{},"Reason together with"),Object.keys(UPPER).map(k=>h("label",{},h("input",{type:"checkbox",id:"up-"+k,checked:include.has(k),onchange:e=>e.target.checked?include.add(k):include.delete(k)}),k))),run,out);
  }
  function sourceView(){
    const ta=h("textarea",{id:"ont-src",class:"src","data-type":"ttl",rows:18,spellcheck:"false","aria-label":"Ontology as Turtle"});ta.value=f.ttl||"";
    const assist=turtleAssist(ta),msg=h("div",{role:"status"},failed?h("span",{class:"flag"},failed):"");
    ta.oninput=()=>{f.ttl=ta.value;changed();const c=checkTurtle(ta.value);msg.replaceChildren(c.ok?c.msg:h("span",{class:"flag"},c.msg));if(c.ok){try{prefixes={};read();results=null}catch{}}else failed=c.msg};
    return h("div",{},ta,assist.box,msg,vocabPanel(assist.accept));
  }
  function draw(){
    options();
    const views=[["class","Classes"],["property","Properties"],["individual","Individuals"],["reason","Reasoner"],["source","Turtle"]];
    const tabs=h("div",{class:"tabs",style:"margin-block:8px"},views.map(([k,n])=>h("button",{"aria-pressed":String(view===k),disabled:!!failed&&k!=="source",onclick:()=>{view=k;if(["class","property","individual"].includes(k))selected=null;draw()}},["class","property","individual"].includes(k)?`${n} (${entities(k).length})`:n)));
    let body;
    if(["class","property","individual"].includes(view)){
      const nm=h("input",{id:"ont-new",list:"onto-terms",placeholder:view==="property"?"New name or reuse a term":"New name or reuse a term","aria-label":"New "+view});
      const parent=view!=="individual"&&selected;
      body=h("div",{class:"onto"},h("div",{},h("form",{class:"row",onsubmit:e=>{e.preventDefault();const i=resolve(nm.value);if(!i)return status.textContent=nm.value.trim()?"That prefix is not known.":"Enter a name.";declare(i,view);if(!vocabInfo(i)&&!/:/.test(nm.value)&&!quads.some(q=>q.subject.value===i&&q.predicate.value===RDFS+"label"))addQuad(named(i),named(RDFS+"label"),F.literal(nm.value.trim(),"en"));if(parent&&sub.checked&&i!==selected)addQuad(named(i),named(RDFS+(view==="class"?"subClassOf":"subPropertyOf")),named(selected));selected=i;commit()}},nm,h("button",{class:"primary"},"Add")),
        view!=="individual"?h("label",{class:"check"},sub,"under the selected item"):null,tree(view)),detail());
    }else body=view==="reason"?reasonerView():sourceView();
    main.replaceChildren(tabs,body);
  }
  const sub=h("input",{type:"checkbox",id:"ont-sub",checked:true});
  const file=h("input",{type:"file",accept:".ttl,.owl,.rdf,.nt,.xml",id:"onto-file",hidden:true,onchange:async e=>{const x=e.target.files[0];e.target.value="";if(!x)return;
    try{const add=parseAny(await x.text(),x.name);if(add.length>6000)return status.textContent=`${x.name} has ${add.length} triples, too many to store in a project. Upper ontologies can be added under Reasoner instead.`;add.forEach(q=>quads.push(F.quad(q.subject,q.predicate,q.object)));commit();status.textContent=`Loaded ${add.length} triples from ${x.name}.`}catch(err){status.textContent="Could not read that file: "+err.message}}});
  root.append(h("div",{class:"row small toolbar"},h("button",{onclick:()=>file.click()},"Load ontology file"),file,h("button",{onclick:()=>saveFile(safeName(f.name)+".ttl",f.ttl||"")},"Export .ttl")),status,dl,dlp_,main,h("p",{class:"mute small"},"Term lists come from BFO (CC BY 4.0), the OBO Relation Ontology (CC0), Common Core Ontologies (BSD-3), DOLCE+DnS Ultralite and DOLCE-Lite."));
  draw();loadVocab().then(v=>v&&draw());
}
