/* R on the person's own computer: run blocks, and hand the project to RStudio */
const R_LOOP=String.raw`
options(width=90, error=NULL)
con <- file("stdin"); open(con)
repeat {
  line <- readLines(con, n=1); if (!length(line)) break
  parts <- strsplit(line, "\t", fixed=TRUE)[[1]]; dir <- parts[2]
  grDevices::png(file.path(dir, "plot%03d.png"), width=800, height=600)
  tryCatch({
    values <- read.csv(file.path(dir, "values.csv"), stringsAsFactors=FALSE)
    papers <- read.csv(file.path(dir, "papers.csv"), stringsAsFactors=FALSE)
    source(file.path(dir, "block.R"), local=.GlobalEnv, print.eval=TRUE, encoding="UTF-8")
  }, error=function(e) cat("Error:", conditionMessage(e), "\n"), warning=function(w) cat("Warning:", conditionMessage(w), "\n"))
  invisible(grDevices::graphics.off())
  cat("\036", parts[1], "\n", sep=""); flush(stdout())
}`;
const rState={path:"",proc:null,buffer:"",running:null,looked:false};
const isWin=async()=>(await desktop.os.platform())==="win32";
const csv=(heads,rowsIn)=>[heads,...rowsIn].map(r=>r.map(v=>`"${String(v??"").replace(/"/g,'""')}"`).join(",")).join("\n")+"\n";
function projectData(){
  const ids=list(nb.paperIds),papers=state.papers.filter(p=>ids.includes(p.id));
  return{values:csv(["language","feature","field","value","source","year"],rows().filter(r=>ids.includes(r.paper.id)).map(r=>[r.language,r.feature,r.field,r.value,r.paper.title,r.paper.year])),
    papers:csv(["title","authors","year","languages","keywords","hypothesis","methodology"],papers.map(p=>[p.title,p.authors,p.year,list(p.languages).join("; "),list(p.keywords).join("; "),p.hypothesis,p.methodology]))};
}
async function allowPrograms(){
  const s=await desktop.permissions.request(["full-access"]);
  if(s["full-access"]!=="granted")throw new Error("Permission to run programs was not given.");
}
async function findR(){
  if(rState.path)return rState.path;
  await allowPrograms();
  const win=await isWin();
  const tries=win?['where Rscript','dir /b /s "C:\\Program Files\\R\\Rscript.exe"']:["command -v Rscript","ls /usr/local/bin/Rscript /opt/homebrew/bin/Rscript /Library/Frameworks/R.framework/Resources/bin/Rscript 2>/dev/null"];
  for(const t of tries){
    const r=await desktop.childProcess.exec(t,{timeout:20000}).catch(()=>null),found=r?.stdout.split(/\r?\n/).map(x=>x.trim()).filter(x=>/Rscript(\.exe)?$/i.test(x));
    if(found?.length)return rState.path=found[found.length-1];
  }
  throw new Error("R was not found on this computer. Install R from r-project.org, then run again.");
}
const workDir=async(...parts)=>{const sep=(await isWin())?"\\":"/",dir=[await desktop.os.homedir(),"TypologyIndex",...parts].join(sep);await desktop.fs.mkdir(dir,{recursive:true});return{dir,sep}};
function stopR(msg){const p=rState.proc;rState.proc=null;p?.kill().catch(()=>{});rState.running?.done(msg);rState.running=null}
async function runR(b,out,btn){
  if(rState.running){if(rState.running.btn===btn)stopR("Stopped. R was restarted, so variables were cleared.");else say("Another R block is still running.");return}
  out.hidden=false;out.textContent="Running R…";
  try{
    const path=await findR(),{dir,sep}=await workDir("R","run-"+newId()),data=projectData(),loop=(await workDir("R")).dir+sep+"loop.R";
    await desktop.fs.writeFile(dir+sep+"block.R",b.src);await desktop.fs.writeFile(dir+sep+"values.csv",data.values);await desktop.fs.writeFile(dir+sep+"papers.csv",data.papers);
    if(!rState.proc){
      await desktop.fs.writeFile(loop,R_LOOP);
      const p=rState.proc=desktop.childProcess.spawn(path,["--vanilla",loop]);rState.buffer="";
      const feed=c=>{rState.buffer+=c;const run=rState.running;if(!run)return;const mark="\x1e"+run.id+"\n",at=rState.buffer.replace(/\r/g,"").indexOf(mark);if(at>=0){const text=rState.buffer.replace(/\r/g,"").slice(0,at);rState.buffer="";rState.running=null;run.done(text)}};
      p.stdout.on("data",feed);p.stderr.on("data",feed);
      const gone=m=>{if(rState.proc!==p)return;rState.proc=null;rState.running?.done(rState.buffer+"\n"+m);rState.running=null};
      p.on("error",e=>gone("Could not start R: "+e.message));p.on("exit",c=>gone("R stopped (exit "+c+")."));
    }
    const id=newId();btn.textContent="Stop";rState.buffer="";
    rState.running={id,btn,done:async text=>{
      btn.textContent="Run";out.textContent=text.slice(0,20000).trim();
      const plots=(await desktop.fs.readdir(dir).catch(()=>[])).map(e=>e.name).filter(n=>/^plot\d+\.png$/.test(n)).sort();
      for(const n of plots.slice(0,8))out.append(h("img",{src:"data:image/png;base64,"+await desktop.fs.readFile(dir+sep+n,"base64"),alt:"R plot",style:"display:block;max-width:100%;background:#fff"}));
      if(!out.textContent&&!plots.length)out.textContent="(no output)";
    }};
    rState.proc.stdin.write(`${id}\t${dir.replace(/\\/g,"/")}\n`);
  }catch(e){rState.running=null;btn.textContent="Run";out.textContent=e.message}
}
async function openRStudio(){
  try{
    await allowPrograms();
    const{dir,sep}=await workDir("R",safeName(nb.name)),data=projectData(),script=dir+sep+"analysis.R",proj=dir+sep+safeName(nb.name)+".Rproj";
    const code=nb.blocks.filter(b=>b.type==="r").map(b=>b.src).join("\n\n");
    await desktop.fs.writeFile(dir+sep+"values.csv",data.values);await desktop.fs.writeFile(dir+sep+"papers.csv",data.papers);
    // never overwrite work the person has done in RStudio
    let target=script;for(let i=2;await desktop.fs.exists(target);i++){if(await desktop.fs.readFile(target,"utf8")===header(code))break;target=dir+sep+`analysis ${i}.R`}
    await desktop.fs.writeFile(target,header(code));
    if(!await desktop.fs.exists(proj))await desktop.fs.writeFile(proj,"Version: 1.0\n\nRestoreWorkspace: No\nSaveWorkspace: No\nEncoding: UTF-8\n");
    const plat=await desktop.os.platform();
    if(plat==="darwin"){const r=await desktop.childProcess.exec(`open -a RStudio "${proj}"`);if(r.code!==0)throw new Error("RStudio was not found. The project is in "+dir)}
    else if(plat==="win32"){const err=await desktop.shell.openPath(proj);if(err)throw new Error("RStudio could not be opened. The project is in "+dir)}
    else{const r=await desktop.childProcess.exec("command -v rstudio");if(r.code!==0)throw new Error("RStudio was not found. The project is in "+dir);desktop.childProcess.spawn("rstudio",[proj])}
    say(`Opened in RStudio: ${target}`);
  }catch(e){say(e.message)}
}
const header=code=>`# Project data exported by Typology Index\nvalues <- read.csv("values.csv", stringsAsFactors = FALSE)\npapers <- read.csv("papers.csv", stringsAsFactors = FALSE)\n\n${code}\n`;
