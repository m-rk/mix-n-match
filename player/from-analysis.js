// A track with no cue C: where its drop could be, and what a pick turns into.
// `more` is what our beat finder says of the whole track (analysis/finder.py): a straight grid as T and p, the three likeliest
// places in `maybe`, likeliest first, and in `starts` the bar each bar's start is counted back to, or null.
// It never fills in a drop by itself, however sure the analysis is. Someone picks one, and the start follows that pick.
const LEAST=.5,SLIDE=.03,APART=.25,LENGTH=2; // how sure is sure enough; most seconds the beats may slide off one straight grid; most beats a pick may miss the export's grid by; most seconds a track's length may change before we ask again
const barAtTime=(m,t)=>(t-m.p)/(4*m.T),timeOfBar=(m,b)=>m.p+b*4*m.T;
// Why nobody can be asked about this track, or null. T is the export's own time between beats
function noPick(m,T){
  if(!m)return"Our beat finder couldn’t find a steady beat in it";
  if(m.bpm_sure<LEAST)return"Our beat finder isn’t sure of the tempo";
  if(m.slide>SLIDE)return"The tempo moves";
  if(m.one_sure<LEAST)return"Our beat finder isn’t sure which beat is the 1";
  if(!m.maybe.length)return"Our beat finder found nowhere it could drop";
  if(T&&Math.abs(m.T/T-1)>.0015)return`Our beat finder hears ${Math.round(600/m.T)/10} BPM, and the grid says ${Math.round(600/T)/10}`;
  return null}
// Is the export's grid off the beat at every place? Then no pick could be put on it, so nobody is asked for one
const offGrid=(m,grid)=>{const b=beatsOf(grid,m.p+m.starts.length*4*m.T+5);return m.maybe.every(d=>Math.abs(b[nearest(b,d.time)]-d.time)>APART*m.T)},OFFBEAT="The grid isn’t on the beat, so a drop can’t be put on it";
// One place, with its own start. Your cue A is the start if there is one before the place. Otherwise it's counted back in fours
function placeAt(m,bar,A){
  const a=A===undefined?null:Math.round(barAtTime(m,A)),yours=a!==null&&a<bar,start=yours?a:m.starts[bar]??null;
  return{bar,time:timeOfBar(m,bar),start,yours,long:start===null?null:bar-start}}
const placesOf=(m,A)=>m.maybe.map(d=>({...placeAt(m,d.bar,A),time:d.time}));
// What's remembered: times and true or false, never a name. `secs` is the track's length, so a different file isn't given this pick
const pickOf=(m,p,secs,own)=>({time:p.time,start:p.start===null?null:timeOfBar(m,p.start),secs,own:!!own}),noneOf=secs=>({none:true,secs});
// The decision that still counts for a track of this length, or null
const stillGood=(v,secs)=>v&&Math.abs(v.secs-secs)<=LENGTH&&(v.none===true||Number.isFinite(v.time)&&Number.isFinite(v.start)&&v.start<v.time)?v:null;
// A track from the export as if the pick were its cue C. Its own cues always win. The pick moves onto the nearest beat of the
// export's grid, as times from another program can be 50 ms out, and listening then lines that grid up with the drums
function cued(r){
  const v=stillGood(r.decided?.drop,r.secs);if(r.cues.C!==undefined||!v||v.none||!r.grid.length)return r;
  const b=beatsOf(r.grid,Math.max(v.time,r.secs)+5),on=t=>{const i=nearest(b,t),T=(b[i+1]??b[i])-b[i]||60/r.grid[0][1];return Math.abs(b[i]-t)<=APART*T?b[i]:null},C=on(v.time),A=r.cues.A!==undefined&&r.cues.A<v.time?r.cues.A:on(v.start);
  return C===null||A===null?{...r,off:true}:{...r,cues:{...r.cues,A,C},picked:true}}
// What changes in the sound at a place, in a line. `w` has how loud the low and high sound is in each sixteenth, from 0 to 1.
// The quietest quarter of a bar is what plays between the kicks, so that's the bass and the hats. The loudest tenth is the kick.
// Each is held against how full the track gets, and over four bars, so one bar's fill doesn't count as a change
function levels(w){const n=Math.floor(w.lo.length/16),of=(e,q)=>{const v=Array.from({length:n},(_,b)=>[...e.slice(b*16,b*16+16)].sort((x,y)=>x-y)[Math.floor(q*15)]),top=[...v].sort((x,y)=>x-y)[Math.floor(n*.8)]||1;return v.map(x=>Math.min(1,x/top))};return{bass:of(w.lo,.25),top:of(w.hi,.25),kick:of(w.lo,.9)}}
function changes(w,bar){
  const V=levels(w),mid=(e,a,z)=>{const s=e.slice(Math.max(0,a),Math.max(0,z)).sort((x,y)=>x-y);return s.length?s[s.length>>1]:0},rise=e=>mid(e,bar,bar+4)-mid(e,bar-4,bar),full=b=>V.bass[b]>.7&&V.top[b]>.6,one=V.bass[bar-1]<.5&&V.bass[bar]>.7;
  const bass=rise(V.bass),top=rise(V.top),kick=rise(V.kick),again=V.bass.slice(0,Math.max(0,bar-4)).some((v,b,a)=>v>.7&&a[b+1]>.7);
  const come=[bass>.4&&"bass",kick>.4&&"drums"].filter(Boolean);if(come.length)return`The ${come.join(" and the ")} ${come.length>1||come[0]==="drums"?"come":"comes"} ${again?"back ":"in "}here.`;
  if(one)return"The bass stops for a moment, and comes back here.";
  const say=bass<-.4?"The bass goes out here.":top<-.3?"The build-up stops here.":top>.12?"The top gets louder here.":"Not much changes here.";let later=0;
  if(!full(bar))for(let d=1;d<=16&&!later;d++)if(full(bar+d)&&full(bar+d+1))later=d;
  return say+(later?` The full sound comes ${later} bar${later===1?"":"s"} later.`:"")}
// The whole track for drawing: how loud the low and the high sound is in each sixteenth of its bars. x is [left, right]
function look(x,sr,{T,p,bars}){
  const n=bars*16,lo=new Float32Array(n),hi=new Float32Array(n),L=x[0],R=x[1]||x[0],c=1-Math.exp(-2*Math.PI*190/sr),at=k=>Math.round((p+k*T/4)*sr);let a=0,b=0;
  for(let k=0;k<n;k++){let l=0,h=0,i=Math.max(0,at(k));const e=Math.min(L.length,at(k+1)),m=Math.max(1,e-i);for(;i<e;i++){const v=(L[i]+R[i])/2;a+=c*(v-a);b+=c*(a-b);const w=v-b;l+=b*b;h+=w*w}lo[k]=Math.sqrt(l/m);hi[k]=Math.sqrt(h/m)}
  const even=e=>{const s=[...e].sort((p,q)=>p-q),top=s[Math.floor(s.length*.98)]||1;return e.map(v=>Math.min(1,v/top))};return{lo:even(lo),hi:even(hi)}}
// A made-up track from start to end at its own speed, for listening to on its own. Nothing else may use the set's timing meanwhile, so it never lets go
async function alone(t){const was=[LEGS,PACE];LEGS=[{a:M0,b:Infinity,v:t.bpm,k:0,t:0}];PACE=[[M0,t.bpm]];try{return await render({...t,at:M0,from:M0,to:M0+t.bars},1)}finally{[LEGS,PACE]=was}}
if(typeof module!=="undefined"){const r=require("./real.js");globalThis.beatsOf??=r.beatsOf;globalThis.nearest??=r.nearest;module.exports={noPick,offGrid,placeAt,placesOf,pickOf,noneOf,stillGood,cued,changes,look,timeOfBar,barAtTime,LEAST,SLIDE}}
