"use strict";
/* Core helpers and storage. All records stay in this browser on this device, unless the user saves a backup. */
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in(attrs||{})){const v=attrs[k];if(v==null||v===false)continue;if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on')&&typeof v==='function')e[k]=v;else e.setAttribute(k,v===true?'':v);}for(const c of kids.flat()){if(c==null||c===false)continue;e.append(c.nodeType?c:document.createTextNode(c));}return e;}
function btn(text,cls,fn,attrs){const b=el('button',Object.assign({class:'btn '+(cls||''),type:'button'},attrs||{}),text);if(fn)b.onclick=fn;return b;}
let toastT;function toast(m,bad){const t=$('#toast');t.textContent=m;t.className='show'+(bad?' bad':'');clearTimeout(toastT);toastT=setTimeout(()=>t.className='',bad?6000:3000);}
const pad=(n,l)=>String(n).padStart(l||2,'0');
const isoLocal=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>isoLocal(new Date());
const fmtD=iso=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(iso||'');return m?m[3]+'/'+m[2]+'/'+m[1]:'';};
const uid=()=>(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2));
const now=()=>new Date().toISOString();
const ls={get(k){try{return localStorage.getItem('ohm_'+k);}catch(e){return null;}},set(k,v){try{localStorage.setItem('ohm_'+k,v);}catch(e){}},del(k){try{localStorage.removeItem('ohm_'+k);}catch(e){}}};
function fmtPostcode(p){p=(p||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(p))return p.slice(0,-3)+' '+p.slice(-3);return(p||'').trim();}
function u8ToB64(u){let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s);}
function b64ToU8(b){const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;}
const clone=o=>JSON.parse(JSON.stringify(o));

/* ---------- storage (IndexedDB), with its own name so it never touches other apps ---------- */
const STORES=['customers','certs','photos'];
const dbp=new Promise((res,rej)=>{const r=indexedDB.open('project-ohm',1);
  r.onupgradeneeded=()=>{const d=r.result;STORES.forEach(s=>{if(!d.objectStoreNames.contains(s))d.createObjectStore(s,{keyPath:'id'});});if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv');};
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
const rq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
async function tx(store,fn){const d=await dbp;return new Promise((res,rej)=>{const t=d.transaction(store,'readwrite');fn(t.objectStore(store));t.oncomplete=()=>res();t.onerror=t.onabort=()=>rej(t.error);});}
const getAll=async s=>rq((await dbp).transaction(s).objectStore(s).getAll());
const put=async(s,o)=>{await tx(s,st=>st.put(o));};
const del=async(s,k)=>{await tx(s,st=>st.delete(k));};
const clearStore=async s=>{await tx(s,st=>st.clear());};
const kvGet=async k=>rq((await dbp).transaction('kv').objectStore('kv').get(k));
const kvSet=async(k,v)=>tx('kv',st=>st.put(v,k));

/* ---------- dialogs ---------- */
function sheet(title,build,wide){
  const back=document.activeElement;
  const ov=el('div',{class:'overlay'}),sh=el('div',{class:'sheet'+(wide?' wide':''),role:'dialog','aria-modal':'true','aria-label':title});
  sh.append(el('h3',{text:title}));ov.append(sh);document.body.append(ov);
  const close=()=>{ov.remove();if(back&&back.isConnected)back.focus();if(ov._closed)ov._closed();};
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close();});
  ov.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();close();}});
  ov._close=close;build(sh,close);
  setTimeout(()=>{if(!ov.contains(document.activeElement)){const f=sh.querySelector('input,select,textarea,button');if(f)f.focus();}},30);
  return close;
}
function confirmX(msg,ok,danger){return new Promise(res=>{let done=false;sheet('Please confirm',(sh,close)=>{
  sh.append(el('p',{text:msg}),el('div',{class:'bar end'},btn('Cancel','',()=>close()),btn(ok||'OK',danger?'danger':'primary',()=>{done=true;close();})));
  sh.parentNode._closed=()=>res(done);});});}
function pickFile(accept){return new Promise(res=>{const i=el('input',{type:'file',class:'hidden'});if(accept)i.accept=accept;i.onchange=()=>{res([...i.files]);i.remove();};i.oncancel=()=>{res([]);i.remove();};document.body.append(i);i.click();});}
function download(blob,name){const url=URL.createObjectURL(blob);const a=el('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function safeName(s,fallback){let n=String(s||'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,90).replace(/^[. ]+|[. ]+$/g,'');if(/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(n))n+=' file';return n||fallback;}
async function shrinkImage(file,side,q){
  const img=await createImageBitmap(file);const k=Math.min(1,side/Math.max(img.width,img.height));
  const cv=el('canvas',{width:Math.max(1,Math.round(img.width*k)),height:Math.max(1,Math.round(img.height*k))});
  cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
  const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',q||0.85));return new Uint8Array(await blob.arrayBuffer());
}
