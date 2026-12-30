// One channel per deck: LOW, MID and HI, then COLOR (a high-pass), then the fader. The knobs on
// screen and these nodes read the same table, so a node is always where its knob is drawn.
const RAMPS=[["hi","lin",eqDb],["mid","lin",eqDb],["low","lin",eqDb],["color","exp",filterHz],["fader","lin",v=>v]];
function channel(ctx,deck,m,speed,t0){
  const f=(type,hz,q)=>{const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=hz;if(q!==undefined)n.Q.value=q;return n};
  const low=f("lowshelf",300),low2=f("lowshelf",300),mid=f("peaking",1000,.6),hi=f("highshelf",3200),col=f("highpass",10,2),col2=f("highpass",10,0),fader=ctx.createGain();
  let n=low;for(const x of[low2,mid,hi,col,col2,fader]){n.connect(x);n=x}
  const T=b=>t0+(secs(b)-secs(m))*speed; // when bar b comes round
  const to={hi:[hi.gain],mid:[mid.gain],low:[low.gain,low2.gain],color:[col.frequency,col2.frequency],fader:[fader.gain]};
  for(const [k,shape,fn] of RAMPS) for(const p of to[k]){
    const g=v=>k==="low"?fn(v)/2:fn(v); // LOW is two shelves that share the cut
    p.value=g(val(deck,k,m));p.setValueAtTime(g(val(deck,k,m)),t0);
    let was=m;for(const [b,v] of CONTROLS[deck][k]){ if(b<=m) continue;
      if(val(deck,k,was)===v) p.setValueAtTime(g(v),T(b)); else if(shape==="exp") p.exponentialRampToValueAtTime(g(v),T(b)); else p.linearRampToValueAtTime(g(v),T(b));
      was=b}
  }
  return{in:low,out:fader,read:()=>({hi:hi.gain.value,mid:mid.gain.value,low:low.gain.value+low2.gain.value,color:col.frequency.value,fader:fader.gain.value})};
}
const MASTER=.9;
class Player{
  constructor(){this.m=M0;this.speed=1;this.run=null;this.sets={};this.data={};this.ctx=null;this.skip0=0}
  prepare(speed,i,x){(this.data[speed]=this.data[speed]||[])[i]=x;if(this.run&&this.run.speed===speed)this.attach(SET[i])}
  has(speed,i){return !!((this.data[speed]&&this.data[speed][i])||this.sets[speed+"/"+i])}
  drop(i){for(const s of[1,2]){delete this.sets[s+"/"+i];if(this.data[s])delete this.data[s][i]}}
  clear(){this.sets={};this.data={}}
  // Put a track into the running set, now or when its turn comes. Late is fine: it joins at the right place.
  attach(t){const r=this.run,c=this.ctx;if(!r||r.src[t.i]||!this.has(r.speed,t.i))return;const due=r.t0+(secs(t.from)-secs(r.m))*r.speed,at=Math.max(due,r.t0,c.currentTime+.03),b=this.buffer(r.speed,t.i),n=c.createBufferSource();if(at-due>=b.duration)return;n.buffer=b;n.connect(r.ch[t.deck].in);n.start(at,at-due);r.src[t.i]=n}
  // A quarter-second buffer: a busy computer drops sound with a smaller one. Play and pause answer that much later
  open(){
    if(!this.ctx){const C=window.AudioContext||window.webkitAudioContext;
      try{if(navigator.audioSession)navigator.audioSession.type="playback"}catch(e){} // iPhone: play even with the silent switch on
      this.ctx=new C({latencyHint:.25});this.master=this.ctx.createGain();this.master.gain.value=MASTER;this.master.connect(this.ctx.destination)}
    return this.ctx.state==="running"?Promise.resolve():this.ctx.resume();
  }
  buffer(speed,i){const k=speed+"/"+i;if(!this.sets[k]){const x=this.data[speed][i],b=this.ctx.createBuffer(2,x[0].length,SR);b.getChannelData(0).set(x[0]);b.getChannelData(1).set(x[1]);this.sets[k]=b;this.data[speed][i]=null}return this.sets[k]}
  async play(m=this.m){
    const turn=this.turn=(this.turn||0)+1; this.hush(); this.m=m; const b0=this.open(); await b0; if(turn!==this.turn) return;
    const sp=this.speed;for(const t of SET)if(t.from<=m+8&&t.to>m&&this.has(sp,t.i))this.buffer(sp,t.i);const t0=this.ctx.currentTime+.1,out=this.ctx.createGain();
    out.gain.setValueAtTime(0,t0);out.gain.linearRampToValueAtTime(1,t0+.008);out.connect(this.master);
    const ch={};for(const d of[1,2]){ch[d]=channel(this.ctx,d,m,sp,t0);ch[d].out.connect(out)}
    this.run={t0,m,speed:sp,out,ch,src:{}};for(const t of SET)if(t.to>m)this.attach(t);
  }
  // Time lost: how far the sound's clock has fallen behind the computer's while playing
  tick(){const r=this.run,c=this.ctx;if(!r||c.state!=="running"||c.currentTime<r.t0+.5)return;const n=[performance.now()/1000,this.clock()];if(!r.from)r.from=n;r.till=n}
  lost(){const r=this.run,gap=r&&r.from?(r.till[0]-r.from[0])-(r.till[1]-r.from[1]):0,s=this.ctx&&this.ctx.playbackStats;return{lost_ms:Math.round(((this.gone||0)+gap)*1000),skipped_ms:s?Math.round(((s.underrunDuration||0)-this.skip0)*1000):null}}
  fresh(){this.gone=0;const s=this.ctx&&this.ctx.playbackStats;this.skip0=s?s.underrunDuration||0:0}
  hush(){const r=this.run;if(!r)return;if(r.from)this.gone=(this.gone||0)+(r.till[0]-r.from[0])-(r.till[1]-r.from[1]);this.run=null;const t=this.ctx.currentTime;r.out.gain.cancelScheduledValues(t);r.out.gain.setValueAtTime(1,t);r.out.gain.linearRampToValueAtTime(0,t+.015);for(const n of Object.values(r.src))n.stop(t+.03);setTimeout(()=>r.out.disconnect(),200)}
  // Stop the sound clock too: after 30 silent seconds Chrome swaps it for a rough one
  pause(){this.m=this.now();const turn=this.turn=(this.turn||0)+1;this.hush();if(this.ctx)setTimeout(()=>{if(turn===this.turn&&!this.run)this.ctx.suspend()},250)}
  lag(){return this.ctx?(this.ctx.outputLatency||this.ctx.baseLatency||0):0}
  // The sound's clock moves a whole buffer at a time, so on its own the picture would jerk. In between, count on from its
  // latest step with the computer's clock. If sound is dropped, the picture waits for it and never jumps back.
  clock(){const r=this.run,c=this.ctx.currentTime,p=performance.now()/1000;r.seen=(r.seen||[]).filter(x=>x[0]>p-.6);r.seen.push([p,c-p]);let d=-Infinity;for(const x of r.seen)if(x[1]>d)d=x[1];const v=Math.min(p+d,c+.5);return r.high=Math.max(r.high||0,v)}
  // The bar you're hearing right now, from the sound's own clock, less the time it takes to reach the speaker
  now(){const r=this.run;if(!r)return this.m;const t=Math.max(0,this.clock()-this.lag()-r.t0);return Math.min(M1,barAt(secs(r.m)+t/r.speed))}
}
