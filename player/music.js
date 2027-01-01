// Both tracks, made from sums: no samples, no recordings. slow=2 writes the same score at half
// speed: the notes keep their pitch and last twice as long, the drum hits stay as they are.
const SR=44100;
function noise(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/2147483648-1}}
const hz=n=>440*Math.pow(2,(n-69)/12);
function lowpass(x,f,q=.7){ // f is a number or a function of 0..1 along the sound
  let a=0,b=0;const n=x.length;let g,k=1/q,a1,a2,a3;
  for(let i=0;i<n;i++){ if(i%32===0){g=Math.tan(Math.PI*Math.min(.45,(typeof f==="function"?f(i/n):f)/SR));a1=1/(1+g*(g+k));a2=g*a1;a3=g*a2}
    const v3=x[i]-b,v1=a1*a+a2*v3,v2=b+a2*a+a3*v3;a=2*v1-a;b=2*v2-b;x[i]=v2} return x}
function highpass(x,f){const y=lowpass(Float32Array.from(x),f);for(let i=0;i<x.length;i++)x[i]-=y[i];let p=0,o=0,c=Math.exp(-2*Math.PI*f/SR);for(let i=0;i<x.length;i++){const v=x[i];o=c*(o+v-p);p=v;x[i]=o}return x}
const make=(s,f)=>{const n=Math.floor(s*SR),x=new Float32Array(n);for(let i=0;i<n;i++)x[i]=f(i/SR,i);return x};
const tail=(x,s=.004)=>{const n=Math.min(x.length,Math.floor(s*SR));for(let i=0;i<n;i++)x[x.length-1-i]*=i/n;return x};
function kick(lo,hi,dec,click){let p=0;const r=noise(7);return tail(make(.42,t=>{p+=2*Math.PI*(lo+(hi-lo)*Math.exp(-t*38))/SR;return Math.tanh(1.5*Math.sin(p)*Math.exp(-t/dec))*.95+r()*click*Math.exp(-t*260)}),.05)}
function hat(seed,dec,f){const r=noise(seed);return tail(highpass(make(dec*5,t=>r()*Math.exp(-t/dec)),f))}
function clap(seed,f,dec){const r=noise(seed);const x=make(.3,t=>r()*(t<.03?Math.exp(-(t%.01)*190)*.8:Math.exp(-(t-.03)/dec)));return tail(highpass(lowpass(x,f*2.4),f*.7),.02)}
function saw(p){p-=Math.floor(p);return 2*p-1}
function bassNote(f,len,kind){
  const n=len+.03,env=t=>Math.min(1,t/.004)*(t>len?Math.max(0,1-(t-len)/.03):1);
  if(kind===1) return make(n,t=>{const w=2*Math.PI*f*t;return Math.tanh(1.7*(Math.sin(w)+.32*Math.sin(2*w)+.16*Math.sin(3*w)))*.72*env(t)*(.75+.25*Math.exp(-t*9))});
  const x=make(n,t=>.55*saw(f*t)+.45*saw(f*1.006*t+.3)); lowpass(x,u=>150+1500*Math.exp(-u*n*13),1.5);
  for(let i=0;i<x.length;i++){const t=i/SR;x[i]=(x[i]*.62+.62*Math.sin(2*Math.PI*f*t))*env(t)} return x}
function chord(notes,len,cut,dec,side){ // side makes left and right a little different, for width
  const n=len+.12,x=new Float32Array(Math.floor(n*SR));
  notes.forEach((k,j)=>{for(const c of[-1,1]){const f=hz(k)*(1+c*(.0035+.0012*side)),p0=(j*.37+side*.21+c*.11+2)%1;for(let i=0;i<x.length;i++)x[i]+=saw(f*i/SR+p0)}});
  lowpass(x,u=>cut*(.35+.65*Math.exp(-u*n/dec)),1.1);
  for(let i=0;i<x.length;i++){const t=i/SR;x[i]*=Math.min(1,t/.006)*Math.exp(-t/(dec*1.6))*(t>len?Math.max(0,1-(t-len)/.12):1)/notes.length} return x}
function pluck(f,kind,len){return tail(make(.5*len,t=>{const w=2*Math.PI*f*t;return kind===1?(Math.sin(w+1.4*Math.exp(-t*9)*Math.sin(2*w)))*Math.exp(-t/(.16*len)):(Math.sin(w)+.35*Math.sin(2*w)*Math.exp(-t*14)+.22*Math.sin(4*w)*Math.exp(-t*30))*Math.exp(-t/(.12*len))}),.03)}

const STYLES={
 1:{kit:1,bass:1,P:[0,0,.62,.5,0,.3,.66,.4,0,0,.6,.55,0,.42,.7,.3],T:[0,0,0,0,0,0,12,0,0,0,0,7,0,0,10,0],roots:[33,33,29,31],chords:[[57,60,64,67],[57,60,64,67],[53,57,60,64],[55,59,62,65]],hits:[3,6,11,14],lead:[[0,76],[3,79],[6,81],[10,79],[12,76],[14,72]],voice:1},
 2:{kit:2,bass:2,P:[0,.3,.55,0,0,.5,.68,.3,0,.35,.5,0,0,.6,.72,.52],T:[0,0,12,0,0,0,0,12,0,0,0,7,0,0,0,10],roots:[28,28,36,38],chords:[[64,67,71,74],[64,67,71,74],[60,64,67,71],[62,66,69,74]],hits:[0,3,6,10,13],lead:[[0,83],[2,79],[3,76],[6,78],[8,79],[11,83],[14,86]],voice:2},
 3:{kit:1,bass:2,P:[0,0,.7,0,0,.45,.6,0,0,.5,0,.66,0,0,.72,.4],T:[0,0,0,0,0,12,0,0,0,7,0,12,0,0,10,0],roots:[35,35,31,33],chords:[[59,62,66,69],[59,62,66,69],[55,59,62,66],[57,61,64,69]],hits:[2,5,8,11,14],lead:[[0,78],[4,81],[6,83],[7,81],[10,78],[13,74]],voice:2}};
// Each style is written in a minor key. Move it to the track's key by the shortest way. A major key uses the notes of its
// relative minor, but leans on its own first chord.
const WROTE={1:8,2:9,3:10};
function inKey(t){const S=STYLES[t.style],n=+t.wheel.slice(0,-1);let up=((n-WROTE[t.style])*7%12+12)%12;if(up>6)up-=12;const mv=x=>x+up,major=t.wheel.endsWith("B");
  const low=x=>{while(x<28)x+=12;while(x>40)x-=12;return x},r=S.roots.map(mv),c=S.chords.map(x=>x.map(mv)),I=[c[0][1]-12,c[0][1],c[0][2],c[0][3]];
  return{...S,roots:(major?[r[0]+3,r[0]+3,r[2],r[3]]:r).map(low),chords:major?[I,I,c[2],c[3]]:c,lead:S.lead.map(([k,x])=>[k,x+up])}}
// A score is a list of [bar, sound name, gain, bus]. Bus d is drums, m is music (ducks under the kick).
function score(t){
  const s=[],put=(m,snd,g,bus="m")=>s.push([m,snd,g,bus]),six=k=>k/16,S=inKey(t),[I,B,D,O]=t.sections.map(x=>x[1]),two=S.kit===2;
  for(let b=0;b<t.bars;b++){
    const intro=b<B,build=b>=B&&b<D,drop=b>=D&&b<O,out=b>=O,i=b%4,root=out?S.roots[0]:S.roots[i],late=b>=O+16,brk=b===D-1,fill=brk||b===B-1||b===D+7||b===O-1,ch=out?S.chords[0]:S.chords[i];
    for(let q=0;q<4;q++){if(!(brk&&q>1))put(b+q/4,"kick",two?.84:.8,"d");if(b>=8||q%2)put(b+q/4+six(2),"open",drop?.23:intro&&b<8?.14:.18,"d")}
    for(let k=0;k<16;k++)two?put(b+six(k),"tick",[.15,.05,.09,.07][k%4]*(b<8?.8:1),"d"):put(b+six(k),"shake",(k%4===2?.05:.1)*(k%2?.8:1),"d");
    if(two)[3,6,10,13].forEach((k,j)=>put(b+six(k),"rim",.16-(j%2)*.05,"d"));
    if(b>=4){put(b+1/4,"clap",.34,"d");put(b+3/4,"clap",.34,"d")}
    if(fill)[10,12,13,14,15].forEach((k,j)=>put(b+six(k),"clap",.16+.05*j,"d"));
    if(b>=D-4&&b<D)for(let k=0;k<16;k+=b<D-2?2:1)put(b+six(k),"snare",.05+.05*(b-D+4+k/16),"d");
    if(!intro&&!(late&&b>=t.bars-8))S.P.forEach((g,k)=>{if(g&&!(brk&&k>7))put(b+six(k),"bass:"+(root+S.T[k]),.27+.21*g)});
    if(build){const o=Math.min(3,Math.floor((b-B)/4));S.hits.forEach(k=>put(b+six(k),"pad"+o+":"+ch.join(","),.16+.05*o))}
    if(drop){S.hits.forEach(k=>put(b+six(k),(S.kit===1?"stab:":"pad3:")+ch.join(","),.36));S.lead.forEach(([k,n])=>{put(b+six(k),"lead:"+n,.17);put(b+six(k+3),"lead:"+n,.065)})}
    if(out)[6,14].forEach(k=>put(b+six(k),"stab:"+ch.join(","),late?.18:.24));
    if(b>=D-8&&build)S.lead.forEach(([k,n],j)=>put(b+six(k),"lead:"+n,.05+.013*(b-D+8)));
    if(b===D-2)put(b,"rise",.22,"d");
    if(b===D||b===B||b===D+8)put(b,"crash",b===D?.34:.2,"d");
  }
  return s;
}
// Hats have to be plain to hear, or trading the highs teaches nothing.
const LIFT={open:2.7,shake:2.7,tick:2.7,clap:1.3,rim:1.4,stab:1.4,pad0:1.3,pad1:1.2,pad2:1.1,crash:1.2};
// Writes a track to left and right, at the pace the set plays it. Sample 0 is where it is first heard. Hands control back now and then so the page stays awake.
async function render(t,slow,rest=()=>null){
  const S=STYLES[t.style],place=b=>Math.round((secs(t.at+b)-secs(t.from))*slow*SR),len=Math.ceil(((secs(t.to)-secs(t.from))*slow+.2)*SR),d=[new Float32Array(len),new Float32Array(len)],mu=[new Float32Array(len),new Float32Array(len)],six=240/pace(t.from)/16*slow,cache={};
  const more={snare:()=>clap(16,1400,.04),crash:()=>hat(17,.5,4200),rise:()=>{const r=noise(21),n=240/124*2*slow;const x=make(n,t=>r()*Math.pow(t/n,2));lowpass(x,u=>400+9000*u*u,1.2);return tail(x,.03)}};
  const drum={1:{kick:()=>kick(50,190,.15,.1),open:()=>hat(3,.05,7000),shake:()=>hat(4,.016,5200),clap:()=>clap(5,1100,.07),...more},
    2:{kick:()=>kick(56,240,.11,.2),open:()=>hat(13,.075,8600),tick:()=>hat(14,.01,9500),clap:()=>clap(15,1700,.05),rim:()=>tail(make(.06,t=>(Math.sin(2*Math.PI*1720*t)+.6*Math.sin(2*Math.PI*1130*t))*Math.exp(-t*95))),
      ...more}}[S.kit];
  const sound=name=>{ if(cache[name]) return cache[name]; const [k,a]=name.split(":"); let v;
    if(!a) v=drum[k]();
    else if(k==="bass") v=bassNote(hz(+a),six*(S.bass===1?.95:.8),S.bass);
    else if(k==="lead") v=pluck(hz(+a),S.voice,slow);
    else {const n=a.split(",").map(Number),c=k==="stab"?1900:[500,900,1700,3400][+k[3]],l=k==="stab"?six*1.6:six*2.2,dec=(k==="stab"?.1:.17)*slow;v=[chord(n,l,c,dec,0),chord(n,l,c,dec,1)]}
    return cache[name]=Array.isArray(v)?v:[v,v]};
  const sc=score(t).filter(x=>t.at+x[0]>=t.from-1e-6&&t.at+x[0]<t.to); let last=Date.now();
  for(const [m,name,g0,bus] of sc){
    const g=g0*(LIFT[name.split(":")[0]]||1),x=sound(name),o=place(m),out=bus==="d"?d:mu;
    for(let c=0;c<2;c++){const s=x[c],t=out[c],n=Math.min(s.length,len-o);for(let i=0;i<n;i++)t[o+i]+=s[i]*g}
    if(Date.now()-last>12){await rest();last=Date.now()}
  }
  // A little room on the music, then duck it under each kick
  for(let c=0;c<2;c++){const x=mu[c],w=new Float32Array(len);
    for(const [ms,fb] of[[29.7,.74],[37.1,.72],[41.1,.7],[43.7,.68]]){const n=Math.round((ms+c*.9)*SR/1000),y=new Float32Array(n);let j=0,lp=0;for(let i=0;i<len;i++){const v=y[j];lp=v*.6+lp*.4;y[j]=x[i]+lp*fb;w[i]+=v;if(++j===n)j=0}await rest()}
    highpass(w,400);for(let i=0;i<len;i++)x[i]+=w[i]*.05;await rest()}
  for(const [m,name] of sc) if(name==="kick"){const o=place(m),n=Math.min(Math.round(.24*SR),len-o);for(let i=0;i<n;i++){const u=1-i/n,g=1-.72*u*u*Math.min(1,i/60);mu[0][o+i]*=g;mu[1][o+i]*=g}}
  let peak=0;for(let c=0;c<2;c++)for(let i=0;i<len;i++){const v=d[c][i]+mu[c][i];d[c][i]=v;const a=Math.abs(v);if(a>peak)peak=a}
  const g=.9/peak;for(let c=0;c<2;c++)for(let i=0;i<len;i++)d[c][i]*=g;
  return d;
}
// What the waveform draws: loudest low and high sound in each sixteenth, taken from the audio itself, a piece at a time.
function peaks(t,slow=1){
  const n=Math.floor((t.to-t.from)*16),lo=new Float32Array(n),hi=new Float32Array(n),z=secs(t.from),c=1-Math.exp(-2*Math.PI*190/SR),end=k=>Math.round((secs(t.from+(k+1)/16)-z)*slow*SR);let a=0,b=0,k=0,i=0,e=end(0),p=0,q=0;
  return{add(L){for(let j=0;j<L.length&&k<n;j++,i++){while(i>=e&&k<n){lo[k]=p;hi[k]=q;p=q=0;k++;e=end(k)}if(k>=n)break;a+=c*(L[j]-a);b+=c*(a-b);const u=Math.abs(b),v=Math.abs(L[j]-b);if(u>p)p=u;if(v>q)q=v}},
    done(){if(k<n){lo[k]=p;hi[k]=q}const ml=Math.max(...lo),mh=Math.max(...hi);return{lo:lo.map(v=>v/ml),hi:hi.map(v=>v/mh)}}}}
