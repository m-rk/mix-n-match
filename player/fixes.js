// Made-up fixes for the made-up library, in the shape the real ones from suggest.js have: what the track says now, what we'd change it to,
// how sure we are (3 sure, 2 fairly sure, 1 not sure) and why. Accepting one never writes to a file or to rekordbox.
const FIELDS={bpm:"BPM",grid:"Grid",key:"Key",start:"Start cue",drop:"Drop cue",genre:"Genre",lists:"Playlists"};
const REAL_FIELDS={bpm:"BPM",grid:"Grid",start:"Start cue",cue:"Drop cue"}; // the ones we can work out well enough to suggest for real tracks
const SURENESS={3:"Sure",2:"Fairly sure",1:"Not sure"};
// Track: what's wrong with it now. A number after a value is how sure we are, where that isn't "sure".
const WRONG={
 "Paper Lanterns":{grid:"12 ms late",start:1,drop:1,genre:"Electronic",lists:["Early doors",2]},"Low Tide Signal":{bpm:"126.02",grid:"1 beat late",key:["10A",2],start:1,drop:1,genre:"Electronic",lists:["Early doors",1]},
 "Glass Harbour":{key:"4B",start:1,drop:1},"Second Kettle":{bpm:"124.98",drop:1,genre:"none"},"Orchard Lights":{grid:"20 ms early",start:1,drop:1,lists:["Second wind",2]},
 "Velvet Turnstile":{key:"none",drop:1,genre:["Techno",1]},"Nine Umbrellas":{bpm:"63.50",start:1,drop:1},"Warm Static":{start:1,drop:1,lists:["Last hour",1]},
 "Copper Hours":{grid:"6 ms late",drop:1,genre:"House"},"Mirror Weather":{key:["8A",2],start:1,drop:1},"Sunday Chrome":{bpm:"119.01",drop:1,genre:"none"},"Peach Telephone":{start:1,drop:1,lists:["Second wind",2]},
 "Roller Door":{grid:"1 beat late",drop:1},"Slow Comet":{bpm:"58.00",key:["none",2],start:1,drop:1},"Concrete Garden":{drop:1,genre:"Electronic"},"Night Freight":{key:"6A",start:1,drop:1,lists:["Last hour",2]},
 "Signal Mast":{bpm:"134.98",drop:1},"Iron Weather":{grid:"15 ms early",start:1,drop:1},"Ninth Platform":{start:1,drop:1,genre:["House",2]},"Quiet Voltage":{key:["9B",1],drop:1},
 "Borrowed Ladder":{start:1,drop:1,genre:"Electronic"},"Tin Parade":{bpm:"122.01",drop:1,lists:["Early doors",2]},"Low Lamp":{grid:"8 ms late",start:1,drop:1}};
function fixesFor(t){const w=WRONG[t.name]||{},out=[],add=(field,now,to,sure,why)=>out.push({id:t.name+"|"+field,of:t.name,track:t.name,field,now,to,sure,why});
  for(const field in FIELDS){if(w[field]===undefined)continue;const[now,sure]=Array.isArray(w[field])?w[field]:[w[field],3],drop=t.drops[0];
    if(field==="bpm")add(field,now,t.bpm.toFixed(2),sure,Math.abs(now*2-t.bpm)<.1?"It’s written down at half its speed.":`The beats stay in line from start to end at ${t.bpm}.`);
    if(field==="grid"){const[n,unit,side]=now.split(" ");add(field,now,`${n} ${unit} ${side==="late"?"earlier":"later"}`,sure,unit==="beat"?"Every phrase starts one beat before the grid says.":`The kicks land ${n} ms ${side==="late"?"before":"after"} the lines of the grid.`)}
    if(field==="key")add(field,now,t.wheel,sure,sure===3?`The bassline and chords are in ${t.key}.`:now==="none"?`${t.key} fits best, but the tune has few notes to go by.`:`${t.wheel} fits the bassline, but ${now} shares most of its notes.`);
    if(field==="start")add(field,"none",moment(t.start),sure,"The first beat of the intro.");
    if(field==="drop"){const s=drop.sure>=.75?3:drop.sure>=.5?2:1;add(field,"none",moment(drop.time),s,s===1?"The bass comes back here, but little else changes. It isn’t mixed until you accept this.":"The bass, middle and top all come in here.")}
    if(field==="genre")add(field,now,t.genre,sure,sure===3?`Its tempo and drums are like your other ${t.genre} tracks.`:`It’s close to both ${now} and ${t.genre}.`);
    if(field==="lists")add(field,"none","+ "+now,sure,sure===1?`It suits ${now} by tempo and key, but most tracks there are calmer.`:`It suits ${now} by tempo, key and genre.`)}
  return out}
// What's been decided. Each answer knows which step it came from and what it took the place of, so any step can be undone.
// Accepting many at once is one step. `keep` is told which answers changed.
class Choices{
  constructor(keep=()=>{}){this.said={};this.keep=keep}
  of(id){return this.said[id]?.what||null}
  last(){return Math.max(0,...Object.values(this.said).map(v=>v.step))}
  say(ids,what){if(!ids.length)return;const step=Math.max(Date.now(),this.last()+1);for(const id of ids)this.said[id]={what,step,before:this.said[id]};this.keep(ids)}
  undo(){const last=this.last();if(!last)return null;const ids=Object.keys(this.said).filter(id=>this.said[id].step===last);for(const id of ids){const was=this.said[id].before;if(was)this.said[id]=was;else delete this.said[id]}this.keep(ids);return ids[0]}
}
// A real track's answer as the helper keeps it, in numbers only, and back. It only counts while rekordbox still has what it had, and we'd still
// suggest the same. Someone who changes their mind can undo that once after the page has been closed
const WHAT=[null,"yes","no"],toKeep=(v,f)=>v?{...f.value,yes:v.what==="yes",step:v.step,before:WHAT.indexOf(v.before?.what??null),beforestep:v.before?.step??0}:null;
const kept=(d,f)=>d&&Math.abs(d.now-f.value.now)<.0021&&Math.abs(d.to-f.value.to)<.0201&&(d.beats??0)===(f.value.beats??0)?{what:d.yes?"yes":"no",step:d.step,before:d.before?{what:WHAT[d.before],step:d.beforestep}:undefined}:null;
// The library as the planner should see it: a drop you've accepted is one we're sure of, one you've skipped isn't used
function withChoices(lib,c){return lib.map(t=>{const v=c.of(t.name+"|drop");if(!v)return t;const[d,...more]=t.drops;return{...t,drops:[{...d,sure:v==="yes"?1:0},...more]}})}
if(typeof module!=="undefined")module.exports={toKeep,kept,FIELDS,SURENESS,WRONG,fixesFor,Choices,withChoices,moment};
