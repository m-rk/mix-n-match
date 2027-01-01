// To check on a playlist of made-up files, with the real analysis, in a real browser: node player/tests/suggestions.js ADDRESS [folder for pictures]
// Run the helper on a library from made-up-library.js first, with --model, --heard and --decided, and no decisions in the last one yet.
// The page is opened again halfway, to see that the answers and undo are still there. Check yourself that the library's files are the same after as before.
const pw=require("playwright"),A=require("assert"),[,,url,shots]=process.argv;(async()=>{
  const b=await pw.chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]}),bad=[],asked=[];let p;
  const pic=(n,o)=>shots?p.screenshot({path:`${shots}/${n}.png`,...o}):null,ev=(f,a)=>p.evaluate(f,a);
  const open=async()=>{p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(60000);p.on("pageerror",e=>bad.push(String(e)));p.on("request",r=>{if(!/^(blob|data):/.test(r.url()))asked.push(r.url())});await p.goto(url);await p.waitForSelector("[data-list]");await p.locator("[data-list]",{hasText:"To tidy"}).click();await p.waitForSelector("#use",{timeout:180000})};
  const heard=()=>p.waitForFunction(()=>study&&!study.on&&!second?.on||REAL.all.every(t=>t.fixes||!t.can),null,{timeout:400000}),look=()=>ev(()=>Object.fromEntries(REAL.all.map(t=>[t.name,(t.fixes||[]).map(f=>[f.field,f.now,f.to,f.sure,!!f.look])])));
  await open();await p.click("[data-to-check]");await pic("1-listening");A.strictEqual(await p.locator("#miniplay").count(),0,"there's nothing to play yet");await p.keyboard.press("Escape");A.strictEqual(await ev(()=>page),"settings");await p.click("[data-to-check]");A(/Still listening/.test(await p.innerText("#sheet")));await heard();
  const got=await look();for(const n in got)console.log("  ",n,JSON.stringify(got[n]));const only=(n,f)=>{A.strictEqual(got[n].length,1,n+": "+JSON.stringify(got[n]));A.strictEqual(got[n][0][0],f,n);return got[n][0]};
  A.strictEqual(await ev(()=>FIXES.some(f=>LIBRARY.some(t=>f.of===t.name))),false,"a built-in example is showing");
  const clean=await ev(()=>REAL.all.filter(t=>t.k<2).map(t=>t.fixes.length));A.deepStrictEqual(clean,[0,0],"something was said about a track with nothing wrong");
  only("No Cue Harbour","grid");only("Half A Beat Out","grid");only("Wrong Tempo","bpm");only("Half Speed","bpm");only("Cue Off The Beat","cue");only("Second Beat","grid");only("Nowhere To Start","start");A.strictEqual(only("All Eight Used","start")[4],true);
  A.strictEqual(await p.locator(".places").count(),1+(await ev(()=>REAL.all.filter(t=>t.name==="Half Speed"&&t.places.length).length)));A(/Maybe at/.test(await p.innerText(".places >> nth=0")));
  const n=()=>ev(()=>undecided().length),all=await n();A.strictEqual(all,7);A.strictEqual(await p.innerText("#sheett"),"7 fixes to check");await pic("2-to-check");
  // One that's only to look at can't be accepted or skipped, by button or key
  await p.click('[data-f="start"][data-fix="'+await ev(()=>FIXES.find(f=>f.look).id)+'"]');A(await p.locator("#yes").isDisabled()&&await p.locator("#no").isDisabled());await p.keyboard.press("a");A.strictEqual(await n(),all);A(/All eight hot cues/.test(await p.innerText(".pick")));await pic("3-eight-used");
  const id=w=>ev(w=>FIXES.find(f=>f.track===w).id,w),of=i=>ev(i=>choices.of(i),i),beat=await id("Half A Beat Out"),tempo=await id("Wrong Tempo"),cue=await id("Cue Off The Beat");
  await p.click(`[data-fix="${beat}"]`);await p.keyboard.press("a");await p.click(`[data-fix="${tempo}"]`);await p.click("#no");await p.click("#allsure");A.strictEqual(await of(cue),"yes");const left=await n();await ev(()=>saving);await pic("4-decided");
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(300);await pic("5-phone");A((await ev(()=>$("#sheet").scrollWidth-$("#sheet").clientWidth))<=1,"wider than a phone");
  // Closed and opened again: the same answers, nothing listened to twice, and undo goes back a step at a time
  await p.close();const sent=asked.filter(u=>/hear/.test(u)).length;await open();await heard();await p.click("[data-to-check]");A.strictEqual(asked.filter(u=>/hear/.test(u)).length,sent,"listened again");
  A.deepStrictEqual([await of(beat),await of(tempo),await of(cue),await n()],["yes","no","yes",left]);await pic("6-opened-again");
  await p.click("#undo");A.deepStrictEqual([await of(beat),await of(tempo),await of(cue)],["yes","no",null]);await p.keyboard.press("z");A.strictEqual(await of(tempo),null);await p.keyboard.press("z");A.strictEqual(await n(),all);A(await p.locator("#undo").isDisabled());
  await p.click(`[data-fix="${cue}"]`);await p.click("#yes");await ev(()=>saving);A.strictEqual(await ev(()=>saveFailed),false);
  // And from the player itself, once a set is on
  await p.click("[data-shut]");if(await p.locator("#use").isEnabled()){await p.click("#use");await p.click(".tops [data-open=check]");A.strictEqual(await p.locator("#miniplay").count(),1);await p.keyboard.press("Escape");A.strictEqual(await ev(()=>page),null)}
  A.deepStrictEqual(asked.filter(u=>!u.startsWith(url)),[],"asked for something elsewhere");A.deepStrictEqual(bad,[]);console.log("suggestions: all passed");await b.close()})().catch(e=>{console.error(e);process.exit(1)});
