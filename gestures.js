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
 const closure=(.845-extension/4)/.405
 const center=[0,5,9,13,17].reduce((p,i)=>({x:p.x+(1-hand[i].x)/5,y:p.y+hand[i].y/5}),{x:0,y:0})
 const fingers=[4,8,12,16,20].map(i=>({x:(.5-hand[i].x)*2.25*aspect,y:(.5-hand[i].y)*2.25}))
 return {squeeze:clamp(closure),closure,center,fingers}
}

export function gestures({squish,play,pressure,notify}){
 let peak=0,trough=0,lastHit=-Infinity,pending=null
 let active=false,stretching=false,lastStretch=0,previousCount=0
 function reset(){
   previousCount=peak=trough=lastStretch=0
   pending=null
   lastHit=-Infinity
   active=stretching=false
   pressure(0,0)
 }
 function step(hands,now){
   const pair=hands.length===2
   let squeeze=hands[0]?.squeeze||0,stretch=0
   if(pair){
     const [a,b]=hands.map(hand=>hand.center)
     const distance=Math.hypot(a.x-b.x,(a.y-b.y)*.75)
     squeeze=clamp((.46-distance)/.185)
     stretch=.38*clamp((distance-.46)/.25)
   }
   pressure(squeeze,stretch)
   const signal=pair?squeeze:Math.max(0,hands[0]?.closure??squeeze)
   const changed=hands.length!==previousCount
   if(changed){
     // The two modes have different units. Never carry a held fist across
     // a tracking gap or into a two-hand squeeze.
     active=false
     pending=null
     peak=trough=0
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
   if(stretch>.055&&!stretching){stretching=true;play('rub',.62);lastStretch=stretch}
   else if(stretching&&stretch<.023){stretching=false;play('release')}
   else if(stretching&&Math.abs(stretch-lastStretch)>.19){play('rub',.38);lastStretch=stretch}
   notify(!hands.length?'Show one or both hands to the camera':
     pair?'Hands together to squish · Apart to stretch':
     active?'Squished · Open your hand to release':'Ready · Close your hand to squish')
   return squeeze
 }
 return {step,reset}
}
