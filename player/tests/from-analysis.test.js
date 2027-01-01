// Places for a drop, and what a pick turns into: node player/tests/from-analysis.test.js
const A=require("assert"),F=require("../from-analysis.js"),K=require("../pick.js"),L=require("./made-up-library.js").load("real.js");
const T=60/125,near=(a,b,w="")=>A(Math.abs(a-b)<1e-6,`${w} ${a} isn't ${b}`),bar=b=>.2+b*4*T;
// 100 bars, with the music starting at bar 2. Each bar's start is counted back in fours, so it moves with the bar
const more=(o={})=>({bpm:125,T,p:.2,slide:.002,bpm_sure:.99,one_sure:.9,maybe:[40,32,5].map(b=>({bar:b,time:bar(b),start:null})),starts:Array.from({length:100},(_,b)=>b<6?null:2+(b-2)%4),...o});
// Who can be asked at all
A.strictEqual(F.noPick(more(),T),null);for(const[o,w]of[[{bpm_sure:.3},/tempo/],[{slide:.05},/moves/],[{one_sure:.4},/the 1/],[{maybe:[]},/nowhere/]])A.match(F.noPick(more(o),T),w);A.match(F.noPick(null,T),/steady/);A.match(F.noPick(more(),T*2),/hears 125 BPM, and the grid says 62.5/);
// The places in the order given, however sure it is, each with its own start
const p=F.placesOf(more({maybe:more().maybe.map(d=>({...d,sure:1}))}));A.deepStrictEqual(p.map(x=>[x.bar,x.start]),[[40,4],[32,4],[5,null]]);A(p.every(x=>!("sure"in x)),"nothing here says how sure it is");
// Your own spot, on any bar: the start moves by up to 3 bars, so the count stays in fours
for(let b=6;b<100;b++){const s=F.placeAt(more(),b);A.strictEqual(s.long%4,0);A(s.start>=2&&s.start<6)}A.strictEqual(F.placeAt(more(),3).start,null);
// Your cue A is the start if it's before the place
const own=F.placeAt(more(),40,bar(8)+.03);A.deepStrictEqual([own.start,own.yours,own.long],[8,true,32]);A.strictEqual(F.placeAt(more(),40,bar(60)).yours,false);
// What's remembered: numbers and true or false only, and only for a track of the same length
const v=F.pickOf(more(),p[1],200,false);A.deepStrictEqual(Object.keys(v),["time","start","secs","own"]);near(v.time,bar(32));near(v.start,bar(4));A(Object.values({...v,...F.noneOf(200)}).every(x=>typeof x==="number"||typeof x==="boolean"));
A.strictEqual(F.stillGood(v,201),v);A.strictEqual(F.stillGood(v,210),null);A.strictEqual(F.stillGood(undefined,200),null);A.strictEqual(F.stillGood({...v,start:null},200),null);A(F.stillGood(F.noneOf(200),200).none);
// A pick stands in for cue C, on the export's own grid, which can be 50 ms away. A real cue C always wins
const row=(o={})=>({k:1,name:"Made Up",artist:"",genre:"House",key:"8A",secs:200,file:"ok",grid:[[.25,125,1]],cues:{},decided:{drop:v},...o}),q=F.cued(row());
near(q.cues.C,.25+32*4*T);near(q.cues.A,.25+4*4*T);A.strictEqual(L.fromExport(q).skip,null);
near(F.cued(row({cues:{A:.25}})).cues.A,.25);A.deepStrictEqual(F.cued(row({cues:{A:.25,C:9}})).cues,{A:.25,C:9});near(F.cued(row({cues:{A:150}})).cues.A,.25+16*T,"a cue A after the pick isn't a start");
const r0=row();F.cued(r0);A.deepStrictEqual(r0.cues,{},"the export's own row isn't changed");
const fe=o=>L.fromExport(row(o));A.strictEqual(fe({}).skip,null);A(fe({}).picked);A.deepStrictEqual([fe({cues:{A:.25}}).wants.A,Math.abs(fe({}).wants.T-T)<1e-9],[.25,true]);A.strictEqual(fe({cues:{A:.25,C:62}}).wants,undefined);A.strictEqual(fe({file:"missing"}).wants,undefined);
A.match(fe({decided:{drop:F.noneOf(200)}}).skip,/^No hot cue.*none of the places fit/);A.match(fe({grid:[[.2+T/2,125,1]]}).skip,/isn’t on a beat/);
for(const d of[{},undefined,{drop:F.noneOf(200)},{drop:{...v,secs:90}}])A.match(L.fromExport(F.cued(row({decided:d}))).skip,/No hot cue/);A(F.cued(row({grid:[[.2+T/2,125,1]]})).off,"half a beat away is not on the grid");
// What changes there, in words
const w=(...parts)=>{const lo=[],hi=[];for(const[n,l,h,k=l]of parts)for(let i=0;i<n*16;i++){lo.push(i%4?l:k);hi.push(h)}return{lo,hi}},x=w([16,.8,.4],[16,.1,.4],[8,.1,.1],[24,.9,.7],[16,.1,.1]);
A.match(F.changes(x,40),/bass and the drums come back here/);A.match(F.changes(x,32),/build-up stops here\. The full sound comes 8 bars later/);// The same kick all through: only the bass is new. A bar's gap is said as one, and with no kick before, the drums are new too
A.match(F.changes(w([16,.1,.3,1],[16,.5,.3,1]),16),/^The bass comes in here\.$/);A.match(F.changes(w([15,.5,.3,1],[1,.1,.3,1],[16,.5,.3,1]),16),/^The bass stops for a moment, and comes back here\.$/);A.match(F.changes(w([16,0,.3],[16,.8,.3]),16),/^The bass and the drums come in here\.$/);
A.match(F.changes(x,8),/Not much/);
// The picture: a tone that starts at bar 50, low then high
for(const[hz,low]of[[60,true],[4000,false]]){const sr=8820,y=new Float32Array(Math.round(bar(100)*sr)).map((_,i)=>i/sr<bar(50)?0:Math.sin(2*Math.PI*hz*i/sr)),g=F.look([y,y],sr,{T,p:.2,bars:100}),e=low?g.lo:g.hi;A.strictEqual(e.length,1600);A(Math.max(...e.slice(0,799))<.01&&Math.min(...e.slice(802))>.5,hz+" Hz")}
// Deciding, undoing, and putting one off
const d=new K.Drops(),list=[1,2,3].map(id=>({id}));d.say(1,v);A.strictEqual(K.nextUp(list,1,d).id,2);d.later(2);A.strictEqual(K.nextUp(list,2,d).id,3);d.say(3,F.noneOf(200));A.strictEqual(K.nextUp(list,3,d),null,"one that's put off doesn't come straight back");
A.strictEqual(d.undo(),3);A.strictEqual(d.of(3),null);A.strictEqual(d.undo(),2);A(!d.put.has(2));A.strictEqual(d.undo(),1);A.strictEqual(d.of(1),null);A.strictEqual(d.undo(),null);d.later(2);d.say(2,v);A(!d.put.has(2));d.undo();A(d.put.has(2));A.strictEqual(K.nextUp([{id:1,why:"x"},{id:2}],9,new K.Drops()).id,2);
// The count, in words
A.deepStrictEqual([40,32,4,33,null].map(long=>K.fours({long})),["40 bars in, 10 fours","32 bars in, 8 fours","4 bars in, 1 four","33 bars in, not a whole number of fours","No start found before it"]);A.deepStrictEqual([40,32,17].map(long=>K.past({long})),["8 bars past a 16-bar line","Right on a 16-bar line","1 bar past a 16-bar line"]);
// The made-up tracks: one with no cue C isn't in the set until it's picked, and then plays from the pick
const lib=L.LIBRARY,none=new K.Drops(),names=Object.keys(K.CUELESS);A.strictEqual(K.madeUp(lib,none).length,lib.length-names.length);A(names.every(n=>lib.some(t=>t.name===n)));A.strictEqual(L.choose(K.madeUp(lib,none),L.DEFAULTS).set.length,L.DEFAULTS.tracks,"the example set still plays");
for(const n of names){const t=lib.find(t=>t.name===n),m=K.heardMadeUp(t);A.strictEqual(F.noPick(m,60/t.bpm),null);for(const b of K.CUELESS[n]){const D=new K.Drops();D.say(n,F.pickOf(m,F.placeAt(m,b),1));const g=K.madeUp(lib,D),y=g.find(t=>t.name===n);A.strictEqual(y.drops[0].bar,b);A(g.some(o=>o!==y&&L.choose([o,y],{...L.DEFAULTS,genre:["House","Disco","Techno"],keys:"any",kinds:["swap","filter","cut"],tracks:2}).set.length===2),`${n} can't be mixed from bar ${b}`);D.say(n,F.noneOf(1));A.strictEqual(K.madeUp(lib,D).length,g.length-1)}}
// A grid half a beat out can't take a pick. One 51 ms late, as rekordbox's can be, still can
{const T=60/126,m={T,p:.2,starts:Array(64).fill(0),maybe:[{time:.2+32*4*T,bar:32}]},F=require("../from-analysis.js");for(const[by,off]of[[0,false],[.051,false],[T/2,true]])A.strictEqual(F.offGrid(m,[[.2+by,126,1]]),off,by+" s out")}
console.log("drop places and picks: all passed");
