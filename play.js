import {makeBun,clamp} from './model.js'
import {unlock,play,soundToggle} from './audio.js?v=2'
import {handControls} from './tracking.js?v=2'
const $=s=>document.querySelector(s)
const canvas=$('#toy'),stage=$('#stage'),shadow=$('.shadow'),hint=$('#hint')
const dialog=$('dialog'),status=$('#status')
let model
try{model=makeBun(canvas)}catch(e){
 status.hidden=false
 status.textContent='Open this site in a browser with WebGL 2 and hardware acceleration enabled.'
 throw e
}
let presses=new Map(),total=0,grip=0,gripTarget=0,stretch=0,stretchTarget=0
let frame=0,lastTime=0,power=0,bounce=0,lean=0
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
function notify(text){
 if(status.textContent===text)return
 status.textContent=text
 status.hidden=!text
}
function squish(){
 hint.style.opacity=0
 total++
 $('#counter span').textContent=total.toLocaleString()+(total===1?' squish':' squishes')
 if(!reduced)$('#counter svg').animate([{transform:'scale(1)'},{transform:'scale(1.5) rotate(-10deg)'},{transform:'scale(1)'}],{duration:310})
 play()
}
function contact(id,x,y,amount,width=8){
 let t=presses.get(id)
 if(!t||t.released){
   t={x,y,ox:x,oy:y,tx:x,ty:y,dx:0,dy:0,ax:0,ay:0,width,amount:0,born:performance.now(),released:0}
   presses.set(id,t)
 }
 t.target=amount;t.tx=x;t.ty=y
 wake()
 return t
}
function release(id){
 const t=presses.get(id)
 if(t&&!t.released){t.released=performance.now();wake()}
}
function wake(){
 if(!frame)frame=requestAnimationFrame(update)
}
function update(now){
 frame=0
 const dt=clamp((now-lastTime)/1000,1/160,1/20);lastTime=now
 let load=0,side=0,active=[]
 for(const [id,t] of presses){
   const elapsed=now-t.born
   // Preserve a short tap even when a full click falls between animation frames.
   const holding=!t.released||elapsed<112
   const target=holding?t.target*(.78+.22*clamp(elapsed/430)):0
   t.amount+=(target-t.amount)*(1-Math.exp(-dt*(holding?25:6.9)))
   if(!holding&&t.amount<.002){presses.delete(id);continue}
   for(let [key,to] of [['x','tx'],['y','ty'],['dx','ax'],['dy','ay']])t[key]+=(t[to]-t[key])*(1-Math.exp(-24*dt))
   load+=t.amount;side+=t.amount*t.dx
   active.push(t)
 }
 grip+=(gripTarget-grip)*(1-Math.exp(-dt*(gripTarget>grip?29:10)))
 stretch+=(stretchTarget-stretch)*(1-Math.exp(-dt*(stretchTarget>stretch?27:11)))
 const target=clamp(load*.9,0,1.23)
 // Integrate a damped spring with bounded substeps on slower devices.
 for(let i=0;i<4;i++){
   bounce+=((target-power)*530-bounce*(reduced?48:23))*dt/4
   power+=bounce*dt/4
 }
 lean+=(clamp(side,-.6,.6)*.18-lean)*(1-Math.exp(-dt*16))
 model.draw(active,power,grip,lean,stretch)
 shadow.style.transform='scale('+(1+power*.1-grip*.32+stretch*.85)+','+(1+power*.23+grip*.14)+')'
 shadow.style.opacity=clamp(.99-stretch*.75,.5,1)
 if(active.length||Math.abs(power)+Math.abs(bounce)+Math.abs(lean)>.001||
    Math.abs(grip-gripTarget)+Math.abs(stretch-stretchTarget)>.0008)wake()
}
function point(e){
 const b=stage.getBoundingClientRect()
 const x=2*(e.clientX-b.left)/b.width-1,y=1-2*(e.clientY-b.top)/b.height
 return {x,y,hit:x*x+y*y*1.12<1.016}
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
 const {x,y,hit}=point(e)
 if(!hit||e.button!==0)return
 e.preventDefault()
 canvas.setPointerCapture(e.pointerId)
 canvas.style.cursor='grabbing'
 unlock()
 squish()
 contact(e.pointerId,x,y,e.pointerType==='pen'?.55+.53*e.pressure:1,e.pointerType==='touch'?10:7.6)
}
canvas.onpointermove=e=>{
 const {x,y,hit}=point(e)
 let t=presses.get(e.pointerId)
 if(!t||t.released){
   canvas.style.cursor=hit?'grab':'default'
   return
 }
 const dx=x-t.ox,dy=y-t.oy,d=Math.hypot(dx,dy),factor=.52/(.55+d)
 t.ax=dx*factor;t.ay=dy*factor
 let tx=x-t.ax,ty=y-t.ay
 let limit=Math.max(1,Math.hypot(tx,ty)/.94)
 t.tx=tx/limit;t.ty=ty/limit
 if(e.pointerType==='pen')t.target=.55+.53*e.pressure
 t.travel=(t.travel||0)+Math.hypot(e.movementX||0,e.movementY||0)
 if(t.travel>stage.clientWidth*.32){t.travel=0;play('rub',.33)}
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
 if(presses.has(e.pointerId)&&!presses.get(e.pointerId).released){release(e.pointerId);play('release',.94)}
 canvas.style.cursor=point(e).hit?'grab':'default'
}
window.onkeydown=e=>{
 if(dialog.open||e.target.closest('button'))return
 if(e.code==='Space'||e.code==='Enter'){
   e.preventDefault()
   if(!e.repeat){unlock();squish();contact('key',.03,.12,1.08,6)}
 }
}
window.onkeyup=e=>{
 if(['Space','Enter'].includes(e.code)&&presses.has('key')){release('key');play('release')}
}
window.onblur=()=>{for(const id of presses.keys())release(id)}
$('#sound').onclick=e=>soundToggle(e.currentTarget)
$('#help').onclick=()=>dialog.showModal()
$('dialog button').onclick=()=>dialog.close()
dialog.onclick=e=>{
 if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}}
const full=$('#full')
full.hidden=!document.fullscreenEnabled
full.onclick=async()=>{try{
 if(document.fullscreenElement)await document.exitFullscreen()
 else await document.documentElement.requestFullscreen()
}catch{full.hidden=true}}
document.onfullscreenchange=()=>{
 full.setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen':'Enter fullscreen')
 full.querySelector('use').setAttribute('href',document.fullscreenElement?'#shrink':'#expand')
}
if(matchMedia('(pointer:coarse)').matches)$('#pointer span').textContent='Touch'
handControls({notify,unlock,squish,play,
 pressure(value,spread){
   if(gripTarget===value&&stretchTarget===spread)return
   gripTarget=value;stretchTarget=spread;wake()
 },
 hideHint(){hint.style.opacity=0}
})
new ResizeObserver(()=>{model.resize();wake()}).observe(stage)
model.resize();wake()
