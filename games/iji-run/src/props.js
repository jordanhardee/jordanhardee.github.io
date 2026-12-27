(() => {
'use strict'
const ink='#100e24', aqua='#6af7f2', lime='#c0ff57', red='#ff5274', orange='#ffbf53'
function train(w,box){
  // A lit carriage for each opened shelter. Doors shut before departure.
  const move=Math.max(0,w.departure-.5)
  const lead=1300+move*move*154
  box(770,211,590,7,ink)
  for(let i=0;i<3;i++){
    const x=lead-i*148, y=154+Math.round(Math.sin(move*23)*Math.min(1,move))
    const lit=w.saved.has(2-i)
    box(x-148,y+44,148,7,ink)
    box(x-142,y,140,56,ink)
    box(x-138,y-3,129,4,ink)
    box(x-139,y+3,134,45,'#454069')
    box(x-139,y+5,134,3,'#837397')
    box(x-139,y+37,134,4,lit?orange:'#8c5772')
    for(let j=0;j<5;j++){
      const a=x-132+j*21
      box(a-1,y+11,19,19,ink)
      box(a,y+12,17,16,lit?'#ffcf85':'#362c50')
      if(lit){
        const h=(i*3+j*7)%5
        box(a+6,y+15+h,6,6,ink)
        box(a+4,y+21+h,10,7-h,ink)
        box(a+1,y+13,2,13,'#fff7b677')
      }
    }
    box(x-28,y+11,19,43,ink)
    const door=lit ? Math.min(9,Math.floor(w.departure*20)) : 9
    box(x-27,y+12,door,41,'#756488')
    box(x-10-door,y+12,door,41,'#756488')
    for(const a of [x-122,x-30]){
      box(a-6,y+53,13,10,ink)
      box(a-2,y+55,5,5,'#5f5476')
    }
    if(i===0){
      for(let j=0;j<8;j++) box(x+j*3-2,y+6+j*5,4,47-j*5,ink)
      box(x+15,y+41,6,4,'#fff4b0')
    }
  }
}
function props(c,w,box){
  const l=w.level
  if(l.shelters) train(w,box)
  const label=(x,y,s,color=aqua)=>{
    c.font='bold 8px monospace'
    c.textAlign='center'
    const width=s.length*5+6
    box(x-width/2,y-8,width,11,ink)
    c.fillStyle=color
    c.fillText(s,x,y)
  }
  for(const [x,y,b] of l.balconies||[]){
    box(x,y,b,9,ink)
    box(x,y,b,2,orange)
    for(let n=4;n<b-4;n+=9) box(x+n,y+4,5,2,'#946788')
    box(x+4,y+9,3,9,ink)
    box(x+b-6,y+9,3,9,ink)
  }
  if(l.bridge){
    const {pad:[x,y],deck:[left,top,width]}=l.bridge
    box(x-18,y-2,36,3,w.linked?lime:aqua)
    for(let i=0;i<3;i++){
      const a=x-7+i*6
      const color=w.linked?lime:aqua
      box(a,y-8,2,6,color)
      box(a+2,y-6,2,2,color)
    }
    if(!w.linked) label(x+33,y-16,'RELAY')
    for(let i=0;i<width;i+=6){
      const pulse=(Math.floor(w.time*16)-i/6)%9===0
      if(w.linked){
        box(left+i,top,6,9,ink)
        box(left+i,top,6,2,pulse?'white':aqua)
        box(left+i+1,top+4,4,3,pulse?lime:'#287390')
      }else box(left+i,top,pulse?4:2,2,pulse?aqua:'#ffffff77')
    }
  }
  if(w.trainer){
    const {x,y,done,timer}=w.trainer
    const color=done?lime:aqua
    box(x-7,y-27,14,27,ink)
    box(x-6,y-22,12,17,'#2e466c')
    box(x-10,y-17,12,8,ink)
    box(x-9,y-15,10,4,color)
    box(x-6,y-26,12*(done?1:1-timer/2.35),2,color)
    label(x-61,y-64,done?'ONLINE':'TEST',color)
  }
  // Only the illuminated, striped deck is solid. Dots show the route
  // and a matching beacon marks the attached landing.
  for(const f of w.lifts){
    const {x,y,base,floor,end,top,progress,duration}=f
    const docked=progress===duration
    const phase=Math.floor(w.time*36)%12
    for(const dx of [-23,22]){
      box(base+dx-1,top+7,4,floor-top-7,'#15162c99')
      box(base+dx,top+7,1,floor-top-7,'#8986a8')
    }
    // A telescoping column makes the deck distinct from the background.
    if(y<floor){
      box(base-7,y+6,14,floor-y,ink)
      box(base-5,y+6,10,floor-y,'#425271')
      box(base-4,y+6,2,floor-y,'#8ea2b5')
      for(let h=14;h<floor-y;h+=16) box(base-6,y+h,12,2,ink)
    }
    for(let h=phase;h<floor-y;h+=12){
      box(base-1,floor-h,3,3,aqua)
    }
    for(let d=phase;d<end-base;d+=12) box(base+d,top+4,3,3,aqua)
    for(let n=0;!progress && n<3;n++){
      const h=floor-22-10*n
      for(let j=0;j<5;j++){
        const color=(n===Math.floor(w.time*4)%3)?'white':aqua
        box(base-j,h+j,2,2,color)
        box(base+j,h+j,2,2,color)
      }
    }
    box(base-30,floor,60,3,'#26528c')
    box(end+31,top-14,3,14,ink)
    box(end+31,top-14,3,5,docked?lime:aqua)
    label(end+41,top-50,f.sign+' →',docked?lime:aqua)
    box(x-30,y-1,60,11,ink)
    box(x-29,y,58,3,docked?lime:aqua)
    box(x-27,y+4,54,5,'#345787')
    for(let i=-25;i<26;i+=8){
      box(x+i,y+4,4,2,orange)
      box(x+i-2,y+6,4,2,orange)
    }
    for(const dx of [-30,25]){
      box(x+dx,y,5,9,ink)
      box(x+dx+1,y+1,3,6,'white')
    }
    if(!progress && Math.abs(w.x-base)<102 && w.y>top+36){
      const unpowered=f.needsPower && !w.linkedRelays.has(0)
      label(base,floor-51,unpowered?'POWER RELAY ←':'STAND HERE',unpowered?orange:aqua)
    }
    if(docked){
      for(let j=-4;j<=4;j++) box(end+17-Math.abs(j),top-12+j,3,2,lime)
    }
  }
  if(l.poster && !w.poster){
    const [x,y]=l.poster
    const color=l.shelters?aqua:l.vents?red:orange
    box(x-11,y-31,22,31,ink)
    box(x-9,y-29,18,27,'#ffefa8')
    box(x-8,y-28,16,21,color)
    box(x-2,y-25,7,7,'#fff6c9')
    for(let j=0;j<8;j++){
      const h=l.shelters?7:3+((j*7)%11)
      box(x-8+2*j,y-7-h,2,h,ink)
      if(l.shelters && j%2)box(x-8+2*j,y-13,2,2,orange)
    }
    box(x-7,y-5,10,1,ink)
    const star=y-35+Math.sin(w.time*5)*2
    box(x-3,star,7,1,'white')
    box(x,star-3,1,7,'white')
  }
  if(w.catches.length){
    // Teach one action at a time and clear the prompt as soon as it works.
    if(!w.blocks[0].used && w.x>10 && w.x<105 && w.y>185)
      label(86,154,'↑ JUMP',orange)
    if(w.x>185 && w.x<288 && w.y>143){
      const drone=w.drones.find(d=>d.home===278)
      if(drone) label(drone.x,drone.y-38,'↓ STOMP',lime)
    }
  }
  for(const {left,right,y} of w.catches){
    const occupied=w.ground && w.x>=left && w.x<=right && w.y===y
    for(let x=left;x<right;x++){
      const h=Math.abs((x-left)%8-4)
      box(x,y,1,2,occupied?lime:aqua)
      box(x,y+3+h,1,1,'#6598bb')
      box(x,y+7-h,1,1,'#6598bb')
    }
    if(occupied) label((left+right)/2,y-44,'JUMP ↗',lime)
  }
  if(l.gate && !w.open){
    const [x,y]=l.gate
    box(x-5,0,14,y,ink)
    for(let j=0;j<y-4;j+=9) box(x-3,j,10,5,'#8a405a')
    box(x-7,0,2,y,red)
    label(x,y-49,'LOCK',orange)
  }
  function terminal([x,y],title,color){
    box(x-9,y-34,18,34,ink)
    box(x-7,y-32,14,18,color)
    box(x-5,y-30,10,14,'#163443')
    box(x-4,y-24,8,2,color)
    box(x-1,y-27,2,8,color)
    box(x-6,y-9,12,2,color)
    label(x,y-39,title,color)
  }
  if(l.gate && !w.open) terminal([l.gate[0]-17,l.gate[1]],'LINK',orange)
  l.breakers?.forEach((spot,i)=>{
    const off=i<w.disabledBreakers
    terminal(spot,off?'OFF':'BREAKER '+(i+1),off?lime:i===w.disabledBreakers?orange:'#7a7692')
  })
  l.relays?.forEach((spot,i)=>{
    terminal(spot,w.linkedRelays.has(i)?'POWER ON':i===0?'LOWER RELAY':'UPPER RELAY',w.linkedRelays.has(i)?lime:orange)
  })
  if(l.range && (w.rangeCleared || w.turrets.some(t=>t.home===l.range[2]))){
    terminal(l.range,w.rangeCleared?'TEST PASSED':w.rangeArmed?'TEST LIVE':'WEAPON TEST',w.rangeCleared?lime:aqua)
  }
  if(l.station) terminal(l.station,'CYBORG',lime)
  for(const [i,[x,y]] of (l.shelters||[]).entries()){
    const saved=w.saved.has(i)
    box(x-22,y-49,44,49,ink)
    box(x-19,y-45,38,44,saved?'#386572':'#523852')
    if(!saved) for(let j=0;j<5;j++) box(x-17,y-40+8*j,34,3,'#966078')
    box(x-16,y-47,32,2,saved?lime:orange)
    label(x,y-54,saved?'SAFE':'POD 0'+(i+1),saved?lime:orange)
    if(saved) for(let k=0;k<2;k++){
      const xx=x-9+17*k
      box(xx-4,y-14,9,14,ink)
      box(xx-6,y-22,12,10,ink)
      box(xx-3,y-18,5,2,orange)
    }
  }
  for(const [i,[x,y]] of (l.vents||[]).entries()){
    const phase=globalThis.IIIRun.ventPhase(w,i)
    box(x-16,y,32,5,ink)
    for(let j=-13;j<=13;j+=4){
      box(x+j,y,2,4,w.cooled?aqua:phase>1.4?orange:'#a96750')
      if(phase>2.2){
        const h=36+6*Math.sin(w.time*29+j)
        box(x+j,y-h,4,h,'#ff5833')
        box(x+j,y-h*.68,3,h*.68,'#ffe481')
      }
    }
    if(phase>1.4 && phase<=2.2) label(x,y-17,'!',orange)
  }
  for(const {x,y:floor,kind} of w.items){
    const y=floor-15+Math.sin(w.time*3+x)*2
    if(kind==='nano'){
      box(x-5,y-7,10,14,ink)
      box(x-7,y-5,14,10,ink)
      box(x-3,y-5,6,10,aqua)
      box(x-5,y-3,10,6,aqua)
      box(x-2,y-2,4,4,'#2085df')
    } else if(kind==='med' || kind==='armor'){
      box(x-8,y-8,16,16,ink)
      const color=kind==='med'?red:lime
      box(x-6,y-2,12,4,color)
      box(x-2,y-6,4,12,color)
    } else {
      box(x-13,y-7,26,15,ink)
      box(x-10,y-4,20,3,orange)
      box(x-7,y-1,4,6,orange)
      box(x+1,y,6,3,orange)
      label(x,y-12,kind.toUpperCase(),orange)
    }
  }
  for(const t of w.turrets){
    if(t.destination!==undefined){
      const height=28*(1-t.relocation/.52)
      box(t.destination-11,t.y-height,22,2,aqua)
      box(t.destination-11,t.y-height,1,height,aqua)
      box(t.destination+10,t.y-height,1,height,aqua)
    }
    if(t.aim!==undefined) for(let r=14;r<310;r+=9){
      box(t.x+r*Math.cos(t.aim),t.y-13+r*Math.sin(t.aim),3,1,t.timer<.16?'#ffec97':'#ff7395b0')
    }
    const dir=w.x<t.x?-1:1
    const x=t.x,y=t.y
    if(t.kind==='bulwark'){
      const plating=t.aim===undefined
      for(const side of [-1,1]){
        box(x+side*13-5,y-23,10,22,ink)
        box(x+side*13-3,y-(plating?21:28),6,16,plating?'#ad8cbc':orange)
      }
    }
    if(t.kind==='hunter'){
      box(x-16,y-18,32,7,'#33566c')
      box(x-15,y-11,5,4,aqua)
      box(x+10,y-11,5,4,aqua)
    }
    box(x-11,y-24,22,24,ink)
    box(x-8,y-21,16,12,t.flash?'white':'#854a69')
    box(x-5,y-18,10,3,red)
    box(x+(dir<0?-20:5),y-14,15,6,ink)
    box(x+dir*19,y-13,3,3,t.timer<.55?orange:red)
    box(x-10,y-28,20,2,ink)
    box(x-10,y-28,20*t.hp/(t.kind==='bulwark'?7:3),2,red)
    if(w.rangeArmed && t.home===l.range[2]) label(x,y-35,'REFLECT',aqua)
    else if(t.timer<.55) label(x,y-30,'!',orange)
  }
  if(w.boss || w.standby) globalThis.IIIRun.renderGuardian(w,box,label)
  for(const b of w.hostile){
    box(b.x-4,b.y-4,8,8,ink)
    box(b.x-3,b.y-3,6,6,b.source && b.source===w.trainer?aqua:red)
    box(b.x-1,b.y-1,2,2,'white')
  }
}
globalThis.IIIRun.props=props
})()
