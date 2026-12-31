// Picks a playlist through the helper, in a real browser: node player/tests/playlist.js ADDRESS [folder for pictures]
// Run the helper on a library from made-up-library.js first, with --model to try the beat finder too. Checks the picker, who's left out, and that nothing goes elsewhere.
const pw=require("playwright"),A=require("assert"),[,,url,shots]=process.argv;(async()=>{
  const b=await pw.chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]}),p=await b.newPage({viewport:{width:1440,height:900}}),bad=[],asked=[];
  p.on("pageerror",e=>bad.push(String(e)));p.on("console",m=>{if(m.type()==="error")bad.push(m.text())});p.on("request",r=>{if(!/^(blob|data):/.test(r.url()))asked.push(r.url())});
  const pic=n=>shots?p.screenshot({path:`${shots}/${n}.png`}):null;
  await p.goto(url);await p.waitForSelector("[data-list]");A.strictEqual(await p.locator("[data-list]").count(),3);A.strictEqual(await p.locator("[data-list] b b").count(),0,"a playlist's name became part of the page");await pic("1-playlists");
  await p.keyboard.press("Escape");A(await p.locator("#sheet").isVisible());
  await p.fill("#find","öld");A.strictEqual(await p.locator(".lists li:visible").count(),2);await p.fill("#find","");
  const t=Date.now();await p.click('[data-list="0"]');await p.waitForSelector("progress");await p.waitForFunction(()=>loading&&loading.at>=2,null,{timeout:120000});await pic("2-listening");
  await p.waitForSelector("#use",{timeout:180000});const r=await p.evaluate(()=>({ok:REAL.tracks.map(t=>({name:t.name,shift:t.shift*1000,start:t.start,bpm:t.bpm,k:t.k})),left:REAL.left.map(t=>[t.name,t.skip])}));console.log(`listened in ${((Date.now()-t)/1000).toFixed(1)} s`);for(const t of r.ok)console.log("  in ",t.name,t.bpm,"moved",t.shift.toFixed(1),"ms");for(const t of r.left)console.log("  out",t.join(": "));await pic("3-settings");
  const why=Object.fromEntries(r.left);for(const[n,w]of[["Gone Lantern",/isn’t where/],["Streamed Tide",/Streaming/],["No Cue Harbour",/No hot cue C/],["No Key Kettle",/No key/],["Broken Lights",/couldn’t play/],["Half A Beat Out",/drums don’t fall/],["Wrong Tempo",/slides|steady|don’t fall/],["Cue Off The Beat",/isn’t on a beat/]])A(w.test(why[n]),n+": "+why[n]);
  // Our beat finder, if the helper has it (--model), hears the ones that seem to slide while the rest can already be played
  const more=await p.evaluate(()=>!!second);A.strictEqual(r.left.filter(t=>t[0]==="Late Bass").length,1);A.strictEqual(r.left.length,10);
  if(more){A(/Listening to 2 tracks the grid check wasn’t sure of/.test(await p.innerText("#sheet")));A(await p.locator("#use").isEnabled());await p.focus('[data-k="pace"][data-v="long"]');
    await p.waitForFunction(()=>!second.on,null,{timeout:120000});const w=await p.evaluate(()=>({failed:second.failed,ok:REAL.tracks.filter(t=>t.confirmed).map(t=>[t.name,t.shift*1000]),left:REAL.left.map(t=>[t.name,t.note]),focus:document.activeElement.dataset.v,open:page}));console.log("beat finder:",JSON.stringify(w));await pic("3b-heard");
    A(!w.failed);A.deepStrictEqual(w.ok.map(t=>t[0]),["Late Bass"]);A(Math.abs(w.ok[0][1])<10,"moved the grid "+w.ok[0][1]+" ms");A(/doesn’t keep to it/.test(Object.fromEntries(w.left)["Slow Slide"]));A.strictEqual(w.left.length,9);A.deepStrictEqual([w.focus,w.open],["long","settings"]);
    // Picked again: it's known already, so nothing is listened to twice
    await p.click("[data-open-lists]");await p.evaluate(()=>{for(const k in HEARD)delete HEARD[k]});const n=asked.filter(u=>/hear/.test(u)).length;await p.click('[data-list="0"]');await p.waitForSelector("#use",{timeout:180000});A(await p.evaluate(()=>!second&&REAL.tracks.some(t=>t.confirmed)&&REAL.left.length===9));A.strictEqual(asked.filter(u=>/hear/.test(u)).length,n)}
  await p.click("#use");await p.waitForFunction(()=>ready,null,{timeout:60000});await p.waitForFunction(()=>SET.slice(0,2).every(t=>pk[t.i]),null,{timeout:60000});await pic("4-ready");
  const set=await p.evaluate(()=>({n:SET.length,names:SET.map(t=>t.name),mixes:MIXES.map(m=>m.kind+", "+m.why),secs:secs(M1)}));console.log(set.n,"tracks,",set.secs.toFixed(0),"s");for(const m of set.mixes)console.log("  ",m);A(set.n>2);A(new Set(set.mixes.map(m=>m.split(",")[0])).size>1,"every mix is the same kind");
  A.strictEqual(await p.locator("section b[onclick]").count(),0);await p.click('.tops [data-open="list"]');await pic("5-list");await p.click("[data-shut]");
  await p.evaluate(()=>toMix(0));await p.waitForFunction(()=>P.run&&P.now()>MIXES[0].s+4,null,{timeout:60000});await pic("6-mixing");
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(600);await pic("7-phone");
  A.deepStrictEqual(asked.filter(u=>!u.startsWith(url)),[],"asked for something elsewhere");A.deepStrictEqual(bad.filter(x=>!/404/.test(x)),[]);console.log("playlist: all passed,",asked.length,"requests, all to the helper");await b.close()})().catch(e=>{console.error(e);process.exit(1)});
