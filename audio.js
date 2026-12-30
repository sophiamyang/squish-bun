// Individual foley cuts from the original take, with playback speed tied to pressure.
const presses=[[.294,.36,1.25],[1.965,.39,1],[3.355,.39,.95],[4.46,.366,1.45]]
const releases=[[1.365,.215,3.7],[2.78,.212,6],[5.16,.39,4]]
const bytes=fetch('./squish.wav').then(r=>r.arrayBuffer()).catch(()=>null)
let context,buffer,master,muted=false,pressIndex=0,releaseIndex=0,last=-1000
export function unlock(){
 if(!window.AudioContext)return
 if(!context){
  context=new AudioContext()
  master=context.createGain()
  master.connect(context.destination)
  buffer=bytes.then(data=>data&&context.decodeAudioData(data)).catch(()=>null)
 }
 if(context.state==='suspended')context.resume().catch(()=>{})
}
export async function play(kind='press',volume=1){
 if(muted||!context)return
 const now=performance.now()
 if(kind!=='release'&&now-last<98)return
 if(kind!=='release')last=now
 const clip=await buffer
 if(!clip||muted)return
 const bank=kind==='release'?releases:presses
 const [start,duration,level]=bank[(kind==="release"?releaseIndex++:pressIndex++)%bank.length]
 const node=context.createBufferSource(),gain=context.createGain()
 node.buffer=clip
 const speed=(kind==='release'?.95:kind==='rub'?.82:.65)+Math.random()*.14-.07*volume
 node.playbackRate.value=speed
 const t=context.currentTime,end=t+duration/speed
 gain.gain.setValueAtTime(0,t)
 gain.gain.linearRampToValueAtTime(level*volume,t+.007)
 gain.gain.setValueAtTime(level*volume,end-.05)
 gain.gain.linearRampToValueAtTime(0,end)
 node.connect(gain).connect(master)
 node.start(t,start,duration)
}
export function soundToggle(button){
 muted=!muted
 if(!muted)unlock()
 if(master)master.gain.value=muted?0:1
 button.setAttribute('aria-pressed',String(!muted))
 button.querySelector('use').setAttribute('href',muted?'#mute':'#speaker')
 button.querySelector('span').textContent=muted?'Sound off':'Sound on'
 if(!muted)play('press',.68)
}
