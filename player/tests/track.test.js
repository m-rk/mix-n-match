// What one track shows, and what may be sent: node player/tests/track.test.js
const A=require("assert"),{moment}=require("../suggest.js"),F=require("../from-analysis.js");Object.assign(globalThis,{moment,cued:F.cued});const{outbox,pickCues,nowOf}=require("../track.js");
const grid=[[.1,120,1]],row=(cues={})=>({secs:200,grid,cues}),pick=(time,start)=>({time,start,secs:200,own:false});
// A pick sets C, and A only where there's none. It lands on rekordbox's own beats
A.deepStrictEqual(pickCues(row(),pick(64.12,.11)),{value:{a:.1,c:64.1}});A.deepStrictEqual(pickCues(row({A:16.1}),pick(64.1,.1)),{value:{c:64.1}});
A(/already in use/.test(pickCues(row({A:90}),pick(64.1,.1)).hold));A(/isn’t on a beat/.test(pickCues(row(),pick(64.35,.1)).hold));
// What it has now, in words
A.deepStrictEqual(nowOf({grid:[[.1,126,1],[60,125,3]],wheel:"8A",cues:{A:.1},genre:"No genre",lists:["One","Two"]}),{bpm:"126.00",grid:"Beat 1 at 0:00.10, in 2 parts",key:"8A",start:"0:00.1",cue:"none",genre:"none",lists:"One, Two"});
A.strictEqual(nowOf({grid,cues:{A:.1,C:64.1},row:row(),genre:"House"}).cue,"none","a pick isn’t in rekordbox");A.deepStrictEqual(Object.values(nowOf({grid:[],cues:{},genre:"House"})),["none","none","none","none","none","House","none"]);
// Thousands of made-up tracks: only what was accepted or picked is ever offered, and nothing that's locked, already sent or only to look at can go
let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647,any=a=>a[Math.floor(r()*a.length)];let went=0,held=0;
for(let n=0;n<4000;n++){const t={k:n,name:"T"+n,locked:r()<.3,sent:r()<.3?{[any(["bpm","grid","start","cue"])]:{to:1}}:{}},fixes=["bpm","grid","start","cue"].filter(()=>r()<.5).map(field=>({id:n+"|"+field,of:n,field,now:"1",to:"2",value:{now:1,to:2},look:r()<.2,...(r()<.3?{hold:"Not yet"}:{})})),said=Object.fromEntries(fixes.map(f=>[f.id,any(["yes","no",null])])),drop=r()<.3?any([{none:true,secs:200},pick(64.1,.1),pick(64.35,.1)]):null;
  if(drop){t.row=row(r()<.5?{A:any([.1,90])}:{});if(r()<.3)t.sent.drop={c:any([64.1,32.1])}}
  const out=outbox([t],fixes,id=>said[id],()=>drop);for(const x of out){x.hold?held++:went++;if(x.hold)continue;
    A(!t.locked,"locked");const f=fixes.find(f=>f.field===x.kind);if(x.kind==="drop"){A(drop&&!drop.none&&!t.sent.drop&&Number.isFinite(x.value.c));A((x.value.a===undefined)===(t.row.cues.A!==undefined))}else A(said[f.id]==="yes"&&!f.look&&!f.hold&&!t.sent[f.field])}
  A.strictEqual(out.filter(x=>x.kind!=="drop").length,fixes.filter(f=>said[f.id]==="yes"&&!f.look&&!t.sent[f.field]).length,"something accepted isn’t listed")}
A(went>500&&held>500);console.log(`track: all passed; ${went} could be sent, ${held} had to wait`);
