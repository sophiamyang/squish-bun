import {clamp} from './model.js'
import {gestures,analyze} from './gestures.js?v=5'
export async function loadDetector(){
 const {HandLandmarker,FilesetResolver}=await import('./vision.js')
 const files=await FilesetResolver.forVisionTasks(new URL('./wasm',import.meta.url).href)
 return HandLandmarker.createFromOptions(files,{
   baseOptions:{modelAssetPath:new URL('./hand.task',import.meta.url).href,delegate:'CPU'},
   runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.42,minHandPresenceConfidence:.42,minTrackingConfidence:.42})
}
export function handControls({notify,unlock,squish,play,pressure,hideHint}){
 const video=document.querySelector('video'),camera=document.querySelector('#camera'),pointer=document.querySelector('#pointer')
 const preview=document.querySelector('#selfie')
 let drag
 function place(x,y){
   const maxX=window.innerWidth-preview.offsetWidth-8
   const maxY=window.innerHeight-preview.offsetHeight-8
   preview.style.left=clamp(x,8,maxX)+'px'
   preview.style.top=clamp(y,8,maxY)+'px'
   preview.style.right='auto'
   preview.style.bottom='auto'
 }
 preview.onpointerdown=e=>{
   e.preventDefault()
   const r=preview.getBoundingClientRect()
   drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top}
   preview.setPointerCapture(e.pointerId)
 }
 preview.onpointermove=e=>{
   if(drag?.id===e.pointerId)place(e.clientX-drag.x,e.clientY-drag.y)
 }
 preview.onlostpointercapture=()=>drag=null
 window.addEventListener('resize',()=>preview.removeAttribute('style'))
 const marks=Array.from({length:10},()=>{const m=document.createElement('i');m.hidden=true;document.querySelector('#tips').append(m);return m})
 let token=0,running=false,stream,detector,animation,timer,lastVideo=-1,previous=0
 let seenAt=0,pairedAt=0
 function buttons(active){
   running=active
   camera.setAttribute('aria-pressed',active)
   pointer.setAttribute('aria-pressed',!active)
 }
 const controls=gestures({squish,play,pressure,notify})
 function processHands({landmarks:hands,worldLandmarks}){
   const now=performance.now()
   // Hold through a few missed detections instead of flickering between modes.
   if(!hands.length&&now-seenAt<135)return
   if(hands.length===1&&now-pairedAt<145)return
   if(hands.length)seenAt=now
   if(hands.length===2)pairedAt=now
   const data=hands.map((h,i)=>analyze(h,video.videoWidth/video.videoHeight,worldLandmarks?.[i])).sort((a,b)=>a.center.x-b.center.x)
   const squeeze=controls.step(data,now)
   for(let i=0;i<10;i++){
     const h=data[Math.floor(i/5)],mark=marks[i],pt=h?.fingers[i%5]
     if(!pt){mark.hidden=true;continue}
     const {x,y}=pt,r=Math.hypot(x,y*1.07)
     mark.hidden=Math.abs(x)>1.63||Math.abs(y)>1.43
     mark.style.left=(50+50*x)+'%';mark.style.top=(50-50*y)+'%'
     mark.style.opacity=r<1?1:.58
     mark.classList.toggle('pressing',squeeze>.2)
   }
 }
 function stop(message=''){
   ++token;buttons(false);cancelAnimationFrame(animation)
   stream?.getTracks().forEach(t=>t.stop());stream=null
   video.srcObject=null;preview.hidden=true
   marks.forEach(m=>m.hidden=true)
   seenAt=pairedAt=lastVideo=0
   controls.reset()
   clearTimeout(timer);notify(message)
   if(message)timer=setTimeout(()=>notify(''),6500)
 }
 function loop(now){
   if(!running)return
   if(now-previous>29&&video.readyState>=2&&video.currentTime!==lastVideo){
     previous=now;lastVideo=video.currentTime
     try{processHands(detector.detectForVideo(video,now))}
     catch{stop('Tracking stopped. Try again or use the pointer.');return}
   }
   animation=requestAnimationFrame(loop)
 }
 camera.onclick=async()=>{
   if(running){stop();return}
   const current=++token
   clearTimeout(timer);unlock();buttons(true)
   notify('Allow camera access to use your hands')
   try{
     if(!navigator.mediaDevices?.getUserMedia){stop('Camera unavailable here. Open the site in your browser.');return}
     const source=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false})
     if(token!==current){source.getTracks().forEach(t=>t.stop());return}
     stream=source
     source.getVideoTracks()[0].onended=()=>{if(current===token)stop('Camera disconnected')}
     video.srcObject=source
     notify('Loading hand tracking…')
     await video.play()
     if(current!==token)return
     preview.hidden=false
     hideHint()
     if(!detector){
       const model=await loadDetector()
       if(current!==token){model.close();return}
       detector=model
     }
     notify('Show your hand to the camera')
     animation=requestAnimationFrame(loop)
   }catch(error){
     if(current!==token)return
     stop(error.name==='NotAllowedError'?'Camera blocked. Allow access in your browser to try again.':stream?'Couldn’t load tracking. Try again in your browser.':'Camera unavailable. Check your camera and try again.')
   }
 }
 pointer.onclick=()=>stop()
 window.addEventListener('pagehide',()=>stop())
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)stop()})
}
