// Real tracks, on made-up drums in several styles: node player/tests/real.test.js
const A=require("assert"),{STYLES,beat,SR}=require("./beats.js"),L=require("./made-up-library.js").load("real.js");
// Keys, however they're spelt
for(const[k,w]of Object.entries({"8A":"8A","08a":"8A","12B":"12B",Am:"8A",C:"8B","F#m":"11A",Gbm:"11A","A♭m":"1A",Bbm:"3A",Eb:"5B","G minor":"6A",Dmin:"7A","E maj":"12B","1m":"8A","1d":"8B","6d":"1B","10m":"5A","13A":null,"":null,H:null,"All":null}))A.strictEqual(L.wheelOf(k),w,k);
// What the export alone can rule out, and names that try to be part of the page
const row=(o={})=>({k:1,name:'<img src=x onerror="y">&lt;b&gt; R&B',artist:"",genre:"",key:"8A",secs:200,file:"ok",grid:[[.1,120,1]],cues:{A:.1,C:64.1},...o}),t0=L.fromExport(row());
A.strictEqual(t0.skip,null);A(!/[<>"]|&lt;/.test(t0.name));A.strictEqual(t0.genre,"No genre");
for(const[o,why]of[[{file:"missing"},/isn’t where/],[{grid:[]},/grid/],[{key:""},/^No key/],[{key:"?"},/can’t read/],[{cues:{}},/A or C/],[{cues:{A:1}},/cue C$/],[{cues:{A:70,C:64.1}},/before/],[{cues:{A:.1,C:64.3}},/isn’t on a beat/]])A(why.test(L.fromExport(row(o)).skip),String(why));
// More than one tempo in the grid: each holds until the next starts
const b=L.beatsOf([[1,120,1],[11,60,1]],15);A.deepStrictEqual([...b].slice(-6),[10,10.5,11,12,13,14]);A(Math.abs(b[0])<1e-9);
// Lining up: right to 3 ms wherever the grid sits, and never half a beat or a third of one out
const heard={},KEPT={};let worst=0;
for(const s in STYLES){const t=beat(s),said=L.sense([t.x],SR);KEPT[s]={t,said};const go=(off,bpm=t.bpm,o={})=>{const at=b=>t.late+off+b*240/bpm;return L.judge(said,{grid:[[at(0),bpm,1]],cues:{A:at(0),C:at(16),D:at(32),E:at(48),...o}})};
  for(const off of[0,.0512,.057,-.057]){const r=go(off);A.strictEqual(r.skip,null,s+" "+r.skip);for(const b of[0,40,78])worst=Math.max(worst,Math.abs(L.secAt(r,b)-t.at(b)));heard[s]=r;A(Math.abs(r.bars-80)<=1);A.deepStrictEqual([r.drops[0].bar,r.D,r.E],[16,32,48])}
  for(const off of[t.T/2,-t.T/2,t.T/3,t.T/4,-t.T/4])A(/don’t fall|No steady/.test(go(off).skip),`${s} took a grid that's ${off.toFixed(3)} s out`);
  if(s==="dnb"||s==="house"){A(go(0,t.bpm*1.004).skip,s+" took a wrong tempo");const r=go(0,t.bpm+.004);A.strictEqual(r.skip,null);worst=Math.max(worst,Math.abs(L.secAt(r,78)-t.at(78)))}} // the export rounds its BPM, and that slide is taken out
A(worst<.003,worst+" s out");
// Bass stabs a quarter of a beat early that stand out more than the snares: still the right grid, and still no other
for(const s of["breaks","dnb"])for(const stabs of[[.75,2.75],[1.75,3.75]]){const t=beat(s,.3,stabs),said=L.sense([t.x],SR),go=(off,q=1)=>{const at=b=>t.late+off+b*4*t.T*q;return L.judge(said,{grid:[[at(0),t.bpm/q,1]],cues:{A:at(0),C:at(16)}})};
  const r=go(0);A.strictEqual(r.skip,null,s+" "+r.skip);A(Math.abs(L.secAt(r,40)-t.at(40))<.005);
  for(const off of[t.T/4,-t.T/4,t.T/2,-t.T/2])A(go(off).skip,`${s} with stabs took a grid that's ${off.toFixed(3)} s out`);
  for(const d of[.1,-.1])A(go(0,1+d/320).skip,`${s} with stabs took a grid that drifts ${d} of a beat`)}
// A bass note close behind the kick can make a right grid seem to slide. The beat finder, which never saw the grid, can settle that
{const t=beat("dnb"),said=L.sense([t.x],SR),kick=said.kick.slice(),T=t.T;for(let b=64;b<320;b++)if(b>>5&1)for(let d=-2;d<=3;d++){const i=Math.round((t.at(b/4)+.12*T)*SR/64)+d;if(i<kick.length)kick[i]=Math.max(kick[i],1.4*(1-Math.abs(d)/5))}
  const go=(heard,{off=0,q=1,jump=null}={})=>{const at=b=>t.late+off+b*4*T*q,grid=[[at(0),t.bpm/q,1]];if(jump)grid.push([at(jump)+T/4,t.bpm,1]);return L.judge({...said,kick},{grid,cues:{A:at(0),C:at(16)},heard})},right={T,p:t.at(3),slide:.002},no=(r,w)=>{A.strictEqual(r.skip,"The grid slides off the beat");A(w.test(r.note),r.note)};
  A.deepStrictEqual(go(),{skip:"The grid slides off the beat",unsure:true}); // not heard yet
  for(const off of[0,.03,-.03]){const r=go(right,{off});A.strictEqual(r.skip,null,r.note);A(r.confirmed);for(const b of[0,40,70])A(Math.abs(L.secAt(r,b)-t.at(b))<.003)}
  no(go({}),/couldn’t find/);no(go({...right,slide:.03}),/couldn’t find/);no(go({...right,p:right.p+T/2}),/puts the beat about \d+ ms/);
  for(const k of[2,.5,1.004])no(go({...right,T:T*k}),/hears [\d.]+ BPM, and the grid says 174/);
  // The other way round: the finder is right and the grid is not
  const beats=(off=0,q=1,cut=1e9)=>Float64Array.from({length:320},(_,i)=>t.at(0)+off+i*T*q+(i>=cut?T/4:0));
  A(Math.abs(L.confirms(beats(.03),T,-.03,right).shift+.03)<1e-6);
  for(const m of[1/4,1/3,1/2])for(const w of[m,-m])A(L.confirms(beats(w*T),T,0,right).note,"moved "+w); // the drums were found at the grid's own place, and the finder says elsewhere
  for(const d of[.1,-.1,.3,1])A(L.confirms(beats(0,1+d/320),T,0,right).note,"drifts "+d);
  for(const c of[160,240])A(L.confirms(beats(0,1,c),T,0,right).note,"jumps at "+c)}
// A grid that jumps to another part of the beat and stays there, or music that does so under a steady grid. A quiet ending isn't a jump
{const OUT=/jumps to another|don’t fall|slides off/;let caught=0;
for(const s in STYLES){const{t,said}=KEPT[s],T=t.T,grid=[[t.at(0),t.bpm,1]],cues={A:t.at(0),C:t.at(16)},at=b=>Math.round(t.at(b)*SR/64),cut=at(60);
  for(const[b,w]of[[40,1/4],[56,1/3],[60,-1/4],[60,1/4],[60,1/2]]){const r=L.judge(said,{grid:[...grid,[t.at(b)+w*T,t.bpm,1]],cues});A(OUT.test(r.skip),`${s} took a grid that jumps ${w.toFixed(2)} of a beat at bar ${b}`);caught+=/jumps/.test(r.skip)}
  const by=Math.round(T/4*SR/64),later=f=>f.map((v,i)=>i<cut?v:f[i-by]);A(OUT.test(L.judge({...said,kick:later(said.kick),snare:later(said.snare)},{grid,cues}).skip),s+" took music that jumps");
  // From bar 60 only a hit halfway between the beats is left: high like a snare, or low like a kick
  for(const left of["snare","kick"]){const end={kick:said.kick.slice().fill(0,cut),snare:said.snare.slice().fill(0,cut)};for(let b=240;at((b+1)/4)<end[left].length;b++)for(let d=-3;d<=3;d++)end[left][at((b+.5)/4)+d]=1-Math.abs(d)/4;
    A(!/jumps/.test(L.judge({...said,...end},{grid,cues}).skip||""),`${s} seemed to jump at a quiet ending`)}}
A(caught>10,caught+" jumps caught as jumps")}
// Ways out. Levels in dB per bar: loud from C, bass gone at D, all back at E, bass gone again for good
const lv=f=>Array.from({length:128},(_,i)=>f(i)),shape=(o={})=>({drops:[{bar:32}],bars:128,D:64,E:80,H:null,tot:lv(()=>-12),lo:lv(i=>i<32||i>=64&&i<80||i>=112?-40:-14),hi:lv(()=>-30),...o}),best=(o,k,p="normal")=>L.waysOut(o,k,p).sort((a,b)=>b.score-a.score)[0];
A.strictEqual(best(shape(),16).leave,64);A(/second drop would have/.test(best(shape(),16).why));
for(const k of[8,16,32])for(const p of["quick","normal","long"]){const w=L.waysOut(shape(),k,p);A(w.length);for(const x of w){A.strictEqual((x.leave-32)%8,0);A(x.leave+k<=128);A(!(80>x.leave&&80<x.leave+k),"two drops clash")}}
A(/bass thins out/.test(best(shape({E:null,D:null}),16,"long").why));A(/block line/.test(best(shape({E:null,D:null,lo:lv(()=>-14)}),16).why));
const plain=shape({E:null,D:null}),H=shape({E:null,D:null,H:112});A.deepStrictEqual(L.waysOut(plain,16,"normal").map(x=>x.score),L.waysOut(H,16,"normal").map(x=>x.score)); // H never changes a score
A(!L.waysOut(shape({tot:lv(i=>i>=100?-50:-12)}),16,"normal").some(x=>x.leave>=104),"left in the silence");
// The bass doesn't always come in at C. No bass at all: only a blend. Bass from C on: anything but a long swap. Bass before C too: any swap
const inc=f=>({drops:[{bar:32}],lo:lv(f)}),may=t=>["swap","filter","cut","blend"].filter(k=>L.suits(k,t)).join();
A.strictEqual(may(inc(i=>i<48?-40:-14)),"blend");A.strictEqual(may(inc(i=>i<32?-40:-14)),"filter,cut");A.strictEqual(may(inc(i=>i<8?-40:-14)),"swap,filter,cut");A.strictEqual(may(inc(i=>i>=32&&i<64?-40:-14)),"swap,filter,cut");
// Fitted to a set: every beat lands where the set says, through a tempo change
const mk=(s,i,bpm)=>{const r=heard[s];return{k:i,name:s+i,artist:"",genre:"Test",wheel:"8A",key:"A minor",real:true,...r}},set=[mk("garage",0),mk("breaks",1),mk("garage4",2)];
L.plan({genre:["Test"],keys:"close",kinds:["filter","cut"],pace:"normal",tracks:999},set);const{SET,MIXES,NOTES_ON_SET,PACE}=L.now();
A.strictEqual(SET.length,3,NOTES_ON_SET.join());for(const m of MIXES){A(/leaves here because/.test(m.why));A.strictEqual((m.s-m.o.at-m.o.drops[0].bar)%8,0);A.strictEqual(m.n.at+m.n.drops[0].bar,m.s+m.bars)}
let off=0;for(const t of SET){const T=60/t.bpm,{x}=beat(t.name.slice(0,-1)),[y]=L.warp([x],SR,t),k=L.rises(L.power(L.band(y,SR,"low",150))),s=L.rises(L.power(L.crack(y,SR))),z=L.secs(t.from);
  for(let m=Math.ceil(t.from)+1;m+8<t.to;m+=8){const bs=Float64Array.from({length:32},(_,i)=>L.secs(m+i/4)-z),q=L.lineUp(k,s,SR,bs,T);if(q&&q.clear>5)off=Math.max(off,Math.abs(q.shift-.0028))}}
A(off<.004,off+" s off the set's beat");
// A track with no bass at its drop gets a plain blend, and the plan keeps the bass going till it's over
const two=[{...mk("garage",0),bpm:130},{...mk("garage4",1),bpm:131,lo:heard.garage4.lo.map((v,i)=>i<40?-60:v)}];L.plan({genre:["Test"],keys:"close",kinds:["swap","filter","cut","blend"],pace:"normal",tracks:999},two);
const m=L.now().MIXES[0];A.strictEqual(m.id,"blend");A(/no bass at its drop/.test(m.why));for(let b=m.s;b<m.s+m.bars;b++)A(L.val(m.o.deck,"low",b)===0&&L.val(m.n.deck,"low",b)===0);A.strictEqual(L.val(m.o.deck,"fader",m.s+m.bars),0);
// Awkward input is left out, never an error
A(L.listen([new Float32Array(SR*60)],SR,{grid:[[0,120,1]],cues:{A:0,C:32}}).skip);A(L.listen([new Float32Array(100)],SR,{grid:[[0,120,1]],cues:{A:0,C:32}}).skip);
console.log("real tracks: all passed; grids right to",(worst*1000).toFixed(1),"ms in",Object.keys(STYLES).length,"styles, set beats to",(off*1000).toFixed(1),"ms");
