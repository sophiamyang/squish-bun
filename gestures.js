import {clamp} from './model.js'

// Use 3D joint positions for closure. A straight finger pointing at the lens
// can look short in the preview even though it has not bent.
export function analyze(hand,aspect,world){
 const joints=world?.length===21?world:hand.map(p=>({x:p.x*aspect,y:p.y,z:(p.z||0)*aspect}))
 const dist=(a,b)=>{
   const p=joints[a],q=joints[b]
   return Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)
 }
 let extension=0
 for(const tip of [8,12,16,20]){
   const length=dist(0,tip-3)+dist(tip-3,tip-2)+dist(tip-2,tip-1)+dist(tip-1,tip)
   extension+=length>1e-6?dist(0,tip)/length:1
 }
 // Retain headroom in the signal even when the mesh is fully compressed.
 const curl=(.845-extension/4)/.405
 // Closing the fingers against the thumb can leave the finger bones
 // fairly straight. Measure that gap in palm lengths as well.
 const gap=(i,j)=>Math.hypot((hand[i].x-hand[j].x)*aspect,hand[i].y-hand[j].y)
 const palm=Math.max(.001,gap(0,9),gap(5,17))
 const projected=gap(4,8)/palm
 const spatial=dist(4,8)/Math.max(.001,dist(0,9))
 const gathered=clamp((.59-projected)/.41)*clamp((.88-spatial)/.34)
 const closure=Math.max(curl,gathered)
 const center=[0,5,9,13,17].reduce((p,i)=>({x:p.x+(1-hand[i].x)/5,y:p.y+hand[i].y/5}),{x:0,y:0})
 const fingers=[4,8,12,16,20].map(i=>({x:(.5-hand[i].x)*2.25*aspect,y:(.5-hand[i].y)*2.25}))
 return {squeeze:clamp(closure),closure,center,fingers}
}

export function gestures({squish,play,pressure,notify}){
 let peak=0,trough=0,lastHit=-Infinity,pending=null
 let active=false,stretching=false,lastStretch=0,previousCount=0
 let closest=Infinity,pulling=false,opened=false
 function reset(){
   previousCount=peak=trough=lastStretch=0
   closest=Infinity
   pulling=opened=false
   pending=null
   lastHit=-Infinity
   active=stretching=false
   pressure(0,0)
 }
 function step(hands,now){
   const pair=hands.length===2
   const grip=Math.max(0,...hands.map(h=>h.closure??h.squeeze??0))
   let inward=0,spread=0
   if(pair){
     const [a,b]=hands.map(hand=>hand.center)
     const distance=Math.hypot(a.x-b.x,(a.y-b.y)*.75)
     // Measure travel from the closest point, so a slow pull works even
     // with both fists closed. Use separate start/stop thresholds for jitter.
     closest=Math.min(closest,distance)
     const travel=distance-closest
     if(!pulling&&travel>.085){
       pulling=true
       opened=false
     }
     // A fresh finger closure after opening is a new squeeze, even if
     // the hands remain far apart. A held grip can keep stretching.
     if(pulling&&grip<.13)opened=true
     if(pulling&&(travel<.035||(opened&&grip>=.2))){
       pulling=opened=false
       closest=distance
     }
     inward=clamp((.39-distance)/.15)
     const extension=Math.max(distance-.405,pulling?travel-.09:0)
     spread=.43*clamp(extension/.235)
     if(pulling&&spread>0)inward=0
   }else{
     closest=Infinity
     pulling=opened=false
   }
   const signal=Math.max(inward,pulling?0:grip)
   const squeeze=clamp(signal)
   const stretch=pulling?spread:spread*(1-clamp(grip/.3))
   pressure(squeeze,stretch)
   if(hands.length!==previousCount){
     // A hand leaving the frame should not retrigger the other held fist.
     pending=null
     if(!hands.length||!active){
       active=false
       peak=trough=0
     }
   }
   // Confirm the next sample belongs to the same mode. A second hand
   // entering the frame can briefly appear as one tightly closed fist.
   if(pending!==null&&!active&&now-lastHit>=120){
     const shortClose=!pair&&pending-trough>.42&&signal<=.13
     if(signal-trough>=.115||shortClose){
       active=true
       lastHit=now
       peak=Math.max(pending,signal)
       squish()
     }
     pending=null
   }
   if(active){
     peak=Math.max(peak,signal)
     if(signal<=.13||peak-signal>=(pair?.25:.155)){
       active=false
       trough=signal
       pending=null
       play('release')
     }
   }else{
     trough=Math.min(trough,signal)
     const rise=signal-trough
     const closing=signal>=.20&&rise>=(pair?.18:.145)
     if(closing)pending=signal
     else pending=null
   }
   previousCount=hands.length
   // Use spacing alone for stretch sounds. Otherwise every finger closure
   // would also play a stretch release on top of the squeeze.
   if(spread>.055&&!stretching){stretching=true;if(squeeze<.15)play('rub',.62);lastStretch=spread}
   else if(stretching&&spread<.023){stretching=false;if(!active)play('release')}
   else if(stretching&&squeeze<.15&&Math.abs(spread-lastStretch)>.19){play('rub',.38);lastStretch=spread}
   notify(!hands.length?'Show one or both hands to the camera':
     pair?(stretch>.055?'Stretching · Bring your hands together to squish':
       active?'Squished · Pull your hands apart to stretch':'Close your fingers to squish · Pull hands apart to stretch'):
     active?'Squished · Open your hand to release':'Ready · Close your hand to squish')
   return squeeze
 }
 return {step,reset}
}
