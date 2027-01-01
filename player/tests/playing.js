// What runs, and how much is drawn, while a set plays: node player/tests/playing.js ADDRESS [look]   Needs playwright and Chrome.
// Run the helper on a library from made-up-library.js first. With --model and without --heard it also has tracks to listen to, which
// has to wait for a pause. It plays from just before the first mix until the next track is ready, and adds up the work in processor time,
// so a busy computer doesn't change the answer much. With `look` it only reports: nothing counts as a failure.
const A=require("assert"),fs=require("fs"),{chromium}=require("playwright"),[,,url,look]=process.argv;(async()=>{
  const b=await chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]}),p=await b.newPage({viewport:{width:1440,height:900}}),bad=[],asked=[];p.on("pageerror",e=>bad.push(String(e)));
  const page=await p.context().newCDPSession(p),all=await b.newBrowserCDPSession();await page.send("Performance.enable",{timeDomain:"threadTicks"});
  p.on("request",r=>{const m=/\/(hear|audio)\//.exec(r.url());if(m)asked.push([m[1],Date.now()])});
  await p.goto(url);await p.click('[data-list="0"]');await p.waitForSelector("#use",{timeout:280000});await p.click("[data-k=keys][data-v=any]");await p.click("#use");await p.waitForFunction(()=>ready&&!busy,null,{timeout:120000});
  await p.evaluate(()=>{const c=window.C={paints:0,nodes:0,jobs:0,long:[]},was=paint;paint=()=>{c.paints++;was()};
    new MutationObserver(l=>{for(const m of l)for(const n of m.addedNodes)c.nodes+=1+(n.querySelectorAll?n.querySelectorAll("*").length:0)}).observe(document.body,{childList:true,subtree:true});
    const post=Worker.prototype.postMessage;Worker.prototype.postMessage=function(m,...a){if(m&&m.q)c.jobs++;return post.call(this,m,...a)};new PerformanceObserver(l=>{for(const e of l.getEntries())c.long.push(Math.round(e.duration))}).observe({type:"longtask"})});
  const pss=pid=>{try{return+/^Pss:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${pid}/smaps_rollup`,"utf8"))[1]/1024}catch(e){return 0}};
  const now=async()=>{const m=Object.fromEntries((await page.send("Performance.getMetrics")).metrics.map(x=>[x.name,x.value])),P=(await all.send("SystemInfo.getProcessInfo")).processInfo,cpu=t=>P.filter(x=>x.type===t).reduce((a,x)=>a+x.cpuTime,0);
    return{t:Date.now()/1000,script:m.ScriptDuration,style:m.RecalcStyleDuration+m.LayoutDuration,main:m.TaskDuration,page:cpu("renderer"),gpu:cpu("GPU"),mb:P.filter(x=>x.type==="renderer").reduce((a,x)=>a+pss(x.id),0),...await p.evaluate(()=>({paints:C.paints,nodes:C.nodes,jobs:C.jobs,long:C.long.splice(0),m:P.now(),on:!!P.run}))}};
  const less=(a,z)=>{const s=z.t-a.t,r=k=>+((z[k]-a[k])/s*1000).toFixed(1);return{secs:+s.toFixed(1),paints_a_second:+((z.paints-a.paints)/s).toFixed(1),nodes_a_second:Math.round((z.nodes-a.nodes)/s),"ms_a_second":{script:r("script"),style:r("style"),main:r("main"),page:r("page"),gpu:r("gpu")},jobs:z.jobs-a.jobs,long_steps:z.long,asked:asked.filter(x=>x[1]/1000>a.t&&x[1]/1000<=z.t).reduce((o,[k])=>({...o,[k]:(o[k]||0)+1}),{})}};
  const X=await p.evaluate(()=>({s:MIXES[0].s,e:MIXES[0].s+MIXES[0].bars,kind:MIXES[0].kind})),mb=[];let at=await now();const before=at;
  const till=async m=>{const end=Date.now()+300000;for(;;){const n=await now();mb.push(n.mb);if(n.m>=m||Date.now()>end)return n;await p.waitForTimeout(400)}};
  await p.evaluate(m=>playAt(m),X.s-8);await p.waitForFunction(()=>!!P.run,null,{timeout:60000});await p.waitForTimeout(500);const began=Date.now()/1000;at=await now();
  const mix0=await till(X.s),mix1=await till(X.e),solo=await till(X.e+14),out={kind:X.kind,mb_before:Math.round(before.mb),mb_most:Math.round(Math.max(...mb)),mb_last:Math.round(solo.mb),"one track, before":less(at,mix0),"two tracks":less(mix0,mix1),"one track, after":less(mix1,solo)};
  console.log(JSON.stringify(out,null,1));console.log("counts:",JSON.stringify(await p.evaluate(()=>({...P.lost(),...COUNT}))));
  const heard=asked.filter(x=>x[0]==="hear"&&x[1]/1000>began).length,loads=asked.filter(x=>x[0]==="audio"&&x[1]/1000>began).length;console.log(`while playing: ${heard} tracks sent to the beat finder, ${loads} loaded`);
  if(!look){A.deepStrictEqual(bad,[]);A.strictEqual(heard,0,"the beat finder was used while sound played");A(loads<=1,"more was loaded than the next track");A(await p.evaluate(()=>!!P.run));A(await p.evaluate(()=>[0,1].every(i=>$("#wv"+i).innerHTML.length>5000)),"a track's waves are missing");console.log("playing: all passed")}await b.close()})().catch(e=>{console.error(e);process.exit(1)});
