(() => {
'use strict'
// Each ring has its own damage floor. Breaking a ring discharges its
// current attack before the next ring becomes vulnerable.
const patterns=[
  {name:'Prism',duration:1.85,warning:.68,hint:'Dash through the volley to reflect it.'},
  {name:'Ground wave',duration:2.05,warning:.85,hint:'Jump over the gold beam or take the upper deck.'},
  {name:'Orbital strike',duration:1.7,warning:.88,hint:'Move out of the marked columns.'}
]
function guardian(x,y){
  return {x,y,hp:36,phase:0,timer:patterns[0].duration,active:false,flash:0,
    charging:false,broken:false,after:0,columns:[],cycles:0}
}
function disableBreaker(w){
  const g=w.boss
  const count=++w.disabledBreakers
  w.effects.push({x:w.x,y:w.y-18,age:0,type:'burst',label:count+'/3'})
  if(count===3){
    g.shutdown=true
    g.phase=2
    g.after=0
    g.timer=.9
    g.charging=false
    return
  }
  if(count>g.phase){
    g.phase=count
    g.hp=Math.min(g.hp,36-12*count)
    g.broken=false
    g.cycles=0
    g.after=0
    g.charging=false
    g.timer=patterns[count].duration
    w.hostile=w.hostile.filter(b=>b.source!==g)
  }
  globalThis.IIIRun.tell(w,'Breaker '+count+'/3 offline · Climb to the next deck')
}
function phaseHint(w){
  const g=w.boss
  if(!g?.active) return ''
  const pattern=patterns[g.phase]
  if(g.shutdown) return 'Final sweep · Move out of the violet columns'
  if(g.charging) return pattern.hint
  if(g.broken) return 'Ring broken · Clear the incoming attack'
  return 'Guardian '+(g.phase+1)+'/3 · '+pattern.name+' · Breakers '+w.disabledBreakers+'/3'
}
function discharge(w,g,hurt){
  g.cycles++
  g.after=.23
  if(g.phase===0){
    for(const offset of [-.32,0,.32]){
      const a=g.angle+offset
      w.hostile.push({source:g,x:g.x,y:g.y-28,vx:Math.cos(a)*117,vy:Math.sin(a)*117,life:4})
    }
    w.events.push('enemy')
  } else if(g.phase===1){
    if(w.y>g.y-20 && Math.abs(w.x-g.x)<390) hurt(50)
    w.events.push('wave')
  } else {
    if(g.columns.some(x=>Math.abs(w.x-x)<19)) hurt(50)
    w.events.push('strike')
  }
}
function updateGuardian(w,dt,hurt){
  const g=w.boss
  if(!g) return
  g.active=Math.abs(w.x-g.x)<390
  g.flash=Math.max(0,g.flash-dt)
  g.after=Math.max(0,g.after-dt)
  const pattern=patterns[g.phase]
  if(!g.active){
    g.timer=pattern.duration
    g.charging=false
    return
  }
  for(const shot of (g.shutdown?[]:w.shots)){
    if(shot.life<=0 || Math.abs(shot.x-g.x)>27 || Math.abs(shot.y-g.y+28)>29) continue
    shot.life=0
    if(g.broken) continue
    if(!g.flash) w.events.push('ping')
    g.flash=.085
    const floor=24-12*g.phase
    g.hp=Math.max(floor,g.hp-shot.damage)
    w.effects.push({x:shot.x,y:shot.y,type:'spark',age:0})
    if(g.hp===floor){
      g.broken=true
      w.events.push('fracture')
      w.effects.push({x:g.x,y:g.y-60,type:'boom',age:0,label:'BREAK'})
    }
  }
  if(!g.shutdown && g.broken && g.cycles && !g.charging && !g.after){
    if(g.phase===2){
      w.score+=1200
      w.hostile=[]
      w.boss=null
      w.events.push('boom')
      for(const dx of [-32,0,32]){
        w.effects.push({x:g.x+dx,y:g.y-(dx?30:66),type:'boom',age:0,label:dx?'':'+1200'})
      }
      globalThis.IIIRun.tell(w,'Guardian offline · Reach the doors')
      return
    }
    g.phase++
    g.cycles=0
    g.broken=false
    g.timer=patterns[g.phase].duration
    return
  }
  g.timer-=dt
  if(!g.charging && g.timer<=pattern.warning){
    g.charging=true
    g.angle=Math.atan2(w.y-12-(g.y-28),w.x-g.x)
    g.columns=[w.x-78,w.x,w.x+78]
    w.events.push(g.phase===2?'siren':'lock')
  }
  if(g.timer<=0){
    g.charging=false
    g.timer=pattern.duration
    discharge(w,g,hurt)
    if(g.shutdown){
      w.peace=true
      w.standby=g
      w.boss=null
      w.hostile=w.hostile.filter(b=>b.source!==g)
      w.score+=1200
      w.events.push('unlock')
      globalThis.IIIRun.tell(w,'Guardian in standby · Reach the doors')
    }
  }
}

const ink='#0b0a20',plate='#454068',steel='#a1a4cc'
const colors=['#ff5475','#ffbf4c','#c492ff']
function renderGuardian(w,box,label){
  const g=w.boss||w.standby
  if(!g) return
  const {x,y,phase}=g
  const charging=!w.standby && g.charging, after=!w.standby && g.after
  const tone=w.standby?'#617a87':colors[phase], pattern=patterns[phase]
  const t=w.time
  const pressure=charging?1-g.timer/pattern.warning:0
  const bob=Math.round(2*Math.sin(3*t))
  const core=y-28
  const plateColor=g.flash?'#fff':plate
  // Warnings and impacts share their exact geometry with the attack.
  if(charging && phase===0){
    for(const offset of [-.32,0,.32]){
      const a=g.angle+offset
      for(let r=36;r<390;r+=8)
        box(x+r*Math.cos(a),core+r*Math.sin(a),3,2,pressure>.75?'white':tone)
    }
  }
  if(phase===1 && (charging || after)){
    box(x-390,y-20,780,20,'#ffad382e')
    if(after){
      box(x-390,y-19,780,17,tone)
      box(x-390,y-14,780,6,'white')
    } else for(let i=-380;i<390;i+=12){
      box(x+i,y-20,7,2,tone)
      box(x+i,y-4-pressure*12,2,4+pressure*12,tone)
    }
  }
  if(phase===2 && (charging || after)){
    for(const a of g.columns){
      box(a-19,0,38,y,after?'#ba72ffe0':'#bc75ff42')
      for(const d of [-1,1]) box(a+18*d,0,1,y,tone)
      if(after) box(a-6,0,12,y,'white')
      else for(let j=0;j<y;j+=13) box(a-3,j+(t*80)%13,6,2+pressure*6,tone)
    }
  }
  // Six articulated plates, a shuttered lens and three independent power cells.
  for(const side of [-1,1]){
    for(let j=0;j<3;j++){
      const spread=34+j*7+pressure*9+Math.sin(t*2+j)*2
      const cx=x+side*spread,cy=y-14-j*24+bob
      box(cx-7,cy-14,15,24,ink)
      box(cx-5,cy-12,11,18,plateColor)
      box(cx-4,cy-12,8,2,steel)
      box(cx-2,cy-8,4,12,j<phase?'#242135':tone)
      box(cx-4,cy+7,8,2,'#25233b')
    }
    box(x+side*26-5,y-70,11,70,ink)
    box(x+side*26-2,y-65,4,52,steel)
    box(x+side*25-9,y-7,18,7,ink)
  }
  for(let i=0;i<15;i++){
    box(x-12-i,y-77+i+bob,25+2*i,2,ink)
    if(i>2) box(x-10-i,y-76+i+bob,21+2*i,1,plateColor)
  }
  box(x-24,y-61,49,57,ink)
  box(x-17,y-64+bob,34,4,tone)
  for(let j=-21;j<=21;j++){
    const r=Math.floor(Math.sqrt(441-j*j))
    box(x-r,core+j,2*r+1,1,plateColor)
    if(r>3) box(x-r+3,core+j,2*r-5,1,ink)
  }
  for(let n=0;n<12;n++){
    const a=n*Math.PI/6+t*(.7+phase*.6)
    box(x+15*Math.cos(a)-1,core+15*Math.sin(a)-1,3,3,tone)
  }
  const size=g.broken?3:8+Math.round(pressure*5)
  for(let j=-size;j<=size;j++){
    const r=size-Math.abs(j)
    box(x-r,core+j,2*r+1,1,tone)
  }
  box(x-2,core-4,5,9,'white')
  label(x,y-97,w.standby?'STANDBY':pattern.name.toUpperCase(),tone)
  if(w.standby) return
  for(let i=0;i<3;i++){
    const left=x-55+i*37
    box(left,y-91,36,7,ink)
    const amount=Math.max(0,Math.min(12,g.hp-(2-i)*12))
    box(left+2,y-89,32*amount/12,3,colors[i])
  }
}
Object.assign(globalThis.IIIRun,{guardian,disableBreaker,updateGuardian,renderGuardian,phaseHint})
})()
