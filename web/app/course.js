/* courses: a project with a syllabus and a fourteen-week plan */
const WEEKS=14;
const TYPOLOGY_OUTLINE=[
["What is linguistic typology?","Describe what typology compares and why","Compare one sentence across five languages"],
["Sampling, families and databases","Build a balanced language sample; use WALS, APiCS and Glottolog","Draw a 20-language sample and justify it"],
["Speech sounds and inventories","Read an IPA chart; compare consonant and vowel inventories","Chart the inventory of one language"],
["Tone and prosody","Distinguish tone, stress and intonation","Transcribe tonal minimal pairs"],
["Syllables and sound patterns","Compare syllable structures and processes such as harmony","Problem set on syllabification"],
["Morphological typology","Apply fusion, synthesis and exponence","Gloss a short text with the Leipzig rules"],
["Nominal categories","Compare number, gender, noun class and case","Noun class problem set"],
["Verbal categories","Compare tense, aspect, mood and evidentiality","Midterm: proposal for a language sketch"],
["Word order","State and test word order correlations","Test one correlation in WALS"],
["Alignment and argument marking","Identify accusative, ergative and other alignments","Alignment problem set"],
["Clause types","Compare negation, questions and relative clauses","Elicitation plan for one construction"],
["Meaning across languages","Compare semantic domains such as space and colour","Short response on a reading"],
["Contact, areas and creoles","Separate inherited from borrowed similarity","Compare two APiCS languages"],
["Language sketches and review","Present a typological sketch and respond to questions","Final sketch due"]];
function courseData(){
  const c=nb.course||(nb.course={});
  c.weeks||=[];
  while(c.weeks.length<WEEKS)c.weeks.push({title:"",goals:"",readings:[],other:"",activities:"",assignment:""});
  return c;
}
const courseField=(obj,key,label,id,rowsN=1,hint="")=>{const e=h(rowsN>1?"textarea":"input",{id,rows:rowsN>1?rowsN:null,placeholder:hint,style:"width:100%"});e.value=obj[key]||"";e.oninput=()=>{obj[key]=e.value;saveSoon()};return h("label",{style:"display:block;margin-top:8px"},label,e)};
const weekPapers=w=>list(w.readings).map(id=>state.papers.find(p=>p.id===id)).filter(Boolean);
const weekReading=p=>`${p.authors||"Unknown author"} (${p.year||"n.d."}). ${p.title}.${p.venue?" "+p.venue+".":""}`;
function syllabusMarkdown(){
  const c=courseData(),part=(h2,t)=>t?`## ${h2}\n\n${t}\n\n`:"";
  return`# ${nb.name}\n\n${[c.code,c.term,c.instructor&&"Instructor: "+c.instructor,c.meets].filter(Boolean).join("  \n")}\n\n`+part("Course description",c.description)+part("Learning outcomes",c.objectives)+part("Assessment",c.grading)+part("Policies",c.policies)+"## Schedule\n\n"+
    c.weeks.map((w,i)=>`### Week ${i+1}: ${w.title||"To be decided"}\n\n`+(w.goals?`Goals: ${w.goals}\n\n`:"")+((weekPapers(w).length||w.other)?"Readings:\n\n"+[...weekPapers(w).map(weekReading),...(w.other||"").split("\n").filter(Boolean)].map(x=>"- "+x).join("\n")+"\n\n":"")+(w.activities?`In class: ${w.activities}\n\n`:"")+(w.assignment?`Assignment: ${w.assignment}\n\n`:"")).join("");
}
function syllabusElement(){
  const box=h("div",{});
  for(const line of syllabusMarkdown().split("\n")){
    const m=line.match(/^(#{1,3}) (.*)/);
    if(m)box.append(h("h"+m[1].length,{},m[2]));
    else if(line.startsWith("- ")){if(box.lastChild?.nodeName!=="UL")box.append(h("ul",{}));box.lastChild.append(h("li",{},line.slice(2)))}
    else if(line.trim())box.append(h("p",{},line.trim()));
  }
  return box;
}
function syllabusTab(root){
  const c=courseData(),f=(k,l,r,hint)=>courseField(c,k,l,"cs-"+k,r,hint);
  root.replaceChildren(
    f("code","Course number",1,"LING 310"),f("term","Term",1,"Spring 2027"),f("instructor","Instructor"),f("meets","Meeting times and room"),
    f("description","Course description",4),f("objectives","Learning outcomes",4),f("grading","Assessment and grading",3),f("policies","Policies",3),
    h("div",{class:"row",style:"margin-top:12px"},
      h("button",{class:"primary",onclick:()=>saveFile(safeName(nb.name)+" syllabus.docx",docxBlob(syllabusElement()))},"Export syllabus (.docx)"),
      h("button",{onclick:()=>saveFile(safeName(nb.name)+" syllabus.md",syllabusMarkdown())},"Export .md")));
}
async function weekSlides(i){
  const c=courseData(),w=c.weeks[i];
  const x={id:newId(),projectId:nb.id,kind:"deck",name:`Week ${i+1}: ${w.title||"slides"}`,slides:[
    {title:w.title||`Week ${i+1}`,body:nb.name,notes:"",layout:"title"},
    {title:"Today's goals",body:w.goals||"",notes:""},
    {title:"Readings",body:[...weekPapers(w).map(weekReading),w.other].filter(Boolean).join("\n"),notes:""},
    {title:"Activity",body:w.activities||"",notes:""},
    {title:"For next time",body:w.assignment||"",notes:""}]};
  if(!db)state.files.push(x);await writeFileDoc(x);if(!state.files.some(y=>y.id===x.id))state.files.push(x);
  openFiles[nb.id+"deck"]=JSON.parse(JSON.stringify(x));setProjectView("slides");
}
async function draftWeeks(btn,root){
  const c=courseData(),project=nb,empty=c.weeks.map((w,i)=>w.title?0:i+1).filter(Boolean);
  if(!empty.length)return say("Every week already has a topic. Clear one to have it drafted.");
  btn.disabled=true;btn.textContent="Drafting…";
  try{
    const out=await sample.json(`Draft weeks of a ${WEEKS}-week university linguistics course. Reply with JSON only: an array of {"week":number,"title":string,"goals":string,"activities":string,"assignment":string}, one for each of weeks ${empty.join(", ")}. Do not invent readings.\n\nCourse: ${project.name}\nDescription: ${c.description||""}\nOutcomes: ${c.objectives||""}\nTopics already set: ${c.weeks.map((w,i)=>w.title?`${i+1}. ${w.title}`:"").filter(Boolean).join("; ")||"none"}`);
    if(nb!==project)return;
    for(const d of Array.isArray(out)?out:[]){const w=c.weeks[d.week-1];if(w&&empty.includes(d.week))for(const k of["title","goals","activities","assignment"])w[k]=String(d[k]||"")}
    saveSoon();weeksTab(root);say("Drafted. Check every week before using it.");
  }catch(e){btn.disabled=false;btn.textContent="Draft empty weeks with Claude";say("The draft did not arrive. Try again in a moment.")}
}
const openWeeks=new Set();
function weeksTab(root){
  const c=courseData();
  const fill=h("button",{onclick:()=>{c.weeks.forEach((w,i)=>{if(!w.title){const[t,g,a]=TYPOLOGY_OUTLINE[i];w.title=t;w.goals||=g;w.assignment||=a}});saveSoon();weeksTab(root)}},"Fill empty weeks with a typology outline");
  const draft=sample?h("button",{onclick:()=>draftWeeks(draft,root)},"Draft empty weeks with Claude"):null;
  root.replaceChildren(h("div",{class:"row",style:"margin-block:12px"},fill,draft),
    ...c.weeks.map((w,i)=>{
      const key=nb.id+":"+i,head=h("summary",{},`Week ${i+1}${w.title?": "+w.title:""}`),body=h("div",{}),box=h("details",{class:"paper week",open:openWeeks.has(key),ontoggle:e=>e.target.open?openWeeks.add(key):openWeeks.delete(key)},head,body);
      const f=(k,l,r,hint)=>courseField(w,k,l,`wk-${i}-${k}`,r,hint);
      const title=f("title","Topic");title.querySelector("input").addEventListener("input",()=>head.textContent=`Week ${i+1}${w.title?": "+w.title:""}`);
      const chosen=h("div",{});
      const drawReadings=()=>{
        const add=h("select",{id:`wk-${i}-add`,"aria-label":`Add a reading to week ${i+1}`},h("option",{value:""},state.papers.length?"Add a reading from your library…":"Your library is empty"),state.papers.filter(p=>!list(w.readings).includes(p.id)).map(p=>h("option",{value:p.id},p.title)));
        add.onchange=()=>{if(!add.value)return;w.readings=[...list(w.readings),add.value];if(!list(nb.paperIds).includes(add.value))nb.paperIds=[...list(nb.paperIds),add.value];add.blur();saveSoon();renderHead();drawReadings()};
        chosen.replaceChildren(...weekPapers(w).map(p=>h("div",{class:"row between",style:"border-bottom:1px solid var(--line);padding-block:4px"},h("button",{class:"link",onclick:()=>showPaper(p)},weekReading(p)),h("button",{"aria-label":"Remove reading",onclick:()=>{w.readings=w.readings.filter(x=>x!==p.id);saveSoon();drawReadings()}},"×"))),h("div",{style:"margin-top:6px"},add));
      };
      drawReadings();
      body.append(title,f("goals","Goals",2),h("div",{style:"margin-top:8px"},"Readings",chosen),f("other","Other readings, one per line",2),f("activities","In class",2),f("assignment","Assignment",2),h("div",{class:"row",style:"margin-top:8px"},h("button",{onclick:()=>weekSlides(i)},"Make slides for this week")));
      return box;
    }));
}
