// Where a real track starts to empty for good after its drop. This is analysis/empties.py for the page: the reasons are
// written there, and analysis/tests/empties.json holds both to the same answers. Change one, change the other.
const EMPTY={bands:{bass:["bass",2.5],drums:["hi",2.5],music:["mid",4]},close:1,least:4,gone:12,sure:.8};
const midOf=v=>{const s=[...v].sort((a,b)=>a-b);return(s[s.length>>1]+s[(s.length-1)>>1])/2},meanOf=v=>v.reduce((a,b)=>a+b,0)/v.length,ramp=(x,a,b)=>Math.min(1,Math.max(0,(x-a)/(b-a)));
function lossOf(v,full,floor,drop,end){
  const whole=midOf(full.map(f=>v[f])),usual=bs=>[0,1,2,3].map(k=>{const q=bs.filter(f=>f%4===k).map(f=>v[f]);return q.length?midOf(q):whole});
  let want=usual(full);const rest=midOf(full.map(f=>Math.abs(v[f]-want[f%4]))),need=Math.min(8,Math.max(floor,4*rest)),under=k=>want[k%4]-v[k];
  let b=end-1;for(;b>=drop;b--){let s=0,n=0;for(let k=Math.max(drop,b-3);k<=b;k++){s+=under(k);n++}if(s/n<=need)break}
  if(b<drop+4||end-1-b<EMPTY.least-1)return null;
  const before=full.filter(f=>f<=b-2).slice(-24);if(before.length>=8)want=usual(before);
  let s=b+1;while(s>drop+4&&under(s-1)>EMPTY.close)s--;while(s<end-EMPTY.least&&under(s)<=EMPTY.close)s++;
  if((s-drop)%4===1&&v[s-1]>want[(s-1)%4]+1)s--;
  const went=[];for(let k=s;k<end;k++)went.push(under(k));const size=midOf(went),at=went.findIndex(x=>x>=Math.min(need,size)*.8);let least=Infinity;
  for(let k=1;k<Math.max(2,went.length-3);k++)least=Math.min(least,meanOf(went.slice(k,k+4)));
  return{bar:s,size,need,slow:at<0?went.length:at,least,sinks:went.length>=8?meanOf(went.slice(4,8))/Math.max(.5,meanOf(went.slice(1,4))):1,rest}}
function certainty(x,found,full,drop){
  const k=x.bar,clear=ramp(Math.min(x.size,1.5*x.least)/x.need,.8,2),before=ramp(full.filter(f=>k-8<=f&&f<k).length/8,0,.6),sinks=Math.max(...found.filter(y=>y.bar<=k+6).map(y=>y.sinks));
  return .97*(.4+.6*clear)*(.5+.5*before)*(1-.12*Math.min(4,x.slow))*(1-.4*ramp(sinks,1.4,2))*(1-.35*ramp(x.rest,.6,1.2))*((k-drop)%4===0?1:.93)}
// The bar, bars from the drop, the bands that thin out and how sure it is. bar is null when it plays on in full until it stops
function empties(B,drop){
  let end=B.lo.length;while(end>drop&&Math.max(B.lo[end-1],B.mid[end-1],B.hi[end-1])<-18)end--;if(end-drop<12)return null;
  const top=q=>B[q].slice(drop,end).sort((a,b)=>a-b)[Math.floor((end-drop)*.7)],tb=top("bass"),th=top("hi"),both=[];for(let b=drop;b<end;b++)if(B.bass[b]>tb-6&&Math.abs(B.hi[b]-th)<4)both.push(b);
  const tm=both.map(b=>B.mid[b]).sort((a,b)=>a-b)[Math.floor(both.length*.7)],full=both.filter(b=>B.mid[b]>tm-6);
  if(full.length<8)return null;
  const found=[];for(const[band,[q,floor]]of Object.entries(EMPTY.bands)){const x=lossOf(B[q],full,floor,drop,end);if(x)found.push({...x,band})}
  if(!found.length)return{bar:null,after:null,bands:[],sure:.95*ramp(full.filter(f=>f>=end-8).length/8,0,.75),end};
  const first=Math.min(...found.map(x=>x.bar)),together=found.filter(x=>x.bar<=first+1);let x=null,sure=-1;for(const y of together){const c=certainty(y,found,full,drop);if(c>sure){x=y;sure=c}}
  if(["bass","music"].every(b=>together.some(y=>y.band===b&&y.size>=EMPTY.gone)))sure*=.7;
  return{bar:x.bar,after:x.bar-drop,bands:together.map(y=>y.band),sure,end}}
// Each bar's levels, in the same bands as judge.py's bars(): dB under the track's own loud bars. `edge` is where the bars start, in seconds
function levelsOf(e,edge,sr){
  const n=edge.length-1,B={lo:[],mid:[],hi:[],bass:[]},dB=v=>10*Math.log10(v+1e-9);
  for(let i=0;i<n;i++){const a=Math.max(0,Math.floor(edge[i]*sr/HOP)),z=Math.min(e.lo.length,Math.floor(edge[i+1]*sr/HOP));
    for(const q of["lo","mid","hi"]){let s=0;for(let k=a;k<z;k++)s+=e[q][k];B[q].push(dB(s/Math.max(1,z-a)))}
    const w=Math.floor((z-a)/32),step=[];for(let j=0;j<32;j++){let s=0;for(let k=0;k<w;k++)s+=e.lo[a+j*w+k];step.push(s/Math.max(1,w))}B.bass.push(dB(meanOf(step.sort((p,q)=>p-q).slice(8,20))))} // the low end with the kicks left out
  for(const q in B){const s=[...B[q]].sort((a,b)=>a-b),p=(n-1)*.9,i=Math.floor(p),top=s[i]+((s[i+1]??s[i])-s[i])*(p-i);B[q]=B[q].map(v=>Math.max(-30,Math.min(6,v-top)))}
  return B}
if(typeof module!=="undefined")module.exports={EMPTY,empties,levelsOf};
