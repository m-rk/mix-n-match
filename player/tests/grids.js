// Which grids the player takes: node player/tests/grids.js FILES.mp3...   Needs ffmpeg. The tracks come from analysis/tests/make_grids.py
// or make_endings.py. Each is tried with its right grid, and with wrong ones: moved, drifting, or jumping partway. Cues A and C move with it.
// A moved grid that ends up back on the true beat is right, not wrong. Tracks named late_ are tried with every grid 70 ms off the sound.
// Set FINDER to "PYTHON MODEL" to score it with and without the beat finder's say. What it hears is kept beside each track.
// Set REAL to another copy of real.js to compare two versions of the rule.
const fs=require("fs"),path=require("path"),{execFileSync}=require("child_process"),SR=44100,load=require("./made-up-library.js").load,L=load(process.env.REAL?path.relative(path.join(__dirname,".."),path.resolve(process.env.REAL)):"real.js");
const all={},odd=[],[python,model]=(process.env.FINDER||"").split(" ");
function heardBy(f,x){const keep=f.replace(/mp3$/,"heard");if(!fs.existsSync(keep)){const b=Buffer.alloc(x.length*2);for(let i=0;i<x.length;i++)b.writeInt16LE(Math.max(-32768,Math.min(32767,Math.trunc(x[i]*16384))),i*2);
  fs.writeFileSync(keep,execFileSync(python,["-I","-B",path.join(__dirname,"../../analysis/finder.py"),model],{input:Buffer.concat([Buffer.from(x.length+"\n"),b]),stdio:["pipe","pipe","ignore"]}))}return JSON.parse(fs.readFileSync(keep))}
for(const f of process.argv.slice(2)){
  const t=JSON.parse(fs.readFileSync(f.replace(/mp3$/,"json"))),raw=execFileSync("ffmpeg",["-loglevel","error","-i",f,"-ac","1","-ar",SR,"-f","f32le","-"],{maxBuffer:1<<30}),x=new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length));
  const heard=model&&heardBy(f,x),said=L.sense([x],SR),T=60/t.bpm,A0=t.beats[0],C0=t.beats[t.first*4],n=t.beats.length,half=k=>t.beats[Math.floor(n*k/4)*4],late=path.basename(f).startsWith("late_")?.07:0,A=A0+late,C=C0+late;
  const go=(kind,right,grid,at=s=>s)=>{for(const w of heard?[0,1]:[0]){const r=L.judge(said,{grid,cues:{A:at(A),C:at(C)},...(w?{heard}:{})}),o=(all[kind]??=[{n:0,out:0,back:0},{n:0,out:0,back:0}])[w];o.n++;
    const d=r.skip?0:(L.secAt(r,r.drops[0].bar)-C0)/T,back=!r.skip&&Math.abs(d-Math.round(d))<.06;if(r.skip)o.out++;else if(back&&/^moved/.test(kind))o.back++;else if(!back&&right)o.off=(o.off||0)+1;
    if(w===(heard?1:0)&&(right?!!r.skip||!back:!r.skip&&!(back&&/^moved/.test(kind))))odd.push(`  ${path.basename(f)} ${kind}: ${r.skip?r.skip+(r.note?". "+r.note:""):"used"}`)}};
  go("right",true,[[A,t.bpm,1]]);
  if(!late)for(const m of[.05,-.05])go("right, sound 50 ms off",true,[[A+m,t.bpm,1]],s=>s+m);
  go("right, BPM rounded",true,[[A,t.bpm+.004,1]],s=>A+(s-A)*t.bpm/(t.bpm+.004));
  for(const[m,name]of[[1/4,"a quarter"],[1/3,"a third"],[1/2,"half"]])for(const w of[m,-m])go(`moved ${name} of a beat`,false,[[A+w*T,t.bpm,1]],s=>s+w*T);
  for(const m of[.1,.3,1])for(const w of[m,-m]){const q=1+w/n;go(`drifts ${m} of a beat`,false,[[A,t.bpm/q,1]],s=>A+(s-A)*q)}
  for(const[k,name]of[[1/2,"halfway"],[3/4,"three quarters through"]])for(const w of[.25,-.25])go(`jumps a quarter of a beat ${name}`,false,[[A,t.bpm,1],[half(k)+late+w*T,t.bpm,1]])}
const say=(o,right)=>right?`left out ${o.out} of ${o.n}${o.off?`, used off the beat ${o.off}`:""}`:`used and wrong ${o.n-o.out-o.back} of ${o.n}${o.back?`, put right ${o.back}`:""}`;
for(const[k,[a,b]]of Object.entries(all))console.log(`${k}: ${say(a,/^right/.test(k))}${b.n?` | with the beat finder: ${say(b,/^right/.test(k))}`:""}`);
console.log(odd.length?"Wrong calls:\n"+odd.join("\n"):"No wrong calls");
