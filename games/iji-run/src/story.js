(() => {
'use strict'
// Each scene uses a quadrant of the illustrated sequence in signal-v2.png.
const themes={
  secintro:'Make Your Mind Up',relay:'Kinda Green',sec2:'3 Cans Later',sec3:'Welcome to the Party, Pal',
  sec4:'For Stronger Bones',sec5:'Seven Four',boss:'Face to Face',tor:'Tor',ending:'Further',
  mainmenu:'Men And You',clear:'Level Clear',darkstroke:'Dark Stroke',lightstroke:'Light Stroke',
  calm:'All That Can Wait',dark:'Hade Shade',sad:'Glass Soldier',asha:'Asha',gameover:'Game over',
  hero3d:'Hero (Wretched8 Remix)',doom:'Doom'
}
const musicCredits={
  mainmenu:'Chris Geehan',boss:'Tom Mauritzon',
  ending:'VNV Nation · Performed by LifeForce',
  hero3d:'Machinae Supremacy · Covered by Captain Goodnight',
  doom:'Chris Geehan & Daniel Remar'
}
const scenes=[
  ['pod','Dan · Medical bay','“Blink twice if you can hear me.” The glass fogs. Two clear circles appear under your fingertips.'],
  ['pod','Iji','“Dan? Why is there a radio in my arm?”'],
  ['city','Dan · Relay District','“It’s a Nanofield. It kept you alive. And someone’s using it to call for help. Follow the green doors. I’ll stay on the line.”'],
  ['train','Unknown voice · Channel 37','“Thirty-four. Thirty-five. Thirty-six…” A child takes a breath. “Can we count you too?”'],
  ['train','Iji · Platform 6','The distress call is Tasen. They’re sheltering in three locked cars. “Tell the driver to wait for me.”'],
  ['earth','Dan · Orbit','“That guardian is following the train’s signal. You can break its core, or climb to the three breakers and put it in standby.”'],
  ['earth','Iji · Open channel','“Thirty-seven,” I say. The child laughs, and a train full of voices starts counting again. This time, they count the stars.'],
  ['train','Dan · Night Express','“There are three trackers on the roof. Stand on each orange pad until the gunship locks on. Then get out of the red zone. Let them shoot their own equipment.”']
]
// Short transmissions run alongside play without covering the action.
const transmissions={
  '1-1':[[95,'DAN','Your Nanogun just lit up on my scanner.'],[865,'CHANNEL 37','…thirty-four… thirty-five…']],
  '1-2':[[185,'IJI','She’s counting people. I can hear them answering.'],[940,'DAN','The signal is coming from under the lab.']],
  '2-1':[[110,'DAN','The blue deck senses weight. Stand on it.'],[735,'CHANNEL 37','The doors won’t open from this side.']],
  '2-2':[[48,'IJI','Knock twice if you can hear me.'],[1060,'DRIVER','I’ll keep the doors open until you give the word.']],
  '3-1':[[100,'DAN','Watch the grates. Yellow means you have a heartbeat to move.'],[953,'IJI','I can hear the wheels through the floor. They made it.']],
  '4-1':[[125,'DAN','The lower relay powers the lift. Hunters blink to the blue outlines after each shot.'],[899,'CHANNEL 37','Can you see the train from up there? We can see your light.']],
  '4-2':[[190,'DAN','The heavy guns open their plating to aim. Your dash can send their shots right back.'],[1170,'IJI','One last door. Keep counting.']],
  '3-2':[[110,'DAN','Cut the three breakers in order. The last one will trigger a final sweep.']]
}
const reports=[
  'DRIVER  /  Three trackers. If they follow us, they find everyone.',
  'CHANNEL 37  /  Was that thunder? It sounded like it was right above us.',
  'IJI  /  One more loud noise. Then I promise you can sleep.',
  'CHANNEL 37  /  I can hear the rain again. Thank you.'
]
function radio(w){
  if(w.ship) return reports[w.ship.disabled]
  if(w.level.id==='3-1' && w.x>=953 && w.rescued<3) return ''
  return (transmissions[w.level.id]||[]).reduce((line,[x,speaker,text])=>
    w.x>=x && w.x<x+455?speaker+'  /  '+text:line,'')
}
const defaults={Left:'KeyA',Right:'KeyD',Jump:'Space',Dash:'KeyZ',Fire:'KeyX',Use:'KeyC',Weapon:'KeyQ',Auto:'KeyF'}
const keyName=key=>key.replace(/^Key/,'').replace(/^Digit/,'')
function read(key){
  try{return JSON.parse(localStorage.getItem('iii-run.v2.'+key))}catch{return null}
}
function save(key,value){
  try{localStorage.setItem('iii-run.v2.'+key,JSON.stringify(value));return true}catch{return false}
}
const retained=['lives','hp','small','shield','armor','score','weapons','weapon','stats','nano','points','tommy','rescued','peace']
function snapshot(w,index){
  const data={index}
  for(const key of retained) data[key]=w[key]
  return JSON.parse(JSON.stringify(data))
}
function checkpoint(w,index){
  return save('sector',snapshot(w,index))
}
Object.assign(globalThis.IIIRun,{scenes,radio,themes,musicCredits,defaults,keyName,read,save,snapshot,checkpoint})
})()
