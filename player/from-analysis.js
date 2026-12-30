// Turns one track's analysis result into what the planner reads.
// `known` is what the analysis doesn't find: name, genre, wheel (the key) and, if anyone has marked it, `out`.
// Bars are counted from the analysed start, so everything before it is ignored.
const LEAST=.5,SLIDE=.03; // how sure is sure enough; most seconds the beats may slide off one straight grid
function fromAnalysis(r,known){
  if(!r)return{...known,skip:"No steady beat found"};
  const skip=r.bpm_sure<LEAST?"Not sure of the tempo":r.slide>SLIDE?"The tempo moves":r.one_sure<LEAST?"Not sure which beat is the 1":!r.drops.length||r.drops[0].sure<LEAST?"Not sure where the drop is":r.start===null?"Not sure where it starts":!known.wheel?"No key":null;
  if(skip)return{...known,bpm:r.bpm,maybe:r.best.map(d=>d.time),skip};
  const near=t=>r.edge.reduce((b,e,i)=>Math.abs(e-t)<Math.abs(r.edge[b]-t)?i:b,0),zero=near(r.start),bars=r.edge.length-1-zero,drops=r.drops.map(d=>({time:d.time,bar:d.bar-zero,sure:d.sure}));
  return{...known,bpm:r.bpm,bpm_sure:r.bpm_sure,one_sure:r.one_sure,start:r.start,drops,bars,out:known.out??bars,out_known:known.out!==undefined,skip:null};
}
if(typeof module!=="undefined")module.exports={fromAnalysis,LEAST,SLIDE};
