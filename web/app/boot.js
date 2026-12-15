/* start: load capabilities, then subscribe to shared data. Loaded last. */
(async()=>{
  const use=async n=>{try{return await window.claude?.use(n)}catch{return null}};
  say("Loading the index…");
  [db,sample,downloads,assets,desktop]=await Promise.all([use("db"),use("sample"),use("downloads"),use("assets"),use("desktop")]);
  setupBackup();render();if(state.section!=="library")setSection(state.section);else termFromHash();
  window.addEventListener("hashchange",termFromHash);
  if(!db)return say("Shared storage is not available in this view, so papers you add will be lost on reload.");
  for(const col of["papers","rules","projects","files","notes","scripts"])db.collection(col).onSnapshot(s=>{
    state[col]=s.docs.map(d=>({...d.data(),id:d.id}));if($("notice").textContent.startsWith("Loading"))say("");
    if(col==="notes")return;
    if(col==="scripts"){refreshFonts();return}
    if(col==="files"){if(state.section==="projects"&&nb&&FILE_TABS[state.projectView]){const key=nb.id+FILE_TABS[state.projectView];if(!busyTyping($("projects"))&&!openFiles[key])setProjectView(state.projectView)}return}
    if(col==="projects")return onProjects();
    if(state.section==="find"&&!busyTyping($("find")))findView($("find"),null);
    if(!busyTyping($("library")))render();if(state.section==="projects"&&nb&&$("phead")){if(!busyTyping($("phead")))renderHead();if(!busyTyping($("bib")))renderBib()}},
    ()=>say("The index could not be loaded. Reload the page to try again."));
})();
