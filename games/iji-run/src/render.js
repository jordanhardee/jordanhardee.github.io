(() => {
'use strict'
const lime = '#c0ff57', ink = '#16142d'
const themes={
  duct:['#081833','#196774','#59f7da'],
  lab:['#142544','#408cca','#adfff9'],
  refuge:['#351c55','#af507f','#ffd684'],
  forge:['#230e25','#ad3824','#ffb343'],
  orbit:['#04091b','#363d88','#a194ff'],
  underworks:['#101626','#31493c','#b4e2a1'],
  intercept:['#110c2c','#584367','#ffe4a0']
}
function scenery(c,w,box,theme){
  const [dark,mid,light]=themes[theme]
  const g=c.createLinearGradient(0,0,0,240)
  g.addColorStop(0,dark)
  g.addColorStop(1,mid)
  box(0,0,480,270,g)
  if(theme==='orbit' || theme==='refuge' || theme==='intercept'){
    for(let i=0;i<130;i++) box((i*73+960-w.camera*.06)%480,i*i*13%200,1,1,'#fff9')
    const radius=theme==='orbit'?116:41
    for(let y=-radius;y<=radius;y++){
      const r=Math.floor(Math.sqrt(radius*radius-y*y))
      const x=349-w.camera*.05
      box(x-r,138+y,2*r,1,light)
      box(x-r+3,140+y,2*r-4,1,theme==='orbit'?'#435397':'#f88c82')
      if(theme==='orbit' && y%17<3 && y>0) box(x-r+12,140+y,r,1,'#647cc8')
    }
  }
  const offset=Math.floor(w.camera*.36)
  for(let i=Math.floor(offset/96)-1;i<=(offset+480)/96;i++){
    const x=i*96-offset
    if(theme==='duct'){
      for(const y of [14,34,128]){
        box(x,y,96,15,dark)
        box(x,y+3,96,3,'#276372')
        box(x+11,y-2,8,19,'#102b40')
      }
      box(x+18,54,64,64,dark)
      for(let j=0;j<4;j++){
        const a=w.time*.65+j*Math.PI/2
        for(let r=4;r<26;r++) box(x+45+Math.cos(a)*r,81+Math.sin(a)*r,10,10,'#184356')
      }
      box(x+44,80,12,12,'#306877')
      box(x+22,119,56,2,light)
    } else if(theme==='lab'){
      box(x,0,12,270,dark)
      box(x+22,29,64,158,dark)
      box(x+27,46,54,122,'#265990')
      box(x+30,47,4,120,'#4d91c8')
      box(x+31,39,46,3,light)
      for(let j=0;j<18;j++){
        const dx=14*Math.cos(w.time+j*.48)
        box(x+53-Math.abs(dx),57+j*6,2*Math.abs(dx),1,'#438dbe')
        box(x+52+dx,56+j*6,3,3,light)
        box(x+52-dx,56+j*6,3,3,'#71b9dc')
      }
    } else if(theme==='forge'){
      const h=52+Math.abs(i%3)*18
      box(x+17,h,46,240,dark)
      box(x+12,h,56,7,'#682833')
      box(x+17,h+7,46,2,light)
      for(let j=0;j<4;j++) box(x+24+j*9,h+20,5,71,'#c84d23')
      for(let j=0;j<22;j++) box(x+(j*37)%96,220-(w.time*36+j*j*7)%218,1,2,light)
    } else if(theme==='underworks'){
      box(x+42,0,10,270,dark)
      for(const y of [36,78,191]){
        box(x,y,96,11,dark)
        box(x,y+3,96,1,light)
      }
      box(x+15,98,62,76,dark)
      for(let j=0;j<7;j++) box(x+20,103+j*9,52,3,'#426251')
      box(x+46,182,3,5,'#ffd27b')
    } else if(theme==='intercept'){
      box(x+10,0,8,270,'#211832')
      box(x+56,0,4,270,'#322747')
      for(let j=0;j<7;j++){
        box(x+12+j*7,20+j*4,10,3,dark)
        box(x+12+j*7,194-j*4,10,3,dark)
      }
    } else if(theme==='refuge'){
      const y=101+Math.abs(i%3)*23
      box(x+9,y,74,190,dark)
      for(let j=0;j<8;j++) box(x+9+j*4,y-3*j,74-j*8,4,dark)
      for(let j=0;j<5;j++) box(x+16+j*13,y+11,7,12,j%3?light:mid)
      box(x+35,y-40,3,24,dark)
      box(x+38,y-40,18,10,'#e37169')
    } else {
      box(x,0,13,270,dark)
      box(x,0,96,14,dark)
      for(let j=0;j<28;j++) box(x+10+j,12+j,6,2,dark)
      box(x+12,52,2,61,light)
      box(x,170,96,12,dark)
      box(x,170,96,2,light)
    }
  }
}
function draw(c,w) {
  function box(x,y,b,h,color) {
    c.fillStyle=color
    c.fillRect(Math.round(x),Math.round(y),b,h)
  }
  const theme=w.level.theme || 'sunset'
  if(w.ship) globalThis.IIIRun.night(c,w,box)
  else if(theme==='sunset'){
    const sky=c.createLinearGradient(0,0,0,195)
    sky.addColorStop(0,'#423383')
    sky.addColorStop(.45,'#c4649e')
    sky.addColorStop(.8,'#ff9878')
    sky.addColorStop(1,'#ffd595')
    box(0,0,480,270,sky)
    for(let i=0;i<56;i++) box(i*157%480,i*i*7%93,1,1,'#ffdfcd99')
    for(let i=-55;i<56;i++){
      if(i>5 && i%7<Math.floor(i/13)+1) continue
      const radius=Math.round(Math.sqrt(3025-i*i))
      box(342-w.camera*.04-radius,98+i,radius*2,1,i<10?'#fff1b1':'#ffce93')
    }
    for(let i=0;i<22;i++){
      const x=(i*197+650-w.camera*.09)%650-100,y=35+i*31%108
      box(x,y,38+i*13%60,2,'#ffb29c66')
      box(x+18,y-3,25,3,'#ffb29c66')
    }
    // Three skyline layers move at different fractions of the camera speed.
    ;['#a05586','#603e79','#332858'].forEach((color,k)=>{
      const width=17+k*12
      const shift=Math.floor(w.camera*(.15+.2*k))
      for(let i=Math.floor(shift/width);i*width<shift+480;i++){
        const x=i*width-shift
        const y=141+k*26+Math.floor(Math.cos(i*34+k)*29)
        box(x,y,width-2,180,color)
        box(x+4,y-7,9,8,color)
        if(i%3===1){
          box(x+7,y-39,2,35,color)
          box(x+7,y-40,2,2,'#ffb78e')
          box(x+3,y-22,10,2,color)
        }
        for(let row=0;row<9;row++) for(let j=4;j<width-5;j+=6)
          if((row*7+i*j+row*j)%11<3) box(x+j,y+6+row*7,3,2,'#ffc39188')
      }
    })
  } else scenery(c,w,box,theme)
  c.save()
  c.translate(-w.camera,Math.round(w.headroom||0))
  const visible=(x,width)=>x+width>=w.camera && x<=w.camera+480
  if(theme==='sunset'){
    // The same broadcast mast seen above the skyline marks the checkpoint.
    const mast='#3b294f'
    for(const [x,base,height] of [[12,216,83],[686,175,103],[1390,171,64]]){
      if(!visible(x-48,96)) continue
      for(let h=0;h<height;h++){
        const r=3+Math.floor((height-h)*.13)
        box(x-r,base-h,3,1,mast)
        box(x+r-2,base-h,3,1,mast)
        box(x+Math.abs(h%24-12)*r/6-r,base-h,2,1,mast)
        if(h%24===0) box(x-r-2,base-h,2*r+5,2,mast)
      }
      const y=base-height
      box(x-2,y-18,4,22,mast)
      box(x-8,y-6,16,3,mast)
      box(x-2,y-20,4,4,'#ffce82')
      for(const dir of [-1,1]) for(let j=0;j<3;j++){
        const radius=8+((w.time*14+j*9)%27)
        for(let a=-.66;a<.67;a+=.04)
          box(x+dir*radius*Math.cos(a),y-18+radius*Math.sin(a),1,1,radius<22?'#ffd09c9c':'#ffd09c48')
      }
    }
    for(const [x,y,width] of w.level.roofs){
      if(!visible(x,width)) continue
      box(x+3,y-14,width-6,2,mast)
      for(let j=Math.max(4,4+17*Math.floor((w.camera-x-4)/17));j<width-3 && x+j<w.camera+480;j+=17) box(x+j,y-13,2,13,mast)
    }
  }
  if(w.ship) globalThis.IIIRun.cars(c,w,box)
  else for(const [x,y,b] of w.level.roofs){
    if(!visible(x,b)) continue
    box(x,y,b,270-y,ink)
    const trim=themes[theme]?.[2] || '#ffccaa'
    box(x,y,b,2,trim)
    box(x,y+2,b,4,themes[theme]?.[1] || '#945781')
    box(x,y+8,b,1,'#493660')
    for(let j=Math.max(4,4+16*Math.floor((w.camera-x-4)/16));j<b-12 && x+j<w.camera+480;j+=16){
      box(x+j,y+13,12,95,'#252040')
      box(x+j,y+17,12,2,ink)
      box(x+j,y+29,12,2,ink)
      box(x+j,y+45,12,2,ink)
    }
    box(x+3,y+3,7,2,lime)
    box(x+b-10,y+3,7,2,lime)
    // Runway markings repeat the takeoff zone from the practice jump.
    if(w.level.roofs.some(([left])=>left>x+b && left<=x+b+50)){
      for(let j=0;j<5;j++){
        box(x+b-26+j*5,y,3,2,'#ffef8c')
        box(x+b-27+j*5,y+2,3,3,'#e79346')
      }
    }
  }
  globalThis.IIIRun.props(c,w,box)
  w.level.shards.forEach(([x,y],i)=>{
    if(w.collected.has(i) || !visible(x-8,16)) return
    y+=Math.sin(w.time*4+i)*2
    for(let j=-6;j<=6;j++){
      const r=4-Math.ceil(Math.abs(j)*.65)
      box(x-r,y+j,2*r+1,1,ink)
      if(r) box(x-r+1,y+j,2*r-1,1,lime)
    }
  })
  const cyan='#75fcff', red='#ff4667', gold='#ffcd52'
  const [cx,cy]=w.level.checkpoint
  box(cx-2,cy-36,4,36,ink)
  box(cx-5,cy-38,10,12,ink)
  box(cx-3,cy-36,6,8,w.checkpoint?lime:cyan)
  if(w.level.tunnel){
    const [x,y]=w.level.tunnel
    box(x-19,y,38,10,ink)
    for(let i=-16;i<=16;i+=4) box(x+i,y+1,2,7,'#429cda')
    box(x-18,y,36,2,Math.sin(w.time*4)>0?cyan:'#458fff')
  }
  for(const block of w.blocks){
    if(!visible(block.x-22,44)) continue
    const x=block.x-10, y=block.y-20-5*Math.sin(block.bump*5*Math.PI)
    if (!block.power) {
      box(x,y,20,20,ink)
      for(let row=0;row<3;row++){
        const seam=row===1?6:13
        box(x+1,y+1+row*6,18,5,'#61537c')
        box(x+1,y+1+row*6,18,1,'#b397ba')
        box(x+seam,y+1+row*6,1,5,ink)
      }
      continue
    }
    if (block.power==='tommy' && !block.used) {
      const pulse=5+Math.round(2*Math.sin(w.time*5))
      box(x-pulse,y-pulse,20+2*pulse,20+2*pulse,'#37dcff44')
      box(x-2,y-2,24,24,cyan)
      box(x,y,20,20,'#2046bb')
      box(x+2,y+2,16,16,'#248bff')
      box(x+4,y+8,12,3,'white')
      box(x+5,y+11,3,4,'white')
      box(x+10,y+11,3,3,ink)
      continue
    }
    box(x-1,y-1,22,22,ink)
    box(x,y,20,20,block.used?'#504464':'#d46c35')
    box(x+1,y+1,18,16,block.used?'#736580':gold)
    box(x+2,y+1,16,2,block.used?'#9987aa':'#fffbc2')
    if(!block.used){
      const icon=['11110','00011','00011','01110','01100','00000','01100']
      icon.forEach((row,i)=>[...row].forEach((v,j)=>{
        if(v==='1') box(x+5+2*j,y+4+2*i,2,2,ink)
      }))
    }
  }
  for(const d of w.drones){
    if(!visible(d.x-18,36)) continue
    const x=d.x,y=d.y-10+Math.sin(w.time*7+d.home)*1.5
    box(x-11,y-4,22,7,ink)
    box(x-8,y-8,16,14,ink)
    box(x-7,y-7,14,4,red)
    box(x-5,y-7,7,1,'#ffc29b')
    box(x-5,y,10,2,red)
    box(x+(w.x<x?-5:2),y,3,2,'white')
    for(const offset of [-8,6]) box(x+offset,y+4,2,3+Math.round(Math.sin(w.time*26)),gold)
  }
  for(const b of w.shots){
    if(!visible(b.x-8,16)) continue
    if(b.gun==='return'){
      box(b.x-5,b.y-5,10,10,cyan)
      box(b.x-3,b.y-3,6,6,'white')
      continue
    }
    box(b.x-6,b.y-2,12,4,b.gun==='pulse'?lime:b.gun==='scatter'||b.auto?gold:cyan)
    box(b.x-4,b.y-1,8,2,'white')
  }
  for(const e of w.effects){
    if(!visible(e.x-80,160)) continue
    if(e.type==='land' || e.type==='step'){
      if(e.age<.23) for(const sign of [-1,1]){
        for(let j=0;j<(e.type==='land'?5:2);j++){
          const x=e.x+sign*(3+e.age*(18+15*j))
          const h=Math.sin(e.age/.23*Math.PI)*(j+1)
          box(x,e.y-h,2,1,e.age<.12?'#f8c4b9':'#a793c8')
        }
      }
      continue
    }
    if(e.type==='burst'){
      for(let j=0;j<24;j++){
        const a=j*Math.PI/12
        const r=8+(1-(1-e.age/.7)**3)*(j%2?36:25)
        const size=e.age<.35?3:1
        box(e.x+Math.cos(a)*r,e.y+Math.sin(a)*r-12*e.age,size,size,j%2?cyan:lime)
      }
    }
    const color=e.type==='hurt'?red:e.type==='boom'?gold:lime
    if(e.age<.36) for(let j=0;j<9;j++){
      const a=j*2*Math.PI/9, r=e.age*65
      box(e.x+Math.cos(a)*r,e.y+Math.sin(a)*r+e.age*e.age*70,2,2,color)
    }
    if(e.label){
      c.font='bold 9px monospace'
      c.textAlign='center'
      const y=e.y-e.age*26
      const width=Math.max(32,e.label.length*6+8)
      box(e.x-width/2,y-10,width,13,ink)
      c.fillStyle=cyan
      c.fillText(e.label,e.x,y)
    }
  }
  const end=w.level.finish, floor=w.level.roofs.at(-1)[1]
  // A split blast door responds to the player and sector objectives.
  const locked=globalThis.IIIRun.locked(w)
  const light=locked?red:lime
  const gap=locked?0:Math.round(16*Math.max(0,Math.min(1,(w.x-end+70)/48)))
  if(!w.departure){
    box(end-23,floor-56,46,56,ink)
    box(end-19,floor-49,38,49,'#080b20')
    for(const dir of [-1,1]){
      const x=end+(dir<0?-18:gap)
      box(x,floor-48,18-gap,48,'#524967')
      box(x,floor-40,18-gap,7,'#2c2b43')
      box(end+dir*21-1,floor-48,2,44,light)
    }
    for(let j=-3;j<=3;j++) box(end+3-Math.abs(j)*2,floor-26+j*2,4,2,light)
    box(end-13,floor-54,26,3,light)
    box(end-22,floor-2,44,2,light)
  }
  if(w.departure){
    c.restore()
    return
  }
  for(const t of w.trail){
    const size=Math.max(1,Math.round(6*(1-t.age/.18)))
    box(t.x-3,t.y-21,size,16,'#65dffc55')
    box(t.x-5,t.y-18,size+4,2,'#c0ff5799')
  }
  globalThis.IIIRun.runner(c,w,box)
  c.restore()
}

Object.assign(globalThis.IIIRun ??= {}, { draw })
})()
