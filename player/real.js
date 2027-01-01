// Real tracks: rekordbox's grid and the DJ's own hot cues, lined up with the sound as Chrome decodes it.
// Cues: A is where to start the track, C the drop, D the breakdown, E the second drop. H only ever breaks a tie.
// Bars count from A, on lines that put C on a beat 1: a hand-set drop is a better guide to the 1 than the export's own count.
const PITCH={C:0,D:2,E:4,F:5,G:7,A:9,B:11},NUDGE=.1,REACH=.18,SLIP=.025,DRIFT=.07,OFF=.1; // most a grid is moved, in seconds and in beats; most its parts may stray, in seconds; most it may drift from start to end, and most a cue may miss its beat, in beats
// Any usual spelling of a key, as a place on the wheel: 8A, 08a, 1m, Am, A min, F#m, Gb
function wheelOf(key){
  const s=String(key||"").trim().replace("♯","#").replace("♭","b");let m=/^0?(\d{1,2})\s*([ABab])$/.exec(s);if(m&&+m[1]>=1&&+m[1]<=12)return+m[1]+m[2].toUpperCase();
  m=/^0?(\d{1,2})\s*([md])$/.exec(s);if(m&&+m[1]>=1&&+m[1]<=12)return(+m[1]+6)%12+1+(m[2]==="m"?"A":"B");
  m=/^([A-Ga-g])\s*(#|b)?\s*(minor|min|m|major|maj|M)?$/.exec(s);if(!m)return null;
  const p=(PITCH[m[1].toUpperCase()]+(m[2]==="#"?1:m[2]?11:0))%12,minor=/^(m|min|minor)$/.test(m[3]||"");return((p*7+(minor?4:7))%12+1)+(minor?"A":"B")}
// Every beat of the export's grid in seconds, from just before 0 to `end`. Each tempo holds until the next one starts.
function beatsOf(grid,end){const t=[];grid.forEach(([a,bpm],i)=>{const T=60/bpm,z=i+1<grid.length?grid[i+1][0]-T*.3:end;for(let k=i?0:-Math.floor(a/T);a+k*T<z;k++)t.push(a+k*T)});return Float64Array.from(t)}
function nearest(t,x){let a=0,b=t.length-1;while(b-a>1){const c=(a+b)>>1;t[c]<=x?a=c:b=c}return x-t[a]<=t[b]-x?a:b}
const LEFTOUT={missing:"The file isn’t where rekordbox says",streaming:"Streaming or copy-protected",cloud:"Only in the cloud, not on this Mac",blocked:"This Mac won’t let us read the file",kind:"A kind of file Chrome can’t play",unknown:"The file isn’t in the export"};
const plain=s=>s.replace(/</g,"‹").replace(/>/g,"›").replace(/"/g,"”").replace(/&(?=[#\w]+;)/g,"＆"); // a name can never become part of the page
// What can be told from the export alone. `skip` says why a track can't be used.
// A track with no cue C goes by the drop picked for it, if there is one. `wants` is what it takes to ask for that.
function fromExport(row){
  const r=cued(row),asks=row.cues.C===undefined;
  const t={k:r.k,heard:r.heard,can:r.file==="ok",exact:!!r.exact,secs:r.secs,lists:r.lists||[],locked:!!r.locked,sent:r.sent||{},decided:r.decided||{},name:plain(r.name).slice(0,60),artist:plain(r.artist).slice(0,60),genre:plain(r.genre)||"No genre",wheel:wheelOf(r.key),real:true,cues:r.cues,grid:r.grid,sections:[]};t.key=t.wheel?keyName(t.wheel):"";
  const{A,C}=r.cues;let no=r.file!=="ok"?LEFTOUT[r.file]||LEFTOUT.unknown:!r.grid.length?"No beat grid":!t.wheel?(r.key?"A key we can’t read":"No key"):A===undefined||C===undefined?`No hot cue ${A===undefined?C===undefined?"A or C":"A":"C"}`:C<=A?"Cue C comes before cue A":null;
  if(!no){const b=beatsOf(r.grid,Math.max(C,r.secs)+5),i=nearest(b,C),T=(b[i+1]||b[i])-b[i]||60/r.grid[0][1];if(Math.abs(b[i]-C)>OFF*T)no="Cue C isn’t on a beat of the grid"}
  if(asks&&r.file==="ok"&&r.grid.length&&t.wheel){const b=beatsOf(r.grid,r.secs+5),g=Array.from(b.subarray(1),(v,i)=>v-b[i]).sort((p,q)=>p-q);Object.assign(t,{row,picked:!!r.picked,wants:{A:row.cues.A,T:g[g.length>>1],secs:r.secs}});
    if(r.off)no="The drop you picked isn’t on a beat of the grid";else if(no&&stillGood(row.decided?.drop,r.secs))no+=". You said none of the places fit"}
  return{...t,skip:no}}
// ---- listening to one track
const HOP=64;
function band(x,sr,type,hz,q=.7071){const w=2*Math.PI*hz/sr,c=Math.cos(w),a=Math.sin(w)/2/q,n=1+a,b0=(type==="low"?1-c:1+c)/2/n,b1=(type==="low"?1-c:-1-c)/n,a1=-2*c/n,a2=(1-a)/n,y=new Float32Array(x.length);let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<x.length;i++){const v=b0*x[i]+b1*x1+b0*x2-a1*y1-a2*y2;x2=x1;x1=x[i];y2=y1;y1=v;y[i]=v}return y}
function power(x){const n=Math.floor(x.length/HOP),e=new Float32Array(n);for(let i=0,k=0;i<n;i++){let s=0;for(let j=0;j<HOP;j++,k++)s+=x[k]*x[k];e[i]=s/HOP}return e}
// How suddenly one band gets louder, moment by moment, against the track's own hard hits. A kick or a snare is far
// steeper than a bass note or a ghost hit, so those hardly count.
function rises(e){const n=e.length,f=new Float32Array(n),l=e.map(Math.sqrt);let peak=[];// louder than anything in the 35 ms before: the second bump of a kick, or of a clap, isn't a new hit
  for(let i=4;i<n;i++){let m=0;for(let j=Math.max(0,i-24);j<=i-4;j++)if(l[j]>m)m=l[j];f[i]=Math.max(0,l[i]-m)}for(let i=0;i+690<n;i+=690){let m=0;for(let j=0;j<690;j++)m=Math.max(m,f[i+j]);peak.push(m)}
  peak.sort((a,b)=>a-b);const top=peak[Math.floor(peak.length*.75)]||1;return f.map(v=>Math.min(1.5,v/top))}
// Where a snare is and a kick mostly isn't: 1 to 5 kHz
const crack=(x,sr)=>band(band(band(x,sr,"high",1000),sr,"high",1000),sr,"low",5000);
// Which small shift puts these beats on the drums. The first beat given has to be a 1. Three things mark the beat: a kick on all
// four, a snare two beats apart, or a kick on the 1 with a snare on 2 and 4, or on 3. Broken beats don't have the first, and
// their off-beat kicks and bass notes can outnumber the hits on the beat. Those seldom look like the last one.
// It looks up to `reach` seconds either side of `mid`. `clear` is how far the best place there stands out from the rest of the beat,
// `away` how far the best place outside it does, `hit` how hard the best anywhere hits, and `share` how the first compares with that.
function lineUp(kick,snare,sr,beats,T,mid=0,reach=Math.min(NUDGE,REACH*T)){
  const step=.001,N=Math.round(T/step),n=[0,0,0,0],fold=f=>{const s=[0,1,2,3].map(()=>new Float64Array(N));n.fill(0);
    beats.forEach((b,j)=>{const at=(b-T/2)*sr/HOP;if(at<1||at+T*sr/HOP+2>=f.length)return;n[j%4]++;const q=s[j%4];for(let k=0;k<N;k++){const p=at+k*step*sr/HOP,i=Math.floor(p);q[k]+=f[i]+(f[i+1]-f[i])*(p-i)}});
    return s.map((q,c)=>q.map((_,k)=>{let v=0;for(let j=-4;j<=4;j++)v+=q[(k+j+N)%N]*(5-Math.abs(j));return v/25/Math.max(1,n[c])}))};
  const K=fold(kick),S=fold(snare);if(!Math.min(...n))return null;const w=new Float64Array(N);let mean=0,any=0,out=0,best=-1;const near=k=>Math.abs(k*step-T/2-mid)<=reach;
  for(let k=0;k<N;k++){w[k]=Math.pow(K[0][k]*K[1][k]*K[2][k]*K[3][k],.25)+Math.max(Math.sqrt(S[0][k]*S[2][k]),Math.sqrt(S[1][k]*S[3][k]))+Math.sqrt(K[0][k]*Math.max(Math.sqrt(S[1][k]*S[3][k]),S[2][k]));mean+=w[k]/N}
  for(let k=0;k<N;k++){any=Math.max(any,w[k]);if(!near(k))out=Math.max(out,w[k]);else if(best<0||w[k]>w[best])best=k}
  // The kick gives the exact time: a clap is several quick bursts, and its loudest can be 30 ms late
  let at=best,top=0,most=0;for(let k=0;k<N;k++)most=Math.max(most,K[0][k]+K[1][k]+K[2][k]+K[3][k]);for(let k=Math.max(0,best-45);k<=Math.min(N-1,best+45);k++){const v=K[0][k]+K[1][k]+K[2][k]+K[3][k];if(v>top&&near(k)){top=v;at=k}}if(top<most*.3)at=best;
  return{shift:at*step-T/2,clear:w[best]/(mean+1e-9),away:out/(mean+1e-9),hit:any,share:w[best]/(any+1e-9)}}
// Does the beat finder's own steady beat, {T, p, slide} from analysis/finder.py, say the same as this grid? Same tempo, every beat
// within 10 ms once one shift is taken out, that shift no more than any grid may be moved, and near where the
// drums were found: a bass note just behind the kick can pull those 40 ms late. Otherwise `note` says what it heard.
// Half or double the tempo isn't enough: that couldn't show a grid that's half a beat out.
function confirms(beats,T,shift,h){
  if(!(h.T>0)||h.slide>.02)return{note:"Our beat finder couldn’t find a steady beat in it"};
  if(Math.abs(h.T/T-1)>.0015)return{note:`Our beat finder hears ${Math.round(600/h.T)/10} BPM, and the grid says ${Math.round(600/T)/10}`};
  let x=0,y=0;const at=Array.from(beats,b=>2*Math.PI*(b-h.p)/h.T);for(const a of at){x+=Math.cos(a);y+=Math.sin(a)}const m=Math.atan2(y,x),wrap=a=>a-Math.round(a/2/Math.PI)*2*Math.PI,late=m/2/Math.PI*h.T;
  const e=at.map(a=>Math.abs(wrap(a-m))/2/Math.PI*h.T).sort((p,q)=>p-q);if(e[Math.floor((e.length-1)*.9)]>.01)return{note:"Our beat finder hears one steady tempo, and the grid doesn’t keep to it"};
  if(Math.abs(late)>Math.min(NUDGE,REACH*T)||Math.abs(late+shift)>.15*T)return{note:`Our beat finder puts the beat about ${Math.round(Math.abs(late)*1000)} ms ${late>0?"before":"after"} your grid`};
  return{shift:-late}}
// Does the grid jump to another part of the beat and stay there? After a jump the drums play the same pattern as before, only moved.
// So for each place it could happen, with two parts of eight bars or more after it, this asks where what comes after fits best on what
// came before: on all of it together, or on any one part, as an ending is often like the intro. A quiet ending or an off-beat bass line
// can also point elsewhere, but not with the whole of a pattern heard before. It looks at every place in the bar, as the count can slip
// by a beat too. Most of the parts after it have to agree, and the moved pattern has to fit clearly better than the one in place.
const SAME=.7,JUMP=.25,PER=96; // how well the moved pattern has to fit, where 1 is exactly the same, and how much better than in place; and steps in a beat
function jumps(kick,snare,sr,use,at,T,shift){
  const N=4*PER,step=T/PER,wide=Math.max(1,Math.round(.012/step)),wrap=k=>(k+N)%N,n=at.length;
  // One part's drums laid over four beats, in each band, and forgiving 12 ms either way. Each band counts the same over the whole track
  const parts=at.map(i=>[kick,snare].map(f=>{const q=new Float64Array(N);for(let j=0;j<32;j++)for(let k=0,p=(use[i+j]+shift)*sr/HOP;k<PER;k++,p+=step*sr/HOP){const m=Math.floor(p);if(m>=0&&m+1<f.length)q[j%4*PER+k]+=f[m]+(f[m+1]-f[m])*(p-m)}
    const o=q.map((_,k)=>{let v=0;for(let d=-wide;d<=wide;d++)v+=q[wrap(k+d)]*(wide+1-Math.abs(d));return v/(wide+1)**2}),mean=o.reduce((a,v)=>a+v,0)/N;return o.map(v=>v-mean)}));
  for(const b of[0,1]){const w=Math.sqrt(parts.reduce((a,q)=>q[b].reduce((s,v)=>s+v*v,a),0))||1;for(const q of parts)q[b]=q[b].map(v=>v/w)}
  // How each part, moved by d, falls on itself and on each part before it. Everything else is sums of these
  const on=parts.map((p,j)=>parts.slice(0,j+1).map(r=>{const c=new Float64Array(N);p.forEach((y,b)=>{const z=r[b];for(let d=0;d<N;d++){let v=0;for(let k=0;k<N-d;k++)v+=y[k+d]*z[k];for(let k=N-d;k<N;k++)v+=y[k+d-N]*z[k];c[d]+=v}});return c}));
  const size=(a,z)=>{let v=0;for(let i=a;i<z;i++)for(let j=a;j<z;j++)v+=on[Math.max(i,j)][Math.min(i,j)][0];return Math.sqrt(Math.max(v,1e-12))},off=d=>Math.abs(d/PER-Math.round(d/PER)),top=(c,ok)=>c.reduce((m,v,d)=>ok(d)?Math.max(m,v):m,-1),home=d=>off(d)<=.08,away=d=>off(d)>=.15;
  // How well parts a to z fit what came before s, at each move. A part with next to no drums is no guide
  const fits=(a,z,s)=>{const u=size(a,z),w=size(0,s),c=new Float64Array(N).fill(-1),all=new Float64Array(N);for(let i=0;i<s;i++){const e=new Float64Array(N),r=size(i,i+1);for(let j=a;j<z;j++)on[j][i].forEach((v,d)=>e[d]+=v);e.forEach((v,d)=>{all[d]+=v;if(r>.15*w/s)c[d]=Math.max(c[d],v/u/r)})}return c.map((v,d)=>Math.max(v,all[d]/u/w))};
  for(let s=2;s+2<=n;s++){
    const c=fits(s,n,s),far=top(c,away),to=c.findIndex((v,d)=>away(d)&&v===far);if(far<SAME||far-top(c,home)<=JUMP)continue;
    let yes=0;for(let j=s;j<n;j++){const p=fits(j,j+1,s);if(top(p,d=>Math.min(wrap(d-to),wrap(to-d))<=.05*PER)>top(p,home))yes++}
    if(yes>=(n-s)*.6)return true}
  return false}
const HITLAG=.0028; // how much later the measure above peaks than the kick itself starts, from made-up kicks
const db=v=>10*Math.log10(v+1e-10),avg=(a,i,j)=>{let s=0,n=0;for(let k=Math.max(0,i);k<Math.min(a.length,j);k++){s+=a[k];n++}return n?s/n:-100};
// The three bands judge.py reads, as steep as it has them. The two lower ones don't need the full rate, which saves time
function partsOf(x,sr){const only=(x,sr,a,b)=>{for(let i=0;i<2;i++)x=band(band(x,sr,"high",a),sr,"low",b);return x},h=new Float32Array(x.length>>1);for(let i=0;i<h.length;i++)h[i]=(x[2*i]+x[2*i+1])/2;
  const twice=e=>{const y=new Float32Array(e.length*2);for(let i=0;i<e.length;i++)y[2*i]=y[2*i+1]=e[i];return y};return{lo:twice(power(only(h,sr/2,35,130))),mid:twice(power(only(h,sr/2,300,3000))),hi:power(only(x,sr,5000,10500))}}
// What the sound itself says, before any grid. pcm is [left, right].
function sense(pcm,sr){const x=new Float32Array(pcm[0].length),R=pcm[1]||pcm[0];for(let i=0;i<x.length;i++)x[i]=(pcm[0][i]+R[i])/2;const low=power(band(x,sr,"low",150));return{sr,end:x.length/sr,low,high:power(band(x,sr,"high",5000)),all:power(x),kick:rises(low),snare:rises(power(crack(x,sr))),parts:partsOf(x,sr)}}
// Lines the grid up with the drums, then measures each bar
const listen=(pcm,sr,t)=>judge(sense(pcm,sr),t);
function judge({sr,end,low,high,all,kick,snare,parts},t){
  const raw=beatsOf(t.grid,end);if(raw.length<64)return{skip:"Too short"};
  const c=nearest(raw,t.cues.C),a=nearest(raw,t.cues.A),gaps=Array.from(raw.subarray(a+1),(v,i)=>v-raw[a+i]).sort((p,q)=>p-q),T=gaps[gaps.length>>1],use=raw.subarray(a+(c-a)%4),whole=lineUp(kick,snare,sr,use,T);
  if(!whole||whole.clear<2)return{skip:"No steady drums to line the grid up with"};
  // Eight bars at a time. In some, an off-beat bass line stands out more than the drums, so the three clearest decide where the beat is.
  // A part with next to no drums has no say. Neither half may point clearly elsewhere: that's a grid that jumps partway
  const at=[];for(let i=0;i+32<=use.length;i+=32)at.push(i);const part=(i,...near)=>lineUp(kick,snare,sr,use.subarray(i,i+32),T,...near),eights=at.map(i=>part(i)).filter(Boolean),loud=Math.max(...eights.map(q=>q.hit)),heard=eights.filter(q=>q.hit>=loud*.2),half=heard.length>>1;
  const best=(k,Q)=>Q.map(q=>q[k]).sort((p,q)=>q-p).slice(0,3).reduce((p,q)=>p+q,0),onIt=(Q,least)=>best("clear",Q)>=best("away",Q)*least;
  if(!onIt(heard,1)||!onIt(heard.slice(0,half),.4)||!onIt(heard.slice(half),.4))return{skip:"The drums don’t fall on the grid that cue C is on"};
  // Does it hold from start to end? Each part looks close to where the whole track lines up, so it can't jump to an off-beat.
  // A small steady slide is only the export's rounding, and is taken out. Too few parts on the beat, or all of them bunched together, isn't holding.
  const P=[];for(const i of at){const q=part(i,whole.shift,.12*T);if(q&&(q.clear>=8||q.clear>=2.5&&q.share>=.5))P.push([use[i+16],q.shift])}
  if(P.length<3)return{skip:"No steady drums to line the grid up with"};
  const mid=v=>{const s=[...v].sort((p,q)=>p-q);return s[s.length>>1]},g=[];for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++)if(P[j][0]-P[i][0]>20)g.push((P[j][1]-P[i][1])/(P[j][0]-P[i][0]));
  const long=use[use.length-1]-use[0];let confirmed=false,slope=g.length?mid(g):0,base=mid(P.map(([s,v])=>v-slope*s)),miss=P.map(([s,v])=>Math.abs(v-slope*s-base)).sort((p,q)=>p-q),worst=miss[Math.floor((miss.length-1)*.9)];
  if(worst>SLIP||Math.abs(slope)*long>DRIFT*T||P.length<at.length*.27||P[P.length-1][0]-P[0][0]<long/2){
    // The parts disagree, but one off-beat bass line can do that. A beat finder that never saw the grid settles it, if it has heard the track
    const skip="The grid slides off the beat";if(!t.heard)return{skip,unsure:true};const v=confirms(use,T,whole.shift,t.heard);if(v.note)return{skip,note:v.note};base=v.shift+HITLAG;slope=0;confirmed=true}
  if(jumps(kick,snare,sr,use,at,T,whole.shift))return{skip:"The grid jumps to another part of the beat"};
  const beats=raw.map(b=>b+base+slope*b-HITLAG),lead=Math.floor((c-a)/4),zero=c-lead*4,bar=q=>q===undefined?null:(nearest(raw,q)-zero)/4;
  const n=Math.floor((beats.length-zero+.1)/4),lo=[],hi=[],tot=[],mean=(e,i)=>{const p=Math.max(0,Math.round(beats[zero+i*4]*sr/HOP)),z=Math.min(e.length,Math.round(beats[zero+i*4+4]*sr/HOP));let s=0;for(let k=p;k<z;k++)s+=e[k];return db(s/Math.max(1,z-p))};
  for(let i=0;i<n;i++){lo.push(mean(low,i));hi.push(mean(high,i));tot.push(mean(all,i))}
  const top=mid(tot.slice(lead,lead+16));let bars=n;while(bars>lead&&tot[bars-1]<top-24)bars--;
  if(bars-lead<24)return{skip:"Under 24 bars after the drop"};
  const D=bar(t.cues.D),E=bar(t.cues.E),marks=[["Intro",0],["Drop",lead],["Breakdown",D],["Second drop",E]].filter(([w,b],i)=>i<2||b>lead&&b<bars).sort((p,q)=>p[1]-q[1]);
  return{skip:null,confirmed,beats,zero,bars,out:bars,bpm:Math.round(600/T)/10,bpm_sure:1,one_sure:1,start:beats[zero],drops:[{time:beats[c],bar:lead,sure:1}],D,E,H:bar(t.cues.H),lo,hi,tot,shift:base-HITLAG,empties:empties(levelsOf(parts,Array.from({length:n+1},(_,i)=>beats[zero+i*4]??end),sr),lead),
    sections:marks.map(([w,b],i)=>[w,b,marks[i+1]?marks[i+1][1]:bars]).filter(([,p,q])=>q>p)}}
// Is there bass in these bars? Measured against the track's own bassiest stretch. Hot cue C is the drop, but in many tracks the bass comes later
const bassy=t=>t.top??(t.top=[...t.lo].sort((a,b)=>b-a)[Math.floor(t.lo.length*.2)]),hasBass=(t,a,b)=>avg(t.lo,a,b)>bassy(t)-9;
// Which kinds of mix the sound of the incoming track allows. A bass swap needs bass to swap in, and a blend needs there to be none
function suits(kind,n){const C=n.drops[0].bar,before=hasBass(n,C-16,C),at=hasBass(n,C,C+8);return kind==="swap"?before:kind==="blend"?!before&&!at:hasBass(n,C-4,C)||at}
// ---- where a real track can hand over to the next one
// Each place is a whole number of 8-bar blocks after C, so the next track's drop lands on a block line too.
function waysOut(o,bars,pace){
  const C=o.drops[0].bar,first=pace==="quick"?16:24,out=[];let known=false; // whether anything but the bar count spoke for a place
  for(let s=C+first;s+bars<=o.bars;s+=8){
    const past=s-C,end=s+bars;if(avg(o.tot,s,end)<avg(o.tot,C,C+16)-18)continue;       // hardly anything left to mix with
    if(o.E!==null&&o.E>s+.5&&o.E<end-.5)continue;                                       // two drops would clash
    let score=past%16===0?1:0,why=`it’s ${past} bars after its drop, on a block line`;const say=(n,w)=>{score+=n;why=w};
    const fall=b=>avg(b,s-8,s)-avg(b,s,s+8),bass=fall(o.lo),tops=fall(o.hi);
    if(bass>=6||tops>=6||o.D!==null&&Math.abs(o.D-s)<.5||o.E!==null&&Math.abs(o.E-end)<.5)known=true;
    if(bass>=6||tops>=6)say(3,`${bass>=tops?"the bass":"the drums"} thin${bass>=tops?"s":""} out there`);
    if(o.D!==null&&Math.abs(o.D-s)<.5)say(bass>=6||tops>=6?1:3,"its breakdown starts there");
    if(o.E!==null&&Math.abs(o.E-end)<.5)say(4,"the new drop lands where its second drop would have");
    if(o.E!==null&&s>o.E-.5&&s<o.E+15.5)score-=2;                                       // the second drop has only just come
    if(o.D!==null&&o.D>s+.5&&o.D<end-.5)score-=1;                                       // the old beat would vanish mid-mix
    score-=pace==="quick"?past/16:pace==="long"?Math.max(0,96-past)/32:Math.abs(past-48)/32;
    out.push({leave:s,score,why,hint:o.H!==null&&Math.abs(o.H-s)<.5?1:0})}
  // Nothing spoke for any of them: go by where the track starts to empty for good, if that's sure. The nearest line at or before it
  const e=o.empties;if(!known&&e&&e.bar!==null&&e.sure>=EMPTY.sure)for(const x of out){const d=e.bar-x.leave;if(d<-1||d>6)continue;x.score+=3;
    x.why=`${listed(e.bands.map(b=>"the "+b)).replace(" or "," and ")} thin${e.bands.length>1||e.bands[0]==="drums"?"":"s"} out for good ${d>1?`${d} bars later`:"there"}, ${e.after} bars after its drop`}
  return out}
// ---- playing it at the set's pace. Speed and pitch move together, as on a player with key lock off
const TAPS=16,FINE=512;let SINC=null;
function sinc(){if(SINC)return SINC;SINC=new Float32Array((FINE+1)*TAPS);for(let p=0;p<=FINE;p++){let s=0;for(let k=0;k<TAPS;k++){const x=k-TAPS/2+1-p/FINE,y=x*.95,w=.5+.5*Math.cos(Math.PI*x/(TAPS/2)),v=Math.abs(x)>=TAPS/2?0:(y?Math.sin(Math.PI*y)/(Math.PI*y):1)*w;SINC[p*TAPS+k]=v;s+=v}for(let k=0;k<TAPS;k++)SINC[p*TAPS+k]/=s}return SINC}
const secAt=(t,bar)=>{const p=t.zero+bar*4,i=Math.max(0,Math.min(t.beats.length-2,Math.floor(p)));return t.beats[i]+(t.beats[i+1]-t.beats[i])*(p-i)}; // a place in the file, for a bar of the track
// It comes out a piece at a time, about two seconds long
const STEP=512,BIT=172*STEP; // the place in the file is worked out every 12 ms, and drawn straight between
function*warped(pcm,sr,t){
  const z=secs(t.from),len=Math.ceil((secs(t.to)-z+.05)*SR),S=sinc(),L=pcm[0],R=pcm[1]||pcm[0],n=L.length,src=i=>secAt(t,barAt(z+i/SR)-t.at)*sr;let a=src(0);
  for(let at=0;at<len;at+=BIT){const size=Math.min(BIT,len-at),l=new Float32Array(size),r=new Float32Array(size);
   for(let i=0;i<size;i+=STEP){const b=src(at+i+STEP),d=(b-a)/STEP,e=Math.min(size,i+STEP);
    for(let j=i,p=a;j<e;j++,p+=d){const q=Math.floor(p),f=Math.round((p-q)*FINE)*TAPS,s=q-TAPS/2+1;if(s<0||s+TAPS>n)continue;let u=0,v=0;for(let k=0;k<TAPS;k++){const w=S[f+k];u+=L[s+k]*w;v+=R[s+k]*w}l[j]=u;r[j]=v}a=b}
   if(!at){const fade=Math.min(len,Math.round(.004*SR));for(let i=0;i<fade;i++){l[i]*=i/fade;r[i]*=i/fade}}yield{at,len,x:[l,r]}}}
function warp(pcm,sr,t){let out=null;for(const{at,len,x}of warped(pcm,sr,t)){out=out||[new Float32Array(len),new Float32Array(len)];out[0].set(x[0],at);out[1].set(x[1],at)}return out}
// One piece of work for the background: listen to a track, and say what we'd change if it's been analysed (`only` that, if it can't be mixed anyway),
// get one ready for picking its drop, or fit one to the set, real or made up, and give() its sound a piece at a time. A picked drop isn't a cue, so what we'd change goes by the track's own cues
async function job(q,rest,give){if(q.listen){const t=q.listen,S=sense(q.pcm,q.sr),r=q.only?{}:judge(S,t),m=t.heard?.more,own=t.row?{...t,cues:t.row.cues}:t;return m?{...r,fixes:suggest(own,m,S),places:dropPlaces(own,m)}:r}
  if(q.look){const x=q.pcm||await alone(q.t);return{x,w:look(x,q.sr,q.look)}}
  const p=peaks(q.t,q.slow),cut=function*(x){for(let at=0;at<x[0].length;at+=BIT)yield{at,len:x[0].length,x:x.map(c=>c.slice(at,at+BIT))}};for(const s of q.pcm?warped(q.pcm,q.sr,q.t):cut(await render(q.t,q.slow,rest))){p.add(s.x[0]);give(s);await rest()}return{p:p.done()}}
if(typeof module!=="undefined")module.exports={crack,rises,band,power,wheelOf,beatsOf,nearest,fromExport,lineUp,sense,confirms,judge,listen,waysOut,suits,warp,secAt};
