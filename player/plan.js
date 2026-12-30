// A made-up library, described the way the track analysis describes a track: tempo, beat 1, start and drops, each with
// how sure it is. Bars count from 0 at the track's first beat 1. `out` is where it starts to empty.
const barSecs=(bpm,b)=>b*240/bpm;
const KEYNAMES={A:["","G# minor","Eb minor","Bb minor","F minor","C minor","G minor","D minor","A minor","E minor","B minor","F# minor","Db minor"],B:["","B major","F# major","Db major","Ab major","Eb major","Bb major","F major","C major","G major","D major","A major","E major"]};
const keyName=w=>KEYNAMES[w.slice(-1)][+w.slice(0,-1)];
function track(name,genre,wheel,bpm,style,o={}){const intro=o.intro||16,build=o.build||16,drop=o.drop||24,outro=o.outro||32,d=intro+build;
  return{name,genre,wheel,key:keyName(wheel),bpm,bpm_sure:o.sure||.97,style,p:0,one:0,one_sure:.95,bars:d+drop+outro,out:d+drop,start:barSecs(bpm,0),drops:[{time:barSecs(bpm,d),bar:d,sure:o.dropSure||.9}],
    sections:[["Intro",0,intro],["Build",intro,d],["Drop",d,d+drop],["Outro",d+drop,d+drop+outro]]}}
const LIBRARY=[
 track("Paper Lanterns","House","8A",124,1),track("Low Tide Signal","House","9A",126,2),track("Glass Harbour","House","10A",128,3),track("Second Kettle","House","8B",125,2),track("Orchard Lights","House","7A",123,3),
 track("Velvet Turnstile","House","4A",124,1),track("Nine Umbrellas","House","9B",127,3),track("Warm Static","House","3A",122,2,{intro:8}),
 track("Copper Hours","Disco","8A",118,3),track("Mirror Weather","Disco","9A",120,1),track("Sunday Chrome","Disco","8B",119,2),track("Peach Telephone","Disco","10A",121,3),track("Roller Door","Disco","7B",117,1,{outro:16}),track("Slow Comet","Disco","5A",116,2),
 track("Concrete Garden","Techno","6A",132,1),track("Night Freight","Techno","7A",134,2),track("Signal Mast","Techno","8A",135,1),track("Iron Weather","Techno","6B",133,3),track("Ninth Platform","Techno","5A",136,2,{intro:8}),track("Black Kettle","Techno","12A",134,1),
 track("Quiet Voltage","Techno","9A",131,3,{outro:16}),track("Borrowed Ladder","House","6A",125,1,{dropSure:.41}),track("Tin Parade","Disco","9B",122,2),track("Low Lamp","House","8A",126,3)];
const genresOf=lib=>[...new Set(lib.map(t=>t.genre))],GENRES=genresOf(LIBRARY),idOf=t=>t.k??t.name;
// How far apart two keys are on the wheel: 0 the same, 1 a neighbour, and so on
function steps(a,b){const n=x=>+x.slice(0,-1),d=Math.abs(n(a)-n(b)),r=Math.min(d,12-d);return r+(a.slice(-1)===b.slice(-1)?0:1)}
const KEYS={same:["Same key only",0,"8A into 8A"],close:["Close",1,"One step round the wheel, or the relative key"],wide:["Adventurous",2,"Two steps, for a lift in energy"],any:["Any key",12,"Some mixes will clash"]};
const PACES={quick:["Quick",{say:"Moves on 16 bars after each drop, with the shortest mix that fits",play:16,length:1}],normal:["Normal",{say:"Plays each drop out, and takes turns between kinds of mix",play:24,length:2}],long:["Long",{say:"Plays each drop out, with the longest mix that fits",play:24,length:3}]};
const ALL=999; // as many tracks as will mix
const TEMPO=.04; // most a track is slowed or sped up. Every player's slider can do it
const SURE=.5;   // a drop less sure than this isn't mixed into blind
const DEFAULTS={genre:["House"],keys:"close",kinds:["swap","filter"],pace:"normal",tracks:5};
// Three ways to mix. Times are bars after the new track starts. {o} is the player going out, {n} the one coming in.
const LEFT=-1,TEN=-.42,THREE=.62;
const KINDS={
 swap:{name:"Bass swap",say:"32 bars. Blend, then trade basslines on a phrase",bars:32,ready:{fader:0,hi:TEN,mid:0,low:LEFT,color:0},
  lines:[["n","fader",0,8,1],["o","hi",8,16,TEN],["n","hi",8,16,0],["o","low",16,16.25,LEFT],["n","low",16,16.25,0],["o","color",24,32,THREE],["o","fader",32,32.25,0]],
  how:"Fader down, LOW fully left, HI at 10 o’clock, COLOR in the middle. Press FILTER.",
  moves:[[0,8,"n","Bring in {n}","Press PLAY on {n} on the one. Raise its fader over 8 bars.","{O} has just reached its outro, so both phrases start together.",["nplay","nfader"]],
   [8,16,"b","Trade the highs","Turn HI on {o} down to 10 o’clock while HI on {n} comes up to 12.","Two sets of hats sound messy. One takes over as the other backs off.",["ohi","nhi"]],
   [16,16.25,"b","Swap the bass","On the one: LOW on {o} fully left, LOW on {n} up to 12 o’clock. Both hands, one beat.","The bassline in {n} starts here. Two basslines at once turn to mud.",["olow","nlow"]],
   [24,32,"o","Thin out {o}","Turn COLOR on {o} right to 3 o’clock, over 8 bars. FILTER is already lit.","It empties the old track out, so the drop in {n} feels bigger.",["ocolor"]],
   [32,32.25,"o","Drop","On the one: pull fader {o} all the way down.","{N} drops here, on a new phrase. It should be alone.",["ofader"]]]},
 cut:{name:"Quick cut",say:"8 bars. Straight into the drop",bars:8,ready:{fader:0,hi:0,mid:0,low:LEFT,color:0},
  lines:[["n","fader",0,2,1],["o","low",4,4.25,LEFT],["n","low",4,4.25,0],["o","fader",8,8.25,0]],
  how:"Cue it 8 bars before its drop. Fader down, LOW fully left, HI and COLOR in the middle.",
  moves:[[0,2,"n","Bring in {n}","Press PLAY on {n} on the one. Raise its fader over 2 bars.","It starts 8 bars before its drop, so be quick.",["nplay","nfader"]],
   [4,4.25,"b","Swap the bass","On the one: LOW on {o} fully left, LOW on {n} up to 12 o’clock. Both hands, one beat.","Only one track should have the bass, even in a short mix.",["olow","nlow"]],
   [8,8.25,"o","Drop","On the one: pull fader {o} all the way down.","{N} drops here, on a new phrase. It should be alone.",["ofader"]]]},
 blend:{name:"Plain blend",say:"16 bars. For a track with no bass at its drop",real:true,bars:16,ready:{fader:0,hi:0,mid:0,low:0,color:0},
  lines:[["n","fader",0,8,1],["o","fader",8,16,0]],
  how:"Cue it 16 bars before its drop. Fader down, and every knob in the middle.",
  moves:[[0,8,"n","Bring in {n}","Press PLAY on {n} on the one. Raise its fader over 8 bars.","{N} has no bass here, so LOW can stay at 12 o’clock on both.",["nplay","nfader"]],
   [8,16,"o","Fade out {o}","Bring fader {o} down over 8 bars, to land on the drop.","{N} drops without bass, so there’s nothing to swap. The old bass fades out with its track.",["ofader"]]]},
 filter:{name:"Filter fade",say:"16 bars. Thin out the old track, then drop",bars:16,ready:{fader:0,hi:0,mid:0,low:LEFT,color:0},
  lines:[["n","fader",0,4,1],["o","color",4,12,THREE],["o","low",12,12.25,LEFT],["n","low",12,12.25,0],["o","fader",16,16.25,0]],
  how:"Cue it at its build. Fader down, LOW fully left, HI and COLOR in the middle. Press FILTER.",
  moves:[[0,4,"n","Bring in {n}","Press PLAY on {n} on the one. Raise its fader over 4 bars.","It starts from its build, so its drop is only 16 bars away.",["nplay","nfader"]],
   [4,12,"o","Filter out {o}","Turn COLOR on {o} right to 3 o’clock, over 8 bars. FILTER is already lit.","The old track gets thinner while the new one builds.",["ocolor"]],
   [12,12.25,"b","Swap the bass","On the one: LOW on {n} up to 12 o’clock, LOW on {o} fully left. Both hands, one beat.","The filter has taken most of the bass out of {o}, so {n} can take over.",["olow","nlow"]],
   [16,16.25,"o","Drop","On the one: pull fader {o} all the way down.","{N} drops here, on a new phrase. It should be alone.",["ofader"]]]}};
// Which kinds of mix two tracks allow, longest first. Each needs enough beat going out, and enough lead-in coming in.
function fits(o,n,want,pace){const left=o.bars-o.leave,lead=n.drops[0].bar,P=PACES[pace][1].length;
  const ok=["swap","filter","cut"].filter(k=>want.includes(k)&&KINDS[k].bars<=left&&KINDS[k].bars<=lead);
  return ok.sort((a,b)=>P===1?KINDS[a].bars-KINDS[b].bars:KINDS[b].bars-KINDS[a].bars)}
// The best way from one track into another, or null. A made-up track has one place to leave. A real one has several,
// so each is tried with each kind of mix. The first drop of the next track always lands as the mix ends.
function way(o,n,w,last){
  if(!o.real){const kinds=fits(o,n,w.kinds,w.pace);if(!kinds.length)return null;return{kinds,leave:o.leave,score:0,kind:w.pace==="normal"&&kinds.length>1&&kinds[0]===last?kinds[1]:kinds[0]}} // take turns where there's a choice
  const all=[];for(const kind of w.kinds){const bars=KINDS[kind].bars;if(bars>n.drops[0].bar||!suits(kind,n))continue;for(const x of waysOut(o,bars,w.pace))all.push({...x,kind,score:x.score+(w.pace==="quick"?-bars:bars)/32-(w.pace==="normal"&&kind===last?3:0)})}
  if(!all.length)return null;all.sort((a,b)=>Math.abs(b.score-a.score)>1e-9?b.score-a.score:b.hint-a.hint||a.leave-b.leave);const x=all[0];
  return{...x,kinds:[x.kind,...new Set(all.filter(y=>y.leave===x.leave&&y.kind!==x.kind).map(y=>y.kind))]}}
const kindsFor=lib=>Object.keys(KINDS).filter(k=>!KINDS[k].real||lib.some(t=>t.real)); // the made-up tracks all have bass at the drop
const listed=a=>a.length<2?a.join(""):a.slice(0,-1).join(", ")+" or "+a[a.length-1];
// The set: start at the slowest track that fits the settings, then keep choosing the best next one.
// A setting is never bent. If nothing fits, the set ends there and says why.
function choose(lib,w){
  const far=KEYS[w.keys][1],pool=lib.filter(t=>w.genre.includes(t.genre)),unsure=pool.filter(t=>!t.drops.length||t.drops[0].sure<SURE||t.bpm_sure<SURE),left=pool.filter(t=>!unsure.includes(t)).sort((a,b)=>a.bpm-b.bpm||a.name.localeCompare(b.name));
  const leave=t=>t.real?null:Math.min(t.out,t.drops[0].bar+PACES[w.pace][1].play),near=(a,b)=>steps(a.wheel,b.wheel)<=far&&Math.abs(a.bpm/b.bpm-1)<=TEMPO;
  // Each pair is worked out once, as a big playlist asks about the same ones many times
  const reach=new Map(left.map(t=>[t,left.filter(x=>x!==t&&near(t,x))])),known=new Map(),from=(o,own,t,last)=>{if(!o.real)return way(o,t,w,last);let m=known.get(own);if(!m)known.set(own,m=new Map());const k=idOf(t)+"/"+last;if(!m.has(k))m.set(k,way(o,t,w,last));return m.get(k)};
  const grow=first=>{const used=new Set([first]),free=t=>!used.has(t),set=[{...first,leave:leave(first)}],mixes=[];let own=first;
    while(set.length<w.tracks){const o=set[set.length-1],last=mixes[mixes.length-1]?.kind;
      const c=reach.get(own).filter(free).map(t=>{const x=from(o,own,t,last);if(!x)return null;
        // keep the tempo creeping up, keys near, and somewhere to go afterwards
        const next=reach.get(t).some(free),up=t.bpm-o.bpm;return{t,...x,cost:steps(o.wheel,t.wheel)*2+Math.abs(up-1)+(up<0?1.5:0)+(next?0:4)-x.score/2}}).filter(Boolean).sort((a,b)=>a.cost-b.cost||a.t.name.localeCompare(b.t.name));
      if(!c.length)break;const p=c[0];used.add(own=p.t);o.leave=p.leave;mixes.push({kind:p.kind,kinds:p.kinds,because:p.why,choices:c.length});set.push({...p.t,leave:leave(p.t)})}
    return{set,mixes}};
  let best=null;for(const f of left){const g=grow(f);if(!best||g.set.length>best.set.length)best=g;if(best.set.length>=w.tracks)break}
  const say=[];if(unsure.length)say.push(`Left out, as we’re not sure where the drop is: ${unsure.map(t=>t.name).join(", ")}.`);
  if(!pool.length)say.push(`No tracks in ${listed(w.genre)||"no genre"}.`);else if(!w.kinds.length)say.push("Pick at least one kind of mix.");
  else if((best?.set.length||0)<Math.min(w.tracks,w.tracks===ALL?left.length:ALL)){const more=[w.keys!=="any"&&"more keys",w.kinds.length<kindsFor(lib).length&&"more kinds of mix",genresOf(lib).some(x=>!w.genre.includes(x))&&"more genres"].filter(Boolean),k=best?best.set.length:0;say.push(`${k<2?"Found no two tracks to mix":`Found ${k} tracks in a row, not ${w.tracks===ALL?`all ${left.length}`:w.tracks}`} with these settings.${more.length?` Allow ${listed(more)} for a longer set.`:""}`)}
  return{set:best?best.set:[],mixes:best?best.mixes:[],say};
}
const READY=8,M0=1; // bars to get the next track ready in
let SET=[],MIXES=[],MOVES=[],PACE=[],CONTROLS={},M1=2,LEGS=[],LOADED={},NOTES_ON_SET=[];
// Lay the set out in mix bars. `at` is where a track's bar 0 falls, `from` and `to` are where it's heard.
function plan(w=DEFAULTS,lib=LIBRARY){
  const got=choose(lib,w);NOTES_ON_SET=got.say;SET=got.set.map((t,i)=>({...t,i,deck:i%2+1}));MIXES=[];MOVES=[];PACE=[];CONTROLS={1:{},2:{}};LEGS=[];LOADED={1:[],2:[]};if(!SET.length){M1=2;return got}
  const now={1:{fader:1,hi:0,mid:0,low:0,color:0,tempo:0},2:{...KINDS[got.mixes[0]?.kind||"swap"].ready,tempo:0}};
  for(const d of[1,2])for(const k in now[d])CONTROLS[d][k]=[[M0,now[d][k]]];
  const go=(d,k,a,b,v)=>{const c=CONTROLS[d][k];if(now[d][k]!==v){c.push([a,now[d][k]],[b,v]);now[d][k]=v}},set=(d,k,m,v)=>go(d,k,m,m,v);
  SET[0].at=SET[0].real?M0:M0-Math.max(0,SET[0].drops[0].bar-16);SET[0].from=M0;PACE.push([M0,SET[0].bpm]);
  for(let i=1;i<SET.length;i++){
    const o=SET[i-1],n=SET[i],s=o.at+o.leave,{kind,kinds,because}=got.mixes[i-1],K=KINDS[kind],ease=w.pace==="quick"?4:8,home=[K.bars+4,K.bars+4+ease]; // a quick set leaves less time before the next track
    n.at=s+K.bars-n.drops[0].bar;n.from=s;o.to=s+K.bars+.25;
    const outro=!o.real&&o.leave===o.out,say=t=>t.replaceAll("{o}",o.deck).replaceAll("{n}",n.deck).replaceAll("{O}",()=>o.name).replaceAll("{N}",()=>n.name),hand={o:o.deck===1?"Left hand":"Right hand",n:n.deck===1?"Left hand":"Right hand",b:"Both hands"};
    const near=steps(o.wheel,n.wheel),gap=Math.round(Math.abs(o.bpm-n.bpm)*10)/10,why=`${o.wheel} to ${n.wheel} ${near===0?"is the same key":near===1?"is one step, so the notes fit":"is "+near+" steps, so the notes may clash"}. ${gap?`They’re ${gap} BPM apart`:"They’re the same tempo"}. `+
      (kind==="blend"?`${n.name} has no bass at its drop, so there’s nothing to swap.`:kinds.length===1?`${K.name} is the only kind you picked that fits.`:w.pace==="quick"?`You asked for a quick pace, so it’s ${K.bars} bars.`:kind===kinds[0]?`There’s room for ${K.bars} bars${o.real?".":", so it can take its time."}`:o.real?`${K.name} fits best here.`:`The last mix was a ${KINDS[kinds[0]].name.toLowerCase()}, so this one is different.`)+(because?` ${o.name} leaves here because ${because}.`:"");
    for(const k in K.ready)set(n.deck,k,s-READY,K.ready[k]);set(n.deck,"tempo",s-READY,o.bpm/n.bpm-1);
    for(const[x,k,a,b,v]of K.lines)go(x==="o"?o.deck:n.deck,k,s+a,s+b,v);
    if(o.bpm!==n.bpm){go(n.deck,"tempo",s+home[0],s+home[1],0);PACE.push([s+home[0],o.bpm],[s+home[1],n.bpm])}
    const mine=[[s-READY,s,hand.n,`Get ${n.deck} ready`,`Load ${n.name}. TEMPO at ${o.bpm} BPM. ${K.how}`,why,[n.deck+"tempo",n.deck+"low",n.deck+"fader"]],
      ...K.moves.map(([a,b,h,t,d,x,c],j)=>[s+a,s+b,hand[h],say(t),say(d),say(kind==="swap"&&j===0&&!outro?"A new phrase starts here in {O}, so both phrases start together.":x),c.map(y=>(y[0]==="o"?o.deck:n.deck)+y.slice(1))])];
    if(o.bpm!==n.bpm)mine.push([s+home[0],s+home[1],hand.n,"Tempo home",`Ease TEMPO on ${n.deck} ${n.bpm>o.bpm?"down":"up"} to the middle, over ${ease} bars.`,`It was ${n.bpm>o.bpm?"slowed":"sped up"} to match ${o.deck}. Now it can go back to its own speed.`,[n.deck+"tempo"]]);
    mine.forEach((v,k)=>MOVES.push(Object.assign(v,{mix:i-1,k,of:mine.length})));MIXES.push({i:i-1,id:kind,done:s+(o.bpm!==n.bpm?home[1]:K.bars),kind:K.name,bars:K.bars,s,o,n,why});
  }
  const z=SET[SET.length-1];z.to=z.at+z.bars;M1=z.to;
  let t=0;PACE.forEach(([a,v],i)=>{const[b,x]=PACE[i+1]||[Infinity,v],k=b===Infinity?0:(x-v)/(b-a);LEGS.push({a,b,v,k,t});if(b!==Infinity&&b>a)t+=k?240/k*Math.log(x/v):(b-a)*240/v});
  SET.forEach((t,i)=>LOADED[t.deck].push([i?t.from-READY:-Infinity,t]));return got;
}
function at(points,m){let i=points.length-1;while(i>0&&points[i][0]>m)i--;const[a,v]=points[i];if(m<=a||i===points.length-1)return v;const[b,w]=points[i+1];return v+(w-v)*(m-a)/(b-a)}
const val=(d,k,m)=>at(CONTROLS[d][k],m);
const eqDb=v=>v<0?26*v:6*v;                                  // EQ range as on club mixers and XDJs: -26 to +6 dB
const filterHz=v=>10*Math.pow(1200,Math.max(0,v));          // COLOR to the right, with FILTER chosen: a high-pass
const pace=m=>at(PACE,m);
// Mix bars to seconds from M0, exactly, also while the tempo moves
function secs(m){let g=LEGS[0];for(const x of LEGS)if(x.a<=m)g=x;return g.t+(g.k?240/g.k*Math.log((g.v+g.k*(m-g.a))/g.v):(m-g.a)*240/g.v)}
function barAt(t){let g=LEGS[0];for(const x of LEGS)if(x.t<=t)g=x;const s=t-g.t;return g.a+(g.k?g.v/g.k*(Math.exp(s*g.k/240)-1):s*g.v/240)}
// Which track a player holds at bar m: the next one is loaded when it's time to get it ready
const held=(d,m)=>{let r=null;for(const[a,t]of LOADED[d])if(a<=m+1e-6)r=t;return r};
const sounding=(d,m)=>{const t=held(d,m);return !!t&&m>=t.from&&m<t.to};
plan();
if(typeof module!=="undefined")module.exports={plan,ALL,choose,LIBRARY,GENRES,KEYS,PACES,KINDS,DEFAULTS,TEMPO,SURE,M0,READY,val,eqDb,filterHz,secs,barAt,pace,held,sounding,steps,now:()=>({SET,MIXES,MOVES,PACE,CONTROLS,M1,NOTES_ON_SET})};
