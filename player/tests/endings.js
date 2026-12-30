// The player's own ears on tracks from analysis/tests/make_endings.py: node player/tests/endings.js FILES.mp3...   Needs ffmpeg.
// Each track gets the grid and the cues A and C that a library would have. Prints what's right within a bar, and every miss.
const fs=require("fs"),{execFileSync}=require("child_process"),L=require("./made-up-library.js").load("real.js"),SR=44100;
let n=0,right=0,sure=0,missed=0,out=0;
for(const f of process.argv.slice(2)){
  const t=JSON.parse(fs.readFileSync(f.replace(/mp3$/,"json"))),raw=execFileSync("ffmpeg",["-loglevel","error","-i",f,"-ac","1","-ar",SR,"-f","f32le","-"],{maxBuffer:1<<30}),x=new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length));
  const r=L.listen([x],SR,{grid:[[t.beats[0],t.bpm,1]],cues:{A:t.beats[0],C:t.beats[t.first*4]}}),name=f.split("/").pop();
  if(r.skip){out++;console.log(`  ${name} left out: ${r.skip}`);continue}
  const e=r.empties||{bar:null,bands:[],sure:0},ok=t.empties===null?e.bar===null:e.bar!==null&&Math.abs(e.bar-t.empties)<=1;n++;if(ok){right++;if(e.sure>=.8)sure++}else{if(e.sure<.8)missed++;console.log(`  ${name} ${t.case}: bar ${t.empties}, got ${e.bar}, ${e.sure.toFixed(2)} sure, ${e.bands.join(" and ")}`)}}
console.log(`${n} tracks heard, ${out} left out. Right within a bar: ${right}, ${sure} of them sure. Misses marked unsure: ${missed} of ${n-right}`);
