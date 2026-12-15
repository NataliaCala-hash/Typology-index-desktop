/* shared helpers for the workspace modules */
let desktop=null,assets=null;
state.files=[];state.notes=[];
const ALLOWED=/\.(png|jpe?g|gif|webp|mp4|webm|txt|json|md|docx|pptx|epub|csv|ttf|html|svg|pdf|xlsx|zip)$/i;
const safeName=s=>String(s||"").trim().replace(/[^\p{L}\p{N}._ -]+/gu,"-").replace(/^[-. ]+|[-. ]+$/g,"").slice(0,80)||"untitled";
const bytesOf=async d=>typeof d==="string"?new TextEncoder().encode(d):d instanceof Blob?new Uint8Array(await d.arrayBuffer()):d;
// Save one file. The desktop app writes into Downloads; the browser asks, zipping types it cannot save directly.
async function saveFile(name,data){
  try{
    if(desktop?.fs&&(await desktop.permissions.state("full-access"))==="granted"){
      const dot=name.lastIndexOf("."),stem=name.slice(0,dot),ext=name.slice(dot);
      let path=`~/Downloads/${name}`;for(let i=2;await desktop.fs.exists(path);i++)path=`~/Downloads/${stem} ${i}${ext}`;
      await desktop.fs.writeFile(path,await bytesOf(data));say(`Saved ${path}`);return true;
    }
    if(!downloads){say("Saving files is not available in this view.");return false}
    if(ALLOWED.test(name))await downloads.save({filename:name,data});
    else await downloads.save({filename:name+".zip",data:zip([[name,await bytesOf(data)]])});
    say(ALLOWED.test(name)?`Saved ${name}`:`Saved ${name}.zip, with ${name} inside`);return true;
  }catch(e){if(e.code!=="declined")say("The file could not be saved. "+(e.code==="rate_limited"?"Wait a moment and try again.":""));return false}
}
/* files owned by a project: documents, sheets, decks, ontologies */
const fileQueue={},fileTimers={};
const projectFiles=(pid,kind)=>state.files.filter(f=>f.projectId===pid&&f.kind===kind).sort((a,b)=>a.name.localeCompare(b.name));
function writeFileDoc(f){
  const{id,...body}=f;const copy=JSON.parse(JSON.stringify(body));
  if(new TextEncoder().encode(JSON.stringify(copy)).length>250000){say(`“${f.name}” is too large to store (250 KB limit). Export it and split it.`);return Promise.resolve(false)}
  return fileQueue[id]=(fileQueue[id]||Promise.resolve()).then(()=>save("files",id,copy,true));
}
function saveFileSoon(f){clearTimeout(fileTimers[f.id]);fileTimers[f.id]=setTimeout(()=>{delete fileTimers[f.id];writeFileDoc(f)},800)}
/* list + editor shell shared by the file tabs */
const openFiles={};
function fileShell(root,project,kind,noun,blank,editor){
  const key=project.id+kind,files=projectFiles(project.id,kind);
  let f=openFiles[key]&&(files.find(x=>x.id===openFiles[key].id)?openFiles[key]:null);
  const open=x=>{openFiles[key]=x?JSON.parse(JSON.stringify(x)):null;fileShell(root,project,kind,noun,blank,editor)};
  const pick=h("select",{id:"pick-"+kind,"aria-label":"Open a "+noun},h("option",{value:""},`Open a ${noun}…`),files.map(x=>h("option",{value:x.id},x.name)));
  pick.value=f?f.id:"";pick.onchange=()=>open(files.find(x=>x.id===pick.value));
  const create=async()=>{const x={id:newId(),projectId:project.id,kind,name:`${cap(noun)} ${files.length+1}`,...blank()};if(!db)state.files.push(x);await writeFileDoc(x);if(!state.files.some(y=>y.id===x.id))state.files.push(x);open(x)};
  const bar=h("div",{class:"row",style:"margin-block:12px"},pick,h("button",{class:"primary",onclick:create},`New ${noun}`));
  const body=h("div",{});
  if(f){
    const name=h("input",{id:"name-"+kind,"aria-label":cap(noun)+" name"});name.value=f.name;
    name.oninput=()=>{f.name=name.value||"Untitled";saveFileSoon(f)};
    const del=h("button",{onclick:async()=>{if(!del.dataset.sure){del.dataset.sure=1;del.textContent="Confirm delete";return}clearTimeout(fileTimers[f.id]);state.files=state.files.filter(x=>x.id!==f.id);openFiles[key]=null;await remove("files",f.id);fileShell(root,project,kind,noun,blank,editor)}},"Delete");
    bar.append(name,del);
  }else body.append(h("p",{class:"mute"},files.length?`Choose a ${noun} or make a new one.`:`No ${noun} in this project yet.`));
  root.replaceChildren(bar,body);
  if(f)editor(body,f,()=>saveFileSoon(f));
}
