(() => {
'use strict'
const { physics: p, systems, damage, hazards, locked, tell } = globalThis.IIIRun

function createWorld(level) {
  const [x,y] = level.spawn
  const catches=(level.catches||[]).map(([left,y,width])=>({
    left,right:left+width,y,
    entry:level.roofs.find(([x,,b])=>x+b===left)[1],
    exit:level.roofs.find(([x])=>x===left+width)[1]
  }))
  const lifts=(level.lifts||[]).map(([x,y,end,top,sign,needsPower])=>({
    x,y,end,top,sign,needsPower,wall:level.roofs.some(([left,h])=>left===x+30 && h===top),base:x,floor:y,previous:y,progress:0,wait:0,empty:0,
    duration:1.06+Math.abs(end-x)/170
  }))
  return {...systems(level),lifts,catches,god:false,level,x,y,vx:0,vy:0,face:1,ground:true,grace:0,buffer:0,
          stride:0,land:0,dashing:0,recharge:0,trail:[],cut:false,kick:0,departure:0,
          small:false, tommy:false, auto:false,
          lives:3, score:0, over:false, death:0, shield:false, rapid:0, immune:0, cooldown:0, foot:0,
          checkpoint:false, shots:[], effects:[], events:[],
          drones:level.patrols.map(([home,y,range])=>({home,x:home,y,range})),
          blocks:level.blocks.map(([x,y,power])=>({x,y,power,used:false,bump:0})),
          collected:new Set(),time:0,won:false,camera:0}
}

function effect(w,x,y,type,label='') {
  w.events.push(type)
  w.effects.push({x,y,type,label,age:0})
}

function recover(w){
  w.hp=Math.min(w.hp+1,2+w.stats.Health)
  w.small=w.hp===1
  w.armor=100
}

function loseLife(w,reason) {
  w.lastLoss=reason
  w.auto=false
  w.events.push(reason)
  if (w.lives===0) {
    w.over=true
    w.events.push('gameover')
    return
  }
  w.lives--
  w.death=.78
}

function respawn(w) {
  // Keep the run's rewards and defeated drones so retries cannot farm points.
  w.events.push('respawn')
  if(w.ship) Object.assign(w.ship,{tracking:null,lock:null,flash:0,charge:0})
  const start=w.checkpoint ? w.level.checkpoint : w.level.spawn
  const [x,y]=start
  Object.assign(w,{x,y,vx:0,vy:0,ground:true,face:1,grace:0,buffer:0,
    dashing:0,recharge:0,trail:[],cut:false,kick:0,hp:2+w.stats.Health,armor:100,hostile:[],small:false,rapid:0,shield:false,immune:0,shots:[],effects:[],cooldown:0,foot:0,
    camera:Math.max(0,x-148),focus:148,headroom:0,death:0})
}

function toggleTommy(w) {
  if (!w.tommy || w.death || w.over || w.won) return
  w.auto=!w.auto
  if (w.auto) w.cooldown=0
}

const ease=t=>t*t*(3-2*t)
function advanceLift(w,f,dt){
  const aboard=w.ground && Math.abs(w.x-f.x)<=30 && w.y===f.y
  f.previous=f.y
  if(f.needsPower && !w.linkedRelays.has(0)) return
  if(!f.progress){
    if(!aboard) f.ready=false
    f.wait=aboard && Math.abs(w.vx)<5?f.wait+dt:0
    if(!aboard || (!f.ready && f.wait<.18)) return
    f.ready=false
    w.events.push('lift')
  }
  // Give a jumping rider time to land back on the same surface. Walking
  // away returns the empty deck without leaving an invisible floor.
  f.empty=aboard?0:f.empty+dt
  if(!aboard && f.empty<.95) return
  const before=f.progress
  const oldX=f.x
  f.progress=Math.min(f.duration,Math.max(0,before+(aboard?dt:-dt*1.5)))
  f.y=f.floor+(f.top-f.floor)*ease(Math.min(1,f.progress/1.06))
  const slide=f.duration-1.06
  f.x=f.base+(f.end-f.base)*(slide?ease(Math.max(0,f.progress-1.06)/slide):0)
  if(aboard){
    w.x+=f.x-oldX
    w.y=f.y
    if(before<f.duration && f.progress===f.duration){
      f.arrived=true
      w.events.push('link')
    }
  }
}

function step(w, direction, jump, dt, fire=false, jumpHeld=true, dash=false) {
  w.events.length = 0
  if (w.won || w.over) return
  if (w.death>0) {
    w.death-=dt
    if (w.death<=0) respawn(w)
    return
  }
  w.time += dt
  if(w.departure){
    w.departure+=dt
    if(w.departure>=2.3){w.won=true;recover(w);w.events.push('win')}
    return
  }
  w.noticeTime=Math.max(0,w.noticeTime-dt)
  const hurt=amount=>{
    const result=damage(w,amount)
    if(result==='DOWN') loseLife(w,'hurt')
    else if(result) effect(w,w.x,w.y-36,result==='SHIELD LOST'?'shieldbreak':'hurt',result)
  }
  for (const key of ['rapid','immune','cooldown','foot','kick','land','dashing','recharge']) w[key]=Math.max(0,w[key]-dt)
  w.effects = w.effects.filter(e=>(e.age+=dt)<.7)
  w.trail=w.trail.filter(t=>(t.age+=dt)<.18)
  for(const f of w.lifts) advanceLift(w,f,dt)
  const grounded = w.ground
  w.grace = w.ground ? p.coyoteTime : w.grace - dt
  w.buffer = jump ? p.jumpBuffer : w.buffer - dt
  if (w.buffer > 0 && w.grace > 0) {
    w.events.push('jump')
    w.cut=true
    w.vy = -p.jump
    w.buffer = w.grace = 0
  }
  if(w.cut && !jumpHeld){
    w.vy=Math.max(w.vy,-p.shortJump)
    w.cut=false
  }
  if(w.vy>=0) w.cut=false
  if(direction && !w.dashing) w.face=direction
  if(dash && !w.recharge){
    w.dashing=p.dashTime
    w.recharge=p.dashRecharge
    w.events.push('dash')
  }
  const change = p.acceleration * dt
  w.vx += Math.max(-change, Math.min(change, direction*p.speed - w.vx))
  if(w.dashing){
    w.trail.push({x:w.x,y:w.y,age:0})
    w.vx=w.face*p.dashSpeed
  } else w.vx=Math.max(-p.speed,Math.min(p.speed,w.vx))
  const oldX=w.x
  w.x = Math.max(w.level.roofs[0][0]+5, Math.min(w.level.finish+50, w.x+w.vx*dt))
  // The shaft wall meets the next floor. Keep the call button within reach.
  for(const {base:x,top,wall} of w.lifts){
    if(!wall) continue
    if(oldX<=x+26 && w.x>x+26 && w.y>top){
      w.x=x+26
      w.vx=0
    }
  }
  if(w.x>w.level.finish-24 && locked(w)){
    w.x=w.level.finish-24
    w.vx=Math.min(w.vx,0)
    if(!w.ship) tell(w,w.level.goal)
  }
  if(w.level.gate && !w.open && w.x>w.level.gate[0]-9){
    w.x=w.level.gate[0]-9
    w.vx=0
  }
  // The safety nets have solid sides and an open top.
  for(const {left,right,entry,exit} of w.catches){
    if(oldX>=left && oldX<=right){
      if(w.y>entry && w.x<left+4){w.x=left+4;w.vx=0}
      if(w.y>exit && w.x>right-4){w.x=right-4;w.vx=0}
    }
  }
  const height=w.small?18:27
  for (const b of w.blocks) {
    if (w.y<=b.y-20 || w.y-height>=b.y) continue
    if (oldX<=b.x-14 && w.x>b.x-14) { w.x=b.x-14; w.vx=0 }
    if (oldX>=b.x+14 && w.x<b.x+14) { w.x=b.x+14; w.vx=0 }
  }
  const previous = w.y
  w.vy += p.gravity * dt
  w.y += w.vy * dt
  w.ground=false
  for (const block of w.blocks) {
    block.bump = Math.max(0,block.bump-dt)
    if (Math.abs(w.x-block.x)>=14) continue
    const top=block.y-20
    if (previous<=top && w.y>=top) {
      w.y=top
      w.vy=0
      w.ground=true
      continue
    }
    if (previous-height<block.y || w.y-height>block.y || w.vy>=0) continue
    // A slight head graze can slide past an exposed corner. Intentional
    // power-block hits and seams between adjacent bricks still collide.
    const dx=w.x-block.x
    if(!block.power && Math.abs(dx)>=11 && w.vx*dx>=0){
      const edge=block.x+14*Math.sign(dx)
      const clear=!w.blocks.some(b=>Math.abs(edge-b.x)<14 && w.y>b.y-20 && w.y-height<b.y)
      if(clear){w.x=edge;continue}
    }
    w.y=block.y+height
    w.vy=0
    if (!block.power) {w.events.push('bump');continue}
    block.bump=.2
    if (!block.used) {
      block.used=true
      if (block.power==='shield') w.shield=true
      else if (block.power==='tommy') w.tommy=true
      else w.rapid=10
      effect(w,block.x,block.y-23,'power',{shield:'SHIELD',rapid:'RAPID FIRE',tommy:'TOMMY GUN'}[block.power])
    } else w.events.push('bump')
  }
  for (const [x,y,width] of w.platforms) {
    if (w.x+4>x && w.x-4<x+width && previous<=y && w.y>=y) {
      w.y = y
      w.vy = 0
      w.ground = true
    }
  }
  const bridge=w.level.bridge
  if(bridge && !w.linked && w.ground && w.y===bridge.pad[1] && Math.abs(w.x-bridge.pad[0])<23){
    w.linked=true
    w.platforms.push(bridge.deck)
    w.score+=400
    effect(w,w.x,w.y-29,'unlock','+400')
    tell(w,'Relay online · Skybridge extended')
  }
  for(const f of w.lifts){
    // Sweep both surfaces. A platform can catch a falling player as
    // it returns, but never pulls a runner down through another floor.
    if(Math.abs(w.x-f.x)<=30 && previous<=f.previous && w.y>=f.y && w.vy>=0){
      w.y=f.y
      w.vy=0
      w.ground=true
    }
  }
  if(w.level.poster && !w.poster){
    const [x,y,title]=w.level.poster
    if(Math.abs(w.x-x)<14 && Math.abs(w.y-y)<22){
      w.poster=true
      w.score+=750
      effect(w,x,y-22,'perfect','+750')
      tell(w,'Poster found · '+title)
    }
  }
  if (w.y>300 && w.god) {
    const gear={hp:w.hp,armor:w.armor,small:w.small,shield:w.shield,rapid:w.rapid}
    respawn(w)
    Object.assign(w,gear)
    return
  }
  if (w.y>300) return loseLife(w,'fall')
  if(w.ground && !grounded){
    w.land=.115
    effect(w,w.x,w.y,'land')
  }
  if(w.ground) w.stride+=Math.abs(w.x-oldX)*Math.PI/19
  if (w.ground && Math.abs(w.vx)>40 && !w.foot) {
    effect(w,w.x-w.face*4,w.y,'step')
    w.foot=.18
  }
  const [cx,cy]=w.level.checkpoint
  if (!w.checkpoint && w.x>=cx && w.ground) {
    w.checkpoint=true
    effect(w,cx,cy-38,'checkpoint','CHECKPOINT')
  }
  if ((fire || w.auto) && !w.cooldown) {
    w.kick=.065
    const gun=w.auto?'tommy':w.weapon
    w.cooldown=w.auto ? .075 : w.rapid ? .095 : gun==='pulse' ? .46 : gun==='scatter' ? .42 : .32
    for(const vy of gun==='scatter'?[-67,0,67]:[0]){
      w.shots.push({x:w.x+6*w.face,y:w.y-(w.small?8:12),auto:w.auto,gun,vy,
        damage:(gun==='pulse'?4:1)+w.stats.Attack,vx:(350+45*w.stats.Strength)*w.face,life:.68})
    }
    w.events.push(gun==='pistol'?'fire':gun)
  }
  for (const shot of w.shots) {
    shot.x+=shot.vx*dt
    shot.y+=shot.vy*dt
    shot.life-=dt
    if(w.level.gate && !w.open && shot.x>=w.level.gate[0]) shot.life=0
  }
  for (const d of w.drones) {
    d.x=d.home+d.range*Math.sin(w.time*(2+(w.level.speed||0))+d.home)
    const hit=w.shots.find(b=>b.life>0 && Math.abs(b.x-d.x)<12 && Math.abs(b.y-d.y+10)<10)
    if (hit) {
      if(hit.gun!=='return') hit.life=0
      d.dead=true
    } else if (Math.abs(w.x-d.x)<13 && w.y>=d.y-18 && w.y-height<d.y) {
      if (previous<=d.y-18 && w.vy>0) {
        w.events.push('stomp')
        w.cut=false
        w.vy=-240
        w.ground=false
        d.dead=true
      } else if (!w.dashing && !w.immune && !w.god) {
        d.dead=w.shield
        hurt(100)
        if(w.death || w.over) return
      }
    }
    if (d.dead) {
      w.score+=200
      effect(w,d.x,d.y-10,'boom','+200')
    }
  }
  hazards(w,dt,hurt)
  if(w.death || w.over) return
  w.shots=w.shots.filter(b=>b.life>0)
  w.drones=w.drones.filter(d=>!d.dead)
  w.level.shards.forEach(([x,y],i)=>{
    if (!w.collected.has(i) && Math.abs(w.x-x)<11 && Math.abs(w.y-13-y)<19) {
      w.collected.add(i)
      w.score+=100
      const count=w.collected.size
      const note=(count-1)%5+1
      const perfect=count===w.level.shards.length
      // Keep a fast pickup run readable with one accumulating score.
      const previous=w.effects.findLast(e=>e.run && e.age<.38)
      const run=(previous?.run||0)+100
      if(previous) previous.label=''
      const label=note===5?(w.shield?'RAPID FIRE':'SHIELD'):'+'+run
      effect(w,x,y-12,perfect?'perfect':'shard'+note,perfect?'':label)
      w.effects.at(-1).run=run
      if(note===5){
        if(!w.shield){
          w.shield=true
          tell(w,'Five shards · Shield online')
        } else {
          w.rapid=Math.max(10,w.rapid)
          tell(w,'Five shards · Rapid fire for 10 seconds')
        }
        w.effects.push({x:w.x,y:w.y-14,type:'burst',age:0})
      }
      if(perfect){
        w.lives++
        tell(w,'All shards recovered · Extra life!')
        w.effects.push({x:w.x,y:w.y-40,type:'burst',age:0,label:'+1 LIFE'})
      }
    }
  })
  // Ease the focus toward the left on a sustained return trip, keeping the
  // first screen still until the secret passage is actually entered.
  if(Math.abs(w.vx)>20){
    const desired=w.vx<0?255:148
    w.focus=(w.focus??148)+Math.sign(desired-(w.focus??148))*Math.min(dt*205,Math.abs(desired-(w.focus??148)))
  }
  w.camera=Math.round(w.x<w.level.spawn[0] ? Math.max(w.level.roofs[0][0],w.x-w.level.spawn[0]) :
    Math.max(0,Math.min(w.x-(w.focus??148),w.level.finish-400)))
  // Follow only the highest arcs. Ease back slowly so the landing stays legible.
  const target=Math.max(0,Math.min(40,67-w.y))
  const current=w.headroom||0
  w.headroom=current+(target-current)*(1-Math.exp(-dt*(target>current?16:5)))
  const atExit=w.ground && w.x>=w.level.finish
  w.won=atExit && !locked(w)
  if(w.won && w.level.shelters){
    w.departure=dt
    w.won=false
    w.events.push('train')
  } else if(w.won) w.events.push('win')
  // Reward a clear before either the save snapshot or next stage is built.
  if(w.won) recover(w)
}

Object.assign(globalThis.IIIRun ??= {}, { createWorld, step, toggleTommy })
})()
