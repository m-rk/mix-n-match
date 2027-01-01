// What To check suggests for a real track: what rekordbox has now, held against what the track analysis and the player's own grid check
// each hear in the sound. Both have to agree, so most tracks get nothing. player/tests/suggest.js counts how often each kind is right.
// `t` is the track as the export has it, `m` is what analysis/finder.py says about it, and `S` is what sense() in real.js made of the sound.
// rekordbox's times can run up to 51 ms behind Chrome's, as it may count the silence an MP3 or M4A starts with. So a grid that close is
// never called wrong, and a cue's new place is always counted on rekordbox's own grid.
// `value` is the change in numbers, as the helper keeps it: what's there `now` and what it goes `to` (-1 for no cue), and the rest of a new grid.
const LATE=[-.012,.063],STEADY=.02,TEMPO_SURE=.9,OTHER_SPEED=.99,ONE_SURE=.95,ON=.08,NEAR=.35; // in seconds, seconds, three from 0 to 1, and two in beats. Half or double the speed is easy to mishear, so that takes more
const FULL="All eight hot cues are in use, so this is only to look at";
// Where a new grid goes in rekordbox's own time: {from, one}, the time of one beat and its number in the bar. Without it, a new grid can be
// accepted and not sent. A WAV starts at the same place for everyone. For the rest, only beats rekordbox already has in the right place will do
const CANT={one:"We’re not sure enough which beat is the 1",late:"rekordbox may start this file up to 51 ms later than Chrome, so we can’t place the grid exactly"};
function placeGrid(t,m,b,twice,half){if(m.one_sure<ONE_SURE)return{hold:CANT.one};
  if(twice||half){const gap=i=>{const d=(b[i]-m.p)/m.T;return(d-Math.round(d))*m.T},on=d=>d>LATE[0]&&d<LATE[1],s=half?[0,1].find(i=>b.length>i&&on(gap(i))&&b[i]>=0)??-1:b.findIndex(v=>v>=0),far=[.2,.35,.5,.65,.8].map(q=>{const i=Math.floor(b.length*q);return i-(half?(i-s)%2:0)});
    if(s>=0&&far.every(i=>on(gap(i))))return{from:b[s],one:((Math.round((b[s]-m.p)/m.T)%4)+4)%4+1}}
  if(!t.exact)return{hold:CANT.late};let from=m.p;while(from<0)from+=4*m.T;while(from>=4*m.T)from-=4*m.T;return{from,one:1}}
const moment=(s,digits=1)=>{const k=10**digits,t=Math.round(s*k);return Math.floor(t/60/k)+":"+(t%(60*k)/k).toFixed(digits).padStart(3+digits,"0")};
const fine=(a,b)=>Math.abs(a-b)<1?2:1; // a small move needs hundredths to be seen
const beatsSay=n=>n===1?"1 beat":n+" beats";
// The player's own check on a grid, with cues that only say where its 1 is: null if it doesn't hold, or how many seconds it slides from start to end
function holds(S,grid,first){const key=JSON.stringify([grid,first]);S.held??={};return key in S.held?S.held[key]:S.held[key]=tryOut(S,grid,first)} // kept with the sound, as the same grid is asked about more than once
function tryOut(S,grid,first){const b=beatsOf(grid,S.end),a=first,r=b.length>a+32?judge(S,{grid,cues:{A:b[a],C:b[a+32]}}):{skip:1};if(r.skip)return null;const z=b.length-1;return{slide:(r.beats[z]-b[z])-(r.beats[a]-b[a]),beats:b}}
function suggest(t,m,S){
  const out=[],add=(field,now,to,sure,why,value,look,hold)=>out.push({field,now,to,sure,why,value,...(look?{look}:{}),...(hold?{hold}:{})}),grid=t.grid,were=grid[0]?.[0],{A,C}=t.cues;
  if(!m||!grid.length||!(m.T>0)||m.slide>STEADY||m.bpm_sure<TEMPO_SURE)return out;
  const b=beatsOf(grid,S.end);if(b.length<64)return out;
  const num=i=>{let g=0,k=0;while(g+1<grid.length&&b[i]>=grid[g+1][0]-.02)g++;k=nearest(b,grid[g][0]);return((i-k+(grid[g][2]||1)-1)%4+4)%4+1}; // what beat i is called, 1 to 4
  const first=[0,1,2,3].find(i=>b[i]>=0&&num(i)===1)??0,bpm0=grid[0][1],same=Math.abs(bpm0/m.bpm-1)<.0015,mixed=grid.some(g=>Math.abs(g[1]-bpm0)>.02)||grid.length>1&&b.some((v,i)=>i&&Math.abs(v-b[i-1]-60/bpm0)>.012);
  const ours=[[m.p,m.bpm,1]],cur=holds(S,grid,first),show=v=>v.toFixed(2);let mine;const good=()=>{if(mine===undefined)mine=holds(S,ours,0);return mine&&Math.abs(mine.slide)<.015};
  const placed=(field,now,to,sure,why,value,twice,half)=>{const{hold,...w}=placeGrid(t,m,b,twice,half);add(field,now,to,sure,why,{...value,...w},false,hold)};
  const off=i=>{const d=(b[i]-m.p)/m.T;return(d-Math.round(d))*m.T},mid=[.2,.35,.5,.65,.8].map(q=>off(Math.floor(b.length*q))),fits=mid.every(d=>d>LATE[0]&&d<LATE[1]);
  if(Math.abs(m.bpm/bpm0-1)>.06&&m.bpm_sure<OTHER_SPEED)return out;
  if(!same||mixed){
    if(mixed){if(!cur&&good())placed("grid","Changes tempo","Steady "+show(m.bpm),2,`The beats stay in line from start to end at ${show(m.bpm)}, with one steady grid.`,{now:were,to:m.p,bpm:m.bpm})}
    else{const r=m.bpm/bpm0,twice=Math.abs(r-2)<.003,half=Math.abs(r-.5)<.001;if((twice||half||!cur)&&good())placed("bpm",show(bpm0),show(m.bpm),twice||half?2:3,twice?"It’s written down at half its speed.":half?"It’s written down at twice its speed.":`The beats stay in line from start to end at ${show(m.bpm)}, and slide off the grid at ${show(bpm0)}.`,{now:bpm0,to:m.bpm,at:m.p},twice,half)}
    return out}
  const long=b[b.length-1]-b[0],slip=long*(bpm0/m.bpm-1);
  if(show(bpm0)!==show(m.bpm)&&Math.abs(slip)>.03){if((!cur||Math.abs(cur.slide-slip)<Math.max(.012,Math.abs(slip)*.35))&&good())placed("bpm",show(bpm0),show(m.bpm),3,`At ${show(bpm0)} the beats slide ${Math.round(Math.abs(slip)*1000)} ms off the grid by the end. At ${show(m.bpm)} they stay in line.`,{now:bpm0,to:m.bpm,at:m.p});return out}
  if(!fits){if(!cur&&good()&&mid.every(d=>d<LATE[0]-.01||d>LATE[1]+.01))placed("grid","Off the beat","On the beat",3,"The kicks and snares land between the lines of the grid.",{now:were,to:m.p,bpm:m.bpm});return out}
  if(!cur)return out;
  // The grid is on the beat. Is its 1 the right beat? Cue C was put there by hand, so it settles it where there is one
  const T=60/bpm0,heard=nearest(b,m.p+4*m.T*Math.ceil((b[8]-m.p)/4/m.T)),slipOne=(num(heard)-1+4)%4,say1=n=>n===0?0:n===3?-1:n; // how many beats after the grid's 1 ours falls
  const c=C===undefined?-1:nearest(b,C),far=c<0?0:(C-b[c])/T,called=c<0?0:(num(c)-1),agrees=c>=0&&Math.abs(far)<=NEAR&&called===slipOne,sure=m.one_sure>=ONE_SURE;let at=-1;
  if(slipOne&&sure&&(c<0||agrees)){const n=say1(slipOne);add("grid",`1 is ${beatsSay(Math.abs(n))} ${n>0?"early":"late"}`,`Move it ${beatsSay(Math.abs(n))} ${n>0?"later":"earlier"}`,c<0?2:3,c<0?"Every phrase starts on a different beat from the one the grid calls 1.":"Cue C and the phrases we hear both start on a different beat from the one the grid calls 1.",{now:were,to:were,beats:n})}
  const full=Object.keys(t.cues).length>=8,cue=(field,was,i,level,why)=>add(field,was===undefined?"none":moment(was,fine(was,b[i])),moment(b[i],fine(was,b[i])),level,full?`${why} ${FULL}.`:why,{now:was??-1,to:b[i]},full);
  if(c>=0){
    if(Math.abs(far)<=ON)at=called===0||agrees?c:-1;
    if(Math.abs(far)>ON&&Math.abs(far)<=NEAR&&called===0&&!slipOne&&sure){at=c;cue("cue",C,c,3,`Cue C is ${Math.round(Math.abs(far)*T*1000)} ms ${far>0?"after":"before"} the first beat of a bar.`)}
    else if(Math.abs(far)<=ON&&called&&!slipOne&&sure&&called!==2){const i=called===1?c-1:c+1;if(b[i]){at=i;cue("cue",C,i,2,`Cue C is one beat ${called===1?"after":"before"} the first beat of a bar.`)}}
  }
  if(at>=0){
    const bar=Math.round((b[at]-m.p)/4/m.T);
    if(A===undefined){const s=m.starts[bar];if(s!==null&&s!==undefined){const i=at-(bar-s)*4;if(i>=0&&b[i]>=0)cue("start",undefined,i,2,`The first sound, ${bar-s} bars before cue C.`)}}
    else if(A<C){const d=(b[at]-A)/T,to=Math.round(d/16)*16,miss=Math.abs(d-to);if(miss>ON&&miss<=4.1&&to>0&&b[at-to]>=0)cue("start",A,at-to,miss<=1.1?3:2,`That’s ${to/4} bars before cue C, a whole number of 4-bar blocks. Cue A is ${miss<.95?"off the beat":miss<1.5?"a beat out":miss<3.5?Math.round(miss)+" beats out":"a bar out"}.`)}
  }
  return out}
// Places the drop may be, for a track with no cue C, in rekordbox's own time where its grid is on the beat. They're to listen to, never to accept unheard
function dropPlaces(t,m){if(!m||t.cues.C!==undefined||!m.maybe?.length||m.bpm_sure<.5)return[];const b=t.grid.length?beatsOf(t.grid,m.p+m.starts.length*4*m.T+9):[];return m.maybe.map(d=>{const i=b.length>1?nearest(b,d.time):-1,x=i<0?9:b[i]-d.time;return{time:x>LATE[0]&&x<LATE[1]?b[i]:d.time,bar:d.bar}})}
if(typeof module!=="undefined")module.exports={suggest,dropPlaces,moment};
