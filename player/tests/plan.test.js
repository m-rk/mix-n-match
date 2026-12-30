// Every mix of settings, checked against the finished set: node player/tests/plan.test.js
const p=require("../plan.js"),A=require("assert");let n=0,full=0,short=0,mixes=0;const kindsets=[["swap"],["filter"],["cut"],["swap","filter"],["swap","cut"],["filter","cut"],["swap","filter","cut"]],genres=[["House"],["Disco"],["Techno"],["House","Disco"],["House","Techno"],["House","Disco","Techno"]];
for(const genre of genres)for(const keys in p.KEYS)for(const kinds of kindsets)for(const pace in p.PACES)for(const tracks of[2,5,8]){
  const w={genre,keys,kinds,pace,tracks};p.plan(w);const{SET,MIXES,MOVES,M1,NOTES_ON_SET}=p.now(),at=JSON.stringify(w);n++;
  A(SET.length<=tracks,at);A.strictEqual(new Set(SET.map(t=>t.name)).size,SET.length,"a track twice "+at);A.strictEqual(MIXES.length,Math.max(0,SET.length-1));
  if(SET.length<tracks){short++;A(NOTES_ON_SET.some(x=>/^Found/.test(x)),"silent short set "+at)}else full++;
  for(const t of SET){A(genre.includes(t.genre),"genre "+at);A(t.drops[0].sure>=p.SURE,"unsure drop "+at);A(t.at+t.drops[0].bar===Math.round(t.at+t.drops[0].bar))}
  MIXES.forEach((m,i)=>{mixes++;const{o,n:q}=m;A(p.steps(o.wheel,q.wheel)<=p.KEYS[keys][1],"key "+at);A(kinds.includes(m.id),"kind "+at);A(Math.abs(o.bpm/q.bpm-1)<=p.TEMPO,"tempo "+at);A(m.why.length>20);
    const drop=q.at+q.drops[0].bar;A.strictEqual(drop,m.s+m.bars,"the drop isn't at the end of the mix "+at);A.strictEqual((m.s-o.at)%8,0,"not on a phrase "+at);A(q.from>=q.at,"starts before its own beginning "+at);A(o.to<=o.at+o.bars+.25,"plays past its end "+at);
    if(i)A(m.s-p.READY>=MIXES[i-1].done-1e-9,"next mix starts before the last one is over "+at);
    if(pace==="quick")A(m.s<=o.at+o.drops[0].bar+16);});
  for(let i=1;i<MOVES.length;i++)A(MOVES[i][0]>=MOVES[i-1][0],"moves out of order "+at);
  if(tracks===5)for(let m=1;m<M1;m+=.25){const l=[1,2].filter(d=>p.sounding(d,m)&&p.val(d,"fader",m)>.05);A(l.length,"silence at "+m+" "+at);if(l.length===2)A(Math.min(...l.map(d=>p.eqDb(p.val(d,"low",m))))<=-12.9,"two basses at "+m+" "+at);A(Math.abs(p.barAt(p.secs(m))-m)<1e-9,"clock "+at)}
}
console.log(n,"settings tried,",full,"full sets,",short,"short and said so,",mixes,"mixes, all rules kept");
p.plan({...p.DEFAULTS,genre:["Polka"]});A(p.now().NOTES_ON_SET.length);p.plan({...p.DEFAULTS,kinds:[]});A(p.now().NOTES_ON_SET.some(x=>/kind of mix/.test(x)));
p.plan();const q=p.now();console.log("Default:",(p.secs(q.M1)/60).toFixed(1),"min");for(const t of q.SET)console.log(" ",t.name,t.wheel,t.bpm);for(const m of q.MIXES)console.log(" ",m.kind,"|",m.why);console.log(q.NOTES_ON_SET.join("\n"));
