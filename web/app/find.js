/* tags for narrowing papers, and the Find papers view */
const APPLIED=tagList(`Neurolinguistics;neurolinguistic|neurolinguistics|EEG|ERP|fMRI|aphasia|neuroimaging
Psycholinguistics;psycholinguistic|psycholinguistics|sentence processing|eye-tracking|self-paced reading
Sociolinguistics;sociolinguistic|sociolinguistics|language variation|language attitudes|code-switching|dialect
Creolistics;creole|creoles|pidgin|pidgins|creolization|creolistics
Areal linguistics;areal|sprachbund|linguistic area|language contact|convergence area
Historical linguistics;historical linguistics|diachronic|sound change|language change|reconstruction
First language acquisition;language acquisition|child language|first language acquisition
Second language acquisition;second language|L2|bilingual|bilingualism
Computational linguistics;computational linguistics|natural language processing|NLP|language model|parsing model
Corpus linguistics;corpus|corpora|treebank
Clinical linguistics;clinical linguistics|aphasia|developmental language disorder|speech disorder
Anthropological linguistics;anthropological|linguistic anthropology|ethnolinguistics
Discourse and pragmatics;discourse|pragmatics|conversation analysis
Language documentation;language documentation|endangered language|fieldwork
Typology;typology|typological|cross-linguistic|crosslinguistic`);
const FAMILIES=tagList(`Indo-European;Indo-European|English|Spanish|French|German|Russian|Hindi|Bengali|Portuguese|Italian|Greek|Persian|Dutch|Polish|Urdu|Irish|Welsh|Armenian|Albanian
Sino-Tibetan;Sino-Tibetan|Mandarin|Cantonese|Chinese|Tibetan|Burmese
Atlantic-Congo (Niger-Congo);Niger-Congo|Atlantic-Congo|Yoruba|Igbo|Wolof|Akan
Bantu;Bantu|Swahili|Kiswahili|Zulu|isiZulu|Xhosa|Shona|Kinyarwanda|Kirundi|Sesotho|Setswana|Tswana|Lingala|Luganda|Chichewa|Chewa|Gikuyu|Kikuyu|Kikongo|Herero|Duala|Basaa|Tsonga|Tshivenda|Ndebele|Makhuwa|Bemba|Sukuma|Kimbundu|Umbundu;Atlantic-Congo (Niger-Congo)
Grassfields Bantu;Grassfields|Grassfield|Bamileke|Ghomala|Ghɔmálá|Fe'fe'|Medumba|Yemba|Ngiemboon|Ngomba|Bamun|Bamum|Shupamem|Babanki|Kejom|Aghem|Limbum|Lamnso|Oku|Kom|Bafut|Mankon|Meta'|Mundani|Babungo;Atlantic-Congo (Niger-Congo)
Mande;Mande|Bambara|Mandinka
Afro-Asiatic;Afro-Asiatic|Afroasiatic|Semitic|Arabic|Hebrew|Amharic|Hausa|Somali|Berber|Cushitic|Chadic
Nilo-Saharan and Nilotic;Nilo-Saharan|Nilotic|Dinka|Luo|Maasai|Kanuri
Austronesian;Austronesian|Tagalog|Indonesian|Malay|Malagasy|Maori|Hawaiian|Samoan|Javanese|Fijian
Austroasiatic;Austroasiatic|Vietnamese|Khmer|Mon-Khmer|Santali
Kra-Dai;Kra-Dai|Tai-Kadai|Thai|Lao|Zhuang
Hmong-Mien;Hmong-Mien|Hmong
Dravidian;Dravidian|Tamil|Telugu|Kannada|Malayalam
Turkic;Turkic|Turkish|Uzbek|Kazakh|Uyghur|Azerbaijani
Mongolic and Tungusic;Mongolic|Mongolian|Tungusic|Manchu|Evenki
Uralic;Uralic|Finnish|Hungarian|Estonian|Saami
Japonic;Japonic|Japanese|Ryukyuan
Koreanic;Koreanic|Korean
Kartvelian;Kartvelian|Georgian
Caucasian (Northeast and Northwest);Nakh-Daghestanian|Northwest Caucasian|Chechen|Avar|Lezgian|Kabardian|Abkhaz
Papuan families;Papuan|Trans-New Guinea
Australian (Pama-Nyungan and others);Pama-Nyungan|Australian language|Australian languages|Warlpiri|Dyirbal
Otomanguean;Otomanguean|Oto-Manguean|Zapotec|Zapotecan|Mixtec|Mixtecan|Triqui|Trique|Chatino|Mazatec|Chinantec|Otomi|Otomí|Mazahua|Matlatzinca|Popoloca|Popolocan|Ixcatec|Chocho|Amuzgo|Cuicatec|Tlapanec|Me'phaa|Chiapanec
Mayan;Mayan|K'iche'|Yucatec|Tzeltal|Mam
Uto-Aztecan;Uto-Aztecan|Nahuatl|Hopi
Algic;Algic|Algonquian|Ojibwe|Cree|Blackfoot
Athabaskan-Eyak-Tlingit;Athabaskan|Athabascan|Navajo|Dene|Tlingit
Eskimo-Aleut;Eskimo-Aleut|Inuit|Inuktitut|Yupik|Greenlandic
Quechuan and Aymaran;Quechua|Quechuan|Aymara
Tupian;Tupian|Guarani|Guaraní
Arawakan;Arawakan|Arawak|Garifuna
Creole or pidgin;creole|creoles|pidgin|Tok Pisin|Papiamentu|Sranan|Kriol
Sign languages;sign language|sign languages|ASL
Isolates;language isolate|Basque|Burushaski|Ainu`);
const REGIONS=tagList(`Sub-Saharan Africa;Sub-Saharan|West Africa|East Africa|Central Africa|Southern Africa|Nigeria|Ghana|Kenya|Tanzania|Senegal|South Africa|Swahili|Yoruba|Igbo|Zulu|Wolof|Bantu|Grassfields|Cameroon|Bamileke
North Africa and Middle East;North Africa|Middle East|Egypt|Morocco|Arabic|Hebrew|Berber|Persian
Europe;Europe|European|Balkans|Scandinavia|English|French|German|Spanish|Italian|Polish|Greek|Finnish|Hungarian|Basque
Caucasus;Caucasus|Caucasian|Georgian
Central and North Asia;Central Asia|Siberia|Mongolian|Uzbek|Kazakh|Evenki
South Asia;South Asia|India|Pakistan|Nepal|Sri Lanka|Hindi|Urdu|Bengali|Tamil|Telugu
East Asia;East Asia|China|Japan|Korea|Mandarin|Cantonese|Japanese|Korean
Mainland Southeast Asia;Mainland Southeast Asia|Thailand|Vietnam|Cambodia|Laos|Myanmar|Thai|Vietnamese|Khmer|Burmese
Island Southeast Asia;Island Southeast Asia|Indonesia|Philippines|Tagalog|Indonesian|Javanese
New Guinea;New Guinea|Papuan|Tok Pisin
Australia;Australia|Australian|Warlpiri
Pacific Islands;Pacific|Polynesia|Melanesia|Micronesia|Samoan|Fijian|Maori|Hawaiian
North America;North America|Navajo|Cree|Ojibwe|Inuktitut|Hopi|Blackfoot
Mesoamerica;Mesoamerica|Mexico|Guatemala|Mayan|Nahuatl|Otomanguean|Oto-Manguean|Zapotec|Mixtec|Triqui|Chatino|Mazatec|Chinantec|Otomi
Caribbean;Caribbean|Haiti|Jamaica|Papiamentu|Haitian
South America;South America|Amazon|Amazonia|Andes|Brazil|Peru|Bolivia|Quechua|Aymara|Guarani`);
const fromText=(p,extra=[])=>[p.title,...list(p.keywords),...list(p.languages),...extra].join(" ; ");
const tagger=(key,defs,extra)=>p=>Array.isArray(p[key])?p[key]:detect(defs,fromText(p,extra(p)));
const FACETS=[
  {key:"subfields",label:"Linguistics field",defs:APPLIED,of:tagger("subfields",APPLIED,p=>[p.methodology])},
  {key:"theory",label:"Linguistic theory",defs:THEORIES,of:theoriesOf},
  {key:"families",label:"Language family",defs:FAMILIES,of:tagger("families",FAMILIES,()=>[])},
  {key:"regions",label:"Geopolitical region",defs:REGIONS,of:tagger("regions",REGIONS,()=>[])},
  {key:"method",label:"Methodology",defs:METHODS,of:methodsOf}];

function parseBibtex(text){
  const out=[];
  for(const m of text.matchAll(/@(\w+)\s*\{[^,]*,([\s\S]*?)\n?\}\s*(?=@|$)/g)){
    const f={};for(const x of m[2].matchAll(/(\w+)\s*=\s*(\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|"[^"]*"|\d+)/g))f[x[1].toLowerCase()]=x[2].replace(/^["{]|["}]$/g,"").replace(/[{}]/g,"").replace(/\\&/g,"&").trim();
    if(f.title)out.push({title:f.title,authors:(f.author||"").split(/\s+and\s+/).join("; "),year:f.year||"",venue:f.journal||f.booktitle||"",volume:f.volume||"",issue:f.number||"",pages:(f.pages||"").replace(/--/g,"-"),publisher:f.publisher||"",doi:f.doi||""});
  }
  return out;
}
const blankPaper={languages:[],keywords:[],hypothesis:"",claim:"",outcome:"",methodology:"",theories:[],grammars:[],statistics:[],features:[],example:false};
async function addPaperRecord(rec,project){
  const same=state.papers.find(p=>(rec.doi&&p.doi===rec.doi)||p.title.toLowerCase()===rec.title.toLowerCase());
  const id=same?same.id:newId();
  if(!same&&!await save("papers",id,{...blankPaper,...rec}))return;
  if(project&&!list(project.paperIds).includes(id)){project.paperIds=[...list(project.paperIds),id];saveSoon();renderHead();renderBib()}
  say(same?(project?"Already in your library; added to this project.":"Already in your library."):(project?"Added to your library and this project.":"Added to your library."));
}
const findState={q:"",from:"",to:"",picks:{}};
function findView(root,project){
  const out=h("div",{}),links=h("div",{class:"row",style:"margin-block:10px"}),remote=h("div",{});
  const q=h("input",{id:"fq",type:"search",placeholder:"Words in the title, author, abstract or notes","aria-label":"Search for papers",style:"width:100%"});q.value=findState.q;
  const facets=FACETS.map(f=>{const sel=h("select",{id:"facet-"+f.key},h("option",{value:""},"Any"),f.defs.map(d=>h("option",{value:d.name},`${d.name} (${state.papers.filter(p=>f.of(p).includes(d.name)).length})`)));sel.value=findState.picks[f.key]||"";sel.onchange=()=>{findState.picks[f.key]=sel.value;update()};return h("label",{},f.label,sel)});
  const year=(k,label)=>{const e=h("input",{id:"year-"+k,inputmode:"numeric",placeholder:label==="Year from"?"e.g. 2015":"e.g. 2026"});e.value=findState[k];e.oninput=()=>{findState[k]=e.value.replace(/\D/g,"").slice(0,4);update()};return h("label",{},label,e)};
  q.oninput=()=>{findState.q=q.value;update()};
  const webQuery=()=>[findState.q,...FACETS.map(f=>findState.picks[f.key]).filter(Boolean).map(v=>`"${v.replace(/\s*\(.*\)$/,"").replace(/ and .*/,"")}"`),Object.values(findState.picks).some(Boolean)||findState.q?"linguistics":""].filter(Boolean).join(" ");
  function update(){
    const words=findState.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits=state.papers.filter(p=>{const hay=JSON.stringify(p).toLowerCase();return words.every(w=>hay.includes(w))&&FACETS.every(f=>!findState.picks[f.key]||f.of(p).includes(findState.picks[f.key]))&&(!findState.from||+p.year>=+findState.from)&&(!findState.to||+p.year<=+findState.to)});
    out.replaceChildren(h("h3",{},`In your library (${hits.length})`),...hits.slice(0,60).map(p=>h("article",{class:"paper"},h("strong",{},p.title),h("div",{class:"mute"},[p.authors,p.year,p.venue].filter(Boolean).join(", ")),
      h("div",{class:"row small",style:"margin-top:6px"},FACETS.flatMap(f=>f.of(p)).map(t=>h("span",{class:"chip mute"},t))),
      h("div",{class:"row small",style:"margin-top:8px"},h("button",{onclick:()=>openReader(p)},"Open PDF and notes"),project?h("button",{disabled:list(project.paperIds).includes(p.id),onclick:e=>{addPaperRecord(p,project);e.target.disabled=true}},list(project.paperIds).includes(p.id)?"In this project":"Add to project"):picker(p)))));
    const url=new URL("https://scholar.google.com/scholar");url.searchParams.set("q",webQuery()||"linguistics");if(findState.from)url.searchParams.set("as_ylo",findState.from);if(findState.to)url.searchParams.set("as_yhi",findState.to);
    links.replaceChildren(h("a",{class:"btn primary",href:url.href,target:"_blank",rel:"noopener"},"Search Google Scholar with these filters ↗"),
      desktop?.childProcess?h("button",{onclick:searchOpenAlex},"Show results here (OpenAlex)"):h("span",{class:"mute"},"In-page web results need the desktop app."));
  }
  async function searchOpenAlex(){
    remote.replaceChildren(h("p",{class:"mute"},"Searching OpenAlex…"));
    try{
      const perm=await desktop.permissions.request(["full-access"]);if(perm["full-access"]!=="granted")throw 0;
      const url=new URL("https://api.openalex.org/works");url.searchParams.set("search",webQuery().replace(/"/g,"")||"linguistics");url.searchParams.set("per-page","20");
      const years=[findState.from&&`from_publication_date:${findState.from}-01-01`,findState.to&&`to_publication_date:${findState.to}-12-31`].filter(Boolean);if(years.length)url.searchParams.set("filter",years.join(","));
      const win=(await desktop.os.platform())==="win32";
      const r=await new Promise((res,rej)=>{const p=desktop.childProcess.spawn(win?"curl.exe":"curl",["-sL","--max-time","30",url.href]);let s="";p.stdout.on("data",c=>s+=c);p.on("error",rej);p.on("close",code=>code===0?res(s):rej(code))});
      const works=JSON.parse(r).results;
      remote.replaceChildren(h("h3",{},`From OpenAlex (${works.length})`),h("p",{class:"mute"},"These come from OpenAlex, not Google Scholar."),...works.map(w=>{
        const loc=w.primary_location||{},rec={title:w.display_name||"Untitled",authors:(w.authorships||[]).map(a=>a.author.display_name).join("; "),year:String(w.publication_year||""),venue:loc.source?.display_name||"",volume:w.biblio?.volume||"",issue:w.biblio?.issue||"",pages:[w.biblio?.first_page,w.biblio?.last_page].filter(Boolean).join("-"),publisher:"",doi:(w.doi||"").replace("https://doi.org/",""),keywords:(w.keywords||[]).map(k=>k.display_name)};
        const link=w.doi||loc.landing_page_url;
        return h("article",{class:"paper"},h("strong",{},rec.title),h("div",{class:"mute"},[rec.authors.slice(0,160),rec.year,rec.venue].filter(Boolean).join(", ")),
          h("div",{class:"row small",style:"margin-top:8px"},h("button",{onclick:e=>{addPaperRecord(rec,project);e.target.disabled=true}},project?"Add to project":"Add to library"),/^https:\/\//.test(link||"")?h("a",{href:link,target:"_blank",rel:"noopener"},"View ↗"):null));
      }));
    }catch{remote.replaceChildren(h("p",{},h("span",{class:"flag"},"The OpenAlex search did not work. Check the permission and your connection.")))}
  }
  const bib=h("textarea",{id:"bibin",rows:4,placeholder:"@article{…}","aria-label":"BibTeX to import"});
  const imp=h("details",{},h("summary",{},"Bring a result back from Google Scholar"),h("p",{class:"mute"},"In Scholar choose Cite, then BibTeX, and paste it here."),bib,h("button",{onclick:async()=>{const recs=parseBibtex(bib.value);if(!recs.length)return say("No BibTeX entry with a title was found.");for(const r of recs)await addPaperRecord(r,project);bib.value="";update()}},project?"Add to project":"Add to library"));
  root.replaceChildren(h("section",{class:"group",style:"margin-top:12px"},q,h("div",{class:"grid"},facets,year("from","Year from"),year("to","Year to")),links,imp,remote,out));
  update();
}
