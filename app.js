{
const $=s=>document.querySelector(s), app=$('#app'), dlg=$('#dlg'), root=document.documentElement;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6), clone=o=>JSON.parse(JSON.stringify(o));

/* ---------- data: docs keyed 'state', 'med-<id>', 'log-YYYY-MM' ---------- */
let D={}, LOG={}, mode='boot', where='local';     // mode: boot | out | real | sample; where: db | local
let ui={page:'today',pid:'me',med:null,range:7,day:null,arch:false,q:'',ob:0}, sheet=null, form=null;
const DEF={people:[{id:'me',name:''}],circle:[],set:{lang:'en',theme:'system',size:1,hc:false,sound:true,repeat:10,grace:60,tz:'device'},ready:false};
let pre=clone(DEF);
const st=()=>D.state||pre, set=()=>st().set, person=id=>st().people.find(p=>p.id===id)||st().people[0];
const meds=pid=>Object.keys(D).filter(k=>k.startsWith('med-')).map(k=>D[k]).filter(m=>!pid||m.pid===pid).sort((a,b)=>a.name.localeCompare(b.name));
const med=id=>D['med-'+id];
const dirty=new Set(), busy=new Set(); let failTold=false;
function save(id){cache.clear();plan();if(mode!=='real'||!me)return;dirty.add(id);flush(id)}
async function flush(id){
  const s=me;if(!s||busy.has(id)||!dirty.has(id))return; busy.add(id);dirty.delete(id);const rid=`d-${s.acct}-${id}`;
  try{ if(D[id]){const o=await seal(s.key,D[id]);await base.put(rid,o);last[rid]=o.c}else await base.del(rid); failTold=false }
  catch{ if(me===s){dirty.add(id); if(!failTold){failTold=true;toast(t('toastFail'))} setTimeout(()=>flush(id),8000)} busy.delete(id); return }
  busy.delete(id); if(me===s&&dirty.has(id))flush(id);
}
async function settled(ms=8000){const e=Date.now()+ms;while((dirty.size||busy.size)&&Date.now()<e)await new Promise(r=>setTimeout(r,50));return!dirty.size&&!busy.size}

/* ---------- storage: raw records, either this browser or the page's private database ---------- */
let RAW={}, last={}, me=null;            // me: {acct, key} while logged in
const LS='meditrack.v2';
const readLS=()=>{try{const o=JSON.parse(localStorage.getItem(LS)||'null');if(o)return o;return JSON.parse(localStorage.getItem('meditrack.v1')||'{}')}catch{return{}}};
let base={ put:async(id,o)=>{RAW={...readLS(),[id]:o};localStorage.setItem(LS,JSON.stringify(RAW));localStorage.removeItem('meditrack.v1')},
  del:async id=>{RAW=readLS();delete RAW[id];localStorage.setItem(LS,JSON.stringify(RAW))} };
const dbBase=col=>({put:async(id,o)=>{await col.doc(id).set(o);RAW[id]=o},del:async id=>{await col.doc(id).delete();delete RAW[id]}});

/* ---------- accounts ----------
   Each account has a random AES-GCM data key. That key is stored only in wrapped form: once under a key
   derived from the password (PBKDF2), once under a key derived from the recovery code.
   Neither the password nor the code is ever stored. */
const sub=globalThis.crypto?.subtle, utf=new TextEncoder(), ITER=600000;
const b64=u=>{let s='';u=new Uint8Array(u);for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)};
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)), rand=k=>crypto.getRandomValues(new Uint8Array(k));
const sealB=async(key,bytes)=>{const iv=rand(12);return{iv:b64(iv),c:b64(await sub.encrypt({name:'AES-GCM',iv},key,bytes))}};
const openB=(key,o)=>sub.decrypt({name:'AES-GCM',iv:un64(o.iv)},key,un64(o.c));
const seal=(key,obj)=>sealB(key,utf.encode(JSON.stringify(obj)));
const unseal=async(key,o)=>JSON.parse(new TextDecoder().decode(await openB(key,o)));
const derive=async(secret,salt,iter=ITER)=>sub.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:un64(salt),iterations:iter},await sub.importKey('raw',utf.encode(secret.normalize('NFKC')),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
const dataKey=raw=>sub.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
const mail=v=>(v||'').trim().toLowerCase(), okMail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const accounts=()=>Object.keys(RAW).filter(k=>k.startsWith('acct-')).map(k=>RAW[k]), byMail=v=>accounts().find(a=>a.email===mail(v));
const legacy=()=>Object.keys(RAW).filter(k=>/^(state$|med-|log-)/.test(k));
const newCode=()=>[...rand(20)].map(x=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x&31]).join('').replace(/.{5}(?=.)/g,'$&-');
const cleanCode=v=>(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const wrapKey=async(raw,secret)=>{const salt=b64(rand(16));return{salt,iter:ITER,...await sealB(await derive(secret,salt),raw)}};
const unwrapKey=async(w,secret)=>openB(await derive(secret,w.salt,w.iter),w);   // throws when the secret is wrong
const idb=(m,...a)=>new Promise((ok,no)=>{const q=indexedDB.open('meditrack',1);q.onupgradeneeded=()=>q.result.createObjectStore('s');q.onerror=no;q.onsuccess=()=>{const x=q.result.transaction('s',m==='get'?'readonly':'readwrite').objectStore('s')[m](...a);x.onsuccess=()=>{ok(x.result);q.result.close()};x.onerror=no}});
const session={get:()=>idb('get','cur').catch(()=>null),set:v=>idb('put',v,'cur').catch(()=>{}),clear:()=>idb('delete','cur').catch(()=>{})};
async function enter(acct,raw,keep){window.MT?.keep?.();me={acct,key:raw instanceof CryptoKey?raw:await dataKey(raw)};if(keep)await session.set(me);last={};D={};LOG={};cache.clear();await pull();mode='real'}
let chain=Promise.resolve();const pull=()=>chain=chain.then(pull1,pull1);
async function pull1(){const s=me;if(!s)return false;const pre=`d-${s.acct}-`,seen=new Set();let ch=false;
  for(const rid of Object.keys(RAW)){if(!rid.startsWith(pre))continue;const id=rid.slice(pre.length),o=RAW[rid];seen.add(id);if(dirty.has(id)||busy.has(id)||last[rid]===o.c)continue;
    const v=await unseal(s.key,o);if(me!==s)return false;if(dirty.has(id)||busy.has(id))continue;D[id]=v;last[rid]=o.c;ch=true}
  for(const k of Object.keys(D))if(!seen.has(k)&&!dirty.has(k)&&!busy.has(k)&&!RAW[pre+k]){delete D[k];ch=true}
  if(ch)reindex();return ch}
async function signup(){const acct=uid(),raw=rand(32),code=newCode(),old=legacy();
  await base.put('acct-'+acct,{id:acct,email:mail(au.email),pw:await wrapKey(raw,au.pw),rec:await wrapKey(raw,cleanCode(code))});
  const was={};for(const k of old)was[k]=clone(RAW[k]);
  await enter(acct,raw,au.keep);D=was;reindex();
  if(!D.state)D.state={...clone(pre),ready:false};D.state.set={...DEF.set,...D.state.set};D.state.people[0].name=au.name.trim();
  for(const k in D)save(k);
  if(old.length&&await settled(20000))for(const k of old)await base.del(k);
  au={keep:true,code};ui.ob='code'}
async function logout(){if(!await settled())return toast(t('toastFail'));const s=clone(set());me=null;await session.clear();leave(s)}
function leave(s){me=null;D={};LOG={};last={};dirty.clear();cache.clear();au={keep:true};form=null;ui={page:'today',pid:'me',med:null,range:7,day:null,arch:false,q:'',ob:accounts().length?'login':0};pre={...clone(DEF),set:s};mode='out';plan();if(dlg.open)shut();bell(null);$('#toast').hidden=true;document.title='MediTrack';try{history.replaceState(null,'',location.pathname+location.search)}catch{}render(true)}
let au={keep:true};
const drop=id=>{delete D[id];save(id)};
const month=k=>'log-'+k.split('|')[1].slice(0,7);
function reindex(){LOG={};for(const k in D)if(k.startsWith('log-'))for(const x of D[k].items||[])LOG[x.k]={...x};cache.clear()}
function saveLog(k){const id=month(k);D[id]={items:Object.values(LOG).filter(x=>month(x.k)===id)};save(id)}
const entry=k=>LOG[k]||(LOG[k]={k});

/* ---------- language ---------- */
const bn=()=>set().lang==='bn';
const n=v=>typeof v==='number'?v.toLocaleString(bn()?'bn-BD':'en-US',{maximumFractionDigits:2}):v;
const t=(k,v)=>{let s=(STR[k]||[k,k])[bn()?1:0];for(const x in v||{})s=s.replaceAll('{'+x+'}',n(v[x]));return s};
const te=(k,v)=>esc(t(k,v));
const loc=()=>bn()?'bn-BD':'en-GB';
const fd=(d,o={day:'numeric',month:'short',year:'numeric'})=>new Date(d+'T12:00Z').toLocaleDateString(loc(),{...o,timeZone:'UTC'});
const partOf=hm=>{const h=+hm.slice(0,2);return h>=5&&h<12?'morning':h>=12&&h<17?'afternoon':h>=17&&h<21?'evening':'night'};
const ft=hm=>{let[h,m]=hm.split(':').map(Number);const H=h%12||12;return bn()?`${t(partOf(hm))} ${n(H)}:${String(m).padStart(2,'0').replace(/\d/g,x=>n(+x))}`:`${H}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`};
const span=ms=>{const x=Math.max(1,Math.round(Math.abs(ms)/6e4)),h=Math.floor(x/60),m=x%60;return !h?t('mm',{m}):!m?t('hh',{h}):t('hm',{h,m})};
const unit=(m,q)=>{const u=t('u_'+m.type);return `${n(q)} ${u}${!bn()&&q!==1&&m.type!=='syrup'?'s':''}`};

/* ---------- clock: dose times are wall-clock times in the chosen zone ---------- */
const devZone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC', zone=()=>set().tz==='device'?devZone:set().tz, fmts={};
function parts(ts){const z=zone(),f=fmts[z]||(fmts[z]=new Intl.DateTimeFormat('en-US',{timeZone:z,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}));
  const p={};for(const x of f.formatToParts(ts))p[x.type]=x.value;return{d:`${p.year}-${p.month}-${p.day}`,t:`${p.hour}:${p.minute}`}}
const ec={};
function epoch(d,hm){const key=zone()+d+hm;if(ec[key])return ec[key];const g=Date.parse(`${d}T${hm}:00Z`);const off=x=>{const p=parts(x);return Date.parse(`${p.d}T${p.t}:00Z`)-x};let r=g-off(g);r=g-off(r);return ec[key]=r}
const dnum=d=>Date.parse(d+'T00:00Z')/864e5, plus=(d,k)=>new Date((dnum(d)+k)*864e5).toISOString().slice(0,10), today=()=>parts(Date.now()).d;

/* ---------- schedule engine ---------- */
// A medicine keeps past schedules (m.past) so that editing it never rewrites history.
function timesOn(s,d,start){
  const k=dnum(d)-dnum(start); if(k<0)return[];
  if(s.kind==='every'){const step=s.n*60,[h,mi]=s.first.split(':').map(Number),a=h*60+mi,lo=k*1440,out=[];
    for(let x=a+Math.max(0,Math.ceil((lo-a)/step))*step;x<lo+1440;x+=step)out.push(String(Math.floor((x-lo)/60)).padStart(2,'0')+':'+String((x-lo)%60).padStart(2,'0'));return out}
  if(s.kind==='days'&&!s.days.includes(new Date(d+'T00:00Z').getUTCDay()))return[];
  if(s.kind==='interval'&&k%s.n)return[];
  return s.times;
}
const cache=new Map();
function doses(pid,d){
  const ck=pid+d;let base=cache.get(ck);
  if(!base){base=[];for(const m of meds(pid)){if(d<(m.first||m.start)||(m.end&&d>m.end))continue;let from=m.from;
    for(const s of [...(m.past||[]),{...m.sched,to:m.archived||Infinity,start:m.start}]){
      for(const hm of timesOn(s,d,s.start||m.start)){const at=epoch(d,hm);if(at>=from&&at<s.to)base.push({k:`${m.id}|${d}|${hm}`,m,d,t:hm,at,q:s.dose??m.dose})}
      from=s.to}}
    base.sort((a,b)=>a.at-b.at||a.m.name.localeCompare(b.m.name));cache.set(ck,base)}
  const now=Date.now(),g=set().grace*6e4;
  return base.map(x=>{const l=LOG[x.k]||{};return{...x,l,s:l.s||(now<x.at?'upcoming':now<Math.max(x.at+g,(l.z||0)+g)?'due':'missed')}});
}
const DOW=k=>new Date(Date.UTC(2023,0,1+k)).toLocaleDateString(loc(),{weekday:'short',timeZone:'UTC'});
function tally(list){const c={taken:0,skipped:0,missed:0,due:0,upcoming:0};for(const x of list)c[x.s]++;c.done=c.taken+c.skipped+c.missed;c.all=list.length;return c}
function rangeDoses(pid,days,mid){let a=[];const T=today();for(let i=days-1;i>=0;i--)a.push(...doses(pid,plus(T,-i)));return mid?a.filter(x=>x.m.id===mid):a}
const pct=c=>c.done?Math.round(c.taken/c.done*100):null;
function perDay(m){let c=0;const T=today();for(let i=0;i<14;i++)c+=timesOn(m.sched,plus(T,i),m.start).length;return c*m.dose/14}
const isLow=m=>!m.archived&&m.stock!=null&&m.stock<=(m.refill??0);
const pending=pid=>{const T=today();return[...doses(pid,plus(T,-1)).filter(x=>x.s==='due'),...doses(pid,T).filter(x=>x.s==='due'||x.s==='upcoming')].sort((a,b)=>Math.max(a.at,a.l.z||0)-Math.max(b.at,b.l.z||0))};
const dose=k=>{const[id,d,hm]=k.split('|'),m=med(id);return m&&doses(m.pid,d).find(x=>x.k===k)};
function describe(m){const s=m.sched,T=(s.times||[]).map(ft).join(', ');
  return s.kind==='every'?t('everyHrs',{n:s.n,t:ft(s.first)}):s.kind==='days'?`${s.days.map(DOW).join(', ')} · ${T}`:s.kind==='interval'?`${t('everyDays',{n:s.n})} · ${T}`:`${t('daily')} · ${T}`}

/* ---------- recording ---------- */
function record(k,s,why){const x=dose(k);if(!x)return;const e=entry(k),m=x.m;unrecord(e,m);
  e.s=s;e.at=Date.now();delete e.z;if(why)e.why=why;
  if(s==='taken'&&m.stock!=null){e.q=Math.min(m.stock,x.q);m.stock=+(m.stock-e.q).toFixed(2);save('med-'+m.id)}
  saveLog(k);bell(null);render();toast(t(s==='taken'?'toastTaken':'toastSkip',{m:m.name}),()=>{unrecord(e,m);saveLog(k);render()})}
function unrecord(e,m){if(e.q&&m.stock!=null){m.stock=+(m.stock+e.q).toFixed(2);save('med-'+m.id)}delete e.s;delete e.at;delete e.q;delete e.why}
let tt;function toast(msg,undo){const el=$('#toast');el.innerHTML=`<span>${esc(msg)}</span>${undo?`<button id="undo">${te('undo')}</button>`:''}`;el.hidden=false;clearTimeout(tt);tt=setTimeout(()=>el.hidden=true,undo?7000:4000);if(undo)$('#undo').onclick=()=>{undo();el.hidden=true}}

/* ---------- reminders ---------- */
let ac;function chime(){try{ac=ac||new AudioContext();ac.resume();[[659,0],[880,.22],[659,.6],[880,.82]].forEach(([f,at])=>{const o=ac.createOscillator(),g=ac.createGain(),T=ac.currentTime+at;o.frequency.value=f;g.gain.setValueAtTime(0,T);g.gain.linearRampToValueAtTime(.22,T+.02);g.gain.exponentialRampToValueAtTime(.001,T+.5);o.connect(g).connect(ac.destination);o.start(T);o.stop(T+.55)})}catch{}}
let belled=null;
function bell(x){const el=$('#bell');belled=x?.k||null;el.hidden=!x;if(!x)return;const m=x.m,p=person(m.pid);
  el.innerHTML=`<div class="row">${thumb(m,1)}<div class="grow"><strong>${te('time4',{m:m.name})}</strong><br><span class="m">${esc(unit(m,x.q))} · ${ft(x.t)}${st().people.length>1&&p.id!=='me'?' · '+te('forWho',{n:p.name}):''}</span></div><button class="ic" data-a="bellx" aria-label="${te('close')}">${I.x}</button></div><div class="acts" style="grid-template-columns:1fr 1fr"><button class="b" style="grid-column:auto" data-a="take" data-v="${x.k}">${te('takeS')}</button><button class="o" data-a="snooze" data-v="${x.k}">${te('snooze')}</button></div>`}
let lastMin='';
function tick(){
  if(!st().ready||(mode!=='real'&&mode!=='sample'))return;const now=Date.now();
  for(const p of st().people)for(const x of [...doses(p.id,plus(today(),-1)),...doses(p.id,today())]){
    if(x.s!=='due'||(x.l.z||0)>now)continue;const e=entry(x.k),r=e.r||[],last=r[r.length-1];
    const fire=!last||(e.z&&last<e.z)||(set().repeat&&now-last>=set().repeat*6e4);
    if(fire){e.r=[...r,now].slice(-12);saveLog(x.k);if(set().sound&&!window.MT?.native)chime();if(!dlg.open)bell(x);if(document.hidden)window.MT?.notify?.(t('time4',{m:x.m.name}),`${unit(x.m,x.q)} · ${ft(x.t)}${p.id!=='me'?' · '+p.name:''}`,x.k)}
  }
  if(belled){const b=dose(belled);if(!b||b.s!=='due')bell(null)}
  document.title=(st().people.some(p=>pending(p.id)[0]?.s==='due')?'● ':'')+'MediTrack';
  const mi=parts(now).t;if(mi!==lastMin){lastMin=mi;plan();if(document.activeElement?.id!=='q')render()}
}
/* Android app: hand the coming doses to the phone, so it reminds even when the app is closed. */
const nid=x=>{let h=7;for(const c of x)h=(h*31+c.charCodeAt(0))|0;return(h&0x7fffffff)||1};
let pt;function plan(){if(!window.MT?.schedule||mode==='boot'||mode==='sample')return;clearTimeout(pt);pt=setTimeout(()=>{
  const out=[],keep=[],now=Date.now(),T=today(),S=set(),many=st().people.length>1;
  if(mode==='real'&&st().ready)for(const p of st().people)for(let i=-1;i<14;i++)for(const x of doses(p.id,plus(T,i))){
    if(x.s!=='due'&&x.s!=='upcoming')continue;const a=x.l.z||x.at;
    for(let r=0;r<(S.repeat?3:1);r++){const at=a+r*S.repeat*6e4,id=nid(x.k+'#'+r);if(r&&at>=a+S.grace*6e4)break;
      if(at>now)out.push({id,k:x.k,at,title:t('time4',{m:x.m.name}),body:[many&&p.name,unit(x.m,x.q),foodTx(x.m),ft(x.t)].filter(Boolean).join(' · ')});else keep.push(id)}}
  MT.schedule(out.sort((a,b)=>a.at-b.at).slice(0,240),keep,{take:t('takeS'),snooze:t('snooze')})},500)}
function answer(){if(mode!=='real'||!st().ready)return;for(const{a,k}of MT.queue.splice(0)){const x=dose(k);if(!x)continue;ui.pid=x.m.pid;if(x.l.s){render();continue}if(a==='take')record(k,'taken');else if(a==='snooze')act.snz(k+'~10');else{go('today');open('dose',k)}}}
if(window.MT?.native){addEventListener('mt-action',answer);addEventListener('mt-change',plan);
  MT.onBack=()=>{if(dlg.open)return shut(),true;if(mode==='real'||mode==='sample'){if(ui.page==='today'||ui.ob)return false;go(ui.page==='medicine'?'medicines':'today');return true}if(ui.ob&&ui.ob!=='code'){ui.ob=0;render(true);return true}return false}}
setInterval(tick,10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});

/* ---------- pictures ---------- */
const ln=(p,s=24)=>`<svg class="ln" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I={today:ln('<rect x="3" y="5" width="18" height="15" rx="4"/><path d="M8 3v4M16 3v4M8.5 13.5l2.5 2.5 4.5-5"/>'),medicines:ln('<g transform="rotate(-45 12 12)"><rect x="3" y="7.5" width="18" height="9" rx="4.5"/><path d="M12 7.5v9"/></g>'),history:ln('<path d="M4 20V11M10 20V5M16 20v-7M21 20H3"/>'),family:ln('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3.5 3.5 0 0 1 0 6.500M18 14.500c2 .8 3.5 2.6 3.5 5.5"/>'),
bell:ln('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>'),gear:ln('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'),x:ln('<path d="M6 6l12 12M18 6L6 18"/>'),out:ln('<path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8M10 12h11M17.5 8.5L21 12l-3.5 3.500"/>'),down:ln('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),back:ln('<path d="M15 5l-7 7 7 7"/>'),plus:ln('<path d="M12 5v14M5 12h14"/>',20),
morning:ln('<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 5v3M4.5 10l2 1.700M19.5 10l-2 1.7"/>',20),afternoon:ln('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.600L7 7M17 17l1.4 1.400M18.4 5.600L17 7M7 17l-1.4 1.4"/>',20),evening:ln('<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 4v5M9.5 6.500L12 9l2.5-2.5"/>',20),night:ln('<path d="M19 14.500A8 8 0 0 1 9.5 5 8 8 0 1 0 19 14.500z"/>',20),
taken:ln('<path d="M5 12.500l4.5 4.500L19 7.5"/>',16),missed:ln('<circle cx="12" cy="12" r="9"/><path d="M12 7.500v5.500M12 16.500v.01"/>',16),upcoming:ln('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',16),due:ln('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>',16),skipped:ln('<path d="M5 12h14"/>',16)};
const COL=['#f4b73f','#ef7d6b','#6fa8ff','#a98be8','#58c39b','#f2f4f3'];
function pill(m,s=30){const c=COL[m.color||0]||COL[0],k='stroke="#0b3b3a" stroke-opacity=".35" stroke-width="1.2"',g={
  tablet:`<circle cx="16" cy="16" r="11" fill="${c}" ${k}/><path d="M9 16h14" stroke="#0b3b3a" stroke-opacity=".45" stroke-width="1.8"/><path d="M9 12a8 8 0 0 1 6-4" stroke="#fff" stroke-opacity=".8" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  capsule:`<g transform="rotate(-45 16 16)"><rect x="3" y="9.5" width="26" height="13" rx="6.5" fill="#fff" ${k}/><path d="M16 9.500H9.500a6.5 6.5 0 0 0 0 13H16z" fill="${c}"/><path d="M8 13h15" stroke="#fff" stroke-opacity=".75" stroke-width="2" stroke-linecap="round"/></g>`,
  syrup:`<path d="M12 4h8v5l3 4v13a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V13l3-4z" fill="${c}" ${k}/><rect x="11.5" y="3" width="9" height="4.5" rx="1" fill="#0b4c50"/><rect x="9" y="16" width="14" height="7" fill="#fff"/>`,
  injection:`<g transform="rotate(45 16 16)"><rect x="12" y="8" width="8" height="15" rx="1.5" fill="#fff" ${k}/><rect x="12" y="14" width="8" height="9" fill="${c}"/><path d="M16 23v7M16 8V3M12.5 3h7M10.5 8h11" stroke="#35605d" stroke-width="1.8" stroke-linecap="round"/></g>`,
  drops:`<path d="M16 4c5 7 8 10.5 8 15a8 8 0 0 1-16 0c0-4.5 3-8 8-15z" fill="${c}" ${k}/><path d="M12 19a4 4 0 0 0 3 4" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  cream:`<path d="M9 5h14l-2 18H11z" fill="${c}" ${k}/><rect x="11.5" y="23" width="9" height="5" rx="1" fill="#0b4c50"/><path d="M11 11h10" stroke="#fff" stroke-width="3"/>`,
  inhaler:`<path d="M10 4h9v12h7v9H10z" fill="${c}" ${k}/><rect x="11.5" y="2.5" width="6" height="6" rx="1" fill="#fff" ${k}/><path d="M26 16v9" stroke="#0b4c50" stroke-width="2.5"/>`,
  other:`<rect x="5" y="8" width="22" height="18" rx="4" fill="${c}" ${k}/><path d="M16 12v10M11 17h10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`}[m.type]||'';
  return`<svg width="${s}" height="${s}" viewBox="0 0 32 32" aria-hidden="true">${g}</svg>`}
const okImg=u=>typeof u==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u);
/* The picture for a medicine: the person's own photo, else a drawn pack with the name on its label.
   Drawn on purpose: a stock photo could show a different maker's tablet. */
const strip=x=>x.replace(/<\/?svg[^>]*>/g,'');
function pack(m,s=68,label=true){const c=COL[m.color||0]||COL[0],nm=[...(m.name||'').trim()],short=nm.length>12?nm.slice(0,11).join('')+'…':nm.join(''),k='stroke="#0b3b3a" stroke-opacity=".28" stroke-width="1.2"';
  const tx=(x,y,w,anchor='middle')=>label&&short?`<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Inter,'Noto Sans Bengali',sans-serif" font-weight="700" fill="#12312f" font-size="${Math.min(13,w/Math.max(3,[...short].length)*1.55).toFixed(1)}">${esc(short)}</text>`:`<path d="M${x-w*.32} ${y-3}h${w*.64}" stroke="#12312f" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>`;
  const one=(x,y,z)=>`<g transform="translate(${x} ${y}) scale(${z})">${strip(pill({type:m.type,color:m.color}))}</g>`;
  const box=`<path d="M14 18l8-8h60l-8 8z" fill="#fff" ${k}/><path d="M74 18l8-8v36l-8 8z" fill="#c9dcd8" ${k}/><rect x="14" y="18" width="60" height="36" rx="1.5" fill="#fff" ${k}/><path d="M14 44h60v8.500a1.500 1.500 0 0 1-1.500 1.500h-57a1.500 1.500 0 0 1-1.500-1.500z" fill="${c}"/>${tx(44,35,56)}`;
  const g={
   tablet:box+`<rect x="24" y="58" width="64" height="32" rx="5" fill="#dbe5e8" ${k}/>${[0,1,2].map(i=>one(25+i*20.5,63,.68)).join('')}`,
   capsule:box+`<rect x="24" y="58" width="64" height="32" rx="5" fill="#dbe5e8" ${k}/>${[0,1,2].map(i=>one(25+i*20.5,63,.68)).join('')}`,
   syrup:`<rect x="37" y="6" width="26" height="13" rx="2" fill="#0b4c50"/><path d="M40 19h20v7c0 5 12 6 12 15v44a7 7 0 0 1-7 7H35a7 7 0 0 1-7-7V41c0-9 12-10 12-15z" fill="${c}" ${k}/><path d="M34 44v36" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/><rect x="28" y="48" width="44" height="27" fill="#fff"/>${tx(50,65,42)}`,
   injection:`<rect x="17" y="18" width="24" height="9" rx="2" fill="${c}" ${k}/><path d="M20 27h18v6c5 2 7 5 7 9v40a6 6 0 0 1-6 6H19a6 6 0 0 1-6-6V42c0-4 2-7 7-9z" fill="#eef6f7" ${k}/><rect x="13" y="48" width="32" height="24" fill="#fff"/><path d="M13 72h32v6H13z" fill="${c}"/>${tx(29,63,31)}<g transform="translate(46 26) scale(1.550)">${strip(pill({type:'injection',color:m.color}))}</g>`,
   drops:`<path d="M44 5h12l3 16H41z" fill="#0b4c50"/><rect x="36" y="21" width="28" height="9" rx="2" fill="#0b4c50"/><path d="M34 30h32c4 2 6 6 6 10v45a7 7 0 0 1-7 7H35a7 7 0 0 1-7-7V40c0-4 2-8 6-10z" fill="${c}" ${k}/><rect x="28" y="46" width="44" height="28" fill="#fff"/>${tx(50,63,42)}`,
   cream:`<g transform="rotate(-14 50 50)"><path d="M12 31v38l58-7V38z" fill="#fff" ${k}/><path d="M6 29h7v42H6z" fill="#c9dcd8" ${k}/><path d="M57 36.500l13 1.500v24l-13 1.500z" fill="${c}"/><rect x="70" y="40" width="20" height="20" rx="3" fill="#0b4c50"/>${tx(35,54,42)}</g>`,
   inhaler:`<rect x="35" y="6" width="22" height="24" rx="3" fill="#e9f1f2" ${k}/><path d="M28 22h36v40h20a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H42a14 14 0 0 1-14-14z" fill="${c}" ${k}/><path d="M88 66v18" stroke="#0b4c50" stroke-width="5" stroke-linecap="round"/><rect x="28" y="36" width="36" height="20" fill="#fff"/>${tx(46,50,35)}`,
   other:`<path d="M12 24l10-10h64L76 24z" fill="#fff" ${k}/><path d="M76 24l10-10v60L76 84z" fill="#c9dcd8" ${k}/><rect x="12" y="24" width="64" height="60" rx="2" fill="#fff" ${k}/><path d="M12 62h64v20a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2z" fill="${c}"/><path d="M44 66v14M37 73h14" stroke="#fff" stroke-width="4" stroke-linecap="round"/>${tx(44,47,60)}`}[m.type]||'';
  return`<svg width="${s}" height="${s}" viewBox="0 0 100 100" aria-hidden="true">${g}</svg>`}
const picture=(m,s,label)=>okImg(m.img)?`<img alt="" src="${m.img}">`:pack(m,s,label);
const thumb=(m,sm)=>`<span class="thumb ${sm?'sm':''}">${picture(m,sm?44:68,!sm)}</span>`;

/* Guess only the FORM (tablet, syrup…) from the name, to draw the right kind of pack. Never a dose or an ingredient. */
const WORDS=[['syrup',/syrup|suspension|\bsyr\b|\bsusp\b|সিরাপ|সাসপেনশন/],['drops',/drops?\b|ড্রপ/],['inhaler',/inhaler|\bhfa\b|ইনহেলার/],['injection',/insulin|injection|\binj\b|ইনসুলিন|ইনজেকশন/],['cream',/cream|ointment|\bgel\b|lotion|ক্রিম|মলম|জেল/],['capsule',/capsule|\bcaps?\b|ক্যাপসুল/],['tablet',/tablet|\btabs?\b|ট্যাবলেট/]];
const NAMES={capsule:['seclo','losectil','omeprazole','esomeprazole','sergel','cefixime','cef-3','amoxicillin','pregabalin','gabapentin','doxycycline','fluconazole','সেকলো','ওমিপ্রাজল'],inhaler:['salbutamol','azmasol','sultolin','ventolin','ticamet','seretide'],injection:['lantus','mixtard','novorapid','humalog']};
function guessType(name){const x=name.toLowerCase().trim();for(const[k,re]of WORDS)if(re.test(x))return k;const w=x.split(/[\s,(]+/)[0];for(const k in NAMES)if(NAMES[k].includes(w))return k;return'tablet'}
const guessColor=name=>{let h=0;for(const ch of name.toLowerCase().trim())h=(h*31+ch.codePointAt(0))>>>0;return name.trim()?h%5:0};
const samePhoto=f=>{const x=f.name.trim().toLowerCase();return x&&meds().find(m=>m.id!==f.id&&m.name.trim().toLowerCase()===x&&okImg(m.img))};
/* ---------- name suggestions: the person's own medicines first, then the built-in list ---------- */
let sug=[],sugAt=-1, LIST=null, listState='idle', listJob=null;
// medicines.json rows: [brand, app type, form, generic, maker, [strengths]]
function loadList(){return listJob=listJob||(listState='loading',fetch('medicines.json').then(r=>{if(!r.ok)throw 0;return r.json()}).then(a=>{
    LIST=a.map(([name,type,label,generic,maker,strengths])=>{const nl=name.toLowerCase();return{name,type,label,generic,maker,strengths,nl,words:`${nl} ${type} ${label} ${generic}`.toLowerCase().split(/[\s+/(),]+/),sk:skel(nl),gl:generic.toLowerCase(),skg:skel(generic.toLowerCase().split(/[\s+]/)[0]),pop:POPULAR.has(nl)}});listState='ok'})
  .catch(()=>{listState='fail';listJob=null}).then(()=>{if(sheet?.name==='med'){listNote();if(document.activeElement?.id==='m-name'){sug=find(form.name);drawSug()}}}))}
const listNote=()=>{const e=$('#m-list');if(e)e.textContent=listState==='loading'?t('listLoading'):listState==='fail'?t('listFail'):''};
/* Bangla typing: compare consonants only, so সেকলো finds Seclo without a hand-made spelling. */
const BNC={'ক':'k','খ':'k','গ':'g','ঘ':'g','ঙ':'n','ং':'n','চ':'s','ছ':'s','জ':'j','ঝ':'j','য':'j','ট':'t','ঠ':'t','ত':'t','থ':'t','ৎ':'t','ড':'d','ঢ':'d','দ':'d','ধ':'d','ন':'n','ণ':'n','ঞ':'n','প':'p','ফ':'f','ব':'b','ভ':'b','ম':'m','র':'r','ড়':'r','ঢ়':'r','ল':'l','শ':'s','ষ':'s','স':'s','হ':'h'};
const ORD=['tablet','capsule','syrup','drops','inhaler','cream','injection','other'];
const squeeze=x=>x.replace(/(.)\1+/g,'$1');
const skel=x=>squeeze((/^[aeiou]/.test(x)?'a':'')+x.replace(/[^a-z]/g,'').replace(/ph/g,'f').replace(/ch/g,'s').replace(/c(?=[eiy])/g,'s').replace(/[cq]/g,'k').replace(/x/g,'ks').replace(/z/g,'j').replace(/v/g,'b').replace(/[aeiouyw]/g,''));
const skelBn=x=>squeeze((/^[অ-ঔ]/.test(x)?'a':'')+[...x.normalize('NFC').replace(/ড\u09bc/g,'ড়').replace(/ঢ\u09bc/g,'ঢ়').replace(/য\u09bc/g,'').replace(/য়/g,'')].map(c=>BNC[c]||'').join(''));
const BNF={'সিরাপ':'syrup','ট্যাবলেট':'tablet','ক্যাপসুল':'capsule','ড্রপ':'drops','ইনজেকশন':'injection','ইনহেলার':'inhaler','ক্রিম':'cream','মলম':'ointment','সাসপেনশন':'suspension'};
function find(q){
  let x=q.trim().toLowerCase().replace(/\s+/g,' '),sk='',form2='';if([...x].length<2)return[];
  if(/[\u0980-\u09ff]/.test(x)){const w=x.split(' '),keys=Object.keys(BN_NAMES),k=keys.find(k=>k===w[0])||(w.length===1&&keys.find(k=>k.startsWith(w[0])));form2=w.slice(1).map(v=>BNF[v]||'').filter(Boolean).join(' ');
    if(k)x=[BN_NAMES[k],form2].join(' ').trim();else sk=skelBn(w[0])}
  const own=[],seen=new Set();for(const m of meds()){const k=m.name.toLowerCase()+'|'+m.type;if(m.id===form.id||seen.has(k))continue;seen.add(k);own.push({name:m.name,nl:m.name.toLowerCase(),type:m.type,generic:m.generic||'',color:m.color,img:m.img,strengths:m.strength?[m.strength]:[],own:true,words:`${m.name} ${m.type} ${m.generic||''}`.toLowerCase().split(/[\s+/(),]+/),sk:''})}
  const W=x.split(' '),raw=q.trim().toLowerCase(),out=[];
  const score=c=>{
    if(sk){if(c.own&&c.nl.startsWith(raw))return 0;if(sk.length<2||form2&&!c.words.includes(form2)||!(c.sk.startsWith(sk)||sk.length>2&&c.skg?.startsWith(sk)))return 99;return c.sk===sk?1:c.sk.startsWith(sk)?4:c.pop?2.4:6}
    const nm=c.nl;if(!nm.startsWith(x)&&!W.every(w=>c.words.some(v=>v.startsWith(w))))return 99;
    return nm===x||nm===W[0]&&W.length>1?0:nm.startsWith(x)?1:nm.startsWith(W[0])?2:nm.split(/[\s-]/).some(v=>v.startsWith(W[0]))?4:c.pop&&c.gl?.startsWith(W[0])?2.4:6};
  const add=c=>{const v=score(c);if(v<99)out.push([v-(c.own?2.5:c.pop?1.5:0),c.nl.length,c])};
  own.forEach(add);if(LIST)for(const c of LIST)if(!seen.has(c.nl+'|'+c.type))add(c);
  return out.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||(a[2].nl<b[2].nl?-1:a[2].nl>b[2].nl?1:0)||ORD.indexOf(a[2].type)-ORD.indexOf(b[2].type)).slice(0,12).map(a=>a[2])}
const sugMed=c=>({name:c.name,type:c.type,color:c.color??guessColor(c.name),img:c.img||''});
function drawSug(){const ul=$('#m-sug'),i=$('#m-name');if(!ul)return;ul.hidden=!sug.length;i.setAttribute('aria-expanded',!!sug.length);
  ul.innerHTML=sug.map((c,k)=>`<li role="option" id="sg-${k}" aria-selected="${k===sugAt}" data-a="pickmed" data-v="${k}"><span class="thumb sg">${picture(sugMed(c),60,true)}</span><span class="grow"><strong>${esc(c.name)}</strong><span class="m s">${esc([c.label?t('fl_'+c.label):t(c.type),c.generic].filter(Boolean).join(' · '))}</span>${c.maker?`<span class="mk">${esc(c.maker)}</span>`:''}${c.own?`<span class="s taken">${te('sugOwn')}</span>`:''}</span></li>`).join('');
  sugAt>=0?i.setAttribute('aria-activedescendant','sg-'+sugAt):i.removeAttribute('aria-activedescendant');$('#sg-'+sugAt)?.scrollIntoView({block:'nearest'});
  $('#m-sugn').textContent=sug.length?t('sugN',{n:sug.length}):''}
function closeSug(){sug=[];sugAt=-1;drawSug()}
function pickMed(c){const f=form;f.name=c.name;f.type=c.type;f.typeSet=true;f.color=c.color??guessColor(c.name);f.generic=c.generic;f.opts=c.strengths;f.picked={name:c.name,generic:c.generic};
  if(!f.img||f.reused){f.img=c.img||samePhoto(f)?.img||'';f.reused=!!f.img}
  sug=[];sugAt=-1;draw();clearErr();$('#m-strength').focus()}
function unpick(){const f=form,p=f.picked;if(!p||f.name===p.name)return;   // name edited after picking: drop what the pick filled in
  if(f.generic===p.generic){f.generic='';$('#m-generic').value=''}f.typeSet=false;f.opts=[];f.picked=null;$('#m-opts').innerHTML=''}
const optsHtml=f=>(f.opts||[]).length?`<span class="m s">${te('packSizes')}</span><span class="seg">${f.opts.map(o=>`<button type="button" data-a="mstr" data-v="${esc(o)}" aria-pressed="${f.strength===o}">${esc(o)}</button>`).join('')}</span>`:'';
function autoPicture(){const f=form;
  if(!f.typeSet)f.type=guessType(f.name);if(!f.colorSet)f.color=guessColor(f.name);
  if(!f.img||f.reused){const o=samePhoto(f);f.img=o?o.img:'';f.reused=!!o;if(o&&!f.typeSet)f.type=o.type}
  // Update in place: redrawing the sheet would interrupt Bangla keyboards mid-word.
  $('#m-pic').innerHTML=picForm(f);
  for(const b of dlg.querySelectorAll('[data-a="mt"]'))b.setAttribute('aria-pressed',b.dataset.v===f.type);
  $('#m-unit').textContent=t('u_'+f.type);
  for(const b of dlg.querySelectorAll('[data-a="mc"]')){const on=+b.dataset.v===f.color;b.setAttribute('aria-pressed',on);b.style.boxShadow=on?'0 0 0 3px var(--link)':'';b.innerHTML=pill({type:f.type,color:+b.dataset.v},34)}}
const picForm=f=>`<span class="thumb lg ${f.name.trim()||f.img?'':'idle'}">${picture(f,104,true)}</span><div class="grow"><p class="m s">${te(f.reused?'picReused':f.img?'picOwn':f.name.trim()?'picDrawn':'picIdle')}</p>${okImg(f.img)?`<button type="button" class="t" data-a="noimg">${te('rmPhoto')}</button>`:`<button type="button" class="o" data-a="pick">${te('addPhoto')}</button>`}</div>`;
const chip=(s,x)=>`<span class="st ${s}">${I[s]}${s==='taken'&&x?.l.at?te('takenAt',{t:ft(parts(x.l.at).t)}):s==='due'&&x?.l.z>Date.now()?te('snoozed',{t:ft(parts(x.l.z).t)}):te(s)}</span>`;
const foodTx=m=>m.food&&m.food!=='any'?t(m.food):'';
const seg=(id,opts,cur)=>`<div class="seg" role="group" ${id.includes(':')?'':`id="${id}"`}>${opts.map(([v,l])=>`<button type="button" data-a="${id.split(':')[0]}" data-v="${esc((id.includes(':')?id.slice(id.indexOf(':')+1)+':':'')+v)}" aria-pressed="${String(v)===String(cur)}">${esc(l)}</button>`).join('')}</div>`;
const initials=s=>[...(s||'?').trim()][0]||'?';

/* ---------- pages ---------- */
function vToday(){
  const p=person(ui.pid),pid=p.id,T=today(),L=doses(pid,T),c=tally(L),now=parts(Date.now()),pt=partOf(now.t),A=alerts();
  const all=meds(pid).filter(m=>!m.archived),nx=pending(pid)[0],h=+now.t.slice(0,2);
  const greet=pid==='me'?t(h>=5&&h<12?'gm':h>=12&&h<17?'ga':'ge',{n:p.name}):t('theirDay',{n:p.name});
  const P=['morning','afternoon','evening','night'];
  const week=tally(rangeDoses(pid,7)),low=all.filter(isLow);
  const recent=[...doses(pid,plus(T,-1)),...L].filter(x=>x.l.s).sort((a,b)=>b.l.at-a.l.at).slice(0,3);
  const fam=st().people.filter(q=>q.id!==pid);
  return`<section class="hero"><div class="wide"><div class="row"><div class="grow"><p class="dt">${fd(T,{weekday:'long',day:'numeric',month:'long'})}</p><h1>${esc(greet)}</h1></div>
  <button class="ic" data-a="open" data-v="alerts" aria-label="${te('alerts')}${A.length?`, ${n(A.length)}`:''}">${I.bell}${A.length?`<span class="dot">${n(A.length)}</span>`:''}</button><button class="ic" data-a="go" data-v="preferences" aria-label="${te('prefs')}">${I.gear}</button></div>
  ${st().people.length>1?`<div class="who" role="group" aria-label="${te('who')}">${st().people.map(q=>`<button data-a="who" data-v="${q.id}" aria-pressed="${q.id===pid}">${esc(q.id==='me'?t('you'):q.name)}</button>`).join('')}</div>`:''}
  <div class="box">${P.map(k=>{const xs=L.filter(x=>partOf(x.t)===k);return`<button data-a="jump" data-v="${k}" class="${k===pt?'now':''}" aria-label="${te(k)}: ${te('nTaken',{a:tally(xs).taken,b:xs.length})}"><b>${I[k]}${te(k)}</b><span class="pl">${xs.slice(0,6).map(x=>`<span class="${x.s==='taken'||x.s==='skipped'?'x-w':''}"><span class="${x.s==='taken'||x.s==='skipped'?'x':''}">${pill(x.m,xs.length>4?24:32)}</span>${x.s==='taken'?`<i>${ln('<path d="M5 12.500l4.5 4.500L19 7.5"/>',10)}</i>`:x.s==='missed'?`<i class="miss"><b style="padding:0;font-size:11px">!</b></i>`:x.s==='skipped'?`<i class="skip">${ln('<path d="M5 12h14"/>',10)}</i>`:''}</span>`).join('')||'<em aria-hidden="true">–</em>'}${xs.length>6?`<small>+${n(xs.length-6)}</small>`:''}</span></button>`}).join('')}</div>
  <p class="sum">${L.length?`<b>${te('ofTaken',{a:c.taken,b:c.all})}</b>${c.due?`<span>${te('nDue',{n:c.due})}</span>`:''}${c.upcoming?`<span>${te('nUp',{n:c.upcoming})}</span>`:''}${c.missed?`<span>${te('nMiss',{n:c.missed})}</span>`:''}${c.skipped?`<span>${te('nSkip',{n:c.skipped})}</span>`:''}`:`<b>${te('noneToday')}</b>`}</p></div></section>
  <div class="wide">${!all.length&&!L.length?`<section class="nx"><p class="big">${te('emptyT')}</p><p>${te('emptyB')}</p><button class="b" data-a="medform">${te('add')}</button></section>`:nx?vNext(nx):vDone(pid,L)}
  ${all.length||L.length?`<div class="cols"><section><h2>${te('schedule')}</h2>${P.map(k=>{const xs=L.filter(x=>partOf(x.t)===k);return xs.length?`<div class="part" id="p-${k}"><h3>${I[k]}${te(k)}</h3>${xs.map(vDose).join('')}</div>`:''}).join('')||`<p class="m">${te('noneToday')}</p>`}</section>
  <aside class="side">${low.length?`<section><h2 style="margin-bottom:10px">${te('lowStock')}</h2><div class="low">${low.map(m=>`<div class="li">${pill(m)}<div class="grow"><strong>${esc(m.name)}</strong><small>${te('left',{n:unit(m,m.stock)})}</small></div><button class="t" data-a="refill" data-v="${m.id}">${te('refill')}</button></div>`).join('')}</div></section>`:''}
  <section><h2>${te('adherence')}</h2>${pct(week)==null?`<p class="m">${te('adhNone')}</p>`:`<div class="row" style="gap:22px;margin-top:14px;align-items:flex-end"><p class="pct">${n(pct(week))}%</p><div class="grow">${bars(pid,7)}</div></div>`}</section>
  ${fam.length?`<section><h2>${te('careUp')}</h2>${fam.map(famLine).join('')}</section>`:''}
  <section><h2>${te('recent')}</h2>${recent.map(x=>`<button class="li" data-a="dose" data-v="${x.k}">${pill(x.m)}<span class="grow"><strong>${esc(x.m.name)}</strong>${x.s==='taken'?chip('taken',x):chip('skipped')}</span></button>`).join('')||`<p class="m">${te('noRecent')}</p>`}</section></aside></div>`:''}</div>`}
function famLine(q){const c=tally(doses(q.id,today())),w=c.missed?['missed',t('nMiss',{n:c.missed})]:c.due?['due',t('nDue',{n:c.due})]:c.all?['taken',t('okToday')]:['skipped',t(meds(q.id).length?'noneToday':'noMeds')];
  return`<button class="li" data-a="who" data-v="${q.id}"><span class="av">${esc(initials(q.id==='me'?t('you'):q.name))}</span><span class="grow"><strong>${esc(q.id==='me'?t('you'):q.name)}</strong><span class="st ${w[0]}">${I[w[0]]}${esc(w[1])}</span></span><small class="m">${c.all?`${n(c.taken)}/${n(c.all)}`:''}</small></button>`}
function vNext(x){const m=x.m,d=x.s==='due',z=x.l.z>Date.now(),diff=x.at-Date.now();
  return`<section class="nx ${d?'isdue':''}" aria-label="${te('nextDose')}"><div class="when"><span>${te(d?'due':'nextDose')} · ${ft(x.t)}</span><span class="r">${z?te('snoozed',{t:ft(parts(x.l.z).t)}):te(d?'ago':'inTime',{t:span(diff)})}</span></div>
  <div class="row" style="gap:16px">${thumb(m)}<div class="grow"><p class="big">${esc(m.name)} <span class="m" style="font-weight:500">${esc(m.strength)}</span></p><p>${esc([unit(m,x.q),foodTx(m),m.notes].filter(Boolean).join(' · '))}</p>${m.stock!=null?`<small class="${isLow(m)?'due':'m'}">${te('left',{n:unit(m,m.stock)})}</small>`:''}</div></div>
  <div class="acts"><button class="b" data-a="take" data-v="${x.k}">${te('take')}</button><button class="o" data-a="snooze" data-v="${x.k}">${te('snooze')}</button><button class="o" data-a="skip" data-v="${x.k}">${te('skip')}</button></div></section>`}
function vDone(pid,L){const y=doses(pid,plus(today(),1))[0];return`<section class="nx"><p class="big">${te(L.length?'allDone':'noneToday')}</p>${y?`<p class="m">${te('tomorrow',{m:y.m.name,t:ft(y.t)})}</p>`:''}</section>`}
function vDose(x){return`<div class="dose"><button class="op" data-a="dose" data-v="${x.k}">${thumb(x.m,1)}<span class="grow"><strong>${esc(x.m.name)} ${x.m.strength?`<span class="m" style="font-weight:400">${esc(x.m.strength)}</span>`:''}</strong><span class="s m" style="display:block">${ft(x.t)} · ${esc([unit(x.m,x.q),foodTx(x.m)].filter(Boolean).join(' · '))}</span>${chip(x.s,x)}</span></button>${x.l.s?'':`<button class="go ${x.s==='due'?'hot':''}" data-a="take" data-v="${x.k}" aria-label="${te('take')}: ${esc(x.m.name)}">${te('takeS')}</button>`}</div>`}
function bars(pid,days,big){const T=today(),a=[...Array(days)].map((_,i)=>{const d=plus(T,i-days+1);return[d,tally(doses(pid,d))]}),mx=Math.max(1,...a.map(x=>x[1].all));
  return`<div class="bars ${big?'big':''} ${days>7?'n30':''}">${a.map(([d,c],i)=>{const H=v=>`height:calc((100% - 24px)*${(v/mx).toFixed(3)})`;return`<button data-a="day" data-v="${d}" aria-pressed="${big&&ui.day===d}" aria-label="${fd(d,{day:'numeric',month:'long'})}: ${te('nTaken',{a:c.taken,b:c.all})}">${c.missed?`<i class="m" style="${H(c.missed)}"></i>`:''}${c.all-c.taken-c.missed?`<i class="k" style="${H(c.all-c.taken-c.missed)}"></i>`:''}${c.taken?`<i style="${H(c.taken)}"></i>`:''}<u>${days>7?(i%7===1||i===days-1?n(+d.slice(8)):''):esc(fd(d,{weekday:bn()?'narrow':'short'}).slice(0,big||bn()?9:1))}</u></button>`}).join('')}</div>`}

function vMeds(){const all=meds(ui.pid),q=ui.q.trim().toLowerCase(),L=all.filter(m=>!!m.archived===ui.arch&&(!q||(m.name+' '+m.generic).toLowerCase().includes(q)));
  return head('medicines',`<button class="b" data-a="medform"><span class="row" style="gap:8px">${I.plus}${te('add')}</span></button>`)+(all.length?`<input id="q" type="search" placeholder="${te('search')}" aria-label="${te('search')}" value="${esc(ui.q)}">${seg('arch',[['0',t('active')],['1',t('archived')]],ui.arch?1:0)}
  <div class="grid two" id="ml">${L.map(m=>{const pd=perDay(m),dl=m.stock!=null&&pd?Math.floor(m.stock/pd):null;return`<div class="dose" style="border-bottom:1px solid var(--line)"><button class="op" data-a="med" data-v="${m.id}">${thumb(m)}<span class="grow"><strong>${esc(m.name)} <span class="m" style="font-weight:400">${esc(m.strength)}</span></strong><span class="s m" style="display:block">${esc(describe(m))}</span>${m.stock!=null?`<small class="${isLow(m)?'due':'m'}" style="${isLow(m)?'font-weight:600':''}">${te('left',{n:unit(m,m.stock)})}${dl!=null&&!m.archived?', '+te('daysLeft',{n:dl}):''}</small><span class="mt ${isLow(m)?'lo':''}" style="display:block"><i style="width:${Math.min(100,m.stock/(m.full||m.stock||1)*100)}%"></i></span>`:''}</span></button></div>`}).join('')||`<p class="m">${te(q?'noMatch':'noneArch')}</p>`}</div>`:`<div><h2>${te('emptyT')}</h2><p class="m">${te('emptyB')}</p></div>`)+'</div>'}
const head=(k,x='')=>`<div class="wide page"><div class="top"><h1>${te(k)}${st().people.length>1&&(k==='medicines'||k==='history')?` <span class="m" style="font-weight:500">${esc(ui.pid==='me'?t('you'):person(ui.pid).name)}</span>`:''}</h1>${x}</div>`;
function vMed(m){const c=tally(rangeDoses(m.pid,30,m.id)),pd=perDay(m),it=(a,b)=>b?`<div><dt>${te(a)}</dt><dd>${b}</dd></div>`:'';
  return`<div class="wide page"><div class="row"><button class="ic" data-a="go" data-v="medicines" aria-label="${te('back')}">${I.back}</button>${thumb(m)}<div class="grow"><h1>${esc(m.name)}</h1><p class="m">${esc([m.strength,m.generic,t(m.type)].filter(Boolean).join(' · '))}</p></div></div>
  <div class="grid two"><section><dl>${it('dose',esc(unit(m,m.dose)))}${it('d_sched',esc(describe(m)))}${it('d_inst',esc([foodTx(m),m.notes].filter(Boolean).join('. ')))}${it('d_course',`${fd(m.start)} – ${m.end?fd(m.end):te('ongoing')}`)}</dl></section>
  <section class="grid"><div><dt>${te('d_adh')}</dt>${pct(c)==null?`<p>${te('noHist')}</p>`:`<p class="pct" style="margin:6px 0">${n(pct(c))}%</p><p class="m">${te('ofTaken',{a:c.taken,b:c.done})}</p><div class="mt"><i style="width:${pct(c)}%"></i></div>`}</div>
  <div class="${isLow(m)?'low':''}"><div class="li"><div class="grow"><dt>${te('f_stock')}</dt><strong>${m.stock==null?te('stockNo'):te('left',{n:unit(m,m.stock)})}</strong>${m.stock!=null&&pd?`<span class="m s">${te('daysLeft',{n:Math.floor(m.stock/pd)})}</span>`:''}</div>${m.archived?'':`<button class="o" data-a="refill" data-v="${m.id}">${te('refill')}</button>`}</div></div></section></div>
  <div class="row wrap">${m.archived?`<button class="b" data-a="restore" data-v="${m.id}">${te('restore')}</button><button class="t d" data-a="confirm" data-v="del:${m.id}">${te('del')}</button>`:`<button class="b" data-a="medform" data-v="${m.id}">${te('edit')}</button><button class="o" data-a="confirm" data-v="arch:${m.id}">${te('archive')}</button>`}</div></div>`}

function vHist(){const L=rangeDoses(ui.pid,ui.range),c=tally(L),by=meds(ui.pid).map(m=>[m,tally(L.filter(x=>x.m.id===m.id))]).filter(x=>x[1].done);
  const dl=ui.day?doses(ui.pid,ui.day):null;
  return head('history',seg('range',[[7,t('last7')],[30,t('last30')]],ui.range))+(c.done?`<section class="grid"><div class="row wrap" style="gap:6px 16px;align-items:baseline"><p class="pct">${n(pct(c))}%</p><p class="grow m">${te('takenPct')}<br>${esc([t('ofTaken',{a:c.taken,b:c.done}),c.missed&&t('nMiss',{n:c.missed}),c.skipped&&t('nSkip',{n:c.skipped})].filter(Boolean).join(' · '))}</p></div>${bars(ui.pid,ui.range,1)}<div id="dayl">${dl?`<h2>${fd(ui.day,{weekday:'long',day:'numeric',month:'long'})}</h2>${dl.map(vDose).join('')||`<p class="m">${te('dayNone')}</p>`}`:`<p class="m">${te('byDay')}</p>`}</div></section>
  <section><h2 style="margin-bottom:6px">${te('byMed')}</h2><div class="grid two bm">${by.map(([m,k])=>`<button class="li" data-a="med" data-v="${m.id}">${pill(m)}<span class="grow"><span class="top"><strong>${esc(m.name)}</strong><span>${n(k.taken)}/${n(k.done)}</span></span><span class="mt ${pct(k)<80?'lo':''}" style="display:block"><i style="width:${pct(k)}%"></i></span></span></button>`).join('')}</div></section>
  <div><button class="o" data-a="report">${te('copyRep')}</button></div>`:`<p class="m">${te('noHist')}</p>`)+'</div>'}

function vFam(){const S=st();return head('family')+`<div class="grid two"><section><h2>${te('people')}</h2><p class="m">${te('peopleB')}</p>${S.people.map(p=>`<div class="pers">${famLine(p)}<div class="row wrap">${p.id===ui.pid?`<small class="m">${te('viewing')}</small>`:`<button class="o" data-a="who" data-v="${p.id}">${te('open')}</button>`}<button class="t" data-a="pform" data-v="${p.id}">${te('rename')}</button>${p.id!=='me'?`<button class="t d" data-a="confirm" data-v="person:${p.id}">${te('remove')}</button>`:''}</div></div>`).join('')}<button class="o" style="margin-top:16px" data-a="pform">${te('addPerson')}</button></section>
  <section><h2>${te('circle')}</h2><p class="m">${te('circleB')}</p>${S.circle.map(c=>`<div class="pers"><div class="row"><span class="av" style="background:var(--lav)">${esc(initials(c.name))}</span><div class="grow"><strong>${esc(c.name)}</strong><br><small class="m">${esc([c.rel,...Object.keys(c.may).filter(k=>c.may[k]).map(k=>t('p_'+k))].filter(Boolean).join(' · '))}</small></div></div><div class="row wrap"><button class="o" data-a="open" data-v="update:${c.id}">${te('update')}</button><button class="t" data-a="cform" data-v="${c.id}">${te('edit')}</button><button class="t d" data-a="rmc" data-v="${c.id}">${te('remove')}</button></div></div>`).join('')}<button class="o" style="margin-top:16px" data-a="cform">${te('addMember')}</button></section></div></div>`}

const sLang=()=>seg('set:lang',[['en','English'],['bn','বাংলা']],set().lang);
const sLook=()=>`<div class="set"><h3>${te('size')}</h3>${seg('set:size',[[1,t('s1')],[1.125,t('s2')],[1.25,t('s3')],[1.4,t('s4')]],set().size)}</div><div class="set"><h3>${te('theme')}</h3>${seg('set:theme',[['light',t('light')],['dark',t('dark')],['system',t('system')]],set().theme)}</div><div class="set"><h3>${te('contrast')}</h3>${seg('set:hc',[['true',t('on')],['false',t('off')]],set().hc)}</div>`;
const sRem=()=>`<div class="set"><h3>${te('repeat')}</h3>${seg('set:repeat',[[0,t('r0')],[5,t('rN',{n:5})],[10,t('rN',{n:10})],[20,t('rN',{n:20})]],set().repeat)}</div><div class="set"><h3>${te('grace')}</h3>${seg('set:grace',[[30,t('mm',{m:30})],[60,t('hour1')],[120,t('hour2')],[240,t('hour4')]],set().grace)}</div><div class="set"><h3>${te('sound')}</h3><div class="row wrap">${seg('set:sound',[['true',t('on')],['false',t('off')]],set().sound)}<button class="t" data-a="chime">${te('test')}</button></div></div>`;
const madeBy=()=>`<footer class="by"><span class="rule" aria-hidden="true"><i></i>${pill({type:'capsule',color:1},30)}<i></i></span><span class="lab">${te('madeBy')}</span><strong>${te('maker')}</strong><span class="dep">${te('makerDept')}</span><span class="uni">${te('makerUni')}</span></footer>`;
const APK='https://github.com/Sadmansia88/meditrack/releases/latest/download/MediTrack.apk';
const apkBox=()=>window.MT?.native||/iPhone|iPad|iPod/.test(navigator.userAgent)?'':`<a class="apk" href="${APK}">${I.down}<span><strong>${te('apk')}</strong><span class="s">${te('apkB')}</span></span></a>`;
const installBox=w=>{const i=window.MT?.install?.();return!i?'':i==='button'?`<button class="${w?'t':'b'}" data-a="install">${te('install')}</button>`:`<p class="m s">${te(i==='ios'?'installIos':'installMenu')}</p>`};
const noteBox=()=>{const p=window.MT?.notes?.();return!p?'':`<div class="set"><h3>${te('phoneNote')}</h3>${p==='granted'?`<p>${te(window.MT.native?'noteOnApp':'noteOn')}</p>`:p==='denied'?`<p>${te('noteNo')}</p>`:`<button class="o" style="justify-self:start" data-a="allow">${te('noteAsk')}</button>`}</div>`};
function vPrefs(){return head('prefs')+`<div class="grid two"><section><div class="set"><h3>${te('lang')}</h3>${sLang()}</div>${sLook()}</section><section><h2>${te('rem')}</h2><p class="m">${te(window.MT?.native?'q3n':'q3b')}</p>${noteBox()}${sRem()}<div class="set"><h3>${te('tz')}</h3>${seg('set:tz',[['device',t('tzDev',{z:devZone})],['Asia/Dhaka',t('tzBD')]],set().tz)}</div></section></div>
  <section class="grid">${window.MT?.native?'':`<div style="max-width:420px">${apkBox()}</div>`}${window.MT?.install?.()?`<div><h2>${te('installT')}</h2><div style="margin-top:8px">${installBox()}</div></div>`:''}${mode==='real'?`<div><h2>${te('account')}</h2><p style="overflow-wrap:anywhere">${te('loggedAs',{e:RAW['acct-'+me.acct]?.email||''})}</p><div class="row wrap" style="margin-top:10px"><button class="o" data-a="confirm" data-v="logout:1">${te('logout')}</button><button class="t" data-a="open" data-v="recode">${te('newCode')}</button></div></div>`:''}<div><h2>${te('data')}</h2><p>${te(mode==='sample'?'dataSample':where==='db'?'dataDb':'dataLocal')}</p>${mode==='real'&&where==='local'?`<p class="m" style="margin-top:8px">${te('backupB')}</p><button class="o" data-a="backup" style="margin:8px 0">${te('backup')}</button><br>`:''}${mode==='real'?`<button class="t d" data-a="confirm" data-v="erase:1">${te('erase')}</button>`:''}</div><p class="m s">${te('listCredit')} <a href="https://zenodo.org/records/20749707" style="color:var(--link)">BDDrugBank</a> (CC BY 4.0)</p><p class="note">${te('medNote')}</p>${madeBy()}</section></div>`}

/* ---------- welcome ---------- */
const art=()=>{const px=[['tablet',0],['capsule',1],['tablet',2],['capsule',3]];
 return`<svg viewBox="0 0 800 560" preserveAspectRatio="xMidYMid ${innerWidth<900?'slice':'meet'}" style="overflow:visible" aria-hidden="true"><rect width="800" height="560" fill="#087F8C"/><circle cx="400" cy="420" r="330" fill="#0f8d98"/><circle cx="400" cy="420" r="240" fill="#1b9ca4"/>
 <circle cx="196" cy="170" r="34" fill="#ffd778"/><g stroke="#ffd778" stroke-width="7" stroke-linecap="round"><path d="M196 116v-14M142 170h-14M158 132l-10-10M234 132l10-10M158 208l-10 10"/></g><path d="M628 146a40 40 0 1 0 22 66 46 46 0 0 1-22-66z" fill="#DFF5EF"/>
 <ellipse cx="400" cy="470" rx="310" ry="22" fill="#056370"/>
 ${[0,1,2,3].map(i=>{const x=130+i*137;return`<g transform="translate(${x} 0)"><path d="M8 300L${i<2?'2 214':'8 262'}a12 12 0 0 1 12-12h89a12 12 0 0 1 12 12L121 300z" fill="#bfe9e0" opacity="${i<2?.95:.0}"/><rect y="296" width="129" height="166" rx="18" fill="#DFF5EF"/><path d="M0 420h129v24a18 18 0 0 1-18 18H18a18 18 0 0 1-18-18z" fill="#b5ddd3"/><rect x="12" y="308" width="105" height="104" rx="12" fill="${i<2?'#0b6a75':'#f7fffd'}"/>${i<2?`<path d="M42 360l16 17 31-36" fill="none" stroke="#7fe0bd" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`:''}<rect x="44" y="432" width="41" height="9" rx="4.5" fill="#087F8C"/></g>`}).join('')}
 <g transform="translate(414 318) scale(1.7)">${pill({type:'capsule',color:1}).replace(/<\/?svg[^>]*>/g,'')}</g><g transform="translate(452 352) scale(1.5)">${pill({type:'tablet',color:0}).replace(/<\/?svg[^>]*>/g,'')}</g><g transform="translate(556 324) scale(1.6)">${pill({type:'tablet',color:2}).replace(/<\/?svg[^>]*>/g,'')}</g><g transform="translate(590 352) scale(1.7)">${pill({type:'capsule',color:3}).replace(/<\/?svg[^>]*>/g,'')}</g></svg>`};
const pwIn=(id,label,ac)=>`<label class="f">${te(label)}<input id="au-${id}" type="password" autocomplete="${ac}" maxlength="200"><span class="err" id="er-au-${id}"></span></label>`;
const auIn=(id,label,x)=>`<label class="f">${te(label)}<input id="au-${id}" value="${esc(au[id]||'')}" ${x}><span class="err" id="er-au-${id}"></span></label>`;
const auMail=()=>auIn('email','email','type="email" inputmode="email" autocomplete="username" autocapitalize="none" maxlength="120"');
const auEye=()=>`<div class="row wrap" style="gap:4px 18px"><label class="ck"><input type="checkbox" id="au-show"> ${te('showPw')}</label><label class="ck"><input type="checkbox" id="au-keep" ${au.keep?'checked':''}> ${te('keep')}</label></div>`;
const formErr='<span class="err" id="er-form" role="alert"></span>';
function vWelcome(){const o=ui.ob;
  const lg=`<div class="lg">${sLang().replace(/^<div[^>]*>|<\/div>$/g,'')}</div>`;
  if(!o)return`<div class="wel"><div class="art">${art()}${lg}</div><div class="tx"><h1>MediTrack</h1><p class="lead"><strong>${te('tag')}</strong></p><p class="m">${te('intro')}</p><button class="b" data-a="ob" data-v="signup">${te('signup')}</button><button class="o" data-a="ob" data-v="login">${te('login')}</button><button class="t" data-a="sample">${te('explore')}</button>${apkBox()}${installBox(1)}${madeBy()}</div></div>`;
  if(['signup','login','forgot'].includes(o))return`<div class="wel"><div class="art">${art()}${lg}</div><form class="tx" novalidate>${o==='signup'?`<h1 class="h">${te('signup')}</h1>${legacy().length&&!accounts().length?`<p class="note">${te('claim')}</p>`:''}${auIn('name','q1','autocomplete="given-name" maxlength="40"')}${auMail()}${pwIn('pw','newPw','new-password')}${auEye()}<p class="m s">${te(where==='db'?'acctDb':'acctLocal')}</p>${formErr}<button class="b" data-a="dosignup">${te('signup')}</button><button type="button" class="t" data-a="ob" data-v="login">${te('haveAcct')}</button>`
   :o==='login'?`<h1 class="h">${te('login')}</h1>${auMail()}${pwIn('pw','pw','current-password')}${auEye()}${formErr}<button class="b" data-a="dologin">${te('login')}</button><div class="top"><button type="button" class="t" data-a="ob" data-v="signup">${te('noAcct')}</button><button type="button" class="t" data-a="ob" data-v="forgot">${te('forgot')}</button></div>${where==='local'?`<button type="button" class="t" data-a="pickback">${te('restoreB')}</button><input type="file" id="backfile" accept=".json,application/json" hidden>`:''}`
   :`<h1 class="h">${te('forgot')}</h1><p class="m">${te('forgotB')}</p>${auMail()}${auIn('rc','code','autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40"')}${pwIn('pw','newPw','new-password')}${auEye()}${formErr}<button class="b" data-a="doforgot">${te('setPw')}</button><button type="button" class="t" data-a="ob" data-v="login">${te('back')}</button>`}</form></div>`;
  if(o==='code')return`<div class="ob"><h1>${te('codeT')}</h1><p>${te('codeB')}</p><p class="code" id="thecode">${esc(au.code)}</p><button class="o" data-a="copycode">${te('copyCode')}</button><button class="b" data-a="ob" data-v="${D.state?.ready?4:2}">${te('savedIt')}</button></div>`;
  const b=o===2?`<h1>${te('q2')}</h1><p class="m">${te('q2b')}</p><div>${sLook()}</div>`:`<h1>${te('q3')}</h1><p class="m">${te(window.MT?.native?'q3n':'q3b')}</p><div>${noteBox()}${sRem()}</div>`;
  return`<div class="ob"><div class="pg" role="img" aria-label="${te('step',{a:o-1,b:2})}">${[2,3].map(i=>`<i class="${i<=o?'y':''}"></i>`).join('')}</div>${b}<div class="row">${o===3?`<button class="o" data-a="ob" data-v="2">${te('back')}</button>`:''}<button class="b grow" data-a="ob" data-v="${o+1}">${te(o===3?'finish':'next')}</button></div></div>`}

/* ---------- render ---------- */
function look(){const s=set();if(mode!=='boot')try{localStorage.setItem('meditrack.look',JSON.stringify({lang:s.lang,theme:s.theme,size:s.size,hc:s.hc}))}catch{}root.lang=s.lang;root.style.fontSize=s.size*100+'%';s.theme==='system'?root.removeAttribute('data-mt'):root.dataset.mt=s.theme;root.toggleAttribute('data-hc',!!s.hc)}
function render(top){
  look();const f=document.activeElement,fid=f?.id,fa=f?.dataset?.a,fv=f?.dataset?.v,inApp=app.contains(f),sel=f?.selectionStart,sy=scrollY,wx=$('.who')?.scrollLeft;
  if(!st().people.some(p=>p.id===ui.pid))ui.pid='me';
  const inn=st().ready&&ui.ob!=='code'&&(mode==='real'||mode==='sample');document.body.classList.toggle('app',!!inn);
  if(!inn){app.innerHTML=mode==='boot'?`<div class="ob"><h1>MediTrack</h1><p class="m">${te('opening')}</p></div>`:vWelcome()}
  else{const m=ui.page==='medicine'&&med(ui.med),pg=m?vMed(m):({today:vToday,medicines:vMeds,history:vHist,family:vFam,preferences:vPrefs}[ui.page]||vMeds)();
    app.innerHTML=`<nav aria-label="${te('nav')}"><div id="brand">${pill({type:'capsule',color:4},34)}MediTrack</div>${['today','medicines','history','family'].map(k=>`<button data-a="go" data-v="${k}" ${ui.page===k||(m&&k==='medicines')?'aria-current="page"':''}>${I[k]}${te(k)}</button>`).join('')}<button class="rail" data-a="go" data-v="preferences" ${ui.page==='preferences'?'aria-current="page"':''}>${I.gear}${te('prefs')}</button>${mode==='real'?`<button class="rail" data-a="confirm" data-v="logout:1">${I.out}${te('logout')}</button>`:''}</nav><main tabindex="-1">${mode==='sample'?`<div class="sample">${te('sampleBar')}<button class="t" data-a="own">${te('startOwn')}</button></div>`:''}${pg}</main>`}
  if(top)scrollTo(0,0);else scrollTo(0,sy);if(wx)$('.who')&&($('.who').scrollLeft=wx);
  if(inApp&&!top){const g=fid?document.getElementById(fid):fa&&[...app.querySelectorAll(`[data-a="${fa}"]`)].find(b=>b.dataset.v===fv);g?.focus({preventScroll:true});if(fid&&sel!=null)try{g.setSelectionRange(sel,sel)}catch{}}
}
function go(p,x){ui.page=p;Object.assign(ui,x);if(st().ready){const h='#'+(p==='medicine'?'medicines':p);if(location.hash!==h)try{history.replaceState(null,'',h)}catch{}}render(true);$('main')?.focus({preventScroll:true})}
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(['today','medicines','history','family','preferences'].includes(h)&&h!==ui.page)go(h)});

/* ---------- alerts, updates ---------- */
function alerts(){const o=[];for(const p of st().people){for(const x of [...doses(p.id,plus(today(),-1)).filter(x=>x.s==='due'),...doses(p.id,today())])if(x.s==='due'||x.s==='missed')o.push({p,x,m:x.m});for(const m of meds(p.id))if(isLow(m))o.push({p,m})}return o}
function report(){const p=person(ui.pid),L=rangeDoses(ui.pid,ui.range),c=tally(L);
  return[t('rep_t',{n:p.name}),`${fd(plus(today(),1-ui.range))} – ${fd(today())}`,t('rep_a',{d:ui.range,a:c.taken,b:c.done,p:pct(c)??0}),'',...meds(ui.pid).map(m=>{const k=tally(L.filter(x=>x.m.id===m.id));return!m.archived||k.done?`• ${[m.name,m.strength].filter(Boolean).join(' ')}: ${unit(m,m.dose)}, ${describe(m)}. ${t('nTaken',{a:k.taken,b:k.done})}`:''}).filter(Boolean),'',t('rep_f')].join('\n')}
function update(c){const p=person(ui.pid),L=doses(ui.pid,today()),k=tally(L),o=[`${p.name}, ${fd(today())}, ${ft(parts(Date.now()).t)}`],nm=x=>`${ft(x.t)}  ${x.m.name}`;
  if(!Object.values(c.may).some(Boolean))return t('noPerm');
  if(c.may.adherence){o.push('',t('ofTaken',{a:k.taken,b:k.all}));for(const x of L.filter(x=>x.s==='missed'))o.push(`${t('missed')}: ${nm(x)}`);for(const x of L.filter(x=>x.s==='skipped'))o.push(`${t('skipped')}: ${nm(x)}${c.may.reasons&&x.l.why?` (${t(x.l.why)})`:''}`)}
  if(c.may.schedule){o.push('',t('schedule')+':');o.push(...L.map(x=>`${nm(x)}, ${unit(x.m,x.q)}`));if(!L.length)o.push(t('noneToday'))}
  if(c.may.reasons&&!c.may.adherence)for(const x of L.filter(x=>x.l.why))o.push(`${x.m.name}: ${t(x.l.why)}`);
  if(c.may.stock){const w=meds(ui.pid).filter(isLow);if(w.length)o.push('',t('lowStock')+':',...w.map(m=>`${m.name}, ${t('left',{n:unit(m,m.stock)})}`))}
  return o.join('\n')}
async function copy(s){try{await navigator.clipboard.writeText(s);toast(t('toastCopied'));return true}catch{toast(t('toastNoCopy'));return false}}

/* ---------- sheets ---------- */
const wrap=(title,body,foot='')=>`<form class="sh" novalidate><header><h2 id="dt">${esc(title)}</h2><button type="button" class="ic" data-a="close" aria-label="${te('close')}">${I.x}</button></header>${body}${foot?`<div class="ft">${foot}</div>`:''}</form>`;
const inp=(id,label,val,x='')=>`<label class="f">${te(label)}<input id="${id}" value="${esc(val??'')}" ${x}><span class="err" id="er-${id}"></span></label>`;
const doseLine=x=>`<div class="row">${thumb(x.m)}<div class="grow"><strong>${esc(x.m.name)} ${esc(x.m.strength)}</strong><p class="m">${esc([ft(x.t),fd(x.d,{day:'numeric',month:'short'}),unit(x.m,x.q),foodTx(x.m)].filter(Boolean).join(' · '))}</p></div></div>`;
const SH={
 dose(k){const x=dose(k);if(!x)return'';return wrap(ft(x.t),doseLine(x)+`<div>${chip(x.s,x)}${x.l.why?`<p>${te('reason')}: ${te(x.l.why)}</p>`:''}${x.s==='missed'?`<p>${te('notConf')}</p>`:''}${x.m.notes?`<p>${esc(x.m.notes)}</p>`:''}</div>`,x.l.s?`<button type="button" class="o" data-a="undose" data-v="${k}">${te('undo')}</button>`:`<button type="button" class="b" data-a="take" data-v="${k}">${te('take')}</button><div class="row">${x.s==='missed'?'':`<button type="button" class="o grow" data-a="snooze" data-v="${k}">${te('snooze')}</button>`}<button type="button" class="o grow" data-a="skip" data-v="${k}">${te('skip')}</button></div>`)},
 early(k){const x=dose(k);return x?wrap(t('earlyT'),doseLine(x)+`<p>${te('earlyB',{t:ft(x.t)})}</p>`,`<button type="button" class="b" data-a="takeok" data-v="${k}">${te('yesTaken')}</button><button type="button" class="o" data-a="close">${te('cancel')}</button>`):''},
 snooze(k){const x=dose(k);return x?wrap(t('snoozeT'),doseLine(x),`<div class="acts">${[5,10,15,30].map(v=>`<button type="button" class="o" data-a="snz" data-v="${k}~${v}">${te('mm',{m:v})}</button>`).join('')}</div>`):''},
 skip(k){const x=dose(k);return x?wrap(t('skipT'),doseLine(x)+`<p class="note">${te('skipB')}</p><div class="f">${te('reason')}${seg('why',['r1','r2','r3','r4','r5'].map(r=>[r,t(r)]),form.why)}</div>`,`<button type="button" class="b" data-a="skipok" data-v="${k}">${te('skip')}</button><button type="button" class="o" data-a="close">${te('cancel')}</button>`):''},
 refill(id){const m=med(id);return m?wrap(t('refT',{m:m.name}),(m.stock!=null?`<p class="m">${te('left',{n:unit(m,m.stock)})}</p>`:'')+inp('rq','refQ',form.rq,'type="number" inputmode="decimal" min="0" step="any"')+`<p class="m" id="cost">${costTx(m)}</p>`,`<button class="b" data-a="refok" data-v="${id}">${te('save')}</button>`):''},
 pform(id){const p=id&&person(id);return wrap(t(p?'rename':'addPerson'),inp('pn','pname',form.pn??p?.name,'maxlength="40"')+(id==='me'?'':inp('pr','rel',form.pr??p?.rel,'maxlength="40"')),`<button class="b" data-a="pok" data-v="${id||''}">${te('save')}</button>`)},
 cform(id){return wrap(t(id?'edit':'addMember'),inp('cn','pname',form.cn,'maxlength="40"')+inp('cr','rel',form.cr,'maxlength="40"')+`<div class="f">${te('may')}<div class="seg">${['schedule','adherence','stock','reasons'].map(k=>`<button type="button" data-a="may" data-v="${k}" aria-pressed="${!!form.may[k]}">${te('p_'+k)}</button>`).join('')}</div></div>`,`<button class="b" data-a="cok" data-v="${id||''}">${te('save')}</button>`)},
 update(id){const c=st().circle.find(c=>c.id===id);return c?wrap(t('updT',{n:c.name}),`<textarea class="upd" id="upd" aria-label="${te('update')}">${esc(form.upd??update(c))}</textarea>`,`<button type="button" class="b" data-a="copyupd">${te('copy')}</button>`):''},
 report(){return wrap(t('copyRep'),`<textarea class="upd" id="upd" aria-label="${te('copyRep')}">${esc(form.upd??report())}</textarea>`,`<button type="button" class="b" data-a="copyupd">${te('copy').replace(/ .*/,bn()?' কপি করুন':'')}</button>`)},
 alerts(){const A=alerts(),R=Object.values(LOG).flatMap(l=>(l.r||[]).map(r=>[r,l.k])).sort((a,b)=>b[0]-a[0]).slice(0,15);
  return wrap(t('alerts'),(A.length?`<section><h3>${te('a_need')}</h3>${A.map(({p,x,m})=>`<button type="button" class="li" data-a="${x?'dose':'refill'}" data-v="${x?x.k:m.id}">${pill(m)}<span class="grow"><strong>${esc(m.name)}${st().people.length>1?` <span class="m" style="font-weight:400">${esc(p.id==='me'?t('you'):p.name)}</span>`:''}</strong>${x?`<span class="m s">${ft(x.t)} </span>${chip(x.s,x)}`:`<span class="st due">${te('lowStock')}: ${te('left',{n:unit(m,m.stock)})}</span>`}</span></button>`).join('')}</section>`:`<p>${te('a_none')}</p>`)+(R.length?`<section><h3>${te('a_log')}</h3>${R.map(([r,k])=>{const m=med(k.split('|')[0]);return m?`<div class="li">${pill(m)}<div class="grow"><strong>${esc(m.name)}</strong><small class="m">${te('a_rem',{t:ft(parts(r).t)})}, ${fd(parts(r).d,{day:'numeric',month:'short'})}</small></div></div>`:''}).join('')}</section>`:''))},
 recode(){return form.code?wrap(t('codeT'),`<p>${te('codeB')}</p><p class="code">${esc(form.code)}</p>`,`<button type="button" class="b" data-a="copycode">${te('copyCode')}</button><button type="button" class="o" data-a="close">${te('savedIt')}</button>`):wrap(t('newCode'),`<p>${te('newCodeB')}</p>`+inp('rc-pw','pw','','type="password" autocomplete="current-password"'),`<button class="b" data-a="recodeok">${te('newCode')}</button>`)},
 confirm(v){const[k,id]=v.split(':'),m=med(id),p=k==='person'&&person(id),c={arch:['archT','archB','archive'],del:['delT','delB','del'],person:['rmPerson','rmPersonB','remove'],erase:['erase','eraseB','erase'],logout:['logoutT','logoutB','logout']}[k];return wrap(t(c[0],{m:m?.name,n:p?.name}),`<p>${te(c[1])}</p>`,`<button type="button" class="b" style="${k==='arch'||k==='logout'?'':'background:#bb2f40;color:#fff'}" data-a="yes" data-v="${v}">${te(c[2])}</button><button type="button" class="o" data-a="close">${te('cancel')}</button>`)},
 med(){const f=form,sc=f.sched,num='type="number" inputmode="decimal" min="0" step="any"';
  return wrap(t(f.id?'editMed':'add'),`<p class="note">${te('rx')}</p><fieldset><legend>${te('f_what')}</legend><div class="nm"><div class="ac">${inp('m-name','name',f.name,'maxlength="80" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="m-sug"')}<ul id="m-sug" role="listbox" aria-label="${te('name')}" hidden></ul><span id="m-sugn" class="vh" role="status"></span><span id="m-list" class="m s" role="status"></span></div><div class="row" id="m-pic">${picForm(f)}</div></div>
  <div class="f">${te('type')}${seg('mt',['tablet','capsule','syrup','injection','drops','cream','inhaler','other'].map(k=>[k,t(k)]),f.type)}</div>
  <div class="grid half" style="gap:16px">${inp('m-strength','strength',f.strength,'maxlength="40"')}<label class="f"><span>${te('dose')} (<span id="m-unit">${te('u_'+f.type)}</span>)</span><input id="m-dose" ${num} value="${esc(f.dose)}"><span class="err" id="er-m-dose"></span></label></div><div class="opts" id="m-opts">${optsHtml(f)}</div>${inp('m-generic','generic',f.generic,'maxlength="80" autocomplete="off"')}
  <div class="f">${te('look')}<div class="row sw wrap">${COL.map((c,i)=>`<button type="button" data-a="mc" data-v="${i}" aria-label="${te('look')} ${n(i+1)}" aria-pressed="${f.color===i}" style="${f.color===i?'box-shadow:0 0 0 3px var(--link)':''}">${pill({type:f.type,color:i},34)}</button>`).join('')}</div></div>
  <input type="file" id="m-file" accept="image/*" hidden></fieldset>
  <fieldset><legend>${te('f_when')}</legend><div class="f">${te('freq')}${seg('mf',['once','twice','thrice','four','every','days','custom'].map(k=>[k,t(k)]),f.freq)}</div>
  ${f.freq==='every'||f.freq==='custom'?`<div class="grid half" style="gap:16px">${inp('m-n',f.freq==='every'?'everyH':'everyD',sc.n,'type="number" inputmode="numeric" min="1"')}${f.freq==='every'?inp('m-first','firstAt',sc.first,'type="time"'):''}</div>`:''}
  ${f.freq==='days'?`<div class="seg" role="group" aria-label="${te('days')}">${[6,0,1,2,3,4,5].map(d=>`<button type="button" data-a="md" data-v="${d}" aria-pressed="${sc.days.includes(d)}">${esc(DOW(d))}</button>`).join('')}</div><span class="err" id="er-days"></span>`:''}
  ${f.freq!=='every'?`<div class="f">${te('times')}<div class="grid" style="gap:8px">${sc.times.map((x,i)=>`<div class="row"><input type="time" class="grow" id="m-t${i}" aria-label="${te('times')} ${n(i+1)}" value="${x}">${sc.times.length>1?`<button type="button" class="ic" data-a="rt" data-v="${i}" aria-label="${te('rmTime')}">${I.x}</button>`:''}</div>`).join('')}</div><span class="err" id="er-times"></span>${sc.times.length<8?`<button type="button" class="t" style="justify-self:start" data-a="at">${te('addTime')}</button>`:''}</div>`:''}
  <div class="grid half" style="gap:16px">${inp('m-start','start',f.start,'type="date"')}${inp('m-end','end',f.end,'type="date"')}</div><div class="f">${te('food')}${seg('mfood',['any','before','with','after'].map(k=>[k,t(k)]),f.food)}</div>
  <label class="f">${te('notes')}<textarea id="m-notes" rows="2" maxlength="300">${esc(f.notes)}</textarea></label></fieldset>
  <fieldset><legend>${te('f_stock')}</legend><div class="grid half" style="gap:16px">${inp('m-stock','stock',f.stock,num)}${inp('m-refill','thresh',f.refill,num)}${inp('m-price','price',f.price,num)}</div></fieldset>`,`<button class="b" data-a="medok">${te('saveMed')}</button>`)}
};
const costTx=m=>{const q=parseFloat(form.rq);return m.price&&q>0?te('refCost',{c:'৳'+n(+(m.price*q).toFixed(2)),n:unit(m,q)}):''};
function open(name,arg,f){sheet={name,arg};form=f||{};bell(null);draw();if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
function draw(){const y=dlg.scrollTop,a=document.activeElement,[aa,av]=[a?.dataset?.a,a?.dataset?.v],id=a?.id,h=SH[sheet.name](sheet.arg);if(!h)return shut();dlg.innerHTML=h;dlg.setAttribute('aria-labelledby','dt');dlg.scrollTop=y;(id&&dlg.querySelector('#'+CSS.escape(id))||aa&&[...dlg.querySelectorAll(`[data-a="${aa}"]`)].find(b=>b.dataset.v===av))?.focus({preventScroll:true})}
dlg.addEventListener('mousedown',e=>{if(e.target.closest('#m-sug'))e.preventDefault()});   // keep focus in the box while tapping a suggestion
dlg.addEventListener('focusout',e=>{if(e.target.id==='m-name'&&sug.length)closeSug()});
dlg.addEventListener('cancel',e=>{if(sug.length){e.preventDefault();closeSug()}});
dlg.addEventListener('keydown',e=>{if(e.target.id!=='m-name'||!sug.length||e.isComposing)return;const k=e.key;
  if(k==='ArrowDown'||k==='ArrowUp'){e.preventDefault();sugAt=k==='ArrowDown'?(sugAt+1)%sug.length:(sugAt<=0?sug.length:sugAt)-1;drawSug()}
  else if(k==='Enter'){e.preventDefault();sugAt>=0?pickMed(sug[sugAt]):closeSug()}
  else if(k==='Escape'){e.preventDefault();e.stopPropagation();closeSug()}});
function shut(){sug=[];sugAt=-1;sheet=form=null;if(dlg.open)dlg.close();dlg.innerHTML=''}
dlg.addEventListener('close',()=>{sheet=form=null});
dlg.addEventListener('click',e=>{if(e.target===dlg&&sheet&&!['med','cform','pform'].includes(sheet.name))shut()});
const err=(id,k,v)=>{const el=document.getElementById('er-'+id),i=document.getElementById(id);if(el)el.textContent=t(k,v);i?.setAttribute('aria-invalid','true');if(i)i.setAttribute('aria-describedby','er-'+id);const a=i||el;a?.scrollIntoView({block:'center'});i?.focus({preventScroll:true});return false};
const clearErr=()=>{document.querySelectorAll('.err').forEach(e=>e.textContent='');document.querySelectorAll('[aria-invalid]').forEach(e=>e.removeAttribute('aria-invalid'))};

function medForm(id){const m=id&&med(id);if(!LIST)loadList();setTimeout(listNote);
  if(!m)return open('med','',{type:'tablet',color:0,name:'',generic:'',strength:'',dose:1,freq:'once',sched:{times:['08:00'],days:[],n:8,first:'08:00'},start:today(),end:'',food:'any',notes:'',stock:'',refill:'',price:'',img:''});
  const s=m.sched,f=s.kind==='every'?'every':s.kind==='days'?'days':s.kind==='interval'?'custom':['once','twice','thrice','four'][Math.min(3,s.times.length-1)];
  open('med',id,{...clone(m),typeSet:true,colorSet:true,end:m.end||'',freq:f,sched:{times:['08:00'],days:[],n:8,first:'08:00',...clone(s)},stock:m.stock??'',refill:m.refill??'',price:m.price??''})}
function medSave(){clearErr();const f=form,s=f.sched,num=v=>v===''||v==null?null:+v;
  if(!f.name.trim())return err('m-name','e_name');if(!(+f.dose>0))return err('m-dose','e_dose');
  let sc;if(f.freq==='every'){if(!(Number.isInteger(+s.n)&&s.n>=1&&s.n<=72))return err('m-n','e_step',{a:1,b:72});if(!s.first)return err('m-first','e_time');sc={kind:'every',n:+s.n,first:s.first}}
  else{const times=[...new Set(s.times.filter(Boolean))].sort();if(f.freq==='custom'&&!(Number.isInteger(+s.n)&&s.n>=2&&s.n<=90))return err('m-n','e_step',{a:2,b:90});if(f.freq==='days'&&!s.days.length)return err('days','e_days');if(!times.length)return err('times','e_time');
    sc=f.freq==='days'?{kind:'days',days:[...s.days].sort(),times}:f.freq==='custom'?{kind:'interval',n:+s.n,times}:{kind:'daily',times}}
  if(!f.start)return err('m-start','e_start');if(f.end&&f.end<f.start)return err('m-end','e_end');
  for(const k of['stock','refill','price'])if(num(f[k])<0||Number.isNaN(num(f[k])))return err('m-'+k,'e_num');
  const old=f.id&&med(f.id),now=Date.now(),id=f.id||uid(),stock=num(f.stock);
  const m={id,pid:old?old.pid:ui.pid,name:f.name.trim(),generic:f.generic.trim(),strength:f.strength.trim(),type:f.type,color:f.color,img:f.img||'',dose:+f.dose,sched:sc,start:f.start,end:f.end||null,food:f.food,notes:f.notes.trim(),stock,refill:num(f.refill),price:num(f.price),full:stock==null?null:Math.max(stock,old?.full||0),from:old?old.from:now-15*6e4,past:old?.past||[],archived:old?.archived||null};
  if(old){const a=JSON.stringify([old.sched,old.dose,old.start]),b=JSON.stringify([m.sched,m.dose,m.start]);if(a!==b){m.past=[...m.past,{...old.sched,start:old.start,dose:old.dose,to:now}].slice(-20);}m.first=[old.first||old.start,m.start].sort()[0]}
  D['med-'+id]=m;save('med-'+id);shut();old?render():go('medicine',{med:id});toast(t('toastSaved'));tick()}
async function photo(file){if(!file)return;const f=form;try{const b=await createImageBitmap(file),k=Math.min(1,220/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.max(1,b.width*k);c.height=Math.max(1,b.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);f.img=c.toDataURL('image/jpeg',.8);f.reused=false;if(form===f)draw()}catch{}}

/* ---------- actions ---------- */
const act={
 go:v=>go(v,{day:null}),who:v=>go('today',{pid:v,q:'',day:null,arch:false}),med:v=>go('medicine',{med:v}),jump:v=>document.getElementById('p-'+v)?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}),
 open:v=>{const[a,b]=v.split(':');open(a,b)},close:shut,bellx:()=>bell(null),chime,
 dose:v=>open('dose',v),take:v=>{const x=dose(v);if(!x)return;if(x.s==='upcoming'&&x.at-Date.now()>36e5)return open('early',v);shut();record(v,'taken')},takeok:v=>{shut();record(v,'taken')},
 undose:v=>{const x=dose(v);if(x){unrecord(entry(v),x.m);saveLog(v)}shut();render()},snooze:v=>open('snooze',v),skip:v=>open('skip',v),why:v=>{form.why=form.why===v?null:v;draw()},skipok:v=>{const w=form.why;shut();record(v,'skipped',w)},
 snz:v=>{const[k,m]=v.split('~'),x=dose(k),e=entry(k);e.z=Math.max(Date.now(),x.s==='upcoming'?x.at:0)+m*6e4;saveLog(k);shut();render();toast(t('toastSnooze',{t:ft(parts(e.z).t)}))},
 pickmed:v=>pickMed(sug[+v]),mstr:v=>{form.strength=v;draw()},
 medform:v=>medForm(v),medok:medSave,mt:v=>{form.type=v;form.typeSet=true;draw()},mc:v=>{form.color=+v;form.colorSet=true;draw()},mfood:v=>{form.food=v;draw()},pick:()=>$('#m-file').click(),noimg:()=>{form.img='';form.reused=false;draw()},
 mf:v=>{const s=form.sched;form.freq=v;const p={once:['08:00'],twice:['08:00','20:00'],thrice:['08:00','14:00','20:00'],four:['08:00','12:00','16:00','20:00']}[v];if(p&&s.times.length!==p.length)s.times=p;if(v==='custom'&&!(s.n>=2))s.n=2;draw()},
 md:v=>{const s=form.sched,d=+v;s.days=s.days.includes(d)?s.days.filter(x=>x!==d):[...s.days,d];draw()},at:()=>{form.sched.times=[...form.sched.times,'12:00'];draw()},rt:v=>{form.sched.times=form.sched.times.filter((_,i)=>i!=v);draw()},
 refill:v=>open('refill',v,{rq:''}),refok:v=>{clearErr();const m=med(v),q=parseFloat(form.rq);if(!(q>0))return err('rq','e_dose');m.stock=+((m.stock||0)+q).toFixed(2);m.full=Math.max(m.full||0,m.stock);save('med-'+v);shut();render();toast(t('toastSaved'))},
 pform:v=>open('pform',v),pok:v=>{clearErr();const S=st(),nm=($('#pn').value||'').trim();if(!nm)return err('pn','e_who');const rel=($('#pr')?.value||'').trim();if(v)Object.assign(person(v),{name:nm,rel});else S.people.push({id:uid(),name:nm,rel});save('state');shut();render()},
 cform:v=>{const c=v&&st().circle.find(c=>c.id===v);open('cform',v,c?{cn:c.name,cr:c.rel,may:{...c.may}}:{cn:'',cr:'',may:{adherence:true}})},may:v=>{form.may[v]=!form.may[v];draw()},cok:v=>{clearErr();const nm=form.cn.trim(),S=st();if(!nm)return err('cn','e_who');const o={id:v||uid(),name:nm,rel:form.cr.trim(),may:form.may},i=S.circle.findIndex(c=>c.id===v);i<0?S.circle.push(o):S.circle[i]=o;save('state');shut();render()},
 rmc:v=>{const S=st(),i=S.circle.findIndex(c=>c.id===v),[c]=S.circle.splice(i,1);save('state');render();toast(c.name+' · '+t('remove'),()=>{st().circle.splice(i,0,c);save('state');render()})},
 copyupd:async()=>{const el=$('#upd');if(await copy(el.value))shut();else el.select()},report:()=>open('report'),
 confirm:v=>open('confirm',v),yes:v=>{const[k,id]=v.split(':');shut();
  if(k==='arch'){med(id).archived=Date.now();save('med-'+id);return go('medicines')}
  if(k==='del'){rmMed(id);return go('medicines')}
  if(k==='person'){for(const m of meds(id))rmMed(m.id);st().people=st().people.filter(p=>p.id!==id);save('state');return render()}
  if(k==='logout')return logout();
  if(k==='erase'){const x=clone(set()),a=me.acct;(async()=>{await settled();me=null;await session.clear();try{for(const r of Object.keys(RAW))if(r.startsWith(`d-${a}-`))await base.del(r);await base.del('acct-'+a);leave(x)}catch{leave(x);toast(t('delFail'))}})()}},
 restore:v=>{const m=med(v);m.past=[...(m.past||[]),{...m.sched,start:m.start,dose:m.dose,to:m.archived},{kind:'daily',times:[],to:Date.now()}];m.archived=null;save('med-'+v);render()},
 arch:v=>{ui.arch=v==='1';render()},range:v=>{ui.range=+v;ui.day=null;render()},day:v=>{if(ui.page!=='history')return go('history',{day:v,range:7});ui.day=ui.day===v?null:v;render()},
 set:v=>{const i=v.indexOf(':'),k=v.slice(0,i),x=v.slice(i+1);set()[k]=['size','repeat','grace'].includes(k)?+x:['hc','sound'].includes(k)?x==='true':x;cache.clear();if(mode==='sample'&&k==='lang'){const N={Rahim:'রহিম',Amma:'আম্মা',Mother:'মা',Nadia:'নাদিয়া',Daughter:'মেয়ে','Eye drops':'চোখের ড্রপ','With a full glass of water':'এক গ্লাস পানি দিয়ে'},f=v=>{for(const e in N)if(v===e||v===N[e])return bn()?N[e]:e;return v};for(const o of [...st().people,...st().circle,...meds()])for(const g of['name','rel','notes'])if(o[g])o[g]=f(o[g])}if(D.state)save('state');render()},
 ob:v=>{v=isNaN(+v)?v:+v;if(v===4||v===2&&D.state?.ready){D.state.ready=true;save('state');ui.ob=0;au={keep:true};return go('today')}if(ui.ob==='code')au={keep:true};ui.ob=v;render(true);app.querySelector('form input')?.focus({preventScroll:innerWidth<900})},
 dosignup:()=>authDo(async()=>{if(!au.name?.trim())return err('au-name','e_who');if(!okMail(mail(au.email)))return err('au-email','e_mail');if((au.pw||'').length<8)return err('au-pw','e_pw');if(byMail(au.email))return err('au-email','e_dup');await signup();render(true)}),
 dologin:()=>authDo(async()=>{if(!okMail(mail(au.email)))return err('au-email','e_mail');if(!au.pw)return err('au-pw','e_pwreq');const a=byMail(au.email);let raw;try{raw=await unwrapKey(a.pw,au.pw)}catch{return formFail(where==='db'?'e_login':'e_loginL')}await enter(a.id,raw,au.keep);au={keep:true};ready()}),
 doforgot:()=>authDo(async()=>{if(!okMail(mail(au.email)))return err('au-email','e_mail');if(!cleanCode(au.rc))return err('au-rc','e_code');if((au.pw||'').length<8)return err('au-pw','e_pw');const a=byMail(au.email);let raw;try{raw=await unwrapKey(a.rec,cleanCode(au.rc))}catch{return formFail('e_rec')}await base.put('acct-'+a.id,{...clone(a),pw:await wrapKey(raw,au.pw)});await enter(a.id,raw,au.keep);au={keep:true};ready();toast(t('pwSet'))}),
 install:()=>MT.doInstall(),allow:()=>MT.allow(),pickback:()=>$('#backfile').click(),
 backup:async()=>{if(!await settled())return toast(t('toastFail'));const o={app:'meditrack',version:1,docs:{}},file=`meditrack-backup-${today()}.json`;for(const k in RAW)if(k==='acct-'+me.acct||k.startsWith(`d-${me.acct}-`))o.docs[k]=RAW[k];
  if(window.MT?.saveFile)return MT.saveFile(file,JSON.stringify(o)).catch(()=>{});
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(o)],{type:'application/json'}));a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9e3);toast(t('backupOk'))},
 copycode:()=>copy(au.code||form?.code||''),
 recodeok:async()=>{clearErr();const a=RAW['acct-'+me.acct],f=form,b=$('#dlg .b');b.disabled=true;let raw;try{raw=await unwrapKey(a.pw,f['rc-pw']||'')}catch{b.disabled=false;return err('rc-pw','e_wrong')}const code=newCode();try{await base.put('acct-'+a.id,{...clone(a),rec:await wrapKey(raw,cleanCode(code))})}catch{b.disabled=false;return err('rc-pw','toastFail')}if(form===f){form={code};draw()}},
 sample:()=>{sample();go('today')},own:()=>{const s=clone(set());leave(s);ui.ob='signup';render(true)}
};
let working=false;async function authDo(f){if(working)return;clearErr();if(!sub)return formFail('e_crypto');working=true;const b=app.querySelector('form .b'),x=b?.textContent;if(b){b.disabled=true;b.textContent=t('wait')}try{await f()}catch{formFail('e_store')}working=false;if(b?.isConnected){b.disabled=false;b.textContent=x}}
const formFail=k=>{const e=$('#er-form');if(e)e.textContent=t(k)};
function rmMed(id){for(const k in LOG)if(k.startsWith(id+'|')){delete LOG[k];}for(const d of Object.keys(D))if(d.startsWith('log-')&&D[d].items.some(x=>x.k.startsWith(id+'|'))){D[d]={items:D[d].items.filter(x=>!x.k.startsWith(id+'|'))};save(d)}drop('med-'+id)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;e.preventDefault();act[b.dataset.a]?.(b.dataset.v)});
document.addEventListener('submit',e=>{e.preventDefault()});
async function restore(file){if(!file)return;let d;try{const o=JSON.parse(await file.text());d=o.app==='meditrack'&&o.docs;const k=Object.keys(d),a=k.filter(x=>x.startsWith('acct-'));const id=a[0].slice(5);if(a.length!==1||!/^[a-z0-9]+$/.test(id)||!d[a[0]].email||!d[a[0]].pw||!k.every(x=>x===a[0]||x.startsWith(`d-${id}-`)))throw 0;
    if(RAW[a[0]]||byMail(d[a[0]].email))return formFail('restoreDup');for(const x of k)await base.put(x,d[x])}catch{return formFail('restoreBad')}
  au={keep:true,email:d[Object.keys(d).find(x=>x.startsWith('acct-'))].email};render();toast(t('restoreOk'));$('#au-pw')?.focus()}
addEventListener('mt-change',()=>{if(!dlg.open)render()});
document.addEventListener('change',e=>{if(e.target.id==='backfile')return restore(e.target.files[0]);if(e.target.id==='m-file')photo(e.target.files[0])});
document.addEventListener('input',e=>{const i=e.target,id=i.id;if(id==='q'){ui.q=i.value;return render()}if(id.startsWith('au-')){if(id==='au-show')$('#au-pw').type=i.checked?'text':'password';else au[id.slice(3)]=i.type==='checkbox'?i.checked:i.value;return}if(!form||!id||i.type==='file')return;
  if(sheet.name==='med'){const k=id.slice(2);if(/^t\d$/.test(k))form.sched.times[+k[1]]=i.value;else if(k==='n'||k==='first')form.sched[k]=i.value;else form[k]=i.value;if(k==='name'){unpick();autoPicture();sug=find(i.value);sugAt=-1;drawSug()}else if(k==='strength')for(const b of dlg.querySelectorAll('[data-a="mstr"]'))b.setAttribute('aria-pressed',b.dataset.v===i.value)}else form[id]=i.value;
  if(id==='rq')$('#cost').textContent=(d=>{d.innerHTML=costTx(med(sheet.arg));return d.textContent})(document.createElement('i'))});

/* ---------- sample (memory only) ---------- */
function sample(){
  mode='sample';D={};LOG={};cache.clear();let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,T=today(),b=bn(),s0=plus(T,-40);
  D.state={...clone(DEF),set:clone(set()),ready:true,people:[{id:'me',name:b?'রহিম':'Rahim'},{id:'ma',name:b?'আম্মা':'Amma',rel:b?'মা':'Mother'}],circle:[{id:'c1',name:b?'নাদিয়া':'Nadia',rel:b?'মেয়ে':'Daughter',may:{adherence:true,stock:true,schedule:false,reasons:false}}]};
  const M=(id,pid,name,strength,type,color,times,food,stock,refill,price,x={})=>D['med-'+id]={id,pid,name,generic:'',strength,type,color,img:'',dose:1,sched:{kind:'daily',times},start:s0,end:null,food,notes:'',stock,refill,price,full:60,from:epoch(s0,'00:00'),past:[],archived:null,...x};
  M('s1','me','Metformin','500 mg','tablet',5,['08:00','20:30'],'after',34,10,5);M('s2','me','Amlodipine','5 mg','tablet',0,['08:00'],'any',21,7,6);M('s3','me','Atorvastatin','10 mg','capsule',1,['22:00'],'any',5,7,12);M('s4','me','Calcium + vitamin D','500 mg','tablet',2,['14:00'],'with',42,10,8,{notes:b?'এক গ্লাস পানি দিয়ে':'With a full glass of water'});
  M('s5','ma','Losartan','50 mg','tablet',4,['09:00'],'any',18,7,10);M('s6','ma',b?'চোখের ড্রপ':'Eye drops','0.5%','drops',2,['09:00','21:00'],'any',null,null,null);M('s7','ma','Omeprazole','20 mg','capsule',3,['07:30'],'before',24,7,6);
  const last={};for(let i=35;i>=0;i--)for(const p of['me','ma'])for(const x of doses(p,plus(T,-i))){if(x.at>Date.now()-5*6e4)continue;const r=rnd();if((i&&r<.05)||(i===2&&x.m.id==='s4'))continue;if(i&&r<.08){LOG[x.k]={k:x.k,s:'skipped',at:x.at+9e5,why:'r4'};continue}LOG[x.k]={k:x.k,s:'taken',at:Math.min(Date.now(),x.at+Math.round(rnd()*25)*6e4),q:x.m.stock!=null?1:0}}
  for(const k in LOG){const id=month(k);(D[id]=D[id]||{items:[]}).items.push(LOG[k])}cache.clear();
}

/* ---------- start ---------- */
function ready(){const S=D.state;mode='real';if(!S||!S.ready){if(!S){D.state=clone(pre);save('state')}ui.ob=2;return render(true)}
  S.set={...DEF.set,...S.set};ui.ob=0;const h=location.hash.slice(1);if(['medicines','history','family','preferences'].includes(h))ui.page=h;
  const k=kept;kept=null;if(k&&!k.sample){Object.assign(ui,k.ui);if(k.sheet&&k.form){render();open(k.sheet.name,k.sheet.arg,k.form)}}
  render(true);lastMin='';tick();if(window.MT?.native)answer()}
let kept=null;
// Storage has answered: resume the session if there is one, otherwise show the way in.
async function begin(){const c=await session.get();
  if(c&&RAW['acct-'+c.acct])try{await enter(c.acct,c.key);return ready()}catch{me=null;await session.clear()}
  mode='out';if(kept?.sample){const k=kept;kept=null;sample();Object.assign(ui,k.ui);render(true);return tick()}
  ui.ob=accounts().length?'login':0;render(true)}
async function start(hot){kept=hot&&hot.ui?hot:null;try{pre.set={...pre.set,...JSON.parse(localStorage.getItem('meditrack.look')||'{}')}}catch{}render();
  const local=()=>{where='local';RAW=readLS();return begin()};
  if(!window.claude?.use)return local();
  let answered=false;const stop=()=>{if(answered)return;app.innerHTML=`<div class="ob"><h1>MediTrack</h1><p>${te('noStore')}</p><button class="b" id="again">${te('retry')}</button><button class="o" id="loc">${te('useLocal')}</button></div>`;$('#again').onclick=()=>location.reload();$('#loc').onclick=()=>{answered=true;local()}};
  const timer=setTimeout(stop,12000);
  try{const[db,user]=await Promise.all([claude.use('db'),claude.use('user')]);const who=db&&user&&await user.id();if(answered)return;if(!who){clearTimeout(timer);return stop()}
    const col=db.collection('data/users/'+who);
    col.onSnapshot(async snap=>{if(answered&&where!=='db')return;
      if(!answered&&snap.metadata?.fromCache&&!snap.docs.length)return;
      RAW=Object.fromEntries(snap.docs.map(d=>[d.id,clone(d.data())]));
      if(!answered){answered=true;clearTimeout(timer);where='db';base=dbBase(col);return begin()}
      if(me&&mode==='real'){if(!RAW['acct-'+me.acct])return;if(await pull()&&st().ready)render()}
    },()=>{clearTimeout(timer);stop()});
  }catch{clearTimeout(timer);stop()}
}
if(window.requestIdleCallback)requestIdleCallback(()=>loadList(),{timeout:4000});else setTimeout(loadList,2500);
const hot=window.claude?.hot;hot?.snapshot(()=>({ui:{...ui,ob:0},sheet:sheet?.name==='recode'?null:sheet,form:sheet?.name==='recode'?null:form,sample:mode==='sample'}));
hot?.ready?hot.ready(start):start(hot?.data);
}
