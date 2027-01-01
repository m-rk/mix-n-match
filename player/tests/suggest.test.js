// What To check suggests for real tracks, on made-up drums: node player/tests/suggest.test.js
const A=require("assert"),{beat,SR}=require("./beats.js"),L=require("./made-up-library.js").load("real.js","suggest.js");
for(const s of["dnb","house"]){const t=beat(s),S=L.sense([t.x],SR),T=t.T,bar=4*T,at=b=>t.late+b*bar,bpm=t.bpm;
  // The analysis, if it got everything right. Its bars start at the first one, and the sound starts there too
  const m={bpm,T,p:t.at(0),slide:.002,bpm_sure:1,one_sure:1,starts:Array.from({length:80},(_,b)=>b<4?null:b%4),maybe:[{time:t.at(16),bar:16,start:t.at(0)},{time:t.at(32),bar:32,start:t.at(0)},{time:t.at(8),bar:8,start:null}]};
  const grid=[[at(0),bpm,1]],right={A:at(0),C:at(16)},go=(o={},n={})=>L.suggest({grid,cues:right,...o},{...m,...n},S),one=(r,f,to,sure,say)=>{A.strictEqual(r.length,1,`${s} ${say}: ${JSON.stringify(r)}`);A.strictEqual(r[0].field,f,say);if(typeof to==="number")A(Math.abs(r[0].value.to-to)<.02,say+" "+r[0].value.to);if(sure)A.strictEqual(r[0].sure,sure,say);A(r[0].why&&r[0].now!==r[0].to&&Object.values(r[0].value).every(Number.isFinite),say)};
  // Nothing wrong: nothing said, wherever rekordbox starts the file, whatever cues there are
  for(const late of[0,.0251,.0512])A.deepStrictEqual(go({grid:[[at(0)+late,bpm,1]],cues:{A:at(0)+late,C:at(16)+late}}),[],s+" late "+late);
  A.deepStrictEqual(go({cues:{}}),[]);A.deepStrictEqual(go({grid:[]}),[]);
  one(go({grid:[[at(0),bpm/2,1]],cues:{}}),"bpm",bpm,2,"half speed");one(go({grid:[[at(0),bpm+1,1]],cues:{}}),"bpm",bpm,3,"a wrong tempo");
  for(const q of[1/4,-1/4,1/2])one(go({grid:[[at(0)+q*T,bpm,1]],cues:{}}),"grid",t.at(0),3,"off the beat "+q);
  one(go({grid:[...grid,[at(40)+T/4,bpm,1]],cues:{}}),"grid",t.at(0),2,"a grid that jumps");
  // The 1 on the wrong beat: cue C settles it, and if C goes with the grid, nothing is said
  for(const[n,v]of[[4,-1],[2,1]]){const r=go({grid:[[at(0),bpm,n]]});one(r,"grid",null,3,"the 1");A.strictEqual(r[0].value.beats,v);A.strictEqual(go({grid:[[at(0),bpm,n]],cues:{A:at(0)}})[0].sure,2)}
  A.deepStrictEqual(go({grid:[[at(0)+T,bpm,1]],cues:{A:at(0)+T,C:at(16)+T}}).filter(f=>f.field==="grid"),[]);
  one(go({cues:{A:at(0),C:at(16)+.2*T}}),"cue",at(16),3,"C off the beat");one(go({cues:{A:at(0),C:at(16)-T}}),"cue",at(16),2,"C a beat early");A.deepStrictEqual(go({cues:{A:at(0),C:at(16)+.5*T}}),[]); // half a beat could go either way
  one(go({cues:{C:at(16)}}),"start",at(0),2,"no cue A");one(go({cues:{A:at(4)+T,C:at(16)}}),"start",at(4),3,"A a beat late");A.deepStrictEqual(go({cues:{A:at(6),C:at(16)}}),[]);A.deepStrictEqual(go({cues:{A:at(4),C:at(16)}}),[]); // two bars out could go either way, and a later start is yours to choose
  // All eight hot cues in use: to look at only
  const full=go({cues:{A:at(0)+T,B:at(8),C:at(16),D:at(32),E:at(48),F:at(50),G:at(52),H:at(56)}});one(full,"start",at(0),3,"all eight");A(full[0].look&&/All eight/.test(full[0].why));A(!go({cues:{A:at(0)+T,C:at(16)}})[0].look);
  // Where a new grid goes, in rekordbox's own time: on beats it already has, or for a WAV where we hear it. Anything else can't be sent
  for(const late of[0,.0251,.0512])for(const n of late?[3]:[1,2]){const g=(f,b,o,w)=>go({grid:[[at(0)+late+f*T,b,n]],cues:{},...o},w),near=(f,c,say)=>{const k=(f.value.from-late-at(0))/T;A(!f.hold&&Math.abs(k-Math.round(k))<.03&&f.value.one===((Math.round(k)%4)+4)%4+1,`${say}, ${late}, ${n}: ${JSON.stringify(f)}`)};
    for(const f of[0,1,2,3]){const r=g(f,bpm/2);if(r.length)near(r[0],0,"half speed from beat "+(f+1))}
    for(const f of[0,.5,1.5]){const r=g(f,bpm*2);if(r.length)near(r[0],0,"twice the speed from "+f)}
    if(!late)for(const[f,b]of[[0,bpm+1],[.25,bpm]]){const r=g(f,b,{exact:true});A.strictEqual(r.length,1);near(r[0],0,"a WAV");A(/51 ms/.test(g(f,b)[0].hold));A(/which beat is the 1/.test((g(f,b,{exact:true},{one_sure:.8})[0]||{hold:"which beat is the 1"}).hold))}}
  A(go({grid:[[at(0),bpm/2,1]],cues:{}}).length&&go({grid:[[at(0)+T/2,bpm*2,1]],cues:{}}).length);
  // Where the analysis isn't sure, or hears something the sound doesn't back up, nothing is said
  const off={grid:[[at(0),bpm+1,1]],cues:{}},half={grid:[[at(0),bpm/2,1]],cues:{}};A.deepStrictEqual(go(off,{bpm_sure:.8}),[]);A.deepStrictEqual(go(off,{slide:.05}),[]);A.deepStrictEqual(go(half,{bpm_sure:.95}),[]);A.deepStrictEqual(go(off,{bpm:bpm+3,T:60/(bpm+3)}),[]);
  A.deepStrictEqual(go({grid:[[at(0),bpm,2]],cues:{}},{one_sure:.8}),[]);A.deepStrictEqual(L.suggest({grid,cues:right},undefined,S),[]);
  // Places to hear, only without a cue C, and on rekordbox's own beats
  const q=L.dropPlaces({grid:[[at(0)+.03,bpm,1]],cues:{}},m);A.strictEqual(q.length,3);A(Math.abs(q[0].time-at(16)-.03)<.001);A.deepStrictEqual(L.dropPlaces({grid,cues:right},m),[])}
console.log("suggestions: all passed");
