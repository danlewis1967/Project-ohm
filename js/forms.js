"use strict";
/* The forms. Every heading, label and wording here is our own, written from the required information
   lists (see docs/). One definition drives the app screens, the filled PDF and the blank PDF.
   Nothing here is confirmed until a qualified electrician has checked it against BS 7671:2018+A4:2026. */
(function(root){

/* field helpers: t=text, n=number, d=date, a=long text, c=choose one, m=choose several, y=yes/no/n.a., s=signature, x=fixed wording */
const t=(id,label,w,o)=>Object.assign({id,label,type:'text',w:w||1},o);
const n=(id,label,unit,w,o)=>Object.assign({id,label,type:'num',unit,w:w||1/4},o);
const d=(id,label,w,o)=>Object.assign({id,label,type:'date',w:w||1/4},o);
const a=(id,label,o)=>Object.assign({id,label,type:'area',w:1},o);
const c=(id,label,opts,w,o)=>Object.assign({id,label,type:'choice',opts,w:w||1},o);
const m=(id,label,opts,w,o)=>Object.assign({id,label,type:'multi',opts,w:w||1},o);
const y=(id,label,w,o)=>Object.assign({id,label,type:'yn',w:w||1/4},o);
const s=(id,label,w)=>({id,label,type:'sig',w:w||1/2});
const x=(id,text)=>({id,type:'fixed',text,w:1});

const EARTHING=['TN-S','TN-C-S (PME)','TN-C-S (PNB)','TT','TN-C','IT'];
const WIRING=['Twin and earth (flat PVC)','PVC singles in conduit','PVC singles in trunking','Armoured (SWA)','Mineral insulated','Fire-resistant cable','LSZH singles','Flexible cable','Other'];

/* one circuit, as used by both forms: details, then test results */
const CIRCUIT=[
  t('no','Circuit no.',1/6,{short:'No.'}),
  t('desc','What the circuit supplies',5/6,{short:'Description'}),
  c('wiring','Type of wiring',WIRING,1/2,{short:'Wiring'}),
  t('method','Installation method (type the code)',1/4,{short:'Method',remember:true}),
  n('points','Points served','',1/4,{short:'Points'}),
  n('live','Live conductor size','mm²',1/4,{short:'Live mm²'}),
  n('cpc','Earth conductor (cpc) size','mm²',1/4,{short:'cpc mm²'}),
  t('ocpd_bs','Breaker or fuse: standard (BS EN)',1/2,{short:'Device BS EN',remember:true}),
  t('ocpd_type','Device type',1/4,{short:'Type',remember:true}),
  n('ocpd_a','Device rating','A',1/4,{short:'Rating A'}),
  n('ocpd_ka','Breaking capacity','kA',1/4,{short:'kA'}),
  n('zs_max','Maximum Zs (from your own book)','ohms',1/4,{short:'Max Zs',hint:'Type the figure from your own copy of the regulations or the maker’s data. The app has no figures of its own.'}),
  t('rcd_bs','RCD: standard (BS EN)',1/2,{short:'RCD BS EN',remember:true}),
  t('rcd_type','RCD type',1/4,{short:'RCD type',remember:true}),
  n('rcd_ma','RCD trip current','mA',1/4,{short:'mA'}),
  n('rcd_a','RCD rating','A',1/4,{short:'RCD A'}),
  y('afdd','AFDD fitted',1/4,{short:'AFDD'}),
];
const TESTS=[
  n('r1','Ring: line end to end (r1)','ohms',1/3,{short:'r1',ring:true}),
  n('rn','Ring: neutral end to end (rn)','ohms',1/3,{short:'rn',ring:true}),
  n('r2','Ring: earth end to end (r2)','ohms',1/3,{short:'r2',ring:true}),
  n('r1r2','Earth path continuity R1+R2','ohms',1/3,{short:'R1+R2'}),
  n('r2only','or R2','ohms',1/3,{short:'R2'}),
  n('ir_v','Insulation test voltage','V',1/3,{short:'IR V'}),
  n('ir_ll','Insulation live to live','M ohms',1/3,{short:'IR L-L'}),
  n('ir_le','Insulation live to earth','M ohms',1/3,{short:'IR L-E'}),
  y('pol','Polarity correct',1/3,{short:'Polarity'}),
  n('zs','Highest measured Zs','ohms',1/3,{short:'Zs'}),
  n('rcd_ms','RCD trip time','ms',1/3,{short:'RCD ms'}),
  y('rcd_btn','RCD test button works',1/3,{short:'RCD btn'}),
  y('afdd_btn','AFDD test button works',1/3,{short:'AFDD btn'}),
  t('remarks','Remarks',1,{short:'Remarks'}),
];
const MW_EXTRA=[
  t('board','Board it is fed from (reference and location)',2/3,{short:'Board'}),
  t('board_type','Board type',1/3,{short:'Board type',remember:true}),
  t('spd','SPD at the board: standard and type (if fitted)',2/3,{short:'SPD'}),
  y('spd_ok','SPD indicator shows OK',1/3,{short:'SPD OK'}),
];

const BOARD=[
  t('ref','Board reference',1/4),
  t('loc','Where it is',1/2),
  t('from','Fed from',1/4),
  t('feed','Device feeding this board (standard, type, rating)',1/2,{remember:true}),
  c('spd','SPD',['Type 1','Type 2','Type 3','Combined','None'],1/2),
  y('spd_ok','SPD indicator OK',1/4),
  t('rcd','Main RCD on this board (standard, type, rating, mA)',3/4,{remember:true}),
  n('zdb','Zdb at the board','ohms',1/4),
  n('ipf','Fault current at the board (Ipf)','kA',1/4),
  y('pol','Polarity confirmed',1/4),
  y('phase','Phase sequence confirmed',1/4),
];

const SIGN_DECL_MW='I am responsible for the work described on this certificate. I confirm that it was designed, built, inspected and tested to BS 7671:2018+A4:2026, apart from any departures listed, and that, as far as I can tell, it does not make the existing installation less safe.';
const SIGN_DECL_EICR='I inspected and tested the installation described in this report. Reasonable skill and care were used, and the report is an accurate account of its condition at the time, within the extent and limitations stated.';
const EXCLUSIONS='Unless agreed beforehand, cables hidden inside walls, under floors, in roof spaces or underground were not inspected, and equipment was not checked against product recall lists.';

/* the schedule of inspections for a condition report, in our own words and order */
const INSPECT=[
 {g:'Supply intake (look only)',items:[
  ['A1','The supplier’s equipment (cut-out, meter) looks sound. Damage is reported to the supplier'],
  ['A2','Meter tails have sound insulation and are supported and protected'],
  ['A3','The whole installation can be switched off and isolated from one easy-to-reach place']]},
 {g:'Other sources of supply',items:[
  ['B1','Solar, battery or generator supplies can be safely switched off and isolated'],
  ['B2','Warning labels at the origin and boards show there is more than one source']]},
 {g:'Earthing and bonding',items:[
  ['C1','Main earthing terminal can be reached, connections are tight and labelled'],
  ['C2','Earthing conductor is present, a suitable size and in good condition'],
  ['C3','Main bonding reaches the water, gas and other services that need it'],
  ['C4','Bonding clamps are the right kind, tight and labelled'],
  ['C5','Earth electrode (TT only) is sound, its connection protected and labelled']]},
 {g:'Consumer units and boards',items:[
  ['D1','Enclosure is sound and firmly fixed, with no gaps that let fingers reach live parts'],
  ['D2','Enclosure material is suitable for where it is (fire resistance in homes)'],
  ['D3','Main switch works and is suitable for isolating'],
  ['D4','Every circuit is identified and the labels are up to date'],
  ['D5','Breakers and fuses suit the circuits and cables they protect'],
  ['D6','No sign of overheating, burning or loose connections'],
  ['D7','Each RCD trips when its test button is pressed'],
  ['D8','Each AFDD (where fitted) responds to its test button'],
  ['D9','Each SPD (where fitted) shows a healthy status'],
  ['D10','Single-pole devices are in the line conductor only'],
  ['D11','Notices are in place: next inspection date, RCD testing and any others needed']]},
 {g:'Cables and wiring',items:[
  ['E1','Cable insulation and sheaths are sound, with nothing exposed or damaged'],
  ['E2','Cables are supported and fixed, including against falling down in a fire'],
  ['E3','Cables are a suitable type for where they run, and protected where exposed'],
  ['E4','Cables hidden in walls run in permitted zones or have extra protection'],
  ['E5','RCD protection is in place where needed (sockets, outdoor equipment, cables in walls)'],
  ['E6','Holes through fire-resisting walls and floors are sealed'],
  ['E7','Circuits of different voltages are kept apart or suitably separated'],
  ['E8','Connections are secure and enclosed, with no bare copper showing'],
  ['E9','Conductors are identified consistently']]},
 {g:'Accessories and equipment',items:[
  ['F1','Sockets, switches and fittings are in good condition and firmly fixed'],
  ['F2','Equipment suits its surroundings (damp, dust, outdoors)'],
  ['F3','Lights and other hot equipment are clear of anything that could burn'],
  ['F4','Fixed equipment can be isolated for maintenance where needed']]},
 {g:'Bath and shower rooms',items:[
  ['G1','Circuits in the room have RCD protection'],
  ['G2','Equipment and accessories suit their position in the room'],
  ['G3','Shaver and extra-low-voltage supplies are of a suitable type'],
  ['G4','Supplementary bonding is present where it is still needed']]},
 {g:'Other special locations',items:[
  ['H1','Pools, saunas, outdoor areas or other special locations meet their extra rules (details in observations)']]},
 {g:'Installations that generate or store',items:[
  ['I1','Generating or storage equipment is connected, labelled and isolated correctly']]},
];
const MARKS=[['ok','✓'],['C1','C1'],['C2','C2'],['C3','C3'],['FI','FI'],['NV','N/V'],['LIM','LIM'],['NA','N/A']];
const MARK_WORDS={ok:'Acceptable',C1:'C1 danger present',C2:'C2 potentially dangerous',C3:'C3 improvement recommended',FI:'FI further investigation advised',NV:'Not verified',LIM:'Limitation',NA:'Not applicable'};

const CODES=[['C1','C1: danger present, fix now'],['C2','C2: potentially dangerous, fix urgently'],['C3','C3: improvement recommended'],['FI','FI: further investigation advised']];

const NOTES_MW=['Keep this certificate safe. You may be asked for it when you sell the property, by your insurer, or by the next electrician.',
 'If an RCD protects this circuit, press its test button every six months. It should switch off. Switch it back on afterwards.',
 'If anything you were told about is listed under "Comments on the existing installation", ask an electrician about putting it right.'];
const NOTES_EICR=['This report describes the condition of the installation on the day it was inspected. Keep it with your property records.',
 'C1 and C2 items need putting right before the installation can be called satisfactory. C3 and FI items are advice.',
 'Press each RCD test button every six months. It should switch off. Switch it back on afterwards. Do the same for any AFDD that has a test button.',
 'If your board has a surge protection device with a status window, check it now and then and call an electrician if it shows a fault.',
 'If there is solar, a battery or a generator, keep the warning labels in place.',
 'Have the installation inspected again by the date recommended in this report.'];

const FORMS={
 mw:{id:'mw',name:'Minor Works certificate',short:'Minor Works',prefix:'MW',
   blurb:'Small work on up to three existing circuits that does not add a new circuit.',
   notes:NOTES_MW,
   sections:[
    {id:'job',title:'Job',fields:[
      t('client','Client',1/2,{auto:'cust.name'}),d('done','Date the work was completed',1/4,{auto:'today'}),t('cert_no','Certificate number',1/4,{auto:'number',readonly:true}),
      a('addr','Address where the work was done',{auto:'cust.address'})]},
    {id:'work',title:'The work',fields:[
      a('desc','Description of the work',{req:true}),
      a('departures','Departures from BS 7671, and why',{def:'None'}),
      a('exceptions','Permitted exceptions (where the usual protection is not fitted)',{def:'None'}),
      y('risk','Risk assessment attached',1/4),
      a('existing','Comments on the existing installation',{def:'None'})]},
    {id:'supply',title:'Earthing and bonding',fields:[
      c('earthing','Earthing system',EARTHING,1,{remember:true}),
      n('zdb','Earth loop impedance at the board (Zdb)','ohms',1/3),
      y('earth_ok','Earthing conductor present and adequate',1/3),
      y('bond_ok','Main bonding present and adequate',1/3),
      m('bonded','Main bonding connected to',['Water','Gas','Oil','Structural steel','Other'],1)]},
    {id:'circuits',title:'Circuits worked on',type:'mwcircuits',max:3},
    {id:'sign',title:'Declaration and signature',fields:[
      x('decl',SIGN_DECL_MW),
      t('eng','Name (capitals)',1/2,{auto:'eng.name',caps:true}),t('position','Position',1/4,{auto:'eng.position'}),d('sign_date','Date',1/4,{auto:'today'}),
      s('sig','Signature',1/2),t('company','For and on behalf of',1/2,{auto:'co.name'}),
      a('instruments','Test instruments used (make and serial no.)',{auto:'instruments'})]}
   ]},
 eicr:{id:'eicr',name:'Electrical Installation Condition Report',short:'EICR',prefix:'EICR',
   blurb:'The condition of an existing installation, with its schedules.',
   notes:NOTES_EICR,
   sections:[
    {id:'people',title:'People and place',fields:[
      t('client','Person or company ordering the report',1/2,{auto:'cust.name'}),t('cert_no','Report number',1/4,{auto:'number',readonly:true}),t('occupier','Occupier',1/4),
      a('client_addr','Their address',{auto:'cust.address'}),
      a('addr','Address of the installation',{auto:'cust.address'}),
      c('premises','Type of premises',['Domestic','Commercial','Industrial','Other'],1/2,{remember:true}),t('premises_desc','Short description',1/2,{remember:true})]},
    {id:'history',title:'Reason and history',fields:[
      c('reason','Reason for the report',['Landlord check','Sale or purchase','Insurance','Change of use','Periodic check','Other'],1),
      t('reason_other','Reason (if other, or more detail)',1),
      t('dates','Date or dates of inspection',1/2,{auto:'todayText'}),n('age','Estimated age of wiring','years',1/4),y('alter','Signs of additions or alterations',1/4),
      t('alter_age','Estimated age of the additions',1/2),y('records','Earlier records available',1/4),d('last','Date of last inspection',1/4)]},
    {id:'extent',title:'Extent and limitations',fields:[
      a('extent','What was inspected and tested',{req:true,remember:true}),
      a('limits','Agreed limitations, and why',{remember:true}),
      t('agreed_with','Limitations agreed with',1/2),t('agreed_role','Their role',1/2),
      a('op_limits','Limitations on the day, and why'),
      x('excl',EXCLUSIONS),
      x('regs','The inspection and testing were carried out to BS 7671:2018+A4:2026.')]},
    {id:'supply',title:'The supply',fields:[
      c('earthing','Earthing arrangement',EARTHING,1,{remember:true}),
      c('conductors','Live conductors',['Single-phase 2-wire','Single-phase 3-wire','Three-phase 3-wire','Three-phase 4-wire','DC 2-wire','DC 3-wire'],1,{remember:true}),
      c('acdc','AC or DC',['AC','DC'],1/4),n('u','Voltage U','V',1/4),n('u0','Voltage U0','V',1/4),n('hz','Frequency','Hz',1/4),
      n('ipf','Prospective fault current (Ipf)','kA',1/4),n('ze','External earth loop impedance (Ze)','ohms',1/4),y('sup_pol','Supply polarity confirmed',1/4),n('demand','Maximum demand','A',1/4),
      t('sup_dev','Supplier’s fuse: standard and type',1/2,{remember:true}),n('sup_a','Its rating','A',1/4),n('sup_ka','Its breaking capacity','kA',1/4),
      y('other_src','Other sources of supply',1/4),t('other_det','Details (solar, battery, generator)',3/4)]},
    {id:'earth',title:'Earthing and bonding',fields:[
      c('means','Means of earthing',['Supplier’s earth','Earth electrode'],1/2),t('electrode','Electrode type and location',1/2),n('ra','Electrode resistance','ohms',1/4),
      t('ec_mat','Earthing conductor material',1/4,{remember:true}),n('ec_size','Its size','mm²',1/4),y('ec_ok','Connected and verified',1/4),
      t('mb_mat','Main bonding material',1/4,{remember:true}),n('mb_size','Its size','mm²',1/4),y('mb_ok','Connection and continuity checked',1/4),
      m('bonded','Bonded to',['Water','Gas','Oil','Structural steel','Lightning protection','Other'],1)]},
    {id:'main',title:'Main switch and main RCD',fields:[
      t('ms_loc','Main switch location',1/2),t('ms_bs','Standard (BS EN)',1/4,{remember:true}),n('ms_poles','Poles','',1/4),
      n('ms_a','Current rating','A',1/4),n('ms_v','Voltage rating','V',1/4),n('ms_ka','Breaking capacity','kA',1/4),y('ms_rcd','Main switch is an RCD',1/4),
      c('mr_type','Main RCD type',['AC','A','F','B','Other','None'],1/2),n('mr_ma','Trip current','mA',1/4),n('mr_delay','Time delay','ms',1/4),n('mr_ms','Measured trip time','ms',1/4)]},
    {id:'boards',title:'Boards, circuits and test results',type:'boards'},
    {id:'inspect',title:'Schedule of inspections',type:'inspect'},
    {id:'obs',title:'Observations',type:'obs'},
    {id:'summary',title:'Summary and next inspection',fields:[
      a('condition','General condition of the installation',{req:true}),
      c('overall','Overall result for continued use',['Satisfactory','Unsatisfactory'],1/2,{req:true,suggest:'overall'}),
      c('danger','Person ordering told about any danger found',['Yes','No','Not applicable'],1/2),
      d('next','Recommended date of next inspection',1/4,{req:true}),
      t('next_why','Reason for that date',3/4,{req:true})]},
    {id:'sign',title:'Declaration and signatures',fields:[
      x('decl',SIGN_DECL_EICR),
      t('eng','Inspector (capitals)',1/2,{auto:'eng.name',caps:true}),t('position','Position',1/4,{auto:'eng.position'}),d('sign_date','Date',1/4,{auto:'today'}),
      s('sig','Inspector’s signature',1/2),t('company','For and on behalf of',1/2,{auto:'co.name'}),
      t('auth','Authorised for issue by (capitals)',1/2,{auto:'eng.name',caps:true}),d('auth_date','Date',1/2,{auto:'today'}),
      s('auth_sig','Authoriser’s signature',1/2),t('auth_pos','Position',1/2,{auto:'eng.position'}),
      a('instruments','Test instruments used (make and serial no.)',{auto:'instruments'})]}
   ]}
};

const api={FORMS,CIRCUIT,TESTS,MW_EXTRA,BOARD,INSPECT,MARKS,MARK_WORDS,CODES,EARTHING,WIRING};
root.OhmForms=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
