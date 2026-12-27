(() => {
'use strict'
const ink='#100e25',steel='#9893ba', blue='#78f6ff',lime='#bcff48',gold='#ffc55f'
function runner(c,w,box){
  const dash=w.dashing>0, running=w.ground && Math.abs(w.vx)>15
  const stride=w.stride, crouch=w.land>.045
  const rise=w.vy<0, air=!w.ground
  const lean=dash?6:running?2:0
  const bounce=dash?4:crouch?3:running?Math.round(Math.abs(Math.sin(stride))*1.5):0
  const hip=-12+bounce
  // Draw jointed limbs using pixel steps, keeping the planted foot on the floor.
  function limb(ax,ay,bx,by,width,color){
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(ax-bx),Math.abs(ay-by))))
    for(let j=0;j<=n;j++) box(ax+(bx-ax)*j/n-width/2,ay+(by-ay)*j/n,width,2,color)
  }
  if(w.ground) box(w.x-8,w.y-1,16,2,'#08082199')
  c.translate(Math.round(w.x),Math.round(w.y))
  c.scale(w.face,w.small?2/3:1)
  if(w.shield){
    for(let j=0;j<48;j++){
      const a=w.time+j*Math.PI/24
      box(16*Math.cos(a),-14+18*Math.sin(a),2,2,j%8<5?blue:'#7beaff66')
    }
  }
  if(w.immune && Math.floor(w.time*12)%2) c.globalAlpha=.45
  for(const side of [-1,1]){
    const swing=side*Math.cos(stride)
    const lift=Math.max(0,side*Math.sin(stride))
    let foot=side*3, h=0, knee=side*2
    if(dash){
      foot=side===1?5:-11
      h=side===1?0:2
      knee=side===1?6:-4
    } else if(air){
      foot=side===1?4:-6
      h=side===1?(rise?4:0):(rise?1:5)
      knee=side===1?6:-2
    } else if(running){
      foot=7*swing-1
      h=4*lift
      knee=3*swing+4*lift
    } else if(crouch) knee+=3
    const joint=hip/2-h*.7-1
    limb(side,hip,knee,joint,5,ink)
    limb(knee,joint,foot,-3-h,4,ink)
    box(foot-2,-3-h,7,3,ink)
    limb(knee,joint,foot,-4-h,2,side>0?'#e9e3da':'#9994a0')
    box(foot-2,-4-h,5,3,ink)
    box(foot-1,-2-h,5,1,side>0?steel:'#57537a')
    if(side>0){
      limb(side,hip,knee,joint,3,'#41475a')
      box(knee-1,joint,3,2,steel)
    }
  }
  const shoulder=hip-7
  // Loose hair trails the shoulder and lifts on descent.
  const wind=dash?1:Math.min(1,Math.abs(w.vx)/128)
  const head=shoulder-8+(running||air?0:Math.round(Math.sin(w.time*3)*.55))
  for(let j=0;j<14;j++){
    const edge=lean-4-j*(.16+wind*.84)
    const y=head+4+j*(.83-wind*.54-w.vy*.001)+Math.sin(w.time*9-j*.45)*.8
    box(edge-2,y,6,3,ink)
    box(edge-1,y,4,2,j<8?'#854632':'#63332d')
    box(edge,y,1,1,'#b66b41')
  }
  limb(0,hip,lean,shoulder,9,ink)
  limb(0,hip-1,lean,shoulder,6,'#38914e')
  box(lean,shoulder,3,5,'#84d457')
  box(-4,hip-1,9,2,ink)
  box(lean-5,head+1,10,7,ink)
  box(lean-4,head,8,2,ink)
  box(lean,head+3,5,4,'#ffcc9c')
  box(lean+3,head+4,1,1,ink)
  box(lean-1,head+6,4,2,'#e5a878')
  box(lean-4,head+1,8,2,'#985538')
  box(lean-3,head+1,5,1,'#d08954')
  box(lean-4,head+2,4,6,'#81412c')
  box(lean-1,head+2,3,2,'#985538')
  const recoil=w.kick>0?2:0
  const gun=w.auto?'tommy':w.weapon
  const length={tommy:21,pistol:17,scatter:16,pulse:19}[gun]
  const color={tommy:gold,pistol:blue,scatter:'#ffa451',pulse:lime}[gun]
  const y=-12+Math.round(bounce/2)
  const end=length-recoil
  limb(lean-2,shoulder+1,1,y+1,4,ink)
  limb(lean-2,shoulder+1,0,y,3,'#f1b385')
  limb(0,y,6-recoil,y-1,2,'#ffd39e')
  box(4-recoil,y-3,length-4,5,ink)
  box(5-recoil,y-3,length-7,1,steel)
  box(6-recoil,y-1,length-8,1,color)
  box(4-recoil,y+1,3,3,ink)
  if(gun==='pistol'){
    box(end-5,y-4,6,7,ink)
    box(end-4,y-3,3,2,'#797e88')
    box(7-recoil,y-5,4,2,ink)
  }
  if(gun==='tommy'){
    box(8-recoil,y+1,6,5,ink)
    box(9-recoil,y+2,4,3,'#8374a1')
  } else if(gun==='pulse'){
    box(end-8,y-5,6,9,ink)
    for(let j=0;j<3;j++) box(end-7+2*j,y-3,1,5,lime)
  } else if(gun==='scatter'){
    box(end-6,y+2,7,2,ink)
    box(end-1,y-3,2,6,gold)
  }
  if(w.kick>.025){
    box(end,y-1,gun==='pulse'?10:6,2,color)
    box(end+1,y-3,3,6,'#fffada')
  }
}
globalThis.IIIRun.runner=runner
})()
