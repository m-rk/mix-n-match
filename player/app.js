const P=new Player();let G=null,pk=[],focus=null,ready=false,waiting=null;const cacheEl={};
const set=(id,h)=>{if(cacheEl[id]!==h){cacheEl[id]=h;$(id).innerHTML=h}};
const shown=i=>Math.max(MOVES[i][1],MOVES[i][0]+1); // a one-beat move stays lit for a bar, so you can see what it did
function place(m){ // the move being made or coming next, and whether it's under way
  for(let i=0;i<MOVES.length;i++){if(m<MOVES[i][0]-1e-6)return{i,on:false};if(m<shown(i)-1e-6)return{i,on:true}}return{i:MOVES.length-1,on:false,over:true}}
const lastStarted=m=>{let k=0;MOVES.forEach((v,i)=>{if(m>=v[0]-1e-6)k=i});return k};
const current=m=>focus!==null&&m<MOVES[focus][0]?focus:lastStarted(m);
const plural=(n,w)=>n+" "+w+(n===1?"":"s");
function away(x){const beats=Math.max(1,Math.ceil(x*4-1e-6));return beats>=4?plural(Math.ceil(beats/4),"bar"):plural(beats,"beat")}
const pips=x=>{const b=Math.min(8,Math.ceil(x*4-1e-6));let s="";for(let k=0;k<8;k++)s+=`<i class="${k<8-b?"":"f"}${k===3?" o":""}"></i>`;return`<div class="pips" aria-hidden="true">${s}</div>`};
const mixAt=m=>{let k=0;MOVES.forEach(v=>{if(m>=v[0]-1e-6)k=v.mix});return k};
const names=()=>SET.length>6?SET.slice(0,5).map(t=>t.name).join(", then ")+`, and ${SET.length-5} more.`:SET.map(t=>t.name).join(", then ")+".";
function next(m){
  if(m>=M1-1e-6)return`<p class="top2"><span>The set is done</span></p><h1>Now try it on your decks</h1><p class="do">Watch a mix again if you like, then ${REAL?"make the same moves with these tracks":"play tracks of your own and make the same moves"}.</p><p class="why"><b>Time lost:</b> ${P.lost().lost_ms} ms in ${plural(Math.round(secs(M1)/60),"minute")}${P.lost().skipped_ms===null?"":`. <b>Sound dropped:</b> ${P.lost().skipped_ms} ms`}${COUNT.waits?`, and ${plural(COUNT.waits,"wait")} for a track`:""}.</p>`;
  if(!P.run&&m<=M0+1e-6)return`<p class="top2"><span>Before you start</span></p><h1>${plural(SET.length,"track")}, ${plural(Math.round(secs(M1)/60),"minute")}</h1><p class="do">${names()}</p><p class="why"><b>Sound:</b> use headphones or speakers. Phone and laptop speakers lose the bass.</p>`;
  let{i,on,over}=place(m),fin="",v=MOVES[i],h="",dots="";
  if(over)return`<p class="top2"><span>${MIXES.length===1?"The mix is":"All mixes"} done</span></p><h1>${SET[SET.length-1].name} <em>plays out</em></h1><p class="do">It’s at its own ${SET[SET.length-1].bpm} BPM, on its own.</p>`;
  if(on&&v[1]-v[0]>1&&i+1<MOVES.length&&v[1]===MOVES[i+1][0]&&v[1]-m<=2){fin=`Finishing ${v[3].toLowerCase()}`;i++;v=MOVES[i];on=false}
  if(!on){h="in "+away(v[0]-m);dots=pips(v[0]-m)}else if(v[1]-v[0]<1)h=m<v[1]?"now":"done";else h="for "+away(v[1]-m);
  return`<p class="top2"><span>${MIXES[v.mix].kind} · move ${v.k+1} of ${v.of} · ${v[2]}</span><span>${fin}</span></p><h1>${v[3]} <em>${h}</em></h1>${dots||'<div class="pips off"></div>'}<p class="do">${v[4]}</p><p class="why"><b>${v.k?"Why:":"Why this mix:"}</b> ${v[5]}</p>`;
}
function lights(m){
  const{i,on,over}=place(m),near=[];if(!over&&(P.run||m>M0)){near.push(i);const v=MOVES[i];if(on&&v[1]-v[0]>1&&i+1<MOVES.length&&v[1]===MOVES[i+1][0]&&v[1]-m<=2)near.push(i+1)}
  const S=new Set(),mv={};for(const n of near)for(const k of MOVES[n][6]){S.add(k);if(!mv[k])mv[k]=MOVES[n]}
  for(const d of[1,2])if(S.has(d+"play")&&held(d,m)&&m>=held(d,m).from+1)S.delete(d+"play");
  const f=(d,k,q,z)=>mv[d+k]?val(d,k,mv[d+k][q]+z):val(d,k,m);
  return{on:S,to:(d,k)=>f(d,k,1,0),from:(d,k)=>f(d,k,0,-1e-6)};
}
const move=(id,x,y,r)=>{const v=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`+(r===undefined?"":` rotate(${r.toFixed(1)}deg)`);if(cacheEl["t"+id]!==v){cacheEl["t"+id]=v;document.getElementById(id).style.transform=v}};
// light: only what slides along. The mixer and the words are drawn every other time
function paint(light=false){
  tend();mini();heads();P.tick();
  if(P.run&&P.ctx.state==="running"){const m=P.now();if(m>=M1-.002){P.pause();P.m=M1;focus=null;tell()}}
  if(page)return; // a sheet covers all of it
  const m=P.now(),L=lights(m);
  if(G){
    const x=G.X(m),w=Math.ceil(G.X(M1)),view=G.W-G.L,off=Math.min(0,Math.max(view-G.X(M1),view*.36-x));
    move("roll",off,0);move("head",x-1.25,0);move("past",x-w,0);move("pastin",w-x,0);
    for(const [k] of LANES){for(const d of[1,2])if(document.getElementById("dot"+d+k))move("dot"+d+k,1.25,G.lane(k,d,m))
      const b=L.on.has("1"+k)||L.on.has("2"+k);if(cacheEl["b"+k]!==b){cacheEl["b"+k]=b;document.getElementById("lab-"+k).classList.toggle("b",b)}}
    const p=place(m);MOVES.forEach((v,i)=>{const c=i===p.i&&!p.over?"on":m>=v[1]?"done":"";if(cacheEl["f"+i]!==c){cacheEl["f"+i]=c;$("#f"+i).setAttribute("class","flag "+c);$("#z"+i).setAttribute("class","zone "+c)}});
  }
  for(const d of[1,2]){const t=held(d,m);if(cacheEl["#jogs"])move("jog"+d,0,0,t?Math.max(0,Math.min(m,t.to)-t.from)*360%360:0)}if(light)return;
  const D=mixer(m,L,small(),!!P.run);if(cacheEl["#desk"]!==D.still){for(const k in cacheEl)if(k.startsWith("#dk"))delete cacheEl[k];set("#desk",D.still)}for(const k in D.parts)set("#dk"+k,D.parts[k]);set("#jogs",jogs(small()));titles(m);if(ready||waiting!==null){const h=waiting!==null?`<p class="top2"><span>One moment</span></p><h1>${REAL?"Getting the track ready…":"Making the music…"}</h1><p class="do">It carries on by itself.</p>`:next(m),w=h.indexOf('<p class="why">');set("#next",w<0?h:h.slice(0,w));set("#why",w<0?"":h.slice(w))}
  const b=Math.min(M1-1,Math.floor(m+1e-6)),q=Math.floor((m-Math.floor(m+1e-6)+1e-6)*4)+1;set("#count",`<span class="wide">${pace(m).toFixed(1)} BPM · </span>Bar <b>${b}</b>, beat <b>${Math.min(4,q)}</b>`);
  
  set("#play",(P.run?icon("M5 3v10M11 3v10")+"Pause":icon("M5 3l8 5-8 5z")+(m>=M1?"Play again":m>M0?"Play on":"Play"))+"<kbd>Space</kbd>");
  const c=current(m);set("#again",icon("M13 8a5 5 0 1 1-1.6-3.7M13 2v3h-3")+`<span><span class="wide">Watch this move again</span><span class="thin">Again</span></span><kbd>R</kbd>`);
}
const icon=p=>`<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${p}"/></svg>`;
// At most 60 times a second, and an even 30 while this computer can't keep 60 up
let drawn=0,seen=0,turns=0;
function loop(t){requestAnimationFrame(loop);frame(t-seen);seen=t;if(t-drawn<(PLAY.half?28:12))return;drawn=t;paint(!!P.run&&!PLAY.half&&++turns%2===1)}
// ---- how it's going, counted while it plays: seconds played, pictures asked for and how many came late (that many with two tracks on), steps
// over a twentieth of a second, and the most memory the sound and the page took. It's kept every half minute, so a set that's stopped early counts too
let PLAY={},late=[],ran=false,beat=0;const blank=()=>{PLAY={played_s:0,frames:0,late:0,late_two:0,late_most_ms:0,slow:0,slow_most_ms:0,sound_mb:0,page_mb:0};late=[]};blank();
function frame(gap){const on=!!P.run&&!page&&!document.hidden;if(on&&ran){const m=P.now(),two=MIXES.some(x=>m>=x.s&&m<x.s+x.bars),bad=gap>25;PLAY.frames++;if(bad){PLAY.late++;if(two)PLAY.late_two++;PLAY.late_most_ms=Math.max(PLAY.late_most_ms,Math.round(gap))}
  late.push(bad);if(late.length>=120){const n=late.filter(Boolean).length;late=[];rate(n>=40?1:n<=6?-1:0)}}ran=on}
// Two bad stretches of two seconds in a row, and it draws half as often. After enough good ones it tries the full rate again, and waits longer each time
function rate(v){const h=PLAY.half?-1:1;PLAY.run=v===h?(PLAY.run||0)+1:0;if(PLAY.run<(PLAY.half?PLAY.hold||5:2))return;if(!PLAY.half)PLAY.hold=(PLAY.hold||2.5)*2;PLAY.half=!PLAY.half;PLAY.run=0}
function watch(){const t=performance.now()/1000,gap=t-beat,on=!!P.run;beat=t;tend();P.tick();
  if(on){PLAY.played_s+=gap;PLAY.sound_mb=Math.max(PLAY.sound_mb,Math.round(P.held()));PLAY.page_mb=Math.max(PLAY.page_mb,Math.round((performance.memory?.usedJSHeapSize||0)/1e6))}
  if(PLAY.played_s&&(on?PLAY.played_s-(PLAY.told||0)>=30:watch.on)){PLAY.told=PLAY.played_s;tell()}watch.on=on}
setInterval(watch,1000);addEventListener("pagehide",()=>{if(PLAY.played_s)tell()});
try{new PerformanceObserver(l=>{if(P.run)for(const e of l.getEntries()){PLAY.slow++;PLAY.slow_most_ms=Math.max(PLAY.slow_most_ms,Math.round(e.duration))}}).observe({type:"longtask"})}catch(e){}
// Who's on each player, and what they're doing
function titles(m){for(const d of[1,2]){const t=held(d,m);let h="",p="Nothing loaded yet";if(t){h=t.name;const mix=MIXES.find(x=>m>=x.s-READY&&m<x.s+x.bars),r=t.bpm*(1+val(d,"tempo",m)),st=m<t.from?"Getting ready":m>=t.to?"Finished":mix?(mix.o===t?"Going out":"Coming in"):"Playing";
  p=st+`<span class="wide"> · ${t.wheel}, ${t.key} · ${Math.abs(r-t.bpm)<.05?t.bpm+" BPM":`${t.bpm} BPM, ${r<t.bpm?"slowed":"sped up"} to ${r.toFixed(1).replace(".0","")}`}</span>`}
  set("#n"+d,h||"–");set("#p"+d,p);set("#s"+d,h||"–")}
  const i=mixAt(m),here=m>=MIXES[i].s-READY-LEAD-.01&&m<MIXES[i].s+MIXES[i].bars;set("#where",here?`Mix ${i+1} of ${MIXES.length}`:`${plural(SET.length,REAL?"track":"made-up track")}, ${plural(MIXES.length,"mix").replace("mixs","mixes")}`);$("#nextmix").disabled=!MIXES.some(x=>x.s-READY-LEAD>m+.01)}
const LEAD=2; // bars to get ready in
async function go(i,play){focus=i;const m=Math.max(M0,MOVES[i][0]-LEAD);if(play)playAt(m);else{P.pause();P.m=m}}
const toggle=()=>{if(waiting!==null){P.m=waiting;waiting=null;return}if(!ready)return;if(P.run)P.pause();else playAt(P.m>=M1-.01?M0:P.m)};
const again=()=>ready&&go(current(P.now()),true),back=()=>{if(ready)go(Math.max(0,current(P.now())-1),!!P.run)};
function speed(s){if(P.speed===s)return;const on=!!P.run||waiting!==null,m=waiting!==null?waiting:P.now();if(P.run)P.pause();waiting=null;P.speed=s;P.m=m;chips();poke();if(on)playAt(m)}
function chips(){$("#full").setAttribute("aria-pressed",P.speed===1);$("#half").setAttribute("aria-pressed",P.speed===2)}
const small=()=>innerWidth<760;
// Keep room below the picture for the longest text in this set, so the picture never changes height while it plays
function room(){const N=$("#next"),Y=$("#why");N.style.minHeight=Y.style.minHeight="";if(small())return;
  const box=document.createElement("div");box.style.cssText=`position:absolute;visibility:hidden;left:0;top:0;width:${N.clientWidth}px`;const all=names();
  const a=MOVES.map(v=>[v[3]+" in 29 bars",v[4]]).concat([["Tracks",all]]).map(([t,d])=>`<div class="ra"><p class="top2"><span>x</span></p><h1>${t}</h1><div class="pips"></div><p class="do">${d}</p></div>`),b=MOVES.map(v=>`<div class="rb"><p class="why"><b>Why this mix:</b> ${v[5]}</p></div>`);
  box.innerHTML=a.concat(b).join("");document.body.append(box);const most=c=>Math.max(...[...box.querySelectorAll(c)].map(e=>e.getBoundingClientRect().height));const A=most(".ra"),B=most(".rb");box.remove();
  N.style.minHeight=Math.ceil(A+parseFloat(getComputedStyle(N).paddingTop))+"px";Y.style.minHeight=Math.ceil(B+parseFloat(getComputedStyle(Y).paddingTop)+4)+"px"}
function size(){if(!SET.length)return;for(const k in cacheEl)delete cacheEl[k];const e=$("#score");e.innerHTML="";room();const h=small()?Math.max(204,Math.min(290,innerHeight*.312)):Math.max(330,e.clientHeight);G=buildScore(e.clientWidth,Math.floor(h),pk,small());
  MOVES.forEach((v,i)=>{const f=$("#f"+i);f.onclick=()=>go(i,!!P.run);f.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();go(i,!!P.run)}}});paint()}
$("#play").onclick=toggle;$("#again").onclick=again;$("#back").onclick=back;$("#full").onclick=()=>speed(1);$("#half").onclick=()=>speed(small()&&P.speed===2?1:2);
addEventListener("keydown",e=>{if(!$("#sheet").hidden){if(page==="pick")pickKeys(e);else if(e.key==="Escape")shut();else if(page==="check")checkKeys(e);else if(page==="track")trackKeys(e);return}if(e.metaKey||e.ctrlKey||e.altKey)return;if(e.code==="Space"){e.preventDefault();if(!e.repeat)toggle()}else if(e.key==="ArrowLeft"){e.preventDefault();back()}else if(e.key==="r"||e.key==="R")again()});
addEventListener("keyup",e=>{if(e.code==="Space"&&$("#sheet").hidden)e.preventDefault()}); // Space is always play and pause, even with a button in focus
let was=0;addEventListener("resize",()=>{if(innerWidth===was&&small())return;was=innerWidth;size();if(page==="pick")show("pick")});
// ---- making tracks: in the background, only the ones coming up, so a long set doesn't fill the memory
const AHEAD=()=>REAL?2:3;let batch=0,busy=false,hand=null;
const around=m=>{let i=SET.findIndex(t=>t.to>m);return i<0?SET.length-1:i};
const needed=m=>{const i=around(m);return SET.slice(i,i+AHEAD()).map(t=>t.i)};
const here=()=>waiting!==null?waiting:P.now();
// Everything heard at m, or about to be, has been made
const canPlay=m=>SET.every(t=>!(t.from<=m+1&&t.to>m)||P.has(P.speed,t.i,m));
let calls=0,eased=false,ease=()=>{};const pending=new Map();
function worker(){ // the same code in the background. Where a page may not do that, it's made here instead
  if(hand)return hand;let w=null;try{w=new Worker(URL.createObjectURL(new Blob([$("#lib").textContent+";let easy=false,last=Promise.resolve(),n=0;const wait=ms=>new Promise(r=>setTimeout(r,ms)),rest=()=>easy?wait(30):++n%8?0:wait(0);onmessage=e=>{if('easy'in e.data){easy=e.data.easy;return}const{id,q}=e.data;last=last.then(async()=>{if(q.LEGS)({LEGS,PACE}=q);try{const v=await job(q,rest,s=>postMessage({id,s},s.x.map(c=>c.buffer)));postMessage({id,v},v.x?[v.x[0].buffer,v.x[1].buffer]:[])}catch(x){postMessage({id,bad:String(x)})}})}"],{type:"text/javascript"})));
    w.onmessage=e=>{const c=pending.get(e.data.id);if(e.data.s)return c&&c[2]&&c[2](e.data.s);pending.delete(e.data.id);if(c)e.data.bad?c[1](Error(e.data.bad)):c[0](e.data.v)};w.onerror=e=>{e.preventDefault&&e.preventDefault();w=null;for(const c of pending.values())c[1](Error("no worker"));pending.clear()}}catch(e){}
  const main=(q,piece)=>job(q,()=>new Promise(r=>setTimeout(r)),piece);
  ease=on=>{if(w&&on!==eased)w.postMessage({easy:eased=on})};
  return hand=async(q,give=[],piece)=>{if(!w)return main(q,piece);try{return await new Promise((ok,no)=>{const id=++calls;pending.set(id,[ok,no,piece]);w.postMessage({id,q},give)})}catch(e){if(w||give.length)throw e;return main(q,piece)}};
}
const work=(q,give,piece)=>worker()(q,give,piece);
// A track of the set, made or fetched, fitted to the set's pace
async function fitted(t,slow,piece){const q={t,slow,LEGS,PACE};if(!t.real)return work(q,[],piece);const pcm=await decoded(t.k);return work({...q,pcm,sr:SR},pcm.map(x=>x.buffer),piece)}
// Let go of what's been played, before anything new is made. The track that just ended keeps its last mix, to watch a move again
async function tidy(){const c=around(here());for(const t of SET)if(t.i<c-1||t.i>=c+AHEAD())P.drop(t.i);if(c)await P.trim(c-1,MIXES[c-1].s-LEAD-.5)}
async function poke(){
  if(busy)return;busy=true;
  for(;;){await tidy();const now=batch,sp=P.speed,i=needed(here()).find(i=>!P.has(sp,i,here()));if(i===undefined)break;
    const s={};let got;easier();try{got=await fitted(SET[i],sp,x=>{if(now===batch)P.fill(s,x)})}catch(e){if(now!==batch)continue;COUNT.failed++;busy=false;return broken(SET[i])}
    if(now!==batch)continue; // the settings changed meanwhile
    P.prepare(sp,i,s);if(!pk[i]){pk[i]=got.p;const e=$("#wv"+i);if(e)for(const x of G.one(SET[i])){e.insertAdjacentHTML("beforeend",x);if(P.run){await new Promise(r=>setTimeout(r,30));if(now!==batch||!e.isConnected)break}}else size()}
    if(!ready){ready=true;document.body.classList.add("ready")}
    if(waiting!==null&&canPlay(waiting)){const m=waiting;waiting=null;P.play(m)}}
  busy=false;
}
function broken(t){P.pause();const m=waiting;waiting=null;if(m!==null)P.m=m;$("#sheet").innerHTML=`<div class="shead"><h1 id="sheett" tabindex="-1">${esc(t.name)} can’t be read any more</h1></div><p>Its file may have moved, or the helper has stopped. If its window is closed, start mix n match again. If not, pick the playlist again.</p><p><button class="btn go" data-open-lists>Pick a playlist</button></p>`;delete HEARD[t.k];$("#sheet").hidden=false;page="lost";document.body.classList.add("over");$("#sheett").focus()}
const fresh=()=>{P.fresh();blank();COUNT.waits=COUNT.failed=0}; // count the lost time and waits from here
function playAt(m){if(m<=M0+.01){P.pause();fresh()}P.m=m;if(canPlay(m)){waiting=null;P.play(m)}else{if(P.run)P.pause();P.m=waiting=m}poke()}
// While it plays: get the next tracks made, and if one isn't ready in time, wait for it rather than play a hole
// Work goes slowly while music plays, unless a track is needed soon
const easier=()=>{const m=here();ease(!!P.run&&!SET.some(t=>t.from>m&&t.from<m+12&&!P.has(P.speed,t.i)))};
let told=-1;function tend(){easier();if(!P.run)return;const m=P.now(),i=around(m);if(i!==told){told=i;poke()}if(!canPlay(Math.max(m-.5,P.run.m))&&m<M1-1){COUNT.waits++;P.pause();waiting=m;poke()}}
// ---- settings and the track list, over the Coach screen
let want=structuredClone(DEFAULTS),draft=null;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const time=s=>Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0");
const card=(k,v,on,name,say,many)=>`<button class="card" role="${many?"checkbox":"radio"}" aria-checked="${on}" data-k="${k}" data-v="${v}"><b>${name}</b>${many?`<em>${on?"On":"Off"}</em>`:""}<span>${say}</span></button>`;
const library=()=>REAL?REAL.tracks:madeUp(LIBRARY,DROPS);
function settingsPage(){const d=draft,g=choose(library(),d);
  return`<div class="shead"><h1 id="sheett" tabindex="-1">What should it play?</h1><span class="sp"></span><span class="dim wide">This starts a new set.</span>${REAL?`<button class="btn" data-to-check>To check${undecided().length?" · "+undecided().length:""}</button><button class="btn" data-open-lists>Other playlist</button>`:""}${REAL&&!REAL.on?"":'<button class="btn" data-shut>Cancel</button>'}<button class="btn go" id="use" ${g.set.length>1?"":"disabled"}>Use these</button></div>
  ${REAL?summary()+secondSay():""}<div class="cols"><div class="box"><h2>Genre</h2><p>Pick as many as you like.</p><div class="row">${genresOf(library()).map(x=>`<button class="chip" role="checkbox" aria-checked="${d.genre.includes(x)}" aria-pressed="${d.genre.includes(x)}" data-k="genre" data-v="${esc(x)}">${esc(x)}</button>`).join("")}</div>
   <h2>Harmonic tolerance</h2><p>How far the next key can be from this one.</p><div role="radiogroup" aria-label="Harmonic tolerance">${Object.entries(KEYS).map(([k,v])=>card("keys",k,d.keys===k,v[0],v[2])).join("")}</div></div>
  <div class="box"><h2>Transitions to use</h2><p>Turn off any you don’t want to practise.</p>${kindsFor(library()).map(k=>[k,KINDS[k]]).map(([k,v])=>card("kinds",k,d.kinds.includes(k),v.name,v.say,true)).join("")}</div>
  <div class="box"><h2>Pace</h2><p>How soon it moves on.</p><div role="radiogroup" aria-label="Pace">${Object.entries(PACES).map(([k,v])=>card("pace",k,d.pace===k,v[0],v[1].say)).join("")}</div><h2>Tracks in the set</h2><div class="row">${[3,5,8,...(REAL?[ALL]:[])].map(n=>`<button class="chip" role="radio" aria-checked="${d.tracks===n}" aria-pressed="${d.tracks===n}" data-k="tracks" data-v="${n}">${n===ALL?"All that fit":n}</button>`).join("")}</div></div></div>
  <h2 class="gives">${g.set.length>1?`This plays ${plural(g.set.length,"track")}`:"Nothing to mix yet"}</h2>${g.say.map(x=>`<p class="note">${esc(x)}</p>`).join("")}<ol class="gives">${(g.set.length>1?g.set:[]).map((t,i)=>`<li><b>${esc(t.name)}</b> <span>${t.bpm} · ${t.wheel}</span>${i?`<em>${KINDS[g.mixes[i-1].kind].name}</em>`:"<em>Starts</em>"}</li>`).join("")}</ol>${waitingList()}${REAL?confirmed()+leftOut():""}`}
function listPage(){const m=here(),c=around(m),rest=library().filter(t=>!SET.some(x=>idOf(x)===idOf(t))&&!SINCE.has(idOf(t))),last=SET[SET.length-1];
  const no=t=>t.late?"Ready since this set was made":!want.genre.includes(t.genre)?"Not a genre you picked":t.drops[0].sure<SURE?"Not sure where the drop is":!SET.some(x=>steps(x.wheel,t.wheel)<=KEYS[want.keys][1]&&Math.abs(x.bpm/t.bpm-1)<=TEMPO)?"Key or tempo too far":"Another track fitted better";
  return`<div class="shead"><h1 id="sheett" tabindex="-1">Track list</h1><span class="sp"></span><button class="btn" data-shut>Close</button></div>
  <div class="tw"><table><thead><tr><th>Starts</th><th>Track</th><th>BPM</th><th>Key</th><th>Mix in</th><th>Why this mix</th><th></th></tr></thead><tbody>${SET.map((t,i)=>{const x=MIXES[i-1];return`<tr class="${i===c?"cur":""}"><td>${time(secs(t.from))}</td><td><b class="d${t.deck}">${esc(t.name)}</b><small>${esc(t.artist||t.genre)}, on ${t.deck}</small></td><td>${t.bpm}</td><td>${t.wheel}</td><td>${x?`${x.kind}<small>${x.bars} bars</small>`:"Starts the set"}</td><td class="wy">${x?esc(x.why):""}</td><td>${x?`<button class="chip" data-mix="${i-1}">Go to mix</button>`:""}</td></tr>`}).join("")}</tbody></table></div>
  ${REAL?source()+secondSay():""}${NOTES_ON_SET.map(x=>`<p class="note">${esc(x)}</p>`).join("")}
  ${waitingList()}<h2 class="gives">Not in this set</h2><ul class="gives">${rest.map(t=>`<li><b>${esc(t.name)}</b> <span>${t.bpm} · ${t.wheel}</span><em>${no(t)}</em></li>`).join("")||"<li>Every track that can be mixed is in it.</li>"}</ul>${REAL?confirmed()+leftOut():""}`}
// ---- the fixes, one row for each track. Click one, or use the arrows, then accept or skip it
let FIXES=LIBRARY.flatMap(fixesFor),choices=new Choices(),picked=null,only=0;const all=()=>REAL?REAL.all:LIBRARY,fields=()=>REAL?REAL_FIELDS:FIELDS;
const undecided=(s=0)=>FIXES.filter(x=>!x.look&&!choices.of(x.id)&&(!s||x.sure===s)),fix=id=>FIXES.find(x=>x.id===id);
function counts(){$("#left").textContent=undecided().length?" · "+undecided().length:""}
// Tracks in this set come first, in the order they play. Tracks with no more than places to hear come last
const inSet=t=>REAL&&!REAL.on?null:SET.find(x=>idOf(x)===idOf(t)),rows=()=>{const s=all().filter(inSet).sort((a,b)=>inSet(a).i-inSet(b).i),r=[...s,...all().filter(t=>!inSet(t))].map(t=>[t,FIXES.filter(x=>x.of===idOf(t))]),has=([t,f])=>f.some(x=>!only||x.sure===only);return[...r.filter(has),...(only?[]:r.filter(x=>!has(x)&&(x[0].places?.length||asked(x[0]))))]};
const lockedOne=x=>REAL&&REAL.all.some(t=>t.k===x.of&&t.locked); // never accepted with the others
const order=()=>rows().flatMap(([,f])=>f.filter(x=>!only||x.sure===only));
function cell(x){const v=choices.of(x.id),off=only&&x.sure!==only,gone=isSent(x.id);return`<button class="fix s${x.sure}${v?" "+v:""}${gone?" sent":""}${x.look?" look":""}" ${off?"disabled":""} data-fix="${esc(x.id)}" data-f="${x.field}" tabindex="${x.id===picked?0:-1}" aria-pressed="${x.id===picked}" aria-label="${esc(`${fields()[x.field]}: now ${x.now}, suggested ${x.to}. ${gone?"Sent":v==="yes"?"Accepted":v?"Skipped":x.look?"Only to look at":SURENESS[x.sure]}`)}"><i>${gone?"Sent":v==="yes"?"Accepted":v?"Skipped":esc(x.now)}</i><b>${esc(v==="no"?x.now:x.to)}${x.sure===1&&!v?"?":""}</b></button>`}
function checkPage(){const list=order();if(!list.some(x=>x.id===picked))picked=(list.find(x=>!x.look&&!choices.of(x.id))||list[0]||{}).id||null;
  const left=undecided(),F=fields(),sure=undecided(3).filter(x=>!lockedOne(x)),p=picked&&fix(picked),v=p&&choices.of(p.id),yes=FIXES.filter(x=>choices.of(x.id)==="yes").length;
  return`<div class="shead"><h1 id="sheett" tabindex="-1">${left.length?`${left.length} ${left.length===1?"fix":"fixes"} to check`:REAL&&(study?.on||!FIXES.length)?"Nothing to check"+(study?.on?" yet":""):"All checked"}</h1><span class="sp"></span><button class="btn go" id="allsure" ${sure.length?"":"disabled"}>Accept ${sure.length?`the ${sure.length} we’re sure of`:"the sure ones"}</button>${waitingOnes().length?`<button class="btn wait" data-open-pick>Pick ${plural(waitingOnes().length,"drop")}</button>`:""}${sendButton()}<button class="btn" data-shut>Close</button></div>
  ${REAL&&!REAL.on?"":'<div class="mini"><button class="btn sm" id="miniplay"></button><p id="mini"></p></div>'}
  ${REAL?aboutFixes():'<p class="dim">Examples for the made-up tracks. Nothing is sent to rekordbox, and your choices last until you close this page.</p>'}
  <div class="row flt" role="group" aria-label="Show">${[0,3,2,1].filter(s=>!REAL||s!==1).map(s=>`<button class="chip" data-only="${s}" aria-pressed="${only===s}">${s?SURENESS[s]:"All"} ${undecided(s).length}</button>`).join("")}</div>
  <div class="tw"><table class="fixes${REAL?" few":""}"><thead><tr><th>Track</th>${Object.values(F).map(n=>`<th>${n}</th>`).join("")}</tr></thead><tbody>${rows().map(([t,f])=>{const s=inSet(t);return`<tr><td><button class="lk" data-track="${esc(idOf(t))}"><b class="${s?"d"+s.deck:""}">${esc(t.name)}</b></button><small>${t.locked?'<span class="lock">Locked.</span> ':""}${s?"In this set, on "+s.deck:REAL?esc(t.artist||t.genre):t.genre}</small></td>${Object.keys(F).map(k=>{const x=f.find(x=>x.field===k);const w=!x&&dropCell(t,k);if(w)return w;if(!x&&k==="cue"&&t.places?.length)return placesCell(t);return`<td class="${x?"":"fine"}" data-n="${F[k]}">${x?cell(x):REAL?"–":"OK"}</td>`}).join("")}</tr>`}).join("")}</tbody></table></div>
  <div class="pick">${p?`<div><b>${esc(p.track)}, ${F[p.field].toLowerCase().replace("bpm","BPM")}:</b> ${esc(p.now)} → <b>${esc(p.to)}</b> <em>${isSent(p.id)?"Sent to the made-up library":v==="yes"?"Accepted":v?"Skipped":p.look?"Only to look at":SURENESS[p.sure]}</em><p>${esc(p.why)}${REAL?.sends&&p.hold?` Can’t be sent yet: ${esc(p.hold)}.`:""}</p></div>`:"<div>Nothing to show here.</div>"}<span class="sp"></span><button class="btn go" id="yes" ${p&&v!=="yes"&&!p.look&&!isSent(p.id)?"":"disabled"}>Accept <kbd>A</kbd></button><button class="btn" id="no" ${p&&v!=="no"&&!p.look&&!isSent(p.id)?"":"disabled"}>Skip <kbd>S</kbd></button><button class="btn" id="undo" ${undoable()?"":"disabled"}>Undo <kbd>Z</kbd></button><span class="dim wide">${yes} accepted</span></div>`}
function pick(id,see=true){picked=id;show("check");const b=[...document.querySelectorAll("#sheet .fix")].find(b=>b.dataset.fix===id);if(b){b.focus({preventScroll:true});if(see)b.scrollIntoView({block:"nearest",inline:"nearest"})}counts()}
function decide(what){if(!picked||fix(picked).look||isSent(picked))return;const list=order(),i=list.findIndex(x=>x.id===picked);if(choices.of(picked)!==what)choices.say([picked],what);const n=[...list.slice(i+1),...list.slice(0,i)].find(x=>!x.look&&!choices.of(x.id));pick(n?n.id:picked)} // then on to the next one
function undo(){if(!undoable())return;const id=choices.undo();if(!id)return;if(only&&fix(id).sure!==only)only=0;pick(id)}
function step(dx,dy){const R=rows().map(([,f])=>f.filter(x=>!only||x.sure===only)),r=R.findIndex(f=>f.some(x=>x.id===picked));if(r<0)return;const keys=Object.keys(fields()),c=R[r].findIndex(x=>x.id===picked);
  if(dx){const l=R.flat(),n=l[l.findIndex(x=>x.id===picked)+dx];if(n)pick(n.id)}else{const row=R[r+dy];if(row){const at=keys.indexOf(R[r][c].field);pick([...row].sort((a,b)=>Math.abs(keys.indexOf(a.field)-at)-Math.abs(keys.indexOf(b.field)-at))[0].id)}}}
// A track with no cue C: its drop is picked by ear, never accepted here, and its start waits for that
const asked=t=>{const x=asking(t);return x&&askable(x)?x:null};
function dropCell(t,k){const x=(k==="start"||k===(REAL?"cue":"drop"))&&asked(t);if(!x)return"";const v=DROPS.of(x.id),b=barOf(x),n=plural(x.more.maybe.length,"place");
  if(k==="start")return x.A!==undefined?"":`<td class="fine" data-n="${fields()[k]}">${b?"From your pick":v?"–":"After the drop"}</td>`;
  return`<td data-n="${fields()[k]}"><button class="fix${v?" set":" wait"}" data-open-pick="${esc(x.id)}" aria-label="${esc(`${t.name}, drop: ${v?saysOf(x)+". Change it":"no cue C. Pick from "+n}`)}"><i>No cue C</i><b>${v?saysOf(x):"Pick from "+x.more.maybe.length}</b></button></td>`}
// Where the drop may be, when nobody can be asked about it: with no key, say, the track can't be mixed anyway
const placesCell=t=>`<td class="fine places" data-n="${REAL_FIELDS.cue}"><i>No cue C. Maybe at</i><b>${listed([...t.places].sort((a,b)=>a.time-b.time).map(p=>moment(p.time).slice(0,-2)))}</b></td>`;
function aboutFixes(){const n=REAL.all.filter(t=>t.fixes&&!t.fixes.length&&!t.places.length).length,no=REAL.all.filter(t=>t.mute||!t.can).length,s=study;
  return`<p class="dim">Worked out on this computer, for ${esc(REAL.name)}. ${REAL.sends?"What you accept waits here until you send it, and it’s sent to a made-up library only":"Accepting is remembered here only"}: rekordbox, your export and your music don’t change, and mixes still use rekordbox’s own grid and cues, or the drop you picked where there’s no cue C.${REAL.keeps?"":" Your choices last until you stop the helper."}</p><p class="${REAL.locks?"dim":"note"}">${lockSay()}</p>
  ${!REAL.finder?'<p class="note">Suggestions need the beat finder, which isn’t set up. The details page says how.</p>':`<p class="note" role="status">${second?.on||s?.on?`Still listening${s?.on?`: ${s.at} of ${plural(s.of,"track")} done`:""}. More may come.${REAL.on?" It waits while music plays.":""} `:s?.failed||second?.failed&&!s?"The beat finder stopped working, so some tracks weren’t checked. ":""}${n?`${plural(n,"track")} with no suggestion: nothing’s wrong that we can hear, or we can’t be sure. A dash means the same.`:""}${no&&!s?.on?` ${plural(no,"track")} couldn’t be listened to.`:""}</p>`}${saveFailed?'<p class="note">Your last choice couldn’t be saved, so it may be gone next time.</p>':""}`}
function checkKeys(e){if(e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key.toLowerCase(),d={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[k];
  if(d){e.preventDefault();step(...d)}else if(e.code==="Space"){e.preventDefault();if(!e.repeat&&(!REAL||REAL.on)){toggle();mini()}}else if(e.repeat)return;else if(k==="a")decide("yes");else if(k==="s")decide("no");else if(k==="z")undo()}
// What's playing, in one line, while the table is open
function mini(){if(page!=="check")return;const e=$("#mini"),b=$("#miniplay");if(!e||!SET.length)return;const m=here(),{i,on,over}=place(m),v=MOVES[i],t=[1,2].filter(d=>held(d,m)&&sounding(d,m)).map(d=>`<b class="d${d}">${esc(held(d,m).name)}</b>`).join(" and "),s=(t||"Nothing playing")+(over?". No more moves.":`. ${v[3]} ${on?"now":"in "+away(v[0]-m)}.`);if(e.innerHTML!==s)e.innerHTML=s;const w=P.run||waiting!==null?"Pause":"Play on";if(b.textContent!==w)b.textContent=w}
let opener=null,page=null;
function show(which){if(!page)opener=document.activeElement;page=which;const e=$("#sheet"),top=e.scrollTop;if(which==="settings"&&!draft)draft=structuredClone(want);e.innerHTML=which==="pick"?pickPage():which==="playlists"?playlistsPage():which==="settings"?settingsPage():which==="check"?checkPage():which==="track"?trackPage():which==="send"?sendPage():listPage();e.hidden=false;e.scrollTop=top;if(which==="pick")holdFocus();mini();document.body.classList.add("over")}
function shut(){if(page==="track"||page==="send")return sending?undefined:(show("check"),$("#sheett").focus());if(page==="check"&&REAL&&!REAL.on)return show("settings"),$("#sheett").focus(); // back to choosing what to play
  if(page==="lost"||REAL&&!REAL.on||served&&!REAL)return; // nothing to go back to yet
  $("#sheet").hidden=true;page=draft=null;document.body.classList.remove("over");if(opener)opener.focus();opener=null}
function start(w){if(PLAY.played_s)tell();want=w;SINCE.clear();if(REAL)for(const t of REAL.tracks)t.late=false;batch++;P.pause();fresh();waiting=null;P.clear();P.m=M0;focus=null;told=-1;pk=[];ready=false;document.body.classList.remove("ready");for(const k in cacheEl)delete cacheEl[k];plan(want,library());size();poke()}
$("#sheet").addEventListener("click",e=>{const b=e.target.closest("button");if(page==="pick")return pickClick(e,b);if(!b||trackClick(b))return;if(b.dataset.openPick!==undefined)return openPick(b.dataset.openPick===""?undefined:REAL?+b.dataset.openPick:b.dataset.openPick);
  if(b.dataset.shut!==undefined)return shut();if(b.id==="use"){const w=draft;if(REAL)REAL.on=true;shut();return start(w)}
  if(b.dataset.toCheck!==undefined){show("check");return $("#sheett").focus()}
  if(b.dataset.openLists!==undefined){draft=null;loading=null;return show("playlists")}if(b.dataset.list!==undefined)return pickList(+b.dataset.list);if(b.id==="stoplist"){turnOf++;loading=null;return show("playlists")}
  if(b.dataset.fix)return pick(b.dataset.fix,false);if(b.dataset.only!==undefined){only=+b.dataset.only;show("check");$(`#sheet [data-only="${only}"]`).focus();return}
  if(b.id==="yes")return decide("yes");if(b.id==="no")return decide("no");if(b.id==="undo")return undo();if(b.id==="miniplay"){toggle();return mini()}if(b.id==="allsure"){choices.say(undecided(3).filter(x=>!lockedOne(x)).map(x=>x.id),"yes");return pick(picked,false)}
  if(b.dataset.mix!==undefined){const k=+b.dataset.mix;shut();return toMix(k)}
  const{k,v}=b.dataset;if(!k)return;if(k==="genre"||k==="kinds"){const a=draft[k];draft[k]=a.includes(v)?a.filter(x=>x!==v):[...a,v]}else draft[k]=k==="tracks"?+v:v;
  show("settings");const q=$(`#sheet [data-k="${k}"][data-v="${v}"]`);if(q)q.focus()});
$("#sheet").addEventListener("input",e=>{if(e.target.id!=="find")return;const q=e.target.value.toLowerCase();$("#sheet").querySelectorAll(".lists li").forEach(l=>{l.hidden=!l.textContent.toLowerCase().includes(q)})});
$("#sheet").addEventListener("keydown",e=>{if(e.key!=="Tab")return;const f=[...$("#sheet").querySelectorAll('button:not([disabled]):not([tabindex="-1"])')];if(!f.length)return;const a=document.activeElement;if(e.shiftKey&&a===f[0]){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&a===f[f.length-1]){e.preventDefault();f[0].focus()}});
document.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>{show(b.dataset.open);$("#sheett").focus()});
const toMix=k=>go(MOVES.findIndex(v=>v.mix===k),true);
$("#nextmix").onclick=()=>{const m=here(),k=MIXES.findIndex(x=>x.s-READY-LEAD>m+.01);if(k>=0)toMix(k)};
(async()=>{if(document.fonts)await document.fonts.ready;was=innerWidth;counts();plan(want,library());size();loop();if(served)openLists();else poke()})();
