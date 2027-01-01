// How often To check's suggestions are right: node player/tests/suggest.js FILES.mp3...   Needs ffmpeg.
// Tracks come from analysis/tests/make_grids.py. What analysis/finder.py says is kept beside each track, or in the folder HEARD. Set FINDER to "PYTHON MODEL" to make it.
// Each track is tried as rekordbox would have it with nothing wrong, and with one thing wrong at a time. A suggestion is right if it puts back what was there.
// Set SPLIT to "1/3" to do the first third of the files only, so parts can run side by side. Each part prints its counts as JSON for ADD to join:
// ADD=1 node player/tests/suggest.js PART...
const fs=require("fs"),path=require("path"),{execFileSync}=require("child_process"),SR=44100,all={},odd=[];
if(process.env.ADD){for(const f of process.argv.slice(2)){const v=JSON.parse(fs.readFileSync(f));odd.push(...v.odd);for(const k in v.all){const o=all[k]??={n:0,right:0,wrong:0,none:0,by:{}};for(const q of["n","right","wrong","none"])o[q]+=v.all[k][q];for(const x in v.all[k].by){const a=o.by[x]??=[0,0];a[0]+=v.all[k].by[x][0];a[1]+=v.all[k].by[x][1]}}}report();return}
const L=require("./made-up-library.js").load("real.js","suggest.js"),[python,model]=(process.env.FINDER||"").split(" ");
const near=(a,b,m=.012)=>Math.abs(a-b)<=m;
function heardBy(f,x){const keep=path.join(process.env.HEARD||path.dirname(f),path.basename(f).replace(/mp3$/,"more"));if(!fs.existsSync(keep)){const b=Buffer.alloc(x.length*2);for(let i=0;i<x.length;i++)b.writeInt16LE(Math.max(-32768,Math.min(32767,Math.trunc(x[i]*16384))),i*2);
  fs.writeFileSync(keep,execFileSync(python,["-I","-B",path.join(__dirname,"../../analysis/finder.py"),model],{input:Buffer.concat([Buffer.from(x.length+"\n"),b]),stdio:["pipe","pipe","ignore"]}))}return JSON.parse(fs.readFileSync(keep)).more}
const[part,parts]=(process.env.SPLIT||"1/1").split("/").map(Number),files=process.argv.slice(2).filter((f,i)=>i%parts===part-1);
for(const[fi,f]of files.entries()){
  const t=JSON.parse(fs.readFileSync(f.replace(/mp3$/,"json"))),raw=execFileSync("ffmpeg",["-loglevel","error","-i",f,"-ac","1","-ar",SR,"-f","f32le","-"],{maxBuffer:1<<30}),x=new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length)),m=heardBy(f,x),S=L.sense([x],SR);
  // rekordbox's time may run behind: not at all, by the file's padding, or by that and one frame
  const late=[0,.0251,.0512][(fi*7+part)%3],T=60/t.bpm,B=t.beats.map(b=>b+late),n=B.length,c=t.first*4;
  // The right start, in the words of analysis/README.md: the furthest 4-bar block before the drop with sound in it. Every part of these tracks has sound.
  // So does an "ambient" lead-in, which can hold whole blocks before the first beat
  const a=c%16-(t.lead==="ambient"?Math.floor((t.beats[0]/T+c%16)/16)*16:0),A=B[0]+a*T,C=B[c],grid=[[B[0],+t.bpm.toFixed(2),1]];
  const go=(kind,o,want)=>{const q=all[kind]??={n:0,right:0,wrong:0,none:0,by:{}};q.n++;const got=L.suggest({grid,cues:{A,C},...o},m,S);let hit=false;
    for(const g of got){const ok=!!(want&&want[0]===g.field&&want[1](g)),y=q.by[g.field+" "+g.sure]??=[0,0];y[0]++;if(ok){y[1]++;hit=true}else odd.push(`${path.basename(f)} | ${kind}: ${g.field} ${g.now} to ${g.to} (${g.sure})`)}
    if(got.length&&!got.every(g=>want&&want[0]===g.field&&want[1](g)))q.wrong++;else if(hit)q.right++;else q.none++};
  const cue=at=>g=>near(g.value.to,at,.02),bpm=g=>near(g.field==="bpm"?g.value.to:g.value.bpm,t.bpm,.011),onBeat=g=>{if(!bpm(g))return false;const d=(g.value.to-t.beats[0])/T;return Math.abs(d-Math.round(d))*T<.02},steady=g=>bpm(g)&&onBeat(g);
  go("nothing wrong",{});go("nothing wrong, and no cue C",{cues:{A}});go("nothing wrong, no cues",{cues:{}});
  for(const d of[.02,-.05,.4,-1.3])go(`tempo ${Math.abs(d)} out`,{grid:[[B[0],+(t.bpm+d).toFixed(2),1]],cues:{}},["bpm",bpm]);
  go("tempo halved",{grid:[[B[0],+(t.bpm/2).toFixed(2),1]],cues:{}},["bpm",bpm]);go("tempo doubled",{grid:[[B[0],+(t.bpm*2).toFixed(2),1]],cues:{}},["bpm",bpm]);
  for(const[w,s]of[[1/4,"a quarter"],[-1/4,"a quarter"],[1/3,"a third"],[1/2,"half"]]){const g=[[B[0]+w*T,+t.bpm.toFixed(2),1]];go(`grid ${s} of a beat out`,{grid:g,cues:{}},["grid",onBeat]);go(`grid ${s} of a beat out, cues with it`,{grid:g,cues:{A:A+w*T,C:C+w*T}},["grid",onBeat])}
  go("grid jumps halfway",{grid:[...grid,[B[n>>1]+T/4,+t.bpm.toFixed(2),1]],cues:{}},["grid",steady]);go("grid changes tempo",{grid:[...grid,[B[n>>1],+(t.bpm-.7).toFixed(2),1]],cues:{}},["grid",steady]);
  for(const k of[1,2,3]){const g=[[B[0],+t.bpm.toFixed(2),(4-k)%4+1]],v=k===3?1:-k,ok=s=>s.value.beats===v||k===2&&s.value.beats===2;go("the 1 on the wrong beat",{grid:g,cues:{A,C}},["grid",ok]);go("the 1 on the wrong beat, no cue C",{grid:g,cues:{A}},["grid",ok])}
  for(const w of[.2,-.2,.3])go("cue C off the beat",{cues:{A,C:C+w*T}},["cue",cue(C)]);for(const w of[1,-1])go("cue C a beat out",{cues:{A,C:C+w*T}},["cue",cue(C)]);
  go("no cue A",{cues:{C}},["start",cue(A)]);for(const w of[.2,1,-1])if(A+w*T>=0)go("cue A less than a bar out",{cues:{A:A+w*T,C}},["start",cue(A)]);if(c-a>16)go("cue A a bar out",{cues:{A:A+4*T,C}},["start",cue(A)])}
if(process.env.SPLIT)console.log(JSON.stringify({all,odd}));else report();
function report(){const by={};console.log("What was wrong | tries | right | wrong | nothing said");for(const[k,o]of Object.entries(all)){console.log(`${k} | ${o.n} | ${o.right} | ${o.wrong} | ${o.none}`);for(const x in o.by){const y=by[x]??=[0,0];y[0]+=o.by[x][0];y[1]+=o.by[x][1]}}
  console.log("\nEach kind, and how sure it says it is (3 sure, 2 fairly sure): right of all shown");for(const k of Object.keys(by).sort())console.log(`${k}: ${by[k][1]} of ${by[k][0]}`);if(process.env.ODD)console.log("\n"+odd.join("\n"))}
