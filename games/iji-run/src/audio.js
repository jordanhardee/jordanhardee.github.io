(() => {
'use strict'
let ctx, track, muted=false, hidden=false, active=false, fallback=false, timer, beat=0
let song='relay'
const sounds={
  jump:[235,750,.14],step:[115,46,.045,.022],land:[150,45,.085,.05],
  fire:[850,140,.08,.045],pickup:[800,1580,.13],power:[350,1450,.3],
  checkpoint:[440,880,.4],hurt:[245,50,.26],boom:[116,32,.15],fall:[460,42,.45],bump:[185,90,.08],
  fracture:[355,62,.37,.16],wave:[112,32,.48,.2],strike:[1530,65,.31,.13],
  dash:[480,88,.18,.086],lock:[960,970,.11,.047],reflect:[480,1780,.25,.14],
  pulse:[186,38,.33,.15],scatter:[275,61,.13,.125],
  tommy:[370,52,.065,.055]
}
function playTone(from,to,duration,volume=.075,type='triangle',delay=0){
  if(!ctx || hidden || muted || volume<=0) return
  const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime+delay
  osc.type=type
  osc.frequency.setValueAtTime(from,t)
  osc.frequency.exponentialRampToValueAtTime(to,t+duration)
  gain.gain.setValueAtTime(.0001,t)
  gain.gain.linearRampToValueAtTime(volume,t+.006)
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t+duration)
}
// Local PCM clips use the same playback API as the MP3 soundtrack.
// Keep independent voices for overlapping shots, impacts and footsteps.
const clips=new Set(
  'boom bump check checkpoint dash enemy equip fall fire fracture gameover heal hurt jump land lift link lock nano perfect pickup ping power pulse reflect rescue respawn scatter shard1 shard2 shard3 shard4 shard5 shieldbreak siren step stomp strike switch tommy train unlock upgrade vent wave win'.split(' ')
)
const voices=new Map()
const bursts=new Map()
const unavailableBursts=new Set()
let burstName=''
function continuous(name){
  if(hidden || muted || !mix.effects || typeof Audio==='undefined' || unavailableBursts.has(name)) name=''
  if(name===burstName) return
  bursts.get(burstName)?.pause()
  burstName=name
  if(!name) return
  let stream=bursts.get(name)
  const failed=error=>{
    if(error?.name==='AbortError') return
    unavailableBursts.add(name)
    if(burstName===name) continuous('')
  }
  try{
    if(!stream){
      stream=new Audio('./assets/continuous/'+name+'.wav')
      stream.loop=true
      stream.onerror=()=>failed()
      bursts.set(name,stream)
    }
    stream.volume=gainFor(name)
    stream.currentTime=0
    stream.play().catch(failed)
  } catch(error){failed(error)}
}
const mix={music:35,effects:80}
try{
  const stored=JSON.parse(localStorage.getItem('iii-run.mix'))
  for(const k of ['music','effects']) if(Number.isFinite(stored?.[k])) mix[k]=Math.min(100,Math.max(0,stored[k]))
}catch{}
const trim={step:.32,land:.62,tommy:.49,fire:.72,pulse:.81,scatter:.75,boom:.78,vent:.55,ping:.56}
const gainFor=name=>(trim[name]??1)*mix.effects/100
function setLevel(key,value){
  if(!Object.hasOwn(mix,key) || !Number.isFinite(value)) return
  mix[key]=Math.max(0,Math.min(100,value))
  if(track) track.volume=.6*mix.music/100
  for(const [name,pool] of voices) for(const audio of pool) audio.volume=gainFor(name)
  for(const [name,stream] of bursts) stream.volume=gainFor(name)
  if(!mix.effects) continuous('')
  try{localStorage.setItem('iii-run.mix',JSON.stringify(mix))}catch{}
}
function voice(name){
  const pool=voices.get(name)||[]
  voices.set(name,pool)
  let player=pool.find(a=>a.paused || a.ended)
  if(!player){
    if(pool.length===4){
      player=pool.shift()
      player.pause()
    } else {
      player=new Audio('./assets/sfx/'+name+'.wav')
      player.volume=gainFor(name)
    }
    pool.push(player)
  }
  return player
}
function play(name){
  if(hidden || muted || !mix.effects || name===burstName) return
  if(!clips.has(name) || typeof Audio==='undefined') return synth(name)
  const audio=voice(name)
  try{
    audio.currentTime=0
    audio.play().catch(error=>{
      // A deliberate pause or voice reuse should not trigger a second sound.
      if(error.name!=='AbortError' && !muted) synth(name)
    })
  }catch{ synth(name) }
}
function synth(name){
  const tone=(from,to,duration,volume=.075,...args)=>playTone(from,to,duration,volume*mix.effects/80,...args)
  if(name.startsWith('shard')){
    const n=[392,494,587,740,784][Number(name.at(-1))-1]
    return tone(n,n,.2,.14)
  }
  if(name==='check'){
    tone(235,750,.2,.18)
    tone(850,140,.14,.18,'triangle',.43)
    tone(210,45,.31,.22,'triangle',.86)
    return
  }
  if(name==='siren'){
    for(const delay of [0,.27,.54,.74]) tone(520+delay*400,740+delay*450,.14,.075,'triangle',delay)
  } else if(name==='train'){
    for(const f of [196,247,294]) tone(f,f*.94,1.9,.08,'triangle')
  } else if(name==='win') [523,659,784,1046].forEach((n,i)=>tone(n,n,.45,.12,'triangle',i*.12))
  else if(name==='stomp'){
    tone(660,140,.13,.16)
    tone(330,880,.12,.1,'triangle',.09)
  } else if(name==='gameover'){
    [392,330,294,220,196,131].forEach((n,i)=>tone(n,n*.96,i===5 ? .85 : .34,.15,'triangle',i*.18))
  }
  else if(sounds[name]) tone(...sounds[name])
  else tone(500,750,.13)
}
// An original synth loop keeps checkouts playable without the local soundtrack.
function pulse(){
  const root=[110,87.31,130.81,98][Math.floor(beat/8)%4]
  const n=root*[2,3,4,3,6,4,3,4][beat%8]
  const vol=mix.music/35
  playTone(n,n,.21,.032*vol)
  if(beat%2===0) playTone(root,root,.32,.065*vol,'sine')
  if(beat%4===0) playTone(145,44,.14,.08*vol,'sine')
  beat++
}
function music(on){
  active=on
  clearInterval(timer)
  if(!track || !on || hidden || muted) { track?.pause(); return }
  if(fallback) timer=setInterval(pulse,150)
  else {
    const player=track
    player.play().catch(()=>{
      if(player===track && player.error && !fallback){ fallback=true; music(active) }
    })
  }
}
function loadTrack(){
  if(track) {
    track.onerror=null
    track.pause()
  }
  fallback=false
  track=new Audio('./assets/'+song+'.mp3')
  track.loop=!['ending','gameover','lightstroke','darkstroke','doom'].includes(song)
  track.volume=.6*mix.music/100
  track.onerror=()=>{ fallback=true; music(active) }
}
function select(name){
  if(name===song) return
  song=name
  if(track) { loadTrack(); music(active) }
}
function unlock(on){
  if(typeof Audio==='undefined') return
  if(!track) loadTrack()
  if(!ctx || ctx.state==='closed'){
    const Engine=window.AudioContext || window.webkitAudioContext
    if(Engine) try { ctx=new Engine() } catch { ctx=null }
  }
  if(ctx && (ctx.state==='suspended' || ctx.state==='interrupted')){
    ctx.resume().catch(()=>{})
  }
  if(on && (!active || track.paused && !fallback)) music(true)
}
function toggle(on){
  muted=!muted
  if(muted){
    continuous('')
    for(const pool of voices.values()) for(const audio of pool) audio.pause()
  } else unlock(on)
  music(on)
  return muted
}
function setHidden(value){
  hidden=value
  if(hidden){
    continuous('')
    for(const pool of voices.values()) for(const audio of pool) audio.pause()
  }
  music(active)
}
globalThis.IIIRun.sound={setHidden,play,music,unlock,toggle,select,mix,setLevel,continuous}
})()
