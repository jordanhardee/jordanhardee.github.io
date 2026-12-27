(() => {
'use strict'
const upgrades={
  Health:'+1 maximum HP and heal',
  Attack:'+1 weapon damage',
  Assimilate:'Wider pickup range and extra armor',
  Strength:'Faster shots and longer range',
  Crack:'Open numbered circuit shortcuts'
}
function systems(level){
  return {
    trainer:level.trainer && {x:level.trainer[0],y:level.trainer[1],timer:.28,done:false},
    ship:level.trackers?{disabled:0,charge:0,flash:0,retreat:0,targets:level.trackers.map(([x,y])=>({x,y,off:false}))}:null,
    stats:Object.fromEntries(Object.keys(upgrades).map(k=>[k,0])),
    hp:2,armor:100,nano:0,points:0,weapon:'pistol',weapons:['pistol'],
    items:(level.items||[]).map(([x,y,kind])=>({x,y,kind})),
    turrets:(level.turrets||[]).map(([x,y,kind])=>({x,y,home:x,kind,hp:kind==='bulwark'?7:3,timer:1.6})),
    linkedRelays:new Set(),disabledBreakers:0,
    boss:level.boss?globalThis.IIIRun.guardian(...level.boss):null,
    hostile:[],open:false,saved:new Set(),rescued:0,peace:false,
    platforms:[...level.roofs,...(level.balconies||[]),...(level.catches||[])],notice:'',noticeTime:0
  }
}
function tell(w,msg){
  w.notice=msg
  w.noticeTime=2.5
}
function spend(w,key){
  if(!w.points || !Object.hasOwn(upgrades,key) || w.stats[key]>=3) return false
  w.points--
  w.stats[key]++
  if(key==='Health'){w.hp=2+w.stats.Health;w.small=false}
  return true
}
function switchGun(w){
  w.auto=false
  w.weapon=w.weapons[(w.weapons.indexOf(w.weapon)+1)%w.weapons.length]
  tell(w,w.weapon.toUpperCase())
}
function damage(w,amount){
  if(w.dashing || w.immune || w.god || w.death || w.over) return
  w.immune=1.3
  if(w.shield){
    w.shield=false
    return 'SHIELD LOST'
  }
  w.armor=Math.max(0,w.armor-amount)
  if(w.armor) return 'ARMOR HIT'
  w.armor=100
  w.hp--
  w.small=w.hp<=1
  return w.hp?'HP LOST':'DOWN'
}
function interaction(w){
  const l=w.level
  const near=([x,y],reach=25)=>Math.abs(w.x-x)<=reach && Math.abs(w.y-y)<6
  const target=(action,position)=>({action,x:position[0],y:position[1]})
  if(l.tunnel && near(l.tunnel,19)) return target('tunnel',l.tunnel)
  if(l.station && near(l.station,28)) return target('station',l.station)
  if(l.gate && !w.open && near(l.gate,33)) return target('crack',[l.gate[0]-17,l.gate[1]])
  const breaker=l.breakers?.[w.disabledBreakers]
  if(w.boss && breaker && near(breaker,22)) return target('breaker',breaker)
  if(l.range && !w.rangeArmed && !w.rangeCleared && near(l.range) && w.turrets.some(t=>t.home===l.range[2]))
    return target('range',l.range)
  const relay=l.relays?.find((position,i)=>!w.linkedRelays.has(i) && near(position))
  if(relay) return target('relay',relay)
  const lift=w.lifts.find(f=>!f.progress && (!f.needsPower || w.linkedRelays.has(0)) && near([f.x,f.y],30))
  if(lift) return target('lift',[lift.x,lift.y])
  const shelter=l.shelters?.find((position,i)=>!w.saved.has(i) && near(position,26))
  if(shelter) return target('rescue',shelter)
  if(near(l.checkpoint,19)) return target('log',l.checkpoint)
}
const interactable=w=>interaction(w)?.action||''
function activate(w,action){
  const target=interaction(w)
  if(action!==target?.action) return
  if(action==='lift'){
    // Use is a shortcut for the pressure switch. Movement stays live.
    const f=w.lifts.find(f=>!f.progress && Math.abs(w.x-f.x)<=30 && Math.abs(w.y-f.y)<3)
    f.ready=true
  } else if(action==='range'){
    w.rangeArmed=true
    tell(w,'Weapons test · Reflect the marked bulwark’s shot')
  } else if(action==='relay'){
    w.linkedRelays.add(w.level.relays.findIndex(([x])=>x===target.x))
    w.score+=350
    tell(w,w.linkedRelays.size===w.level.relays.length?'Shuttle doors powered':'First relay powered')
  } else if(action==='breaker'){
    globalThis.IIIRun.disableBreaker(w)
  } else if(action==='rescue'){
    const n=w.level.shelters.findIndex(([x,y])=>Math.abs(w.x-x)<=26 && Math.abs(w.y-y)<3)
    w.saved.add(n)
    w.rescued++
    w.score+=300
    tell(w,w.saved.size===3?'Train ready · reach the doors':'Shelter open · '+w.saved.size+'/3')
  } else if(action==='crack'){
    w.open=true
    tell(w,'Access granted')
  }
}
function locked(w){
  return !!(w.ship && w.ship.disabled<3 || w.boss || w.level.shelters && w.saved.size<3 || w.level.gate && !w.open || w.level.relays && w.linkedRelays.size<w.level.relays.length)
}
function ventPhase(w,i){return w.cooled?0:(w.time+i*.84)%3.2}

// A harmless lab shot shares the same timing and collision rules as live fire.
function trainingShot(w,dt){
  const t=w.trainer
  if(!t || t.done || w.x<t.x-240 || w.x>=t.x || w.y<t.y-45) return
  t.timer-=dt
  if(t.timer<=0){
    t.timer=2.35
    w.events.push('link')
    w.hostile.push({source:t,x:t.x,y:t.y-13,vx:-108,vy:0,life:2.2})
  }
}
function rewardReturn(w,source){
  if(w.rangeArmed && source.home===w.level.range[2]){
    w.rangeArmed=false
    w.rangeCleared=true
    w.shield=true
    w.score+=750
    tell(w,'Weapons test complete · Shield online · +750')
    w.events.push('power')
    w.effects.push({x:w.x,y:w.y-30,age:0,type:'burst',label:'+750'})
  }
  if(source===w.trainer && !source.done){
    source.done=true
    w.shield=true
    w.score+=500
    tell(w,'Calibration complete · Shield online')
    w.events.push('power')
    w.effects.push({x:source.x,y:source.y-32,age:0,type:'burst',label:'+500'})
  } else if(w.level.vents && !w.cooled){
    w.cooled=true
    w.events.push('unlock')
    tell(w,'Cooling restored · All vents safe')
    for(const [x,y] of w.level.vents) w.effects.push({x,y,age:0,type:'burst'})
  }
}
function pickups(w){
  w.items=w.items.filter(({x,y,kind})=>{
    if(Math.abs(w.x-x)>13+w.stats.Assimilate*4 || Math.abs(w.y-y)>25) return true
    let text=kind.toUpperCase()
    if(kind==='nano'){
      w.nano++
      if(w.nano%2===0){w.points++; text='Upgrade ready · find a station'}
    } else if(kind==='med'){
      w.hp=Math.min(2+w.stats.Health,w.hp+1)
      w.small=w.hp===1
      text='Health restored'
    } else if(kind==='armor') text='Armor restored'
    else {
      if(!w.weapons.includes(kind)) w.weapons.push(kind)
      w.weapon=kind
      w.auto=false
      text=kind==='scatter'?'Scattergun · three-way burst':'Pulse cannon · heavy fire'
    }
    w.armor=Math.min(100,w.armor+40+20*w.stats.Assimilate)
    const cue=kind==='nano'?(w.nano%2?'nano':'upgrade'):
      (kind==='med'||kind==='armor'?'heal':'equip')
    w.events.push(cue)
    tell(w,text)
    return false
  })
}
function hazards(w,dt,hurt){
  pickups(w)
  trainingShot(w,dt)
  if(w.ship) globalThis.IIIRun.updateExpress(w,dt,hurt)
  for(const [i,[x,y]] of (w.level.vents||[]).entries()){
    const phase=ventPhase(w,i)
    if(phase>=1.4 && phase-dt<1.4 && Math.abs(w.x-x)<145) w.events.push('vent')
    if(phase>2.2 && Math.abs(w.x-x)<16 && w.y>y-42 && w.y<=y+3) hurt(50)
  }
  if(w.boss) globalThis.IIIRun.updateGuardian(w,dt,hurt)
  for(const unit of w.turrets){
    unit.relocation=Math.max(0,(unit.relocation||0)-dt)
    if(unit.kind==='hunter' && unit.destination!==undefined && unit.relocation===0){
      unit.x=unit.destination
      delete unit.destination
      w.effects.push({x:unit.x,y:unit.y-14,age:0,type:'burst'})
    }
    const y=unit.y-13
    for(const b of w.shots){
      if(b.life<=0 || Math.abs(unit.x-b.x)>13 || Math.abs(y-b.y)>15) continue
      const blocked=unit.kind==='bulwark' && unit.aim===undefined && b.gun!=='return'
      if(!blocked) unit.hp-=b.damage
      if(unit.hp>0 && !unit.flash) w.events.push('ping')
      unit.flash=.09
      w.effects.push({x:b.x,y:b.y,type:'spark',age:0})
      b.life=0
    }
    unit.flash=Math.max(0,(unit.flash||0)-dt)
    if(unit.hp<=0){
      if(w.rangeArmed && w.level.range[2]===unit.home){
        w.rangeArmed=false
        tell(w,'Weapons test ended · Target destroyed')
      }
      w.score+=350
      w.events.push('boom')
      w.effects.push({x:unit.x,y,type:'boom',age:0,label:'+350'})
      continue
    }
    if(Math.abs(unit.x-w.x)>248) continue
    // Commit to the line of fire before shooting so the player can dodge.
    unit.timer-=dt
    if(unit.timer<=.52 && unit.aim===undefined){
      unit.aim=Math.atan2(w.y-12-y,w.x-unit.x)
      w.events.push('lock')
    }
    if(unit.timer<=0){
      unit.timer=2.1
      const angle=unit.aim
      delete unit.aim
      const offsets=unit.kind==='bulwark'?[-.2,0,.2]:[0]
      for(const offset of offsets){
        const a=angle+offset
        w.hostile.push({source:unit,x:unit.x,y,vx:Math.cos(a)*108,vy:Math.sin(a)*108,life:4})
      }
      w.events.push('enemy')
      if(unit.kind==='hunter'){
        unit.destination=unit.x<=unit.home?unit.home+25:unit.home-25
        unit.relocation=.52
      }
    }
  }
  w.turrets=w.turrets.filter(t=>t.hp>0)
  w.hostile=w.hostile.filter(b=>{
    b.x+=b.vx*dt
    b.y+=b.vy*dt
    b.life-=dt
    if(w.dashing && b.source && Math.abs(w.x-b.x)<21 && Math.abs(w.y-12-b.y)<22){
      const angle=Math.atan2(b.source.y-(b.source===w.boss?28:13)-b.y,b.source.x-b.x)
      w.shots.push({x:b.x,y:b.y,vx:310*Math.cos(angle),vy:310*Math.sin(angle),life:1.5,damage:6,gun:'return'})
      rewardReturn(w,b.source)
      w.events.push('reflect')
      w.effects.push({x:w.x,y:w.y-24,type:'spark',age:0,label:'RETURN'})
      w.recharge=0
      return false
    }
    if(Math.abs(w.x-b.x)<7 && b.y>=w.y-(w.small?18:27) && b.y<=w.y){
      if(!b.source || b.source!==w.trainer) hurt(50)
      return false
    }
    return b.life>0
  })
}
Object.assign(globalThis.IIIRun,{systems,upgrades,spend,switchGun,damage,interaction,interactable,activate,locked,ventPhase,hazards,tell})
})()
