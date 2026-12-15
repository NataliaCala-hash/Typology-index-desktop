/* import orthography: pictures of written glyphs become outlines in a real font */
const EM=1000,ASC=800,DESC=-200;
/* ink mask from an image; dark-on-light or light-on-dark is detected from the border */
function binarize(img,threshold,maxSide=1600){
  const k=Math.min(maxSide/Math.max(img.width,img.height),Math.max(1,Math.min(3,600/Math.max(img.width,img.height))));
  const w=Math.max(1,Math.round(img.width*k)),hh=Math.max(1,Math.round(img.height*k)),c=h("canvas",{width:w,height:hh}),x=c.getContext("2d",{willReadFrequently:true});
  x.fillStyle="#fff";x.fillRect(0,0,w,hh);x.imageSmoothingQuality="high";x.drawImage(img,0,0,w,hh);
  const d=x.getImageData(0,0,w,hh).data,lum=new Uint8Array(w*hh);
  for(let i=0;i<w*hh;i++)lum[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];
  if(threshold==null){ // Otsu
    const hist=new Array(256).fill(0);lum.forEach(v=>hist[v]++);let sum=hist.reduce((s,n,i)=>s+n*i,0),wb=0,sb=0,best=0,lo=128,hi=128;
    for(let t=0;t<256;t++){wb+=hist[t];if(!wb)continue;const wf=w*hh-wb;if(!wf)break;sb+=t*hist[t];const between=wb*wf*(sb/wb-(sum-sb)/wf)**2;if(between>best){best=between;lo=hi=t}else if(between===best)hi=t}
    threshold=Math.round((lo+hi)/2);
  }
  let border=0,n=0;for(let i=0;i<w;i++){border+=lum[i]<=threshold;border+=lum[(hh-1)*w+i]<=threshold;n+=2}
  const invert=border/n>.5,mask=new Uint8Array(w*hh);
  for(let i=0;i<w*hh;i++)mask[i]=(lum[i]<=threshold)!==invert?1:0;
  return{mask,w,h:hh,threshold};
}
/* connected ink regions, then join dots and accents to the glyph below or above */
function segment({mask,w,h:hh},whole){
  const label=new Int32Array(w*hh),boxes=[],stack=[];
  for(let i=0;i<w*hh;i++){
    if(!mask[i]||label[i])continue;
    const id=boxes.length+1,b={x0:w,y0:hh,x1:0,y1:0,n:0,ids:[id]};label[i]=id;stack.push(i);
    while(stack.length){const p=stack.pop(),px=p%w,py=(p/w)|0;b.n++;b.x0=Math.min(b.x0,px);b.x1=Math.max(b.x1,px+1);b.y0=Math.min(b.y0,py);b.y1=Math.max(b.y1,py+1);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const x=px+dx,y=py+dy;if(x<0||y<0||x>=w||y>=hh)continue;const q=y*w+x;if(mask[q]&&!label[q]){label[q]=id;stack.push(q)}}}
    boxes.push(b);
  }
  const speck=Math.max(4,w*hh*2e-5);let list_=boxes.filter(b=>b.n>=speck);
  const join=(a,b)=>({x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1),n:a.n+b.n,ids:[...a.ids,...b.ids]});
  if(whole)return{label,glyphs:list_.length?[list_.reduce(join)]:[]};
  const typical=[...list_].map(b=>b.y1-b.y0).sort((a,b)=>b-a)[Math.floor(list_.length/4)]||1;
  for(let again=true;again;){
    again=false;
    outer:for(let i=0;i<list_.length;i++)for(let j=i+1;j<list_.length;j++){
      const a=list_[i],b=list_[j],overlap=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0),narrow=Math.min(a.x1-a.x0,b.x1-b.x0),gap=Math.max(a.y0,b.y0)-Math.min(a.y1,b.y1),small=Math.min(a.y1-a.y0,b.y1-b.y0);
      if(overlap>narrow*.5&&(gap<=0||(gap<typical*.35&&small<typical*.5))){list_[i]=join(a,b);list_.splice(j,1);again=true;break outer}
    }
  }
  // reading order: rows from the top, then left to right
  list_.sort((a,b)=>a.y0-b.y0);const rowsOf=[];
  for(const g of list_){const mid=(g.y0+g.y1)/2,row=rowsOf.find(r=>mid>=r.y0&&mid<=r.y1);if(row){row.items.push(g);row.y0=Math.min(row.y0,g.y0);row.y1=Math.max(row.y1,g.y1)}else rowsOf.push({y0:g.y0,y1:g.y1,items:[g]})}
  return{label,glyphs:rowsOf.flatMap(r=>{const bottoms=r.items.map(g=>g.y1).sort((a,b)=>a-b),base=bottoms[bottoms.length>>1];return r.items.sort((a,b)=>a.x0-b.x0).map(g=>({...g,base}))})};
}
/* outline loops along pixel edges; outer loops and holes come out with opposite winding */
function traceLoops(inside,w,hh){
  const from=new Map(),key=(x,y)=>y*(w+1)+x;
  const edge=(x0,y0,x1,y1)=>{const k=key(x0,y0);if(!from.has(k))from.set(k,[]);from.get(k).push([x1,y1])};
  for(let y=0;y<hh;y++)for(let x=0;x<w;x++){if(!inside(x,y))continue;
    if(!inside(x,y-1))edge(x,y,x+1,y);if(!inside(x+1,y))edge(x+1,y,x+1,y+1);if(!inside(x,y+1))edge(x+1,y+1,x,y+1);if(!inside(x-1,y))edge(x,y+1,x,y)}
  const loops=[];
  for(const[start,outs]of from){
    while(outs.length){
      let x=start%(w+1),y=(start/(w+1))|0,dx=0,dy=0;const loop=[];
      for(;;){
        const list_=from.get(key(x,y));if(!list_?.length)break;
        let pick=0;if(list_.length>1&&(dx||dy))pick=Math.max(0,list_.findIndex(([nx,ny])=>(nx-x)===-dy&&(ny-y)===dx));
        const[nx,ny]=list_.splice(pick,1)[0];loop.push([x,y]);dx=nx-x;dy=ny-y;x=nx;y=ny;
        if(key(x,y)===start)break;
      }
      if(loop.length>3)loops.push(loop);
    }
  }
  return loops;
}
function simplify(pts,eps){
  if(pts.length<8)return pts;
  const keep=new Uint8Array(pts.length);let far=0,best=0;
  pts.forEach(([x,y],i)=>{const d=(x-pts[0][0])**2+(y-pts[0][1])**2;if(d>best){best=d;far=i}});
  keep[0]=keep[far]=1;
  const todo=[[0,far],[far,pts.length]];
  while(todo.length){
    const[a,b]=todo.pop(),[ax,ay]=pts[a],[bx,by]=pts[b%pts.length],len=Math.hypot(bx-ax,by-ay)||1;let worst=eps,at=-1;
    for(let i=a+1;i<b;i++){const d=Math.abs((bx-ax)*(ay-pts[i][1])-(ax-pts[i][0])*(by-ay))/len;if(d>worst){worst=d;at=i}}
    if(at>=0){keep[at]=1;todo.push([a,at],[at,b])}
  }
  return pts.filter((_,i)=>keep[i]);
}
/* commands in font units (y up): corners stay sharp, gentle turns become curves */
function toCommands(loop,map){
  const p=loop.map(map),n=p.length,out=[],mid=(a,b)=>[Math.round((a[0]+b[0])/2),Math.round((a[1]+b[1])/2)];
  const sharp=i=>{const a=p[(i-1+n)%n],b=p[i],c=p[(i+1)%n],u=[b[0]-a[0],b[1]-a[1]],v=[c[0]-b[0],c[1]-b[1]],cos=(u[0]*v[0]+u[1]*v[1])/((Math.hypot(...u)||1)*(Math.hypot(...v)||1));return cos<.5||Math.min(Math.hypot(...u),Math.hypot(...v))>90};
  const start=mid(p[n-1],p[0]);out.push(["M",...start]);
  for(let i=0;i<n;i++){const next=mid(p[i],p[(i+1)%n]);if(sharp(i))out.push(["L",...p[i]],["L",...next]);else out.push(["Q",...p[i],...next])}
  out.push(["Z"]);return out;
}
/* one glyph: trace its own pixels only, place its baseline, and set the advance width */
function outline(bin,seg,g,scale){
  const ids=new Set(g.ids),gw=g.x1-g.x0,gh=g.y1-g.y0;
  const inside=(x,y)=>x>=0&&y>=0&&x<gw&&y<gh&&ids.has(seg.label[(y+g.y0)*bin.w+x+g.x0]);
  const base=g.base??g.y1,side=40,map=([x,y])=>[Math.round(side+x*scale),Math.round((base-g.y0-y)*scale)];
  const d=traceLoops(inside,gw,gh).map(l=>simplify(l,1.3)).filter(l=>l.length>2).flatMap(l=>toCommands(l,map));
  return{d,adv:Math.round(gw*scale)+side*2};
}
const pathData=d=>d.map(c=>c[0]+c.slice(1).join(" ")).join("");
const glyphSvg=g=>`<svg viewBox="0 ${-ASC} ${Math.max(g.adv,400)} ${ASC-DESC}" width="44" height="52" aria-hidden="true"><path transform="scale(1,-1)" fill="currentColor" d="${pathData(g.d)}"/></svg>`;
function buildFont(name,glyphs){
  const notdef=new opentype.Glyph({name:".notdef",unicode:0,advanceWidth:500,path:new opentype.Path()});
  const space=new opentype.Glyph({name:"space",unicode:32,advanceWidth:300,path:new opentype.Path()});
  const made=glyphs.map(g=>{const p=new opentype.Path();for(const[c,...a]of g.d){if(c==="M")p.moveTo(...a);else if(c==="L")p.lineTo(...a);else if(c==="Q")p.quadraticCurveTo(...a);else p.close()}return new opentype.Glyph({name:"uni"+g.cp.toString(16).toUpperCase(),unicode:g.cp,advanceWidth:g.adv,path:p})});
  return new opentype.Font({familyName:name.replace(/[^A-Za-z0-9 ]/g,"").trim()||"Conlang",styleName:"Regular",unitsPerEm:EM,ascender:ASC,descender:DESC,glyphs:[notdef,space,...made]});
}
/* register every script's glyphs under one family so they display anywhere in the program */
const loadedFaces=new Map();
function refreshFonts(){
  if(!window.opentype)return;
  for(const s of state.scripts){
    if(!s.glyphs?.length)continue;
    const stamp=JSON.stringify(s.glyphs.map(g=>[g.cp,g.adv,g.d.length]));
    if(loadedFaces.get(s.id)?.stamp===stamp)continue;
    try{
      const cps=s.glyphs.map(g=>g.cp),range=`U+${Math.min(...cps).toString(16)}-${Math.max(...cps).toString(16)}`;
      const face=new FontFace("TI Glyphs",buildFont(s.name,s.glyphs).toArrayBuffer(),{unicodeRange:range});
      const old=loadedFaces.get(s.id);if(old)document.fonts.delete(old.face);
      document.fonts.add(face);loadedFaces.set(s.id,{face,stamp});face.load().catch(()=>{});
    }catch{}
  }
}
const loadImage=file=>new Promise((res,rej)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{res(img);URL.revokeObjectURL(url)};img.onerror=()=>rej(new Error("Not an image"));img.src=url});
function openGlyphImport(block,done){
  const current=scriptById(block.script);
  const script=!current.glyphs?.length?{id:newId(),name:"My orthography",rows:[],glyphs:[],dir:"ltr"}:JSON.parse(JSON.stringify(current));
  script.glyphs||=[];
  const images=[];let whole=false,found=[];
  const dlg=$("glyphs");dlg.hidden=false;
  const close=()=>{dlg.hidden=true;dlg.replaceChildren()};
  const previews=h("div",{class:"row"}),grid=h("div",{class:"glyphgrid"}),msg=h("div",{class:"mute",role:"status"});
  const slider=h("input",{type:"range",min:0,max:255,value:128,id:"gthresh","aria-label":"Ink threshold"});let auto=true;
  const name=h("input",{id:"gname"});name.value=script.name;
  const usedKeys=()=>new Set([...script.rows.map(r=>r.in),...found.map(f=>f.key)]);
  const freeKey=()=>{const used=usedKeys();return[..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"].find(k=>!used.has(k))||""};
  function process(){
    found=[];previews.replaceChildren();
    for(const{img,label}of images){
      const bin=binarize(img,auto?null:+slider.value),seg=segment(bin,whole);if(auto)slider.value=bin.threshold;
      const tallest=Math.max(1,...seg.glyphs.map(g=>(g.base??g.y1)-g.y0)),scale=(whole?700:750)/tallest;
      const c=h("canvas",{width:bin.w,height:bin.h,class:"gpreview"}),x=c.getContext("2d"),data=x.createImageData(bin.w,bin.h);
      for(let i=0;i<bin.mask.length;i++){const v=bin.mask[i]?20:255;data.data.set([v,v,v,255],i*4)}
      x.putImageData(data,0,0);x.strokeStyle="#0d8c86";x.lineWidth=Math.max(1,bin.w/300);seg.glyphs.forEach(g=>x.strokeRect(g.x0,g.y0,g.x1-g.x0,g.y1-g.y0));previews.append(c);
      seg.glyphs.slice(0,200).forEach((g,i)=>{const o=outline(bin,seg,g,scale);if(o.d.length)found.push({...o,name:seg.glyphs.length>1?`${label} ${i+1}`:label,key:""})});
    }
    found.forEach(f=>f.key=freeKey());
    msg.textContent=images.length?`${found.length} glyph${found.length===1?"":"s"} found. Check each, give it a key, then save.`:"";
    list_();
  }
  function list_(){
    grid.replaceChildren(...found.map((g,i)=>{
      const key=h("input",{id:"gkey-"+i,"aria-label":"Keys for this glyph",size:6,placeholder:"keys"});key.value=g.key;key.oninput=()=>g.key=key.value;
      const nm=h("input",{id:"gn-"+i,"aria-label":"Glyph name",size:10});nm.value=g.name;nm.oninput=()=>g.name=nm.value;
      const pic=h("div",{class:"gpic"});pic.innerHTML=glyphSvg(g);
      return h("div",{class:"gcard"},pic,h("label",{},"Keys",key),h("label",{},"Name",nm),h("button",{type:"button",onclick:()=>{found.splice(i,1);list_()}},"Discard"));
    }));
  }
  const file=h("input",{type:"file",accept:"image/*",multiple:true,id:"gfile",onchange:async e=>{try{for(const f of e.target.files)images.push({img:await loadImage(f),label:f.name.replace(/\.\w+$/,"").slice(0,30)});process()}catch{msg.textContent="One of those files is not a readable image."}}});
  slider.oninput=()=>{auto=false;process()};
  const one=h("input",{type:"checkbox",id:"gwhole",onchange:e=>{whole=e.target.checked;process()}});
  async function keep(){
    if(!found.length)return msg.textContent="Choose a picture first.";
    let cp=nextCodePoint();
    if(cp+found.length>0xF8FF)return msg.textContent="The private-use range is full.";
    script.name=name.value.trim()||"My orthography";
    for(const g of found){script.glyphs.push({cp,name:g.name,d:g.d,adv:g.adv});const out=String.fromCodePoint(cp++),k=g.key.trim();if(k){script.rows=script.rows.filter(r=>r.in!==k);script.rows.push({in:k,out})}}
    if(await saveScript(script)){refreshFonts();block.script=script.id;saveSoon();close();done()}
  }
  function exportFont(){
    const all=[...script.glyphs,...found.map((g,i)=>({cp:nextCodePoint()+i,d:g.d,adv:g.adv}))];
    if(!all.length)return msg.textContent="There are no glyphs to export yet.";
    saveFile(safeName(name.value||"orthography")+".otf",new Blob([buildFont(name.value||"Conlang",all).toArrayBuffer()],{type:"font/otf"}));
  }
  dlg.replaceChildren(h("div",{class:"dlgbody"},
    h("div",{class:"row between"},h("h2",{},"Import orthography"),h("button",{type:"button",onclick:close},"Close")),
    h("p",{class:"mute"},"Use clear pictures: dark ink on plain paper, or the reverse. A sheet with several glyphs is split automatically; separate them with visible space. Each glyph gets a private-use code point, so it needs no Unicode code."),
    window.opentype?null:h("p",{},h("span",{class:"flag"},"The font library did not load.")),
    h("div",{class:"row"},file,h("label",{class:"check"},one,"Each picture is one glyph"),h("label",{class:"check"},"Ink threshold",slider)),
    previews,msg,grid,
    h("div",{class:"row",style:"margin-top:12px"},h("label",{},"Script name",name),h("button",{type:"button",class:"primary",onclick:keep},"Save glyphs"),h("button",{type:"button",onclick:exportFont},"Export font (.otf)")),
    script.glyphs.length?h("p",{class:"mute"},`This script already has ${script.glyphs.length} glyphs; new ones are added to them.`):null));
}
