/* a page for every linguistic feature and every ontology class and property */
let termData=null,termLoading=null;
const loadTerms=()=>termLoading||=Promise.all([loadVocab(),fetch("app/terms.json").then(r=>{if(!r.ok)throw 0;return r.json()})]).then(([v,t])=>{if(!v)throw 0;return termData=t}).catch(()=>{termLoading=null;return null});
const wikiSearch=label=>"https://en.wikipedia.org/wiki/Special:Search?go=Go&search="+encodeURIComponent(label);
// curated article titles and one-line definitions for the built-in features
const FEATURE_INFO={
"voice onset time":["Voice_onset_time","The interval between the release of a stop and the start of vocal fold vibration."],
"vowel formants":["Formant","Resonant frequencies of the vocal tract that distinguish vowel qualities."],
"consonant inventory":["Consonant","The set of contrasting consonant phonemes in a language."],
"vowel quality inventory":["Vowel","The set of vowels that contrast in quality."],
"tone":["Tone_(linguistics)","The use of pitch to distinguish words or grammatical forms."],
"syllable structure":["Syllable","Which consonant and vowel sequences a language allows in a syllable."],
"vowel harmony":["Vowel_harmony","A restriction that vowels within a domain agree in some property."],
"prefixing vs. suffixing":["Affix","Whether inflection tends to precede or follow the stem."],
"reduplication":["Reduplication","Repeating all or part of a word to express a meaning or grammatical category."],
"number of cases":["Grammatical_case","How many cases are marked on nominals."],
"nominal plurality":["Plural","How, and whether, plurality is marked on nouns."],
"number of genders":["Grammatical_gender","How many genders or noun classes trigger agreement."],
"order of subject, object and verb":["Word_order","The dominant order of subject, object and verb in a transitive clause."],
"order of adjective and noun":["Adjective","Whether a modifying adjective precedes or follows the noun."],
"case alignment":["Morphosyntactic_alignment","How the arguments of transitive and intransitive clauses are grouped by marking."],
"negative morphemes":["Affirmation_and_negation","The kind of morpheme that expresses clausal negation."],
"definite articles":["Article_(grammar)","Whether and how a language has a definite article."],
"evidentiality":["Evidentiality","Grammatical marking of the source of information."],
"tense and aspect":["Tense%E2%80%93aspect%E2%80%93mood","Grammatical location in time and the internal shape of events."]};
/* like append, but skips the parts that are not there */
const put=(el,...kids)=>el.append(...kids.filter(k=>k!==null&&k!==undefined&&k!==false));
const slug=s=>String(s).normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^A-Za-z0-9]+/g,"-").replace(/^-|-$/g,"").toLowerCase();
const termState={page:null,q:"",group:"Features",kind:""};
function ontologyEntities(){
  const out=new Map();if(!window.N3)return out;
  for(const f of state.files.filter(x=>x.kind==="onto")){
    let quads;try{quads=parseTurtle(f.ttl||"")}catch{continue}
    for(const q of quads){
      if(q.subject.termType!=="NamedNode")continue;
      if(q.predicate.value===RDF+"type"&&/(Class|Property|NamedIndividual)$/.test(q.object.value)&&!out.has(q.subject.value))out.set(q.subject.value,{iri:q.subject.value,kind:/Property$/.test(q.object.value)?"property":/Class$/.test(q.object.value)?"class":"individual",file:f,quads});
    }
  }
  for(const e of out.values()){const l=e.quads.find(q=>q.subject.value===e.iri&&q.predicate.value===RDFS+"label");e.label=l?l.object.value:e.iri.split(/[#\/]/).pop()}
  return out;
}
function openTerm(page){
  termState.page=page;setSection("terms");
  try{history.replaceState(null,"","#"+({feature:"f-",lang:"l-",family:"l-"}[page.type]||"t-")+slug(page.id))}catch{}
  window.scrollTo(0,0);
}
const featurePageLink=name=>h("button",{class:"chip linkchip",style:color(info(name)?.field),title:"Open the page for "+name,onclick:()=>openTerm({type:"feature",id:name})},name);
function featurePage(root,name){
  const f=info(name)||{name,field:rows().find(r=>r.feature===name)?.field||"",wals:"",keywords:[]};
  const extra=FEATURE_INFO[f.name.toLowerCase()],values=rows().filter(r=>r.feature.toLowerCase()===f.name.toLowerCase()),papers=state.papers.filter(p=>tags(p).some(t=>t.name===f.name));
  const attr=(k,v)=>v?[h("dt",{},k),h("dd",{},v)]:[];
  put(root,h("h2",{},f.name),h("div",{class:"mute"},"Linguistic feature"),extra?h("p",{},extra[1]):null,
    h("p",{},h("a",{class:"btn primary",href:extra?"https://en.wikipedia.org/wiki/"+extra[0]:wikiSearch(f.name),target:"_blank",rel:"noopener"},"Wikipedia ↗")),
    h("dl",{},attr("Field",cap(f.field)),attr("WALS chapter",f.wals?h("a",{href:"https://wals.info/chapter/"+encodeURIComponent(f.wals),target:"_blank",rel:"noopener"},f.wals+" ↗"):""),attr("Keywords",list(f.keywords).join(", ")),attr("Values recorded",String(values.length)),attr("Papers",String(papers.length))),
    h("h3",{},"Values by language"),values.length?h("div",{class:"scroll"},h("table",{},h("tr",{},["Language","Value","Source"].map(x=>h("th",{},x))),values.map(r=>h("tr",{},h("td",{},h("button",{class:"link inline",onclick:()=>openLanguageNamed(r.language)},r.language)),h("td",{},r.value),h("td",{},`${r.paper.authors||r.paper.title} ${r.paper.year||""}`,r.paper.example?" (example)":""))))):h("p",{class:"mute"},"No values recorded yet."),
    h("h3",{style:"margin-top:16px"},"Papers"),papers.length?h("ul",{},papers.map(p=>h("li",{},h("button",{class:"link",onclick:()=>showPaper(p)},p.title)))):h("p",{class:"mute"},"No papers are filed under this feature."));
}
/* link any CURIEs inside an expression such as "obo:BFO_0000050 some cco:ont0001" */
function linked(text,own){
  return String(text).split(/([A-Za-z]+:[\w.-]+)/).map((part,i)=>{
    if(!(i%2))return part;const t=termOfCurie(part);
    if(t)return h("button",{class:"link inline",title:part,onclick:()=>openTerm({type:"term",id:part})},t[2]);
    const mine=own?.get(part);if(mine)return h("button",{class:"link inline",onclick:()=>openTerm({type:"term",id:part})},mine.label);
    return part;
  });
}
function termPage(root,id){
  const own=ontologyEntities(),mine=own.get(id),t=termOfCurie(id);
  if(!t&&!mine)return put(root,h("p",{class:"mute"},"That term was not found."));
  const label=t?t[2]:mine.label,[pre,local]=id.split(/:(.*)/s),iri=mine?mine.iri:(prefixIri(pre)||"")+local;
  const d=t?{...termData?.[id]}:{};
  if(mine){
    const name=o=>o.termType==="Literal"?o.value:vocab?.terms.find(x=>{const[p,l]=x[1].split(":");return prefixIri(p)+l===o.value})?.[1]||(o.termType==="NamedNode"?(own.has(o.value)?o.value:o.value):"(restriction)");
    const pick=p=>mine.quads.filter(q=>q.subject.value===mine.iri&&q.predicate.value===p).map(q=>name(q.object));
    Object.assign(d,{sup:[...pick(RDFS+"subClassOf"),...pick(RDFS+"subPropertyOf")],eq:[...pick(OWL+"equivalentClass"),...pick(OWL+"equivalentProperty")],dis:pick(OWL+"disjointWith"),dom:pick(RDFS+"domain"),rng:pick(RDFS+"range"),inv:pick(OWL+"inverseOf"),
      ann:[...pick(SKOS+"definition").map(v=>["definition",v]),...pick(RDFS+"comment").map(v=>["comment",v])]});
  }
  const subs=vocab&&t?vocab.terms.filter(x=>termData?.[x[1]]?.sup?.includes(id)):mine?[...own.values()].filter(e=>e.quads.some(q=>q.subject.value===e.iri&&/sub(Class|Property)Of$/.test(q.predicate.value)&&q.object.value===mine.iri)).map(e=>["",e.iri,e.label]):[];
  const isProp=(t?t[3]:mine.kind).includes("property");
  const attr=(k,arr)=>arr?.length?[h("dt",{},k),h("dd",{},arr.map(v=>h("div",{},own.has(v)?h("button",{class:"link inline",onclick:()=>openTerm({type:"term",id:v})},own.get(v).label):linked(v,own))))]:[];
  // path up to the root, following the first parent
  const trail=[];let cur=id;const seen=new Set([id]);
  while(trail.length<12){const p=(cur===id?d:termData?.[cur])?.sup?.find(x=>termOfCurie(x)&&!seen.has(x));if(!p)break;seen.add(p);trail.unshift(p);cur=p}
  put(root,trail.length?h("nav",{class:"trail","aria-label":"Hierarchy"},trail.flatMap(c=>[...linked(c),"  ›  "]),h("strong",{},label)):null,
    h("h2",{},label),h("div",{class:"mute"},`${mine?"Your ontology “"+mine.file.name+"”":t[0]} · ${t?t[3]:mine.kind}`),h("p",{},h("code",{},t?id:""),t?h("br",{}):null,h("code",{},iri)),
    t?.[4]?h("p",{},t[4]):null,
    h("div",{class:"row"},h("a",{class:"btn primary",href:wikiSearch(label),target:"_blank",rel:"noopener"},"Wikipedia ↗"),h("button",{onclick:async e=>{try{await navigator.clipboard.writeText(t?id:`<${iri}>`);e.target.textContent="Copied"}catch{say("Copying is blocked here.")}}},"Copy identifier")),
    h("dl",{},attr(isProp?"Subproperty of":"Subclass of",d.sup),attr(isProp?"Subproperties":"Subclasses",subs.map(x=>x[1])),attr("Equivalent to",d.eq),attr("Disjoint with",d.dis),attr("Domain",d.dom),attr("Range",d.rng),attr("Inverse of",d.inv),attr("Characteristics",d.chr),attr("Property chains",d.chain),
      (d.ann||[]).flatMap(([k,v])=>[h("dt",{},k),h("dd",{},/^https:\/\//.test(v)?h("a",{href:v,target:"_blank",rel:"noopener"},v):v)])));
}
function termsView(root){
  if(!termData){root.replaceChildren(h("p",{class:"mute"},"Loading the term pages…"));loadTerms().then(ok=>{if(state.section!=="terms")return;ok?termsView(root):root.replaceChildren(h("p",{},h("span",{class:"flag"},"The term data could not be loaded.")))});return}
  const page=termState.page;
  if(page){
    const body=h("article",{class:"paper termpage"});
    root.replaceChildren(h("button",{style:"margin-top:12px",onclick:()=>{termState.page=null;termsView(root)}},"← All terms"),body);
    if(page.type==="lang"||page.type==="family"){body.append(h("p",{class:"mute"},"Loading…"));return loadAtlas().then(ok=>{if(termState.page!==page)return;body.replaceChildren();ok?(page.type==="lang"?languagePage:familyPage)(body,page.id):body.append(h("p",{},h("span",{class:"flag"},"The language data could not be loaded.")))})}
    return page.type==="feature"?featurePage(body,page.id):termPage(body,page.id);
  }
  const q=h("input",{id:"tq",type:"search",placeholder:"Search languages, families, features, classes and properties","aria-label":"Search terms",style:"width:100%"});q.value=termState.q;
  const kind=h("select",{id:"tkind","aria-label":"Kind"},h("option",{value:""},"Classes and properties"),h("option",{value:"class"},"Classes"),h("option",{value:"property"},"Properties"));kind.value=termState.kind;
  const tabs=h("div",{class:"row small",style:"margin-block:10px"}),out=h("div",{class:"vlist tall"});
  const draw=()=>{
    const groups=["Features","Languages","Language families",...VOCAB_GROUPS,"Mine","All"],need=termState.q.trim().toLowerCase();
    tabs.replaceChildren(...groups.map(g=>h("button",{"aria-pressed":String(termState.group===g),onclick:()=>{termState.group=g;draw()}},g==="Mine"?"My ontologies":g)));
    const g=termState.group,items=[];
    const row=(label,code,what,page)=>h("button",{class:"vterm",onclick:()=>openTerm(page)},h("strong",{},label),code?h("code",{},code):null,h("span",{class:"mute"},what));
    if(g==="Languages"||g==="Language families"){
      kind.hidden=true;
      if(!atlas){out.replaceChildren(h("p",{class:"mute",style:"padding:8px"},"Loading the languages…"));loadAtlas().then(ok=>{if(!out.isConnected||termState.group!==g)return;ok?draw():out.replaceChildren(h("p",{},h("span",{class:"flag"},"The language data could not be loaded.")))});return}
      out.replaceChildren(...[g==="Language families"?pinnedFamilies():null,...atlasRows(g,termState.q.trim())].filter(Boolean));return;
    }
    if(g==="Features"||g==="All")catalogue().filter(c=>c.name.toLowerCase().includes(need)).forEach(c=>items.push(row(c.name,"",cap(c.field),{type:"feature",id:c.name})));
    if(g==="Mine"||g==="All")for(const e of ontologyEntities().values())if(e.label.toLowerCase().includes(need)&&(!termState.kind||e.kind===termState.kind))items.push(row(e.label,e.file.name,e.kind,{type:"term",id:e.iri}));
    if(g!=="Features"&&g!=="Mine")vocabMatch(need,g==="All"?null:[g],300,termState.kind).forEach(t=>items.push(row(t[2],t[1],t[3],{type:"term",id:t[1]})));
    kind.hidden=g==="Features";
    out.replaceChildren(...(items.length?items.slice(0,300):[h("p",{class:"mute",style:"padding:8px"},g==="Mine"?"Classes and properties you create in a project's Ontology tab appear here.":"Nothing matches.")]));
  };
  q.oninput=()=>{termState.q=q.value;draw()};kind.onchange=()=>{termState.kind=kind.value;draw()};
  root.replaceChildren(h("section",{class:"group",style:"margin-top:12px"},h("div",{class:"row"},h("div",{style:"flex:1 1 260px"},q),kind),tabs,out));
  draw();
}
function termFromHash(){
  const m=location.hash.match(/^#([ftl])-(.+)$/);if(!m)return;
  if(m[1]==="l")loadAtlas().then(ok=>{const n=ok&&atlas.nodes.find(n=>slug(n[0])===m[2]);if(n)openTerm({type:n[3]?"lang":"family",id:n[0]})});
  else if(m[1]==="f"){const c=catalogue().find(c=>slug(c.name)===m[2]);if(c)openTerm({type:"feature",id:c.name})}
  else loadTerms().then(()=>{const t=vocab?.terms.find(t=>slug(t[1])===m[2]);if(t)openTerm({type:"term",id:t[1]})});
}
