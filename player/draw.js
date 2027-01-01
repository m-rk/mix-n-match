const $=s=>document.querySelector(s), f1=v=>v.toFixed(1), rad=v=>(v*135-90)*Math.PI/180;
const tx=(x,y,t,c="",a="start")=>`<text x="${f1(x)}" y="${f1(y)}" class="${c}" text-anchor="${a}">${t}</text>`;
const LANES=[["fader","FADER"],["hi","HI"],["low","LOW"],["color","COLOR"],["tempo","TEMPO"]];
// A few words where a control arrives, read from the plan itself
const SAY={fader:v=>v?"fully up":"down",hi:v=>v?"at 10 o’clock":"at 12",low:v=>v?"fully left":"at 12 o’clock",color:v=>v?"at 3 o’clock":"",tempo:(v,m)=>""+Math.round(pace(m))};
// How loud the low and high parts are once the channel has had its say
function heard(d,m,lo,hi){const g=k=>Math.pow(10,eqDb(val(d,k,m))/20),v=val(d,"color",m),F=val(d,"fader",m);return[lo*F*g("low")*Math.max(0,1-1.6*v),hi*F*(.45+.55*g("hi"))*(1-.35*v)]}
// In strips of 16 bars: a strip that's out of sight costs nothing to draw, and a new track can go in a strip at a time
function waves(t,pk,px,y,sign,h){
  const d=t.deck,n=pk.lo.length,w=px/16,end=t.to,start=t.from;const out=[];let g="",a="",b="";const put=()=>{if(g)out.push(`<path d="${g}V${y}Z" class="g${d}"/><path d="${a}V${y}Z" class="h${d}"/><path d="${b}V${y}Z" class="l${d}"/>`);g=""};
  for(let i=0;i<n;i++){const m=start+i/16;if(m<start||m>=end)continue;const x=(m-M0)*px;
    if(!g||i%256===0){put();g=a=b=`M${f1(x)} ${y}`}
    const [L,H]=heard(d,m+1/64,pk.lo[i],pk.hi[i]),s=v=>`V${f1(y-sign*Math.min(1,v)*h)}h${w.toFixed(3)}`;
    g+=s(Math.max(pk.lo[i],pk.hi[i]*.7));a+=s(Math.max(L,H*.7));b+=s(L*.94)}
  put();return out;
}
function buildScore(W,H,pk,small){
  const L=small?50:64,span=M1-M0,px=small?22:Math.max(16,(W-L)/56),lh=small?17:Math.max(28,Math.min(40,H*.066)),flag=small?24:32,ph=small?14:20,rul=small?17:22;
  const wh=(H-flag-2*ph-rul-10-LANES.length*lh)/2,y1=flag+ph+wh,y2=y1+rul,yb=y2+wh+3,lanes=yb+ph+4,X=m=>(m-M0)*px;let s="",mv="";
  MOVES.forEach((v,i)=>{s+=`<rect id="z${i}" x="${f1(X(v[0]))}" y="${flag-5}" width="${f1(Math.max(1,v[1]-v[0])*px)}" height="${f1(H-flag+3)}" class="zone"/>`});
  for(const t of SET)for(const [n,a0,b0] of t.sections){const d=t.deck,a=Math.max(t.from,t.at+a0),b=Math.min(t.to,t.at+b0);if(b-a<1)continue;const y=d===1?flag:yb,w=(b-a)*px;s+=`<rect x="${f1(X(a)+1)}" y="${f1(y)}" width="${f1(w-2)}" height="${ph-3}" rx="2" class="p${d}"/>`+tx(X(a)+7,y+ph-(small?5.5:7),a===t.from?t.name+", "+n.toLowerCase():n)}
  const one=t=>pk[t.i]?waves(t,pk[t.i],px,t.deck===1?y1:y2,t.deck===1?1:-1,wh-5):[];for(const t of SET)s+=`<g id="wv${t.i}">${one(t).join("")}</g>`;
  for(let k=0;k<span*4;k++){const m=M0+k/4,one=k%4===0,phr=one&&((m-1)%8===0);if(!one&&px<24)continue;const x=X(m);
    s+=`<path d="M${f1(x)} ${f1(y1)}v${one?5:3}M${f1(x)} ${f1(y2)}v-${one?5:3}" class="${one?"tk":"tb"}"/>`;
    if(phr)s+=`<path d="M${f1(x)} ${flag}V${f1(y1)}M${f1(x)} ${f1(y2)}V${H}" class="phr"/>`+tx(x+5,y1+rul/2+4.5,m,"bar")}
  let base="",solid="";
  LANES.forEach(([k,name],j)=>{const t=lanes+j*lh,h=lh-(small?7:11);s+=`<path d="M0 ${f1(t+h+4)}H${f1(span*px)}" class="tb"/>`;
    for(const d of[1,2]){ const end=M1,p=CONTROLS[d][k],Y=laneY(k,d,t,h);
      const pts=[[M0,val(d,k,M0)],...p.filter(q=>q[0]>M0&&q[0]<end),[end,val(d,k,end)]],line="M"+pts.map(q=>f1(X(q[0]))+" "+f1(Y(q[1]))).join("L");
      base+=`<path d="${line}" class="ln${d} fut"/>`;solid+=`<path d="${line}" class="ln${d}"/>`;mv+=`<i id="dot${d}${k}" class="dot b${d}"></i>`}
    const put=[];for(const d of[1,2]){const p=CONTROLS[d][k];let last=-99;for(let q=1;q<p.length;q++){const[m,v]=p[q];if(p[q-1][1]===v||p[q-1][0]===m||m-last<4)continue;const w=SAY[k](v,m);if(!w)continue;last=m;const Y=laneY(k,d,t,h)(v),up=Y-t>h/2;put.push({m,d,w:d+" "+w,y:up?Y-4:Y+(small?11:13)})}}
    // Two words at one spot go side by side, on one line
    put.sort((a,b)=>a.m-b.m||a.d-b.d).forEach((q,j)=>{const o=put[j-1],by=o&&q.m-o.m<4;q.x=by?o.x+o.w.length*6.1+12:X(q.m)+6;if(by)q.y=o.y;s+=tx(q.x,q.y,q.w,"lt d"+q.d)})});
  const flags=MOVES.map((v,i)=>{const room=(MOVES[i+1]?X(MOVES[i+1][0])-X(v[0]):999)-3,full=v[3].length*(small?6.6:7)+28,fits=full<=room,w=fits?full:24; // no room, number only: the name is in the big line below
    return`<g class="flag" id="f${i}" role="button" tabindex="0" aria-label="Go to mix ${v.mix+1}, move ${v.k+1}, ${v[3]}"><path d="M${f1(X(v[0])+.75)} 0V${flag+ph}" class="fp"/><rect x="${f1(X(v[0]))}" y="0" width="${f1(w)}" height="${small?21:24}" rx="3" class="fl"/>`+tx(X(v[0])+8,small?14.5:16.5,v.k+1)+(fits?tx(X(v[0])+22,small?14.5:16.5,v[3]):"")+"</g>"}).join("");
  const side=tx(0,y1-wh/2+10,"1","dk d1")+tx(0,y2+wh/2+10,"2","dk d2")+tx(0,y1+rul/2+4.5,"BAR","lab")+LANES.map(([k,n],j)=>tx(0,lanes+j*lh+(lh-(small?7:11))/2+4.5,n,"lab").replace("<text",`<text id="lab-${k}"`)).join("");
  const w=Math.ceil(span*px),lay=(c,x)=>`<svg class="${c}" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}">${x}</svg>`;
  // Still parts are drawn once. Only the thin layers on top of them move.
  $("#score").innerHTML=`<svg class="side" width="${L}" height="${H}" aria-hidden="true">${side}</svg><div class="win" style="left:${L}px;height:${H}px" role="group" aria-label="Both tracks on one beat line, with a line for each control"><div id="roll" style="width:${w}px;height:${H}px">${lay("",s+base+flags)}<div id="past"><div id="pastin" style="width:${w}px;height:${H}px">${lay("",solid)}</div></div><div id="head">${mv}<i id="line" style="top:${flag-5}px;height:${f1(H-flag+5)}px"></i></div></div></div>`;
  return{one,L,px,X,W,small,lanes,lh,lane:(k,d,m)=>laneY(k,d,lanes+LANES.findIndex(l=>l[0]===k)*lh,lh-(small?7:11))(val(d,k,m))};
}
function laneY(k,d,t,h){return v=>{const u=k==="fader"||k==="color"?v:k==="tempo"?v/.05+.9:v+1;return t+h-u*h+(k==="fader"&&d===2?2.5:k==="hi"&&d===2?1.5:0)}}
// ---- the mixer and players: our own plain drawing of a club setup
const pt=(x,y,r,v)=>[x+r*Math.cos(rad(v)),y+r*Math.sin(rad(v))];
function arc(x,y,r,a,b,c){const P=pt(x,y,r,a),Q=pt(x,y,r,b);return`<path d="M${f1(P[0])} ${f1(P[1])}A${r} ${r} 0 ${Math.abs(b-a)*135>180?1:0} ${b>a?1:0} ${f1(Q[0])} ${f1(Q[1])}" class="${c}"/>`}
function knob(x,y,r,v,to,from,d,hot){
  const hand=(q,c)=>{const a=pt(x,y,r*.25,q),b=pt(x,y,r-3,q);return`<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" class="${c}"/>`};
  let s=arc(x,y,r+6,-1,1,"trk")+`<path d="M${x} ${y-r-3}v-6" class="tk"/>`,g="";
  if(hot){const end=(q)=>{const Q=pt(x,y,r+6,q);return`<circle cx="${f1(Q[0])}" cy="${f1(Q[1])}" r="4.5" class="dot${d}"/>`};
    if(Math.abs(to-v)>.01){s+=arc(x,y,r+6,v,to,"arc"+d);g+=hand(to,"gh"+d)}else if(Math.abs(from-v)>.01){s+=arc(x,y,r+6,from,v,"arc"+d);g+=hand(from,"gh"+d)} s+=end(to)}
  return s+`<circle cx="${x}" cy="${y}" r="${r}" class="kb ${hot?"hot"+d:""}"/>${g}${hand(v,"kp")}`;
}
function slider(x,y,h,v,to,d,hot,w,centre){ // v from 0 at the bottom to 1 at the top
  const Y=q=>y+h-q*h;let s=`<rect x="${x-3}" y="${y}" width="6" height="${h}" rx="3" class="slot"/>`;
  if(centre)s+=`<path d="M${x-w/2-3} ${f1(Y(.5))}h${w+6}" class="tk"/>`;else{s+=`<rect x="${x-3}" y="${f1(Y(v))}" width="6" height="${f1(h*v)}" rx="3" class="l${d}"/>`;for(let k=0;k<6;k++)s+=`<path d="M${x-w/2-4} ${f1(y+k*h/5)}h7M${x+w/2-3} ${f1(y+k*h/5)}h7" class="tb"/>`}
  if(hot&&Math.abs(to-v)>.004)s+=`<path d="M${x} ${f1(Y(v))}V${f1(Y(to))}" class="arc${d}"/><rect x="${x-w/2}" y="${f1(Y(to)-8)}" width="${w}" height="16" rx="3" class="gc${d}"/>`;
  return s+`<rect x="${x-w/2}" y="${f1(Y(v)-8)}" width="${w}" height="16" rx="3" class="kb ${hot?"hot"+d:""}"/><path d="M${x-w/2+4} ${f1(Y(v))}h${w-8}" class="kp"/>`;
}
const PAUSEP=(x,y)=>`<path d="M${x-5} ${y-6}l10 6-10 6z" class="tri"/>`;
// What never changes, with a place in it for each part that does. Only a part that changed is drawn again
function mixer(m,F,small,playing){  // F: which controls are lit, and where each is heading or came from
  const W=430,H=small?262:650,r=small?13:22,cx={1:172,2:258},gap=small?39:88,ky=small?42:74,fy=ky+gap*4-(small?11:28),fh=H-fy-(small?16:28);let s="";const parts={},own=(id,h)=>{parts[id]=h;s+=`<g id="dk${id}"></g>`};
  const lit=k=>F.on.has(k),any=k=>lit("1"+k)||lit("2"+k),lab=(x,y,t,b)=>tx(x,y,t,"lab"+(b?" b":""),"middle");
  s+=`<rect x="118" y="0" width="194" height="${H}" rx="8" class="pan"/>`;
  for(const d of[1,2]){const x0=d===1?0:320,on=playing&&sounding(d,m),K=k=>val(d,k,m);
    s+=`<rect x="${x0}" y="0" width="110" height="${H}" rx="8" class="pan"/>`;
    const jy=small?56:78,jr=small?22:27,jx=x0+34;
    s+=tx(x0+12,small?20:24,d,"dk2 d"+d)+`<circle cx="${jx}" cy="${jy}" r="${jr}" class="kb"/>`;
    const py=H-(small?46:58),hp=lit(d+"play");own(d+"play",`<circle cx="${jx}" cy="${py}" r="${small?18:21}" class="kb ${hp?"hot"+d:""} ${on?"lit"+d:""}"/><g class="${on?"ink":""}">${PAUSEP(jx,py)}</g>`+lab(jx,H-(small?12:18),"PLAY",hp));
    const tv=q=>.5-q/.12,t=K("tempo"),ht=lit(d+"tempo"),tcx=x0+81; // up is slower, as on the players; 6% either way
    own(d+"tempo",slider(tcx,small?34:42,H-(small?74:98),tv(t),tv(F.to(d,"tempo")),d,ht,24,true)+lab(tcx,small?20:24,(t<-.0004?"−":"")+Math.abs(t*100).toFixed(1)+"%",true)+lab(tcx,H-(small?12:18),"TEMPO",ht));
    own(d+"bpm",tx(jx,jy+jr+(small?22:28),(held(d,m)?held(d,m).bpm*(1+K("tempo")):0).toFixed(1).replace(/^0.0$/,"–"),"bpm","middle"));if(!small)s+=lab(jx,jy+jr+44,"BPM");
    s+=tx(cx[d],small?20:26,d,"dk2 d"+d,"middle");
    ["hi","mid","low","color"].forEach((k,j)=>{const h=lit(d+k);own(d+k,knob(cx[d]-(d===1?12:-12),ky+gap*j,r,K(k),F.to(d,k),F.from(d,k),d,h))});
    own(d+"fader",slider(cx[d]-(d===1?12:-12),fy,fh,K("fader"),F.to(d,"fader"),d,lit(d+"fader"),32,false));
  }
  ["hi","mid","low","color"].forEach((k,j)=>own("0"+k,lab(215,ky+gap*j+4.5,k.toUpperCase(),any(k))));
  own("0fader",lab(215,fy+fh/2+4,"FADER",any("fader")));
  const by=ky+gap*3+(small?10:14);s+=`<rect x="190" y="${by}" width="50" height="${small?15:18}" rx="3" class="fxb"/>`+tx(215,by+(small?11.5:13),"FILTER","fxt","middle");
  return{parts,still:`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Two players and a mixer, showing where every control is now">${s}</svg>`};
}

// The turning marks on the two players sit on top, so the mixer only redraws when a control moves
function jogs(small){const H=small?262:650,jy=small?56:78,r=(small?22:27)*2;return[1,2].map(d=>`<i id="jog${d}" class="jog" style="left:${((d===1?0:320)+34-r/2)/430*100}%;top:${(jy-r/2)/H*100}%;width:${r/430*100}%;height:${r/H*100}%"><b class="b${d}"></b></i>`).join("")}
