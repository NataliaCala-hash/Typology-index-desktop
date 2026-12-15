importScripts("pyodide.js");
const boot=(async()=>{
  const j=await(await fetch("stdlib.json")).json();
  const bytes=Uint8Array.from(atob(j.zip),c=>c.charCodeAt(0));
  return loadPyodide({indexURL:new URL("./",self.location.href).href,stdLibURL:URL.createObjectURL(new Blob([bytes]))});
})();
onmessage=async e=>{
  const{id,code,data}=e.data;let out="";
  try{
    const py=await boot;
    py.setStdout({batched:s=>{if(out.length<20000)out+=s+"\n"}});
    py.setStderr({batched:s=>{if(out.length<20000)out+=s+"\n"}});
    py.globals.set("_data",data);
    py.runPython("import json as _j\n_d=_j.loads(_data)\npapers=_d['papers']\nvalues=_d['values']");
    const r=await py.runPythonAsync(code);
    if(r!==undefined)out+=String(r);
    postMessage({id,out});
  }catch(x){postMessage({id,out,err:String(x.message||x)})}
};
