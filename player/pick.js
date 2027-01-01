// ---- picking a track's drop, when it has no cue C. Three likely places, stacked with the drop on one line so they can be counted
// against each other. The likeliest is first and nothing is called sure. Each plays 8 bars before and 8 after, round and round.
const ROUND=8;
// What's been decided in this page, newest last, so any step can be undone. "Later" is a step too: undoing it goes back to that track
class Drops{
  constructor(){this.said=new Map();this.steps=[];this.put=new Set()}
  start(said){this.said=new Map(said.filter(([,v])=>v));this.steps=[];this.put=new Set()}
  of(id){return this.said.get(id)||null}
  say(id,v){this.steps.push([id,this.of(id),this.put.has(id)]);this.put.delete(id);v?this.said.set(id,v):this.said.delete(id)}
  later(id){this.steps.push([id,this.of(id),this.put.has(id)]);this.put.add(id)}
  last(){return this.steps[this.steps.length-1]||null}
  undo(){const s=this.steps.pop();if(!s)return null;const[id,was,late]=s;was?this.said.set(id,was):this.said.delete(id);late?this.put.add(id):this.put.delete(id);return id}}
// `why` says why nobody can be asked about a track. It's "" for one that hasn't been listened to yet
const askable=x=>x.why===null||x.why===undefined;
// The next one to ask about after `id`: round the list, leaving the ones put off until last
function nextUp(list,id,drops){const i=list.findIndex(x=>x.id===id),r=[...list.slice(i+1),...list.slice(0,Math.max(0,i))].filter(x=>askable(x)&&!drops.of(x.id));return(r.find(x=>!drops.put.has(x.id))||null)}
// The count is what a drop goes by, so it's said the same way everywhere
const fours=p=>p.long===null?"No start found before it":p.long%4?`${p.long} bars in, not a whole number of fours`:`${p.long} bars in, ${p.long/4} ${p.long===4?"four":"fours"}`;
const past=p=>p.long===null?"":p.long%16?`${p.long%16} bar${p.long%16===1?"":"s"} past a 16-bar line`:"Right on a 16-bar line";
// ---- the made-up tracks that have no cue C, so the page can be tried without a library. Places in bars, likeliest first
const CUELESS={"Glass Harbour":[32,16,48],"Second Kettle":[32,40,16],"Velvet Turnstile":[40,32,16],"Warm Static":[16,24,8],"Borrowed Ladder":[24,32,16],"Night Freight":[32,16,40]};
const heardMadeUp=t=>({bpm:t.bpm,T:60/t.bpm,p:0,slide:0,bpm_sure:1,one_sure:1,maybe:CUELESS[t.name].map(bar=>({bar,time:bar*240/t.bpm})),starts:Array.from({length:t.bars},(_,b)=>b<4?null:b%4)});
// The made-up library as the planner should see it: a track with no cue C has no drop until one is picked
const madeUp=(lib,drops)=>lib.filter(t=>!CUELESS[t.name]||drops.of(t.name)?.time!==undefined).map(t=>{if(!CUELESS[t.name])return t;const bar=Math.round(drops.of(t.name).time*t.bpm/240);return{...t,drops:[{time:bar*240/t.bpm,bar,sure:1}],out:Math.min(t.bars-8,Math.max(t.out,bar+16))}});
// ---- drawing
const dec1=v=>(+v).toFixed(1),word=(x,y,s,c="",a="start")=>`<text x="${dec1(x)}" y="${dec1(y)}" class="${c}" text-anchor="${a}">${s}</text>`;
// Close up, one reading is a sixteenth. Over the whole track it's the average of a beat or more, so the kicks don't hide where the parts change
function wave(w,a,b,W,H,dim){const per=W/((b-a)*16),step=b-a>2*ROUND?Math.max(4,Math.ceil(2/per)):1,dx=(per*step).toFixed(3),R=[];let g="",l="";
  for(let i=a*16;i<b*16;i+=step){let L=0,T=0;for(let k=0;k<step;k++){L+=(w.lo[i+k]||0)/step;T+=(w.hi[i+k]||0)/step}R.push([L*.9,T*.8])}
  const big=step>1?Math.max(.01,...R.flat())/.95:1;for(const[L,T]of R){g+=`V${dec1(H-Math.max(L,T)/big*H)}h${dx}`;l+=`V${dec1(H-L/big*H)}h${dx}`} // the average is lower than the kicks, so it's stretched to fill its height

  return`<g${dim?' opacity=".62"':""}><path d="M0 ${H}${g}V${H}Z" class="wtop"/><path d="M0 ${H}${l}V${H}Z" class="wlow"/></g>`}
const pin=(x,w,s,on)=>`<rect x="${dec1(x)}" y="2" width="${w}" height="22" rx="3" class="${on?"pinon":"pin"}"/>`+word(x+w/2,17.5,s,"pint","middle");
// The whole track. The fours from the start to the place in hand light up under it
function wholeTrack(v,W,H,{places,on,own}){const n=v.bars,X=b=>b*W/n,top=26,h=top+H+26,cur=own||places[on];let s=`<g transform="translate(0 ${top})">${wave(v.w,0,n,W,H)}</g>`;
  const a=Math.max(0,cur.bar-ROUND),z=Math.min(n,cur.bar+ROUND);s+=`<rect x="${dec1(X(a))}" y="${top}" width="${dec1(X(z-a))}" height="${H}" class="look"/>`;
  const from=cur.start??0,first=from%4;for(let b=first?first-4:0;b<n;b+=4){const p=Math.max(0,b),q=Math.min(n,b+4),lit=cur.start!==null&&b>=cur.start&&b<cur.bar;s+=`<rect x="${dec1(X(p)+.75)}" y="${top+H+4}" width="${dec1(Math.max(.5,X(q-p)-1.5))}" height="7" rx="1.5" class="four${lit?" lit":""}"/>`}
  const every=n>200?32:16;for(let b=0;b<n;b+=every)s+=`<path d="M${dec1(X(b))} ${top+H+3}v16" class="tk"/>`+word(X(b)+4,top+H+22,b+1,"lab");
  if(cur.start!==null)s+=`<path d="M${dec1(X(cur.start)+1)} 2V${top+H}" class="st"/>`+(X(cur.bar-Math.max(0,cur.start))>50?word(X(Math.max(0,cur.start))+6,17,"Start","lab b"):"");
  places.map((p,i)=>[p,i]).sort((p,q)=>(p[1]===on)-(q[1]===on)).forEach(([p,i])=>{const l=!own&&i===on,x=X(p.bar);s+=`<path d="M${dec1(x)} 2V${top+H}" class="pl${l?" on":""}"/>`+pin(Math.min(x,W-24),24,i+1,l)});
  if(own)s+=`<path d="M${dec1(X(own.bar))} 2V${top+H}" class="pl on"/>`+pin(Math.min(X(own.bar),W-46),46,"Yours",true);
  return`<svg id="whole" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-label="The whole track, ${n} bars">${s}<path id="headw" d="M0 ${top-3}V${top+H+3}" class="head"/></svg>`}
// 8 bars before a place and 8 after, counted 1 2 3 4 as a DJ would
function closeUp(v,p,W,H,{name,on,big}){const a=p.bar-ROUND,e=p.bar+ROUND,X=b=>(b-a)*W/(e-a),top=24,ru=big?34:24,one=W/(e-a);let s=`<g transform="translate(0 ${top})">${wave(v.w,a,e,W,H,!on)}</g>`;
  for(let b=Math.max(0,a);b<Math.min(e,v.bars);b++){const k=((b-p.bar)%4+4)%4,x=X(b),c=b===p.bar?on?"hit":"mid":k?"":"one";s+=`<rect x="${dec1(x+1)}" y="${top+H+4}" width="${dec1(one-2)}" height="${ru-6}" rx="2" class="cnt ${c}"/>`+word(x+one/2,top+H+4+(ru-6)/2+(big?5.5:4.5),k+1,`cn ${c}${big?" bg":""}`,"middle");
    if(!k&&b!==p.bar)s+=`<path d="M${dec1(x)} ${top}V${top+H}" class="phr"/>`+word(x+5,17,"bar "+(b+1),"lab")}
  const t=`${name}, bar ${p.bar+1}`,w=t.length*7.2+18;s+=`<path d="M${dec1(X(p.bar))} 0V${top+H+ru-2}" class="pl wide${on?" on":""}"/><rect x="${dec1(X(p.bar))}" y="0" width="${dec1(w)}" height="21" rx="3" class="${on?"pinon":"pin"}"/>`+word(X(p.bar)+9,15,t,"pint");
  return`<svg width="${W}" height="${top+H+ru}" viewBox="0 0 ${W} ${top+H+ru}" role="img" aria-label="Bars ${Math.max(0,a)+1} to ${Math.min(e,v.bars)}">${s}${on?`<path id="headn" d="M0 ${top-4}V${top+H+ru}" class="head"/>`:""}</svg>`}
if(typeof module!=="undefined")module.exports={Drops,nextUp,fours,past,CUELESS,heardMadeUp,madeUp,wholeTrack,closeUp};
// ---- one place, round and round, through the player's own sound output
const Loop={run:null,at:0,
  play(x,a,z,from=a){this.stop();const c=P.ctx,len=x[0].length,b=this.was===x?this.buf:c.createBuffer(2,len,SR);if(this.was!==x){b.getChannelData(0).set(x[0]);b.getChannelData(1).set(x[1]||x[0]);this.was=x;this.buf=b}
    a=Math.max(0,a);z=Math.min(b.duration,z);const g=c.createGain(),n=c.createBufferSource(),t=c.currentTime+.06;n.buffer=b;n.loop=true;n.loopStart=a;n.loopEnd=z;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(MASTER,t+.008);n.connect(g);g.connect(c.destination);n.start(t,from);this.run={n,g,a,z,from,t,high:0,seen:[]}},
  // Where it is in the file, from the sound's own clock, smoothed the way the player does it
  now(){const r=this.run;if(!r)return this.at;const c=P.ctx,q=performance.now()/1000;r.seen=r.seen.filter(x=>x[0]>q-.6);r.seen.push([q,c.currentTime-q]);const d=Math.max(...r.seen.map(x=>x[1]));r.high=Math.max(r.high,Math.min(q+d,c.currentTime+.5));const s=r.from-r.a+Math.max(0,r.high-P.lag()-r.t);return r.a+s%(r.z-r.a)},
  stop(){const r=this.run;if(!r)return;this.at=this.now();this.run=null;const t=P.ctx.currentTime;r.g.gain.cancelScheduledValues(t);r.g.gain.setValueAtTime(MASTER,t);r.g.gain.linearRampToValueAtTime(0,t+.015);r.n.stop(t+.03)},
  forget(){this.stop();this.was=this.buf=null}};
// ---- the page. SINCE has the tracks decided since this set was made, which it hasn't tried yet
const DROPS=new Drops(),SINCE=new Set(),ICONS={play:'<svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M1 1l10 6-10 6z" fill="currentColor"/></svg>',stop:'<svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M1 1h3.5v12H1zM7.5 1H11v12H7.5z" fill="currentColor"/></svg>'},K=s=>` <kbd>${s}</kbd>`;
let PK=null; // what's open: the track, its sound once it's ready, which place, and your own spot if you're choosing one
// Every track that needs its drop picked: {id, t, more, why}. `why` says why nobody can be asked about it
const badGrid=fixes=>fixes.some(f=>f.field==="grid"&&f.value.bpm!==undefined); // the player's own check has tried the grid and it doesn't hold, so a pick on it would be turned down
function asking(t){
  if(!REAL)return CUELESS[t.name]?{id:t.name,t,more:heardMadeUp(t),secs:t.bars*240/t.bpm}:null;
  return t.wants?{id:t.k,t,A:t.wants.A,more:t.heard?.more,secs:t.wants.secs,why:t.heard?.more?noPick(t.heard.more,t.wants.T)??(!t.fixes?"":(t.wants.off??=badGrid(t.fixes)||offGrid(t.heard.more,t.grid))?OFFBEAT:null):t.heard?noPick(null):""}:null} // "" is one we haven't heard yet
const toPick=()=>all().map(asking).filter(Boolean);
const waitingOnes=()=>toPick().filter(x=>askable(x)&&!DROPS.of(x.id));
const barOf=x=>{const v=DROPS.of(x.id);return v&&!v.none?Math.round(barAtTime(x.more,v.time))+1:null};
const saysOf=x=>{const v=DROPS.of(x.id);return!askable(x)?x.why:!v?DROPS.put.has(x.id)?"Later":"Waiting":v.none?"None fit":`Picked: bar ${barOf(x)}`};
// Get a track's sound and picture. The one after is fetched too, so Enter goes straight on
const SOUNDS=new Map();
function soundOf(x){if(!SOUNDS.has(x.id)){const look={T:x.more.T,p:x.more.p,bars:x.more.starts.length};
    const q=(async()=>{if(!x.t.real)return work({look,t:x.t,sr:SR});const pcm=await decoded(x.t.k);return work({look,pcm,sr:SR},pcm.map(c=>c.buffer))})();q.catch(()=>SOUNDS.delete(x.id));SOUNDS.set(x.id,q)}return SOUNDS.get(x.id)}
async function openPick(id){
  const list=toPick(),x=list.find(x=>x.id===id&&askable(x))||waitingOnes()[0]||null;if(P.run)P.pause();waiting=null;Loop.stop();const back=PK?.back??(page&&page!=="pick"?page:null);
  P.turn=(P.turn||0)+1;const open=P.open();open.catch(()=>{}); // the click or key that got here is what lets the page make a sound
  const was=x&&DROPS.of(x.id),me=PK={x,back,sel:0,own:null,got:null,bad:null,places:x?placesOf(x.more,x.A):[]};if(was&&!was.none){const b=barOf(x)-1,i=me.places.findIndex(p=>p.bar===b);if(i>=0)me.sel=i;else me.own=placeAt(x.more,b,x.A)}
  show("pick");$("#sheett").focus();if(!x)return;
  for(const k of SOUNDS.keys())if(k!==x.id)SOUNDS.delete(k);
  try{const got=await soundOf(x);if(PK!==me)return;me.got=got}catch(e){if(PK===me){me.bad=true;show("pick")}return}
  await open;if(PK!==me||page!=="pick")return;me.w=me.got.w;me.bars=x.more.starts.length;show("pick");hearPlace();const n=nextUp(list,x.id,DROPS);if(n)soundOf(n)}
const inHand=()=>PK.own||PK.places[PK.sel];
function hearPlace(){const p=inHand(),m=PK.x.more;if(!PK.got)return;P.turn=(P.turn||0)+1;const me=PK;P.open().then(()=>{if(PK!==me||page!=="pick"||inHand()!==p)return;Loop.play(PK.got.x,timeOfBar(m,Math.max(0,p.bar-ROUND)),timeOfBar(m,Math.min(PK.bars,p.bar+ROUND)));show("pick")})}
function closePick(){Loop.forget();SOUNDS.clear();const b=PK.back;PK=null;if(P.ctx&&!P.run)P.pause();if(b){draft=b==="settings"?draft:null;show(b);$("#sheett").focus()}else shut()}
function wayIn(i){if(!PK?.got||!PK.places[i])return;if(i===PK.sel&&!PK.own&&Loop.run){Loop.stop();return show("pick")}PK.sel=i;PK.own=null;hearPlace()}
function toOwn(b){if(!PK?.got)return;PK.own=placeAt(PK.x.more,Math.max(0,Math.min(PK.bars-1,b)),PK.x.A);hearPlace();show("pick")}
// Keep a decision, then go on to the next track. If it can't be kept, say so and stay here
async function settle(v){const me=PK,{x,got}=me;if(me.busy)return;me.busy=true;me.lost=false;
  const ok=await keepDrop(x,v);if(!ok){me.busy=false;if(PK===me){me.lost=true;show("pick")}return}
  DROPS.say(x.id,v);applyDrop(x,got);counts();if(PK===me){const n=nextUp(toPick(),x.id,DROPS);PK.busy=false;n?openPick(n.id):allPicked()}}
function use(i=null){if(!PK?.got)return;if(i!==null){PK.sel=i;PK.own=null}const p=inHand();if(p.start===null)return;settle(pickOf(PK.x.more,p,PK.x.secs,!!PK.own))}
const noneFit=()=>{if(PK?.x)settle(noneOf(PK.x.secs))};
function later(){if(!PK?.x)return;const id=PK.x.id;DROPS.later(id);const n=nextUp(toPick(),id,DROPS);n?openPick(n.id):allPicked()}
async function undoDrop(){const s=DROPS.last();if(!s||PK.busy)return;const x=toPick().find(x=>x.id===s[0]);if(x&&DROPS.of(x.id)!==s[1]){PK.busy=true;const ok=await keepDrop(x,s[1]);PK&&(PK.busy=false);if(!ok){if(PK){PK.lost=true;show("pick")}return}}
  DROPS.undo();if(x){applyDrop(x,null);counts();if(page==="pick")openPick(x.id)}}
function allPicked(){Loop.forget();SOUNDS.clear();PK={...PK,x:null,got:null,own:null};show("pick");$("#sheett").focus()}
// The made-up tracks' picks last as long as the page. For your own, the helper keeps them, by the export's track number.
// Nothing is written to rekordbox or the music. Says whether it was kept
async function keepDrop(x,v){if(!x.t.real)return true;const q=saving.then(()=>fetch("decide/"+x.t.k,{method:"POST",body:JSON.stringify({kind:"drop",value:v})})).then(r=>r.ok).catch(()=>false);saving=q;return q} // in turn with the other answers
// What was decided before, for a playlist that's just been read
function recall(tracks){SINCE.clear();DROPS.start(tracks.filter(t=>t.wants).map(t=>[t.k,stillGood(t.row.decided?.drop,t.wants.secs)]))}
// Listen to one of your own again with its pick as cue C, and let the next set use it, or stop using it. `got` is its sound, if it's still here
async function applyDrop(x,got){const t=x.t;SINCE.add(x.id);if(!t.real)return;const real=REAL,turn=t.turn=(t.turn||0)+1,over=()=>REAL!==real||t.turn!==turn;t.row={...t.row,decided:{...t.row.decided,drop:DROPS.of(x.id)||undefined}};
  const{skip,cues,picked}=fromExport(t.row);delete HEARD[t.k];real.tracks=real.tracks.filter(o=>o!==t);if(!real.left.includes(t))real.left.push(t);Object.assign(t,{skip,cues,picked,note:null,unsure:false});if(skip)return;
  t.skip="Listening to it with your pick";let r;try{const pcm=got?got.x:await decoded(t.k);if(over())return;r=await work({listen:{...t,skip:null},pcm,sr:SR},pcm.map(c=>c.buffer))}catch(e){r={skip:"Something went wrong while listening"}}
  if(over())return;HEARD[t.k]=r;Object.assign(t,r);if(!t.skip){if(real.on)t.late=true;if(draft&&genresOf(real.tracks).every(g=>draft.genre.includes(g))&&!draft.genre.includes(t.genre))draft.genre.push(t.genre);real.left=real.left.filter(o=>o!==t);real.tracks.push(t)}
  if(page==="pick"){if(!PK.x)show("pick")}else redraw()}
function queue(list,cur){const i=Math.max(0,list.findIndex(x=>x.id===cur)),a=Math.max(0,Math.min(i-2,list.length-6));return`<div class="q">${list.slice(a,a+6).map(x=>{const v=DROPS.of(x.id);return`<button class="${x.id===cur?"cur":""}${v?" done":""}" data-goto="${esc(x.id)}" ${x.id===cur?'aria-current="true"':""}><b>${esc(x.t.name)}</b><span>${x.id===cur?"Now":saysOf(x)}</span></button>`}).join("")}</div>`}
function pickPage(){
  const list=toPick().filter(x=>askable(x)),{x,got,own,sel,places,bad}=PK,left=list.filter(x=>!DROPS.of(x.id)),undoB=`<button class="btn" id="undrop" ${DROPS.steps.length?"":"disabled"}>Undo${K("Z")}</button>`,close=`<button class="btn" id="unpick">Close</button>`;
  if(!x)return`<div class="shead"><h1 id="sheett" tabindex="-1">${left.length?`${plural(left.length,"track")} left for later`:"Every drop is decided"}</h1><span class="sp"></span>${close}</div><p class="dim">${left.length?`${left.length===1?"It stays":"They stay"} out of the mix until you pick.`:"Click a track to change it."} ${list.some(x=>barOf(x))?"The ones you picked can be in your next set.":""}</p>
    <ul class="gives all">${list.map(x=>`<li><button class="lk" data-goto="${esc(x.id)}"><b>${esc(x.t.name)}</b></button> <span>${x.t.bpm||x.more.bpm} · ${x.t.wheel}</span><em class="${barOf(x)?"ok":""}">${saysOf(x)}${barOf(x)&&x.t.skip?". "+esc(x.t.skip):""}</em></li>`).join("")}</ul><div class="pick foot"><span class="sp"></span>${undoB}</div>`;
  const W=Math.max(300,$("#sheet").clientWidth-(small()?28:48)),n=nextUp(list,x.id,DROPS),at=list.indexOf(list.find(y=>y.id===x.id))+1,bpm=x.t.bpm||Math.round(x.more.bpm*10)/10;
  const head=`<div class="shead"><h1 id="sheett" tabindex="-1">${esc(x.t.name)}</h1><span class="dim">${bpm} BPM · ${x.t.wheel} · no cue C · ${own?"your own spot":`track ${at} of ${list.length}`}</span><span class="sp"></span>${close}</div>`;
  if(!got)return head+queue(list,x.id)+`<p class="do" role="status">${bad?"This track can’t be read any more. Its file may have moved, or the helper has stopped.":"Getting the track ready…"}</p><div class="pick foot"><span class="sp"></span><button class="btn" id="later">Later${K("L")}</button>${undoB}</div>`;
  const v={w:got.w,bars:PK.bars||x.more.starts.length},on=!!Loop.run,lost=PK.lost?'<p class="note" role="alert">That couldn’t be kept, so nothing has changed. If the helper’s window is closed, start mix n match again.</p>':"";
  if(own)return head+`<p class="cap"><b>The whole track.</b> Click anywhere to jump there.</p>${wholeTrack(v,W,96,{places,on:-1,own})}
    <p class="cap nx"><b>Close up.</b> ${ROUND} bars before and ${ROUND} after.</p>${closeUp(v,own,W,innerHeight<860?130:200,{name:"Yours",on:true,big:true})}
    <h2 class="bar1">Bar ${own.bar+1} <span class="dim">${time(own.time)}</span></h2><p class="do">${fours(own)}${past(own)?". "+past(own):""}.</p>
    <div class="row steps"><button class="btn" data-step="-1">1 bar back${K("←")}</button><button class="btn" data-step="1">1 bar on${K("→")}</button><button class="btn" data-step="-4">4 bars back${K("Shift ←")}</button><button class="btn" data-step="4">4 bars on${K("Shift →")}</button><span class="dim">${own.yours?"The start stays at your cue A.":"The start is counted back in fours from here, so it can move by up to 3 bars."}</span></div>${lost}
    <div class="pick foot"><button class="btn on" id="hush">${on?ICONS.stop+" Pause":ICONS.play+" Play"}${K("Space")}</button><span class="sp"></span><button class="btn go" id="usespot" ${own.start===null?"disabled":""}>Use this spot${K("Enter")}</button><button class="btn" id="three">Back to the three${K("Esc")}</button></div>`;
  const side=small()||innerWidth<1100?0:1,w=side?W-24-236-176-44+14:W-24,p=places[sel];
  return head+queue(list,x.id)+wholeTrack(v,W,58,{places,on:sel})+`<p class="cap">Likeliest first. It’s a guess, so you choose. Each one plays ${ROUND} bars before and ${ROUND} after.${REAL&&!REAL.keeps?" Your picks last until you stop the helper.":""}</p>`+places.map((p,i)=>{const o=i===sel;
    return`<div class="rowp${o?" on":""}"><div><h2>${i+1} · Bar ${p.bar+1}</h2><p>${fours(p)}<br><b class="${p.long%16?"dim":""}">${past(p)}</b></p><p class="dim sm">${changes(got.w,p.bar)}</p></div>${closeUp(v,p,Math.floor(w),innerHeight<860?74:98,{name:""+(i+1),on:o})}<div class="stack"><button class="btn${o&&on?" on":""}" data-hear="${i}">${o&&on?ICONS.stop+" Playing":ICONS.play+" Listen"}${K(i+1)}</button><button class="btn${o?" go":""}" data-use="${i}" ${p.start===null?"disabled":""}>Use this${o?K("Enter"):""}</button></div></div>`}).join("")+lost+
    `<div class="pick foot"><div><b>${p.start===null?"This place has no start before it, so it can’t be used.":p.yours?`Using bar ${p.bar+1} keeps the start at your cue A.`:`Using bar ${p.bar+1} puts the start at bar ${p.start+1}.`}</b><p>${n?`Enter goes straight on to ${esc(n.t.name)}, already playing.`:"This is the last one."}</p></div><span class="sp"></span><button class="btn" id="ownspot">Pick my own spot${K("O")}</button><button class="btn" id="nonefit">None of these${K("N")}</button><button class="btn" id="later">Later${K("L")}</button>${undoB}</div>`}
// The part of the settings and the track list for tracks with no cue C, with one way in
function waitingList(){const all=toPick().filter(x=>askable(x)),soon=REAL?.finder&&(study?.on||second?.on)?toPick().filter(x=>x.why==="").length:0,note=soon?`<p class="note" role="status">${plural(soon,"more track")} with no cue C still to listen to. ${all.length?"More may come.":"Then you can pick their drops."}</p>`:"";if(!all.length)return note;const n=waitingOnes().length,rank=x=>barOf(x)?2:DROPS.of(x.id)?1:0;
  return`<div class="wantb"><h2 class="gives">${n?"Waiting for you to pick the drop":"Drops you’ve decided"}</h2><span class="dim">These have no cue C${n?", so they can’t be mixed until you pick":""}.</span><span class="sp"></span><button class="btn${n?" go":""}" data-open-pick>${n?`Pick ${plural(n,"drop")}`:"Look again"}</button></div>
  <ul class="gives">${[...all].sort((a,b)=>rank(a)-rank(b)).map(x=>{const b=barOf(x),in_=SET.some(t=>idOf(t)===x.id);return`<li><b>${esc(x.t.name)}</b> <span>${x.t.bpm||Math.round(x.more.bpm*10)/10} · ${x.t.wheel}</span><em class="${b?"ok":""}">${b?`Picked: bar ${b}${x.t.real&&x.t.skip?". "+esc(x.t.skip):SINCE.has(x.id)?". Ready for the next set":in_?". In this set":""}`:DROPS.of(x.id)?"You said none fit. Left out":`Waiting: ${plural(x.more.maybe.length,"place")} to hear`}</em></li>`}).join("")}</ul>${note}`}
// The line that moves, in both pictures
function heads(){if(page!=="pick"||!PK?.got)return;const a=document.getElementById("headw"),b=document.getElementById("headn"),p=inHand();if(!a||!b)return;const at=barAtTime(PK.x.more,Loop.now()),W=+a.ownerSVGElement.getAttribute("width"),w=+b.ownerSVGElement.getAttribute("width"),in_=at>=p.bar-ROUND-.1&&at<=p.bar+ROUND+.1;
  for(const[e,x]of[[a,at*W/PK.bars],[b,(at-p.bar+ROUND)*w/(2*ROUND)]]){e.setAttribute("transform",`translate(${x.toFixed(1)} 0)`);e.style.visibility=in_?"":"hidden"}}
const pauseLoop=()=>{if(!PK?.got)return;if(Loop.run){Loop.stop();show("pick")}else hearPlace()};
function pickKeys(e){if(e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key.toLowerCase(),b=document.activeElement,onButton=b&&b.tagName==="BUTTON"&&$("#sheet").contains(b);
  if(k==="escape"){if(PK.own){e.preventDefault();PK.own=null;hearPlace();show("pick")}else closePick();return}
  if(k==="enter"){if(onButton&&b.dataset.hear===undefined)return;e.preventDefault();if(!e.repeat&&PK.x)use();return} // a button reached with Tab does what it says
  if(e.code==="Space"){e.preventDefault();if(!e.repeat)pauseLoop();return}
  if(PK.own&&(k==="arrowleft"||k==="arrowright")){e.preventDefault();return toOwn(PK.own.bar+(k==="arrowleft"?-1:1)*(e.shiftKey?4:1))}
  if(!PK.own&&PK.got&&(k==="arrowup"||k==="arrowdown")){e.preventDefault();const i=Math.max(0,Math.min(PK.places.length-1,PK.sel+(k==="arrowup"?-1:1)));if(i!==PK.sel)wayIn(i);return}
  if(e.repeat)return;if(/^[123]$/.test(k))wayIn(+k-1);else if(k==="o"){if(!PK.own&&PK.got)toOwn(inHand().bar)}else if(k==="n")noneFit();else if(k==="l")later();else if(k==="z")undoDrop()}
const holdFocus=()=>{const r=$("#sheet .rowp.on");if(r&&PK.seen!==PK.sel){PK.seen=PK.sel;r.scrollIntoView({block:"nearest"})}const b=PK?.hold&&$("#sheet "+PK.hold);if(b&&!b.disabled)b.focus({preventScroll:true})};
function pickClick(e,b){const d=b?.dataset||{};PK.hold=e.detail===0&&b?b.id?"#"+b.id:d.hear!==undefined?`[data-hear="${d.hear}"]`:d.step?`[data-step="${d.step}"]`:null:null; // pressed from the keyboard, so keep the place there
  if(!b){const s=e.target.closest("#whole");if(s&&PK?.own){const r=s.getBoundingClientRect();toOwn(Math.floor((e.clientX-r.left)/r.width*PK.bars))}return}
  if(b.id==="unpick")closePick();else if(d.goto!==undefined)openPick(REAL?+d.goto:d.goto);else if(d.hear!==undefined)wayIn(+d.hear);else if(d.use!==undefined)use(+d.use);else if(d.step)toOwn(PK.own.bar+ +d.step);
  else if(b.id==="ownspot")toOwn(inHand().bar);else if(b.id==="nonefit")noneFit();else if(b.id==="later")later();else if(b.id==="undrop")undoDrop();else if(b.id==="hush")pauseLoop();else if(b.id==="usespot")use();else if(b.id==="three"){PK.own=null;hearPlace();show("pick")}}
