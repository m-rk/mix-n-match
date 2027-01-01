// ---- one track, with all it has now beside what we'd suggest, and sending what's been accepted to a made-up library.
// The helper does the writing (helper/send.py), and only when it was started with --library. "Sent" never means rekordbox has changed.
const ROWS={bpm:"BPM",grid:"Grid",key:"Key",start:"Start cue",cue:"Drop cue",genre:"Genre",lists:"Playlists"},NOT_YET=["key","genre","lists"];
let viewed=null,told2=null,sending=false; // the track that's open, what the last send or undo said, and whether one is on its way
// A pick of the drop as the cues it would set: {c} or {a,c}, or why it can't be sent. `row` is the track as the export has it
function pickCues(row,v){const r=cued({...row,decided:{drop:v}});if(!r.picked)return{hold:"The drop you picked isn’t on a beat of the grid"};
  return row.cues.A===undefined?{value:{a:r.cues.A,c:r.cues.C}}:row.cues.A===r.cues.A?{value:{c:r.cues.C}}:{hold:"Cue A is already in use, after the drop you picked"}}
const ownCues=t=>t.row?.cues||t.cues||{}; // what rekordbox has. A picked track's `cues` have the pick in them
const wasSent=(t,f)=>t.sent?.[f.field]!==undefined;
// Everything accepted or picked that isn't in the library yet: {t, kind, name, now, to, value, hold}. `hold` says why it has to wait
function outbox(tracks,fixes,answer,drop){const out=[];
  for(const t of tracks){const add=x=>out.push({t,...x,hold:t.locked?"Locked. Unlock it in rekordbox first":x.hold});
    for(const f of fixes)if(f.of===t.k&&!f.look&&answer(f.id)==="yes"&&!wasSent(t,f))add({kind:f.field,now:f.now,to:f.to,value:f.value,hold:f.hold});
    const v=t.row&&drop(t.k);if(!v||v.none)continue;const p=pickCues(t.row,v),s=t.sent?.drop,to=p.value?moment(p.value.c)+(p.value.a===undefined?"":`, and start ${moment(p.value.a)}`):moment(v.time);
    if(!s)add({kind:"drop",now:"none",to,...p});else if(!p.value||Math.abs(s.c-p.value.c)>.002)add({kind:"drop",now:moment(s.c),to,hold:"Another drop was sent. Undo that send first"})}
  return out}
// What one track has now, in words, for each of the seven
function nowOf(t){const g=t.grid?.[0],c=ownCues(t);
  return{bpm:g?g[1].toFixed(2):"none",grid:g?`Beat ${g[2]||1} at ${moment(g[0],2)}${t.grid.length>1?`, in ${t.grid.length} parts`:""}`:"none",key:t.wheel||t.row?.key||"none",start:c.A===undefined?"none":moment(c.A),cue:c.C===undefined?"none":moment(c.C),genre:t.genre==="No genre"?"none":t.genre,lists:t.lists?.length?t.lists.join(", "):"none"}}
if(typeof module!=="undefined")module.exports={outbox,pickCues,nowOf};
// ---- the page
const box=()=>REAL?outbox(REAL.all,FIXES,id=>choices.of(id),id=>DROPS.of(id)):[],ready2=()=>box().filter(x=>!x.hold);
const isSent=id=>{const f=REAL&&fix(id),t=f&&REAL.all.find(t=>t.k===f.of);return!!t&&wasSent(t,f)};
const undoable=()=>{const n=choices.last();return!!n&&!Object.keys(choices.said).some(id=>choices.said[id].step===n&&isSent(id))}; // an answer that's been sent stays until the send is undone
const lockSay=()=>REAL.locks?"Tracks in your playlist called Analysis Lock count as locked. They’re left out when you accept many, and never sent.":"We can’t tell which tracks are locked. The export doesn’t say. If you put them in a playlist called Analysis Lock and export again, we’ll leave them alone.";
const sendButton=()=>{if(!REAL?.sends)return"";const n=ready2().length,all=box().length;return`<button class="btn${n?" go":""}" id="tosend" ${all||REAL.last?"":"disabled"}>${n?`Send ${n} accepted`:"Sending"}</button>`};
// The hot cues along the track: what's there, and where a suggestion would put one. A full track's better spot is shown here too
function cueLine(t,fixes){const now=ownCues(t),end=Math.max(t.secs||0,...Object.values(now).map(v=>v+10),1),at=v=>(100*Math.min(1,Math.max(0,v/end))).toFixed(2)+"%",drop=t.row&&DROPS.of(t.k),p=drop&&!drop.none?pickCues(t.row,drop).value:null;
  const to=[...fixes.filter(f=>(f.field==="start"||f.field==="cue")&&choices.of(f.id)!=="no").map(f=>[f.field==="start"?"A":"C",f.value.to]),...(p?[["C",p.c],...(p.a===undefined?[]:[["A",p.a]])]:[])],has=Object.entries(now).sort((a,b)=>a[1]-b[1]);if(!has.length&&!to.length)return"";
  return`<div class="cueline" role="img" aria-label="${esc(`Hot cues now: ${has.map(([n,v])=>n+" at "+moment(v)).join(", ")||"none"}.${to.length?" Suggested: "+to.map(([n,v])=>n+" at "+moment(v)).join(", ")+".":""}`)}"><i>Now</i><div>${has.map(([n,v])=>`<b style="left:${at(v)}">${n}</b>`).join("")}</div>${to.length?`<i>Suggested</i><div class="to">${to.map(([n,v])=>`<b style="left:${at(v)}">${n}</b>`).join("")}</div>`:""}</div>`}
const trackOrder=()=>{const r=rows().map(([t])=>t);return r.length?r:all()};
function trackPage(){const t=all().find(t=>idOf(t)===viewed);if(!t)return checkPage();const fixes=FIXES.filter(f=>f.of===idOf(t)),F=REAL?ROWS:FIELDS,has=REAL?nowOf(t):null,open=fixes.filter(f=>!f.look&&!choices.of(f.id)),sure=open.filter(f=>f.sure===3),x=asked(t),pickd=x&&DROPS.of(x.id);
  const line=k=>{const f=fixes.find(f=>f.field===k),v=f&&choices.of(f.id),done=f&&REAL&&wasSent(t,f);let now=has?has[k]:f?f.now:k==="bpm"?t.bpm.toFixed(2):k==="key"?t.wheel:k==="genre"?t.genre:k==="start"?moment(t.start):k==="lists"?"none":"OK",to="No suggestion",say="",act="";
    if(f){now=f.now;to=esc(f.to);say=esc(f.why)+(f.hold?` <em>Can’t be sent yet: ${esc(f.hold)}.</em>`:"");
      act=f.look?'<span class="dim">Only to look at</span>':done?"<b>Sent</b>":`<button class="btn sm${v==="yes"?" on":" go"}" id="yes-${k}" data-say="yes" data-of="${esc(f.id)}" aria-pressed="${v==="yes"}" aria-label="Accept ${F[k]}">${v==="yes"?"Accepted":"Accept"}</button><button class="btn sm${v==="no"?" on":""}" id="no-${k}" data-say="no" data-of="${esc(f.id)}" aria-pressed="${v==="no"}" aria-label="Skip ${F[k]}">${v==="no"?"Skipped":"Skip"}</button>`}
    else if((k==="cue"||k==="drop")&&x){const p=REAL&&pickd&&!pickd.none?pickCues(t.row,pickd):null;now="none";to=pickd?esc(saysOf(x)):"You pick it, from "+plural(x.more.maybe.length,"place");say=p?.hold?`<em>Can’t be sent: ${esc(p.hold)}.</em>`:p?.value?`Cue C at ${moment(p.value.c)}${p.value.a===undefined?"":`, and cue A at ${moment(p.value.a)}`}.`:pickd?"":"Listen to each, then choose.";act=t.sent?.drop?"<b>Sent</b>":`<button class="btn sm${pickd?"":" go"}" data-open-pick="${esc(x.id)}">${pickd?"Change":"Pick the drop"}</button>`}
    else if(k==="start"&&x&&REAL&&ownCues(t).A===undefined){to=pickd&&!pickd.none?"From your pick":"After the drop"}
    else if(k==="cue"&&t.places?.length){to="You’d pick it by ear";say="It may be at "+listed([...t.places].sort((a,b)=>a.time-b.time).map(p=>moment(p.time).slice(0,-2)))+". It can’t be picked until the rest is right."}
    else if(REAL&&NOT_YET.includes(k))to="No suggestion yet";
    return`<tr class="${f||(k==="cue"||k==="drop")&&x?"":"quiet"}"><th scope="row">${F[k]}</th><td data-n="Now">${esc(now)}</td><td data-n="Suggested"><b>${to}</b>${say?`<small>${say}</small>`:""}</td><td class="how">${f&&!f.look?SURENESS[f.sure]:""}</td><td class="act">${act}</td></tr>`};
  const s=inSet(t),still=REAL&&!t.fixes&&t.can&&!t.mute;
  return`<div class="shead"><h1 id="sheett" tabindex="-1" class="${s?"d"+s.deck:""}">${esc(t.name)}</h1><span class="sp"></span><button class="btn go" id="suretrack" ${sure.length&&!t.locked?"":"disabled"}>${sure.length&&!t.locked?`Accept the ${sure.length} we’re sure of`:"Accept the sure ones"}</button><button class="btn" id="nexttrack">Next track <kbd>N</kbd></button><button class="btn" data-to-check>All tracks</button></div>
  <p class="dim">${esc([t.artist,s?"In this set, on "+s.deck:""].filter(Boolean).join(" · "))}</p>${t.locked?'<p class="note"><b>Locked.</b> It’s in your playlist called Analysis Lock, so nothing here is sent until you unlock it in rekordbox.</p>':""}${still?`<p class="note" role="status">${study?.on?"Still listening. More may come.":"This one hasn’t been listened to."}</p>`:""}${REAL&&(t.mute||!t.can)?'<p class="note">This one couldn’t be listened to, so nothing is suggested.</p>':""}
  ${REAL?cueLine(t,fixes):""}<table class="one"><thead><tr><th></th><th>${REAL?"In rekordbox now":"Now"}</th><th>Suggested</th><th></th><th></th></tr></thead><tbody>${Object.keys(F).map(line).join("")}</tbody></table>
  <div class="row"><button class="btn sm" id="undo" ${undoable()?"":"disabled"}>Undo <kbd>Z</kbd></button>${sendButton()}</div>`}
const openTrack=id=>{viewed=id;show("track");$("#sheet").scrollTop=0;$("#sheett").focus({preventScroll:true})};
function nextTrack(by=1){const l=trackOrder(),i=l.findIndex(t=>idOf(t)===viewed);openTrack(idOf(l[(i+by+l.length)%l.length]))}
function answer(id,what){const f=fix(id);if(!f||f.look||isSent(id)||choices.of(id)===what)return;choices.say([id],what);counts();show("track");const b=$(`#sheet #${what==="yes"?"yes":"no"}-${f.field}`);if(b)b.focus({preventScroll:true})}
function trackKeys(e){if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;const k=e.key.toLowerCase();if(k==="n"||k==="arrowdown"||k==="arrowup"){e.preventDefault();nextTrack(k==="arrowup"?-1:1)}else if(k==="z"&&undoable()){const f=fix(choices.undo());counts();openTrack(f.of)}} // to the track it was about
// What's about to be sent, what has to wait and why, and the way back
function sendPage(){const list=box(),go=list.filter(x=>!x.hold),wait=list.filter(x=>x.hold),n=new Set(go.map(x=>x.t)).size,li=x=>`<li><b>${esc(x.t.name)}</b><span>${x.kind==="drop"?"Drop cue":ROWS[x.kind]}: ${esc(x.now)} → ${esc(x.to)}</span>${x.hold||x.no?`<em>${esc(x.hold||x.no)}</em>`:""}</li>`;
  return`<div class="shead"><h1 id="sheett" tabindex="-1">${go.length?`Send ${plural(go.length,"change")} to ${plural(n,"track")}?`:"Nothing to send"}</h1><span class="sp"></span><button class="btn go" id="sendnow" ${go.length&&!sending?"":"disabled"}>${sending?"Sending…":"Send"}</button><button class="btn" id="takeback" ${REAL.last&&!sending?"":"disabled"}>${REAL.last?`Undo the last send (${REAL.last})`:"Undo the last send"}</button><button class="btn" data-to-check>Back</button></div>
  ${told2?`<p class="note" role="status">${esc(told2)}</p>`:""}
  <p><b>It goes to a made-up library. rekordbox itself doesn’t change.</b> We don’t know yet what rekordbox does with changes to a track it already has: its manual doesn’t say.</p>
  <p class="dim">The library is kept as it was first, so you can undo this. Only A and C are ever written, and a track with all eight hot cues keeps them as they are. ${lockSay()}</p>
  ${go.length?`<h2 class="gives">Ready to send</h2><ul class="gives sends">${go.map(li).join("")}</ul>`:""}${wait.length?`<h2 class="gives">Has to wait</h2><ul class="gives sends">${wait.map(li).join("")}</ul>`:""}`}
async function toHelper(path,body){if(sending)return;sending=true;show("send");let r=null;try{const a=await fetch(path,{method:"POST",body});if(!a.ok)throw Error(a.status);r=await a.json()}catch(e){r={refused:"The helper didn’t answer, so look again before you send more"}}
  sending=false;if(r.all){REAL.last=r.last;for(const t of REAL.all)t.sent=r.all[t.k]||{}}return r}
async function sendNow(){const go=ready2();if(!go.length)return;const r=await toHelper("send",JSON.stringify({list:go.map(x=>({k:x.t.k,kind:x.kind,value:x.value}))}));if(!r)return;
  const no=Object.entries(r.no||{});told2=r.refused?r.refused+".":`${plural(r.sent,"change")} sent to the made-up library.${no.length?` ${no.length} not sent: ${[...new Set(no.map(([i,w])=>`${go[i].t.name} (${w.toLowerCase()})`))].join(", ")}.`:""}`;afterSend()}
async function takeBack(){const r=await toHelper("takeback");if(!r)return;told2=r.refused?r.refused+".":`The last send is undone. The library is as it was before it, and ${plural(r.back,"change")} can be sent again.`;afterSend()}
function afterSend(){counts();if(page!=="send")return;show("send");$("#sheett").focus({preventScroll:true})}
// Clicks on these pages and their buttons. True if it was one of ours
function trackClick(b){const d=b.dataset;if(d.track!==undefined)openTrack(REAL?+d.track:d.track);else if(d.say)answer(d.of,d.say);else if(b.id==="nexttrack")nextTrack();else if(b.id==="suretrack"){choices.say(FIXES.filter(f=>f.of===viewed&&!f.look&&f.sure===3&&!choices.of(f.id)).map(f=>f.id),"yes");counts();show("track");$("#nexttrack").focus()}
  else if(b.id==="undo"&&page==="track")trackKeys({key:"z"});else if(b.id==="tosend"){told2=null;show("send");$("#sheett").focus()}else if(b.id==="sendnow")sendNow();else if(b.id==="takeback")takeBack();else return false;return true}
