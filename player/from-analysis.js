// Turns one track's analysis result into what the planner reads.
// `known` is what the analysis doesn't find: name, genre, wheel (the key) and, if anyone has marked it, `out`.
// It never fills in a drop by itself, however sure the analysis is: `maybe` has the places to offer, likeliest first, and
// `known.drop` is the one someone picked, as its time. The start is the one counted back from that pick.
// Bars are counted from the analysed start, so everything before it is ignored.
const LEAST=.5,SLIDE=.03; // how sure is sure enough; most seconds the beats may slide off one straight grid
function fromAnalysis(r,known){
  if(!r)return{...known,skip:"No steady beat found"};
  const pick=known.drop===undefined?null:r.best.find(d=>Math.abs(d.time-known.drop)<.01);
  const skip=r.bpm_sure<LEAST?"Not sure of the tempo":r.slide>SLIDE?"The tempo moves":r.one_sure<LEAST?"Not sure which beat is the 1":!r.best.length?"Not sure where the drop is":!pick?"Pick where the drop is":pick.start===null?"Not sure where it starts":!known.wheel?"No key":null;
  if(skip)return{...known,bpm:r.bpm,maybe:r.best.map(d=>d.time),skip};
  const near=t=>r.edge.reduce((b,e,i)=>Math.abs(e-t)<Math.abs(r.edge[b]-t)?i:b,0),zero=near(pick.start),bars=r.edge.length-1-zero,drops=[{time:pick.time,bar:pick.bar-zero,sure:1}];
  return{...known,bpm:r.bpm,bpm_sure:r.bpm_sure,one_sure:r.one_sure,start:pick.start,drops,bars,out:known.out??bars,out_known:known.out!==undefined,skip:null};
}
if(typeof module!=="undefined")module.exports={fromAnalysis,LEAST,SLIDE};
