(() => {
'use strict'
const {circuit,route,stages:levels,displayOrder,nextIndex,expressIndex,expressHint,enter,step,toggleTommy,draw,sound,scenes,radio,themes,musicCredits,defaults,keyName,read,save,snapshot,checkpoint,
  interaction,activate,switchGun,upgrades,spend}=globalThis.IIIRun
const get=selector=>document.querySelector(selector)
const ctx=get('canvas').getContext('2d')
const held=new Set()
let index=0,world=enter(0),panel='',jump=false,dash=false,scene=0,capture='',back='title',board
let keys={...defaults,...read('keys')}
if(keys.Dash && Object.values(keys).filter(k=>k===keys.Dash).length>1){
  keys.Dash=['KeyV','KeyB','KeyL','KeyN','KeyI','KeyO','KeyY','KeyT'].find(k=>!Object.values(keys).includes(k))
}
let segment
let practice=false, entry=snapshot(world,0)
const posters=read('posters')||{}
let records=read('records')||{}
const clock=t=>t.toFixed(2)+'s'
function restart(){
  // A game over starts a fresh set of attempts from the sector entrance.
  // Ordinary restarts keep the exact entry inventory and life count.
  const data=world.over?{...entry,lives:3,hp:2+entry.stats.Health,armor:100,small:false}:entry
  start(index,false,false,data)
}
const finished=()=>world.over || world.won
const free=()=>!panel && !finished() && !world.death && !world.departure
const name=l=>l.chapter+'  /  '+l.name
function write(selector,text){
  const el=get(selector)
  if(el.textContent!==text) el.textContent=text
}
function stageInfo(){
  const l=world.level
  write('#stage',name(l).toUpperCase())
  write('#location',name(l)+(practice?' · Practice':''))
  write('#admin',world.god?'G · GOD ON':'G · Admin')
  const strip=get('#strip')
  strip.replaceChildren()
  for(const i of displayOrder){
    const level=levels[i]
    const node=document.createElement('span')
    node.textContent=level.number
    node.title=level.name
    node.className=i===index?'current':i===expressIndex?'optional':''
    if(i===index) segment=node
    strip.append(node)
  }
  const footer=get('#keys')
  footer.replaceChildren()
  for(const [action,key] of Object.entries({...keys,Pause:'KeyP'})){
    const span=document.createElement('span')
    span.textContent=keyName(key)+' · '+action
    footer.append(span)
  }
  document.title='IJI Run · '+name(l)
}
function start(i,carry=false,story=false,data=null){
  const god=world.god
  index=i
  world=enter(i,carry?world:null)
  world.god=god
  if(data) Object.assign(world,snapshot(data,i))
  if(i===expressIndex && carry && !practice && !god) checkpoint(world,i)
  entry=snapshot(world,i)
  stageInfo()
  const opening=({0:0,3:3,5:5,6:7})[i]??null
  if(story && opening!==null){scene=opening;menu('scene')}
  else menu('')
  sound.unlock(true)
}
function choice(label,action){
  const b=document.createElement('button')
  b.textContent=label
  b.onclick=action
  get('#choices').append(b)
}
function openControls(){
  back=panel
  menu('controls')
}
let musicPage=0, audition='mainmenu', playTrack=''
const sectorTrack=()=>world.boss?.shutdown?'doom':world.rangeArmed?'asha':world.level.track
function music(){
  const sceneTracks=['calm','calm','secintro','sad','sad',world.rescued===3?'lightstroke':'darkstroke','ending','calm']
  const special={title:'mainmenu',scene:sceneTracks[scene],end:world.over?'gameover':'clear',soundtrack:audition}
  const track=special[panel] || sectorTrack()
  const on=!panel || ['scene','title','end','soundtrack'].includes(panel)
  sound.music(false)
  sound.select(track)
  if(on) sound.music(true)
  playTrack=track
  write('#song','“'+themes[track]+'” · '+(musicCredits[track] || 'Chris Geehan & Dan Byrne McCullough'))
}
function menu(mode){
  held.clear()
  jump=false
  dash=false
  capture=''
  panel=mode
  sound.continuous('')
  if(!mode) sound.unlock(true)
  music()
  const overlay=get('#overlay')
  overlay.hidden=!mode
  overlay.setAttribute('data-mode',mode)
  overlay.removeAttribute('data-art')
  get('#pause').disabled=finished() || panel==='title'
  get('#pause').textContent=panel?'▶':'Ⅱ'
  get('#pause').setAttribute('aria-label',panel?'Resume':'Pause')
  if(!mode) return
  get('#choices').replaceChildren()
  let title='Paused',detail=name(world.level),label='Resume'
  if(mode==='title'){
    overlay.setAttribute('data-art','city')
    title='IJI RUN'
    detail='CHANNEL 37'
    label='New game'
    const data=read('sector')
    if(data && levels[data.index]) choice('Continue · '+levels[data.index].name,()=>{
      world.god=false
      practice=false
      start(data.index,false,true,data)
    })
    choice('Configure controls',openControls)
    choice('Stage select',admin)
    choice('Sound test',()=>{
      musicPage=0
      audition='mainmenu'
      sound.unlock(false)
      menu('soundtrack')
    })
  } else if(mode==='soundtrack'){
    title='Sound test'
    const tracks=Object.keys(themes)
    detail='Playing '+themes[audition]+' · Page '+(musicPage+1)+' of 4'
    tracks.slice(musicPage*5,musicPage*5+5).forEach(track=>choice(themes[track],()=>{
      audition=track
      sound.unlock(false)
      menu('soundtrack')
    }))
    choice('Previous page',()=>{musicPage=(musicPage+3)%4;menu('soundtrack')})
    choice('Next page',()=>{musicPage=(musicPage+1)%4;menu('soundtrack')})
    label='Main menu'
  } else if(mode==='scene'){
    const [art,speaker,line]=scenes[scene]
    overlay.setAttribute('data-art',art)
    title=speaker
    detail=line
    if(scene===6){
      title=world.peace?'Iji · Silent orbit':'Iji · Open channel'
      if(world.rescued<3) detail='The transmitter goes quiet. The train is still calling. Dan marks the refuge on my map. We have to go back.'
      else if(!world.peace) detail='The core goes dark. For a moment I think we lost them. Then thirty-six voices answer at once. “You forgot to count yourself.”'
    }
    label=[0,1,3].includes(scene)?'Next ›':scene===6?'Results':'Enter '+world.level.name
  } else if(mode==='pause'){
    detail='Five shards give a shield or rapid fire. Find them all for an extra life.'
    choice('Test sound effects',()=>{
      if(!sound.mix.effects){write('#brief','Raise Effects above zero to hear the test.');return}
      if(get('#sound').textContent==='×') get('#sound').onclick()
      sound.unlock(false)
      sound.play('check')
      write('#brief','Sound check · Jump → Shot → Explosion')
    })
    choice('Configure controls',openControls)
    if(world.ship) choice('Leave train · Komato Foundry',()=>{
      // Leaving a bonus attempt restores the run as it was before boarding.
      if(!practice && !world.god) checkpoint(entry,4)
      start(4,false,false,entry)
    })
    choice('Main menu',()=>menu('title'))
  } else if(mode==='controls'){
    title='Controls'
    detail='Pick an action, then press a letter or Space. Esc cancels.'
    for(const [action,binding] of Object.entries(keys)){
      choice(action+' · '+keyName(binding),()=>{
        capture=action
        write('#brief','Press a new key for '+action)
      })
    }
    choice('Restore defaults',()=>{keys={...defaults};save('keys',keys);stageInfo();menu('controls')})
    label='Back'
  } else if(mode==='station'){
    title='Cyborg station'
    detail=world.points+' points available · 2 blue Nano per point'
    for(const [key,description] of Object.entries(upgrades)){
      choice(key+' '+world.stats[key]+'/3 · '+description,()=>{
        if(spend(world,key)){sound.play('upgrade');menu('station')}
        else write('#brief',world.stats[key]===3?'Already at maximum.':'Collect more blue Nano.')
      })
    }
  } else if(mode==='crack'){
    title='Route the signal'
    board=circuit(false,world.stats.Crack)
    detail='Arrow keys or tap one step at a time. Link ◆ before ◎.'
    board.cells.forEach((cell,i)=>choice('',()=>moveSignal(i)))
    paintBoard()
    label='Disconnect'
  } else if(mode==='admin'){
    title='Stage select'
    detail='Practice runs leave your campaign save untouched.'
    choice('God mode · '+(world.god?'ON':'OFF'),()=>{
      world.god=!world.god
      if(world.god && back!=='title') practice=true
      stageInfo()
      menu('admin')
    })
    displayOrder.forEach(i=>{
      const level=levels[i]
      const poster=posters[i] && level.poster?' · ★ '+level.poster[2]:''
      const best=records[i]?' · '+clock(records[i]):''
      choice(name(level)+poster+best,()=>{
        practice=true
        start(i)
      })
    })
    label='Back'
  } else if(mode==='tunnel'){
    title='Freight tunnel'
    detail='Express lift · skipping the refuge changes the ending.'
    for(const i of [3,4,7,5]) choice(name(levels[i]),()=>start(i,true,true))
    label='Back to the conduits'
  } else if(mode==='log'){
    title='Log · '+world.level.name
    detail=world.level.log
  } else if(mode==='end'){
    const next=levels[nextIndex(index)]
    title=world.over?'Game over':next?'Sector clear':'All clear'
    const results=[world.score+' pts',world.collected.size+'/'+world.level.shards.length+' shards']
    if(world.linked) results.push('Skybridge online')
    if(world.trainer?.done) results.push('Shot reflected')
    if(world.cooled) results.push('Foundry cooled')
    if(world.level.poster) results.push(world.poster?'★ '+world.level.poster[2]:'Poster missed')
    if(world.level.shelters || world.level.boss) results.push(world.rescued+'/3 shelters')
    if(world.rangeCleared) results.push('Reflection test passed')
    if(world.level.relays) results.push(world.linkedRelays.size+'/2 relays powered')
    if(world.ship) results.push(world.ship.disabled+'/3 trackers')
    if(world.won && world.level.boss) results.push(world.peace?'Guardian in standby':'Guardian destroyed')
    detail=results.join(' · ')
    if(world.won){
      if(next && world.collected.size<world.level.shards.length && index===0) detail+=' · Collect all shards for an extra life'
      if(world.collected.size===world.level.shards.length) detail+=' · Perfect collection'
      if(index===3) choice('Bonus · Board the Night Express',()=>start(expressIndex,true,true))
      if(index===expressIndex) title='Train cloaked'
      detail+=' · '+clock(world.time)+(practice?' · Practice':world.firstClear?' · First clear':world.improved?' · New best!':records[index]?' · Best '+clock(records[index]):'')
    } else {
      choice('Main menu',()=>menu('title'))
      detail+=' · Retry with full health and three reserves'
    }
    label=world.over?'Retry sector':next?'Next · '+name(next):'Main menu'
  }
  write('strong',title)
  write('#brief',detail)
  write('#resume',label)
}
function paintBoard(){
  const tiles=get('#choices').children
  board.cells.forEach((cell,i)=>{
    const tile=tiles[i]
    const state=i===board.pos?'runner':board.contacts.has(i)?'contact':
      cell==='E'?'exit':cell==='#'?'wall':'123'.includes(cell)?'gate':
      board.path.has(i)?'trail':cell==='+'?'shortcut':'wire'
    tile.className=state
    tile.textContent={runner:'●',contact:'◆',exit:'◎',wall:'',gate:cell,trail:'•',shortcut:'+',wire:'·'}[state]
    tile.title=state==='gate'?'Requires Crack '+cell:state
    tile.disabled=state==='wall' || state==='gate'
  })
}
function moveSignal(next){
  const result=route(board,next)
  if(result==='complete'){
    activate(world,'crack')
    sound.play('unlock')
    menu('')
    return
  }
  if(result==='blocked' || result==='locked') sound.play('bump')
  if(result==='contact') sound.play('pickup')
  if(result==='step') sound.play('link')
  paintBoard()
  write('#brief',board.contacts.size?'Link ◆ · '+board.contacts.size+' left · Numbers require Crack rank':'Connected · Move to ◎')
}
function closeScene(){menu(scene===6?'end':'')}
function resume(){
  if(panel==='title'){world.god=false;practice=false;start(0,false,true)}
  else if(panel==='soundtrack') menu('title')
  else if(panel==='controls' || panel==='admin') menu(back)
  else if(panel==='scene'){
    if([0,1,3].includes(scene)){scene++;menu('scene')}
    else closeScene()
  } else if(panel==='end'){
    if(world.over) restart()
    else if(world.won && levels[nextIndex(index)]) start(nextIndex(index),true,true)
    else menu('title')
  } else menu('')
}
function pause(){
  if(panel==='scene') closeScene()
  else if(panel && panel!=='title' && panel!=='end') resume()
  else if(!panel) menu('pause')
}
function admin(){
  if(panel==='admin') return resume()
  if(panel!=='controls') back=panel
  menu('admin')
}
function nearby(){return free() && world.ground?interaction(world):undefined}
function use(){
  const action=nearby()?.action
  if(['lift','rescue','relay','breaker','range'].includes(action)){
    activate(world,action)
    if(action!=='lift') sound.play(action==='rescue'?'rescue':'unlock')
  } else if(action) menu(action)
}
get('#admin').onclick=admin
get('#pause').onclick=pause
get('#home').onclick=()=>{if(!panel) menu('pause');else if(panel!=='title') menu('title')}
get('#reset').onclick=restart
get('#resume').onclick=resume
get('#skip').onclick=closeScene
get('#use').onclick=use
get('#sound').onclick=()=>{
  const muted=sound.toggle(!panel || ['title','scene','soundtrack','end'].includes(panel))
  write('#sound',muted?'×':'♫')
  get('#sound').setAttribute('aria-label',muted?'Enable sound':'Mute sound')
}
get('#tommy').onclick=()=>{
  if(free()) toggleTommy(world)
  syncFireSound()
}
for(const channel of ['music','effects']){
  const slider=get('#'+channel)
  const value='#'+channel+'Value'
  slider.value=sound.mix[channel]
  write(value,slider.value+'%')
  slider.oninput=()=>{
    sound.setLevel(channel,Number(slider.value))
    write(value,slider.value+'%')
  }
  slider.onchange=()=>{
    if(channel==='effects') sound.play('pickup')
  }
}
function changeWeapon(){
  if(!free()) return
  if(world.weapons.length===1){
    globalThis.IIIRun.tell(world,'Find another weapon to switch')
    return
  }
  switchGun(world)
  sound.play('switch')
}
get('#weapon').onclick=changeWeapon
function press(action){
  if(!free()) return
  sound.unlock(true)
  if(action==='Use') use()
  else if(action==='Weapon') changeWeapon()
  else if(action==='Auto') toggleTommy(world)
  else if(action==='Jump'){jump=true;held.add('Jump')}
  else if(action==='Dash') dash=true
  else held.add(action)
  syncFireSound()
}
const arrows={ArrowLeft:'Left',ArrowRight:'Right',ArrowUp:'Jump',ArrowDown:'Use'}
const actionFor=code=>arrows[code] || Object.keys(keys).find(k=>keys[k]===code)
window.addEventListener('keydown',e=>{
  if(e.ctrlKey || e.altKey || e.metaKey) return
  const k=e.code
  if(e.target?.type==='range' && arrows[k]) return
  if(arrows[k] || k==='Space') e.preventDefault()
  if(e.repeat) return
  if(capture){
    if(k==='Escape') return menu('controls')
    if(!/^(Key[A-Z]|Space)$/.test(k) || ['KeyG','KeyM','KeyP','KeyR'].includes(k)){
      write('#brief','Use Space or a letter other than G, M, P or R.')
      return
    }
    const other=actionFor(k)
    if(other) keys[other]=keys[capture]
    keys[capture]=k
    save('keys',keys)
    stageInfo()
    return menu('controls')
  }
  if(panel==='crack' && arrows[k]){
    const delta={ArrowLeft:-1,ArrowUp:-board.width,ArrowDown:board.width,ArrowRight:1}
    return moveSignal(board.pos+delta[k])
  }
  if(k==='KeyG') admin()
  else if(k==='KeyM') get('#sound').onclick()
  else if(k==='KeyP' || k==='Escape') pause()
  else if(k==='KeyR' && (!panel || panel==='end' && world.over)) restart()
  else if((k==='Enter'||k==='Space') && panel && (k==='Space'||e.target?.tagName!=='BUTTON')) resume()
  else if(actionFor(k)) press(actionFor(k))
})
window.addEventListener('keyup',e=>{
  const action=actionFor(e.code)
  held.delete(action)
  if(action==='Fire') syncFireSound()
})
window.addEventListener('blur',()=>{if(!panel) menu('pause')})
window.addEventListener('iji:visibility',event=>{
  if(event.detail && !panel) menu('pause')
  sound.setHidden(event.detail)
})
for(const button of document.querySelectorAll('[data-key]')){
  const action=arrows[button.dataset.key] || (button.dataset.key==='Space'?'Jump':button.dataset.key==='Dash'?'Dash':'Fire')
  button.onpointerdown=e=>{
    button.setPointerCapture(e.pointerId)
    press(action)
  }
  button.onlostpointercapture=()=>{
    held.delete(action)
    if(action==='Fire') syncFireSound()
  }
}
stageInfo()
menu('title')
function hud(){
  const progress=(world.x-world.level.spawn[0])/(world.level.finish-world.level.spawn[0])
  segment.style?.setProperty('--progress',Math.round(100*Math.max(0,Math.min(1,progress)))+'%')
  const target=nearby()
  const prompt=get('#use')
  prompt.hidden=!target
  if(target){
    const labels={lift:'Start lift',station:'Cyborg upgrades',crack:'Crack shutter',
      rescue:'Open shelter',log:'Read log',tunnel:'Enter grate',relay:'Power relay',breaker:'Switch off breaker',range:'Start reflection test'}
    write('#use',(target.action==='tunnel'?'↓':keyName(keys.Use))+' · '+labels[target.action])
    const screenX=(target.x-world.camera)/480*100
    const screenY=(target.y+(world.headroom||0)-58)/270*100
    prompt.style?.setProperty('--prompt-x',Math.max(22,Math.min(78,screenX))+'%')
    prompt.style?.setProperty('--prompt-y',Math.max(4,screenY)+'%')
  }
  const gun=get('#tommy')
  gun.hidden=!world.tommy || !free()
  if(!gun.hidden){
    write('#tommy','Tommy gun · '+keyName(keys.Auto)+(world.auto?' to stop':' to start'))
    gun.setAttribute('aria-pressed',String(world.auto))
  }
  const life=world.lives===0?'LAST LIFE · 0':'LIVES × '+world.lives
  write('#status',(world.god?'GOD MODE':life)+(world.shield?'  SHIELD':'')+
    (world.rapid?'  RAPID '+Math.ceil(world.rapid):''))
  write('#health','HP '+ '♥'.repeat(Math.max(0,world.hp))+'♡'.repeat(2+world.stats.Health-Math.max(0,world.hp)))
  write('#armor','ARM '+world.armor+'%')
  write('#boost',world.recharge?'DASH '+world.recharge.toFixed(1):'DASH ◆')
  write('#weapon',keyName(keys.Weapon)+' · '+(world.auto?'TOMMY':world.weapon.toUpperCase()))
  const labGoal=world.trainer && world.x>224?(world.x<833?'Ride the second lift past the test rig.':'Reach the green doors →'):''
  const relayGoal=world.level.relays
    ?world.linkedRelays.size===world.level.relays.length?'Shuttle powered · Reach the doors →':world.linkedRelays.size+'/2 relays · '+(world.linkedRelays.has(0)?'Take the lift or climb to the upper relay':'Find the lower relay')
    :''
  const goal=(world.rangeArmed?'Weapons test · Reflect the marked shot':'') || globalThis.IIIRun.phaseHint(world) || relayGoal || labGoal || (world.cooled?'Vents offline · Reach the green doors →':'') || (world.ship?expressHint(world):world.level.shelters ? (world.saved.size===3?'All aboard · Reach the doors →':
    world.saved.size+'/3 shelters · Open all three') : world.level.goal)
  const shelter=world.level.shelters?.find((_,i)=>!world.saved.has(i))
  const hint=shelter ? ' · Next '+(Math.abs(shelter[0]-world.x)<26?'':shelter[0]<world.x?'←':'→')+
    (shelter[1]<world.y-20?'↑':shelter[1]>world.y+20?'↓':'') : ''
  write('#goal',world.ship?.lock || world.ship?.tracking || world.boss?.charging ? goal : world.departure?'Channel 37 · Train outbound':world.noticeTime?world.notice:goal+hint)
  const hintText=world.level.theme==='intercept'?'High catwalks bypass the heavy guns. Reflections pierce closed armor.':world.ship?'Cloak the train for a shield and 1,000 bonus points.':world.cooled?'Cooling online. Blue vents are safe.':index>=4?'Dash through a shot to send it back.':'Tap jump to hop. Hold to reach higher ledges.'
  write('#tip','Nano '+world.nano+' · '+world.points+' upgrade points · '+hintText)
  let line=radio(world)
  if(world.ground && world.catches.some(p=>p.y===world.y && world.x>=p.left && world.x<=p.right)) line='DAN  /  Hold '+keyName(keys.Jump)+' and move right to climb out.'
  else if(index===0 && world.x>0 && world.x<115 && world.y>164)
    line=world.blocks[0].used?'DAN  /  That shield takes one hit.':'DAN  /  Move with ← →. Jump ('+keyName(keys.Jump)+') under the gold block.'
  else if(index===0 && world.x>=115 && world.x<300){
    if(world.y<=135) line='DAN  /  Land on the blue relay to power the bridge.'
    else if(world.x<198) line='DAN  /  Hold '+keyName(keys.Jump)+' and follow the green arc.'
    else line='DAN  /  Stomp the red drones or hold '+keyName(keys.Fire)+' to shoot.'
  }
  const lift=world.lifts.find(f=>Math.abs(world.x-f.x)<=30 && world.ground && world.y===f.y)
  if(lift) line=lift.progress===lift.duration?'DAN  /  Walk right onto the landing.':'DAN  /  Stand on the blue deck. It moves on its own.'
  if(index===0 && world.x>=345 && world.x<422 && world.y>130)
    line='DAN  /  No net here. Take off from the stripes and hold '+keyName(keys.Jump)+'.'
  if(world.trainer && world.x>=580 && world.x<773 && world.y>175)
    line=world.trainer.done?'DAN  /  A reflected shot recharges your dash instantly.':'DAN  /  Safe test. Dash ('+keyName(keys.Dash)+') into a blue shot for a shield.'
  if(world.level.vents && !world.cooled && world.x>215 && world.x<505)
    line='DAN  /  Dash ('+keyName(keys.Dash)+') into a turret shot to shut down the vents.'
  write('#radio',line)
  get('#lost').hidden=!world.death || !!panel
  if(world.death) write('#lost',(world.lastLoss==='fall'?'Missed landing':'Health depleted')+' · '+(world.lives?world.lives+(world.lives===1?' reserve':' reserves'):'Last life'))
  write('#points',String(world.score).padStart(6,'0'))
  const charge=world.collected.size%5
  write('#charge',world.collected.size===world.level.shards.length?'★ PERFECT':'◆'.repeat(charge)+'◇'.repeat(5-charge))
  const score=world.collected.size+' / '+world.level.shards.length
  if(get('output').value!==score) get('output').value=score
}
const dt=1/120
let previous=performance.now(), pending=0
function syncFireSound(){
  const gun=world.auto?'tommy':world.rapid && held.has('Fire')?world.weapon:''
  sound.continuous(free()?(gun==='pistol'?'fire':gun):'')
}
function frame(now){
  pending+=Math.min(.1,(now-previous)/1000)
  previous=now
  while(pending>=dt){
    if(!panel){
      step(world,Number(held.has('Right'))-Number(held.has('Left')),jump,dt,held.has('Fire'),held.has('Jump'),dash)
      if(world.poster && !practice && !world.god && !posters[index]){
        posters[index]=true
        save('posters',posters)
      }
      dash=false
      syncFireSound()
      // Let important cues cut through continuous gunfire and avoid stacked impacts.
      const cues=world.events.length?new Set(world.events):null
      if(cues){
        if(cues.has('stomp')) cues.delete('boom')
        if(cues.has('land') || cues.has('jump')) cues.delete('step')
        if(cues.has('gameover')){cues.delete('hurt');cues.delete('fall')}
        for(const cue of cues) sound.play(cue)
      }
      jump=false
      if(finished()){
        if(world.won && !practice && !world.god){
          world.firstClear=!records[index]
          world.improved=world.time<records[index]
          records[index]=Math.min(records[index]||Infinity,world.time)
          save('records',records)
          if(levels[nextIndex(index)]) checkpoint(world,nextIndex(index))
        }
        if(world.won && !levels[nextIndex(index)]){scene=6;menu('scene')}
        else menu('end')
      }
      if(world.death) held.clear()
    }
    pending-=dt
  }
  if(!panel && sectorTrack()!==playTrack) music()
  draw(ctx,world)
  hud()
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
})()
