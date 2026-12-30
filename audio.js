// Four 480 ms squishes followed by three 260 ms releases. The cuts are
// loudness-matched offline so each press is clear, even at low volume.
const bytes=fetch('./squish.wav?v=2').then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
let context,buffer,master,muted=false,pressIndex=0,releaseIndex=0
let lastPress=-Infinity,lastRub=-Infinity,version=0
const playing=new Set()
export function unlock(){
 if(!window.AudioContext)return
 if(!context){
  context=new AudioContext({latencyHint:'interactive'})
  master=context.createGain()
  master.gain.value=muted?0:1
  const limiter=context.createDynamicsCompressor()
  limiter.threshold.value=-4
  limiter.knee.value=4
  limiter.ratio.value=12
  limiter.attack.value=.002
  limiter.release.value=.08
  limiter.connect(master).connect(context.destination)
  buffer=bytes.then(data=>data&&context.decodeAudioData(data)).catch(()=>null)
  output=limiter
 }
 if(context.state==='suspended'||context.state==='interrupted')context.resume().catch(()=>{})
}
let output
function fade(voice,now){
 voice.gain.gain.cancelScheduledValues(now)
 voice.gain.gain.setTargetAtTime(0,now,.012)
 voice.node.stop(now+.07)
 playing.delete(voice)
}
export async function play(kind='press',volume=1){
 if(muted||!context)return
 const generation=version
 const now=performance.now()
 // Only throttle drag textures. A new squeeze always gets its own attack.
 if(kind==='rub'){
  if(now-lastRub<165||now-lastPress<125)return
  lastRub=now
 }
 if(kind==='press')lastPress=now
 const clip=await buffer
 if(!clip||muted||version!==generation)return
 const t=context.currentTime
 const release=kind==='release'
 const start=release?1.92+.26*(releaseIndex++%3):.48*(pressIndex++%4)
 const duration=release?.26:.48
 // Leave room for the onset when the user taps and releases in one frame.
 const when=release?Math.max(t,attackAt+.14):t
 if(kind==='press')attackAt=t
 for(const voice of playing){
  if(kind==='press'||kind===voice.kind)fade(voice,t)
 }
 const node=context.createBufferSource(),gain=context.createGain()
 node.buffer=clip
 const speed=(release?1.05:kind==='rub'?1.13:.94)+Math.random()*.08-.04
 node.playbackRate.value=speed
 gain.gain.value=(release?.72:kind==='rub'?.78:.86)*volume
 node.connect(gain).connect(output)
 const voice={node,gain,kind}
 playing.add(voice)
 node.onended=()=>{playing.delete(voice);node.disconnect();gain.disconnect()}
 node.start(when,start,duration)
}
let attackAt=-Infinity
export function soundToggle(button){
 muted=!muted
 version++
 if(!muted)unlock()
 if(master){
  master.gain.setTargetAtTime(muted?0:1,context.currentTime,.006)
  if(muted)for(const voice of playing)fade(voice,context.currentTime)
 }
 button.setAttribute('aria-pressed',String(!muted))
 button.querySelector('use').setAttribute('href',muted?'#mute':'#speaker')
 button.querySelector('span').textContent=muted?'Sound off':'Sound on'
 if(!muted)play('press',.68)
}
