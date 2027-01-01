// Does our beat finder keep quiet while music plays? node player/tests/listening.js ADDRESS   Needs playwright and Chrome.
// Run the helper on a library from made-up-library.js first, with --model and without --heard, so nothing is known yet.
// Play is pressed while the finder is listening to a track. That has to be called off, with nothing new started till the pause.
// Then the finder has to take the same track again, and the sound can't have been held up.
const A=require("assert"),{chromium}=require("playwright");(async()=>{
  const b=await chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]}),p=await b.newPage({viewport:{width:1440,height:900}});let asked=[],on=0;
  const mine=r=>/\/hear\//.test(r.url());p.on("request",r=>{if(mine(r)){asked.push(r.url().split("/").pop());on++}});for(const e of["requestfinished","requestfailed"])p.on(e,r=>{if(mine(r))on--});
  const till=async(f,ms,say)=>{for(const t=Date.now();!f();){A(Date.now()-t<ms,say);await p.waitForTimeout(50)}};
  await p.goto(process.argv[2]);await p.click('[data-list="0"]');await p.waitForSelector("#use",{timeout:280000});
  // Plenty to hear: the two tracks that seem to slide, over and over
  await p.evaluate(()=>{const two=REAL.left.filter(t=>t.unsure),rest=REAL.left.filter(t=>!t.unsure);window.testQuiet=()=>{turnOf++;second?.quit.abort();study?.quit.abort();second=study=null};
    window.testHear=()=>{testQuiet();const me=turnOf;REAL.left=[...rest,...Array.from({length:40},(_,i)=>({...two[i%2],heard:null}))];hearAgain(REAL,()=>me!==turnOf)};testQuiet()});
  await p.click("#use");await p.waitForFunction(()=>ready&&!busy&&SET.slice(0,2).every(t=>pk[t.i]),null,{timeout:120000});
  await p.evaluate(()=>testHear());
  for(let k=0;k<2;k++){await till(()=>on,60000,"it never listened");const n=asked.length,was=asked[n-1],at=await p.evaluate(()=>second.at);await p.evaluate(()=>{fresh();playAt(M0)});await till(()=>!on,3000,"it kept listening after play was pressed");
    await p.waitForTimeout(8000);const v=await p.evaluate(()=>({...P.lost(),waits:COUNT.waits,running:!!P.run,failed:!!second.failed,at:second.at}));console.log("played over it:",JSON.stringify(v));
    A.strictEqual(asked.length,n,"it started on a track while music played");A(v.running&&!v.waits&&!v.failed&&v.at===at&&v.lost_ms>=0);
    await p.evaluate(()=>P.pause());await till(()=>asked.length>n,20000,"it never carried on");A.strictEqual(asked[n],was,"the track it was on was passed over")}
  await p.waitForFunction(()=>second.at>0,null,{timeout:180000});console.log("carried on after the pause");
  // One track it can't take is passed over. Two in a row, and it stops and says so
  const fails=async codes=>{let i=0;await p.route("**/hear/**",r=>{const c=codes[i++];c?r.fulfill({status:c,body:"{}"}):r.fulfill({json:{}})});await p.evaluate(()=>testHear());await p.waitForFunction(()=>!second.on||second.at>=3,null,{timeout:60000});const v=await p.evaluate(()=>({failed:!!second.failed,at:second.at,say:secondSay()}));await p.evaluate(()=>testQuiet());await p.unroute("**/hear/**");return v};
  const one=await fails([404]);A(!one.failed&&one.at>=3);const two=await fails([0,503,503]);A(two.failed&&two.at===2);A(/stopped working/.test(two.say));
  await p.close();console.log("listening: all passed");await b.close()})().catch(e=>{console.error(e);process.exit(1)});
