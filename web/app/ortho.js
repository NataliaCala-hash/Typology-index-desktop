/* orthography blocks: configurable keys, combinations and sequences that type another writing system */
state.scripts=[];
const pairs=s=>s.split(" ").map(p=>{const i=p.indexOf("=",p[0]==="="?1:0);return{in:p.slice(0,i),out:p.slice(i+1)}});
const PRESETS=[
  {id:"greek",name:"Greek",builtin:true,rows:pairs("a=α b=β g=γ d=δ e=ε z=ζ h=η th=θ i=ι k=κ l=λ m=μ n=ν x=ξ o=ο p=π r=ρ s=σ t=τ u=υ f=φ ch=χ ps=ψ w=ω A=Α B=Β G=Γ D=Δ E=Ε Z=Ζ H=Η TH=Θ Th=Θ I=Ι K=Κ L=Λ M=Μ N=Ν X=Ξ O=Ο P=Π R=Ρ S=Σ T=Τ U=Υ F=Φ CH=Χ Ch=Χ PS=Ψ Ps=Ψ W=Ω Alt+S=ς")},
  {id:"cyrillic",name:"Cyrillic (Russian)",builtin:true,rows:pairs("a=а b=б v=в g=г d=д e=е yo=ё zh=ж z=з i=и j=й k=к l=л m=м n=н o=о p=п r=р s=с t=т u=у f=ф kh=х x=х ts=ц c=ц ch=ч sh=ш shch=щ ''=ъ y=ы '=ь eh=э yu=ю ya=я A=А B=Б V=В G=Г D=Д E=Е Yo=Ё Zh=Ж Z=З I=И J=Й K=К L=Л M=М N=Н O=О P=П R=Р S=С T=Т U=У F=Ф Kh=Х Ts=Ц Ch=Ч Sh=Ш Shch=Щ Y=Ы Eh=Э Yu=Ю Ya=Я")},
  {id:"hiragana",name:"Japanese hiragana",builtin:true,rows:pairs("a=あ i=い u=う e=え o=お ka=か ki=き ku=く ke=け ko=こ ga=が gi=ぎ gu=ぐ ge=げ go=ご sa=さ shi=し su=す se=せ so=そ za=ざ ji=じ zu=ず ze=ぜ zo=ぞ ta=た chi=ち tsu=つ te=て to=と da=だ de=で do=ど na=な ni=に nu=ぬ ne=ね no=の ha=は hi=ひ fu=ふ he=へ ho=ほ ba=ば bi=び bu=ぶ be=べ bo=ぼ pa=ぱ pi=ぴ pu=ぷ pe=ぺ po=ぽ ma=ま mi=み mu=む me=め mo=も ya=や yu=ゆ yo=よ ra=ら ri=り ru=る re=れ ro=ろ wa=わ wo=を n'=ん nn=ん nna=んな nni=んに nnu=んぬ nne=んね nno=んの kya=きゃ kyu=きゅ kyo=きょ sha=しゃ shu=しゅ sho=しょ cha=ちゃ chu=ちゅ cho=ちょ .=。 ,=、")},
  {id:"ipa-xsampa",name:"IPA (X-SAMPA keys)",builtin:true,rows:pairs("A=ɑ E=ɛ I=ɪ O=ɔ U=ʊ @=ə {=æ V=ʌ Q=ɒ 2=ø 9=œ T=θ D=ð S=ʃ Z=ʒ N=ŋ J=ɲ R=ʁ G=ɣ X=χ ?=ʔ :=ː \"=ˈ %=ˌ 4=ɾ B=β C=ç L=ʎ H=ɥ M=ɯ P=ʋ r\\=ɹ t`=ʈ d`=ɖ n`=ɳ s`=ʂ z`=ʐ l`=ɭ _h=ʰ _w=ʷ _j=ʲ")},
  {id:"latin",name:"Latin letters (no conversion)",builtin:true,rows:[]}];
const allScripts=()=>[...PRESETS,...[...state.scripts].sort((a,b)=>a.name.localeCompare(b.name))];
const scriptById=id=>allScripts().find(s=>s.id===id)||PRESETS[0];
const CHORD=/^((Ctrl|Alt|Shift|Meta)\+)+.+$/;
const chordOf=e=>{const k=e.code.startsWith("Key")?e.code.slice(3):e.code.startsWith("Digit")?e.code.slice(5):e.key.length===1?e.key.toUpperCase():e.key;return[e.ctrlKey&&"Ctrl",e.altKey&&"Alt",e.shiftKey&&"Shift",e.metaKey&&"Meta",k].filter(Boolean).join("+")};
function compile(script){
  const seq=new Map(),chords=new Map();let longest=1;
  for(const r of script.rows){if(!r.in||!r.out)continue;if(CHORD.test(r.in))chords.set(r.in,r.out);else{seq.set(r.in,r.out);longest=Math.max(longest,r.in.length)}}
  return{seq,chords,longest};
}
/* longest match from the left; unmapped characters pass through */
function transliterate(raw,c){
  let out="";
  for(let i=0;i<raw.length;){
    let n=Math.min(c.longest,raw.length-i);
    for(;n>0;n--)if(c.seq.has(raw.substr(i,n)))break;
    if(n){out+=c.seq.get(raw.substr(i,n));i+=n}else out+=raw[i++];
  }
  return out;
}
/* live typing: keeps the raw keys of the current run so that "s" can still become "sh" */
function attachKeyboard(ta,getScript,isOn){
  let run=null;
  const replace=(from,to,text)=>{ta.setRangeText(text,from,to,"end");ta.dispatchEvent(new Event("input",{bubbles:true}))};
  ta.addEventListener("keydown",e=>{
    if(!isOn()||e.isComposing)return;
    const c=compile(getScript());
    if(e.ctrlKey||e.metaKey||e.altKey||(e.shiftKey&&e.key.length>1)){
      if(["Control","Alt","Shift","Meta"].includes(e.key))return;
      const out=c.chords.get(chordOf(e));
      if(out){e.preventDefault();e.stopPropagation();run=null;replace(ta.selectionStart,ta.selectionEnd,out)}
      return;
    }
    const at=ta.selectionStart,live=run&&run.end===at&&ta.selectionEnd===at&&ta.value.slice(run.start,at)===run.out;
    if(e.key==="Backspace"&&live&&run.raw.length){e.preventDefault();run.raw=run.raw.slice(0,-1);const out=transliterate(run.raw,c);replace(run.start,at,out);run={start:run.start,end:run.start+out.length,out,raw:run.raw};return}
    if(e.key.length!==1){run=null;return}
    e.preventDefault();
    const start=live?run.start:at,raw=(live&&run.raw.length<40?run.raw:"")+e.key,from=live&&run.raw.length<40?run.start:at,out=transliterate(raw,c);
    replace(from,ta.selectionEnd,out);
    run={start:from,end:from+out.length,out,raw};
    if(/\s/.test(e.key))run=null;
  });
  ta.addEventListener("mousedown",()=>run=null);
}
async function saveScript(s){
  const{id,builtin,...body}=s,copy=JSON.parse(JSON.stringify(body));
  if(new TextEncoder().encode(JSON.stringify(copy)).length>250000){say("This script has too many or too detailed glyphs to store (250 KB). Split it into two scripts.");return false}
  const i=state.scripts.findIndex(x=>x.id===id);i<0?state.scripts.push({id,...copy}):state.scripts[i]={id,...copy};
  return save("scripts",id,copy,true);
}
/* glyphs get code points in the Private Use Area, unique across all scripts */
const nextCodePoint=()=>Math.max(0xE000-1,...state.scripts.flatMap(s=>(s.glyphs||[]).map(g=>g.cp)))+1;
function mappingEditor(script,changed){
  const box=h("div",{}),isBuilt=script.builtin;
  const draw=()=>{
    box.replaceChildren(
      h("p",{class:"mute"},isBuilt?"Built-in layouts cannot be edited. Copy this one to change it.":"Keys may be one character, a sequence such as sh, or a shortcut such as Alt+Shift+K. Press “Record” and then the shortcut."),
      h("div",{class:"scroll mapscroll"},h("table",{},h("tr",{},["You type","You get",""].map(x=>h("th",{},x))),script.rows.map((r,i)=>{
        if(isBuilt)return h("tr",{},h("td",{},h("code",{},r.in)),h("td",{class:"glyphcell"},r.out),h("td",{}));
        const a=h("input",{id:`map-in-${i}`,"aria-label":"Keys",size:12}),b=h("input",{id:`map-out-${i}`,"aria-label":"Output",class:"glyphcell",size:8});a.value=r.in;b.value=r.out;
        a.oninput=()=>{r.in=a.value;changed()};b.oninput=()=>{r.out=b.value;changed()};
        const rec=h("button",{type:"button",onclick:()=>{rec.textContent="Press keys…";rec.onkeydown=e=>{if(["Control","Alt","Shift","Meta"].includes(e.key))return;e.preventDefault();e.stopPropagation();if(e.key!=="Escape"){const chord=chordOf(e);r.in=chord;a.value=chord;changed()}rec.textContent="Record";rec.onkeydown=null};rec.focus()}},"Record");
        return h("tr",{},h("td",{},a," ",rec),h("td",{},b),h("td",{},h("button",{type:"button","aria-label":"Remove key",onclick:()=>{script.rows.splice(i,1);changed();draw()}},"×")));
      }))),
      isBuilt?null:h("button",{type:"button",onclick:()=>{script.rows.push({in:"",out:""});draw()}},"Add a key"));
  };
  draw();return box;
}
function orthoBlock(b,i,controls){
  b.script||="greek";
  let on=true,mapOpen=false;
  const box=h("div",{class:"block paper"});
  const draw=()=>{
    const script=scriptById(b.script);
    const sel=h("select",{id:"script-"+b.id,"aria-label":"Writing system"},allScripts().map(s=>h("option",{value:s.id},s.name)));sel.value=script.id;
    sel.onchange=()=>{b.script=sel.value;b.dir=scriptById(b.script).dir||"ltr";saveSoon();draw()};
    const toggle=h("button",{type:"button","aria-pressed":String(on),onclick:()=>{on=!on;draw();box.querySelector("textarea").focus()}},on?"Typing: "+script.name:"Typing: plain keyboard");
    const ta=h("textarea",{id:"src-"+b.id,class:"orthotext","data-type":"ortho",rows:4,dir:b.dir||script.dir||"ltr",spellcheck:"false",placeholder:"Type here. Keys are converted as you go.","aria-label":"Orthography text"});ta.value=b.src;
    ta.oninput=()=>{b.src=ta.value;grow(ta);saveSoon()};
    attachKeyboard(ta,()=>scriptById(b.script),()=>on);
    const edit=async()=>{
      const own={id:newId(),name:script.name+" (mine)",rows:JSON.parse(JSON.stringify(script.rows)),dir:script.dir||"ltr"};
      if(await saveScript(own)){b.script=own.id;saveSoon();mapOpen=true;draw()}
    };
    const fresh=async()=>{const own={id:newId(),name:"New script "+(state.scripts.length+1),rows:[{in:"",out:""}],dir:"ltr"};if(await saveScript(own)){b.script=own.id;saveSoon();mapOpen=true;draw()}};
    let t=0;const changed=()=>{clearTimeout(t);t=setTimeout(()=>saveScript(script),600)};
    const details=h("details",{open:mapOpen,ontoggle:e=>mapOpen=e.target.open},h("summary",{},"Keys and shortcuts"));
    if(!script.builtin){
      const name=h("input",{id:"sname-"+b.id,"aria-label":"Script name"});name.value=script.name;name.onchange=()=>{script.name=name.value.trim()||"Untitled script";saveScript(script).then(draw)};
      const dir=h("select",{id:"sdir-"+b.id,"aria-label":"Writing direction"},h("option",{value:"ltr"},"Left to right"),h("option",{value:"rtl"},"Right to left"));dir.value=script.dir||"ltr";dir.onchange=()=>{script.dir=b.dir=dir.value;saveScript(script);saveSoon();draw()};
      const del=h("button",{type:"button",onclick:async()=>{if(!del.dataset.sure){del.dataset.sure=1;del.textContent="Confirm: delete script and its glyphs";return}state.scripts=state.scripts.filter(s=>s.id!==script.id);await remove("scripts",script.id);b.script="greek";saveSoon();draw()}},"Delete script");
      details.append(h("div",{class:"row",style:"margin-block:8px"},name,dir,del));
    }
    details.append(mappingEditor(script,changed),h("div",{class:"row small",style:"margin-top:6px"},h("button",{type:"button",onclick:()=>saveFile(safeName(script.name)+".keyboard.json",JSON.stringify({name:script.name,dir:script.dir||"ltr",rows:script.rows,glyphs:script.glyphs||[]},null,1))},"Export keyboard"),keyboardImport(b,draw)));
    box.replaceChildren(h("div",{class:"row between"},h("div",{class:"row"},h("strong",{},"Orthography"),sel,toggle),h("div",{class:"row small"},
      h("button",{type:"button",onclick:()=>{const c=compile(scriptById(b.script)),s=ta.selectionStart,e=ta.selectionEnd,[from,to]=s===e?[0,ta.value.length]:[s,e];ta.setRangeText(transliterate(ta.value.slice(from,to),c),from,to,"end");ta.oninput()},title:"Convert the selection, or everything, from Latin keys"},"Convert text"),
      script.builtin?h("button",{type:"button",onclick:edit},"Copy and customise"):null,h("button",{type:"button",onclick:fresh},"New script"),h("button",{type:"button",onclick:()=>openGlyphImport(b,draw)},"Import orthography"),controls)),
      ta,glyphStrip(script,ta),details);
    grow(ta);
  };
  draw();
  box.preview=()=>{const ta=box.querySelector("textarea");if(ta)grow(ta)};box.run=()=>{};return box;
}
/* click a glyph to type it */
function glyphStrip(script,ta){
  if(!script.glyphs?.length)return null;
  return h("div",{class:"syms glyphs",style:"margin-top:6px"},script.glyphs.map(g=>h("button",{type:"button",title:`${g.name} (keys: ${script.rows.find(r=>r.out===String.fromCodePoint(g.cp))?.in||"none"})`,onmousedown:e=>e.preventDefault(),onclick:()=>{ta.focus();ta.setRangeText(String.fromCodePoint(g.cp),ta.selectionStart,ta.selectionEnd,"end");ta.oninput()}},String.fromCodePoint(g.cp))));
}
function keyboardImport(b,done){
  const file=h("input",{type:"file",accept:".json",hidden:true,id:"kb-"+b.id,onchange:async e=>{const f=e.target.files[0];if(!f)return;
    try{const d=JSON.parse(await f.text());if(!Array.isArray(d.rows))throw 0;
      // glyphs take fresh code points here so they never collide with existing ones
      let cp=nextCodePoint();const map=new Map(),glyphs=(d.glyphs||[]).filter(g=>Array.isArray(g.d)).map(g=>{map.set(String.fromCodePoint(g.cp),String.fromCodePoint(cp));return{...g,cp:cp++}});
      const s={id:newId(),name:String(d.name||"Imported script").slice(0,80),dir:d.dir==="rtl"?"rtl":"ltr",rows:d.rows.map(r=>({in:String(r.in||""),out:map.get(r.out)||String(r.out||"")})),glyphs};
      if(await saveScript(s)){b.script=s.id;saveSoon();done()}
    }catch{say("That file is not a keyboard exported from here.")}}});
  return h("span",{},h("button",{type:"button",onclick:()=>file.click()},"Import keyboard"),file);
}
