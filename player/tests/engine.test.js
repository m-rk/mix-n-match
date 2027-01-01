// The count of sound lost, on a made-up clock that moves a quarter of a second at a time, as Chrome's does: node player/tests/engine.test.js
const A=require("assert"),fs=require("fs"),path=require("path"),vm=require("vm");
const{Lost}=new Function("module",["plan.js","music.js","engine.js"].map(f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8")).join("\n")+";return{Lost}")();
// gaps: [when, seconds lost]. rate: how fast the sound's clock runs against the computer's. slow: buffers that come late and then catch up
// stall: how often the page itself is held up, for up to a second and a half
function count(length,{gaps=[],rate=1,slow=[],stall=0}={}){const l=new Lost(),left=[...gaps];let p=0,c=0,next=0,low=0,s=7;const any=()=>(s=s*16807%2147483647)/2147483647;
  while(p<length){p+=.016+(any()<.05?.05:0)+(any()<stall?any()*1.5:0);const held=slow.some(([a,z])=>p>=a&&p<z);while(next<=p&&!held){if(left.length&&next>left[0][0])next+=left.shift()[1];else{c+=.25*rate;next+=.25}}l.see(p,c);low=Math.min(low,l.lost)}A(low>=0,"below zero");return Math.round(l.lost*1000)}
const near=(a,b,by)=>A(Math.abs(a-b)<=by,`${a} ms, not ${b}`);
A.strictEqual(count(900),0);A.strictEqual(count(900,{rate:1.0001}),0);A.strictEqual(count(900,{rate:.9999}),0); // steady, and two clocks that don't quite agree
near(count(60,{gaps:[[20,.3]]}),300,20);near(count(200,{gaps:[[20,.1],[60,.1],[90,.1]]}),300,45);near(count(600,{stall:.02}),0,15);near(count(600,{stall:.02,gaps:[[300,.2]]}),200,20);near(count(60,{slow:[[20,20.6]]}),0,20);
console.log("sound lost: all passed");
// And every script of the page can at least be read, as no other quick test opens them all
const H=path.join(__dirname,"..");for(const f of fs.readdirSync(H).filter(f=>f.endsWith(".js")))new vm.Script(fs.readFileSync(path.join(H,f),"utf8"),{filename:f});
// They share one page, so a function with a name that's taken would quietly replace the first one
const seen={};for(const f of fs.readdirSync(H).filter(f=>f.endsWith(".js")))for(const[,n]of fs.readFileSync(path.join(H,f),"utf8").matchAll(/^(?:async )?function\*? ?([\w$]+)/gm)){A(!seen[n],`${n} is in both ${seen[n]} and ${f}`);seen[n]=f}
console.log("every script can be read, and no name is used twice");
