import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analyze,gestures} from '../gestures.js'

function session(){
 let count=0,now=0
 const events=gestures({pressure(){},notify(){},squish(){count++},play(){}})
 return {
   frames(hands,n=5,dt=33){for(let i=0;i<n;i++)events.step(hands,now+=dt)},
   pressure(value,n,dt){this.frames([{squeeze:value}],n,dt)},
   count(){return count}
 }
}

// Rotate a straight or folded finger chain toward the lens. The projected
// fingertips approach the wrist even when the joints stay straight.
function pose(closed,degrees){
 const a=degrees*Math.PI/180
 const landmarks=Array.from({length:21},()=>({x:0,y:0,z:0}))
 for(const [j,root] of [5,9,13,17].entries()){
   const x=(j-1.5)*.047
   const joints=closed?[[.17,0],[.19,.078],[.137,.104],[.10,.08]]:
                       [[.17,0],[.25,0],[.30,0],[.34,0]]
   joints.forEach(([y,z],idx)=>{
    landmarks[root+idx]={x,y:y*Math.cos(a)-z*Math.sin(a),z:y*Math.sin(a)+z*Math.cos(a)}
   })
 }
 const image=landmarks.map(({x,y,z})=>({x:.5+x,y:.5-y,z}))
 return analyze(image,1,landmarks)
}
for(const angle of [0,50,73]){
 test('Eight single-hand squeezes tilted '+angle+' degrees toward the camera',()=>{
   const sim=session()
   for(let i=0;i<8;i++){
     sim.frames([pose(false,angle)])
     assert.equal(sim.count(),i,'opening should rearm without a count')
     sim.frames([pose(true,angle)])
     assert.equal(sim.count(),i+1,'closing should count once')
   }
 })
}
test('Only one sample of each closure at low camera frame rates',()=>{
 const sim=session()
 sim.pressure(0,3,100)
 for(let i=0;i<5;i++){
   sim.pressure(.92,1,100)
   sim.pressure(.01,2,100)
 }
 assert.equal(sim.count(),5)
})
test('Repeated small releases at high pressure',()=>{
 const sim=session()
 for(let i=0;i<6;i++){sim.pressure(.95);sim.pressure(.74)}
 assert.equal(sim.count(),6)
})
test('A sustained hold with jitter must not repeat',()=>{
 const sim=session()
 for(let i=0;i<120;i++)sim.pressure(.84+.055*Math.sin(i),1)
 assert.equal(sim.count(),1)
})
test('Two-hand stretching and squishing',()=>{
 const sim=session()
 for(let i=0;i<4;i++)for(const dx of [.76,.29]){
   sim.frames([{center:{x:.1,y:.4}},{center:{x:.1+dx,y:.4}}])
 }
 assert.equal(sim.count(),4)
})
test('Adding the second hand must not count a passing fist as a squeeze',()=>{
 const sim=session()
 sim.pressure(0,5)
 sim.pressure(1,1)
 sim.frames([{center:{x:.12,y:.4}},{center:{x:.90,y:.4}}])
 assert.equal(sim.count(),0)
})
test('Tracking can recover after leaving the camera view',()=>{
 const sim=session()
 for(let i=0;i<4;i++){
   sim.pressure(.96)
   sim.frames([],6)
 }
 assert.equal(sim.count(),4)
})

// Two hands can stay spread apart while the fingers close against the thumbs.
function gather(x,closed){
 const joints=Array.from({length:21},()=>({x:0,y:0,z:0}))
 for(const [j,root] of [5,9,13,17].entries()){
   for(let k=0;k<4;k++){
     joints[root+k]={x:(j-1.5)*.045,y:.16+.05*k,z:0}
   }
 }
 joints[4]=closed?{x:-.07,y:.29,z:.01}:{x:-.16,y:.13,z:.01}
 const image=joints.map(v=>({x:x+v.x,y:.6-v.y,z:v.z}))
 return analyze(image,1,joints)
}
test('Repeated finger closures override stretch at a fixed palm distance',()=>{
 const sim=session()
 for(let i=0;i<8;i++){
   sim.frames([gather(.18,false),gather(.82,false)])
   sim.frames([gather(.18,true),gather(.82,true)])
   assert.equal(sim.count(),i+1)
 }
})
test('Either hand can squeeze while the other remains open',()=>{
 const sim=session()
 sim.frames([gather(.18,true),gather(.82,false)])
 sim.frames([gather(.18,false),gather(.82,false)])
 sim.frames([gather(.18,false),gather(.82,true)])
 assert.equal(sim.count(),2)
})
test('One or two fists held continuously count as a single squeeze',()=>{
 const sim=session()
 const a={...pose(true,0),center:{x:.16,y:.45}}
 const b={...pose(true,0),center:{x:.84,y:.45}}
 sim.frames([a,b])
 sim.frames([a])
 sim.frames([a,b])
 assert.equal(sim.count(),1)
})
