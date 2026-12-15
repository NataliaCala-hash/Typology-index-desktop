/* conlangs: a project with everything a research project has, plus the language itself */
const isConlang=j=>j?.kind==="conlang";
const RESEARCH_TABS=[["notes","Notebook"],["bib","Annotated bibliography"],["papers","Find papers"],["docs","Documents"],["sheets","Spreadsheets"],["slides","Presentation"],["onto","Ontology"]];
const CONLANG_TABS=[["lang","Language"],["lexicon","Lexicon"],["writing","Writing system"],...RESEARCH_TABS];
const COURSE_TABS=[["syllabus","Syllabus"],["weeks","14 weeks"],...RESEARCH_TABS];
const kindOf=j=>j?.kind==="conlang"||j?.kind==="course"?j.kind:"research";
const KINDS={
  research:{section:"projects",title:"Research projects",noun:"project",make:"New project",name:"Project name",need:"Name the project first.",tabs:RESEARCH_TABS,first:"notes",back:"← All projects",del:"Delete project",about:"Research question or hunch",empty:"No projects yet. A project holds saved papers and a notebook for your ideas, code and LaTeX."},
  conlang:{section:"conlangs",title:"Conlangs",noun:"conlang",make:"New conlang",name:"Language name",need:"Name the language first.",tabs:CONLANG_TABS,first:"lang",back:"← All conlangs",del:"Delete conlang",about:"One line about this language",empty:"No conlangs yet. A conlang has its own sound inventory, typological profile, lexicon and writing system, plus the notebook, bibliography, documents and other project tools."},
  course:{section:"courses",title:"Courses",noun:"course",make:"New course",name:"Course title",need:"Give the course a title first.",tabs:COURSE_TABS,first:"syllabus",back:"← All courses",del:"Delete course",about:"One line about this course",empty:"No courses yet. A course has a syllabus and a 14-week plan, plus the notebook, bibliography, documents, presentation and other project tools."}};
const projectTabs=j=>KINDS[kindOf(j)].tabs;
/* the language's own data, stored with the project */
function conlangData(){
  const l=nb.lang||(nb.lang={});
  l.features||=[];l.lexicon||=[];l.sample||={id:newId(),type:"ortho",src:"",script:"latin"};
  return l;
}
function languageTab(root){
  const l=conlangData();
  const field=(key,label,hint,rows=1)=>{const e=h(rows>1?"textarea":"input",{id:"cl-"+key,placeholder:hint,rows:rows>1?rows:null,style:"width:100%"});e.value=l[key]||"";e.oninput=()=>{l[key]=e.value;saveSoon()};return h("label",{style:"display:block;margin-top:10px"},label,e)};
  const known=[...new Set([...Object.keys(FEATURE_INFO),...rows().map(r=>r.feature).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
  const values=name=>[...new Set(rows().filter(r=>r.feature===name).map(r=>r.value).filter(Boolean))].sort();
  const add=h("select",{id:"cl-addfeature","aria-label":"Add a typological feature"},h("option",{value:""},"Add a typological feature…"),known.filter(n=>!l.features.some(f=>f.name===n)).map(n=>h("option",{value:n},n)),h("option",{value:"+"},"A feature of my own"));
  add.onchange=()=>{if(!add.value)return;l.features.push({name:add.value==="+"?"":add.value,value:""});saveSoon();add.blur();languageTab(root)};
  root.replaceChildren(
    field("about","About the language","Speakers, setting, design goals",3),
    field("consonants","Consonants","p t k m n s l"),field("vowels","Vowels","a e i o u"),field("tones","Tone and stress","e.g. three level tones"),field("syllable","Syllable structure","e.g. (C)V(N)"),
    h("h3",{style:"margin-top:16px"},"Typological profile"),
    h("p",{class:"mute"},"Suggestions come from the values reported in your library."),
    ...l.features.map((f,i)=>{
      const name=h("input",{id:"cl-fn-"+i,"aria-label":"Feature name",placeholder:"Feature name"});name.value=f.name;name.oninput=()=>{f.name=name.value;saveSoon()};
      const value=h("input",{id:"cl-fv-"+i,"aria-label":"Value for "+(f.name||"this feature"),placeholder:"Value in this language",list:"cl-values-"+i});value.value=f.value;value.oninput=()=>{f.value=value.value;saveSoon()};
      return h("div",{class:"row",style:"border-bottom:1px solid var(--line);padding-block:6px"},name,value,h("datalist",{id:"cl-values-"+i},values(f.name).map(v=>h("option",{value:v}))),
        f.name?featurePageLink(f.name):null,h("button",{type:"button","aria-label":"Remove feature",onclick:()=>{l.features.splice(i,1);saveSoon();languageTab(root)}},"×"));
    }),
    h("div",{class:"row",style:"margin-top:8px"},add));
}
const inScript=word=>transliterate(word,compile(scriptById(conlangData().sample.script)));
function lexiconCsv(){return csv(["word","in_script","pronunciation","part_of_speech","meaning"],conlangData().lexicon.map(w=>[w.form,inScript(w.form),w.ipa,w.pos,w.gloss]))}
function lexiconTab(root){
  const l=conlangData(),script=scriptById(l.sample.script);
  const find=h("input",{id:"cl-find",type:"search",placeholder:"Search words and meanings","aria-label":"Search the lexicon"});
  const body=h("tbody",{});
  const draw=()=>{
    const q=find.value.toLowerCase();
    body.replaceChildren(...l.lexicon.map((w,i)=>{
      if(q&&![w.form,w.ipa,w.pos,w.gloss].join(" ").toLowerCase().includes(q))return null;
      const shownAs=h("td",{class:"glyphcell",dir:script.dir||"ltr"},inScript(w.form||""));
      const cell=(key,label,size)=>{const e=h("input",{id:`lex-${key}-${i}`,"aria-label":label,size});e.value=w[key]||"";e.oninput=()=>{w[key]=e.value;if(key==="form")shownAs.textContent=inScript(e.value);saveSoon()};return h("td",{},e)};
      return h("tr",{},cell("form","Word",12),shownAs,cell("ipa","Pronunciation",12),cell("pos","Part of speech",7),cell("gloss","Meaning",18),h("td",{},h("button",{type:"button","aria-label":"Remove word",onclick:()=>{l.lexicon.splice(i,1);saveSoon();draw()}},"×")));
    }).filter(Boolean));
  };
  find.oninput=draw;draw();
  root.replaceChildren(
    h("div",{class:"row",style:"margin-block:12px"},h("button",{class:"primary",onclick:()=>{if(JSON.stringify(nb.lang).length>180000)return say("This lexicon is full. Export it and start a second one.");find.value="";l.lexicon.push({form:"",ipa:"",pos:"",gloss:""});saveSoon();draw();$(`lex-form-${l.lexicon.length-1}`)?.focus()}},"Add a word"),find,
      h("button",{onclick:()=>saveFile(safeName(nb.name)+" lexicon.csv",lexiconCsv())},"Export .csv")),
    h("p",{class:"mute"},`The second column shows each word in ${script.name}. Change the script on the Writing system tab.`),
    h("div",{class:"scroll"},h("table",{},h("thead",{},h("tr",{},["Word","In the script","IPA","Part of speech","Meaning",""].map(x=>h("th",{},x)))),body)));
}
function writingTab(root){
  const l=conlangData();
  root.replaceChildren(h("p",{class:"mute",style:"margin-block:12px"},"Choose or build a writing system, or import pictures of your glyphs. The lexicon uses the script chosen here."),orthoBlock(l.sample,0,[]));
}
function conlangSummary(){
  const l=conlangData();
  return`## The language\n\n${l.about||""}\n\n- Consonants: ${l.consonants||""}\n- Vowels: ${l.vowels||""}\n- Tone and stress: ${l.tones||""}\n- Syllable structure: ${l.syllable||""}\n\n## Typological profile\n\n`+l.features.map(f=>`- ${f.name}: ${f.value}`).join("\n")+"\n";
}
