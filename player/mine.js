// ---- your own playlists, handed over by the helper. Opened as a plain file, the page keeps its made-up tracks
const served=location.protocol==="http:"&&/^\/[\w-]{20,}\/$/.test(location.pathname),CODES={missing:LEFTOUT.missing,streaming:LEFTOUT.streaming,no_grid:"No beat grid",no_key:"No key",cue_off:"Cue C isn’t on a beat of the grid",no_drums:"No steady drums to line the grid up with",drums_off:"The drums don’t fall on the grid that cue C is on",slides:"The grid slides off the beat",jumps:"The grid jumps to another part of the beat"};
let REAL=null,LISTS=null,loading=null,turnOf=0,second=null;const HEARD={},COUNT={waits:0,failed:0};
const ask=async p=>{const r=await fetch(p);if(!r.ok)throw Error(r.status);return r};
// One track's sound, as Chrome decodes it: left and right at the player's own rate
async function decoded(k){const raw=await(await ask("audio/"+k)).arrayBuffer(),b=await new OfflineAudioContext(2,1,SR).decodeAudioData(raw);const l=b.getChannelData(0);return[l,b.numberOfChannels>1?b.getChannelData(1):l.slice()]}
async function hear(t){
  if(!HEARD[t.k]||HEARD[t.k].unsure&&t.heard||t.heard?.more&&!HEARD[t.k].fixes){let pcm;try{pcm=await decoded(t.k)}catch(e){return HEARD[t.k]={skip:"Chrome couldn’t play the file"}}
    try{HEARD[t.k]=await work({listen:t,pcm,sr:SR},pcm.map(x=>x.buffer))}catch(e){return{skip:"Something went wrong while listening"}}}
  return HEARD[t.k]}
async function pickList(n){
  if(P.run)P.pause();waiting=null;if(PLAY.played_s)tell();const me=++turnOf,done=()=>me!==turnOf;second?.quit.abort();study?.quit.abort();second=study=null;loading={name:LISTS[n].name,at:0,of:0,now:"",ok:0};show("playlists");
  await saving;let got;try{got=await(await ask("playlist/"+n)).json()}catch(e){if(!done()){loading=null;lost()}return}
  const seen=new Set(),all=got.tracks.filter(t=>!seen.has(t.k)&&seen.add(t.k)).map(fromExport),try_=all.filter(t=>!t.skip),ok=[];
  for(const[i,t]of try_.entries()){if(done())return;loading={...loading,at:i,of:try_.length,now:t.name,ok:ok.length};if(page==="playlists")show("playlists");Object.assign(t,await hear(t));if(!t.skip)ok.push(t)}
  if(done())return;loading=null;const left=all.filter(t=>t.skip);
  REAL={all,finder:got.finder,keeps:got.keeps,sends:got.sends,last:got.last,locks:got.knows_locks,name:got.name.replace(/</g,"‹").replace(/>/g,"›"),tracks:ok,left,gone:got.gone,listed:all.length+got.gone};document.body.classList.add("real");P.pause();waiting=null;second=study=null;
  choices=new Choices(keep);saveFailed=false;recall(all);gather();
  draft={genre:genresOf(ok),keys:"close",kinds:["swap","filter","cut","blend"],pace:"normal",tracks:ALL};tell();show("settings");$("#sheett").focus();if(got.finder)hearAgain(REAL,done).then(()=>{if(!done())return studyAll(REAL,done)})}
// ---- tracks whose grid seems to slide. Our beat finder, in the helper, hears those too, while you set up or play the rest.
// It works in the background and leaves the grid alone. It waits while music plays, and while the set's own next track is being made.
// Pressing play calls off the track it's on. That one is heard again once the music has been paused for a moment
const REST=2000,playing=()=>waiting!==null||busy||!!P.run,hushed=()=>{for(const s of[second,study])s?.quit.abort()};let lastOn=-REST;
const LATER=Error("later"),calmed=over=>({wait:async()=>{for(;;){if(over())throw Error("over");if(playing())lastOn=performance.now();else if(performance.now()-lastOn>=REST)return;await new Promise(r=>setTimeout(r,250))}},step:()=>{if(over())throw Error("over");if(playing()){lastOn=performance.now();throw LATER}}});
const finder=async(t,pcm,me)=>{const r=await fetch("hear/"+t.k,{method:"POST",body:mono(pcm),signal:me.quit.signal});if(!r.ok)throw Error(r.status);return r.json()};
const mono=pcm=>{const y=new Int16Array(pcm[0].length);for(let i=0;i<y.length;i++)y[i]=Math.max(-32768,Math.min(32767,(pcm[0][i]+pcm[1][i])*8192));return y}; // at half level, so nothing is cut off
async function hearAgain(real,done){
  const list=real.left.filter(t=>t.unsure);if(!list.length)return;const me=second={of:list.length,at:0,ok:0,bad:0,on:true,quit:new AbortController()},over=()=>done()||second!==me,calm=calmed(over); // asked before each heavy step, as the music can start in between
  redraw();
  for(let i=0;i<list.length;i++){const t=list[i];
    let v;try{await calm.wait();me.quit=new AbortController();const pcm=await decoded(t.k);calm.step();const heard=t.heard?.more?t.heard:t.heard=await finder(t,pcm,me);calm.step();v=await work({listen:{...t,skip:null,heard},pcm,sr:SR},pcm.map(x=>x.buffer));me.bad=0}
    catch(e){if(over())return;if(e===LATER||me.quit.signal.aborted){i--;continue}t.note="Our beat finder couldn’t listen to it";if(++me.bad>1){me.on=false;me.failed=true;return redraw()}me.at++;redraw();continue} // one bad file is passed over. Two in a row, and it has stopped
    if(over())break;HEARD[t.k]=v;Object.assign(t,{unsure:false,note:null,...v});me.at++;gather();
    if(!t.skip){me.ok++;const all=genresOf(real.tracks).every(g=>draft?.genre.includes(g));if(real.on)t.late=true;if(draft&&all&&!draft.genre.includes(t.genre))draft.genre.push(t.genre);real.left=real.left.filter(x=>x!==t);real.tracks.push(t)}redraw()}
  if(over())return;me.on=false;redraw();tell()}
// ---- what to suggest. The beat finder hears every track it can read, also ones that can't be mixed, after the ones above
let study=null,saving=Promise.resolve(),saveFailed=false;
async function studyAll(real,done){
  const list=real.all.filter(t=>t.can&&!t.fixes);if(!list.length)return;const me=study={of:list.length,at:0,on:true,failed:false,quit:new AbortController()},over=()=>done()||study!==me,calm=calmed(over);let bad=0;redraw();
  for(let i=0;i<list.length;i++){const t=list[i];
    try{await calm.wait();me.quit=new AbortController();let pcm;try{pcm=await decoded(t.k)}catch(e){t.mute=true;me.at++;redraw();continue}calm.step();if(!t.heard?.more){t.heard=await finder(t,pcm,me);calm.step()}
      const v=t.heard.more?await work({listen:t,only:true,pcm,sr:SR},pcm.map(x=>x.buffer)):{fixes:[],places:[]};Object.assign(t,v);if(HEARD[t.k])Object.assign(HEARD[t.k],v);bad=0}
    catch(e){if(over())return;if(e===LATER||me.quit.signal.aborted){i--;continue}t.mute=true;if(++bad>2){me.on=false;me.failed=true;return redraw()}} // three in a row, and the finder has stopped
    if(over())return;me.at++;gather();redraw()}
  me.on=false;redraw()}
// The suggestions so far. The first time one comes up, it gets the answer kept from before
function gather(){FIXES=REAL.all.flatMap(t=>(t.fixes||[]).map(f=>({...f,id:t.k+"|"+f.field,of:t.k,track:t.name})));
  for(const t of REAL.all)if(t.fixes&&!t.asked){t.asked=true;for(const f of t.fixes){const v=kept(t.decided[f.field],f);if(v)choices.said[t.k+"|"+f.field]=v}}counts()}
// Hand the changed answers to the helper, one after another, so the newest is always the one that's kept
function keep(ids){for(const id of ids){const f=fix(id),value=toKeep(choices.said[id],f);saving=saving.then(async()=>{const r=await fetch("decide/"+f.of,{method:"POST",body:JSON.stringify({kind:f.field,value})});if(!r.ok)throw Error(r.status);saveFailed=false}).catch(()=>{saveFailed=true;redraw()})}}
// Show the open sheet again with what's new, and keep the reader's place and focus
function redraw(){if(!["settings","list","check","track"].includes(page))return;const a=document.activeElement,k=a&&$("#sheet").contains(a)?a.id?"#"+a.id:a.dataset.k?`[data-k="${a.dataset.k}"][data-v="${CSS.escape(a.dataset.v)}"]`:a.dataset.shut!==undefined?"[data-shut]":a.dataset.openLists!==undefined?"[data-open-lists]":a.dataset.toCheck!==undefined?"[data-to-check]":a.dataset.openPick!==undefined?`[data-open-pick="${a.dataset.openPick}"]`:a.dataset.mix!==undefined?`[data-mix="${a.dataset.mix}"]`:a.dataset.fix?`[data-fix="${a.dataset.fix}"]`:a.dataset.track!==undefined?`[data-track="${a.dataset.track}"]`:a.dataset.only!==undefined?`[data-only="${a.dataset.only}"]`:null:null;show(page);const b=k&&$("#sheet "+k);if(b)b.focus({preventScroll:true})}
const secondSay=()=>{const s=second;if(!s)return"";const n=s.ok?`${s.ok} can play`:"none can play yet";
  return`<p class="note" role="status">${s.on?`Listening to ${plural(s.of,"track")} the grid check wasn’t sure of. ${s.at?`${s.at} done, ${n}.`:"You can start with the rest."}${REAL.on?" It waits while music plays.":""}`:s.failed?`Our beat finder stopped working, so it couldn’t hear all ${plural(s.of,"track")} the grid check wasn’t sure of.${s.ok?` ${s.ok} can play.`:""}`:`Our beat finder listened to ${plural(s.of,"track")} the grid check wasn’t sure of. ${s.ok?`${s.ok} can play: it agrees with the grid.`:"It didn’t agree with any of the grids."}`}</p>`};
const lost=()=>{$("#sheet").innerHTML=`<div class="shead"><h1 id="sheett" tabindex="-1">The helper has stopped</h1></div><p>Start mix n match again, and use the new page it opens.</p>`;$("#sheet").hidden=false;document.body.classList.add("over");page="lost"};
// Why tracks were left out, most common first
const reasons=()=>{const c={},asks=new Set(waitingOnes().map(x=>x.t));for(const t of REAL.left)if(!asks.has(t))c[t.skip]=(c[t.skip]||0)+1;if(REAL.gone)c["Not in the export"]=REAL.gone;return Object.entries(c).sort((a,b)=>b[1]-a[1])};
const source=()=>{const m=Math.max(0,...REAL.tracks.map(t=>Math.abs(t.shift*1000)));return`<p class="note">BPM and grid: rekordbox’s, each grid moved onto the drums (by ${Math.round(m)} ms at most). Start and drop: your cues A and C, or the drop you picked. Ways out: worked out from D, E and where the sound thins out.</p>`};
const summary=()=>`<p class="note"><b>${esc(REAL.name)}:</b> ${REAL.tracks.length} of ${plural(REAL.listed,"track")} can be mixed.${waitingOnes().length?` ${plural(waitingOnes().length,"more track")} can be, once you’ve picked the drop.`:""}${reasons().length?" Left out: "+reasons().map(([w,n])=>`${n} × ${esc(w.toLowerCase().replace(/\bcue ([a-h])\b/g,(m,c)=>"cue "+c.toUpperCase()).replace("chrome","Chrome").replace("mac","Mac"))}`).join(", ")+".":""}</p>`;
const leftOut=()=>{const ask=new Map(toPick().map(x=>[x.t,x.why])),left=REAL.left.filter(t=>ask.get(t)!==null);return left.length?`<h2 class="gives">Left out</h2><ul class="gives">${left.map(t=>`<li><b>${esc(t.name)}</b><em>${esc(t.skip)}${t.note||ask.get(t)?". "+esc(t.note||ask.get(t)):""}</em></li>`).join("")}</ul>`:""};
const confirmed=()=>{const c=REAL.tracks.filter(t=>t.confirmed);return c.length?`<h2 class="gives">Playing because our beat finder agrees with the grid</h2><ul class="gives">${c.map(t=>`<li><b>${esc(t.name)}</b> <span>${t.bpm} · ${t.wheel}</span></li>`).join("")}</ul>`:""};
function playlistsPage(){
  if(loading)return`<div class="shead"><h1 id="sheett" tabindex="-1">Listening to ${esc(loading.name)}</h1><span class="sp"></span><button class="btn" id="stoplist">Stop</button></div>
    <p class="note">${loading.of?`Track ${loading.at+1} of ${loading.of}: ${esc(loading.now)}`:"Reading the playlist"}</p><progress max="${loading.of||1}" value="${loading.at}" aria-label="Tracks listened to"></progress>
    <p class="dim">It finds the kicks and snares in each track, so rekordbox’s grid sits right on them. Nothing leaves this computer.</p>`;
  return`<div class="shead"><h1 id="sheett" tabindex="-1">Which playlist?</h1><span class="sp"></span>${REAL?'<button class="btn" data-shut>Close</button>':""}</div>
    <p class="dim">From your newest rekordbox export. Nothing in rekordbox or your music is changed.</p>
    <input id="find" type="search" placeholder="Find a playlist" aria-label="Find a playlist" autocomplete="off"><ul class="lists">${(LISTS||[]).map((p,i)=>`<li><button class="card" data-list="${i}" ${p.count?"":"disabled"}><b>${esc(p.name)}</b><span>${plural(p.count,"track")}</span></button></li>`).join("")}</ul>${LISTS&&!LISTS.length?'<p class="note">There are no playlists in the export.</p>':""}`}
// The numbers a set ends with. Counts and times only: the helper refuses anything else
function tell(){if(!REAL)return;const s=REAL.tracks.map(t=>Math.abs(t.shift*1000)).sort((a,b)=>a-b),by={};let other=0;for(const t of REAL.left){const c=Object.keys(CODES).find(k=>CODES[k]===t.skip)||(/^No hot cue/.test(t.skip)?"no_cues":null);if(c)by[c]=(by[c]||0)+1;else other++}
  fetch("numbers",{method:"POST",body:JSON.stringify({listed:REAL.listed,usable:REAL.tracks.length,left_out:REAL.left.length,gone:REAL.gone,unsure:REAL.left.filter(t=>t.unsure).length,confirmed:REAL.tracks.filter(t=>t.confirmed).length,...by,other,shift_ms_middle:s[s.length>>1]||0,shift_ms_most:s[s.length-1]||0,...COUNT,...(PLAY.played_s?{tracks:SET.length,mixes:MIXES.length,set_s:Math.round(secs(M1)),...P.lost(),...PLAY}:{})}),keepalive:true}).catch(()=>{})}
async function openLists(){try{LISTS=await(await ask("library")).json()}catch(e){return lost()}show("playlists");$("#sheett").focus()}
