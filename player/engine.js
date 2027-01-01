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
const MASTER=.9,PIECE=2*SR; // two seconds of sound at a time
// Time lost: how far the sound's clock has fallen behind the computer's. That clock moves a whole buffer at a time, up to a
// quarter of a second, so one reading says little. The furthest ahead it gets in ten seconds does, even if the page
// itself is held up now and then, so a loss shows up to twenty seconds later. Only a step back counts: the two
// clocks also run at slightly different rates. A late buffer that catches up is taken off again, so it never goes below zero.
class Lost{
  constructor(){this.lost=0;this.best=null;this.from=null;this.top=-Infinity;this.n=0}
  see(p,c){if(this.from===null)this.from=p;this.top=Math.max(this.top,c-p);this.n++;if(p-this.from<10||this.n<120)return;
    const gap=this.best===null?0:this.best-this.top;if(Math.abs(gap)>.01)this.lost=Math.max(0,this.lost+gap);this.best=this.top;this.from=p;this.top=-Infinity;this.n=0}
}
class Player{
  constructor(){this.m=M0;this.speed=1;this.run=null;this.sets={};this.ctx=null;this.skip0=0;this.gone=0}
  // A track's sound, as it's made: a piece at a time goes straight to where it's played from, so it's never held twice
  // and never copied in one long step. Each set is {b, at}: the sound, and how many seconds of the track were let go before it
  fill(s,{at,len,x}){if(!s.b)s.b=new AudioBuffer({numberOfChannels:2,length:len,sampleRate:SR});for(const c of[0,1])s.b.copyToChannel(x[c],c,at)}
  prepare(speed,i,s){this.sets[speed+"/"+i]={at:0,...s};if(this.run&&this.run.speed===speed)this.attach(SET[i])}
  // Is there sound for this track, from bar m on?
  has(speed,i,m=-Infinity){const s=this.sets[speed+"/"+i];return !!s&&(!s.at||(secs(Math.max(m,SET[i].from))-secs(SET[i].from))*speed>=s.at)}
  drop(i){for(const s of[1,2])delete this.sets[s+"/"+i]}
  clear(){this.sets={}}
  held(){return Object.values(this.sets).reduce((n,s)=>n+s.b.length*8,0)/1e6} // megabytes of sound
  // Let go of a played track, but for what's after bar m: enough to watch its last mix again
  async trim(i,m){const t=SET[i];for(const speed of[1,2]){const k=speed+"/"+i,s=this.sets[k],f=Math.floor((secs(m)-secs(t.from))*speed*SR);if(!s||s.at||f<SR)continue;
    const b=new AudioBuffer({numberOfChannels:2,length:s.b.length-f,sampleRate:SR});for(let o=0;o<b.length;o+=PIECE){for(const c of[0,1])b.copyToChannel(s.b.getChannelData(c).subarray(f+o,f+o+PIECE),c,o);await new Promise(r=>setTimeout(r))}
    if(this.sets[k]===s)this.sets[k]={b,at:f/SR}}}
  // Put a track into the running set, now or when its turn comes. Late is fine: it joins at the right place.
  attach(t){const r=this.run,c=this.ctx;if(!r||r.src[t.i]||!this.has(r.speed,t.i,r.m))return;const due=r.t0+(secs(t.from)-secs(r.m))*r.speed,s=this.sets[r.speed+"/"+t.i],b=s.b;
    // Chrome makes sound in bursts, and one can pass the moment a track was told to start at. It would start late then, and stay late: out of time
    // with the other track for as long as it plays. So look at the clock again after, and if it was that close, start it over a little further on
    for(let gap=.03;;gap*=2){const at=Math.max(due,r.t0,c.currentTime+gap),off=at-due-s.at,n=c.createBufferSource();if(off>=b.duration)return;n.buffer=b;n.connect(r.ch[t.deck].in);n.start(at,off);
      if(c.currentTime>at-.01&&gap<2){n.stop();n.disconnect();continue}
      r.src[t.i]=n;n.onended=()=>{n.disconnect();n.buffer=null};return}} // or it would hold on to the whole track until the next pause
  // A quarter-second buffer: a busy computer drops sound with a smaller one. Play and pause answer that much later
  open(){
    if(!this.ctx){const C=window.AudioContext||window.webkitAudioContext;
      try{if(navigator.audioSession)navigator.audioSession.type="playback"}catch(e){} // iPhone: play even with the silent switch on
      this.ctx=new C({latencyHint:.25});this.master=this.ctx.createGain();this.master.gain.value=MASTER;this.master.connect(this.ctx.destination)}
    return this.ctx.state==="running"?Promise.resolve():this.ctx.resume();
  }
  buffer(speed,i){return this.sets[speed+"/"+i].b}
  async play(m=this.m){
    hushed();    const turn=this.turn=(this.turn||0)+1; this.hush(); this.m=m; const b0=this.open(); await b0; if(turn!==this.turn) return;
    const sp=this.speed,t0=this.ctx.currentTime+.1,out=this.ctx.createGain();
    out.gain.setValueAtTime(0,t0);out.gain.linearRampToValueAtTime(1,t0+.008);out.connect(this.master);
    const ch={};for(const d of[1,2]){ch[d]=channel(this.ctx,d,m,sp,t0);ch[d].out.connect(out)}
    this.run={t0,m,speed:sp,out,ch,src:{},late:new Lost()};for(const t of SET)if(t.to>m)this.attach(t);
  }
  tick(){const r=this.run,c=this.ctx;if(r&&c.state==="running"&&c.currentTime>=r.t0)r.late.see(performance.now()/1000,c.currentTime)}
  lost(){const r=this.run,s=this.ctx&&this.ctx.playbackStats;return{lost_ms:Math.round((this.gone+(r?r.late.lost:0))*1000),skipped_ms:s?Math.round(((s.underrunDuration||0)-this.skip0)*1000):null}}
  fresh(){this.gone=0;if(this.run)this.run.late=new Lost();const s=this.ctx&&this.ctx.playbackStats;this.skip0=s?s.underrunDuration||0:0}
  hush(){const r=this.run;if(!r)return;this.gone+=r.late.lost;this.run=null;const t=this.ctx.currentTime;r.out.gain.cancelScheduledValues(t);r.out.gain.setValueAtTime(1,t);r.out.gain.linearRampToValueAtTime(0,t+.015);for(const n of Object.values(r.src))n.stop(t+.03);setTimeout(()=>r.out.disconnect(),200)}
  // Stop the sound clock too: after 30 silent seconds Chrome swaps it for a rough one
  pause(){this.m=this.now();const turn=this.turn=(this.turn||0)+1;this.hush();if(this.ctx)setTimeout(()=>{if(turn===this.turn&&!this.run)this.ctx.suspend()},250)}
  lag(){return this.ctx?(this.ctx.outputLatency||this.ctx.baseLatency||0):0}
  // The sound's clock moves a whole buffer at a time, so on its own the picture would jerk. In between, count on from its
  // latest step with the computer's clock. If sound is dropped, the picture waits for it and never jumps back.
  clock(){const r=this.run,c=this.ctx.currentTime,p=performance.now()/1000;r.seen=(r.seen||[]).filter(x=>x[0]>p-.6);r.seen.push([p,c-p]);let d=-Infinity;for(const x of r.seen)if(x[1]>d)d=x[1];const v=Math.min(p+d,c+.5);return r.high=Math.max(r.high||0,v)}
  // The bar you're hearing right now, from the sound's own clock, less the time it takes to reach the speaker
  now(){const r=this.run;if(!r)return this.m;const t=Math.max(0,this.clock()-this.lag()-r.t0);return Math.min(M1,barAt(secs(r.m)+t/r.speed))}
}
