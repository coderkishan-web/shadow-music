const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=s=>isFinite(s)&&s>0?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00';
const P={play:'M8 5v14l11-7z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',next:'M6 18l8.5-6L6 6zM16 6h2v12h-2z',prev:'M18 6l-8.5 6L18 18zM6 6h2v12H6z',heart:'M12 21s-8-5.2-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 10c0 5.8-8 11-8 11z',more:'M5 10.5a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM12 10.5a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM19 10.5a1.5 1.5 0 110 3 1.5 1.5 0 010-3z',home:'M3 11l9-8 9 8v10h-6v-6H9v6H3z',note:'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z'};
const S={search:'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5',lib:'M4 4v16M10 4v16M16 6l4 14',plus:'M12 5v14M5 12h14',down:'M6 9l6 6 6-6',shuf:'M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5',rep:'M17 1l4 4-4 4M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 01-4 4H3',queue:'M3 6h14M3 12h14M3 18h10M18 15l4 3-4 3v-6z',vol:'M11 5L6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 010 7M19 5a9 9 0 010 14',mute:'M11 5L6 9H2v6h4l5 4V5zM22 9l-6 6M16 9l6 6',off:'M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2',up:'M18 15l-6-6-6 6',eq:'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',spin:'M12 2a10 10 0 1010 10',note:P.note};
const ic=(n,f)=>S[n]&&!f?`<svg class="s" aria-hidden="true" viewBox="0 0 24 24"><path d="${S[n]}"/></svg>`:`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${P[n]}"/></svg>`;
const heart=on=>on?ic('heart'):`<svg class="s" aria-hidden="true" viewBox="0 0 24 24"><path d="${P.heart}"/></svg>`;

// IndexedDB for offline audio blobs & user state
const DB=new Promise((r,j)=>{const q=indexedDB.open('wave',1);q.onupgradeneeded=()=>{q.result.createObjectStore('songs',{keyPath:'id'});q.result.createObjectStore('kv')};q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
const tx=(s,m,f)=>DB.then(d=>new Promise((res,rej)=>{const t=d.transaction(s,m),r=f(t.objectStore(s));t.oncomplete=()=>res(r&&r.result);t.onerror=()=>rej(t.error)}));

let songs=[],lists=[],favs=new Set(),recents=[],view='home',sortBy='recent',libTab='all',syncing=false,syncCancel=false,syncDone=0,syncTotal=0,syncTitle='',queue=[],qi=0,cur=null,shuffle=false,rep=0,ctx=[],speed=1,sleepEnd=0,sleepMode=0,sleepTimer=null,storageTxt='',errStreak=0,installEvt=null,isStandalone=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const save=()=>tx('kv','readwrite',o=>{o.put(lists,'lists');o.put([...favs],'favs');return o.put(recents,'recents')});
const by=id=>songs.find(s=>s.id===id);
const hue=id=>195+[...String(id)].reduce((a,c)=>a+c.charCodeAt(0),0)%75;
const art=(s,cls='')=>`<div class="art ${cls}" style="background:linear-gradient(135deg,hsl(${hue(s.id)},88%,68%),hsl(${hue(s.id)+42},72%,48%))">${ic('note')}</div>`;
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2100)};
let lastFocus=null;
function closeSheet(){const sh=$('#sheet');if(!sh.classList.contains('open'))return;sh.classList.remove('open');sh.setAttribute('aria-hidden','true');$('#sheetIn').oninput=null;if(lastFocus&&lastFocus.focus)try{lastFocus.focus()}catch{};lastFocus=null}
function openSheet(){lastFocus=document.activeElement;const sh=$('#sheet');sh.classList.add('open');sh.setAttribute('aria-hidden','false');const first=$('#sheetIn button,#sheetIn input');if(first)first.focus()}
function sheet(title,items){$('#sheetIn').innerHTML=`<p>${esc(title)}</p>`+items.map((x,i)=>`<button class="sbtn" data-i="${i}"><span>${esc(x[0])}</span><small style="color:var(--mute)">${esc(x[2]||'')}</small></button>`).join('');openSheet();$('#sheet').onclick=e=>{if(e.target===$('#sheet'))return closeSheet();const b=e.target.closest('.sbtn');if(b){closeSheet();items[b.dataset.i][1]()}}}
const probeDur=blob=>new Promise(r=>{const a=new Audio(),u=URL.createObjectURL(blob);a.preload='metadata';a.onloadedmetadata=()=>{r(a.duration);URL.revokeObjectURL(u)};a.onerror=()=>{URL.revokeObjectURL(u);r(0)};a.src=u});

// Player audio element
const au=new Audio();au.preload='auto';

// Equalizer & Sound (Web Audio API)
const BANDS=[{f:60,t:'lowshelf',l:'Bass',hz:'60 Hz'},{f:230,t:'peaking',l:'Warmth',hz:'230 Hz'},{f:910,t:'peaking',l:'Mid',hz:'910 Hz'},{f:3600,t:'peaking',l:'Presence',hz:'3.6 kHz'},{f:14000,t:'highshelf',l:'Air',hz:'14 kHz'}];
const PRESETS={
  'Relax':{g:[2,2,0,-2,-1],sp:0,comp:2.5,th:-18},
  'Immersive':{g:[3,0,-1,1,3],sp:12,comp:2.5,th:-18},
  'Late night':{g:[1,1,0,-3,-2],sp:0,comp:6,th:-24},
  'Vocal focus':{g:[-2,0,3,2,0],sp:0,comp:2.5,th:-18},
  'Bass boost':{g:[6,3,0,0,0],sp:0,comp:3,th:-16},
  'Flat':{g:[0,0,0,0,0],sp:0,comp:2,th:-18}
};
let eq={preset:'Relax',gains:[2,2,0,-2,-1],spatial:0};
let ac=null,eqNodes=[],compNode=null,dryGain=null,wetGain=null,masterGain=null,eqAnim=null;

function makeImpulse(ctx){
  const len=Math.floor(ctx.sampleRate*1.35),buf=ctx.createBuffer(2,len,ctx.sampleRate);
  for(let ch=0;ch<2;ch++){const d=buf.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6)*0.45}
  return buf;
}

function initAudio(){
  if(ac){if(ac.state==='suspended')ac.resume().catch(()=>{});return}
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  try{
    ac=new AC();
    const src=ac.createMediaElementSource(au);
    let prevNode=src;
    eqNodes=BANDS.map(b=>{const f=ac.createBiquadFilter();f.type=b.t;f.frequency.value=b.f;if(b.t==='peaking')f.Q.value=1;prevNode.connect(f);prevNode=f;return f});
    compNode=ac.createDynamicsCompressor();compNode.knee.value=18;compNode.attack.value=0.01;compNode.release.value=0.2;
    prevNode.connect(compNode);
    dryGain=ac.createGain();wetGain=ac.createGain();masterGain=ac.createGain();masterGain.gain.value=1;
    const conv=ac.createConvolver();conv.buffer=makeImpulse(ac);
    compNode.connect(dryGain);dryGain.connect(masterGain);
    compNode.connect(conv);conv.connect(wetGain);wetGain.connect(masterGain);
    masterGain.connect(ac.destination);
    applyEq();
  }catch{}
}

function applyEq(){
  if(!ac)return;
  const t=ac.currentTime,tc=0.03;
  eqNodes.forEach((n,i)=>n.gain.setTargetAtTime(eq.gains[i]||0,t,tc));
  const p=PRESETS[eq.preset]||PRESETS.Relax;
  if(compNode){compNode.ratio.setTargetAtTime(p.comp||2.5,t,tc);compNode.threshold.setTargetAtTime(p.th||-18,t,tc)}
  const w=Math.max(0,Math.min(0.25,(eq.spatial||0)/100));
  if(dryGain&&wetGain){dryGain.gain.setTargetAtTime(1-w*0.35,t,tc);wetGain.gain.setTargetAtTime(w,t,tc)}
}
const saveEq=()=>tx('kv','readwrite',o=>o.put(eq,'eq'));

function openEq(){
  const box=$('#sheetIn');
  const names=[...Object.keys(PRESETS),'Custom'];
  const draw=()=>{
    box.innerHTML=`<div class="eqHead"><h3>Equalizer &amp; Sound</h3><button class="chip" id="eqReset" style="min-height:36px">Reset</button></div>
    <div class="eqPresets">${names.map(n=>`<button class="chip grad ${eq.preset===n?'on':''}" data-ep="${n}">${n}</button>`).join('')}</div>
    <div class="eqBands">${BANDS.map((b,i)=>{const v=eq.gains[i];return`<div class="eqCol"><span class="eqVal" id="ev${i}">${(v>0?'+':'')+v.toFixed(0)} dB</span><div class="eqTrack"><input type="range" min="-12" max="12" step="1" value="${v}" data-eb="${i}" aria-label="${b.l} ${b.hz}"></div><span class="eqLbl">${b.l}</span><span class="eqHz">${b.hz}</span></div>`}).join('')}</div>
    <div class="eqSpatial"><label for="eqSp">Spatial</label><input type="range" id="eqSp" min="0" max="25" step="1" value="${eq.spatial}" aria-label="Spatial reverb"><span class="eqVal" id="eqSpV">${eq.spatial}%</span></div>`;
  };
  draw();openSheet();

  const animateTo=(targetGains,targetSp)=>{
    cancelAnimationFrame(eqAnim);
    const startG=eq.gains.slice(),startS=eq.spatial,t0=performance.now(),dur=220;
    const step=now=>{
      const p=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-p,3);
      eq.gains=startG.map((g,i)=>Math.round(g+(targetGains[i]-g)*e));
      eq.spatial=Math.round(startS+(targetSp-startS)*e);
      eq.gains.forEach((v,i)=>{const sl=box.querySelector(`[data-eb="${i}"]`),lb=$(`#ev${i}`);if(sl)sl.value=v;if(lb)lb.textContent=(v>0?'+':'')+v+' dB'});
      const sp=$('#eqSp'),spv=$('#eqSpV');if(sp)sp.value=eq.spatial;if(spv)spv.textContent=eq.spatial+'%';
      applyEq();
      if(p<1)eqAnim=requestAnimationFrame(step);
      else{eq.gains=targetGains.slice();eq.spatial=targetSp;applyEq();saveEq();ui()}
    };
    eqAnim=requestAnimationFrame(step);
  };

  box.oninput=e=>{
    initAudio();
    const b=e.target.dataset.eb;
    if(b!==undefined){
      const i=+b,v=+e.target.value;
      eq.gains[i]=v;eq.preset='Custom';
      $(`#ev${i}`).textContent=(v>0?'+':'')+v+' dB';
      box.querySelectorAll('[data-ep]').forEach(c=>c.classList.toggle('on',c.dataset.ep==='Custom'));
      applyEq();saveEq();ui();
    }else if(e.target.id==='eqSp'){
      eq.spatial=+e.target.value;eq.preset='Custom';
      $('#eqSpV').textContent=eq.spatial+'%';
      box.querySelectorAll('[data-ep]').forEach(c=>c.classList.toggle('on',c.dataset.ep==='Custom'));
      applyEq();saveEq();ui();
    }
  };

  $('#sheet').onclick=e=>{
    if(e.target===$('#sheet'))return closeSheet();
    if(e.target.closest('#eqReset')){initAudio();eq.preset='Flat';box.querySelectorAll('[data-ep]').forEach(c=>c.classList.toggle('on',c.dataset.ep==='Flat'));animateTo([0,0,0,0,0],0);return}
    const ep=e.target.closest('[data-ep]');
    if(ep){const name=ep.dataset.ep;if(name==='Custom')return;initAudio();eq.preset=name;box.querySelectorAll('[data-ep]').forEach(c=>c.classList.toggle('on',c.dataset.ep===name));const p=PRESETS[name];animateTo(p.g,p.sp)}
  };
}

// Auto-load folder catalog (shows & plays download/ songs immediately, caches to IndexedDB on play or via Save offline)
async function loadCatalog(){
  try{
    const res=await fetch('catalog.json');if(!res.ok)return;
    const cat=await res.json();let changed=false;
    for(let i=0;i<cat.length;i++){
      const c=cat[i];
      let ex=by(c.id);
      if(!ex)songs.push({id:c.id,title:c.title,artist:c.artist,dur:0,url:c.url,blob:null,added:i});
      else if(!ex.url)ex.url=c.url;
      let pl=lists.find(l=>l.name===c.playlist);
      if(!pl){pl={id:'pl-'+c.playlist.toLowerCase().replace(/\W+/g,'-'),name:c.playlist,ids:[]};lists.push(pl);changed=true}
      if(!pl.ids.includes(c.id)){pl.ids.push(c.id);changed=true}
    }
    if(changed)save();
    render(true);
  }catch{}
}

async function cacheSong(s){
  if(s.blob||!s.url)return s;
  const r=await fetch(s.url,{cache:'no-store'});if(!r.ok)throw 0;
  const raw=await r.blob(),blob=raw.type&&raw.type.startsWith('audio/')?raw:new Blob([raw],{type:'audio/mpeg'}),dur=await probeDur(blob);
  s.blob=blob;s.dur=dur||s.dur;s.added=Date.now();
  await tx('songs','readwrite',o=>o.put({id:s.id,title:s.title,artist:s.artist,dur:s.dur,url:s.url,blob:s.blob,added:s.added}));
  return s;
}

function updateSyncUI(){
  const btn=$('#syncBtn');if(btn)btn.innerHTML=syncing?`<span class="spin" style="display:inline-flex">${ic('spin')}</span> Saving ${syncDone}/${syncTotal}`:`${ic('off')} Save offline`;
  const fill=$('#syncFill'),txt=$('#syncTxt');
  if(fill)fill.style.width=(syncTotal?Math.round(syncDone/syncTotal*100):0)+'%';
  if(txt)txt.textContent=`Saving offline ${syncDone}/${syncTotal} · ${syncTitle}`;
}

async function saveSongsOffline(todo){
  if(syncing)return;
  if(!todo.length)return toast('Already saved offline');
  syncing=true;syncCancel=false;syncDone=0;syncTotal=todo.length;syncTitle=todo[0].title;
  let saved=0,quotaHit=false;render(true);
  for(const s of todo){
    if(syncCancel)break;
    syncDone++;syncTitle=s.title;updateSyncUI();
    try{await cacheSong(s);saved++}
    catch(e){if(e&&e.name==='QuotaExceededError'){quotaHit=true;break}}
  }
  const stopped=syncCancel;syncing=false;syncCancel=false;syncDone=0;syncTotal=0;syncTitle='';
  updateStorage();
  toast(quotaHit?`Storage full (${saved} saved)`:stopped?`Stopped (${saved} saved offline)`:saved?`Saved ${saved}/${todo.length} songs offline`:'Offline save failed (check connection)');
  render(true);
}
const saveAllOffline=()=>saveSongsOffline(songs.filter(s=>!s.blob&&s.url));
async function clearOfflineCache(){
  if(syncing)return toast('Stop saving first');
  if(!confirm('Clear all offline cached songs from this device?'))return;
  await tx('songs','readwrite',o=>o.clear());
  songs.forEach(s=>{if(s.url)s.blob=null});
  songs=songs.filter(s=>s.url);
  updateStorage();toast('Offline storage cleared');render(true);
}

// Import local audio files
$('#pick').onchange=async e=>{let n=0;for(const f of e.target.files){const id=crypto.randomUUID();let name=f.name.replace(/\.[^.]+$/,'').replace(/_/g,' '),artist='Unknown artist';const m=name.split(' - ');if(m.length>1){artist=m[0].trim();name=m.slice(1).join(' - ').trim()}
const dur=await probeDur(f),s={id,title:name,artist,dur,blob:f,added:Date.now()};await tx('songs','readwrite',o=>o.put(s));songs.push(s);n++}
e.target.value='';updateStorage();toast(n+' song'+(n>1?'s':'')+' saved offline');render()};

// Playback controls
function playList(ids,i){queue=ids.slice();qi=i;load(true)}
function load(go){
  initAudio();
  const s=by(queue[qi]);if(!s)return;
  cur=s;
  if(!recents.includes(s.id)||recents[0]!==s.id){recents=[s.id,...recents.filter(x=>x!==s.id)].slice(0,24);save()}
  const oldSrc=au.src;
  try{au.pause()}catch{}
  au.oncanplay=null;
  if(s.blob){
    const b=s.blob.type&&s.blob.type.startsWith('audio/')?s.blob:new Blob([s.blob],{type:'audio/mpeg'});
    au.src=URL.createObjectURL(b);
    au.load();
  }else if(s.url){
    au.src=s.url;
  }else return toast('Song unavailable offline');
  if(oldSrc&&oldSrc.startsWith('blob:'))setTimeout(()=>URL.revokeObjectURL(oldSrc),1500);
  au.playbackRate=speed;
  if(go){
    const tryPlay=()=>au.play().catch(err=>{
      if(err&&err.name==='AbortError')return;
      if(err&&err.name==='NotAllowedError')return toast('Tap play to start');
      if(au.readyState<2){au.oncanplay=()=>{au.oncanplay=null;au.play().catch(()=>{})};return}
      toast(s.blob?'Audio error — tap play again':'Not cached offline — check connection');
    });
    tryPlay();
  }
  try{meta()}catch{}
  ui();render(true);
}
function next(auto){
  if(!queue.length)return;
  if(auto&&sleepMode==='end'){sleepMode=0;updateSleepBtn();au.pause();return toast('Sleep timer ended')}
  if(auto&&rep===2){au.currentTime=0;au.play().catch(()=>{});return}
  if(queue.length===1&&songs.length>1){const all=sortedIds(),idx=all.indexOf(queue[0]);queue=all;qi=idx>=0?idx:0}
  if(shuffle&&queue.length>1){let n;do n=Math.floor(Math.random()*queue.length);while(n===qi);qi=n}
  else if(qi+1<queue.length)qi++;
  else if(rep===1||!auto||auto)qi=0;
  load(true);
}
function prev(){if(!queue.length)return;if(au.currentTime>3){au.currentTime=0;return}if(queue.length===1&&songs.length>1){const all=sortedIds(),idx=all.indexOf(queue[0]);queue=all;qi=idx>=0?idx:0}qi=(qi-1+queue.length)%queue.length;load(true)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ac&&ac.state==='suspended')ac.resume().catch(()=>{})});
au.onended=()=>next(true);au.onplay=au.onpause=()=>ui();
au.onwaiting=()=>{if(cur&&!cur.blob)toast('Buffering...')};
au.onplaying=()=>{errStreak=0;ui()};
au.onerror=()=>{
  if(!queue.length)return;
  errStreak++;
  if(errStreak<3&&queue.length>1){toast('Skipping unavailable track');next(true)}
  else{errStreak=0;toast('Playback failed — check offline cache');ui()}
};
au.onloadedmetadata=()=>{if(cur&&!cur.dur&&isFinite(au.duration)){cur.dur=au.duration;render(true)}};
au.ontimeupdate=()=>{const p=au.duration?au.currentTime/au.duration*100:0;$('#mBar').style.width=p+'%';if(!seeking)$('#seek').value=p;$('#cur').textContent=fmt(au.currentTime);$('#dur').textContent=fmt(au.duration);
if('mediaSession' in navigator&&isFinite(au.duration)&&au.duration>0)try{navigator.mediaSession.setPositionState({duration:au.duration,playbackRate:au.playbackRate,position:Math.min(au.currentTime,au.duration)})}catch{}};
let seeking=false;const sk=$('#seek');sk.oninput=()=>{seeking=true;$('#cur').textContent=fmt(sk.value/100*au.duration)};sk.onchange=()=>{au.currentTime=sk.value/100*au.duration;seeking=false};
const toggle=()=>{initAudio();au.paused?au.play().catch(()=>{}):au.pause()};

function ui(){
  if(!cur)return;$('#mini').classList.add('show');const pl=!au.paused;
  $('#full').classList.toggle('playing',pl);
  for(const[k,v]of[['mT',cur.title],['mA',cur.artist],['fT',cur.title],['fA',cur.artist]])$('#'+k).textContent=v;
  const bg=`linear-gradient(135deg,hsl(${hue(cur.id)},88%,68%),hsl(${hue(cur.id)+42},72%,48%))`;
  $('#mArt').style.background=bg;$('#fArt').style.background=bg;
  $('#mArt').innerHTML=$('#fArt').innerHTML=ic('note');
  $('#full').style.setProperty('--c1',`hsl(${hue(cur.id)},55%,28%)`);
  $('#mPlay').innerHTML=$('#fPlay').innerHTML=ic(pl?'pause':'play');
  for(const b of['#mFav','#fFav']){$(b).innerHTML=heart(favs.has(cur.id));$(b).classList.toggle('on',favs.has(cur.id))}
  $('#shuf').classList.toggle('on',shuffle);$('#rep').classList.toggle('on',rep>0);$('#rep').style.opacity=rep===2?.65:1;
  $('#spdBtn').textContent=speed+'× Speed';$('#spdBtn').classList.toggle('on',speed!==1);
  $('#eqBtn').textContent=eq.preset==='Flat'?'Equalizer':eq.preset;$('#eqBtn').classList.toggle('on',eq.preset!=='Flat');
  $('#muteBtn').innerHTML=ic(au.muted||au.volume===0?'mute':'vol');
  if('mediaSession' in navigator)try{navigator.mediaSession.playbackState=pl?'playing':'paused'}catch{}
}
function meta(){if(!('mediaSession' in navigator))return;navigator.mediaSession.metadata=new MediaMetadata({title:cur.title,artist:cur.artist,album:'Wave Music',artwork:[{src:'icon-512.png',sizes:'512x512',type:'image/png'}]});
const h={play:()=>au.play().catch(()=>{}),pause:()=>au.pause(),nexttrack:()=>next(false),previoustrack:()=>prev(),seekto:e=>{if(isFinite(e.seekTime))au.currentTime=e.seekTime}};for(const k in h)try{navigator.mediaSession.setActionHandler(k,h[k])}catch{}}

// Queue drawer & menus
function openQueue(){
  if(!queue.length)return toast('Queue is empty');
  const box=$('#sheetIn');
  const renderQ=()=>{box.innerHTML=`<p>Queue · ${queue.length} songs</p>`+queue.map((id,i)=>{const s=by(id);if(!s)return'';return`<div class="qRow ${i===qi?'now':''}" data-qi="${i}"><div class="t" data-play="${i}"><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></div>${i>0?`<button class="ib" data-mv="-1" aria-label="Move up">${ic('up')}</button>`:''}${i<queue.length-1?`<button class="ib" data-mv="1" aria-label="Move down">${ic('down')}</button>`:''}<button class="ib" data-rm="${i}" aria-label="Remove">×</button></div>`}).join('')+`<button class="sbtn" id="clrQ" style="color:var(--sky);margin-top:6px">Clear upcoming queue</button>`};
  renderQ();openSheet();
  $('#sheet').onclick=e=>{
    if(e.target===$('#sheet'))return closeSheet();
    if(e.target.closest('#clrQ')){queue=cur?[cur.id]:[];qi=0;renderQ();return toast('Cleared upcoming')}
    const p=e.target.closest('[data-play]');if(p){qi=+p.dataset.play;load(true);return renderQ()}
    const row=e.target.closest('.qRow');if(!row)return;const idx=+row.dataset.qi;
    const mv=e.target.closest('[data-mv]');if(mv){const d=+mv.dataset.mv,ni=idx+d;[queue[idx],queue[ni]]=[queue[ni],queue[idx]];if(qi===idx)qi=ni;else if(qi===ni)qi=idx;return renderQ()}
    const rm=e.target.closest('[data-rm]');if(rm){queue.splice(idx,1);if(idx<qi)qi--;if(qi>=queue.length)qi=Math.max(0,queue.length-1);return renderQ()}
  };
}

async function downloadSong(id){
  const s=by(id);if(!s)return;
  toast('Preparing download...');
  try{
    if(!s.blob&&s.url)await cacheSong(s);
    if(!s.blob)return toast('No audio file available');
    const a=document.createElement('a'),u=URL.createObjectURL(s.blob);
    a.href=u;a.download=`${s.title} - ${s.artist}`.replace(/[\\/:*?"<>|]/g,'_')+'.mp3';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(u),4000);
    toast('Saved to Downloads');render(true);
  }catch{toast('Download failed')}
}

function fav(id){favs.has(id)?favs.delete(id):favs.add(id);save();ui();render(true)}
function songMenu(id){const s=by(id);const items=[[favs.has(id)?'Remove from liked':'Add to liked',()=>fav(id)],['Download MP3 to device',()=>downloadSong(id)],['Play next',()=>{queue.splice(qi+1,0,id);toast('Plays next')}],['Add to queue',()=>{queue.push(id);toast('Added to queue')}],
['Add to playlist',()=>sheet('Add to playlist',[...lists.map(l=>[l.name,()=>{if(!l.ids.includes(id))l.ids.push(id);save();toast('Added to '+l.name)}]),['+ New playlist',()=>newList(id)]])]];
const pl=view.startsWith('pl:')&&lists.find(l=>l.id===view.slice(3));if(pl)items.push(['Remove from playlist',()=>{pl.ids=pl.ids.filter(x=>x!==id);save();render(true)}]);
if(s.blob)items.push(['Remove offline copy',async()=>{await tx('songs','readwrite',o=>o.delete(id));if(s.url){s.blob=null}else{songs=songs.filter(x=>x.id!==id);lists.forEach(l=>l.ids=l.ids.filter(x=>x!==id));favs.delete(id)}save();updateStorage();render(true);toast('Removed offline copy')}]);
sheet(s.title,items)}
function newList(addId){const name=prompt('Playlist name');if(!name)return;const l={id:crypto.randomUUID(),name:name.trim(),ids:addId?[addId]:[]};lists.push(l);save();toast('Created '+l.name);render(true)}

// Sleep timer & speed
function cycleSpeed(){const sp=[0.75,1,1.25,1.5];speed=sp[(sp.indexOf(speed)+1)%sp.length];au.playbackRate=speed;ui();toast('Speed '+speed+'×')}
function openSleep(){sheet('Sleep timer',[['Off',()=>{sleepMode=0;clearInterval(sleepTimer);updateSleepBtn();toast('Sleep timer off')}],['15 minutes',()=>setSleep(15)],['30 minutes',()=>setSleep(30)],['45 minutes',()=>setSleep(45)],['End of track',()=>{sleepMode='end';clearInterval(sleepTimer);updateSleepBtn();toast('Stops after track')}]])}
function setSleep(m){sleepMode=1;sleepEnd=Date.now()+m*60000;clearInterval(sleepTimer);sleepTimer=setInterval(()=>{const left=sleepEnd-Date.now();if(left<=0){clearInterval(sleepTimer);sleepMode=0;au.pause();toast('Sleep timer ended')}updateSleepBtn()},1000);updateSleepBtn();toast(`Sleep in ${m}m`)}
function updateSleepBtn(){const b=$('#slpBtn');if(!sleepMode){b.textContent='Sleep';b.classList.remove('on')}else if(sleepMode==='end'){b.textContent='End of track';b.classList.add('on')}else{const m=Math.max(1,Math.ceil((sleepEnd-Date.now())/60000));b.textContent=m+'m';b.classList.add('on')}}
async function updateStorage(){if(navigator.storage&&navigator.storage.estimate){try{const e=await navigator.storage.estimate();storageTxt=Math.round((e.usage||0)/1048576)+' MB offline'}catch{}}}

// Views
const sortedIds=()=>{const a=songs.slice();if(sortBy==='az')a.sort((x,y)=>x.title.localeCompare(y.title));else if(sortBy==='artist')a.sort((x,y)=>x.artist.localeCompare(y.artist)||x.title.localeCompare(y.title));else if(sortBy==='dur')a.sort((x,y)=>y.dur-x.dur);else a.sort((x,y)=>y.added-x.added);return a.map(s=>s.id)};
const rows=ids=>{ctx=ids;return ids.map((id,i)=>{const s=by(id);return s?`<div class="row ${cur&&cur.id===id?'now':''}" role="button" tabindex="0" data-i="${i}">${art(s)}<div class="t"><b>${esc(s.title)}</b><small>${s.blob?'<span class="offDot" title="Saved offline"></span>':''}${esc(s.artist)}</small></div><span class="dur">${fmt(s.dur)}</span><button class="ib dl" data-id="${id}" aria-label="Download ${esc(s.title)}">${ic('off')}</button><button class="ib more" data-id="${id}" aria-label="More options for ${esc(s.title)}">${ic('more')}</button></div>`:''}).join('')};
const tile=(label,cover,go)=>`<button class="tile" data-go="${go}">${cover}<span>${esc(label)}</span></button>`;
const likedCover=`<div class="art" style="background:var(--grad);color:var(--ink)">${ic('heart')}</div>`;
const listCover=l=>l.ids[0]&&by(l.ids[0])?art(by(l.ids[0])):`<div class="art" style="background:var(--panel2)">${ic('note')}</div>`;
const syncBtn=()=>`<button class="pill alt" id="syncBtn" ${syncing?'disabled':''}>${syncing?`<span class="spin" style="display:inline-flex">${ic('spin')}</span> Saving ${syncDone}/${syncTotal}`:`${ic('off')} Save offline`}</button>`;
const syncBanner=()=>syncing?`<div class="syncCard" role="status" aria-live="polite"><div class="syncTop"><span><span class="spin" style="display:inline-flex;color:var(--sky)">${ic('spin')}</span><b id="syncTxt">Saving offline ${syncDone}/${syncTotal} · ${esc(syncTitle)}</b></span><button class="chip" id="syncStop" style="min-height:36px;padding:0 12px">Stop</button></div><div class="syncTrack"><div class="syncFill" id="syncFill" style="width:${syncTotal?Math.round(syncDone/syncTotal*100):0}%"></div></div></div>`:'';
const eqTopBtn=()=>`<button class="pill alt" id="eqTop">${ic('eq')} EQ</button>`;
const installBtn=()=>isStandalone?'':`<button class="pill" id="installBtn">${ic('off')} Install app</button>`;
const addBtn=`<div class="acts">${installBtn()}${eqTopBtn()}${syncBtn()}<button class="pill alt" onclick="$('#pick').click()">${ic('plus')} Add</button></div>`;

function render(keep){
  const m=$('#main'),y=m.scrollTop,all=sortedIds(),offCount=songs.filter(s=>s.blob).length;let h='';
  if(view==='home'){
    const g=new Date().getHours();
    h=`<div class="top"><div><h1>${g<12?'Good morning':g<18?'Good afternoon':'Good evening'}</h1><small style="color:var(--mute)">${songs.length} songs · ${offCount} offline${storageTxt?' · '+storageTxt:''}</small></div>${addBtn}</div>${syncBanner()}`;
    if(!songs.length){h+=`<div class="empty"><p>Loading folder catalog or add your own audio files.</p>${addBtn}</div>`}
    else{
      h+=`<div class="tiles">${tile('Liked songs',likedCover,'liked')}${lists.map(l=>tile(l.name,listCover(l),'pl:'+l.id)).join('')}</div>`;
      const rec=recents.filter(by).slice(0,8);
      if(rec.length){h+=`<h2>Jump back in</h2><div class="cards">${rec.map(id=>{const s=by(id);return`<button class="card" data-playone="${s.id}">${art(s)}<div><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></div></button>`}).join('')}</div>`}
      h+=`<h2>Your mixes</h2><div class="cards">${lists.map(l=>{const first=by(l.ids[0]);return`<button class="card" data-go="pl:${l.id}">${first?art(first):`<div class="art" style="background:var(--panel2)">${ic('note')}</div>`}<div><b>${esc(l.name)}</b><small>${l.ids.filter(by).length} songs</small></div></button>`}).join('')}</div>`;
      h+=`<h2>All tracks</h2>`+rows(all.slice(0,40))+(all.length>40?`<button class="pill alt" style="margin-top:14px" data-go="lib">View all ${all.length} songs</button>`:'');
    }
  }else if(view==='search'){
    h=`<h1>Search</h1><div class="searchWrap">${ic('search')}<input type="search" id="q" placeholder="Songs, artists, or playlists" autocomplete="off"></div><div id="res"></div>`;
  }else if(view==='lib'){
    h=`<div class="top"><h1>Your library</h1><div class="acts">${syncBtn()}${songs.some(s=>s.blob)?'<button class="pill alt" id="clrOff">Clear cache</button>':''}<button class="pill" id="nl">${ic('plus')} Playlist</button></div></div>${syncBanner()}`;
    h+=`<div class="chips">${[['all','All songs'],['pl','Playlists'],['liked','Liked']].map(([k,l])=>`<button class="chip ${libTab===k?'on':''}" aria-pressed="${libTab===k}" data-lt="${k}">${l}</button>`).join('')}</div>`;
    if(libTab==='pl'){
      h+=`<div class="cards">${tile('Liked songs',likedCover,'liked')}${lists.map(l=>`<button class="card" data-go="pl:${l.id}">${listCover(l)}<div><b>${esc(l.name)}</b><small>${l.ids.filter(by).length} songs</small></div></button>`).join('')}</div>`;
    }else if(libTab==='liked'){
      const ids=[...favs].filter(by);h+=ids.length?rows(ids):'<div class="empty">No liked songs yet. Tap the heart on any song.</div>';
    }else{
      h+=`<div class="chips" style="margin-top:0">${[['recent','Recent'],['az','A–Z'],['artist','Artist'],['dur','Duration']].map(([k,lbl])=>`<button class="chip ${sortBy===k?'on':''}" aria-pressed="${sortBy===k}" data-sort="${k}">${lbl}</button>`).join('')}</div>`;
      h+=songs.length?rows(all):`<div class="empty">No songs yet.</div>`;
    }
  }else{
    const liked=view==='liked',l=lists.find(x=>x.id===view.slice(3)),ids=(liked?[...favs]:l?l.ids:[]).filter(by);
    const totalDur=ids.reduce((a,id)=>a+(by(id)?.dur||0),0),mins=Math.round(totalDur/60);
    h=`<button class="ib" id="back" aria-label="Back" style="margin:-8px 0 8px -8px">${ic('prev',1)}</button>`;
    h+=`<div class="hero"><div class="heroTop">${liked?likedCover:(l?listCover(l):likedCover)}<div class="heroMeta"><h1>${liked?'Liked songs':esc(l?l.name:'')}</h1><p>${ids.length} songs${mins?' · '+mins+' min':''}</p></div></div>`;
    h+=`<div class="heroActs">${ids.length?`<button class="pill" id="pAll">${ic('play',1)} Play</button><button class="pill alt" id="sAll">${ic('shuf')} Shuffle</button><button class="pill alt" id="savePl">${ic('off')} Save offline</button>`:''}${l?`<button class="pill alt" id="renPl">Rename</button><button class="pill alt" id="delPl">Delete</button>`:''}</div></div>`;
    h+=ids.length?rows(ids):'<div class="empty">Nothing here yet. Use the ⋯ menu on any song to add it.</div>';
  }
  m.innerHTML=h;m.scrollTop=keep?y:0;
  if(view==='search'){
    const q=$('#q'),cats=`<h2>Browse folders</h2><div class="cats">${lists.map((l,i)=>`<button class="cat" data-go="pl:${l.id}" style="background:linear-gradient(135deg,hsl(${195+i*20},88%,70%),hsl(${235+i*20},75%,58%))">${esc(l.name)}</button>`).join('')}</div>`;
    const go=()=>{const t=q.value.toLowerCase().trim();$('#res').innerHTML=t?rows(songs.filter(s=>(s.title+' '+s.artist).toLowerCase().includes(t)).map(s=>s.id))||'<div class="empty">No matches</div>':cats};
    q.oninput=go;go();
  }
  $('#nav').innerHTML=`<div class="brand"><i>${ic('play',1)}</i><span>Wave Music</span></div>`+[['home','Home',ic('home',1)],['search','Search',ic('search')],['lib','Library',ic('lib')]].map(([k,l,i])=>{const on=view===k||(k==='lib'&&/^(liked|pl:)/.test(view));return`<button data-v="${k}" class="${on?'on':''}" ${on?'aria-current="page"':''} aria-label="${l}">${i}<span>${l}</span></button>`}).join('');
}

$('#main').onclick=e=>{
  if(e.target.closest('#installBtn'))return promptInstall();
  if(e.target.closest('#syncStop')){syncCancel=true;return toast('Stopping after current song...')}
  if(e.target.closest('#syncBtn'))return saveAllOffline();
  if(e.target.closest('#clrOff'))return clearOfflineCache();
  if(e.target.closest('#savePl'))return saveSongsOffline(ctx.map(by).filter(s=>s&&!s.blob&&s.url));
  if(e.target.closest('#eqTop'))return openEq();
  const so=e.target.closest('[data-sort]');if(so){sortBy=so.dataset.sort;return render(true)}
  const lt=e.target.closest('[data-lt]');if(lt){libTab=lt.dataset.lt;return render(true)}
  const po=e.target.closest('[data-playone]');if(po){const id=po.dataset.playone,all=sortedIds(),idx=all.indexOf(id);return playList(all,idx>=0?idx:0)}
  const dl=e.target.closest('.dl');if(dl)return downloadSong(dl.dataset.id);
  const mo=e.target.closest('.more');if(mo)return songMenu(mo.dataset.id);
  const r=e.target.closest('.row');if(r)return playList(ctx,+r.dataset.i);
  const g=e.target.closest('[data-go]');if(g){view=g.dataset.go;return render()}
  if(e.target.closest('#back')){view='lib';render()}
  else if(e.target.closest('#nl'))newList();
  else if(e.target.closest('#pAll')){shuffle=false;playList(ctx,0)}
  else if(e.target.closest('#sAll')){shuffle=true;playList(ctx,Math.floor(Math.random()*ctx.length))}
  else if(e.target.closest('#renPl')){const l=lists.find(x=>x.id===view.slice(3));const n=prompt('New name',l?.name);if(n&&l){l.name=n.trim();save();render(true)}}
  else if(e.target.closest('#delPl')&&confirm('Delete this playlist?')){lists=lists.filter(l=>l.id!==view.slice(3));save();view='lib';render()}
};
$('#nav').onclick=e=>{const b=e.target.closest('button');if(b){view=b.dataset.v;render()}};
const openFull=()=>{const f=$('#full');f.classList.add('open');f.setAttribute('aria-hidden','false');$('#close').focus()};
const closeFull=()=>{const f=$('#full');f.classList.remove('open');f.setAttribute('aria-hidden','true');$('#miniOpen').focus()};
$('#miniOpen').onclick=openFull;$('#miniOpen').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openFull()}};
$('#close').onclick=closeFull;
$('#main').onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('row')){e.preventDefault();playList(ctx,+e.target.dataset.i)}};
$('#mPlay').onclick=$('#fPlay').onclick=toggle;$('#next').onclick=()=>next();$('#prev').onclick=prev;
$('#mFav').onclick=$('#fFav').onclick=()=>cur&&fav(cur.id);$('#fDl').onclick=()=>cur&&downloadSong(cur.id);$('#fMore').onclick=()=>cur&&songMenu(cur.id);
$('#mQueue').onclick=$('#fQueue').onclick=openQueue;$('#mEq').onclick=$('#eqBtn').onclick=openEq;
$('#spdBtn').onclick=cycleSpeed;$('#slpBtn').onclick=openSleep;
$('#vol').oninput=e=>{au.volume=+e.target.value;au.muted=au.volume===0;ui()};
$('#muteBtn').onclick=()=>{au.muted=!au.muted;ui()};
$('#shuf').onclick=()=>{shuffle=!shuffle;ui()};$('#rep').onclick=()=>{rep=(rep+1)%3;ui();toast(['Repeat off','Repeat all','Repeat one'][rep])};
$('#close').innerHTML=ic('down');$('#fMore').innerHTML=ic('more');$('#fDl').innerHTML=ic('off');$('#shuf').innerHTML=ic('shuf');$('#rep').innerHTML=ic('rep');$('#prev').innerHTML=ic('prev');$('#next').innerHTML=ic('next');$('#fPlay').innerHTML=ic('play');
$('#mQueue').innerHTML=$('#fQueue').innerHTML=ic('queue');$('#mEq').innerHTML=ic('eq');$('#muteBtn').innerHTML=ic('vol');
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($('#sheet').classList.contains('open'))return closeSheet();if($('#full').classList.contains('open'))return closeFull()}if(e.target.tagName==='INPUT'&&e.target.type!=='range')return;if(e.code==='Space'){if(e.target.closest('button,[role=button]'))return;e.preventDefault();toggle()}else if(e.code==='ArrowRight')next();else if(e.code==='ArrowLeft')prev();else if(e.key==='q'||e.key==='Q')openQueue();else if((e.key==='l'||e.key==='L')&&cur)fav(cur.id);else if(e.key==='m'||e.key==='M'){au.muted=!au.muted;ui()}});

async function promptInstall(){
  if(installEvt){installEvt.prompt();const r=await installEvt.userChoice;if(r.outcome==='accepted'){installEvt=null;isStandalone=true;toast('Wave Music installed');render(true)}return}
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent);
  sheet('Install Wave Music',ios?[['1. Tap Share in Safari',()=>{}],['2. Tap "Add to Home Screen"',()=>{}],['Got it',()=>{}]]:[['Open browser menu (⋮) → "Install app"',()=>{}],['Requires HTTPS or localhost',()=>{}],['Got it',()=>{}]]);
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;render(true)});
window.addEventListener('appinstalled',()=>{installEvt=null;isStandalone=true;toast('Wave Music installed');render(true)});

(async()=>{
  try{
    songs=await tx('songs','readonly',o=>o.getAll());
    lists=(await tx('kv','readonly',o=>o.get('lists')))||[];
    favs=new Set((await tx('kv','readonly',o=>o.get('favs')))||[]);
    recents=(await tx('kv','readonly',o=>o.get('recents')))||[];
    const savedEq=await tx('kv','readonly',o=>o.get('eq'));
    if(savedEq&&Array.isArray(savedEq.gains))eq=savedEq;
  }catch{toast('Storage unavailable')}
  updateStorage();render();await loadCatalog();
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
})();
