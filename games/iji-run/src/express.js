(() => {
'use strict'
// The gunship follows the runner until the sights close. From then on,
// the shot hits that patch of roof even if the player has left it.
function updateExpress(w,dt,hurt){
  const ship=w.ship
  ship.flash=Math.max(0,ship.flash-dt)
  if(ship.disabled===3){
    ship.retreat+=dt
    return
  }
  const target=ship.targets.find(t=>!t.off && Math.abs(t.x-w.x)<=21 && w.ground && w.y===t.y)
  if(!ship.lock){
    if(target!==ship.tracking){
      ship.tracking=target
      ship.charge=0
    }
    if(!target) return
    ship.charge+=dt
    if(ship.charge>=.38){
      ship.lock=target
      ship.countdown=1.05
      ship.charge=0
      w.events.push('siren')
    }
    return
  }
  ship.countdown-=dt
  if(ship.countdown>0) return
  const t=ship.lock
  ship.flash=.22
  ship.last=t
  ship.lock=null
  ship.tracking=null
  t.off=true
  ship.disabled++
  w.score+=500
  w.events.push('boom')
  w.effects.push({x:t.x,y:t.y-32,type:'boom',label:'+500',age:0})
  if(Math.abs(w.x-t.x)<35 && w.y>t.y-44) hurt(100)
  if(ship.disabled===3){
    w.score+=1000
    w.shield=true
    w.events.push('power')
    globalThis.IIIRun.tell(w,'Train cloaked · +1,000 · Shield online')
  }
}

function expressHint(w){
  const ship=w.ship
  if(ship.lock) return 'LOCKED · Get clear of the red zone!'
  if(ship.tracking) return 'Hold still until the ring closes…'
  if(ship.disabled===3) return 'Signal lost · Reach the engine →'
  const remaining=ship.targets.filter(t=>!t.off)
  const next=remaining.sort((a,b)=>Math.abs(a.x-w.x)-Math.abs(b.x-w.x))[0]
  return ship.disabled+'/3 trackers · Stand on the orange pad, then dodge '+(next.x<w.x?'←':'→')
}

const ink='#0a1024', blue='#67ecff', gold='#ffba54', red='#ff4765'
function night(c,w,box){
  const sky=c.createLinearGradient(0,0,0,245)
  sky.addColorStop(0,'#080c29')
  sky.addColorStop(.5,'#41397c')
  sky.addColorStop(.88,'#e07292')
  sky.addColorStop(1,'#1c1a3f')
  box(0,0,480,270,sky)
  for(let i=0;i<85;i++) box((i*157+4800-w.time*1.2%480)%480,i*i%120,1,1,'#c8edff88')
  for(let j=-29;j<=29;j++){
    const r=Math.round(Math.sqrt(841-j*j))
    box(355-r,j+75,2*r,1,'#ffecd2')
    box(346-r,j+72,2*r,1,'#322f66')
  }
  // Each layer scrolls even while the runner stands still on a car.
  for(const [k,speed] of [15,55,134].entries()){
    const pitch=24+k*16
    const offset=w.time*speed+w.camera*(k+1)*.18
    for(let i=Math.floor(offset/pitch);i*pitch-offset<480;i++){
      const x=i*pitch-offset
      const y=126+k*28+Math.sin(i*52)*27
      const paint=['#42346b','#252451','#131632'][k]
      box(x,y,pitch-2,200,paint)
      if(i%3===0){
        box(x+9,y-37,2,38,paint)
        box(x+9,y-38,2,2,red)
        box(x+5,y-7,10,8,paint)
      }
      for(let row=0;row<7;row++) for(let col=4;col<pitch-4;col+=7){
        if((row*7+col*5+i)%9<4) box(x+col,y+6+row*7,3,2,k===1?'#f5ae8e99':'#78c5ff66')
      }
    }
  }
  for(let j=0;j<3;j++){
    const x=300*j-(w.time*236+w.camera*.62)%300
    box(x,36,5,220,'#151832')
    box(x-16,42,37,5,'#151832')
    box(x-14,47,12,2,blue)
  }
  box(0,247,480,23,ink)
  box(0,250,480,2,'#ac84ab')
  for(let j=0;j<24;j++) box(j*24-(w.time*385+w.camera)%24,255,13,6,'#333050')
  for(let j=0;j<58;j++){
    const x=500-((w.time*221+j*59)%520),y=(j*111+w.time*119)%260
    for(let n=0;n<4;n++) box(x-n*2,y+n,2,1,'#c0eaff38')
  }
}

function cars(c,w,box){
  for(const [i,[x,y,b]] of w.level.roofs.entries()){
    if(x+b<w.camera-60 || x>w.camera+480) continue
    box(x-4,y,b+8,235-y,ink)
    box(x,y,b,3,blue)
    box(x+2,y+4,b-4,8,'#365775')
    box(x+2,y+13,b-4,213-y,'#263450')
    box(x,224,b,4,'#e9774d')
    if(i) box(x-62,228,62,5,ink)
    for(let j=10;j<b-24;j+=26){
      box(x+j,y+15,21,24,ink)
      box(x+j+2,y+17,17,19,'#ffc380')
      const h=(j+i*5)%7
      box(x+j+7,y+19+h,7,7,'#563958')
      box(x+j+5,y+25+h,11,11-h,'#563958')
      box(x+j+3,y+18,14,2,'#ffdfac')
    }
    for(const dx of [18,b-36]){
      box(x+dx-6,232,33,8,ink)
      for(const n of [0,17]){
        box(x+dx+n,236,12,12,ink)
        box(x+dx+n+3,239,6,6,'#526689')
        box(x+dx+n+5+3*Math.sin(w.time*18),241+3*Math.cos(w.time*18),2,2,blue)
      }
    }
    c.fillStyle='#c3c9ec'
    c.font='bold 8px monospace'
    c.textAlign='right'
    c.fillText('37 / 0'+(i+1),x+b-9,222)
  }
  const s=w.ship
  for(const t of s.targets){
    const color=t.off?blue:s.lock===t?red:gold
    box(t.x-22,t.y-5,44,6,ink)
    box(t.x-21,t.y-4,42,3,color)
    if(t.off) continue
    for(let k=-1;k<=1;k++){
      box(t.x+k*21-1,t.y-16,3,11,ink)
      box(t.x+k*21-1,t.y-18,3,4,color)
    }
    for(let j=0;j<5;j++) box(t.x-5+j,t.y-32+j+Math.sin(w.time*6)*2,11-2*j,1,color)
    if(s.tracking===t && !s.lock) box(t.x-20,t.y-22,40*s.charge/.38,2,'white')
  }
  if(s.retreat>1.6) return
  const sx=w.camera+278+Math.sin(w.time*1.8)*39+s.retreat*s.retreat*155
  const sy=58+Math.sin(w.time*3)*6-s.retreat*24
  const t=s.flash?s.last:s.lock
  if(t){
    const width=s.flash?7:2
    for(let y=sy;y<t.y;y+=2){
      const x=sx+(t.x-sx)*(y-sy)/(t.y-sy)
      box(x-width,y,width*2,3,s.flash?'#ffb970bb':'#ff406d88')
      if(s.flash || y%10<5) box(x-1,y,2,2,s.flash?'white':red)
    }
    if(!s.flash){
      box(t.x-35,t.y-44,70,44,'#ff406d38')
      const radius=8+26*s.countdown
      for(let n=0;n<48;n++){
        const a=n*Math.PI/24
        box(t.x+Math.cos(a)*radius,t.y-16+Math.sin(a)*radius,2,2,red)
      }
    }
  }
  for(const sign of [-1,1]){
    box(sx+sign*37-11,sy-4,22,8,ink)
    box(sx+sign*40-6,sy-9,12,17,ink)
    box(sx+sign*40-4,sy+7,8,3,blue)
    box(sx+sign*40-2,sy+10,4,4+Math.sin(w.time*25)*2,'#76eaff99')
  }
  for(let j=0;j<13;j++) box(sx-19-j,sy-11+j,38+2*j,2,ink)
  box(sx-18,sy-8,32,3,'#617499')
  box(sx-12,sy+2,24,6,ink)
  box(sx-7,sy+3,14,3,s.lock?'white':red)
}
Object.assign(globalThis.IIIRun,{updateExpress,expressHint,night,cars})
})()
