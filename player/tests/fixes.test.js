// node player/tests/fixes.test.js
const A=require("assert"),p=require("../plan.js"),{moment}=require("../suggest.js");globalThis.moment=moment;const f=require("../fixes.js");
for(const n in f.WRONG)A(p.LIBRARY.some(t=>t.name===n),"no such track: "+n);
const all=p.LIBRARY.flatMap(f.fixesFor);A.strictEqual(new Set(all.map(x=>x.id)).size,all.length);
for(const x of all){A(x.now!==x.to&&x.why&&f.SURENESS[x.sure]&&f.FIELDS[x.field],x.id);A(!/undefined|NaN/.test(JSON.stringify(x)),x.id);const t=p.LIBRARY.find(t=>t.name===x.track);if(x.field==="key")A.strictEqual(x.to,t.wheel);if(x.field==="genre")A.strictEqual(x.to,t.genre)}
A.strictEqual(moment(59.97),"1:00.0");A.strictEqual(moment(5),"0:05.0");A.strictEqual(moment(61.2),"1:01.2");
const c=new f.Choices(),[a,b,d]=all.map(x=>x.id);c.say([a],"yes");c.say([a,b,d],"no");A.strictEqual(c.of(a),"no");A.strictEqual(c.undo(),a);A.strictEqual(c.of(a),"yes");A.strictEqual(c.of(b),null);c.undo();A.strictEqual(c.of(a),null);A.strictEqual(c.undo(),null);c.say([],"yes");A.strictEqual(c.last(),0);
// A real one's answer, kept as numbers and read back. It no longer counts once rekordbox has something else there
const r={id:"3|bpm",field:"bpm",value:{now:87,to:174,at:.3}},q=new f.Choices();q.say([r.id],"no");q.say([r.id],"yes");const k=f.toKeep(q.said[r.id],r);A(Object.values(k).every(v=>typeof v==="number"||typeof v==="boolean"));const z=new f.Choices();z.said[r.id]=f.kept(k,r);A.strictEqual(z.of(r.id),"yes");z.undo();A.strictEqual(z.of(r.id),"no");z.undo();A.strictEqual(z.of(r.id),null);
A.strictEqual(f.kept(k,{...r,value:{...r.value,now:174}}),null);A.strictEqual(f.kept(undefined,r),null);A.strictEqual(f.toKeep(undefined,r),null);
const has=(lib,w)=>p.choose(lib,w).set.some(t=>t.name==="Borrowed Ladder"),w={...p.DEFAULTS,keys:"any",tracks:9},id="Borrowed Ladder|drop";
A(!has(p.LIBRARY,w),"used before it's accepted");c.say([id],"yes");A(has(f.withChoices(p.LIBRARY,c),w),"not used once accepted");A(!p.choose(f.withChoices(p.LIBRARY,c),w).say.some(s=>/Borrowed/.test(s)));
c.say([id,"Paper Lanterns|drop"],"no");A(!p.choose(f.withChoices(p.LIBRARY,c),w).set.some(t=>/Borrowed|Paper/.test(t.name)),"a skipped drop is still used");A.strictEqual(p.LIBRARY.find(t=>t.name==="Borrowed Ladder").drops[0].sure,.41,"the library itself changed");
console.log("fixes: all passed;",all.length,"fixes on",new Set(all.map(x=>x.track)).size,"tracks:",[3,2,1].map(s=>f.SURENESS[s]+" "+all.filter(x=>x.sure===s).length).join(", "));
