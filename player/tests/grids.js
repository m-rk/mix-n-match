// Which grids the player takes, on tracks from analysis/tests/make_endings.py: node player/tests/grids.js FILES.mp3...   Needs ffmpeg.
// Each track is tried with its right grid, and with wrong ones: moved, drifting, or jumping halfway. Cues A and C move with the grid.
// Set REAL to another copy of real.js to compare two versions of the rule.
const fs=require("fs"),path=require("path"),{execFileSync}=require("child_process"),SR=44100,load=require("./made-up-library.js").load,L=load(process.env.REAL?path.relative(path.join(__dirname,".."),path.resolve(process.env.REAL)):"real.js");
const all={},odd=[];
for(const f of process.argv.slice(2)){
  const t=JSON.parse(fs.readFileSync(f.replace(/mp3$/,"json"))),raw=execFileSync("ffmpeg",["-loglevel","error","-i",f,"-ac","1","-ar",SR,"-f","f32le","-"],{maxBuffer:1<<30}),x=new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length));
  const said=L.sense([x],SR),T=60/t.bpm,A=t.beats[0],C=t.beats[t.first*4],n=t.beats.length,half=t.beats[Math.floor(n/8)*4];
  const go=(kind,right,grid,at=s=>s)=>{const{skip}=L.judge(said,{grid,cues:{A:at(A),C:at(C)}}),o=all[kind]??={n:0,out:0};o.n++;if(skip)o.out++;if(right===!!skip)odd.push(`  ${path.basename(f)} ${kind}: ${skip||"used"}`)};
  go("right",true,[[A,t.bpm,1]]);
  for(const m of[.05,-.05])go("right, sound 50 ms off",true,[[A+m,t.bpm,1]],s=>s+m);
  go("right, BPM rounded",true,[[A,t.bpm+.004,1]],s=>A+(s-A)*t.bpm/(t.bpm+.004));
  for(const[m,name]of[[1/4,"a quarter"],[1/3,"a third"],[1/2,"half"]])for(const w of[m,-m])go(`moved ${name} of a beat`,false,[[A+w*T,t.bpm,1]],s=>s+w*T);
  for(const m of[.1,.3,1])for(const w of[m,-m]){const q=1+w/n;go(`drifts ${m} of a beat`,false,[[A,t.bpm/q,1]],s=>A+(s-A)*q)}
  for(const w of[.25,-.25])go("jumps a quarter of a beat halfway",false,[[A,t.bpm,1],[half+w*T,t.bpm,1]])}
for(const k in all)console.log(`${k}: left out ${all[k].out} of ${all[k].n}`);
console.log(odd.length?"Wrong calls:\n"+odd.join("\n"):"No wrong calls");
