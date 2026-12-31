// Made-up drum tracks for the tests, in the styles that are hardest to line up. Every hit's place is known.
const SR=44100;
const rand=s=>()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0)>>>0)/4294967296*2-1;
// Places are in beats of the bar. g is a ghost note, b the bass: [beat, length, semitones]
const STYLES={
  house:{bpm:126,clap:1,k:[0,1,2,3],s:[1,3],h:[.5,1.5,2.5,3.5],b:[[.5,.4,0],[1.5,.4,0],[2.5,.4,3],[3.5,.4,0]]},
  dnb:{bpm:174,k:[0,2.5],s:[1,3],h:[0,.5,1,1.5,2,2.5,3,3.5],b:[[0,1.4,0],[2.5,1.3,3]]},
  roller:{bpm:172,k:[0,1.5,2.5],s:[1,3],g:[1.75,3.75],h:[.5,1.5,2.5,3.5],b:[[.5,.4,0],[1.5,.9,0],[2.5,.4,5],[3.5,.45,0]]},
  breaks:{bpm:134,k:[0,.5,2.25,2.5],s:[1,3],g:[1.75,2.75],h:[0,.5,1,1.5,2,2.5,3,3.5],b:[[0,.4,0],[.75,.5,0],[2.5,.9,3]]},
  garage:{bpm:132,k:[0,2.5],s:[1,3],g:[1.67],h:[.5,.67,1.5,1.67,2.5,2.67,3.5,3.67],b:[[0,.6,0],[1.67,.5,3],[2.67,.9,0]]},
  garage4:{bpm:130,k:[0,1,2,3],s:[1,3],h:[.5,.67,1.5,2.5,2.67,3.5],b:[[.67,.5,0],[2.67,.6,5]]}};
// 16 bars of beat, 16 of drop, 16 without drums, then 32 more of drop. `late` is where bar 0 falls, in seconds. `stabs` are places in the bar for loud, snappy bass stabs
function beat(style,late=.3,stabs=[]){const S=STYLES[style],T=60/S.bpm,bars=80,n=Math.ceil((late+bars*4*T+.5)*SR),x=new Float32Array(n),r=rand(style.length*77+5);
  const put=(t,len,f)=>{const o=Math.round(t*SR),m=Math.round(len*SR);for(let i=0;i<m&&o+i<n;i++)x[o+i]+=f(i/SR)};
  for(let b=0;b<bars;b++){const at=q=>late+(b*4+q)*T,dry=b>=32&&b<48,full=b>=16&&!dry;
    if(!dry){for(const q of S.k){let p=0;put(at(q),.2,t=>{p+=2*Math.PI*(48+170*Math.exp(-t*45))/SR;return.8*Math.sin(p)*Math.exp(-t*16)*Math.min(1,t/.001)})}
      for(const[q,v]of[...S.s.map(q=>[q,.5]),...(S.g||[]).map(q=>[q,.12])])put(at(q),.16,S.clap?t=>v*r()*(t<.03?.6*Math.exp(-(t%.01)*300):Math.exp(-(t-.03)*30)):t=>v*(.6*r()+.5*Math.sin(2*Math.PI*195*t))*Math.exp(-t*24));
      for(const q of S.h){let o=0;put(at(q),.05,t=>{const v=r(),y=v-o;o=v;return.14*y*Math.exp(-t*70)})}}
    if(full)for(const[q,l,k]of S.b)put(at(q),l*T,t=>.35*Math.sin(2*Math.PI*49*Math.pow(2,k/12)*t)*Math.min(1,t/.008,(l*T-t)/.008));
    if(full)for(const q of stabs)put(at(q),.12,t=>(.6*Math.sin(2*Math.PI*49*t)+.25*Math.sin(2*Math.PI*1500*t)+.15*Math.sin(2*Math.PI*2700*t))*Math.min(1,t/.002)*Math.exp(-t*20));
    for(const q of[0,2.5])put(at(q),T,t=>.05*(Math.sin(2*Math.PI*392*t)+Math.sin(2*Math.PI*466*t))*Math.min(1,t/.01)*Math.exp(-t*4))}
  return{x,T,late,bars,C:16,D:32,E:48,bpm:S.bpm,at:b=>late+b*4*T}}
module.exports={STYLES,beat,SR};
