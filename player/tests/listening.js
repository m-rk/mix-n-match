// Does the sound keep going while our beat finder listens? node player/tests/listening.js ADDRESS   Needs playwright and Chrome.
// Run the helper on a library from made-up-library.js first, with --model and without --heard, so nothing is known yet, on a computer
// that isn't busy. The same 8 seconds are played six times, three of them with the finder listening. Then it's watched into a mix.
const A=require("assert"),{chromium}=require("playwright");(async()=>{
  const b=await chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]}),p=await b.newPage({viewport:{width:1440,height:900}});let asked=0,on=0;
  const mine=r=>/\/hear\//.test(r.url());p.on("request",r=>{if(mine(r)){asked++;on++}});for(const e of["requestfinished","requestfailed"])p.on(e,r=>{if(mine(r))on--});
  await p.goto(process.argv[2]);await p.click('[data-list="0"]');await p.waitForSelector("#use",{timeout:180000});
  // Plenty to hear: the two tracks that seem to slide, over and over
  await p.evaluate(()=>{const two=REAL.left.filter(t=>t.unsure),rest=REAL.left.filter(t=>!t.unsure);window.testQuiet=()=>{turnOf++;second?.quit.abort();study?.quit.abort();second=study=null};
    window.testHear=()=>{testQuiet();const me=turnOf;REAL.left=[...rest,...Array.from({length:40},(_,i)=>({...two[i%2]}))];hearAgain(REAL,()=>me!==turnOf)};testQuiet()});
  await p.click("#use");await p.waitForFunction(()=>ready&&!busy&&SET.slice(0,2).every(t=>pk[t.i]),null,{timeout:90000});
  const sum={true:{lost:0,skipped:0},false:{lost:0,skipped:0}};
  for(const l of[false,true,true,false,false,true]){await p.evaluate(l=>{P.pause();l?testHear():testQuiet()},l);if(l)for(const t=Date.now();!on;){A(Date.now()-t<30000,"it never listened");await p.waitForTimeout(50)}else await p.waitForTimeout(1000);
    const n=asked;await p.evaluate(()=>{fresh();playAt(M0)});await p.waitForTimeout(8000);const v=await p.evaluate(()=>({...P.lost(),waits:COUNT.waits,running:!!P.run,failed:second?.failed}));
    console.log(l?"listening    ":"not listening",JSON.stringify(v));A(v.running&&!v.waits&&!v.failed);A(l?on||asked>n:!on&&asked===n);sum[l].lost+=v.lost_ms;sum[l].skipped+=v.skipped_ms||0}
  A(sum.true.lost<=sum.false.lost+30&&sum.true.skipped<=sum.false.skipped+30,"sound was lost while listening: "+JSON.stringify(sum));
  // Close to a mix, whatever it had started may finish, and nothing new starts till the mix is over
  await p.evaluate(()=>{P.pause();testHear();playAt(MIXES[0].s-3)});await p.waitForFunction(()=>P.run&&P.now()>MIXES[0].s-2.9,null,{timeout:60000});await p.waitForTimeout(2500);const n=asked;await p.waitForTimeout(8000);
  A(await p.evaluate(()=>P.now()>MIXES[0].s&&P.now()<MIXES[0].s+MIXES[0].bars));A.strictEqual(asked,n,"it started on another track during a mix");
  await p.evaluate(()=>P.pause());for(const t=Date.now();asked===n;){A(Date.now()-t<60000,"it never carried on");await p.waitForTimeout(100)}
  // One track it can't take is passed over. Two in a row, and it stops and says so
  const fails=async codes=>{let i=0;await p.route("**/hear/**",r=>{const c=codes[i++];c?r.fulfill({status:c,body:"{}"}):r.fulfill({json:{}})});await p.evaluate(()=>testHear());await p.waitForFunction(()=>!second.on||second.at>=3,null,{timeout:60000});const v=await p.evaluate(()=>({failed:!!second.failed,at:second.at,say:secondSay()}));await p.evaluate(()=>testQuiet());await p.unroute("**/hear/**");return v};
  const one=await fails([404]);A(!one.failed&&one.at>=3);const two=await fails([0,503,503]);A(two.failed&&two.at===2);A(/stopped working/.test(two.say));
  await p.close();console.log("listening: all passed");await b.close()})().catch(e=>{console.error(e);process.exit(1)});
