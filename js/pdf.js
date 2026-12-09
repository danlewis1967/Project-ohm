"use strict";
/* Draws our own A4 certificate layout with pdf-lib. The same drawing makes the filled PDF
   and the blank fillable PDF (blank:true), so they always match. Black and white only. */
(function(root){
const F=()=>root.OhmForms||require('./forms.js');
const A4=[595.28,841.89],M=28,FOOT=26;
const BLACK=[0,0,0];

/* Only characters the built-in PDF fonts can draw */
function clean(s){
  return String(s==null?'':s).replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-')
    .replace(/…/g,'...').replace(/Ω/g,' ohms').replace(/✓/g,'OK').replace(/Δ/g,'d').replace(/\t/g,' ')
    .replace(/[^\n\x20-\x7E -ÿ]/g,'');
}
function wrap(text,font,size,width){
  const out=[];
  clean(text).split('\n').forEach(par=>{
    const words=par.split(/\s+/).filter(Boolean);let cur='';
    if(!words.length){out.push('');return;}
    words.forEach(w=>{
      const tryIt=cur?cur+' '+w:w;
      if(font.widthOfTextAtSize(tryIt,size)<=width||!cur)cur=tryIt;else{out.push(cur);cur=w;}
      while(font.widthOfTextAtSize(cur,size)>width&&cur.length>1){let k=cur.length-1;while(k>1&&font.widthOfTextAtSize(cur.slice(0,k),size)>width)k--;out.push(cur.slice(0,k));cur=cur.slice(k);}
    });
    out.push(cur);
  });
  return out;
}
const fmtDate=v=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v||'');return m?m[3]+'/'+m[2]+'/'+m[1]:(v||'');};
function show(f,v){
  if(v==null||v==='')return'';
  if(f.type==='date')return fmtDate(v);
  if(f.type==='yn')return{yes:'Yes',no:'No',na:'N/A'}[v]||v;
  if(f.type==='multi')return(Array.isArray(v)?v:[v]).join(', ');
  if(f.type==='num'&&f.unit&&!/^[A-Za-z]/.test(String(v)))return v+' '+f.unit;
  return String(v);
}
const unitLabel=f=>f.unit?f.label+' ('+f.unit+')':f.label;

async function build(o){
  const PL=o.PDFLib||root.PDFLib;
  const{PDFDocument,StandardFonts,rgb}=PL;
  const{FORMS,CIRCUIT,TESTS,MW_EXTRA,BOARD,INSPECT,MARK_WORDS}=F();
  const form=FORMS[o.formId],cert=o.cert||{data:{}},D=cert.data||{},blank=!!o.blank,co=o.company||{};
  const doc=await PDFDocument.create();
  doc.setTitle(form.name+(blank?' (blank)':''));doc.setCreator((o.appName||'App')+' '+(o.version||''));doc.setProducer('pdf-lib');
  const font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),ital=await doc.embedFont(StandardFonts.TimesRomanItalic);
  const ink=rgb(...BLACK),grey=rgb(.35,.35,.35);
  const acro=blank?doc.getForm():null;let fieldCount=0;
  const pages=[];let pg,W,H,y;
  let logo=null;
  if(!blank&&co.logo&&co.logo.length){try{logo=/png/i.test(co.logo_mime||'')?await doc.embedPng(co.logo):await doc.embedJpg(co.logo);}catch(e){logo=null;}}

  function newPage(land){
    const size=land?[A4[1],A4[0]]:A4;pg=doc.addPage(size);[W,H]=size;pages.push(pg);
    pg.drawText(clean(form.name),{x:M,y:H-M-12,size:13,font:bold,color:ink});
    const no=blank?'':(cert.number||'DRAFT');
    pg.drawText(clean(no?'No. '+no:'No. ______________'),{x:W-M-170,y:H-M-12,size:9,font:bold,color:ink});
    pg.drawLine({start:{x:M,y:H-M-20},end:{x:W-M,y:H-M-20},thickness:1.2,color:ink});
    y=H-M-28;
    if(!blank&&cert.status!=='issued'){
      pg.drawText('DRAFT - NOT A CERTIFICATE',{x:W/2-150,y:H/2,size:28,font:bold,color:rgb(.82,.82,.82),rotate:PL.degrees(30)});
    }
  }
  const CW=()=>W-2*M;
  function need(h,land){if(y-h<M+FOOT)newPage(land);}
  function heading(text,land){
    need(40,land);
    pg.drawText(clean(text),{x:M,y:y-11,size:10,font:bold,color:ink});
    y-=15;
  }
  function textField(name,x,yTop,w,h,multi,size){
    const f=acro.createTextField(name.replace(/[.]/g,'_')+'_'+(++fieldCount));
    if(multi)f.enableMultiline();
    f.addToPage(pg,{x:x+1.5,y:yTop-h+1,width:w-3,height:h-2-(multi?0:0),borderWidth:0,font});
    f.setFontSize(size||8);
    return f;
  }
  function hint(f){
    if(f.type==='choice')return f.opts.join('  /  ');
    if(f.type==='multi')return f.opts.join('  /  ')+'  (tick all that apply)';
    if(f.type==='yn')return'Yes  /  No  /  N/A';
    return'';
  }
  /* one boxed cell: small label at the top, value underneath */
  function cellH(f,w){
    if(f.type==='fixed')return 6+wrap(f.text,font,8,w-8).length*10;
    const labelLines=wrap(unitLabel(f),font,6.3,w-6).length;
    let h=6+labelLines*7.5;
    if(blank){const hl=hint(f);if(hl)h+=wrap(hl,font,6,w-6).length*7.2;h+=f.type==='area'?32:f.type==='sig'?26:13;}
    else{
      const v=show(f,D[f.id]);
      if(f.type==='sig')h+=28;
      else h+=Math.max(1,wrap(v||' ',font,9,w-6).length)*11+2+(f.type==='area'?6:0);
    }
    return Math.max(h,f.type==='area'?(blank?50:30):22);
  }
  function drawCell(f,x,w,h,prefix){
    const top=y;
    if(f.type==='fixed'){
      let yy=top-11;wrap(f.text,font,8,w-8).forEach(l=>{pg.drawText(l,{x:x+4,y:yy,size:8,font,color:ink});yy-=10;});
      return;
    }
    pg.drawRectangle({x,y:top-h,width:w,height:h,borderColor:ink,borderWidth:0.5});
    let yy=top-7.5;
    wrap(unitLabel(f),font,6.3,w-6).forEach(l=>{pg.drawText(l,{x:x+3,y:yy,size:6.3,font,color:grey});yy-=7.5;});
    if(blank){
      const hl=hint(f);if(hl)wrap(hl,font,6,w-6).forEach(l=>{pg.drawText(l,{x:x+3,y:yy,size:6,font:ital,color:grey});yy-=7.2;});
      textField((prefix||'')+f.id,x,yy+4,w,(yy+4)-(top-h)-1,f.type==='area',f.type==='sig'?12:8);
      return;
    }
    if(f.type==='sig'){drawSig(D[f.id],D[f.id==='auth_sig'?'auth':'eng'],x+3,yy-1,w-6,h-(top-yy)-3);return;}
    const v=show(f,D[f.id]);
    yy-=3;wrap(v,font,9,w-6).forEach(l=>{pg.drawText(l,{x:x+3,y:yy-5,size:9,font,color:ink});yy-=11;});
  }
  function drawSig(v,name,x,yTop,w,h){
    if(typeof v==='string'&&v.startsWith('ink:')&&root.inkFit){
      const path=root.inkFit(v,w,h);if(path)pg.drawSvgPath(path,{x,y:yTop,borderColor:rgb(0,0,.35),borderWidth:1.1});
    }else if(v==='typed'&&name){
      pg.drawText(clean(name),{x:x+2,y:yTop-h/2-4,size:15,font:ital,color:rgb(0,0,.35)});
    }
  }
  function grid(fields,prefix,land){
    let row=[],sum=0;
    const flush=()=>{
      if(!row.length)return;
      const cw=CW(),ws=row.map(f=>f.w/sum*cw),hs=row.map((f,i)=>cellH(f,ws[i])),h=Math.max(...hs);
      need(h,land);let x=M;row.forEach((f,i)=>{drawCell(f,x,ws[i],h,prefix);x+=ws[i];});y-=h;row=[];sum=0;
    };
    fields.forEach(f=>{if(f.type==='fixed'){flush();const h=cellH(f,CW());need(h,land);drawCell(f,M,CW(),h);y-=h;return;}
      if(sum+f.w>1.001)flush();row.push(f);sum+=f.w;if(sum>0.999)flush();});
    flush();y-=6;
  }
  function section(sec){heading(sec.title);grid(sec.fields,sec.id+'.');}

  /* tables */
  function table(cols,rows,opts){
    /* cols: [{label,w,get(row)}] ; rows: array or a count of empty rows */
    const land=opts.land,rh=opts.rowH||14,hs=opts.headSize||6;
    const drawHead=()=>{
      const cw=CW(),tw=cols.reduce((s,c)=>s+c.w,0);let x=M;
      const lines=cols.map(c=>wrap(c.label,bold,hs,c.w/tw*cw-3));const hh=Math.max(...lines.map(l=>l.length))*(hs+1.5)+5;
      need(hh+rh,land);
      cols.forEach((c,i)=>{const w=c.w/tw*cw;pg.drawRectangle({x,y:y-hh,width:w,height:hh,borderColor:ink,borderWidth:0.5});
        let yy=y-hs-1.5;lines[i].forEach(l=>{pg.drawText(l,{x:x+1.5,y:yy,size:hs,font:bold,color:ink});yy-=hs+1.5;});x+=w;});
      y-=hh;
    };
    drawHead();
    const list=Array.isArray(rows)?rows:Array.from({length:rows},()=>null);
    list.forEach((r,ri)=>{
      const cw=CW(),tw=cols.reduce((s,c)=>s+c.w,0);
      const vals=cols.map(c=>r?clean(c.get(r)):'');
      const lines=vals.map((v,i)=>wrap(v,font,opts.size||7,cols[i].w/tw*cw-3));
      const h=Math.max(rh,Math.max(...lines.map(l=>l.length))*((opts.size||7)+2)+5);
      if(y-h<M+FOOT){newPage(land);if(opts.title)heading(opts.title+' (continued)',land);drawHead();}
      let x=M;cols.forEach((c,i)=>{const w=c.w/tw*cw;pg.drawRectangle({x,y:y-h,width:w,height:h,borderColor:ink,borderWidth:0.5});
        if(blank&&(!r||c.fill))textField((opts.name||'t')+'.'+ri+'.'+i,x,y,w,h,false,7);
        else if(blank&&c.fill){}
        else if(c.tick&&vals[i]==='OK')tick(x+w/2-4,y-h/2-3);
        else{let yy=y-(opts.size||7)-3;lines[i].forEach(l=>{pg.drawText(l,{x:x+1.5,y:yy,size:opts.size||7,font,color:ink});yy-=(opts.size||7)+2;});}
        x+=w;});
      y-=h;
    });
    y-=8;
  }
  function tick(x,yy){pg.drawLine({start:{x,y:yy+3},end:{x:x+3,y:yy},thickness:1.2,color:ink});pg.drawLine({start:{x:x+3,y:yy},end:{x:x+8,y:yy+7},thickness:1.2,color:ink});}
  const short=f=>(f.short||f.label)+(f.unit&&!/(mm|ohm| A$|mA|kA|ms|V$)/.test(f.short||'')?' ('+f.unit+')':'');

  function mwCircuits(sec){
    heading(sec.title);
    const list=blank?[{},{},{}]:(cert.circuits&&cert.circuits.length?cert.circuits:[{}]);
    const rows=[...MW_EXTRA,...CIRCUIT,...TESTS];
    const cols=[{label:'Item',w:2.4,get:r=>unitLabel(r)},...list.map((c,i)=>({label:'Circuit '+(i+1),w:1.6,get:f=>show(f,c[f.id])}))];
    if(blank){
      /* labels are printed, the circuit columns are fillable */
      const cw=CW(),tw=cols.reduce((s,c)=>s+c.w,0);
      table(cols.map(c=>c),0,{});y+=8;
      rows.forEach((f,ri)=>{
        need(13);let x=M;
        cols.forEach((c,i)=>{const w=c.w/tw*cw;pg.drawRectangle({x,y:y-13,width:w,height:13,borderColor:ink,borderWidth:0.5});
          if(i===0)pg.drawText(clean(unitLabel(f)),{x:x+2,y:y-9,size:6.5,font,color:ink});else textField('c'+i+'.'+f.id,x,y,w,13,false,7);x+=w;});
        y-=13;
      });
      y-=8;return;
    }
    table(cols,rows,{size:7,rowH:12});
    const warn=zsNotes(list);if(warn.length){need(12*warn.length);warn.forEach(l=>{pg.drawText(clean(l),{x:M,y:y-8,size:7,font:ital,color:ink});y-=11;});y-=4;}
  }
  function zsNotes(list){
    const out=[];list.forEach((c,i)=>{const zs=parseFloat(c.zs),mx=parseFloat(c.zs_max);if(isFinite(zs)&&isFinite(mx)&&zs>mx)out.push('Note: circuit '+(c.no||i+1)+' measured Zs '+c.zs+' ohms is higher than the maximum of '+c.zs_max+' ohms entered by the electrician.');});return out;
  }
  function boards(){
    const list=blank?[{circuits:[]}]:(cert.boards&&cert.boards.length?cert.boards:[{circuits:[]}]);
    list.forEach((b,bi)=>{
      newPage(true);
      heading('Board '+(blank?'______':(b.ref||bi+1))+': details',true);
      const keep=D;const bd=b;
      /* board fields use the grid, reading from the board */
      const saveD=Object.assign({},D);Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bd);
      grid(BOARD,'b'+bi+'.',true);
      Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,saveD);
      const cs=b.circuits||[];
      const detail=CIRCUIT.map(f=>({label:short(f),w:f.id==='desc'?5:f.id==='wiring'?3:1.3,get:r=>show(f,r[f.id])}));
      heading('Board '+(blank?'______':(b.ref||bi+1))+': circuit details',true);
      table(detail,blank?16:cs,{land:true,title:'Circuit details',name:'b'+bi+'d'});
      const tests=[{label:'No.',w:1,get:r=>r.no||''},{label:'Description',w:3.5,get:r=>r.desc||''},...TESTS.map(f=>({label:short(f),w:f.id==='remarks'?4:1.3,get:r=>show(f,r[f.id])}))];
      newPage(true);heading('Board '+(blank?'______':(b.ref||bi+1))+': test results',true);
      table(tests,blank?22:cs,{land:true,title:'Test results',name:'b'+bi+'t'});
      if(!blank){const w=zsNotes(cs);w.forEach(l=>{need(12,true);pg.drawText(clean(l),{x:M,y:y-8,size:7,font:ital,color:ink});y-=11;});}
    });
  }
  function inspect(){
    newPage();heading('Schedule of inspections');
    const key='Marks: OK = acceptable, C1 = danger present, C2 = potentially dangerous, C3 = improvement recommended, FI = further investigation advised, N/V = not verified, LIM = limitation, N/A = not applicable.';
    wrap(key,font,7.5,CW()).forEach(l=>{pg.drawText(l,{x:M,y:y-8,size:7.5,font,color:ink});y-=10;});y-=4;
    const marks=cert.inspect||{};
    INSPECT.forEach((g,gi)=>{
      need(30);pg.drawText(clean(g.g),{x:M,y:y-9,size:8.5,font:bold,color:ink});y-=12;
      table([{label:'Item',w:0.7,get:r=>r[0]},{label:'Check',w:8,get:r=>r[1]},{label:'Outcome',w:1.2,tick:true,fill:true,get:r=>{const v=marks[r[0]];return v==='ok'?'OK':v==='NV'?'N/V':v==='NA'?'N/A':v||'';}}],
        g.items,{size:7.5,rowH:13,name:'i'+gi,blankCols:[2]});
    });
  }
  function observations(){
    heading('Observations');
    const order={C1:0,C2:1,C3:2,FI:3};
    const obs=(cert.obs||[]).slice().sort((p,q)=>(order[p.code]??9)-(order[q.code]??9));
    if(!blank&&!obs.length){need(14);pg.drawText('No observations recorded.',{x:M,y:y-9,size:9,font,color:ink});y-=18;return;}
    table([{label:'No.',w:0.6,get:(r)=>String(obs.indexOf(r)+1)},{label:'What was found',w:7,get:r=>r.text||''},{label:'Code',w:0.8,get:r=>r.code||''},{label:'Schedule item',w:1,get:r=>r.ref||''}],
      blank?10:obs,{size:8,rowH:blank?22:14,title:'Observations',name:'obs'});
    if(!blank){const n=k=>obs.filter(x=>x.code===k).length;need(12);pg.drawText(clean('Totals: C1 '+n('C1')+'   C2 '+n('C2')+'   C3 '+n('C3')+'   FI '+n('FI')),{x:M,y:y-8,size:8,font:bold,color:ink});y-=16;}
  }
  function issuer(){
    /* who issued it: from the electrician's profile */
    const lines=blank?['Business name, address, phone, email','Registration scheme and number']:
      [co.name,(co.address||'').replace(/\n/g,', ')+(co.postcode?' '+co.postcode:''),[co.phone,co.email].filter(Boolean).join('   '),co.scheme?(co.scheme+(co.reg?' no. '+co.reg:'')):''].filter(Boolean);
    const h=Math.max(logo?44:0,8+lines.length*10+4,blank?40:0);need(h);
    pg.drawRectangle({x:M,y:y-h,width:CW(),height:h,borderColor:ink,borderWidth:0.5});
    pg.drawText('Issued by',{x:M+3,y:y-8,size:6.3,font,color:grey});
    if(blank){textField('issuer',M,y-10,CW(),h-10,true,8);}
    else{let yy=y-18;lines.forEach((l,i)=>{pg.drawText(clean(l),{x:M+3,y:yy,size:i?8:9.5,font:i?font:bold,color:ink});yy-=10;});
      if(logo){const s=Math.min(110/logo.width,38/logo.height);pg.drawImage(logo,{x:W-M-logo.width*s-4,y:y-h+3,width:logo.width*s,height:logo.height*s});}}
    y-=h+8;
  }
  function notes(){
    heading('Notes for the customer');
    form.notes.forEach(t=>{const l=wrap(t,font,8.5,CW()-12);need(l.length*11+4);pg.drawText('-',{x:M+2,y:y-9,size:8.5,font,color:ink});l.forEach(s=>{pg.drawText(s,{x:M+12,y:y-9,size:8.5,font,color:ink});y-=11;});y-=4;});
  }

  /* ---- the order things are printed ---- */
  newPage();issuer();
  const S=id=>form.sections.find(s=>s.id===id);
  if(form.id==='mw'){
    section(S('job'));section(S('work'));section(S('supply'));mwCircuits(S('circuits'));section(S('sign'));notes();
  }else{
    section(S('people'));section(S('summary'));section(S('sign'));
    section(S('history'));section(S('extent'));section(S('supply'));section(S('earth'));section(S('main'));
    observations();inspect();boards();newPage();notes();
  }

  /* page numbers and footer on every page */
  const total=pages.length,ver=(o.appName||'')+' '+(o.version||'');
  pages.forEach((p,i)=>{
    const[pw]=[p.getWidth()];
    p.drawLine({start:{x:M,y:M+14},end:{x:pw-M,y:M+14},thickness:0.5,color:ink});
    p.drawText('Page '+(i+1)+' of '+total,{x:pw-M-48,y:M+4,size:7.5,font:bold,color:ink});
    p.drawText(clean((blank?'Blank form':'Made with')+' '+ver+'. Beta: form wording not yet checked by a qualified electrician.'),{x:M,y:M+4,size:6.5,font,color:grey});
  });
  if(acro)acro.updateFieldAppearances(font);
  return doc.save();
}

const api={build,clean,wrap};
root.OhmPdf=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
