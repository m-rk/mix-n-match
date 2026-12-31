// ---- your own playlists, handed over by the helper. Opened as a plain file, the page keeps its made-up tracks
const served=location.protocol==="http:"&&/^\/[\w-]{20,}\/$/.test(location.pathname),CODES={missing:LEFTOUT.missing,streaming:LEFTOUT.streaming,no_grid:"No beat grid",no_key:"No key",cue_off:"Cue C isn’t on a beat of the grid",no_drums:"No steady drums to line the grid up with",drums_off:"The drums don’t fall on the grid that cue C is on",slides:"The grid slides off the beat"};
let REAL=null,LISTS=null,loading=null,turnOf=0;const HEARD={},COUNT={waits:0,failed:0};
const ask=async p=>{const r=await fetch(p);if(!r.ok)throw Error(r.status);return r};
// One track's sound, as Chrome decodes it: left and right at the player's own rate
async function decoded(k){const raw=await(await ask("audio/"+k)).arrayBuffer(),b=await new OfflineAudioContext(2,1,SR).decodeAudioData(raw);return[0,1].map(c=>b.getChannelData(Math.min(c,b.numberOfChannels-1)).slice())}
async function hear(t){
  if(!HEARD[t.k]){let pcm;try{pcm=await decoded(t.k)}catch(e){return HEARD[t.k]={skip:"Chrome couldn’t play the file"}}
    try{HEARD[t.k]=await work({listen:t,pcm,sr:SR},pcm.map(x=>x.buffer))}catch(e){return{skip:"Something went wrong while listening"}}}
  return HEARD[t.k]}
async function pickList(n){
  const me=++turnOf,done=()=>me!==turnOf;loading={name:LISTS[n].name,at:0,of:0,now:"",ok:0};show("playlists");
  let got;try{got=await(await ask("playlist/"+n)).json()}catch(e){if(!done()){loading=null;lost()}return}
  const seen=new Set(),all=got.tracks.filter(t=>!seen.has(t.k)&&seen.add(t.k)).map(fromExport),try_=all.filter(t=>!t.skip),ok=[];
  for(const[i,t]of try_.entries()){if(done())return;loading={...loading,at:i,of:try_.length,now:t.name,ok:ok.length};if(page==="playlists")show("playlists");Object.assign(t,await hear(t));if(!t.skip)ok.push(t)}
  if(done())return;loading=null;const left=all.filter(t=>t.skip);
  REAL={name:got.name.replace(/</g,"‹").replace(/>/g,"›"),tracks:ok,left,gone:got.gone,listed:all.length+got.gone};document.body.classList.add("real");P.pause();waiting=null;
  draft={genre:genresOf(ok),keys:"close",kinds:["swap","filter","cut","blend"],pace:"normal",tracks:ALL};tell();show("settings");$("#sheett").focus()}
const lost=()=>{$("#sheet").innerHTML=`<div class="shead"><h1 id="sheett" tabindex="-1">The helper has stopped</h1></div><p>Start mix n match again, and use the new page it opens.</p>`;$("#sheet").hidden=false;document.body.classList.add("over");page="lost"};
// Why tracks were left out, most common first
const reasons=()=>{const c={};for(const t of REAL.left)c[t.skip]=(c[t.skip]||0)+1;if(REAL.gone)c["Not in the export"]=REAL.gone;return Object.entries(c).sort((a,b)=>b[1]-a[1])};
const source=()=>{const m=Math.max(0,...REAL.tracks.map(t=>Math.abs(t.shift*1000)));return`<p class="note">BPM and grid: rekordbox’s, each grid moved onto the drums (by ${Math.round(m)} ms at most). Start and drop: your cues A and C. Ways out: worked out from D, E and where the sound thins out.</p>`};
const summary=()=>`<p class="note"><b>${esc(REAL.name)}:</b> ${REAL.tracks.length} of ${plural(REAL.listed,"track")} can be mixed.${reasons().length?" Left out: "+reasons().map(([w,n])=>`${n} × ${esc(w.toLowerCase().replace(/\bcue ([a-h])\b/g,(m,c)=>"cue "+c.toUpperCase()).replace("chrome","Chrome").replace("mac","Mac"))}`).join(", ")+".":""}</p>`;
const leftOut=()=>REAL.left.length?`<h2 class="gives">Left out</h2><ul class="gives">${REAL.left.map(t=>`<li><b>${esc(t.name)}</b><em>${esc(t.skip)}</em></li>`).join("")}</ul>`:"";
function playlistsPage(){
  if(loading)return`<div class="shead"><h1 id="sheett" tabindex="-1">Listening to ${esc(loading.name)}</h1><span class="sp"></span><button class="btn" id="stoplist">Stop</button></div>
    <p class="note">${loading.of?`Track ${loading.at+1} of ${loading.of}: ${esc(loading.now)}`:"Reading the playlist"}</p><progress max="${loading.of||1}" value="${loading.at}" aria-label="Tracks listened to"></progress>
    <p class="dim">It finds the kicks and snares in each track, so rekordbox’s grid sits right on them. Nothing leaves this computer.</p>`;
  return`<div class="shead"><h1 id="sheett" tabindex="-1">Which playlist?</h1><span class="sp"></span>${REAL?'<button class="btn" data-shut>Close</button>':""}</div>
    <p class="dim">From your newest rekordbox export. Nothing in rekordbox or your music is changed.</p>
    <input id="find" type="search" placeholder="Find a playlist" aria-label="Find a playlist" autocomplete="off"><ul class="lists">${(LISTS||[]).map((p,i)=>`<li><button class="card" data-list="${i}" ${p.count?"":"disabled"}><b>${esc(p.name)}</b><span>${plural(p.count,"track")}</span></button></li>`).join("")}</ul>${LISTS&&!LISTS.length?'<p class="note">There are no playlists in the export.</p>':""}`}
// The numbers a set ends with. Counts and times only: the helper refuses anything else
function tell(more={}){if(!REAL)return;const s=REAL.tracks.map(t=>Math.abs(t.shift*1000)).sort((a,b)=>a-b),by={};let other=0;for(const t of REAL.left){const c=Object.keys(CODES).find(k=>CODES[k]===t.skip)||(/^No hot cue/.test(t.skip)?"no_cues":null);if(c)by[c]=(by[c]||0)+1;else other++}
  fetch("numbers",{method:"POST",body:JSON.stringify({listed:REAL.listed,usable:REAL.tracks.length,left_out:REAL.left.length,gone:REAL.gone,...by,other,shift_ms_middle:s[s.length>>1]||0,shift_ms_most:s[s.length-1]||0,...COUNT,...more})}).catch(()=>{})}
async function openLists(){try{LISTS=await(await ask("library")).json()}catch(e){return lost()}show("playlists");$("#sheett").focus()}
