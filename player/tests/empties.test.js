// Where a track starts to empty: node player/tests/empties.test.js. The answers come from analysis/empties.py, which this has to match
const A=require("assert"),fs=require("fs"),path=require("path"),{STYLES,beat,SR}=require("./beats.js"),L=require("./made-up-library.js").load("real.js");
const kept=JSON.parse(fs.readFileSync(path.join(__dirname,"../../analysis/tests/empties.json")));A(kept.length>=12);
for(const t of kept){const r=L.empties(t.bars,t.drop);A.deepStrictEqual({...r,sure:0},{...t.says,sure:0},t.ending);A(Math.abs(r.sure-t.says.sure)<1e-3,t.ending)}
// Ways out. Level all the way, so nothing but the new rule speaks for a place
const lv=v=>Array(128).fill(v),shape=(o={})=>({drops:[{bar:32}],bars:128,D:null,E:null,H:null,tot:lv(-12),lo:lv(-14),hi:lv(-30),...o}),best=o=>L.waysOut(o,16,"normal").sort((a,b)=>b.score-a.score)[0],e=(bar,sure=.9,bands=["bass"])=>({bar,after:bar-32,bands,sure,end:128});
A.strictEqual(best(shape({empties:e(96)})).leave,96);A.strictEqual(best(shape({empties:e(96)})).why,"the bass thins out for good there, 64 bars after its drop");
A.strictEqual(best(shape({empties:e(100,.9,["bass","drums"])})).leave,96);A(/the bass and the drums thin out for good 4 bars later/.test(best(shape({empties:e(100,.9,["bass","drums"])})).why));
const plain=L.waysOut(shape(),16,"normal"),same=o=>A.deepStrictEqual(L.waysOut(o,16,"normal"),plain);
same(shape({empties:e(96,.79)}));same(shape({empties:null}));same(shape({empties:{bar:null,after:null,bands:[],sure:.95,end:128}})); // unsure, unread or never empty: as before
const D=shape({D:64});A.deepStrictEqual(L.waysOut({...D,empties:e(96)},16,"normal"),L.waysOut(D,16,"normal")); // the simple rule has something to go on, so it decides
A.deepStrictEqual(L.waysOut(shape({empties:e(96),H:72}),16,"normal").map(x=>x.score),L.waysOut(shape({empties:e(96)}),16,"normal").map(x=>x.score)); // H is never the answer
// From the sound itself: bass and drums to the end, then the same with the bass taken out of the last 16 bars
for(const s of["dnb","garage","breaks"]){const t=beat(s),cut=Math.round(t.at(64)*SR),hear=x=>L.listen([x],SR,{grid:[[t.late,t.bpm,1]],cues:{A:t.late,C:t.at(16)}}).empties,full=hear(t.x);A.strictEqual(full.bar,null,s);
  const y=Float32Array.from(t.x),q=L.band(L.band(y.subarray(cut),SR,"high",140),SR,"high",140);y.set(q,cut);const r=hear(y);A(Math.abs(r.bar-64)<=1&&r.bands.includes("bass"),s+JSON.stringify(r))}
console.log("empties: all passed;",kept.length,"readings answered the same as the analysis");
