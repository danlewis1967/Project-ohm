"use strict";
/* Project Ohm (working name). Screens, forms and records. */
const {FORMS,CIRCUIT,TESTS,MW_EXTRA,BOARD,INSPECT,MARKS,CODES}=self.OhmForms;
const APP=self.APP_NAME,VER=self.APP_VERSION;
let customers=[],certs=[],profile=null;
const defProfile=()=>({co:{name:'',address:'',postcode:'',phone:'',email:'',scheme:'',reg:'',logo:null,logo_mime:''},co2:null,
  engineers:[],instruments:[],favs:['mw','eicr'],seq:{},letter:'A',remember:{}});
async function loadAll(){
  customers=(await getAll('customers')).sort((a,b)=>(a.name||'').localeCompare(b.name||'',undefined,{sensitivity:'base'}));
  certs=(await getAll('certs')).sort((a,b)=>(b.updated||'').localeCompare(a.updated||''));
  profile=Object.assign(defProfile(),await kvGet('profile')||{});
}
async function saveProfile(){await kvSet('profile',profile);dataChanged();}
async function saveCustomer(c){c.updated=now();await put('customers',c);await loadAll();dataChanged();}
async function saveCert(c){c.updated=now();await put('certs',c);const i=certs.findIndex(x=>x.id===c.id);if(i<0)certs.unshift(c);else certs[i]=c;dataChanged();}
const custOf=c=>customers.find(x=>x.id===c.customer_id);
const engDefault=()=>profile.engineers[0]||{name:'',position:''};
const fullAddr=c=>[c.address,c.postcode].filter(Boolean).join('\n');
const certTitle=c=>(FORMS[c.form]||{}).short+' '+(c.number||'(draft)');

/* ---------- start-up ---------- */
async function start(){
  await loadAll();
  window.addEventListener('hashchange',render);
  await initFolder();
  render();
  if('serviceWorker' in navigator&&location.protocol!=='file:'){
    const hadOne=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(r=>{
      r.addEventListener('updatefound',()=>{const w=r.installing;w&&w.addEventListener('statechange',()=>{if(w.state==='activated'&&hadOne)showBanner('A new version is ready.',btn('Reload','primary small',()=>location.reload()));});});
    }).catch(e=>console.warn('offline copy',e));
  }
}
function showBanner(text,action){const b=$('#banner');b.replaceChildren(el('span',{text}),action||'');b.classList.remove('hidden');}

/* ---------- router ---------- */
function go(h){if(location.hash==='#'+h)render();else location.hash=h;}
async function render(){
  const main=$('#main');main.replaceChildren();window.scrollTo(0,0);
  drawTop();
  if(!ls.get('terms'))return betaScreen(main);
  const [r,id,extra]=(location.hash.slice(1)||'home').split('/');
  try{
    if(r==='cert')return certScreen(main,id,extra);
    if(r==='customers')return customersScreen(main);
    if(r==='customer')return customerScreen(main,id);
    if(r==='settings')return settingsScreen(main);
    if(r==='backup')return backupScreen(main);
    if(r==='blanks')return blanksScreen(main);
    if(r==='about')return aboutScreen(main);
    return homeScreen(main);
  }catch(e){console.error(e);main.append(el('p',{class:'warn',text:'Something went wrong: '+e.message}));}
}
function drawTop(){
  const top=$('#top');const cur=(location.hash.slice(1)||'home').split('/')[0];
  const link=(h,t)=>el('a',{href:'#'+h,class:cur===h||(h==='customers'&&cur==='customer')?'on':''},t);
  top.replaceChildren(el('div',{class:'brand'},el('b',{text:APP}),el('span',{class:'ver',text:'v'+VER+' beta'})),
    el('nav',{},link('home','Home'),link('customers','Customers'),link('settings','Settings'),link('backup','Backup')));
}

/* ---------- beta notice ---------- */
function betaScreen(main){
  main.append(el('div',{class:'card'},
    el('h2',{text:'Before you start'}),
    el('p',{text:APP+' is a working name. This is a beta test version.'}),
    el('p',{},el('b',{text:'A qualified electrician must check these forms before they are used for real work. '}),'The wording and layout are our own and have not yet been checked against BS 7671:2018+A4:2026.'),
    el('p',{text:'The app only records your decisions. It does not test anything, and it never decides a result for you. You are responsible for every reading, code and certificate.'}),
    el('p',{text:'Your customers and certificates are kept on this device only. Nothing is sent to us. Backups go where you choose, so please save one regularly.'}),
    btn('I understand','primary big',()=>{ls.set('terms',now());render();})));
}

/* ---------- home ---------- */
function homeScreen(main){
  if(!profile.co.name||!profile.engineers.length)main.append(el('div',{class:'card notice'},el('p',{},el('b',{text:'First, add your business and your name. '}),'They fill in every certificate for you.'),btn('Open Settings','primary',()=>go('settings'))));
  backupNudge(main);
  main.append(el('h2',{text:'Start a certificate'}));
  const favs=profile.favs.filter(f=>FORMS[f]);
  const tiles=el('div',{class:'tiles'});
  (favs.length?favs:Object.keys(FORMS)).forEach(f=>tiles.append(el('button',{class:'tile',type:'button',onclick:()=>newCertFlow(f)},el('b',{text:FORMS[f].name}),el('span',{text:FORMS[f].blurb}))));
  main.append(tiles,el('p',{},btn('All forms and favourites','',allFormsSheet)));
  const due=dueList();
  if(due.length){main.append(el('h2',{text:'Due soon'}));const l=el('div',{class:'list'});due.forEach(d=>l.append(row(d.cust.name,d.label,()=>go('customer/'+d.cust.id),d.late?'late':'')));main.append(l);}
  const drafts=certs.filter(c=>c.status!=='issued').slice(0,8),recent=certs.filter(c=>c.status==='issued').slice(0,8);
  if(drafts.length){main.append(el('h2',{text:'Not finished'}));const l=el('div',{class:'list'});drafts.forEach(c=>l.append(certRow(c)));main.append(l);}
  if(recent.length){main.append(el('h2',{text:'Recently issued'}));const l=el('div',{class:'list'});recent.forEach(c=>l.append(certRow(c)));main.append(l);}
}
function row(title,sub,fn,cls){return el('button',{class:'row '+(cls||''),type:'button',onclick:fn},el('b',{text:title||'(no name)'}),el('span',{text:sub||''}));}
function certRow(c){const cu=custOf(c);return row((FORMS[c.form]||{}).name,(cu?cu.name:'No customer')+' · '+(c.number||'draft')+' · '+fmtD((c.updated||'').slice(0,10)),()=>go('cert/'+c.id),c.status==='issued'?'':'draft');}
function backupNudge(main){
  if(!customers.length&&!certs.length)return;
  const last=ls.get('lastBackup'),days=last?Math.floor((Date.now()-Date.parse(last))/864e5):null;
  if(days!==null&&days<14)return;
  main.append(el('div',{class:'card notice'},el('p',{text:days===null?'You have not saved a backup yet. If this device is lost, your records go with it.':'Your last backup was '+days+' days ago.'}),btn('Save a backup now','primary',makeBackup)));
}
function dueList(){
  const out=[],soon=Date.now()+60*864e5;
  customers.filter(c=>!c.archived).forEach(cu=>{
    const last=certs.filter(c=>c.customer_id===cu.id&&c.form==='eicr'&&c.status==='issued'&&c.data.next).sort((a,b)=>(b.data.sign_date||'').localeCompare(a.data.sign_date||''))[0];
    if(!last)return;const t=Date.parse(last.data.next);if(t<=soon)out.push({cust:cu,late:t<Date.now(),t,label:'EICR due '+fmtD(last.data.next)});
  });
  return out.sort((a,b)=>a.t-b.t);
}
function allFormsSheet(){
  sheet('All forms',(sh,close)=>{
    sh.append(el('p',{class:'muted',text:'Tap the star to keep a form on your Home screen. More forms are coming soon.'}));
    Object.values(FORMS).forEach(f=>{
      const on=profile.favs.includes(f.id);
      sh.append(el('div',{class:'formrow'},
        btn(on?'★':'☆','star',async()=>{profile.favs=on?profile.favs.filter(x=>x!==f.id):[...profile.favs,f.id];await saveProfile();close();allFormsSheet();render();},{'aria-label':(on?'Remove from':'Add to')+' favourites'}),
        el('button',{class:'row',type:'button',onclick:()=>{close();newCertFlow(f.id);}},el('b',{text:f.name}),el('span',{text:f.blurb}))));
    });
    sh.append(el('div',{class:'bar end'},btn('Close','',close)));
  });
}

/* ---------- customers ---------- */
function customersScreen(main){
  let showArch=false,q='';
  const list=el('div',{class:'list'});
  const draw=()=>{list.replaceChildren();const ql=q.toLowerCase();
    customers.filter(c=>(showArch||!c.archived)&&(!ql||[c.name,c.address,c.postcode,c.phone,c.email].join(' ').toLowerCase().includes(ql)))
      .forEach(c=>list.append(row(c.name+(c.archived?' (archived)':''),[String(c.address||'').split('\n')[0],c.postcode].filter(Boolean).join(', '),()=>go('customer/'+c.id))));
    if(!list.children.length)list.append(el('p',{class:'muted',text:customers.length?'No customers match.':'No customers yet. They are added when you start a certificate, or here.'}));};
  const search=el('input',{type:'search',placeholder:'Search name, address, postcode, phone',class:'big','aria-label':'Search customers'});search.oninput=()=>{q=search.value;draw();};
  const arch=el('input',{type:'checkbox',id:'arch'});arch.onchange=()=>{showArch=arch.checked;draw();};
  main.append(el('h2',{text:'Customers'}),el('div',{class:'bar'},btn('Add a customer','primary',()=>editCustomer(null,c=>go('customer/'+c.id))),btn('Find duplicates','',duplicatesSheet)),
    search,el('label',{class:'check'},arch,' Show archived customers'),list);
  draw();
}
const CUST_F=[['name','Name or company'],['address','Address'],['postcode','Postcode'],['phone','Phone'],['email','Email'],['notes','Notes (only for you, never printed)']];
function editCustomer(c,done){
  const isNew=!c;c=c?clone(c):{id:uid(),created:now()};
  sheet(isNew?'New customer':'Edit customer',(sh,close)=>{
    const form=el('form',{class:'stack'});
    CUST_F.forEach(([k,l])=>{const i=k==='address'||k==='notes'?el('textarea',{name:k,rows:3}):el('input',{name:k,type:k==='email'?'email':k==='phone'?'tel':'text'});i.value=c[k]||'';form.append(el('label',{},el('span',{text:l}),i));});
    form.onsubmit=async e=>{e.preventDefault();const fd=new FormData(form);CUST_F.forEach(([k])=>c[k]=String(fd.get(k)||'').trim());c.postcode=fmtPostcode(c.postcode);
      if(!c.name){toast('Type a name',true);return;}await saveCustomer(c);close();done&&done(c);};
    form.append(el('div',{class:'bar end'},btn('Cancel','',close),el('button',{class:'btn primary',type:'submit'},'Save')));
    sh.append(form);
  });
}
function customerScreen(main,id){
  const c=customers.find(x=>x.id===id);if(!c){main.append(el('p',{text:'Customer not found.'}));return;}
  const mine=certs.filter(x=>x.customer_id===c.id);
  main.append(el('h2',{text:c.name+(c.archived?' (archived)':'')}),
    el('p',{class:'pre',text:[fullAddr(c),c.phone,c.email].filter(Boolean).join('\n')}),
    c.notes?el('p',{class:'muted pre',text:'Notes: '+c.notes}):'',
    el('div',{class:'bar'},btn('Edit details','',()=>editCustomer(c,()=>render())),
      btn(c.archived?'Bring back from archive':'Archive','',async()=>{c.archived=!c.archived;await saveCustomer(c);toast(c.archived?'Archived. Nothing was deleted.':'Back in your list');render();}),
      btn('Merge with another customer','',()=>pickMergePartner(c))));
  main.append(el('h3',{text:'New certificate for this customer'}));
  const b=el('div',{class:'tiles'});Object.values(FORMS).forEach(f=>{const prev=lastCert(c.id,f.id);
    b.append(el('button',{class:'tile',type:'button',onclick:()=>prev?renewOrFresh(f.id,c,prev):createCert(f.id,c)},el('b',{text:(prev?'Renew ':'New ')+f.short}),el('span',{text:prev?'Starts from '+(prev.number||'the last one')+'. Readings left blank.':f.blurb})));});
  main.append(b,el('h3',{text:'Certificates'}));
  const l=el('div',{class:'list'});mine.forEach(x=>l.append(certRow(x)));if(!mine.length)l.append(el('p',{class:'muted',text:'None yet.'}));main.append(l);
}
const lastCert=(custId,form)=>certs.filter(x=>x.customer_id===custId&&x.form===form&&x.status==='issued').sort((a,b)=>(b.issued||'').localeCompare(a.issued||''))[0];

/* ---------- merge duplicates ---------- */
const normName=s=>(s||'').toLowerCase().replace(/\b(mr|mrs|ms|miss|dr|mx)\b\.?/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const normPost=s=>(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
function sameCustomer(a,b){
  if(a.email&&b.email&&a.email.trim().toLowerCase()===b.email.trim().toLowerCase())return'same email';
  const da=(a.phone||'').replace(/\D/g,''),db=(b.phone||'').replace(/\D/g,'');if(da.length>=7&&da===db)return'same phone number';
  const na=normName(a.name),nb=normName(b.name),pa=normPost(a.postcode),pb=normPost(b.postcode);
  if(na&&na===nb&&(!pa||!pb||pa===pb))return'same name';
  if(pa&&pa===pb&&normName(a.address).slice(0,12)===normName(b.address).slice(0,12)&&normName(a.address))return'same address';
  return'';
}
function duplicatesSheet(){
  const pairs=[];for(let i=0;i<customers.length;i++)for(let j=i+1;j<customers.length;j++){const w=sameCustomer(customers[i],customers[j]);if(w)pairs.push([customers[i],customers[j],w]);}
  sheet('Possible duplicates',(sh,close)=>{
    if(!pairs.length)sh.append(el('p',{text:'No likely duplicates found.'}));
    pairs.forEach(([a,b,w])=>sh.append(el('div',{class:'card'},el('p',{},el('b',{text:a.name}),' and ',el('b',{text:b.name}),' ('+w+')'),btn('Compare and merge','primary',()=>{close();mergeScreen(a,b);}))));
    sh.append(el('div',{class:'bar end'},btn('Close','',close)));
  });
}
function pickMergePartner(c){
  sheet('Merge '+c.name+' with',(sh,close)=>{const l=el('div',{class:'list'});customers.filter(x=>x.id!==c.id).forEach(x=>l.append(row(x.name,x.postcode,()=>{close();mergeScreen(c,x);})));sh.append(l,el('div',{class:'bar end'},btn('Cancel','',close)));});
}
function mergeScreen(a,b){
  sheet('Merge two customers',(sh,close)=>{
    let keep=a,other=b;const picks={};
    const body=el('div');
    const draw=()=>{body.replaceChildren(el('p',{text:'Keep which record? Certificates from both end up on the one you keep. Blank details are filled from the other.'}),
      el('div',{class:'bar'},btn('Keep '+a.name,keep===a?'primary':'',()=>{keep=a;other=b;draw();}),btn('Keep '+b.name,keep===b?'primary':'',()=>{keep=b;other=a;draw();})));
      CUST_F.forEach(([k,l])=>{const x=(keep[k]||'').trim(),y=(other[k]||'').trim();if(!x||!y||x===y)return;
        body.append(el('div',{class:'mergerow'},el('span',{class:'muted',text:l}),btn(x,picks[k]!=='other'?'primary small':'small',()=>{picks[k]='keep';draw();}),btn(y,picks[k]==='other'?'primary small':'small',()=>{picks[k]='other';draw();})));});};
    draw();
    sh.append(body,el('div',{class:'bar end'},btn('Cancel','',close),btn('Merge','primary',async()=>{
      const before={customers:[clone(a),clone(b)],certs:certs.filter(c=>c.customer_id===other.id).map(c=>c.id),otherId:other.id,keepId:keep.id};
      await kvSet('lastMerge',before);
      const out=clone(keep);CUST_F.forEach(([k])=>{if(!out[k]&&other[k])out[k]=other[k];if(picks[k]==='other')out[k]=other[k];});out.archived=keep.archived&&other.archived;
      for(const c of certs.filter(c=>c.customer_id===other.id)){c.customer_id=keep.id;await saveCert(c);}
      for(const p of (await getAll('photos')).filter(p=>p.cust===other.id)){p.cust=keep.id;await put('photos',p);}
      await saveCustomer(out);await del('customers',other.id);await loadAll();close();
      toast('Merged.');go('customer/'+keep.id);
      showBanner('Customers merged.',btn('Undo','small',undoMerge));
    })));
  },true);
}
async function undoMerge(){
  const m=await kvGet('lastMerge');if(!m)return;
  for(const c of m.customers)await put('customers',c);
  for(const id of m.certs){const c=certs.find(x=>x.id===id);if(c){c.customer_id=m.otherId;await saveCert(c);}}
  for(const p of (await getAll('photos')).filter(p=>m.certs.includes(p.cert))){p.cust=m.otherId;await put('photos',p);}
  await kvSet('lastMerge',null);await loadAll();$('#banner').classList.add('hidden');toast('Merge undone');render();
}

/* ---------- making certificates ---------- */
function newCertFlow(formId){
  sheet('Who is it for?',(sh,close)=>{
    const q=el('input',{type:'search',class:'big',placeholder:'Search customers','aria-label':'Search customers'});
    const l=el('div',{class:'list'});
    const draw=()=>{l.replaceChildren();const s=q.value.toLowerCase();customers.filter(c=>!c.archived&&(!s||(c.name+' '+(c.address||'')+' '+(c.postcode||'')).toLowerCase().includes(s))).slice(0,30)
      .forEach(c=>l.append(row(c.name,[String(c.address||'').split('\n')[0],c.postcode].filter(Boolean).join(', '),()=>{close();const prev=lastCert(c.id,formId);prev?renewOrFresh(formId,c,prev):createCert(formId,c);})));};
    q.oninput=draw;draw();
    sh.append(btn('New customer','primary',()=>{close();editCustomer(null,c=>createCert(formId,c));}),q,l,el('div',{class:'bar end'},btn('Cancel','',close)));
  });
}
function renewOrFresh(formId,cust,prev){
  sheet('Start from last time?',(sh,close)=>{
    sh.append(el('p',{text:cust.name+' had a '+FORMS[formId].short+' ('+(prev.number||'')+'). Renewing copies the installation details and the circuit list. Every reading, inspection mark, observation and result is left blank, to be done again on the day.'}),
      el('div',{class:'bar end'},btn('Start fresh','',()=>{close();createCert(formId,cust);}),btn('Renew from last time','primary',()=>{close();createCert(formId,cust,prev);})));
  });
}
function autoValue(f,cust){
  const e=engDefault(),co=profile.co;
  switch(f.auto){
    case'cust.name':return cust?cust.name:'';
    case'cust.address':return cust?fullAddr(cust):'';
    case'today':return today();
    case'todayText':return fmtD(today());
    case'eng.name':return(e.name||'').toUpperCase();
    case'eng.position':return e.position||'';
    case'co.name':return co.name||'';
    case'instruments':return profile.instruments.filter(i=>i.use!==false).map(i=>[i.make,i.serial?'serial '+i.serial:''].filter(Boolean).join(', ')).join('\n');
  }
  return undefined;
}
const KEEP_ON_RENEW={eicr:['client','client_addr','occupier','addr','premises','premises_desc','reason','reason_other','alter','alter_age','extent','limits','agreed_with','agreed_role',
  'earthing','conductors','acdc','u','u0','hz','sup_dev','sup_a','sup_ka','other_src','other_det','means','electrode','ec_mat','ec_size','mb_mat','mb_size','bonded',
  'ms_loc','ms_bs','ms_poles','ms_a','ms_v','ms_ka','ms_rcd','mr_type','mr_ma','mr_delay'],mw:['client','addr','earthing','bonded']};
const TEST_IDS=TESTS.map(f=>f.id);
async function createCert(formId,cust,prev){
  const form=FORMS[formId],data={};
  form.sections.forEach(s=>(s.fields||[]).forEach(f=>{const v=autoValue(f,cust);if(v!==undefined&&f.auto!=='number')data[f.id]=v;else if(f.def)data[f.id]=f.def;}));
  const c={id:uid(),form:formId,customer_id:cust?cust.id:null,status:'draft',created:now(),data,circuits:[],boards:[],inspect:{},obs:[]};
  if(prev){
    (KEEP_ON_RENEW[formId]||[]).forEach(k=>{if(prev.data[k]!=null&&prev.data[k]!=='')c.data[k]=clone(prev.data[k]);});
    if(formId==='eicr'){c.data.records='yes';c.data.last=prev.data.sign_date||'';
      c.boards=(prev.boards||[]).map(b=>{const nb=clone(b);nb.id=uid();['zdb','ipf','pol','phase','spd_ok'].forEach(k=>delete nb[k]);
        nb.circuits=(b.circuits||[]).map(ci=>{const n=clone(ci);n.id=uid();n._last={};TEST_IDS.forEach(k=>{if(ci[k]!=null&&ci[k]!==''&&k!=='remarks')n._last[k]=ci[k];delete n[k];});return n;});return nb;});}
    if(formId==='mw')c.circuits=(prev.circuits||[]).map(ci=>{const n=clone(ci);TEST_IDS.forEach(k=>delete n[k]);return n;});
    c.renewed_from=prev.id;
  }
  if(formId==='mw'&&!c.circuits.length)c.circuits=[{}];
  await saveCert(c);go('cert/'+c.id);
}

/* ---------- the certificate screen ---------- */
let live=null;
function steps(form){return[...form.sections.map(s=>({id:s.id,title:s.title,sec:s})),{id:'finish',title:'Check and finish'}];}
function certScreen(main,id,stepId){
  const c=certs.find(x=>x.id===id);if(!c){main.append(el('p',{text:'Certificate not found.'}));return;}
  const form=FORMS[c.form];live=c;
  const cu=custOf(c),mode=ls.get('view')||'guided',locked=c.status==='issued';
  const st=steps(form);let idx=Math.max(0,st.findIndex(s=>s.id===stepId));
  main.append(el('div',{class:'certhead'},
    el('div',{},el('h2',{text:form.name}),el('p',{class:'muted',text:(cu?cu.name:'No customer')+' · '+(c.number||'Number given when you finish')+(locked?' · Issued':' · Not finished')})),
    el('div',{class:'bar'},
      el('div',{class:'seg',role:'group','aria-label':'View'},btn('Step by step',mode==='guided'?'on':'',()=>{ls.set('view','guided');render();}),btn('Full form',mode==='full'?'on':'',()=>{ls.set('view','full');render();})),
      btn('PDF','',()=>pdfActions(c)))));
  if(locked)main.append(el('div',{class:'card notice'},el('p',{text:'This certificate has been issued, so it cannot be changed by accident.'}),
    el('div',{class:'bar'},btn('Share, save or print the PDF','primary',()=>pdfActions(c)),btn('Reopen to correct it','',async()=>{if(await confirmX('Reopen this certificate? It will show as a draft until you finish it again. The number stays the same.','Reopen')){c.status='draft';await saveCert(c);render();}}),
      btn('Turn into another form','',()=>convertSheet(c)))));
  const body=el('div',{class:locked?'locked':''});main.append(body);
  if(mode==='full'||locked){
    const jump=el('div',{class:'jump'});st.forEach(s=>jump.append(el('a',{href:'#',onclick:e=>{e.preventDefault();const t=document.getElementById('sec-'+s.id);t&&t.scrollIntoView({behavior:'smooth'});}},s.title)));
    body.append(jump);
    st.forEach(s=>{const box=el('section',{class:'card',id:'sec-'+s.id},el('h3',{text:s.title}));drawStep(box,c,form,s,locked);body.append(box);});
  }else{
    const s=st[idx];
    body.append(el('div',{class:'progress'},el('span',{text:'Step '+(idx+1)+' of '+st.length}),el('div',{class:'pbar'},el('i',{style:'width:'+Math.round((idx+1)/st.length*100)+'%'}))),
      el('div',{class:'stepchips'},...st.map((x,i)=>el('a',{href:'#cert/'+c.id+'/'+x.id,class:i===idx?'on':''},(i+1)+'. '+x.title))));
    const box=el('section',{class:'card'},el('h3',{text:s.title}));drawStep(box,c,form,s,locked);body.append(box);
    body.append(el('div',{class:'bar between sticky'},idx>0?btn('← Back','big',()=>go('cert/'+c.id+'/'+st[idx-1].id)):el('span'),
      idx<st.length-1?btn('Next →','primary big',()=>go('cert/'+c.id+'/'+st[idx+1].id)):el('span')));
  }
}
function drawStep(box,c,form,s,locked){
  if(s.id==='finish')return finishStep(box,c,form,locked);
  const sec=s.sec;
  if(sec.type==='mwcircuits')return mwCircuitsEditor(box,c,locked);
  if(sec.type==='boards')return boardsEditor(box,c,locked);
  if(sec.type==='inspect')return inspectEditor(box,c,locked);
  if(sec.type==='obs')return obsEditor(box,c,locked);
  if(sec.id==='summary')box.append(suggestBox(c));
  box.append(fieldsGrid(sec.fields,c.data,()=>saveSoon(c),locked));
}
let saveT=null;function saveSoon(c){clearTimeout(saveT);saveT=setTimeout(()=>saveCert(c),400);}
window.addEventListener('pagehide',()=>{if(live&&saveT){clearTimeout(saveT);saveCert(live);}});

/* fields */
function fieldsGrid(fields,obj,changed,locked){
  const g=el('div',{class:'grid'});
  fields.forEach(f=>g.append(fieldInput(f,obj,changed,locked)));
  return g;
}
function remember(f,v){
  if(!f.remember||!v||typeof v!=='string')return;
  const r=profile.remember[f.id]=profile.remember[f.id]||[];const i=r.indexOf(v);if(i>=0)r.splice(i,1);r.unshift(v);r.length=Math.min(r.length,12);saveProfile();
}
let dlCount=0;
function fieldInput(f,obj,changed,locked,extra){
  const wcls='w'+Math.round(f.w*12);
  if(f.type==='fixed')return el('p',{class:'fixed '+wcls,text:f.text});
  const label=el('span',{class:'lab',text:f.label+(f.unit?' ('+f.unit+')':'')+(f.req?' *':'')});
  const wrap=el('div',{class:'field '+wcls},label);
  const set=v=>{if(v===''||v==null)delete obj[f.id];else obj[f.id]=v;changed&&changed(f,v);};
  const v=obj[f.id];
  if(f.auto==='number'){wrap.append(el('div',{class:'ro',text:live&&live.number||'Given when you finish'}));return wrap;}
  if(f.type==='choice'||f.type==='yn'||f.type==='multi'){
    const opts=f.type==='yn'?[['yes','Yes'],['no','No'],['na','N/A']]:f.opts.map(o=>[o,o]);
    const box=el('div',{class:'chips'});
    const draw=()=>{box.replaceChildren(...opts.map(([k,t])=>{const cur=obj[f.id];const on=f.type==='multi'?(cur||[]).includes(k):cur===k;
      return btn(t,on?'chip on':'chip',()=>{if(locked)return;if(f.type==='multi'){let a=(obj[f.id]||[]).slice();a=on?a.filter(x=>x!==k):[...a,k];set(a.length?a:'');}else set(on?'':k);draw();},{'aria-pressed':on?'true':'false',disabled:locked||null});}));};
    draw();wrap.append(box);if(f.hint)wrap.append(el('small',{class:'muted',text:f.hint}));return wrap;
  }
  if(f.type==='sig'){
    const nameKey=f.id==='auth_sig'?'auth':'eng';
    const pv=el('div',{class:'sigbox'});
    const draw=()=>{pv.replaceChildren();const s=obj[f.id];
      if(s&&s.startsWith('ink:'))pv.append(inkSvg(s,300,90));else if(s==='typed')pv.append(el('span',{class:'typedsig',text:obj[nameKey]||''}));else pv.append(el('span',{class:'muted',text:'Not signed'}));};
    draw();
    wrap.append(pv,locked?'':el('div',{class:'bar'},btn('Sign with finger or pen','',()=>signPad(f.label,ink=>{set(ink);draw();})),btn('Use my typed name','',()=>{if(!obj[nameKey]){toast('Type the name first',true);return;}set('typed');draw();}),btn('Clear','',()=>{set('');draw();})));
    return wrap;
  }
  let input;
  if(f.type==='area'){input=el('textarea',{rows:3});}
  else{input=el('input',{type:f.type==='date'?'date':'text'});if(f.type==='num')input.setAttribute('inputmode','decimal');}
  input.value=v==null?'':v;input.disabled=!!locked;input.setAttribute('aria-label',f.label);
  if(f.caps)input.style.textTransform='uppercase';
  if(extra&&extra.last!=null)input.placeholder='Last time: '+extra.last;
  if(f.remember&&profile.remember[f.id]&&profile.remember[f.id].length&&f.type!=='area'){const id='dl'+(++dlCount);input.setAttribute('list',id);wrap.append(el('datalist',{id},...profile.remember[f.id].map(x=>el('option',{value:x}))));}
  input.oninput=()=>set(f.caps?input.value.toUpperCase():input.value);
  input.onchange=()=>remember(f,input.value);
  wrap.append(input);
  if(f.remember&&f.type==='area'&&profile.remember[f.id]&&profile.remember[f.id].length&&!locked)wrap.append(btn('Use wording from before','small',()=>{
    sheet('Wording you used before',(sh,close)=>{profile.remember[f.id].forEach(t=>sh.append(el('button',{class:'row',type:'button',onclick:()=>{input.value=t;set(t);close();}},el('span',{class:'pre',text:t}))));sh.append(el('div',{class:'bar end'},btn('Close','',close)));});}));
  if(f.hint)wrap.append(el('small',{class:'muted',text:f.hint}));
  return wrap;
}

/* Minor Works circuits (up to three) */
function mwCircuitsEditor(box,c,locked){
  box.append(el('p',{class:'muted',text:'Up to three existing circuits. A new circuit needs a full installation certificate instead.'}));
  c.circuits.forEach((ci,i)=>{
    box.append(el('div',{class:'card inner'},el('h4',{text:'Circuit '+(i+1)+(ci.desc?': '+ci.desc:'')}),
      zsWarn(ci),
      el('div',{class:'bar'},btn(locked?'View':'Fill in','primary',()=>circuitSheet(c,ci,[...MW_EXTRA,...CIRCUIT],locked,()=>render())),
        !locked&&c.circuits.length>1?btn('Remove','',async()=>{if(await confirmX('Remove circuit '+(i+1)+' from this certificate?','Remove',true)){c.circuits.splice(i,1);await saveCert(c);render();}}):'')));
  });
  if(!locked&&c.circuits.length<3)box.append(btn('Add another circuit','',async()=>{const p=c.circuits[c.circuits.length-1]||{};const n={};
    [...MW_EXTRA,'earthing'].forEach(f=>{if(f.id&&p[f.id])n[f.id]=p[f.id];});c.circuits.push(n);await saveCert(c);render();}));
}
function zsWarn(ci){
  const zs=parseFloat(ci.zs),mx=parseFloat(ci.zs_max);
  if(isFinite(zs)&&isFinite(mx)&&zs>mx)return el('p',{class:'warn',text:'Measured Zs ('+ci.zs+' ohms) is higher than the maximum you entered ('+ci.zs_max+' ohms). You decide what this means.'});
  return'';
}
function circuitSheet(c,ci,detailFields,locked,after){
  sheet('Circuit '+(ci.no||''),(sh,close)=>{
    const warnBox=el('div');const upd=()=>{warnBox.replaceChildren(zsWarn(ci));};
    const changed=()=>{upd();saveSoon(c);};
    sh.append(el('h4',{text:'Circuit details'}),fieldsGrid(detailFields,ci,changed,locked),el('h4',{text:'Test results'}),warnBox);
    const g=el('div',{class:'grid'});TESTS.forEach(f=>g.append(fieldInput(f,ci,changed,locked,{last:ci._last&&ci._last[f.id]})));sh.append(g);upd();
    sh.append(el('div',{class:'bar end'},
      locked?'':btn('Fill empty test boxes with N/A','',()=>{TESTS.forEach(f=>{if(f.id==='remarks')return;if(ci[f.id]==null||ci[f.id]==='')ci[f.id]=f.type==='yn'?'na':'N/A';});saveCert(c);close();circuitSheet(c,ci,detailFields,locked,after);}),
      btn('Done','primary',()=>{close();saveCert(c).then(after);})));
    sh.parentNode._closed=()=>{saveCert(c);};
  },true);
}

/* EICR boards */
function boardsEditor(box,c,locked){
  if(!c.boards.length&&!locked){c.boards.push({id:uid(),ref:'CU1',circuits:[]});saveCert(c);}
  c.boards.forEach((b,bi)=>{
    const card=el('div',{class:'card inner'},el('h4',{text:'Board '+(b.ref||bi+1)+(b.loc?' · '+b.loc:'')}));
    card.append(fieldsGrid(BOARD,b,()=>saveSoon(c),locked));
    const tbl=el('div',{class:'ctable'});
    (b.circuits||[]).forEach((ci,i)=>{
      const flag=zsWarn(ci)?' ⚠':'';const filled=TEST_IDS.filter(k=>ci[k]!=null&&ci[k]!=='').length;
      tbl.append(el('div',{class:'crow'},
        el('button',{class:'row',type:'button',onclick:()=>circuitSheet(c,ci,CIRCUIT,locked,()=>render())},el('b',{text:(ci.no||'?')+'  '+(ci.desc||'(no description)')+flag}),el('span',{text:[ci.ocpd_type,ci.ocpd_a?ci.ocpd_a+'A':'',ci.zs?'Zs '+ci.zs:'',filled+' of '+TEST_IDS.length+' results'].filter(Boolean).join(' · ')})),
        locked?'':el('div',{class:'mini'},btn('↑','small',async()=>{if(i>0){[b.circuits[i-1],b.circuits[i]]=[b.circuits[i],b.circuits[i-1]];await saveCert(c);render();}},{'aria-label':'Move up'}),
          btn('↓','small',async()=>{if(i<b.circuits.length-1){[b.circuits[i+1],b.circuits[i]]=[b.circuits[i],b.circuits[i+1]];await saveCert(c);render();}},{'aria-label':'Move down'}),
          btn('✕','small',async()=>{if(await confirmX('Remove circuit '+(ci.no||'')+'?','Remove',true)){b.circuits.splice(i,1);await saveCert(c);render();}},{'aria-label':'Remove'}))));
    });
    if(!(b.circuits||[]).length)tbl.append(el('p',{class:'muted',text:'No circuits yet.'}));
    card.append(el('h4',{text:'Circuits'}),tbl);
    if(!locked)card.append(el('div',{class:'bar'},
      btn('Add a circuit','primary',async()=>{b.circuits=b.circuits||[];const p=b.circuits[b.circuits.length-1]||{};const n={id:uid(),no:String((parseInt(p.no)||b.circuits.length)+1)};
        ['wiring','method','ocpd_bs','ocpd_type','ocpd_ka','rcd_bs','rcd_type','rcd_ma','rcd_a','afdd'].forEach(k=>{if(p[k])n[k]=p[k];});b.circuits.push(n);await saveCert(c);circuitSheet(c,n,CIRCUIT,false,()=>render());}),
      btn('Renumber 1, 2, 3...','',async()=>{b.circuits.forEach((x,i)=>x.no=String(i+1));await saveCert(c);render();}),
      c.boards.length>1?btn('Remove this board','',async()=>{if(await confirmX('Remove board '+(b.ref||'')+' and all its circuits?','Remove',true)){c.boards.splice(bi,1);await saveCert(c);render();}}):''));
    box.append(card);
  });
  if(!locked)box.append(btn('Add another board','',async()=>{c.boards.push({id:uid(),ref:'DB'+(c.boards.length+1),circuits:[]});await saveCert(c);render();}));
}

/* EICR inspections */
function inspectEditor(box,c,locked){
  box.append(el('p',{class:'muted',text:'Our own list, not yet checked by an electrician. Marking C1, C2, C3 or FI adds an observation for you to describe.'}));
  INSPECT.forEach(g=>{
    const card=el('div',{class:'card inner'},el('h4',{text:g.g}));
    g.items.forEach(([id,text])=>{
      const chips=el('div',{class:'chips small'});
      const draw=()=>chips.replaceChildren(...MARKS.map(([k,t])=>btn(t,c.inspect[id]===k?'chip on':'chip',async()=>{if(locked)return;
        c.inspect[id]=c.inspect[id]===k?undefined:k;if(!c.inspect[id])delete c.inspect[id];
        if(['C1','C2','C3','FI'].includes(k)&&c.inspect[id]===k&&!c.obs.some(o=>o.ref===id)){c.obs.push({id:uid(),text:'',code:k,ref:id});toast('Observation added for '+id+'. Describe it under Observations.');}
        await saveCert(c);draw();},{'aria-pressed':c.inspect[id]===k?'true':'false','aria-label':id+' '+t,disabled:locked||null})));
      draw();card.append(el('div',{class:'irow'},el('span',{},el('b',{text:id+' '}),text),chips));
    });
    if(!locked)card.append(btn('Mark the unmarked items in this group as acceptable','small',async()=>{g.items.forEach(([id])=>{if(!c.inspect[id])c.inspect[id]='ok';});await saveCert(c);render();}));
    box.append(card);
  });
}

/* EICR observations, with photos kept separately and linked */
function obsEditor(box,c,locked){
  box.append(el('p',{class:'muted',text:'You choose every code. C1 and C2 make the report unsatisfactory; C3 and FI are advice. Photos stay in the app, linked to the observation. They are not printed on the report.'}));
  c.obs.forEach((o,i)=>{
    const card=el('div',{class:'card inner'},el('h4',{text:'Observation '+(i+1)}));
    card.append(fieldsGrid([{id:'text',label:'What was found',type:'area',w:1,req:true},{id:'code',label:'Code',type:'choice',opts:['C1','C2','C3','FI'],w:2/3},{id:'ref',label:'Schedule item',type:'text',w:1/3}],o,()=>saveSoon(c),locked));
    const ph=el('div',{class:'photos'});drawPhotos(ph,c,o,locked);card.append(ph);
    if(!locked)card.append(btn('Remove observation','small',async()=>{if(await confirmX('Remove this observation?','Remove',true)){c.obs.splice(i,1);await saveCert(c);render();}}));
    box.append(card);
  });
  if(!locked)box.append(btn('Add an observation','primary',async()=>{c.obs.push({id:uid(),text:'',code:'',ref:''});await saveCert(c);render();}));
}
async function drawPhotos(ph,c,o,locked){
  const mine=(await getAll('photos')).filter(p=>p.cert===c.id&&p.obs===o.id);
  ph.replaceChildren(...mine.map(p=>{const u=URL.createObjectURL(new Blob([p.bytes],{type:'image/jpeg'}));
    return el('div',{class:'thumb'},el('img',{src:u,alt:'Photo for observation'}),locked?'':btn('✕','small',async()=>{await del('photos',p.id);dataChanged();drawPhotos(ph,c,o,locked);},{'aria-label':'Remove photo'}));}));
  if(!locked)ph.append(btn('Add photo','small',async()=>{const[f]=await pickFile('image/*');if(!f)return;
    await put('photos',{id:uid(),cert:c.id,obs:o.id,cust:c.customer_id,taken:now(),bytes:await shrinkImage(f,1600,0.82)});dataChanged();drawPhotos(ph,c,o,locked);}));
}
function suggestBox(c){
  const bad=c.obs.filter(o=>o.code==='C1'||o.code==='C2').length;
  const sug=bad?'Unsatisfactory':'Satisfactory';
  return el('div',{class:'card notice'},el('p',{},'Suggestion: ',el('b',{text:sug}),bad?' (a C1 or C2 is recorded).':' (no C1 or C2 recorded).',' You decide the result.'),
    el('p',{class:'muted',text:'Next inspection: you enter the date and the reason. For privately rented homes in England the gap must be no more than 5 years. Check the rules for your nation and the type of premises.'}));
}

/* finish */
function missing(c,form){
  const out=[];
  form.sections.forEach(s=>{(s.fields||[]).forEach(f=>{if(f.req&&(c.data[f.id]==null||c.data[f.id]===''))out.push([s.id,s.title+': '+f.label]);});});
  if(!c.data.sig)out.push(['sign','Signature']);
  if(c.form==='eicr'&&!c.data.auth_sig)out.push(['sign','Authoriser’s signature']);
  if(c.form==='mw'&&!(c.circuits||[]).some(x=>x.desc))out.push(['circuits','Describe at least one circuit']);
  if(c.form==='eicr'){if(!c.boards.some(b=>(b.circuits||[]).length))out.push(['boards','Add the circuits']);
    const unmarked=INSPECT.flatMap(g=>g.items).filter(([id])=>!c.inspect[id]).length;if(unmarked)out.push(['inspect',unmarked+' inspection items have no mark']);
    c.obs.forEach((o,i)=>{if(!o.text)out.push(['obs','Observation '+(i+1)+' has no description']);if(!o.code)out.push(['obs','Observation '+(i+1)+' has no code']);});
    const bad=c.obs.some(o=>o.code==='C1'||o.code==='C2');if(c.data.overall==='Satisfactory'&&bad)out.push(['summary','The result says Satisfactory, but a C1 or C2 is recorded']);}
  return out;
}
function finishStep(box,c,form,locked){
  if(locked){box.append(el('p',{text:'Issued on '+fmtD((c.issued||'').slice(0,10))+'.'}));return;}
  const miss=missing(c,form);
  if(miss.length){box.append(el('p',{text:'These look empty or need a look. You can still finish if you are happy:'}));
    const l=el('ul',{class:'misslist'});miss.forEach(([sid,t])=>l.append(el('li',{},el('a',{href:'#cert/'+c.id+'/'+sid},t))));box.append(l);}
  else box.append(el('p',{text:'Nothing obvious is missing.'}));
  box.append(el('p',{class:'muted',text:'The app does not judge any reading. Please look over the PDF before you finish.'}),
    el('div',{class:'bar'},btn('Look at the PDF','',()=>pdfActions(c)),btn('Finish and issue','primary big',()=>issue(c))),
    el('div',{class:'bar'},btn('Turn into another form','',()=>convertSheet(c)),btn('Delete this draft','danger',async()=>{if(await confirmX('Delete this draft for good? This cannot be undone.','Delete',true)){await del('certs',c.id);await loadAll();go('home');}})));
}
async function issue(c){
  if(!c.number){
    const p=FORMS[c.form].prefix,yy=String(new Date().getFullYear()).slice(2),k=p+'-'+yy;
    profile.seq[k]=(profile.seq[k]||0)+1;c.number=p+'-'+yy+'-'+(profile.letter||'A')+pad(profile.seq[k],4);await saveProfile();
    c.data.cert_no=c.number;
  }
  c.status='issued';c.issued=now();await saveCert(c);
  toast('Issued as '+c.number);render();setTimeout(()=>pdfActions(c),300);
  if(folder.dir&&folder.ok)try{await savePdfToFolder(c,await makePdf(c));toast('Issued and saved to your folder');}catch(e){console.warn(e);}
}
function convertSheet(c){
  const others=Object.values(FORMS).filter(f=>f.id!==c.form);
  sheet('Turn into another form',(sh,close)=>{
    sh.append(el('p',{text:'Starts a new certificate for the same customer and address, with matching details copied across. Readings and signatures are not copied.'}));
    others.forEach(f=>{
      if(c.form==='eicr'&&f.id==='mw'){
        const all=c.boards.flatMap(b=>(b.circuits||[]).map(ci=>({b,ci})));
        sh.append(el('p',{},el('b',{text:'Which circuit is the Minor Works on?'})));
        const l=el('div',{class:'list'});all.forEach(({b,ci})=>l.append(row((ci.no||'')+' '+(ci.desc||''),'Board '+(b.ref||''),()=>{close();convert(c,f.id,{b,ci});})));
        l.append(row('No particular circuit','Start with an empty circuit',()=>{close();convert(c,f.id,null);}));sh.append(l);
      }else sh.append(btn('Start a '+f.name,'primary',()=>{close();convert(c,f.id);}));
    });
    sh.append(el('div',{class:'bar end'},btn('Cancel','',close)));
  });
}
async function convert(c,to,pick){
  const cust=custOf(c);const form=FORMS[to];const data={};
  form.sections.forEach(s=>(s.fields||[]).forEach(f=>{const v=autoValue(f,cust);if(v!==undefined&&f.auto!=='number')data[f.id]=v;else if(f.def)data[f.id]=f.def;}));
  ['client','addr','earthing','bonded'].forEach(k=>{if(c.data[k]!=null&&c.data[k]!=='')data[k]=clone(c.data[k]);});
  const n={id:uid(),form:to,customer_id:c.customer_id,status:'draft',created:now(),data,circuits:[],boards:[],inspect:{},obs:[],converted_from:c.id};
  if(to==='mw'){const ci=pick?clone(pick.ci):{};TEST_IDS.forEach(k=>delete ci[k]);delete ci._last;if(pick){ci.board=[pick.b.ref,pick.b.loc].filter(Boolean).join(', ');if(pick.b.zdb)data.zdb=pick.b.zdb;}n.circuits=[ci];}
  if(to==='eicr'){n.boards=[{id:uid(),ref:'CU1',circuits:(c.circuits||[]).filter(x=>x.desc||x.no).map(x=>{const ci={id:uid()};CIRCUIT.forEach(f=>{if(x[f.id]!=null)ci[f.id]=x[f.id];});return ci;})}];}
  await saveCert(n);toast('New '+form.short+' started');go('cert/'+n.id);
}

/* ---------- PDFs ---------- */
async function makePdf(c){
  if(saveT){clearTimeout(saveT);await saveCert(c);}
  return self.OhmPdf.build({formId:c.form,cert:c,company:companyFor(c),version:VER,appName:APP});
}
function companyFor(c){const co=(c.trading==='2'&&profile.co2)?profile.co2:profile.co;return co;}
function pdfName(c){const cu=custOf(c);return safeName([FORMS[c.form].short,cu?cu.name:'',c.number||'draft'].filter(Boolean).join(' - '),'Certificate')+'.pdf';}
async function pdfActions(c){
  let bytes;try{bytes=await makePdf(c);}catch(e){console.error(e);toast('Could not make the PDF: '+e.message,true);return;}
  const blob=new Blob([bytes],{type:'application/pdf'}),name=pdfName(c),url=URL.createObjectURL(blob);
  sheet(name,(sh,close)=>{
    if(c.status!=='issued')sh.append(el('p',{class:'warn',text:'This is a draft. The PDF says "DRAFT - NOT A CERTIFICATE" until you finish it.'}));
    const phone=matchMedia('(pointer:coarse)').matches;
    if(!phone)sh.append(el('iframe',{src:url,title:name,class:'pdfview'}));
    const share=async()=>{try{const file=new File([blob],name,{type:'application/pdf'});if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:name});return;}}catch(e){if(e.name==='AbortError')return;}download(blob,name);toast('PDF downloaded');};
    sh.append(el('div',{class:'bar end'},
      btn('Close','',close),
      btn('Open in a new tab','',()=>window.open(url,'_blank')),
      folder.canUse?btn(folder.dir?'Save to the customer’s folder':'Choose a folder for PDFs','',async()=>{if(!folder.dir){await chooseFolder();}if(!folder.dir)return;if(!folder.ok)await reconnectFolder();if(folder.ok){try{toast('Saved: '+await savePdfToFolder(c,bytes));}catch(e){toast('Could not save: '+e.message,true);}}}):'',
      btn('Download','',()=>{download(blob,name);toast('PDF downloaded');}),
      navigator.share?btn('Share','primary',share):''));
    sh.parentNode._closed=()=>setTimeout(()=>URL.revokeObjectURL(url),60000);
  },true);
}

/* ---------- folder on this computer (Chrome and Edge): PDFs in a folder per customer, and automatic backups ---------- */
const folder={canUse:'showDirectoryPicker' in window,dir:null,ok:false};
async function initFolder(){if(!folder.canUse)return;try{folder.dir=await kvGet('dir')||null;if(folder.dir)folder.ok=(await folder.dir.queryPermission({mode:'readwrite'}))==='granted';}catch(e){console.warn(e);}}
async function chooseFolder(){
  try{const h=await window.showDirectoryPicker({id:'project-ohm',mode:'readwrite',startIn:'documents'});folder.dir=h;folder.ok=true;try{await kvSet('dir',h);}catch(e){}
    await writeBackupToFolder();toast('Using the folder "'+h.name+'"');}catch(e){if(e.name!=='AbortError')toast('Could not use that folder: '+e.message,true);}
}
async function reconnectFolder(){try{folder.ok=(await folder.dir.requestPermission({mode:'readwrite'}))==='granted';}catch(e){toast('Could not reconnect: '+e.message,true);}}
async function subDir(...parts){let d=folder.dir;for(const p of parts)d=await d.getDirectoryHandle(p,{create:true});return d;}
async function writeFile(d,name,data){const f=await d.getFileHandle(name,{create:true});const w=await f.createWritable();await w.write(data);await w.close();}
function custFolderName(c){const cu=custOf(c);if(!cu)return'No customer';const twin=customers.some(x=>x.id!==cu.id&&(x.name||'').toLowerCase()===(cu.name||'').toLowerCase());return safeName(twin?cu.name+' '+(cu.postcode||cu.id.slice(0,6)):cu.name,'No customer');}
async function savePdfToFolder(c,bytes){const sub=custFolderName(c),name=pdfName(c);await writeFile(await subDir('Certificates',sub),name,new Blob([bytes],{type:'application/pdf'}));return folder.dir.name+' / Certificates / '+sub+' / '+name;}
let backupT=null;
function dataChanged(){if(!folder.dir||!folder.ok)return;clearTimeout(backupT);backupT=setTimeout(writeBackupToFolder,3000);}
async function writeBackupToFolder(){
  if(!folder.dir||!folder.ok)return;if(!customers.length&&!certs.length)return;
  try{const d=await subDir('Backups');const text=JSON.stringify(await backupData());await writeFile(d,'Project-Ohm-latest.json',text);await writeFile(d,'Project-Ohm-backup-'+today()+'.json',text);
    const dated=[];for await(const n of d.keys())if(/^Project-Ohm-backup-\d{4}-\d{2}-\d{2}\.json$/.test(n))dated.push(n);for(const n of dated.sort().slice(0,-30))await d.removeEntry(n);
    ls.set('lastBackup',now());}catch(e){console.warn('folder backup',e);}
}

/* ---------- backup and restore ---------- */
async function backupData(){
  const p=clone(Object.assign({},profile,{co:Object.assign({},profile.co,{logo:null}),co2:profile.co2?Object.assign({},profile.co2,{logo:null}):null}));
  if(profile.co.logo)p.co.logo=u8ToB64(profile.co.logo);if(profile.co2&&profile.co2.logo)p.co2.logo=u8ToB64(profile.co2.logo);
  const photos=(await getAll('photos')).map(x=>Object.assign({},x,{bytes:u8ToB64(x.bytes)}));
  return{app:APP,kind:'backup',format:1,version:VER,exported:now(),profile:p,customers:await getAll('customers'),certs:await getAll('certs'),photos};
}
async function makeBackup(){
  if(saveT&&live){clearTimeout(saveT);await saveCert(live);}
  download(new Blob([JSON.stringify(await backupData())],{type:'application/json'}),'Project-Ohm-backup-'+today()+'.json');
  ls.set('lastBackup',now());toast('Backup saved to your Downloads folder');render();
}
async function restoreFrom(data){
  if(!data||data.kind!=='backup'||!Array.isArray(data.certs))throw new Error('That file is not a backup from this app');
  let added=0,updated=0;
  const merge=async(store,list,cur)=>{for(const r of list||[]){const have=cur.find(x=>x.id===r.id);if(!have){await put(store,r);added++;}else if((r.updated||'')>(have.updated||'')){await put(store,r);updated++;}}};
  await merge('customers',data.customers,customers);await merge('certs',data.certs,certs);
  const curPh=await getAll('photos');for(const p of data.photos||[]){if(!curPh.some(x=>x.id===p.id)){await put('photos',Object.assign({},p,{bytes:b64ToU8(p.bytes)}));added++;}}
  if(data.profile&&!profile.co.name){const p=data.profile;if(p.co&&p.co.logo)p.co.logo=b64ToU8(p.co.logo);if(p.co2&&p.co2.logo)p.co2.logo=b64ToU8(p.co2.logo);profile=Object.assign(defProfile(),p);await saveProfile();}
  else if(data.profile){const s=data.profile.seq||{};Object.keys(s).forEach(k=>profile.seq[k]=Math.max(profile.seq[k]||0,s[k]));await saveProfile();}
  await loadAll();return{added,updated};
}
function backupScreen(main){
  const last=ls.get('lastBackup');
  main.append(el('h2',{text:'Backup and restore'}),
    el('div',{class:'card'},el('p',{text:'Your records are kept on this device only. A backup file holds your customers, certificates, photos and settings.'}),
      el('p',{class:'muted',text:last?'Last backup: '+fmtD(last.slice(0,10)):'No backup saved yet.'}),
      el('p',{text:'Put the backup somewhere of your own, such as Google Drive, iCloud or OneDrive. To use your records on another phone or computer, open the backup there with "Add records from a backup".'}),
      btn('Save a backup now','primary big',makeBackup)),
    el('div',{class:'card'},el('h3',{text:'Add records from a backup'}),
      el('p',{text:'Adds anything missing from this device. Where a record is on both, the newer one is kept. Nothing is deleted.'}),
      btn('Choose a backup file','',async()=>{const[f]=await pickFile('.json,application/json');if(!f)return;
        try{const r=await restoreFrom(JSON.parse(await f.text()));toast('Done: '+r.added+' added, '+r.updated+' updated');const dup=customers.some((a,i)=>customers.slice(i+1).some(b=>sameCustomer(a,b)));if(dup)showBanner('Some customers may now be on the list twice.',btn('Check duplicates','small',()=>{go('customers');duplicatesSheet();}));render();}
        catch(e){toast('Could not read that file: '+e.message,true);}})),
    folder.canUse?el('div',{class:'card'},el('h3',{text:'Save automatically into a folder (Chrome and Edge)'}),
      el('p',{text:folder.dir?'Saving to "'+folder.dir.name+'". PDFs go in a folder for each customer, and a backup is written after every change.':'Pick a folder on this computer. PDFs are saved in a folder for each customer, and a backup is written after every change.'}),
      folder.dir&&!folder.ok?btn('Reconnect the folder','primary',async()=>{await reconnectFolder();render();}):btn(folder.dir?'Choose a different folder':'Choose a folder','',async()=>{await chooseFolder();render();})):'');
}

/* ---------- settings ---------- */
const CO_F=[['name','Business name'],['address','Address'],['postcode','Postcode'],['phone','Phone'],['email','Email'],['scheme','Registration scheme'],['reg','Registration number']];
function settingsScreen(main){
  main.append(el('h2',{text:'Settings'}));
  const coCard=(key,title)=>{
    const co=profile[key]||{};const card=el('div',{class:'card'},el('h3',{text:title}));
    const form=el('div',{class:'grid'});
    CO_F.forEach(([k,l])=>{const i=k==='address'?el('textarea',{rows:2}):el('input',{type:k==='email'?'email':k==='phone'?'tel':'text'});i.value=co[k]||'';
      i.onchange=async()=>{profile[key]=profile[key]||{};profile[key][k]=k==='postcode'?fmtPostcode(i.value):i.value.trim();await saveProfile();toast('Saved');};
      form.append(el('label',{class:'field w6'},el('span',{class:'lab',text:l}),i));});
    card.append(form);
    const lg=el('div',{class:'bar'});
    if(co.logo&&co.logo.length)lg.append(el('img',{class:'logo',alt:'Your logo',src:URL.createObjectURL(new Blob([co.logo],{type:co.logo_mime||'image/png'}))}),btn('Remove logo','small',async()=>{profile[key].logo=null;await saveProfile();render();}));
    lg.append(btn(co.logo?'Change logo':'Add your logo','',async()=>{const[f]=await pickFile('image/png,image/jpeg');if(!f)return;
      const bytes=f.size>300*1024?await shrinkImage(f,700,0.9):new Uint8Array(await f.arrayBuffer());profile[key]=profile[key]||{};profile[key].logo=bytes;profile[key].logo_mime=f.size>300*1024?'image/jpeg':f.type;await saveProfile();render();}));
    card.append(el('p',{class:'muted',text:'Only use a logo you have the right to use. Scheme logos belong to the scheme.'}),lg);
    return card;
  };
  main.append(coCard('co','Your business'));
  const eng=el('div',{class:'card'},el('h3',{text:'Electricians'}),el('p',{class:'muted',text:'The first one is filled in on new certificates.'}));
  profile.engineers.forEach((e,i)=>{const n=el('input',{type:'text','aria-label':'Name'});n.value=e.name||'';const p=el('input',{type:'text','aria-label':'Position'});p.value=e.position||'';
    n.onchange=p.onchange=async()=>{e.name=n.value.trim();e.position=p.value.trim();await saveProfile();toast('Saved');};
    eng.append(el('div',{class:'grid'},el('label',{class:'field w5'},el('span',{class:'lab',text:'Name'}),n),el('label',{class:'field w5'},el('span',{class:'lab',text:'Position'}),p),
      el('div',{class:'field w2'},btn('Remove','small',async()=>{profile.engineers.splice(i,1);await saveProfile();render();}))));});
  eng.append(btn('Add an electrician','',async()=>{profile.engineers.push({id:uid(),name:'',position:'Electrician'});await saveProfile();render();}));
  main.append(eng);
  const ins=el('div',{class:'card'},el('h3',{text:'Test instruments'}),el('p',{class:'muted',text:'Ticked instruments are listed on new certificates.'}));
  profile.instruments.forEach((t,i)=>{const mk=el('input',{type:'text','aria-label':'Make and model'});mk.value=t.make||'';const sn=el('input',{type:'text','aria-label':'Serial number'});sn.value=t.serial||'';
    const use=el('input',{type:'checkbox'});use.checked=t.use!==false;
    mk.onchange=sn.onchange=use.onchange=async()=>{t.make=mk.value.trim();t.serial=sn.value.trim();t.use=use.checked;await saveProfile();toast('Saved');};
    ins.append(el('div',{class:'grid'},el('label',{class:'field w5'},el('span',{class:'lab',text:'Make and model'}),mk),el('label',{class:'field w4'},el('span',{class:'lab',text:'Serial or asset no.'}),sn),
      el('label',{class:'field w1 check'},use,' Use'),el('div',{class:'field w2'},btn('Remove','small',async()=>{profile.instruments.splice(i,1);await saveProfile();render();}))));});
  ins.append(btn('Add an instrument','',async()=>{profile.instruments.push({id:uid(),use:true});await saveProfile();render();}));
  main.append(ins);
  if(profile.co2)main.append(coCard('co2','Second trading name'));
  else main.append(el('div',{class:'card'},el('h3',{text:'Second trading name'}),el('p',{class:'muted',text:'If you trade under two names, add the second one here and choose it on each certificate.'}),btn('Add a second trading name','',async()=>{profile.co2={name:''};await saveProfile();render();})));
  const letter=el('input',{type:'text',maxlength:1,class:'short'});letter.value=profile.letter||'A';
  letter.onchange=async()=>{const v=letter.value.toUpperCase().replace(/[^A-Z]/g,'');if(!v){letter.value=profile.letter;return;}profile.letter=v;await saveProfile();toast('Saved');};
  main.append(el('div',{class:'card'},el('h3',{text:'Certificate numbers'}),el('p',{text:'Numbers look like EICR-26-A0001. If you use the app on more than one device, give each device its own letter so numbers never clash.'}),el('label',{class:'field'},el('span',{class:'lab',text:'This device’s letter'}),letter)),
    el('p',{},el('a',{href:'#blanks'},'Blank forms to print'),' · ',el('a',{href:'#about'},'About this app')));
}
function blanksScreen(main){
  main.append(el('h2',{text:'Blank forms'}),el('p',{text:'Blank, fillable A4 forms in our own layout. They print cleanly in black and white. A qualified electrician must check them before real use.'}));
  const l=el('div',{class:'list'});Object.values(FORMS).forEach(f=>l.append(el('a',{class:'row',href:'forms/Blank-'+f.short.replace(/\s+/g,'-')+'.pdf',target:'_blank',rel:'noopener'},el('b',{text:f.name}),el('span',{text:'Blank PDF'}))));main.append(l);
}
function aboutScreen(main){
  main.append(el('h2',{text:'About'}),el('div',{class:'card'},
    el('p',{},el('b',{text:APP}),' (working name), version '+VER+', '+self.APP_BUILT+'.'),
    el('p',{text:'Beta test version. A qualified electrician must check the forms before they are used for real work.'}),
    el('p',{text:'Your records stay on this device. Nothing is sent to us, except the one-off invite key check.'}),
    el('p',{text:'The app records your decisions only. It never decides a code or a result, and it has no limits of its own: any comparison uses a figure you typed in.'}),
    el('p',{},el('a',{href:'lib/LICENSES.txt',target:'_blank'},'Third-party licences'))));
}

start();
