import {clamp} from './model.js'

// Estimate closure from all four fingers, without requiring a particular wrist
// angle, an exact fist pose, or a fingertip inside the projected bun.
export function analyze(hand,aspect){
 const dist=(a,b)=>Math.hypot((hand[a].x-hand[b].x)*aspect,hand[a].y-hand[b].y)
 const palm=Math.max(.01,dist(0,9),dist(5,17)*.96)
 let sum=0
 for(const tip of [8,12,16,20]){
   const root=tip-3
   const finger=dist(root,tip-2)+dist(tip-2,tip-1)+dist(tip-1,tip)
   const straight=Math.max(.01,dist(0,root)+finger)
   const folded=clamp((.955-dist(0,tip)/straight)/.34)
   const near=clamp((1.56-dist(0,tip)/palm)/.64)
   sum+=Math.max(folded,near*.86)
 }
 const squeeze=clamp((sum/4-.07)/.69)
 const center=[0,5,9,13,17].reduce((p,i)=>({x:p.x+(1-hand[i].x)/5,y:p.y+hand[i].y/5}),{x:0,y:0})
 const fingers=[4,8,12,16,20].map(i=>({x:(.5-hand[i].x)*2.25*aspect,y:(.5-hand[i].y)*2.25}))
 return {squeeze,center,fingers}
}

export function gestures({squish,play,pressure,notify}){
 let peak=0,trough=0
 let onset=null,active=false,stretching=false,lastHit=-Infinity,lastStretch=0
 function reset(){
   onset=null;active=stretching=false
   peak=trough=0
   lastStretch=0
   pressure(0,0)
 }
 function step(hands,now){
   const pair=hands.length===2
   let squeeze=hands[0]?.squeeze||0,stretch=0
   if(pair){
     const [a,b]=hands.map(hand=>hand.center)
     const distance=Math.hypot(a.x-b.x,(a.y-b.y)*.75)
     // Fixed range gives immediate feedback, even on the first two-hand frame.
     squeeze=clamp((.46-distance)/.185)
     stretch=.38*clamp((distance-.46)/.25)
   }
   pressure(squeeze,stretch)
   // Measure successive closures relative to the last peak. A partial
   // release can start a fresh squish without requiring a flat palm.
   if(active){
     peak=Math.max(peak,squeeze)
     if(squeeze<.14||peak-squeeze>=.26){
       active=false
       trough=squeeze
       onset=null
       play('release')
     }
   }else{
     trough=Math.min(trough,squeeze)
     const rise=squeeze-trough
     if(rise<.12||squeeze<.16)onset=null
     if(rise>=.18&&squeeze>=.22&&onset===null)onset=now
     // Ignore single-frame spikes when the second hand enters the frame.
     if(onset!==null&&now-onset>=45&&now-lastHit>=135){
       squish()
       lastHit=now
       peak=squeeze
       active=true
       onset=null
     }
   }
   if(stretch>.055&&!stretching){stretching=true;play('rub',.62);lastStretch=stretch}
   else if(stretching&&stretch<.023){stretching=false;play('release')}
   else if(stretching&&Math.abs(stretch-lastStretch)>.19){play('rub',.38);lastStretch=stretch}
   notify(!hands.length?'Show one or both hands to the camera':
     pair?'Hands together to squish · Apart to stretch':
     active?'Open your hand to release':'Close your hand to squish · Use two hands to stretch')
   return squeeze
 }
 return {step,reset}
}
