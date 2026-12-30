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
 let lastHands=[],lastFrame=0,lastFirm=0
 let closest=Infinity,pulling=false,gripping=false
 function reset(){
   lastHands=[]
   previousCount=peak=trough=lastStretch=0
   closest=Infinity
   pulling=gripping=false
   pending=null
   lastHit=-Infinity
   active=stretching=false
   pressure(0,0)
 }
 function step(hands,now){
   const pair=hands.length===2
   // A palm rapidly leaving the bottom of the camera can look like a
   // fist as the fingers disappear. Ignore that hand's clipped samples.
   const dt=(now-lastFrame)/1000
   const grip=Math.max(0,...hands.map((h,i)=>{
     const y=h.center?.y,prior=lastHands[i]?.center?.y
     if(pair&&y>.8&&(y>.9||(lastHands.length===2&&y-prior>dt*.8)))return 0
     return h.closure??h.squeeze??0
   }))
   lastHands=hands
   lastFrame=now
   let inward=0,spread=0
   if(pair){
     const [a,b]=hands.map(hand=>hand.center)
     const distance=Math.hypot(a.x-b.x,(a.y-b.y)*.75)
     // Curling fingers also rotates the palms outward. Re-anchor on the
     // closing edge *before* measuring travel, even if the last frame was
     // already stretched. A held grip can then pull from its new position.
     if(grip<.13)gripping=false
     if(!gripping&&grip>=.20){
       gripping=true
       pulling=false
       closest=distance
     }
     closest=Math.min(closest,distance)
     const travel=distance-closest
     if(travel>.085)pulling=true
     if(travel<.035)pulling=false
     inward=clamp((.39-distance)/.15)
     const extension=Math.max(distance-.405,pulling?travel-.09:0)
     spread=.43*clamp(extension/.235)
     if(pulling&&spread>0)inward=0
   }else{
     closest=Infinity
     pulling=gripping=false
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
       peak=Math.max(pending,signal)
       // During a fast two-handed closure the tracker can briefly lose
       // both fingertips. Merge that rebound into the same press.
       if(!pair||now-lastHit>=250){
         lastHit=now
         squish()
       }
     }
     pending=null
   }
   if(active){
     peak=Math.max(peak,signal)
     // With two hands the stronger grip can fluctuate as fingers overlap.
     // Wait for a real opening before counting another paired squeeze.
     const relaxed=signal<=.13||(pair?signal<.35&&peak-signal>=.25:peak-signal>=.155)
     if(!relaxed)lastFirm=now
     if(relaxed&&(!pair||now-lastFirm>=75)){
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
