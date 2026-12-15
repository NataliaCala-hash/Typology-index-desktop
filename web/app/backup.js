/* one file holding everything, to move between the web page and the desktop app */
const BACKUP=["papers","rules","projects","files","notes","scripts"];
const toB64=buf=>{const b=new Uint8Array(buf);let s="";for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)};
async function exportBackup(){
  say("Preparing the backup…");
  const out={app:"typology-index",version:1,pdfs:{}};
  for(const c of BACKUP)out[c]=state[c];
  for(const p of state.papers)if(/^[0-9a-f]{32}$/.test(p.pdfAsset||"")){try{const r=await fetch("/_blob/"+p.pdfAsset);if(r.ok)out.pdfs[p.id]=toB64(await r.arrayBuffer())}catch{}}
  await saveFile("typology-backup.json",JSON.stringify(out));
}
async function importBackup(text){
  let d;try{d=JSON.parse(text);if(d.app!=="typology-index")throw 0}catch{return say("That file is not a Typology Index backup.")}
  let added=0,skipped=0;
  for(const c of BACKUP)for(const item of Array.isArray(d[c])?d[c]:[]){
    const{id,...body}=item;if(!/^[\w.~:@+-]{1,200}$/.test(id||""))continue;
    // what is already here is kept; the backup only adds
    if(state[c].some(x=>x.id===id)){skipped++;continue}
    delete body.pdfAsset;
    const pdf=c==="papers"&&d.pdfs?.[id];
    if(pdf&&assets){try{body.pdfAsset=(await assets.upload(new Blob([Uint8Array.from(atob(pdf),x=>x.charCodeAt(0))],{type:"application/pdf"}),{type:"application/pdf"})).id}catch{}}
    if(await save(c,id,body,true)){added++;if(!db&&!state[c].some(x=>x.id===id))state[c].push({id,...body})}
  }
  refreshFonts();render();say(`Imported ${added} items.${skipped?` ${skipped} were already here.`:""}`);
}
function setupBackup(){
  const file=h("input",{type:"file",accept:".json",id:"backup-file",hidden:true,onchange:async e=>{const f=e.target.files[0];e.target.value="";if(f)await importBackup(await f.text())}});
  $("backup").replaceChildren(h("button",{class:"link",onclick:exportBackup},"Back up everything"),h("button",{class:"link",onclick:()=>file.click()},"Import a backup"),file);
}
