/* Python: export, notebook import, and local Anaconda environments */
const lines=s=>s.split(/(?<=\n)/);
const toIpynb=cells=>JSON.stringify({cells:cells.map((c,i)=>c.type==="py"?{cell_type:"code",id:"c"+i,metadata:{},execution_count:null,outputs:[],source:lines(c.src)}:{cell_type:"markdown",id:"c"+i,metadata:{},source:lines(c.type==="md"?c.src:"```"+(c.type==="r"?"r":c.type==="ttl"?"turtle":c.type==="ortho"?"text":"latex")+"\n"+c.src+"\n```")}),
  metadata:{kernelspec:{name:"python3",display_name:"Python 3",language:"python"},language_info:{name:"python"}},nbformat:4,nbformat_minor:5},null,1);
async function exportPyBlock(b){
  const stem=safeName(nb.name)+" block "+(nb.blocks.filter(x=>x.type==="py").indexOf(b)+1);
  const files=[[stem+".py",b.src+"\n"],[stem+".ipynb",toIpynb([b])]];
  if(desktop?.fs&&(await desktop.permissions.state("full-access"))==="granted"){for(const[n,t]of files)await saveFile(n,t)}
  else await saveFile(stem+".zip",zip(files));
}
function addNotebook(text){
  let cells;
  try{cells=JSON.parse(text).cells;if(!Array.isArray(cells))throw 0}catch{return say("That file is not a Jupyter notebook this page can read.")}
  const join=s=>Array.isArray(s)?s.join(""):String(s||"");
  const blocks=cells.filter(c=>c.cell_type==="code"||c.cell_type==="markdown").map(c=>({id:newId(),type:c.cell_type==="code"?"py":"md",src:join(c.source)})).filter(b=>b.src.trim());
  if(new TextEncoder().encode(JSON.stringify([...nb.blocks,...blocks])).length>230000)return say("This notebook is too large to add to the project (about 230 KB of text at most).");
  nb.blocks.push(...blocks);saveSoon();renderBlocks();say(`Added ${blocks.length} cells from the notebook.`);
}

const BRIDGE=`
import sys, os, io, ast, json, base64, traceback, contextlib
os.environ["MPLBACKEND"] = "Agg"
if os.name == "nt":
    lib = os.path.join(sys.prefix, "Library", "bin")
    os.environ["PATH"] = lib + os.pathsep + os.environ.get("PATH", "")
    if os.path.isdir(lib): os.add_dll_directory(lib)
out = sys.__stdout__
ns = {"__name__": "__main__"}
for line in sys.stdin:
    req = json.loads(line)
    buf, err, images = io.StringIO(), None, []
    try:
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
            ns["papers"], ns["values"] = req["data"]["papers"], req["data"]["values"]
            tree = ast.parse(req["code"])
            last = ast.Expression(tree.body.pop().value) if tree.body and isinstance(tree.body[-1], ast.Expr) else None
            exec(compile(tree, "<block>", "exec"), ns)
            if last is not None:
                value = eval(compile(last, "<block>", "eval"), ns)
                if value is not None: print(repr(value))
            plt = sys.modules.get("matplotlib.pyplot")
            if plt:
                for n in plt.get_fignums()[:8]:
                    png = io.BytesIO(); plt.figure(n).savefig(png, format="png", bbox_inches="tight")
                    images.append(base64.b64encode(png.getvalue()).decode())
                plt.close("all")
    except BaseException:
        err = traceback.format_exc()
    out.write("\\x1e" + json.dumps({"id": req["id"], "out": buf.getvalue()[:20000], "err": err, "images": images}) + "\\n")
    out.flush()
`;
const kernel={python:"",name:"",proc:null,buffer:"",envs:[]};
try{kernel.python=localStorage.getItem("py-path")||"";kernel.name=localStorage.getItem("py-name")||""}catch{}
function useKernel(path,name){
  stopPy("Switched environment. Variables were cleared.");kernel.proc?.kill().catch(()=>{});kernel.proc=null;kernel.python=path;kernel.name=name;
  try{localStorage.setItem("py-path",path);localStorage.setItem("py-name",name)}catch{}
}
function localRun(id,code,data){
  if(!kernel.proc){
    kernel.buffer="";const p=kernel.proc=desktop.childProcess.spawn(kernel.python,["-u","-c",BRIDGE]);
    p.stdout.on("data",c=>{kernel.buffer+=c;let k;while((k=kernel.buffer.indexOf("\n"))>=0){const line=kernel.buffer.slice(0,k);kernel.buffer=kernel.buffer.slice(k+1);const at=line.indexOf("\x1e");if(at<0)continue;try{const r=JSON.parse(line.slice(at+1));if(running&&running.id===r.id){running.done(r);running=null}}catch{}}});
    let errors="";p.stderr.on("data",c=>errors=(errors+c).slice(-2000));
    const gone=m=>{if(kernel.proc!==p)return;kernel.proc=null;if(running){running.done({out:"",err:m+(errors?"\n"+errors:"")});running=null}};
    p.on("error",e=>gone("Could not start "+kernel.python+": "+e.message));p.on("exit",c=>gone("Python stopped (exit "+c+")."));
  }
  kernel.proc.stdin.write(JSON.stringify({id,code,data:JSON.parse(data)})+"\n").catch(e=>{running?.done({out:"",err:String(e.message||e)});running=null});
}
async function findEnvs(){
  const state_=await desktop.permissions.request(["full-access"]);
  if(state_["full-access"]!=="granted")throw new Error("Permission to run programs was not given.");
  const win=(await desktop.os.platform())==="win32",home=await desktop.os.homedir();
  const sep=win?"\\":"/",condas=["conda",...["anaconda3","miniconda3","miniforge3","mambaforge"].map(d=>[home,d,...(win?["Scripts","conda.exe"]:["bin","conda"])].join(sep)),...(win?["C:\\ProgramData\\anaconda3\\Scripts\\conda.exe","C:\\ProgramData\\miniconda3\\Scripts\\conda.exe"]:["/opt/anaconda3/bin/conda","/opt/miniconda3/bin/conda","/opt/homebrew/anaconda3/bin/conda"])];
  const envs=[];
  for(const c of condas){
    const r=await desktop.childProcess.exec(`"${c}" env list --json`,{timeout:30000}).catch(()=>null);
    if(!r||r.code!==0)continue;
    try{for(const dir of JSON.parse(r.stdout).envs){const base=dir.split(/[\\/]/),name=base[base.length-2]==="envs"?base.pop():"base";envs.push({name,path:win?dir+"\\python.exe":dir+"/bin/python"})}}catch{}
    break;
  }
  for(const cmd of win?["where python"]:["command -v python3"]){
    const r=await desktop.childProcess.exec(cmd,{timeout:10000}).catch(()=>null);
    const path=r?.code===0&&r.stdout.split(/\r?\n/)[0].trim();if(path&&!envs.some(e=>e.path===path))envs.push({name:"system Python",path});
  }
  return envs;
}
function pyBar(){
  const file=h("input",{type:"file",accept:".ipynb",id:"ipynb-file",hidden:true,onchange:async e=>{const f=e.target.files[0];if(f)addNotebook(await f.text());e.target.value=""}});
  const open=h("button",{onclick:()=>file.click()},"Open .ipynb");
  const status=h("span",{class:"mute",role:"status"});
  const row=h("div",{class:"row",style:"margin-top:12px"},open,file);
  const box=h("div",{},row,status);
  if(desktop?.childProcess){
    const sel=h("select",{id:"kernel","aria-label":"Python environment"});
    const fill=()=>{const items=[...kernel.envs];if(kernel.python&&!items.some(e=>e.path===kernel.python))items.push({name:kernel.name||"chosen Python",path:kernel.python});
      sel.replaceChildren(h("option",{value:""},"Built-in Python (in the page)"),...items.map(e=>h("option",{value:e.path},`${e.name}: ${e.path}`)));sel.value=kernel.python};
    sel.onchange=()=>useKernel(sel.value,sel.value?sel.selectedOptions[0].text.split(":")[0]:"");
    const find=h("button",{onclick:async()=>{find.disabled=true;status.textContent="Looking for environments…";try{kernel.envs=await findEnvs();fill();status.textContent=kernel.envs.length?`Found ${kernel.envs.length}. Choose one to run Python blocks with it.`:"No environment found. Type the path to a Python program below."}catch(e){status.textContent=e.message}find.disabled=false}},"Find my environments");
    const path=h("input",{id:"pypath",placeholder:"Or the path to a python program","aria-label":"Path to Python"});
    const set=h("button",{onclick:async()=>{if(!path.value.trim())return;const s=await desktop.permissions.request(["full-access"]).catch(()=>({}));if(s["full-access"]!=="granted")return status.textContent="Permission to run programs was not given.";useKernel(path.value.trim(),"chosen Python");fill()}},"Use path");
    fill();row.append(h("label",{},"Run Python with",sel),find,path,set);
  }else{
    const note=h("span",{class:"mute"},"Running your own Anaconda environments needs the desktop app.");row.append(note);
    desktop?.install?.state().then(s=>{if(s==="available"||(s==="installed"&&desktop.install.open))row.append(h("button",{onclick:()=>desktop.install[s==="installed"?"open":"request"]()},s==="installed"?"Open desktop app":"Install as desktop app"))}).catch(()=>{});
  }
  return box;
}
