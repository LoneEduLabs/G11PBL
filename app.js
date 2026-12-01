/* =====================================================================
   PBL STUDENT DASHBOARD: application logic
   Design and Development: Lone Firdous | Alrowad International Schools
   ===================================================================== */
(function(){
'use strict';
const C=window.PBL_CONFIG||{},RUB=window.PBL_RUBRIC||[],DEMO=window.PBL_DEMO||{},OVR=window.PBL_FLOW_OVERRIDES||{};
const MAXE=C.MAX_EDITS||5;
const $=(s,r)=>(r||document).querySelector(s),$$=(s,r)=>[...(r||document).querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const filled=v=>!!String(v==null?'':v).trim();
const ONLINE=/^https:\/\//.test(C.SCRIPT_URL||'');
const GUIDE_LINE=`Project Guide: ${C.GUIDE_NAME} | ${C.GUIDE_ROLE} | ${C.GUIDE_DEPT} | ${C.GUIDE_SCHOOL}`;
function toast(m,ms){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),ms||2800);}

/* ---------- Steps (sidebar = Gantt rows) ---------- */
const STEPS=[
 {id:'info',n:1,t:'Student Info',s:'Name, SID, grade, class'},
 {id:'select',n:2,t:'Project Selection',s:'Phase, project, type'},
 {id:'rubric',n:3,t:'Project Rubric',s:'How you are assessed'},
 {id:'plan',n:4,t:'Project Planning',s:'Weekly Gantt chart'},
 {id:'flow',n:5,t:'Project Flowchart',s:'Drag 10 symbols'},
 {id:'data',n:6,t:'Data Analysis',s:'Correct the red cells'},
 {id:'dash',n:7,t:'Dashboard Designing',s:'Choose your charts'}];
const IDX=Object.fromEntries(STEPS.map((s,i)=>[s.id,i]));
const ROWC=['#4C6EF5','#7048E8','#12B886','#F59F00','#E8590C','#D6336C','#1098AD'];
const DAYN=['Sun','Mon','Tue','Wed','Thu'];
const TYPES={
 term:{name:'Terminator',mean:'Start or end of the process',f:'#E3F4EA',s:'#1E8A52'},
 process:{name:'Process',mean:'An action or task you do',f:'#E7EEFD',s:'#3B5BDB'},
 io:{name:'Input / Output',mean:'Data going in or coming out',f:'#FFF3D6',s:'#D08A06'},
 decision:{name:'Decision',mean:'A yes / no question',f:'#F1E8FA',s:'#8E44AD'},
 doc:{name:'Document',mean:'A report or printed file',f:'#E0F5F3',s:'#0C8599'}};

/* ---------- State ---------- */
const KEY='pbl-student-dashboard-v1',DBKEY='pbl-student-dashboard-localdb-v1';
const blank=()=>({grade:'',section:'',sid:'',name:'',phase:C.PHASE||'',project:'',completedAt:'',ptype:'',rubricOk:false,weeks:[],gantt:{},flow:0,flowProject:'',edits:{},charts:[],done:{},cur:'info'});
let S;try{S=Object.assign(blank(),JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(_){S=blank();}
function normalize(){const b=blank();for(const k in b){if(Array.isArray(b[k])&&!Array.isArray(S[k]))S[k]=[];else if(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&(typeof S[k]!=='object'||!S[k]||Array.isArray(S[k])))S[k]={};else if(typeof b[k]==='string'&&S[k]==null)S[k]='';}
 S.weeks=S.weeks.map(Number).filter(w=>w>=1&&w<=C.WEEKS).sort((a,b)=>a-b);S.flow=Math.max(0,Math.min(10,+S.flow||0));S.rubricOk=!!S.rubricOk;}
normalize();S.phase=C.PHASE||'PBL Phase II & Phase III';
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(S));}catch(_){}};
const record=()=>{const r=Object.assign({},S);delete r.cur;return r;};
const dbKey=(g,sid)=>(String(g).trim()+'|'+String(sid).trim()).toLowerCase();
const localDB=()=>{try{return JSON.parse(localStorage.getItem(DBKEY)||'{}');}catch(_){return {};}};

/* ---------- Google Sheet API ---------- */
async function apiGet(params){const r=await fetch(C.SCRIPT_URL+'?'+new URLSearchParams(params).toString());if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();if(j.ok===false)throw new Error(j.error||'Server error');return j;}
async function apiPost(body){const r=await fetch(C.SCRIPT_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body)});const j=await r.json();if(j.ok===false)throw new Error(j.error||'Server error');return j;}
function setConn(st){const c=$('#tConn');c.className='chip conn '+(st==='ok'?'ok':st==='err'?'err':'');c.innerHTML='<i></i>'+(st==='ok'?'Google Sheet connected':st==='err'?'Sheet not reachable':'Offline demo');}
async function sync(){
 if(!filled(S.grade)||!filled(S.sid))return;
 try{const db=localDB();db[dbKey(S.grade,S.sid)]=record();localStorage.setItem(DBKEY,JSON.stringify(db));}catch(_){}
 if(!ONLINE){toast('Saved on this device (demo mode).');return;}
 try{await apiPost({action:'save',record:record()});setConn('ok');toast('Saved to Google Sheet.');}
 catch(e){console.warn(e);setConn('err');toast('Saved on this device. The Google Sheet could not be reached.',3600);}}

/* ---------- Projects & data sheets ---------- */
let PROJECTS=[];const DATA={},PENDING={};
async function loadProjects(){
 if(ONLINE){try{const j=await apiGet({action:'projects'});PROJECTS=j.projects||[];setConn('ok');}
  catch(e){console.warn(e);PROJECTS=Object.keys(DEMO);setConn('err');toast('Could not reach the Google Sheet. Demo projects are shown.',3600);}}
 else{PROJECTS=Object.keys(DEMO);setConn('off');}
 if(S.project&&!PROJECTS.includes(S.project))PROJECTS.push(S.project);}
function getData(p){if(!p)return Promise.resolve(null);if(DATA[p])return Promise.resolve(DATA[p]);if(PENDING[p])return PENDING[p];
 PENDING[p]=(async()=>{let raw=null;
  if(ONLINE){try{raw=await apiGet({action:'sheet',name:p});}catch(e){console.warn(e);}}
  if(!raw&&DEMO[p])raw=DEMO[p];
  delete PENDING[p];if(!raw||!raw.headers||!raw.headers.length)return null;
  DATA[p]=prepare(raw);return DATA[p];})();
 return PENDING[p];}
const numv=v=>{const t=String(v==null?'':v).replace(/[,\s]/g,'').replace(/^SAR/i,'').replace(/%$/,'');if(t===''||!/^-?\d*\.?\d+(e-?\d+)?$/i.test(t))return NaN;return Number(t);};
const DATE_RE=/^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{1,2}[\s-]+[A-Za-z]{3,9}[\s-]+\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{2,4}|[A-Za-z]{3,9}[\s-]+\d{4}$)/;
const parseD=k=>{let t=Date.parse(k);if(!isNaN(t))return t;let m=String(k).match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s-]+(\d{2,4})/);if(m)return Date.parse(`${m[1]} ${m[2]} ${m[3]}`)||0;m=String(k).match(/^([A-Za-z]{3,9})[\s-]+(\d{4})$/);if(m)return Date.parse(`1 ${m[1]} ${m[2]}`)||0;return 0;};
function prepare(raw){
 const headers=raw.headers.map(h=>String(h==null?'':h).trim()||'Column');
 let rows=(raw.rows||[]).slice(0,C.MAX_ROWS||200).map(r=>headers.map((_,c)=>String(r[c]==null?'':r[c])));
 const redSet=new Set();let red=[];
 (raw.red||[]).forEach(([r,c])=>{if(r<rows.length&&c<headers.length&&red.length<MAXE&&!redSet.has(r+','+c)){redSet.add(r+','+c);red.push({r,c,orig:rows[r][c]});}});
 const types=headers.map((h,c)=>{const v=rows.filter((_,r)=>!redSet.has(r+','+c)).map(r=>r[c].trim()).filter(Boolean);if(!v.length)return 'text';
  const nn=v.filter(x=>Number.isFinite(numv(x))).length,dd=v.filter(x=>DATE_RE.test(x)).length;
  if(dd/v.length>=.7||(/date/i.test(h)&&dd/v.length>=.5))return 'date';if(nn/v.length>=.7)return 'num';return 'text';});
 if(!red.length&&rows.length){ /* sheet has no red cells: create up to MAX_EDITS missing values to fix */
  const cols=headers.map((_,c)=>c).filter(c=>c>0||headers.length===1);const n=Math.min(MAXE,rows.length);
  for(let i=0;i<n;i++){const r=Math.min(rows.length-1,Math.floor((i+.5)*rows.length/n)),c=cols[i%cols.length];red.push({r,c,orig:'',auto:rows[r][c]});rows[r][c]='';}}
 red.forEach(rc=>rc.type=types[rc.c]);
 return {headers,rows,red,types};}
const isRed=(d,r,c)=>d.red.some(x=>x.r===r&&x.c===c);
function cell(d,r,c){const k=r+','+c;if(isRed(d,r,c)&&S.edits[k]!=null)return String(S.edits[k]);return d.rows[r][c];}
function typeOk(t,v){v=String(v==null?'':v).trim();if(!v)return false;if(t==='num'){const n=numv(v);return Number.isFinite(n)&&n>=0;}if(t==='date')return DATE_RE.test(v);return !/^[\W_]+$/.test(v);}
function editOk(d,rc){const v=S.edits[rc.r+','+rc.c];if(v==null)return false;const t=String(v).trim();return t!==String(rc.orig).trim()&&typeOk(rc.type,t);}
const hintFor=rc=>rc.type==='num'?'Enter a correct number (0 or more)':rc.type==='date'?'Enter a correct date, e.g. 2026-10-04':'Enter the correct text';
const colL=c=>{let s='';c++;while(c>0){const m=(c-1)%26;s=String.fromCharCode(65+m)+s;c=Math.floor((c-1)/26);}return s;};
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):'–';

/* ---------- Data analysis helpers ---------- */
function analyze(d){
 const vals=c=>d.rows.map((_,r)=>cell(d,r,c));
 const cols=d.types.map((t,c)=>({c,name:d.headers[c],t}));
 const nums=cols.filter(x=>x.t==='num'&&!/(^id$|\bid\b|sid|code|phone|year|^no\.?$|#)/i.test(x.name));
  const PRI=['revenue','sales','total','amount','cost','fine','kwh','score','present','used','passengers','borrowed','kept','quantity','qty','count','value','price','duration'];const rk=n=>{if(/%/.test(n))return 98;const i=PRI.findIndex(k=>n.toLowerCase().includes(k));return i<0?97:i;};nums.sort((a,b)=>rk(a.name)-rk(b.name));
 const cats=cols.filter(x=>x.t==='text').map(x=>Object.assign(x,{u:new Set(vals(x.c).filter(filled)).size})).filter(x=>x.u>=2&&x.u<=Math.max(12,Math.ceil(d.rows.length*.6)));
 cats.sort((a,b)=>Math.abs(a.u-6)-Math.abs(b.u-6));
 const date=cols.find(x=>x.t==='date')||null;
 return {nums,cats,date,num:nums[0]||null,num2:nums[1]||null,cat:cats[0]||null,cat2:cats[1]||null};}
function grp(d,cc,nc,mode){const m=new Map();
 d.rows.forEach((_,r)=>{const k=cc==null?'Row '+(r+2):(cell(d,r,cc).trim()||'(blank)');const v=nc==null?1:numv(cell(d,r,nc));if(!m.has(k))m.set(k,{s:0,n:0});const o=m.get(k);if(Number.isFinite(v)){o.s+=v;o.n++;}});
 return [...m].map(([k,o])=>({k,v:mode==='avg'?(o.n?o.s/o.n:0):mode==='count'?o.n:o.s}));}
const colVals=(d,c)=>d.rows.map((_,r)=>numv(cell(d,r,c))).filter(Number.isFinite);

/* =====================================================================
   NAVIGATION
   ===================================================================== */
function validate(id){const e=[],d=DATA[S.project];
 if(id==='info'){if(!filled(S.name))e.push('Enter your name.');if(!filled(S.sid))e.push('Enter your SID.');if(!S.grade)e.push('Choose your grade.');if(!S.section)e.push('Choose your class / section.');}
 if(id==='select'){if(!S.project)e.push('Choose your project.');if(!S.ptype)e.push('Choose the project type.');}
 if(id==='rubric'&&!S.rubricOk)e.push('Tick the box to confirm you have read the rubric.');
 if(id==='plan'){if(!S.weeks.length)e.push('Select at least one week.');else STEPS.forEach((s,i)=>{if(!(S.gantt[i]||[]).length)e.push(`Select days for "${s.t}".`);});}
 if(id==='flow'){if(!S.project)e.push('Choose your project first.');else if(S.flow<10)e.push(`Place all 10 flowchart steps (${S.flow} of 10 done).`);}
 if(id==='data'){if(!S.project)e.push('Choose your project first.');else if(!d)e.push('Open the data sheet first.');else{const left=d.red.filter(rc=>!editOk(d,rc)).length;if(left)e.push(`Correct the ${left} remaining red cell${left===1?'':'s'}.`);}}
 if(id==='dash'){if(!S.project)e.push('Choose your project first.');else if(S.charts.length<3)e.push('Select at least 3 charts.');}
 return e;}
const isDone=id=>!!S.done[id]&&!validate(id).length;
const allDone=()=>STEPS.every(s=>isDone(s.id));
function showErr(id,errs){const a=$('#err-'+id);if(!a)return;if(!errs.length){a.classList.remove('show');return;}a.innerHTML='<b>Please complete:</b> '+errs.map(esc).join(' ');a.classList.add('show');a.scrollIntoView({behavior:'smooth',block:'center'});}

function renderNav(){
 $('#navgrp').innerHTML=STEPS.map((s,i)=>{const ok=isDone(s.id);return `<button class="navbtn${S.cur===s.id?' on':''}${ok?' ok':''}" type="button" data-go="${s.id}"${S.cur===s.id?' aria-current="page"':''}><span class="pl">${ok?'✓':s.n}</span><span><b>${esc(s.t)}</b><small>${esc(s.s)}</small></span></button>`+
  (i===STEPS.length-1&&allDone()?`<button class="certbtn" type="button" data-cert>🏅 View My Certificate</button>`:'')+(i===0?`<div class="gcard"><span class="gk">PROJECT GUIDE</span><b>${esc(C.GUIDE_NAME)}</b><span>${esc(C.GUIDE_ROLE)} | ${esc(C.GUIDE_DEPT)}</span><span>${esc(C.GUIDE_SCHOOL)}</span></div>`:'');}).join('');}
function updateTop(){const st=STEPS[IDX[S.cur]];$('#topTitle').textContent=st.t;$('#topSub').textContent=`Step ${st.n} of 7 | ${S.project||'No project selected yet'}`;
 $('#tSid').textContent=S.sid||'—';$('#tName').textContent=S.name||'—';$('#tGrade').textContent=S.section||S.grade||'—';}
const refresh=()=>{renderNav();updateTop();};
const R={};
function go(id){if(!(id in IDX))id='info';S.cur=id;persist();
 $$('.sec').forEach(s=>s.classList.toggle('on',s.id==='sec-'+id));
 const fl=id==='flow';$('#palette').hidden=!fl;$('.nav').classList.toggle('compact',fl);
 refresh();R[id]();$('#panel').scrollTo({top:0});hsKey=null;}
document.addEventListener('click',e=>{
 const g=e.target.closest('[data-go]');if(g){go(g.dataset.go);return;}
 const b=e.target.closest('[data-save]');if(!b)return;const id=b.dataset.save,err=validate(id);showErr(id,err);if(err.length)return;
 S.done[id]=true;let fresh=false;if(allDone()&&!S.completedAt){S.completedAt=new Date().toISOString();fresh=true;}persist();sync();
 if(fresh||(id==='dash'&&allDone())){refresh();showCert();toast('Congratulations! Your project is complete.',4200);return;}
 const n=STEPS[IDX[id]+1];if(n)go(n.id);else refresh();});
document.addEventListener('click',e=>{if(e.target.closest('[data-cert]'))showCert();});
const lock=(t,m,to)=>`<div class="lockbox"><b>${esc(t)}</b>${esc(m)}${to?`<div><button class="btn pri sm" type="button" data-go="${to}">Go to ${esc(STEPS[IDX[to]].t)} →</button></div>`:''}</div>`;
const opt=(list,sel,ph)=>`<option value="">${esc(ph)}</option>`+list.map(v=>`<option${v===sel?' selected':''}>${esc(v)}</option>`).join('');

/* =====================================================================
   1. STUDENT INFO
   ===================================================================== */
const secOpts=(g,sel)=>g?opt(C.SECTIONS.map(L=>`${g}-${L}`),sel,'Choose class…'):'<option value="">Choose grade first</option>';
R.info=function(){$('#f_name').value=S.name;$('#f_sid').value=S.sid;$('#f_grade').innerHTML=opt(C.GRADES,S.grade,'Choose grade…');$('#f_section').innerHTML=secOpts(S.grade,S.section);
 $('#guideBox').innerHTML=`<div class="gi">PG</div><div><span>PROJECT GUIDE</span><b>${esc(C.GUIDE_NAME)} | ${esc(C.GUIDE_ROLE)} | ${esc(C.GUIDE_DEPT)}</b><p>${esc(C.GUIDE_SCHOOL)}</p></div>`;};
$('#f_name').addEventListener('input',e=>{S.name=e.target.value;persist();refresh();});
$('#f_sid').addEventListener('input',e=>{S.sid=e.target.value.trim();persist();refresh();});
$('#f_grade').addEventListener('change',e=>{S.grade=e.target.value;S.section='';$('#f_section').innerHTML=secOpts(S.grade,'');persist();refresh();});
$('#f_section').addEventListener('change',e=>{S.section=e.target.value;persist();refresh();});

/* =====================================================================
   2. PROJECT SELECTION + 3. RUBRIC
   ===================================================================== */
function rubricHTML(){const tot=RUB.reduce((a,r)=>a+(r.m||0),0);
 return `<table class="rub"><caption>${S.project?`Rubric for <b>${esc(S.project)}</b>`:'Project rubric'}</caption><thead><tr><th>Criterion</th><th>Excellent (4)</th><th>Proficient (3)</th><th>Developing (2)</th><th>Beginning (1)</th><th>Marks</th></tr></thead><tbody>`+
  RUB.map(r=>`<tr><td>${esc(r.c)}</td>${r.l.map(x=>`<td>${esc(x)}</td>`).join('')}<td class="mk">${r.m}</td></tr>`).join('')+`<tr class="tot"><td>Total</td><td colspan="4"></td><td class="mk">${tot}</td></tr></tbody></table>`;}
R.select=function(){
 $('#s_project').innerHTML=PROJECTS.length?opt(PROJECTS,S.project,'Choose project…'):'<option value="">Loading projects…</option>';
 $('#s_type').innerHTML=opt(C.PROJECT_TYPES,S.ptype,'Choose type…');$('#rubricSel').innerHTML=rubricHTML();renderPreview();};
async function renderPreview(){const box=$('#projPreview');if(!S.project){box.innerHTML='<div class="muted">Choose a project to see its data sheet.</div>';return;}
 box.innerHTML='<div class="muted">Loading the data sheet…</div>';const p=S.project,d=await getData(p);if(p!==S.project)return;
 if(!d){box.innerHTML='<div class="warnbox">The data sheet for this project could not be loaded. Ask your teacher to check the Google Sheet.</div>';return;}
 box.innerHTML=`<div class="pv"><div class="pvh"><b>${esc(p)}</b><span>${d.rows.length} rows | ${d.headers.length} columns | ${d.red.length} cells to correct</span></div><div class="tags">${d.headers.map((h,c)=>`<span class="tag t-${d.types[c]}">${esc(h)}<em>${d.types[c]}</em></span>`).join('')}</div></div>`;}
$('#s_type').addEventListener('change',e=>{S.ptype=e.target.value;persist();refresh();});
$('#s_project').addEventListener('change',e=>{const v=e.target.value;
 if(S.project&&v!==S.project&&(S.flow||Object.keys(S.edits).length||S.charts.length)&&!confirm('Change project? Your flowchart, data corrections and dashboard for the old project will be cleared.')){e.target.value=S.project;return;}
 if(v!==S.project){S.project=v;S.flow=0;S.flowProject=v;S.edits={};S.charts=[];['flow','data','dash'].forEach(k=>delete S.done[k]);}
 persist();refresh();$('#rubricSel').innerHTML=rubricHTML();renderPreview();if(v)toast('Project selected: '+v);});
R.rubric=function(){$('#rubricFull').innerHTML=rubricHTML();$('#rubAck').checked=S.rubricOk;};
$('#rubAck').addEventListener('change',e=>{S.rubricOk=e.target.checked;persist();refresh();});

/* =====================================================================
   4. PROJECT PLANNING (Gantt)
   ===================================================================== */
R.plan=function(){$('#weekChips').innerHTML=Array.from({length:C.WEEKS},(_,i)=>i+1).map(w=>`<button type="button" class="wk-chip${S.weeks.includes(w)?' on':''}" data-w="${w}">WEEK ${w}</button>`).join('');renderGantt();};
function renderGantt(){const box=$('#ganttWrap');if(!S.weeks.length){box.innerHTML='<div class="gempty">Select your project weeks above. They will appear here as Gantt chart columns.</div>';return;}
 let h=`<table class="gantt"><thead><tr><th class="gs" rowspan="2">Project step</th>${S.weeks.map(w=>`<th colspan="5" class="gw">WEEK ${w}</th>`).join('')}<th rowspan="2" class="gn" style="font-size:.7rem;color:var(--muted)">Days</th></tr><tr>${S.weeks.map(()=>DAYN.map((d,j)=>`<th class="gd${j===0?' ws':''}">${d}</th>`).join('')).join('')}</tr></thead><tbody>`;
 STEPS.forEach((s,i)=>{const sel=S.gantt[i]||[];h+=`<tr><td class="gs"><i style="background:${ROWC[i]}"></i><b>${s.n}. ${esc(s.t)}</b></td>`+S.weeks.map(w=>DAYN.map((d,j)=>{const k=w+'-'+j;return `<td class="gc${j===0?' ws':''}${sel.includes(k)?' on':''}" data-row="${i}" data-k="${k}" style="--c:${ROWC[i]}" title="${esc(s.t)}: WEEK ${w}, ${d}"></td>`;}).join('')).join('')+`<td class="gn" id="gn${i}">${sel.length}</td></tr>`;});
 box.innerHTML=h+'</tbody></table>';}
$('#weekChips').addEventListener('click',e=>{const b=e.target.closest('.wk-chip');if(!b)return;const w=+b.dataset.w;
 if(S.weeks.includes(w)){S.weeks=S.weeks.filter(x=>x!==w);Object.keys(S.gantt).forEach(i=>S.gantt[i]=S.gantt[i].filter(k=>+k.split('-')[0]!==w));}else S.weeks=[...S.weeks,w].sort((a,b)=>a-b);
 b.classList.toggle('on',S.weeks.includes(w));persist();renderGantt();refresh();});
let paint=null;
function applyCell(td,on){const i=td.dataset.row,k=td.dataset.k,arr=S.gantt[i]||(S.gantt[i]=[]),has=arr.includes(k);if(on&&!has)arr.push(k);if(!on&&has)arr.splice(arr.indexOf(k),1);td.classList.toggle('on',on);const n=$('#gn'+i);if(n)n.textContent=arr.length;}
$('#ganttWrap').addEventListener('pointerdown',e=>{const td=e.target.closest('td.gc');if(!td)return;e.preventDefault();paint=!td.classList.contains('on');applyCell(td,paint);});
$('#ganttWrap').addEventListener('pointerover',e=>{if(paint===null)return;const td=e.target.closest('td.gc');if(td)applyCell(td,paint);});
document.addEventListener('pointerup',()=>{if(paint!==null){paint=null;persist();refresh();}});

/* =====================================================================
   5. PROJECT FLOWCHART
   ===================================================================== */
function flowSteps(){const p=S.project||'Project';if(Array.isArray(OVR[p])&&OVR[p].length===10)return OVR[p];
 const d=DATA[p],A=d?analyze(d):null;const num=A&&A.num?A.num.name.replace(/\s*\(.*?\)/,''):'key values',cat=A&&A.cat?A.cat.name:(A&&A.date?A.date.name:'category');
 const short=p.replace(/\s*\b(analysis|project)\b\s*/ig,' ').trim()||p;
 return [
  {type:'term',text:`Start: ${short} project`},
  {type:'process',text:'Define the problem and objectives'},
  {type:'io',text:`Input: collect ${short} data`},
  {type:'process',text:'Organize data in the sheet'},
  {type:'decision',text:'Is the data complete and correct?'},
  {type:'process',text:'Clean data and fix red cells'},
  {type:'process',text:`Analyze ${num} by ${cat}`},
  {type:'process',text:'Design the dashboard charts'},
  {type:'doc',text:'Output: project report'},
  {type:'term',text:'End'}];}
const FC={VW:960,VH:640,X:[270,700],Y:[70,190,310,430,550],SZ:{term:[230,56],process:[250,60],io:[260,60],decision:[270,104],doc:[250,74]}};
const pos=i=>({cx:FC.X[i<5?0:1],cy:FC.Y[i%5]});
function shp(type,cx,cy,w,h,a){const x=cx-w/2,y=cy-h/2;
 if(type==='term')return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h/2}" ${a}/>`;
 if(type==='process')return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" ${a}/>`;
 if(type==='io'){const k=Math.min(18,w*.12);return `<polygon points="${x+k},${y} ${x+w},${y} ${x+w-k},${y+h} ${x},${y+h}" ${a}/>`;}
 if(type==='decision')return `<polygon points="${cx},${y} ${x+w},${cy} ${cx},${y+h} ${x},${cy}" ${a}/>`;
 const wv=h*.16;return `<path d="M${x},${y} H${x+w} V${y+h-wv} C${x+w*.75},${y+h-wv*2.4} ${x+w*.25},${y+h+wv*.6} ${x},${y+h-wv} Z" ${a}/>`;}
function wrap(t,n){const L=[];let c='';String(t).split(/\s+/).forEach(x=>{if((c+' '+x).trim().length>n&&c){L.push(c);c=x;}else c=(c+' '+x).trim();});if(c)L.push(c);return L.slice(0,3);}
function fcSVG(st,placed,print){const F='font-family="Manrope, Arial, Helvetica, sans-serif"';
 const sz=i=>FC.SZ[st[i].type];
 let s=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FC.VW} ${FC.VH}" width="${FC.VW}" height="${FC.VH}" class="fcsvg" id="${print?'fcPrint':'fcSvg'}" ${F}>`;
 s+=`<defs><marker id="fcA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#5D6B82"/></marker><marker id="fcB" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#C5CEDD"/></marker></defs>`;
 if(print)s+=`<rect width="${FC.VW}" height="${FC.VH}" fill="#ffffff"/>`;
 const line=(pts,on)=>`<path d="M${pts.map(p=>p.join(',')).join(' L')}" fill="none" stroke="${on?'#5D6B82':'#C5CEDD'}" stroke-width="${on?2.2:1.6}" ${on?'':'stroke-dasharray="5 5"'} stroke-linejoin="round" marker-end="url(#${on?'fcA':'fcB'})"/>`;
 for(let i=0;i<9;i++){if(i===4)continue;const a=pos(i),b=pos(i+1);s+=line([[a.cx,a.cy+sz(i)[1]/2],[b.cx,b.cy-sz(i+1)[1]/2-2]],i+1<placed);}
 {const a=pos(4),b=pos(5),n3=pos(2),dw=sz(4)[0];
  s+=line([[a.cx+dw/2,a.cy],[485,a.cy],[485,b.cy],[b.cx-sz(5)[0]/2-2,b.cy]],placed>5);
  s+=line([[a.cx-dw/2,a.cy],[52,a.cy],[52,n3.cy],[n3.cx-sz(2)[0]/2+7,n3.cy]],placed>4);
  if(placed>4)s+=`<text x="${a.cx+dw/2+8}" y="${a.cy-8}" font-size="13" font-weight="800" fill="#1E8A52">Yes</text><text x="${a.cx-dw/2-34}" y="${a.cy-8}" font-size="13" font-weight="800" fill="#C92A2A">No</text>`;}
 st.forEach((stp,i)=>{const {cx,cy}=pos(i),[w,h]=sz(i),T=TYPES[stp.type];
  if(i<placed){s+=shp(stp.type,cx,cy,w,h,`fill="${T.f}" stroke="${T.s}" stroke-width="2.4"`);
   const L=wrap(stp.text,stp.type==='decision'?20:26),y0=cy-(L.length-1)*8+5;
   s+=L.map((t,k)=>`<text x="${cx}" y="${y0+k*16}" text-anchor="middle" font-size="13.5" font-weight="700" fill="#13203A">${esc(t)}</text>`).join('');
   const bx=stp.type==='decision'?cx-w/4-14:cx-w/2+4,by=stp.type==='decision'?cy-h/4-10:cy-h/2+4;
   s+=`<circle cx="${bx}" cy="${by}" r="12" fill="${T.s}"/><text x="${bx}" y="${by+4.5}" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">${i+1}</text>`;}
  else if(i===placed&&!print){s+=`<g id="fcNextSlot" class="nextslot">${shp(stp.type,cx,cy,w,h,'fill="#EEF2FF" stroke="#4C6EF5" stroke-width="2.4" stroke-dasharray="8 6"')}<text x="${cx}" y="${cy-3}" text-anchor="middle" font-size="13" font-weight="800" fill="#4C6EF5">Step ${i+1}</text><text x="${cx}" y="${cy+14}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#5D6B82">Drop a symbol here</text></g>`;}
  else s+=shp(stp.type,cx,cy,w,h,'fill="none" stroke="#C5CEDD" stroke-width="1.5" stroke-dasharray="3 5"')+`<text x="${cx}" y="${cy+5}" text-anchor="middle" font-size="14" font-weight="800" fill="#C5CEDD">${i+1}</text>`;});
 return s+'</svg>';}
function renderPalette(){if($('#palette .palgrid'))return;$('#palette').innerHTML=`<h6>FLOWCHART SYMBOLS</h6><p class="pal-hint">Drag a symbol onto the canvas</p><div class="palgrid">`+Object.entries(TYPES).map(([k,T])=>`<div class="psym" data-type="${k}" tabindex="0" role="button" aria-label="${T.name} symbol"><svg viewBox="0 0 64 36">${shp(k,32,18,k==='decision'?58:52,k==='decision'?32:24,`fill="${T.f}" stroke="${T.s}" stroke-width="2"`)}</svg><span><b>${T.name}</b><small>${T.mean}</small></span></div>`).join('')+'</div>';}
R.flow=function(){renderPalette();
 if(!S.project){$('#fcStage').innerHTML=lock('No project selected','Choose your project to open the flowchart canvas.','select');$('#fcTitle').textContent='Project flowchart';$('#fcNext').textContent='';$('#fcCount').textContent='0';$('#fcBar').style.width='0';return;}
 if(S.flowProject!==S.project){S.flow=0;S.flowProject=S.project;persist();}
 drawFC();if(!DATA[S.project])getData(S.project).then(()=>{if(S.cur==='flow')drawFC();});};
function drawFC(){const st=flowSteps();$('#fcStage').innerHTML=fcSVG(st,S.flow,false);$('#fcCount').textContent=S.flow;$('#fcBar').style.width=S.flow*10+'%';$('#fcTitle').textContent=S.project;
 $('#fcNext').innerHTML=S.flow<10?`Next: <b>step ${S.flow+1}</b>, "${esc(st[S.flow].text)}". Which symbol belongs here?`:'<b style="color:var(--ok)">Flowchart complete.</b> Click Save &amp; Continue.';}
function place(type){if(S.cur!=='flow')return;if(!S.project){toast('Choose a project first.');return;}if(S.flow>=10){toast('All 10 steps are placed. Click Save & Continue.');return;}
 const st=flowSteps()[S.flow];
 if(st.type!==type){toast(`Not quite. Step ${S.flow+1} "${st.text}" needs a ${TYPES[st.type].name} symbol.`,3800);const g=$('#fcNextSlot');if(g){g.classList.remove('shake');void g.getBBox();g.classList.add('shake');}return;}
 S.flow++;S.flowProject=S.project;persist();drawFC();refresh();toast(S.flow<10?`Step ${S.flow} placed: ${st.text}`:'Flowchart complete!');}
$('#fcUndo').addEventListener('click',()=>{if(!S.flow)return;S.flow--;persist();drawFC();refresh();});
$('#fcReset').addEventListener('click',()=>{if(!S.flow||!confirm('Clear the whole flowchart?'))return;S.flow=0;persist();drawFC();refresh();});
/* drag and drop (pointer events: mouse, pen and touch) */
let drag=null;
$('#palette').addEventListener('pointerdown',e=>{const it=e.target.closest('.psym');if(!it)return;e.preventDefault();drag={type:it.dataset.type,x:e.clientX,y:e.clientY,moved:false,ghost:null};});
document.addEventListener('pointermove',e=>{if(!drag)return;if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
 if(!drag.ghost){drag.moved=true;const T=TYPES[drag.type];const g=document.createElement('div');g.className='dragghost';g.innerHTML=`<svg viewBox="0 0 120 60" width="120" height="60">${shp(drag.type,60,30,drag.type==='decision'?110:104,drag.type==='decision'?56:42,`fill="${T.f}" stroke="${T.s}" stroke-width="2.4"`)}</svg>`;document.body.appendChild(g);drag.ghost=g;}
 drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
 const r=$('#fcStage').getBoundingClientRect();$('#fcStage').classList.toggle('over',e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom);});
document.addEventListener('pointerup',e=>{if(!drag)return;const d=drag;drag=null;if(d.ghost)d.ghost.remove();$('#fcStage').classList.remove('over');
 if(!d.moved){place(d.type);return;}const r=$('#fcStage').getBoundingClientRect();
 if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)place(d.type);else toast('Drop the symbol on the canvas.');});
$('#palette').addEventListener('keydown',e=>{const it=e.target.closest('.psym');if(it&&(e.key==='Enter'||e.key===' ')){e.preventDefault();place(it.dataset.type);}});

/* =====================================================================
   6. DATA ANALYSIS
   ===================================================================== */
R.data=async function(){const box=$('#dataBody');if(!S.project){box.innerHTML=lock('No project selected','Choose your project to open its data sheet.','select');return;}
 box.innerHTML='<div class="card loading">Loading the data sheet from Google Sheets…</div>';const p=S.project,d=await getData(p);if(S.cur!=='data'||p!==S.project)return;
 if(!d){box.innerHTML='<div class="warnbox">The data sheet for this project could not be loaded.</div>';return;}
 let h=`<div class="dinfo"><span class="pill">Sheet: <b>${esc(p)}</b></span><span class="pill">${d.rows.length} rows | ${d.headers.length} columns</span><span class="pill" id="fixPill"></span></div><div class="tblwrap"><table class="dt"><thead><tr><th>Row</th>${d.headers.map((x,c)=>`<th><small>${colL(c)} | ${d.types[c].toUpperCase()}</small>${esc(x)}</th>`).join('')}</tr></thead><tbody>`;
 d.rows.forEach((row,r)=>{h+=`<tr><td class="rn">${r+2}</td>`+row.map((v,c)=>{const rc=d.red.find(x=>x.r===r&&x.c===c);if(!rc)return `<td>${esc(v)}</td>`;
  const k=r+','+c,val=S.edits[k]!=null?S.edits[k]:rc.orig;return `<td class="redc${editOk(d,rc)?' fixed':''}"><input data-rc="${k}" value="${esc(val)}" placeholder="(empty)" title="${esc(hintFor(rc))}" aria-label="Cell ${colL(c)}${r+2}"><small>${editOk(d,rc)?'✓ Corrected':esc(hintFor(rc))}</small></td>`;}).join('')+'</tr>';});
 box.innerHTML=h+'</tbody></table></div><div class="stats" id="stats"></div>';updFix(d);renderStats(d);};
function updFix(d){const ok=d.red.filter(rc=>editOk(d,rc)).length,p=$('#fixPill');if(p){p.className='pill '+(ok===d.red.length?'green':'red');p.innerHTML=`<b>${ok} / ${d.red.length}</b> red cells corrected`;}}
function renderStats(d){const A=analyze(d),el=$('#stats');if(!el)return;let h='';
 A.nums.slice(0,4).forEach(n=>{const v=colVals(d,n.c),sum=v.reduce((a,b)=>a+b,0);h+=`<div class="stat"><span>${esc(n.name)}</span><b>${fmt(sum)}</b><small>Total | Avg ${fmt(v.length?sum/v.length:NaN)} | Min ${fmt(Math.min(...v))} | Max ${fmt(Math.max(...v))}</small></div>`;});
 if(A.cat&&A.num){const g=grp(d,A.cat.c,A.num.c,'sum').sort((a,b)=>b.v-a.v)[0];if(g)h+=`<div class="stat"><span>Top ${esc(A.cat.name)}</span><b>${esc(g.k)}</b><small>${esc(A.num.name)}: ${fmt(g.v)}</small></div>`;}
 h+=`<div class="stat"><span>Records</span><b>${d.rows.length}</b><small>${d.headers.length} columns in this sheet</small></div>`;el.innerHTML=h;}
let statT=0;
$('#dataBody').addEventListener('input',e=>{const inp=e.target.closest('input[data-rc]');if(!inp)return;const d=DATA[S.project];if(!d)return;const k=inp.dataset.rc,[r,c]=k.split(',').map(Number),rc=d.red.find(x=>x.r===r&&x.c===c);
 S.edits[k]=inp.value;persist();const ok=editOk(d,rc),td=inp.closest('td');td.classList.toggle('fixed',ok);td.querySelector('small').textContent=ok?'✓ Corrected':hintFor(rc);updFix(d);
 clearTimeout(statT);statT=setTimeout(()=>{renderStats(d);refresh();},350);});

/* =====================================================================
   7. DASHBOARD DESIGNING
   ===================================================================== */
const CHARTS=[
 {id:'kpi',n:'KPI Summary Cards',d:'Totals, averages and top category'},
 {id:'barCat',n:'Bar Chart',d:'Total value by category'},
 {id:'hbarTop',n:'Horizontal Bar: Top 10',d:'Ranking of the highest values'},
 {id:'lineTrend',n:'Line Chart: Trend',d:'How values change over time'},
 {id:'areaCum',n:'Area Chart: Cumulative',d:'Running total over time'},
 {id:'pie',n:'Pie Chart',d:'Share of the total by category'},
 {id:'doughnut',n:'Doughnut Chart',d:'Number of records by group'},
 {id:'stacked',n:'Stacked Bar Chart',d:'Category split by a second group'},
 {id:'radar',n:'Radar Chart',d:'Compare groups across measures'},
 {id:'polar',n:'Polar Area Chart',d:'Average value by category'},
 {id:'scatter',n:'Scatter Plot',d:'Relationship between two measures'},
 {id:'hist',n:'Histogram',d:'Distribution of values'},
 {id:'table',n:'Data Table: Top Records',d:'The 10 highest records'}];
const PAL=['#4C9AFF','#F5B841','#36CFC9','#FF6B6B','#9775FA','#69DB7C','#FFA94D','#F783AC','#74C0FC','#B2F2BB'];
const alpha=(h,a)=>h+Math.round(a*255).toString(16).padStart(2,'0');
if(window.Chart){Chart.defaults.color='#B8C5DE';Chart.defaults.borderColor='rgba(255,255,255,.08)';Chart.defaults.font.family="'Manrope',system-ui,sans-serif";Chart.defaults.plugins.legend.labels.boxWidth=12;}
function chartConfig(id,d,A){
 const num=A.num,cat=A.cat||A.date,cat2=A.cat2||A.cat;if(!num)return null;
 const nm=num.name,base={responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{}}},scales:{x:{grid:{color:'rgba(255,255,255,.05)'}},y:{beginAtZero:true,grid:{color:'rgba(255,255,255,.07)'}}}};
 const opts=o=>Object.assign({},base,o);const noAxes={responsive:true,maintainAspectRatio:false,plugins:{legend:{display:true,position:'right'}}};
 const trend=()=>{if(A.date){const g=grp(d,A.date.c,num.c,'sum').sort((a,b)=>parseD(a.k)-parseD(b.k));return g;}return d.rows.map((_,r)=>({k:'Row '+(r+2),v:numv(cell(d,r,num.c))||0}));};
 const top=(g,n)=>{g.sort((a,b)=>b.v-a.v);if(g.length<=n)return g;const rest=g.slice(n-1).reduce((a,b)=>a+b.v,0);return [...g.slice(0,n-1),{k:'Other',v:rest}];};
 switch(id){
  case 'barCat':{const g=grp(d,cat?cat.c:null,num.c,'sum').sort((a,b)=>b.v-a.v).slice(0,12);return {title:`Total ${nm} by ${cat?cat.name:'row'}`,sub:'Which group contributes the most',cfg:{type:'bar',data:{labels:g.map(x=>x.k),datasets:[{data:g.map(x=>x.v),backgroundColor:g.map((_,i)=>PAL[i%PAL.length]),borderRadius:8,maxBarThickness:46}]},options:opts()}};}
  case 'hbarTop':{const c2=cat2||cat;const g=grp(d,c2?c2.c:null,num.c,'sum').sort((a,b)=>b.v-a.v).slice(0,10);return {title:`Top 10 ${c2?c2.name:'records'} by ${nm}`,sub:'Highest values ranked',cfg:{type:'bar',data:{labels:g.map(x=>x.k),datasets:[{data:g.map(x=>x.v),backgroundColor:alpha('#9775FA',.85),borderRadius:6}]},options:opts({indexAxis:'y',scales:{x:{beginAtZero:true,grid:{color:'rgba(255,255,255,.07)'}},y:{grid:{display:false}}}})}};}
  case 'lineTrend':{const g=trend();return {title:`${nm} trend`,sub:A.date?`By ${A.date.name}`:'By row order',cfg:{type:'line',data:{labels:g.map(x=>x.k),datasets:[{data:g.map(x=>x.v),borderColor:'#4C9AFF',backgroundColor:'#4C9AFF',tension:.35,pointRadius:3,borderWidth:2.5}]},options:opts()}};}
  case 'areaCum':{let t=0;const g=trend().map(x=>({k:x.k,v:(t+=x.v)}));return {title:`Cumulative ${nm}`,sub:'Running total over time',cfg:{type:'line',data:{labels:g.map(x=>x.k),datasets:[{data:g.map(x=>x.v),borderColor:'#36CFC9',backgroundColor:alpha('#36CFC9',.25),fill:true,tension:.3,pointRadius:0,borderWidth:2.5}]},options:opts()}};}
  case 'pie':{const g=top(grp(d,cat?cat.c:null,num.c,'sum'),8);return {title:`Share of ${nm} by ${cat?cat.name:'row'}`,sub:'Percentage of the total',cfg:{type:'pie',data:{labels:g.map(x=>x.k),datasets:[{data:g.map(x=>x.v),backgroundColor:PAL,borderColor:'#0F1A33',borderWidth:2}]},options:noAxes}};}
  case 'doughnut':{const c2=cat2||cat;const g=top(grp(d,c2?c2.c:null,null,'count'),8);return {title:`Records by ${c2?c2.name:'row'}`,sub:'Number of records in each group',cfg:{type:'doughnut',data:{labels:g.map(x=>x.k),datasets:[{data:g.map(x=>x.v),backgroundColor:PAL.slice(2).concat(PAL),borderColor:'#0F1A33',borderWidth:2}]},options:Object.assign({},noAxes,{cutout:'62%'})}};}
  case 'stacked':{if(!A.cat||!A.cat2||A.cat.c===A.cat2.c){const g=grp(d,cat?cat.c:null,num.c,'avg');return {title:`Average ${nm} by ${cat?cat.name:'row'}`,sub:'Only one category column, so averages are shown',cfg:{type:'bar',data:{labels:g.map(x=>x.k),datasets:[{data:g.map(x=>x.v),backgroundColor:alpha('#FFA94D',.9),borderRadius:6}]},options:opts()}};}
   const L=grp(d,A.cat.c,num.c,'sum').sort((a,b)=>b.v-a.v).slice(0,10).map(x=>x.k),S2=grp(d,A.cat2.c,num.c,'sum').sort((a,b)=>b.v-a.v).slice(0,6).map(x=>x.k);
   const ds=S2.map((s2,i)=>({label:s2,backgroundColor:PAL[i%PAL.length],borderRadius:4,data:L.map(l=>d.rows.reduce((a,_,r)=>a+((cell(d,r,A.cat.c).trim()||'(blank)')===l&&(cell(d,r,A.cat2.c).trim()||'(blank)')===s2?(numv(cell(d,r,num.c))||0):0),0))}));
   return {title:`${nm} by ${A.cat.name} and ${A.cat2.name}`,sub:'Stacked totals',cfg:{type:'bar',data:{labels:L,datasets:ds},options:opts({plugins:{legend:{display:true,position:'bottom'}},scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,beginAtZero:true,grid:{color:'rgba(255,255,255,.07)'}}}})}};}
  case 'radar':{const ns=A.nums.slice(0,6);if(ns.length>=3&&cat){const gs=grp(d,cat.c,num.c,'sum').sort((a,b)=>b.v-a.v).slice(0,4).map(x=>x.k);
    const avg=(k,c)=>{const v=d.rows.map((_,r)=>(cell(d,r,cat.c).trim()||'(blank)')===k?numv(cell(d,r,c)):NaN).filter(Number.isFinite);return v.length?v.reduce((a,b)=>a+b,0)/v.length:0;};
    const mx=ns.map(n=>Math.max(...gs.map(k=>avg(k,n.c)),1e-9));
    return {title:`${cat.name} compared across measures`,sub:'Average of each measure, as % of the highest group',cfg:{type:'radar',data:{labels:ns.map(n=>n.name),datasets:gs.map((k,i)=>({label:k,data:ns.map((n,j)=>Math.round(avg(k,n.c)/mx[j]*100)),borderColor:PAL[i],backgroundColor:alpha(PAL[i],.18),pointRadius:2}))},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'}},scales:{r:{beginAtZero:true,max:100,grid:{color:'rgba(255,255,255,.1)'},angleLines:{color:'rgba(255,255,255,.1)'},pointLabels:{color:'#B8C5DE'},ticks:{display:false}}}}}};}
   const g=grp(d,cat?cat.c:null,num.c,'avg').slice(0,8);return {title:`Average ${nm} by ${cat?cat.name:'row'}`,sub:'Radar view',cfg:{type:'radar',data:{labels:g.map(x=>x.k),datasets:[{data:g.map(x=>x.v),borderColor:'#F5B841',backgroundColor:alpha('#F5B841',.2)}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{r:{beginAtZero:true,grid:{color:'rgba(255,255,255,.1)'},angleLines:{color:'rgba(255,255,255,.1)'},pointLabels:{color:'#B8C5DE'},ticks:{display:false}}}}}};}
  case 'polar':{const g=grp(d,cat?cat.c:null,num.c,'avg').sort((a,b)=>b.v-a.v).slice(0,8);return {title:`Average ${nm} by ${cat?cat.name:'row'}`,sub:'Larger slice = higher average',cfg:{type:'polarArea',data:{labels:g.map(x=>x.k),datasets:[{data:g.map(x=>x.v),backgroundColor:PAL.map(c=>alpha(c,.7)),borderColor:'#0F1A33'}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'right'}},scales:{r:{grid:{color:'rgba(255,255,255,.1)'},ticks:{display:false}}}}}};}
  case 'scatter':{const n2=A.num2;const pts=d.rows.map((_,r)=>({x:n2?numv(cell(d,r,num.c)):r+2,y:n2?numv(cell(d,r,n2.c)):numv(cell(d,r,num.c))})).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
   return {title:n2?`${nm} vs ${n2.name}`:`${nm} by row`,sub:'Each dot is one record',cfg:{type:'scatter',data:{datasets:[{data:pts,backgroundColor:alpha('#FF6B6B',.85),pointRadius:5}]},options:opts({scales:{x:{title:{display:true,text:n2?nm:'Row',color:'#8EA2C4'},grid:{color:'rgba(255,255,255,.05)'}},y:{title:{display:true,text:n2?n2.name:nm,color:'#8EA2C4'},grid:{color:'rgba(255,255,255,.07)'}}}})}};}
  case 'hist':{const v=colVals(d,num.c);if(!v.length)return null;const mn=Math.min(...v),mx=Math.max(...v),B=6,w=(mx-mn)/B||1;const bins=Array(B).fill(0);v.forEach(x=>bins[Math.min(B-1,Math.floor((x-mn)/w))]++);
   return {title:`Distribution of ${nm}`,sub:'How many records fall in each range',cfg:{type:'bar',data:{labels:bins.map((_,i)=>`${fmt(mn+i*w)}–${fmt(mn+(i+1)*w)}`),datasets:[{data:bins,backgroundColor:alpha('#69DB7C',.85),borderRadius:4,barPercentage:1,categoryPercentage:.96}]},options:opts()}};}
 }return null;}
function kpiData(d,A){const out=[];out.push({k:'Records',v:String(d.rows.length),s:`${d.headers.length} columns`,c:'#4C9AFF'});
 if(A.num){const v=colVals(d,A.num.c),sum=v.reduce((a,b)=>a+b,0);out.push({k:'Total '+A.num.name,v:fmt(sum),s:'Sum of all records',c:'#F5B841'});out.push({k:'Average '+A.num.name,v:fmt(v.length?sum/v.length:NaN),s:`Min ${fmt(Math.min(...v))} | Max ${fmt(Math.max(...v))}`,c:'#36CFC9'});
  if(A.cat){const g=grp(d,A.cat.c,A.num.c,'sum').sort((a,b)=>b.v-a.v)[0];if(g)out.push({k:'Top '+A.cat.name,v:g.k,s:`${fmt(g.v)} ${A.num.name}`,c:'#FF6B6B'});}}
 out.push({k:'Data fixes',v:`${d.red.filter(rc=>editOk(d,rc)).length} / ${d.red.length}`,s:'Red cells corrected',c:'#69DB7C'});return out;}
function topRows(d,A){const idx=d.rows.map((_,r)=>r);if(A.num)idx.sort((a,b)=>(numv(cell(d,b,A.num.c))||0)-(numv(cell(d,a,A.num.c))||0));const cols=d.headers.map((_,c)=>c).slice(0,7);return {cols,rows:idx.slice(0,10)};}
let LIVE=[];const destroyCharts=()=>{LIVE.forEach(c=>{try{c.destroy();}catch(_){}});LIVE=[];};
R.dash=async function(){$('#chartList').innerHTML=CHARTS.map(c=>`<label class="ck"><input type="checkbox" value="${c.id}"${S.charts.includes(c.id)?' checked':''}><span><b>${esc(c.n)}</b><small>${esc(c.d)}</small></span></label>`).join('');
 const b=$('#board');destroyCharts();if(!S.project){b.innerHTML=`<div class="bempty"><div>No project selected.<br><button class="btn pri sm" type="button" data-go="select" style="margin-top:12px">Choose a project →</button></div></div>`;return;}
 b.innerHTML='<div class="bempty">Loading your data…</div>';const p=S.project,d=await getData(p);if(S.cur!=='dash'||p!==S.project)return;if(!d){b.innerHTML='<div class="bempty">The data sheet could not be loaded.</div>';return;}buildBoard(d);};
$('#chartList').addEventListener('change',e=>{const i=e.target.closest('input');if(!i)return;S.charts=CHARTS.map(c=>c.id).filter(id=>id===i.value?i.checked:S.charts.includes(id));persist();refresh();const d=DATA[S.project];if(d)buildBoard(d);});
function buildBoard(d){destroyCharts();const A=analyze(d),b=$('#board'),sel=CHARTS.filter(c=>S.charts.includes(c.id));
 let h=`<div class="bhead"><div><span>LIVE PROJECT DASHBOARD</span><h3>${esc(S.project)}</h3></div><div class="bmeta">${esc(S.name||'Student')} | SID ${esc(S.sid||'—')} | ${esc(S.section||S.grade||'—')}</div></div>`;
 if(!sel.length){b.innerHTML=h+'<div class="bempty" style="min-height:320px">Tick charts in the chart list to build your dashboard.</div>';return;}
 if(!window.Chart){b.innerHTML=h+'<div class="bempty">The chart tool needs an internet connection.</div>';return;}
 if(S.charts.includes('kpi'))h+='<div class="kpis">'+kpiData(d,A).map(k=>`<div class="kpi" style="--k:${k.c}"><span>${esc(k.k)}</span><b title="${esc(k.v)}">${esc(k.v)}</b><small>${esc(k.s)}</small></div>`).join('')+'</div>';
 const made=[];h+='<div class="bgrid">';
 sel.forEach(c=>{if(c.id==='kpi')return;if(c.id==='table'){const t=topRows(d,A);h+=`<div class="bcard wide"><h5>Top 10 records${A.num?' by '+esc(A.num.name):''}</h5><small>Highest values in the data sheet</small><div style="overflow:auto"><table class="btbl"><thead><tr>${t.cols.map(cc=>`<th>${esc(d.headers[cc])}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r=>`<tr>${t.cols.map(cc=>`<td>${esc(cell(d,r,cc))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;return;}
  const m=chartConfig(c.id,d,A);if(!m){h+=`<div class="bcard"><h5>${esc(c.n)}</h5><small>This chart needs a numeric column in the data.</small></div>`;return;}
  made.push([c.id,m]);h+=`<div class="bcard"><h5>${esc(m.title)}</h5><small>${esc(m.sub)}</small><div class="cv"><canvas id="cv_${c.id}"></canvas></div></div>`;});
 b.innerHTML=h+'</div>';made.forEach(([id,m])=>{const cv=$('#cv_'+id);if(cv)LIVE.push(new Chart(cv,m.cfg));});}

/* =====================================================================
   MY PROJECT (load from Google Sheet)
   ===================================================================== */
const myMsg=(t,ok)=>{const m=$('#myMsg');m.textContent=t;m.classList.toggle('ok',!!ok);};
$('#btnMy').addEventListener('click',()=>{$('#m_grade').innerHTML=opt(C.GRADES,S.grade,'Choose grade…');$('#m_sid').value=S.sid||'';myMsg('');$('#myModal').hidden=false;setTimeout(()=>$('#m_grade').focus(),50);});
$('#myCancel').addEventListener('click',()=>{$('#myModal').hidden=true;});
$('#myModal').addEventListener('click',e=>{if(e.target.id==='myModal')$('#myModal').hidden=true;});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#myModal').hidden)$('#myModal').hidden=true;});
$('#m_sid').addEventListener('keydown',e=>{if(e.key==='Enter')$('#myLoad').click();});
$('#myLoad').addEventListener('click',async()=>{const g=$('#m_grade').value,sid=$('#m_sid').value.trim();if(!g||!sid){myMsg('Choose your grade and enter your SID.');return;}
 myMsg('Checking…',true);let rec=null;
 try{if(ONLINE){const j=await apiGet({action:'student',grade:g,sid});rec=j.found?j.record:null;setConn('ok');}else rec=localDB()[dbKey(g,sid)]||null;}
 catch(e){console.warn(e);myMsg('The Google Sheet could not be reached. Check your connection and try again.');return;}
 if(!rec){myMsg('No saved project was found for this grade and SID. Start in Student Info and click Save.');return;}
 S=Object.assign(blank(),rec,{cur:'info'});normalize();persist();$('#myModal').hidden=true;
 if(S.project&&!PROJECTS.includes(S.project))PROJECTS.push(S.project);if(S.project)getData(S.project);
 const first=STEPS.find(s=>!isDone(s.id));go(first?first.id:'dash');
 if(!first){if(!S.completedAt){S.completedAt=new Date().toISOString();persist();}showCert();}
 toast(`Welcome back, ${S.name||'student'}. Your project is loaded.`,3600);});

/* =====================================================================
   PROJECT REPORT (PDF)
   ===================================================================== */
const clean=s=>String(s==null?'':s).replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/…/g,'...').replace(/✓/g,'Yes').replace(/[^\x20-\x7E -ÿ]/g,'');
function imgData(src){return new Promise(res=>{const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas');c.width=im.naturalWidth||im.width;c.height=im.naturalHeight||im.height;const x=c.getContext('2d');x.drawImage(im,0,0,c.width,c.height);res({url:c.toDataURL('image/png'),w:c.width,h:c.height});}catch(_){res(null);}};im.onerror=()=>res(null);im.src=src;});}
function svgPng(svg,w,h){return new Promise(res=>{const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas');c.width=w*2;c.height=h*2;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/png'));}catch(_){res(null);}};im.onerror=()=>res(null);im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);});}
const BGFILL={id:'bgfill',beforeDraw(c){const x=c.ctx;x.save();x.globalCompositeOperation='destination-over';x.fillStyle='#0F1A33';x.fillRect(0,0,c.width,c.height);x.restore();}};
function chartImages(d){const out=[];if(!window.Chart||!d)return out;const A=analyze(d),host=document.createElement('div');host.style.cssText='position:fixed;left:-12000px;top:0;width:900px';document.body.appendChild(host);
 S.charts.forEach(id=>{if(id==='kpi'||id==='table')return;const m=chartConfig(id,d,A);if(!m)return;const cv=document.createElement('canvas');cv.width=900;cv.height=520;host.appendChild(cv);
  const cfg=Object.assign({},m.cfg,{options:Object.assign({},m.cfg.options,{responsive:false,animation:false,devicePixelRatio:1}),plugins:[BGFILL]});
  try{const ch=new Chart(cv,cfg);out.push({title:m.title,sub:m.sub,img:ch.toBase64Image('image/png',1)});ch.destroy();}catch(e){console.warn(e);}});
 host.remove();return out;}
$('#btnReport').addEventListener('click',async()=>{
 const J=window.jspdf&&window.jspdf.jsPDF;if(!J){toast('The PDF tool needs an internet connection. Connect and try again.');return;}
 const e=validate('info');if(e.length){toast('Complete Student Info first.');go('info');showErr('info',e);return;}
 toast('Building your Project Report…',8000);
 try{const d=S.project?await getData(S.project):null,logo=await imgData('Images/logo.png');const doc=new J({unit:'mm',format:'a4'});await writeReport(doc,d,logo);
  const safe=v=>clean(v).replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'');doc.save(`PBL_Project_Report_${safe(S.sid)}_${safe(S.name)}.pdf`);toast('Project Report downloaded.');}
 catch(err){console.error(err);toast('Sorry, the report could not be created.');}});
async function writeReport(doc,d,logo){
 const NAVY=[11,21,48],ACC=[76,110,245],VIO=[112,72,232],INK=[19,32,58],MUT=[93,107,130],LINE=[221,227,236],SOFT=[237,241,254],RED=[224,49,49],GRN=[30,158,90],GOLD=[245,184,65],WHITE=[255,255,255];
 const M=14,PW=()=>doc.internal.pageSize.getWidth(),PH=()=>doc.internal.pageSize.getHeight();
 const font=(sz,st,c)=>{doc.setFont('helvetica',st);doc.setFontSize(sz);doc.setTextColor(...c);};
 const hex=h=>h.match(/\w\w/g).map(x=>parseInt(x,16));
 const now=new Date(),dayDate=now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}),time=now.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
 const at=o=>{doc.autoTable(Object.assign({margin:{left:M,right:M,top:20,bottom:18},theme:'grid',styles:{font:'helvetica',fontSize:9,cellPadding:2.2,textColor:INK,lineColor:LINE,lineWidth:.2,overflow:'linebreak'},headStyles:{fillColor:NAVY,textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:[247,249,252]}},o));return doc.lastAutoTable.finalY+7;};
 const addLogo=(xr,y,h)=>{if(!logo)return 0;const w=h*logo.w/logo.h;doc.addImage(logo.url,'PNG',xr-w,y,w,h);return w;};
 const band=(n,title)=>{const W=PW();doc.setFillColor(...NAVY);doc.rect(0,0,W,24,'F');doc.setFillColor(...ACC);doc.rect(0,24,W,1.3,'F');
  const lw=addLogo(W-M,4,16);font(7.5,'bold',[175,192,218]);doc.text(clean(`${C.SCHOOL}: ${C.DEPT}`),M,8.5);font(14,'bold',WHITE);doc.text(clean(`${n}. ${title}`),M,18);
  font(8,'normal',[175,192,218]);doc.text(clean(`${S.name} | SID ${S.sid} | ${S.section||S.grade}`),W-M-(lw?lw+4:0),18,{align:'right'});return 34;};
 const note=(t,y,c)=>{font(9.5,'normal',c||MUT);const L=doc.splitTextToSize(clean(t),PW()-2*M);doc.text(L,M,y);return y+L.length*4.8+3;};
 const sub=(t,y)=>{font(10.5,'bold',INK);doc.text(clean(t),M,y);doc.setDrawColor(...LINE);doc.setLineWidth(.3);doc.line(M,y+2,PW()-M,y+2);return y+7;};
 const status=id=>isDone(id)?'Completed':'Pending';
 /* ---- Page 1: cover + student information ---- */
 let W=PW();doc.setFillColor(...NAVY);doc.rect(0,0,W,66,'F');doc.setFillColor(...ACC);doc.rect(0,66,W,1.6,'F');
 const lw=addLogo(W-M,10,24);font(16,'bold',WHITE);const tl=doc.splitTextToSize(clean(`${C.SCHOOL}: ${C.DEPT}`),W-2*M-(lw?lw+6:0));doc.text(tl,M,19);let y=19+tl.length*7;
 font(9.5,'normal',[205,215,235]);const sl=doc.splitTextToSize(clean(GUIDE_LINE),W-2*M-(lw?lw+6:0));doc.text(sl,M,y);y+=sl.length*5+3;
 font(9.5,'bold',GOLD);doc.text(clean(`${dayDate}  |  ${time}`),M,y);
 y=80;font(22,'bold',INK);doc.text('PBL Project Report',M,y);y+=7;font(11,'normal',MUT);doc.text(doc.splitTextToSize(clean(S.project||'No project selected'),W-2*M),M,y);y+=12;
 y=sub('1. Student Information',y);
 y=at({startY:y,body:[['Student Name',clean(S.name)],['SID',clean(S.sid)],['Grade',clean(S.grade)],['Class / Section',clean(S.section)],['PBL Phase',clean(S.phase||'-')],['Project',clean(S.project||'-')],['Project Type',clean(S.ptype||'-')],['Project Guide',clean(`${C.GUIDE_NAME} | ${C.GUIDE_ROLE} | ${C.GUIDE_DEPT} | ${C.GUIDE_SCHOOL}`)]],columnStyles:{0:{fontStyle:'bold',fillColor:SOFT,cellWidth:45}},alternateRowStyles:{}});
 y=sub('Project progress',y);
 at({startY:y,head:[['#','Section','Status']],body:STEPS.map(s=>[s.n,s.t,status(s.id)]),columnStyles:{0:{cellWidth:10,halign:'center'},2:{cellWidth:35,fontStyle:'bold'}},didParseCell:c=>{if(c.section==='body'&&c.column.index===2)c.cell.styles.textColor=c.cell.raw==='Completed'?GRN:RED;}});
 /* ---- Page 2: project selection ---- */
 doc.addPage('a4','portrait');y=band(2,'Project Selection');
 y=at({startY:y,body:[['PBL Phase',clean(S.phase||'-')],['Project',clean(S.project||'-')],['Project Type',clean(S.ptype||'-')],['Data sheet',d?`${d.rows.length} rows, ${d.headers.length} columns`:'-'],['Cells to correct',d?String(d.red.length):'-'],['Status',status('select')]],columnStyles:{0:{fontStyle:'bold',fillColor:SOFT,cellWidth:45}},alternateRowStyles:{}});
 if(d){y=sub('Data sheet columns',y);at({startY:y,head:[['Column','Name','Data type']],body:d.headers.map((h,c)=>[colL(c),clean(h),d.types[c]==='num'?'Number':d.types[c]==='date'?'Date':'Text']),columnStyles:{0:{cellWidth:18,halign:'center'}}});}
 /* ---- Page 3: rubric ---- */
 doc.addPage('a4','portrait');y=band(3,'Project Rubric');
 y=at({startY:y,head:[['Criterion','Excellent (4)','Proficient (3)','Developing (2)','Beginning (1)','Marks']],body:[...RUB.map(r=>[clean(r.c),...r.l.map(clean),r.m]),['Total','','','','',RUB.reduce((a,r)=>a+(r.m||0),0)]],styles:{fontSize:8,cellPadding:2,valign:'top',textColor:INK,lineColor:LINE,lineWidth:.2},columnStyles:{0:{fontStyle:'bold',cellWidth:30,fillColor:[247,249,252]},5:{cellWidth:14,halign:'center',fontStyle:'bold'}},didParseCell:c=>{if(c.section==='head'){const f=[NAVY,GRN,ACC,[232,137,12],RED,NAVY][c.column.index];c.cell.styles.fillColor=f;}if(c.section==='body'&&c.row.index===RUB.length){c.cell.styles.fillColor=SOFT;c.cell.styles.fontStyle='bold';}}});
 note(`Rubric read and acknowledged by the student: ${S.rubricOk?'Yes':'No'}`,y,S.rubricOk?GRN:RED);
 /* ---- Page 4: Gantt chart (landscape) ---- */
 doc.addPage('a4','landscape');W=PW();y=band(4,'Project Planning');
 if(!S.weeks.length)note('No project weeks have been selected yet.',y);
 else{const weeks=S.weeks,LW=58,GX=M+LW,GW=W-M-GX,cols=weeks.length*5,CW=GW/cols,RH=10,top=y;
  y=note(`Selected weeks: ${weeks.map(w=>'WEEK '+w).join(', ')}`,y);const y0=y;
  weeks.forEach((w,k)=>{const x=GX+k*5*CW;doc.setFillColor(28,42,92);doc.rect(x,y0,5*CW,7,'F');font(Math.min(8,Math.max(5,CW*5/4.2)),'bold',WHITE);doc.text(`WEEK ${w}`,x+5*CW/2,y0+4.8,{align:'center'});
   DAYN.forEach((dn,j)=>{font(Math.max(4.5,Math.min(7,CW*1.5)),'normal',MUT);doc.text(CW>7?dn:dn[0],GX+(k*5+j)*CW+CW/2,y0+11.5,{align:'center'});});});
  font(7.5,'bold',MUT);doc.text('PROJECT STEP',M+2,y0+11.5);let yy=y0+14;
  STEPS.forEach((s,i)=>{if(i%2===0){doc.setFillColor(248,250,253);doc.rect(M,yy,W-2*M,RH,'F');}const c=hex(ROWC[i]);doc.setFillColor(...c);doc.roundedRect(M+2,yy+3.5,3,3,.6,.6,'F');font(8.2,'bold',INK);doc.text(clean(`${s.n}. ${s.t}`),M+7,yy+6.3);
   (S.gantt[i]||[]).forEach(k=>{const [w,j]=k.split('-').map(Number),wi=weeks.indexOf(w);if(wi<0)return;doc.setFillColor(...c);doc.roundedRect(GX+(wi*5+j)*CW+.5,yy+2,CW-1,RH-4,1,1,'F');});yy+=RH;});
  for(let i=0;i<=cols;i++){const x=GX+i*CW;if(i%5===0){doc.setLineWidth(.45);doc.setDrawColor(190,200,215);doc.line(x,y0,x,yy);}else{doc.setLineWidth(.12);doc.setDrawColor(...LINE);doc.line(x,y0+7,x,yy);}}
  doc.setDrawColor(...LINE);doc.setLineWidth(.3);doc.rect(M,y0,W-2*M,yy-y0);y=yy+8;
  at({startY:y,head:[['#','Project step','Days planned','Weeks used']],body:STEPS.map((s,i)=>{const a=S.gantt[i]||[],ws=[...new Set(a.map(k=>+k.split('-')[0]))].sort((x,z)=>x-z);return [s.n,s.t,a.length,ws.length?ws.map(w=>'Week '+w).join(', '):'-'];}),styles:{fontSize:8.5,cellPadding:1.8},columnStyles:{0:{cellWidth:10,halign:'center'},2:{cellWidth:28,halign:'center'}}});}
 /* ---- Page 5: flowchart ---- */
 doc.addPage('a4','portrait');W=PW();y=band(5,'Project Flowchart');
 if(!S.project)note('No project selected.',y);
 else{const st=flowSteps();y=note(`${S.flow} of 10 steps completed for "${S.project}".`,y);
  const png=await svgPng(fcSVG(st,S.flow,true),FC.VW,FC.VH);const iw=W-2*M,ih=iw*FC.VH/FC.VW;
  if(png){doc.setDrawColor(...LINE);doc.roundedRect(M,y,iw,ih,2,2,'S');doc.addImage(png,'PNG',M+1,y+1,iw-2,ih-2);y+=ih+7;}
  at({startY:y,head:[['Step','Symbol','Step text','Placed']],body:st.map((s,i)=>[i+1,TYPES[s.type].name,clean(s.text),i<S.flow?'Yes':'No']),styles:{fontSize:8.5,cellPadding:1.6},columnStyles:{0:{cellWidth:12,halign:'center'},1:{cellWidth:32},3:{cellWidth:18,halign:'center'}},didParseCell:c=>{if(c.section==='body'&&c.column.index===3)c.cell.styles.textColor=c.cell.raw==='Yes'?GRN:RED;}});}
 /* ---- Page 6: data analysis ---- */
 doc.addPage('a4','portrait');W=PW();y=band(6,'Data Analysis');
 if(!d)note('No data sheet loaded.',y);
 else{const okN=d.red.filter(rc=>editOk(d,rc)).length;y=note(`Data sheet: ${S.project} | ${d.rows.length} rows | ${okN} of ${d.red.length} red cells corrected. Corrected cells are green, uncorrected cells are red.`,y);
  const cols=d.headers.map((_,c)=>c).slice(0,8),rowsN=Math.min(d.rows.length,20);
  y=at({startY:y,head:[['Row',...cols.map(c=>clean(d.headers[c]))]],body:d.rows.slice(0,rowsN).map((_,r)=>[r+2,...cols.map(c=>clean(cell(d,r,c)))]),styles:{fontSize:6.8,cellPadding:1},headStyles:{fillColor:[28,42,92],textColor:255,fontSize:6.8},columnStyles:{0:{cellWidth:9,halign:'center',textColor:MUT}},
   didParseCell:c=>{if(c.section!=='body'||c.column.index===0)return;const r=c.row.index,cc=cols[c.column.index-1],rc=d.red.find(x=>x.r===r&&x.c===cc);if(rc){const ok=editOk(d,rc);c.cell.styles.fillColor=ok?[211,249,216]:[255,201,201];c.cell.styles.fontStyle='bold';}}});
  if(rowsN<d.rows.length)y=note(`Showing the first ${rowsN} of ${d.rows.length} rows.`,y-4);
  y=sub('Corrections made',y);
  y=at({startY:y,head:[['Cell','Column','Original value','Corrected value','Status']],body:d.red.map(rc=>[`${colL(rc.c)}${rc.r+2}`,clean(d.headers[rc.c]),clean(rc.orig||'(empty)'),clean(S.edits[rc.r+','+rc.c]!=null?S.edits[rc.r+','+rc.c]:'-'),editOk(d,rc)?'Corrected':'Not corrected']),styles:{fontSize:8,cellPadding:1.4},didParseCell:c=>{if(c.section==='body'&&c.column.index===4)c.cell.styles.textColor=c.cell.raw==='Corrected'?GRN:RED;}});
  const A=analyze(d);if(A.nums.length){y=sub('Summary statistics',y);at({startY:y,head:[['Measure','Total','Average','Minimum','Maximum']],body:A.nums.slice(0,4).map(n=>{const v=colVals(d,n.c),s=v.reduce((a,b)=>a+b,0);return [clean(n.name),fmt(s),fmt(v.length?s/v.length:NaN),fmt(Math.min(...v)),fmt(Math.max(...v))];}),styles:{fontSize:8.5}});}}
 /* ---- Page 7: dashboard ---- */
 doc.addPage('a4','portrait');W=PW();y=band(7,'Dashboard Designing');
 if(!d||!S.charts.length)note('No dashboard charts have been selected yet.',y);
 else{y=note(`Selected charts (${S.charts.length}): ${CHARTS.filter(c=>S.charts.includes(c.id)).map(c=>c.n).join(', ')}.`,y);const A=analyze(d);
  if(S.charts.includes('kpi'))y=at({startY:y,head:[['KPI','Value','Detail']],body:kpiData(d,A).map(k=>[clean(k.k),clean(k.v),clean(k.s)]),styles:{fontSize:8,cellPadding:1.4}});
  const imgs=chartImages(d),NC=imgs.length>4?3:2,iw=(W-2*M-4*(NC-1))/NC,ih=iw*520/900;
  imgs.forEach((im,i)=>{const col=i%NC;if(col===0&&y+ih+10>PH()-18){doc.addPage('a4','portrait');y=20;}const x=M+col*(iw+4);
   font(NC===3?7:8.5,'bold',INK);doc.text(doc.splitTextToSize(clean(im.title),iw)[0],x,y);doc.addImage(im.img,'PNG',x,y+1.5,iw,ih);if(col===NC-1||i===imgs.length-1)y+=ih+8;});
  if(S.charts.includes('table')){const t=topRows(d,A);if(y+62>PH()-18){doc.addPage('a4','portrait');y=20;}y=sub('Top 10 records',y);at({startY:y,head:[t.cols.map(c=>clean(d.headers[c]))],body:t.rows.map(r=>t.cols.map(c=>clean(cell(d,r,c)))),styles:{fontSize:6.8,cellPadding:1}});}}
 if(allDone()){doc.addPage('a4','landscape');drawCert(doc,logo);}
 /* ---- footers ---- */
 const n=doc.getNumberOfPages(),certP=allDone()?n:0;for(let i=1;i<=n;i++){doc.setPage(i);if(i===certP)continue;const pw=PW(),ph=PH();doc.setDrawColor(...LINE);doc.setLineWidth(.3);doc.line(M,ph-12,pw-M,ph-12);
  font(7.2,'normal',MUT);doc.text(clean(`PBL Project Report | ${S.project||''} | ${S.name} (SID ${S.sid})`),M,ph-7.5);font(7.2,'bold',VIO);doc.text(`Page ${i} of ${n}`,pw-M,ph-7.5,{align:'right'});}}

/* =====================================================================
   CERTIFICATE OF COMPLETION
   ===================================================================== */
const certDate=()=>{const d=S.completedAt?new Date(S.completedAt):new Date();return d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});};
const CERT_MSG='In recognition of successfully completing PBL Phase II and Phase III with dedication and excellence: planning the project, designing its flowchart, cleaning and analyzing real data, and building an interactive dashboard to support real-life decisions.';
function showCert(){if(!allDone()){toast('Complete all 7 steps to receive your certificate.');return;}
 const L='<img class="clogo %s" src="Images/logo.png" alt="" onerror="this.classList.add(\'missing\')">';
 $('#certSheet').innerHTML=`<div class="cframe">${L.replace('%s','l')}${L.replace('%s','r')}
  <div class="ctop">${esc(C.SCHOOL)}</div><div class="csub">Project Based Learning</div><div class="crule"></div>
  <div class="ctitle">Certificate of Completion</div><div class="cline">This certificate is proudly presented to</div>
  <div class="cname">${esc(S.name)}</div><div class="cmeta">${esc(S.section||S.grade)} &nbsp;|&nbsp; SID ${esc(S.sid)}</div>
  <div class="cline">for successfully completing the project</div><div class="cproj">${esc(S.project)}</div>
  <p class="cmsg">${esc(CERT_MSG)}</p>
  <div class="cfoot"><div><b>${esc(certDate())}</b><span>DATE OF COMPLETION</span></div><div class="seal"><span><i>★</i>PBL<br>II &amp; III</span></div><div><b>${esc(C.GUIDE_NAME)}</b><span>PROJECT GUIDE | ${esc(C.GUIDE_DEPT.toUpperCase())}</span></div></div></div>`;
 $('#certModal').hidden=false;refresh();}
$('#certClose').addEventListener('click',()=>{$('#certModal').hidden=true;});
$('#certModal').addEventListener('click',e=>{if(e.target.id==='certModal')$('#certModal').hidden=true;});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#certModal').hidden)$('#certModal').hidden=true;});
$('#certPdf').addEventListener('click',async()=>{const J=window.jspdf&&window.jspdf.jsPDF;if(!J){toast('The PDF tool needs an internet connection.');return;}
 try{const logo=await imgData('Images/logo.png'),doc=new J({unit:'mm',format:'a4',orientation:'landscape'});drawCert(doc,logo);
  const safe=v=>clean(v).replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'');doc.save(`PBL_Certificate_${safe(S.sid)}_${safe(S.name)}.pdf`);toast('Certificate downloaded.');}
 catch(err){console.error(err);toast('Sorry, the certificate could not be created.');}});
function drawCert(doc,logo){const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),cx=W/2;
 const NAVY=[11,21,48],GOLD=[201,150,43],INK=[19,32,58],MUT=[93,107,130],VIO=[76,59,196];
 const font=(f,st,sz,c)=>{doc.setFont(f,st);doc.setFontSize(sz);doc.setTextColor(...c);};
 doc.setFillColor(251,246,233);doc.rect(0,0,W,H,'F');
 doc.setDrawColor(...NAVY);doc.setLineWidth(3);doc.rect(8,8,W-16,H-16);
 doc.setDrawColor(...GOLD);doc.setLineWidth(.8);doc.rect(13,13,W-26,H-26);doc.setLineWidth(.3);doc.rect(15,15,W-30,H-30);
 [[13,13],[W-13,13],[13,H-13],[W-13,H-13]].forEach(([x,y])=>{doc.setFillColor(...GOLD);doc.lines([[4,4],[-4,4],[-4,-4],[4,-4]],x,y-4,[1,1],'F',true);});
 if(logo){const h=22,w=h*logo.w/logo.h;doc.addImage(logo.url,'PNG',22,20,w,h);doc.addImage(logo.url,'PNG',W-22-w,20,w,h);}
 font('helvetica','bold',19,NAVY);doc.text(clean(C.SCHOOL),cx,32,{align:'center',charSpace:1.2});
 font('helvetica','bold',10.5,GOLD);doc.text('PROJECT BASED LEARNING',cx,40,{align:'center',charSpace:2.6});
 doc.setDrawColor(...GOLD);doc.setLineWidth(.5);doc.line(cx-32,45,cx+32,45);
 font('times','bold',30,NAVY);doc.text('Certificate of Completion',cx,59,{align:'center'});
 font('helvetica','normal',11,MUT);doc.text('This certificate is proudly presented to',cx,70,{align:'center'});
 font('times','bolditalic',32,VIO);doc.text(clean(S.name),cx,86,{align:'center'});
 const nw=Math.max(90,doc.getTextWidth(clean(S.name))+30);doc.setDrawColor(217,199,154);doc.setLineWidth(.4);doc.line(cx-nw/2,90,cx+nw/2,90);
 font('helvetica','bold',9.5,MUT);doc.text(clean(`${S.section||S.grade}   |   SID ${S.sid}`),cx,96,{align:'center',charSpace:.4});
 font('helvetica','normal',11,MUT);doc.text('for successfully completing the project',cx,106,{align:'center'});
 font('helvetica','bold',18,INK);const pl=doc.splitTextToSize(clean(S.project),200);doc.text(pl,cx,116,{align:'center'});
 font('helvetica','normal',10.5,[43,58,85]);const ml=doc.splitTextToSize(clean(CERT_MSG),190);doc.text(ml,cx,124+pl.length*7,{align:'center',lineHeightFactor:1.45});
 const fy=H-36;font('helvetica','bold',11.5,NAVY);doc.text(clean(certDate()),68,fy,{align:'center'});doc.setDrawColor(...NAVY);doc.setLineWidth(.4);doc.line(34,fy+3,102,fy+3);
 font('helvetica','bold',7.5,MUT);doc.text('DATE OF COMPLETION',68,fy+8,{align:'center',charSpace:.4});
 font('helvetica','bold',11.5,NAVY);doc.text(clean(C.GUIDE_NAME),W-68,fy,{align:'center'});doc.line(W-102,fy+3,W-34,fy+3);
 font('helvetica','bold',7,MUT);doc.text(clean(`PROJECT GUIDE | ${C.GUIDE_DEPT.toUpperCase()}`),W-68,fy+8,{align:'center'});
 doc.setFillColor(...GOLD);doc.circle(cx,fy-2,15,'F');doc.setDrawColor(255,255,255);doc.setLineWidth(1);doc.circle(cx,fy-2,12.5,'S');
 font('helvetica','bold',11,NAVY);doc.text('PBL',cx,fy-3,{align:'center'});font('helvetica','bold',7.5,NAVY);doc.text('PHASE II & III',cx,fy+2.5,{align:'center'});}

/* =====================================================================
   RED GUIDING HOTSPOT
   ===================================================================== */
const HS=$('#hotspot'),HSL=$('#hotspot .hs-lbl');let hsKey=null;
function hsTarget(){
 if(!$('#certModal').hidden)return {el:$('#certPdf'),lbl:'Download your certificate',key:'cert',scroll:false};
 if(!$('#myModal').hidden){const g=$('#m_grade'),s=$('#m_sid');if(!g.value)return {el:g,lbl:'Choose your grade',key:'mg'};if(!filled(s.value))return {el:s,lbl:'Enter your SID',key:'ms'};return {el:$('#myLoad'),lbl:'Load your project',key:'ml'};}
 const cur=S.cur;
 const nextNav=()=>{const n=STEPS[IDX[cur]+1];return n?{el:$(`.navbtn[data-go="${n.id}"]`),lbl:'Next: '+n.t,key:'nav-'+n.id,scroll:false}:{el:$('#btnReport'),lbl:'Download your Project Report',key:'rep',scroll:false};};
 const save=()=>({el:$(`#sec-${cur} [data-save]`),lbl:'Save & Continue',key:'save-'+cur});
 if(cur==='info'){const f=[['#f_name','name','Enter your name'],['#f_sid','sid','Enter your SID'],['#f_grade','grade','Select your grade'],['#f_section','section','Select your class']];for(const [sel,k,l] of f)if(!filled(S[k]))return {el:$(sel),lbl:l,key:k};}
 if(cur==='select'){if(!S.project)return {el:$('#s_project'),lbl:'Select your project',key:'pj'};if(!S.ptype)return {el:$('#s_type'),lbl:'Select the project type',key:'pt'};}
 if(cur==='rubric'&&!S.rubricOk)return {el:$('#rubAck'),lbl:'Read, then tick here',key:'rub'};
 if(cur==='plan'){if(!S.weeks.length)return {el:$('.wk-chip'),lbl:'Select your project weeks',key:'wk'};
  for(let i=0;i<STEPS.length;i++)if(!(S.gantt[i]||[]).length)return {el:$(`#ganttWrap td.gc[data-row="${i}"]`),lbl:`Select days: ${STEPS[i].t}`,key:'g'+i};}
 if(cur==='flow'){if(!S.project)return {el:$('#fcStage .btn'),lbl:'Choose a project first',key:'fnp'};
  if(S.flow<10){const need=flowSteps()[S.flow].type,ph=Math.floor(Date.now()/2600)%2;const pe=$(`.psym[data-type="${need}"]`),slot=$('#fcNextSlot');
   if(ph===0||!slot)return {el:pe,lbl:'Drag this symbol',key:'fp'+S.flow,scroll:false,at:'c'};return {el:slot,lbl:`Drop here: step ${S.flow+1}`,key:'fs'+S.flow,at:'c'};}}
 if(cur==='data'){const d=DATA[S.project];if(!S.project)return {el:$('#dataBody .btn'),lbl:'Choose a project first',key:'dnp'};
  if(d){const rc=d.red.find(x=>!editOk(d,x));if(rc)return {el:$(`input[data-rc="${rc.r},${rc.c}"]`),lbl:'Correct this red cell',key:'rc'+rc.r+','+rc.c};}}
 if(cur==='dash'){if(!S.project)return {el:$('#board .btn'),lbl:'Choose a project first',key:'bnp'};if(S.charts.length<3){const i=$$('#chartList input').find(x=>!x.checked);return {el:i&&i.closest('.ck'),lbl:`Select charts (${S.charts.length} of 3)`,key:'ch'+S.charts.length,at:'l'};}}
 if(!S.done[cur]||validate(cur).length)return save();
 return nextNav();}
function hsTick(){let t=null;try{t=hsTarget();}catch(_){}
 if(!t||!t.el){HS.classList.add('off');return;}let r=t.el.getBoundingClientRect();if(!r.width&&!r.height){HS.classList.add('off');return;}
 if(t.key!==hsKey){hsKey=t.key;if(t.scroll!==false&&(r.top<80||r.bottom>innerHeight-20||r.left<0||r.right>innerWidth)){t.el.scrollIntoView({behavior:'smooth',block:'center',inline:'center'});}}
 const tag=t.el.tagName;let x;if(t.at==='c'||r.width<90)x=r.left+r.width/2;else if(t.at==='l')x=r.left+18;else if(tag==='INPUT'||tag==='SELECT')x=r.right-22;else x=r.left+r.width/2;
 const y=r.top+r.height/2;HS.style.left=Math.max(14,Math.min(innerWidth-14,x))+'px';HS.style.top=Math.max(14,Math.min(innerHeight-14,y))+'px';
 if(HSL.dataset.l!==t.lbl){HSL.dataset.l=t.lbl;const moved=!HS.classList.contains('off');HSL.style.opacity=moved?'0':'1';clearTimeout(hsTick.t);hsTick.t=setTimeout(()=>{HSL.textContent=HSL.dataset.l;HSL.style.opacity='1';},moved?1500:0);}HS.classList.toggle('flip',x>innerWidth-240);HS.classList.remove('off');}
setInterval(hsTick,300);addEventListener('resize',hsTick);

/* =====================================================================
   INIT
   ===================================================================== */
(async function init(){renderPalette();go(S.cur||'info');await loadProjects();if(S.project)getData(S.project).then(()=>{if(['select','flow','data','dash'].includes(S.cur))R[S.cur]();});if(S.cur==='select')R.select();refresh();})();
})();
