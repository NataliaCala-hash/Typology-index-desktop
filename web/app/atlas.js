/* pages for languages and language families: data from WALS, APiCS and Glottolog */
let atlas=null,atlasLoading=null;
const getJson=u=>fetch(u).then(r=>{if(!r.ok)throw 0;return r.json()});
const loadAtlas=()=>atlasLoading||=Promise.all([getJson("app/langs.json"),getJson("app/atlas.json")]).then(([l,a])=>{
  const kids=l.nodes.map(()=>[]),byCode=new Map();
  l.nodes.forEach((n,i)=>{byCode.set(n[0],i);if(n[2]>=0)kids[n[2]].push(i)});
  return atlas={...a,areas:l.areas,nodes:l.nodes,kids,byCode};
}).catch(()=>{atlasLoading=null;return null});
const fold=s=>s.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
// WALS features summarised first in a sketch
const KEY_FEATURES=["1A","2A","13A","12A","20A","22A","26A","30A","37A","49A","51A","69A","70A","78A","81A","85A","86A","87A","98A","112A","116A"];
const FEATURE_AREAS=["Phonology","Morphology","Nominal categories","Nominal syntax","Nominal syntax","Verbal categories","Word order","Argument marking","Simple clauses","Negation, questions, and focusing","Clausal syntax","Complex sentences","Lexicon","Sociolinguistic","Sign languages","Other"];
const nodeName=i=>atlas.nodes[i][1];
const ancestors=i=>{const out=[];for(let p=atlas.nodes[i][2];p>=0;p=atlas.nodes[p][2])out.unshift(p);return out};
const memberCache=new Map();
function members(i){
  let m=memberCache.get(i);
  if(!m){m=atlas.nodes[i][3]?[i]:[];for(const k of atlas.kids[i])m=m.concat(members(k));memberCache.set(i,m)}
  return m;
}
const richness=i=>{const c=atlas.nodes[i][0];return(atlas.wals[c]?.length||0)+(atlas.apics[c]||[]).reduce((s,a)=>s+a[2].length,0)};
const nodeButton=(i,label)=>h("button",{class:"link inline",onclick:()=>openTerm({type:atlas.nodes[i][3]?"lang":"family",id:atlas.nodes[i][0]})},label||nodeName(i));
const ext=(label,url,primary)=>h("a",{class:primary?"btn primary":"btn",href:url,target:"_blank",rel:"noopener"},label+" ↗");
const valueNames=(f,nums)=>[].concat(nums).map(n=>atlas.features[f][4][n]||n).join("; ");
async function openLanguageNamed(name){
  if(!await loadAtlas())return say("The language data could not be loaded.");
  const want=fold(name),i=atlas.nodes.findIndex(n=>n[3]&&fold(n[1])===want);
  if(i>=0)return openTerm({type:"lang",id:atlas.nodes[i][0]});
  termState.page=null;termState.group="Languages";termState.q=name;setSection("terms");
}
const credit=()=>h("p",{class:"mute small",style:"margin-top:16px"},"Sources: Glottolog (Hammarström and others), WALS Online (Dryer and Haspelmath, eds.) and APiCS Online (Michaelis and others, eds.), from their published CLDF datasets under Creative Commons Attribution licences.");
/* feature/value pairs of one language, grouped by area */
function featureTables(pairs){
  const groups=new Map();
  for(const[f,nums]of pairs){const area=atlas.features[f][3];if(!groups.has(area))groups.set(area,[]);groups.get(area).push([f,nums])}
  return[...groups].sort((a,b)=>FEATURE_AREAS.indexOf(a[0])-FEATURE_AREAS.indexOf(b[0])).map(([area,rowsOf])=>h("details",{},h("summary",{},`${area} (${rowsOf.length})`),h("div",{class:"scroll"},h("table",{},rowsOf.map(([f,nums])=>h("tr",{},h("td",{},atlas.features[f][2]),h("td",{},valueNames(f,nums))))))));
}
function languagePage(root,code){
  const i=atlas.byCode.get(code);if(i===undefined)return put(root,h("p",{class:"mute"},"That language was not found."));
  const n=atlas.nodes[i],[,name,parent,,iso,area,lat,lon]=n,line=ancestors(i),wals=atlas.wals[code]||[],apics=atlas.apics[code]||[];
  const family=line.length?line[0]:-1,attr=(k,v)=>v?[h("dt",{},k),h("dd",{},v)]:[];
  put(root,h("h2",{},name),h("div",{class:"mute"},apics.length?"Language (pidgin or creole atlas entry)":"Language"),
    h("div",{class:"row",style:"margin-block:10px"},ext("Wikipedia",iso?"https://en.wikipedia.org/wiki/ISO_639:"+iso:wikiSearch(name+" language"),true),
      code.startsWith("apics-")?null:ext("Glottolog","https://glottolog.org/resource/languoid/id/"+code),
      ...(atlas.walsIds[code]||[]).slice(0,3).map(w=>ext("WALS "+w,"https://wals.info/languoid/lect/wals_code_"+w)),
      ...apics.map(a=>ext("APiCS","https://apics-online.info/contributions/"+a[0]))),
    h("dl",{},attr("Family",family>=0?nodeButton(family):"Isolate (no known relatives)"),attr("Branch",parent>=0?nodeButton(parent):""),attr("ISO 639-3",iso),attr("Glottocode",code.startsWith("apics-")?"":code),attr("Macro-area",atlas.areas[area]),attr("Location",lat!==undefined?`${Math.abs(lat)}° ${lat<0?"S":"N"}, ${Math.abs(lon)}° ${lon<0?"W":"E"}`:"")));
  // the sketch
  const keyed=KEY_FEATURES.map(id=>wals.find(([f])=>atlas.features[f][0]===0&&atlas.features[f][1]===id)).filter(Boolean);
  put(root,h("h3",{style:"margin-top:14px"},"Typological sketch"),
    h("p",{},`${name} is ${family>=0?`a language of the ${nodeName(family)} family${parent!==family?`, in its ${nodeName(parent)} branch`:""}`:"a language with no known relatives"}${atlas.areas[area]?`. It is recorded in the ${atlas.areas[area]} macro-area`:""}.`));
  if(keyed.length)put(root,...[...new Set(keyed.map(([f])=>atlas.features[f][3]))].map(a=>h("p",{},h("strong",{},a+". "),keyed.filter(([f])=>atlas.features[f][3]===a).map(([f,v])=>`${atlas.features[f][2]}: ${valueNames(f,v)}.`).join(" "))));
  if(!wals.length&&!apics.length){
    const near=(parent>=0?members(parent):[]).filter(k=>k!==i&&richness(k)).sort((a,b)=>richness(b)-richness(a)).slice(0,6);
    put(root,h("p",{class:"mute"},"WALS and APiCS record no features for this language."),near.length?h("p",{},"Relatives with recorded features: ",near.flatMap(k=>[nodeButton(k),", "]).slice(0,-1)):null);
  }
  if(wals.length)put(root,h("h3",{},`All WALS features (${wals.length})`),...featureTables(wals));
  for(const[,label,pairs]of apics)put(root,h("h3",{style:"margin-top:12px"},`APiCS: ${label} (${pairs.length})`),...featureTables(pairs));
  const own=rows().filter(r=>fold(r.language)===fold(name));
  if(own.length)put(root,h("h3",{style:"margin-top:12px"},"From your library"),h("div",{class:"scroll"},h("table",{},own.map(r=>h("tr",{},h("td",{},r.feature),h("td",{},r.value),h("td",{},h("button",{class:"link inline",onclick:()=>showPaper(r.paper)},r.paper.title)))))));
  // genealogy: the line of descent, with sisters at the last step
  const tree=(depth)=>depth<line.length?h("ul",{class:"gtree"},h("li",{},nodeButton(line[depth]),tree(depth+1)))
    :h("ul",{class:"gtree"},(parent>=0?atlas.kids[parent]:[i]).slice(0,60).map(k=>h("li",{},k===i?h("strong",{"aria-current":"true"},name):nodeButton(k))),parent>=0&&atlas.kids[parent].length>60?h("li",{class:"mute"},`and ${atlas.kids[parent].length-60} more`):null);
  put(root,h("h3",{style:"margin-top:14px"},"Genealogical tree"),tree(0),credit());
}
/* a collapsible tree that fills in each branch when it is opened */
function branch(i,depth){
  const n=atlas.nodes[i];
  if(n[3])return h("li",{},nodeButton(i));
  const inner=h("ul",{class:"gtree"}),box=h("details",{},h("summary",{},`${n[1]} (${members(i).length})`),inner);
  const fill=()=>{if(!inner.childNodes.length)inner.append(h("li",{class:"mute"},nodeButton(i,"Open the page for "+n[1])),...atlas.kids[i].map(k=>branch(k,depth+1)))};
  box.addEventListener("toggle",()=>{if(box.open)fill()});
  if(depth<1){box.open=true;fill()}
  return h("li",{},box);
}
function distribution(langs,f){
  const counts=new Map();let recorded=0;
  for(const k of langs){
    const c=atlas.nodes[k][0],hit=(atlas.wals[c]||[]).find(p=>p[0]===f);
    if(hit){recorded++;const v=valueNames(f,hit[1]);counts.set(v,(counts.get(v)||0)+1)}
  }
  return{recorded,values:[...counts].sort((a,b)=>b[1]-a[1])};
}
function familyPage(root,code){
  const i=atlas.byCode.get(code);if(i===undefined)return put(root,h("p",{class:"mute"},"That family was not found."));
  const n=atlas.nodes[i],name=n[1],line=ancestors(i),langs=members(i),grouping=n[6]==="grouping"||line.some(a=>atlas.nodes[a][6]==="grouping");
  const areas=[...new Set(langs.map(k=>atlas.areas[atlas.nodes[k][5]]).filter(Boolean))],isTop=n[2]<0;
  put(root,line.length?h("nav",{class:"trail","aria-label":"Higher groups"},line.flatMap(a=>[nodeButton(a),"  ›  "]),h("strong",{},name)):null,
    h("h2",{},name),h("div",{class:"mute"},grouping?"Grouping used for cataloguing, not a proven family":isTop?"Language family":"Branch of "+nodeName(line[0])),
    h("div",{class:"row",style:"margin-block:10px"},ext("Wikipedia",wikiSearch(name+" languages"),true),code.startsWith("apics-")?null:ext("Glottolog","https://glottolog.org/resource/languoid/id/"+code)),
    h("h3",{},"Typological sketch"),
    h("p",{},`${name} has ${langs.length} language${langs.length===1?"":"s"} in Glottolog${areas.length?`, recorded in ${areas.join(", ")}`:""}. Its main branches are ${atlas.kids[i].slice(0,12).map(nodeName).join(", ")}${atlas.kids[i].length>12?" and others":""}.`));
  const rowsOf=KEY_FEATURES.map(id=>atlas.features.findIndex(f=>f[0]===0&&f[1]===id)).map(f=>[f,distribution(langs,f)]).filter(([,d])=>d.recorded);
  if(rowsOf.length)put(root,h("p",{class:"mute"},"How the values WALS records are distributed among member languages. Coverage is uneven, so read the counts and not only the leading value."),
    h("div",{class:"scroll"},h("table",{},h("tr",{},["Feature","Values (number of languages)","Recorded"].map(x=>h("th",{},x))),rowsOf.map(([f,d])=>h("tr",{},h("td",{},atlas.features[f][2]),h("td",{},d.values.map(([v,c])=>`${v} (${c})`).join("; ")),h("td",{style:"white-space:nowrap"},`${d.recorded} of ${langs.length}`))))));
  else put(root,h("p",{class:"mute"},"WALS records none of the main features for these languages."));
  const described=langs.filter(richness).sort((a,b)=>richness(b)-richness(a)).slice(0,12);
  if(described.length)put(root,h("p",{},"Best described members: ",described.flatMap(k=>[nodeButton(k),", "]).slice(0,-1)));
  put(root,h("h3",{style:"margin-top:14px"},"Genealogical tree"),h("ul",{class:"gtree"},branch(i,0)),credit());
}
/* the lists inside the Terms section */
function atlasRows(group,need){
  const q=fold(need),lang=group==="Languages";
  const hits=[];
  atlas.nodes.forEach((n,i)=>{
    if(!!n[3]!==lang)return;
    if(q){if(!fold(n[1]).includes(q)&&n[4]!==q&&n[0]!==q)return}
    else if(!lang&&n[2]>=0)return;
    hits.push(i);
  });
  const score=i=>lang?richness(i):members(i).length,starts=i=>q&&fold(nodeName(i)).startsWith(q)?1:0;
  return hits.sort((a,b)=>starts(b)-starts(a)||score(b)-score(a)).slice(0,300).map(i=>{
    const n=atlas.nodes[i],top=ancestors(i)[0];
    return h("button",{class:"vterm",onclick:()=>openTerm({type:lang?"lang":"family",id:n[0]})},h("strong",{},n[1]),n[4]?h("code",{},n[4]):null,h("span",{class:"mute"},lang?(top===undefined?"isolate":nodeName(top)):`${members(i).length} languages${top===undefined?"":", in "+nodeName(top)}`));
  });
}
const PINNED=[["Otomanguean","Otomanguean"],["Bantu","Narrow Bantu"],["Grassfields Bantu","Wide Grassfields"]];
function pinnedFamilies(){
  return h("div",{class:"row small",style:"margin-bottom:8px"},PINNED.map(([label,real])=>{const i=atlas.nodes.findIndex(n=>!n[3]&&n[1]===real);return i<0?null:h("button",{onclick:()=>openTerm({type:"family",id:atlas.nodes[i][0]})},label)}));
}
