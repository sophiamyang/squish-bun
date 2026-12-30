import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analyze,gestures} from '../gestures.js'

function session(){
 let count=0,now=0
 const state={sounds:[]}
 const events=gestures({
   pressure(squeeze,stretch){Object.assign(state,{squeeze,stretch})},
   notify(text){state.status=text},squish(){count++},play(sound){state.sounds.push(sound)}
 })
 return {
   state,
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

function pair(distance,squeeze){
 return [-1,1].map(side=>({center:{x:.5+side*distance/2,y:.5},squeeze}))
}
for(const grip of [0,.45,1]){
 test('Slow outward pull, hold and return with grip '+grip,()=>{
   const sim=session()
   for(let i=1;i<=3;i++){
     sim.frames(pair(.27,grip))
     assert.equal(sim.count(),i)
     assert.ok(sim.state.squeeze>.7)
     sim.state.sounds.length=0
     for(let j=0;j<=32;j++)sim.frames(pair(.27+j*.01,grip),1)
     sim.frames(pair(.59,grip),20)
     assert.equal(sim.state.squeeze,0)
     assert.ok(sim.state.stretch>.35)
     assert.match(sim.state.status,/Stretching/)
     assert.ok(sim.state.sounds.includes('rub'))
     assert.equal(sim.count(),i)
     for(let j=31;j>0;j--)sim.frames(pair(.27+j*.01,grip),1)
   }
 })
}
test('Fingers can squeeze repeatedly after holding a stretch with both fists',()=>{
 const sim=session()
 sim.frames(pair(.36,1))
 sim.frames(pair(.62,1))
 assert.ok(sim.state.stretch>.35)
 for(let i=1;i<=8;i++){
   sim.frames(pair(.62,0))
   sim.frames(pair(.62,1))
   assert.equal(sim.state.stretch,0)
   assert.equal(sim.state.squeeze,1)
   assert.equal(sim.count(),1+i)
 }
})
test('Tracking loss clears stretch and a new pair starts with fresh spacing',()=>{
 const sim=session()
 sim.frames(pair(.32,1))
 sim.frames(pair(.56,1))
 assert.ok(sim.state.stretch>.24)
 sim.frames([])
 assert.equal(sim.state.stretch,0)
 sim.frames(pair(.56,1))
 assert.equal(sim.state.stretch,0)
 assert.equal(sim.state.squeeze,1)
})
test('Small palm movements during a held squeeze do not trigger a pull',()=>{
 const sim=session()
 for(let i=0;i<120;i++)sim.frames(pair(.61+.03*Math.sin(i),1),1)
 assert.equal(sim.count(),1)
 assert.equal(sim.state.stretch,0)
 assert.ok(!sim.state.sounds.includes('rub'))
})

test('Closing fingers as the palms rotate outward counts once per closure',()=>{
 const sim=session()
 for(let i=1;i<=5;i++){
   sim.frames(pair(.75,0))
   sim.frames(pair(.8,.05),1)
   for(const grip of [.85,.93,.74,.63,.79,.86,1]){
     sim.frames(pair(.88,grip),1)
     assert.equal(sim.state.stretch,0)
     assert.equal(sim.state.squeeze,grip)
   }
   assert.equal(sim.count(),i)
 }
})
test('A fresh grip can pull again without reopening the fingers',()=>{
 const sim=session()
 sim.frames(pair(.34,0))
 sim.frames(pair(.46,.85))
 assert.equal(sim.count(),1)
 assert.equal(sim.state.stretch,0)
 sim.frames(pair(.67,.85))
 assert.ok(sim.state.stretch>.35)
 assert.equal(sim.state.squeeze,0)
 sim.frames(pair(.33,.85))
 assert.equal(sim.count(),2)
})
test('Hands dropping out of the camera should not register as a new grip',()=>{
 const sim=session()
 sim.frames(pair(.76,0))
 for(const y of [.76,.84,.94,.94,.99,.99]){
   sim.frames(pair(.76,y>.8?1:0).map(h=>({...h,center:{...h.center,y}})),1,50)
 }
 sim.frames([])
 assert.equal(sim.count(),0)
})
test('One weak sample while both hands are closed does not rearm the counter',()=>{
 const sim=session()
 sim.frames(pair(.75,0))
 sim.frames(pair(.86,.94))
 sim.frames(pair(.87,.03),1)
 sim.frames(pair(.86,.92))
 assert.equal(sim.count(),1)
 sim.frames(pair(.75,0))
 sim.frames(pair(.86,.97))
 assert.equal(sim.count(),2)
})

test('A brief rebound during a two-handed closure only makes one sound',()=>{
 const sim=session()
 sim.frames(pair(.74,0))
 sim.frames(pair(.86,.85),2,40)
 sim.frames(pair(.86,.04),2,40)
 sim.frames(pair(.87,.95),8,40)
 assert.equal(sim.count(),1)
 sim.frames(pair(.75,0))
 sim.frames(pair(.86,.95))
 assert.equal(sim.count(),2)
})
