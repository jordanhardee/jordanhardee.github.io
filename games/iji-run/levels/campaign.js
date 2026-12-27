(() => {
'use strict'
const {relay}=globalThis.IIIRun
// Floors are [left, surface, width]. Items and devices use foot coordinates.
const levels=[relay,{
  id:'1-2',name:'Tasen Conduits',theme:'duct',track:'sec2',title:'3 Cans Later',
  goal:'Descend into the ducts. Crack the shutter at the striped terminal.',
  log:'Maintenance — The freight line still has power. Press down on the blue grate just to the right of this beacon.',
  spawn:[35,119],checkpoint:[488,221],tunnel:[548,221],station:[615,221],finish:1210,
  roofs:[[0,119,175],[175,164,150],[325,221,390],[748,191,167],[950,155,115],[1095,121,199]],
  blocks:[[110,86,'rapid'],[376,186,null],[396,186,null],[416,186,'shield'],[826,159,null]],
  gate:[688,221],items:[[211,164,'scatter'],[306,164,'nano'],[445,221,'nano'],[780,191,'med']],
  patrols:[[274,164,32],[852,191,30],[1013,155,20],[1160,121,25]],
  shards:[[86,92],[182,132],[242,144],[342,184],[395,143],[467,195],[658,194],[799,161],[995,130],[1129,96]]
},{
  id:'2-1',name:'Nanofield Lab',theme:'lab',track:'sec3',title:'Welcome to the Party, Pal',
  goal:'Take the blue lift to the pulse cannon.',
  log:'Lab note — To whoever wakes up next, the platforms still respond to human weight. The guns do not.',
  spawn:[34,227],finish:1230,checkpoint:[628,221],station:[694,221],
  roofs:[[0,227,225],[225,106,217],[474,150,112],[586,221,247],[833,96,184],[1052,128,93],[1175,162,145]],
  trainer:[824,221],
  lifts:[[195,227,195,106,'PULSE'],[803,221,803,96,'ARMOR']],
  blocks:[[86,195,'shield'],[510,117,null],[530,117,null],[969,64,'rapid']],
  patrols:[[386,106,32],[543,150,16],[946,96,17],[1112,128,13]],
  items:[[111,227,'nano'],[274,106,'pulse'],[509,150,'nano'],[746,221,'med'],[876,96,'armor']],
  shards:[[73,201],[193,162],[308,81],[358,80],[493,122],[594,192],[810,152],[907,66],[1090,100],[1208,134]]
},{
  id:'2-2',name:'Tasen Refuge',theme:'refuge',track:'sec4',title:'For Stronger Bones',
  goal:'Open the three shelters. The rescue train leaves from the east platform.',
  log:'Tasen roll call — The youngest keeps counting us. Thirty-six here. One still out on the line.',
  spawn:[30,219],finish:1245,checkpoint:[652,219],station:[694,219],
  roofs:[[0,219,1330]],
  // The shelter balconies are one-way. Dropping off either edge returns to the concourse.
  balconies:[[120,175,90],[225,134,132],[480,169,100],[735,175,80],[830,130,100],[948,91,125]],
  lifts:[[598,219,800,130,'POD 03']],poster:[866,130,'All aboard'],
  shelters:[[297,134],[518,219],[1020,91]],
  blocks:[[414,184,'shield'],[1100,183,'rapid']],
  items:[[67,219,'nano'],[357,219,'nano'],[550,169,'med'],[754,175,'armor'],[1130,219,'pulse']],
  patrols:[[392,219,42],[897,219,48],[1164,219,20]],
  shards:[[144,147],[251,111],[330,104],[448,198],[512,143],[559,195],[760,144],[906,104],[994,61],[1088,194]]
},{
  id:'3-1',name:'Komato Foundry',theme:'forge',track:'sec5',title:'Seven Four',
  goal:'Cross the casting line. Vents glow yellow before they erupt.',
  log:'Shift log — A quiet second after each pour. Long enough to get across. Not long enough to look back.',
  spawn:[30,217],finish:1510,checkpoint:[698,202],station:[744,202],
  roofs:[[0,217,283],[326,190,158],[526,157,112],[680,202,246],[973,166,189],[1208,200,180],[1432,169,160]],
  lifts:[[805,202,945,118,'BYPASS']],poster:[1022,118,'Seven four'],
  vents:[[193,217],[423,190],[866,202],[1028,166],[1297,200]],
  balconies:[[139,169,66],[358,142,62],[975,118,84],[1257,151,80]],
  blocks:[[76,185,'shield'],[730,170,'rapid']],
  items:[[112,217,'pulse'],[346,190,'nano'],[563,157,'nano'],[893,202,'armor'],[1220,200,'med']],
  patrols:[[246,217,14],[574,157,20],[1107,166,25],[1480,169,20]],
  turrets:[[464,190],[1140,166],[1360,200]],
  shards:[[164,146],[274,191],[383,114],[554,130],[722,180],[914,176],[1049,93],[1075,139],[1294,125],[1466,140]]
},{
  id:'3-2',name:'Tor’s Command Deck',theme:'orbit',track:'tor',title:'Tor',
  goal:'Silence the relay guardian. Break its core rings or disable all three breakers under fire.',
  log:'Dan — The ship is tracking the distress frequency. Turn it off and they disappear. So does the only way home.',
  spawn:[36,222],checkpoint:[422,222],station:[485,222],finish:1070,
  roofs:[[0,222,212],[243,182,116],[390,222,765]],
  balconies:[[535,177,85],[646,135,92],[762,95,104]],
  blocks:[[98,190,'shield'],[292,150,'rapid']],
  items:[[158,222,'pulse'],[258,182,'nano'],[397,222,'nano'],[566,177,'armor'],[777,95,'med']],
  patrols:[[299,182,27]],turrets:[[348,182]],boss:[936,222],breakers:[[567,177],[687,135],[838,95]],
  shards:[[116,157],[206,195],[317,150],[443,191],[590,149],[680,107],[799,66],[871,195],[1009,190]]
}]
// Optional branch. Keep the six campaign indices stable for existing saves.
const express={
  id:'2-X',number:'EX',chapter:'Bonus',name:'Night Express',theme:'express',track:'hero3d',title:'Hero (Wretched8 Remix)',
  goal:'Draw the gunship’s fire onto all three trackers.',
  log:'Dan — Once the targeting ring goes red, move. The pilot can’t steer a shot after it locks.',
  spawn:[35,188],checkpoint:[670,176],finish:1415,speed:.8,
  roofs:[[0,188,172],[212,170,192],[449,190,135],[630,176,203],
    [881,150,129],[1053,168,191],[1294,187,197]],
  trackers:[[308,170],[749,176],[1148,168]],
  items:[[62,188,'armor'],[508,190,'nano'],[909,150,'med'],[1309,187,'nano']],
  blocks:[],patrols:[[554,190,13],[981,150,14]],
  shards:[[122,161],[188,132],[264,139],[367,141],[429,120],[570,163],[610,132],
    [804,148],[862,113],[942,122],[1030,97],[1199,137],[1275,117],[1376,154]]
}
// Stable save IDs. The new sectors sit before the existing finale in play order.
const underworks={
  id:'4-1',name:'Signal Underworks',theme:'underworks',track:'dark',title:'Hade Shade',
  goal:'Restore both power relays to open the shuttle doors.',
  log:'The lower relay feeds the lift shaft. The upper one feeds the shuttle.',
  spawn:[36,223],finish:1625,checkpoint:[789,220],station:[850,220],
  roofs:[[0,223,330],[373,197,210],[624,220,316],[986,163,228],[1260,190,460]],
  balconies:[[680,172,111],[836,129,114],[970,121,190],[1340,149,124],[1479,107,118]],
  lifts:[[910,220,956,163,'UPPER RELAY',true]],
  relays:[[505,197],[1060,121]],
  blocks:[[102,190,'shield'],[1154,89,'rapid']],
  patrols:[[218,223,22],[734,220,27],[1360,190,31]],
  turrets:[[485,197,'hunter'],[1140,163,'hunter'],[1570,190,'hunter']],
  items:[[150,223,'pulse'],[400,197,'nano'],[667,220,'nano'],[795,220,'armor'],[1455,190,'med']],
  shards:[[186,194],[324,184],[390,169],[520,168],[576,163],[749,147],[888,104],[1035,97],[1387,125],[1517,82],[1601,162]]
}
const interception={
  id:'4-2',name:'Orbital Interception',theme:'intercept',track:'boss',title:'Face to Face',
  goal:'Cross the weapons deck. Bulwarks open their armor when they aim.',
  log:'Keep above the sweep on the catwalk, or dash a shot back at the gun that fired it.',
  spawn:[35,221],finish:1690,checkpoint:[895,214],station:[955,214],
  roofs:[[0,221,283],[327,186,215],[590,214,470],[1105,178,188],[1340,220,430]],
  balconies:[[158,174,91],[358,138,120],[488,105,109],[628,152,147],[803,166,144],[1137,130,98],[1385,172,116],[1520,128,108]],
  blocks:[[89,188,'shield'],[967,181,'rapid']],
  patrols:[[410,186,26],[688,214,31],[1225,178,24],[1433,220,30]],
  range:[408,138,500],
  turrets:[[500,186,'bulwark'],[817,214,'hunter'],[1180,178,'bulwark'],[1585,220,'bulwark']],
  items:[[131,221,'pulse'],[274,221,'nano'],[682,152,'armor'],[908,214,'med'],[1468,172,'armor']],
  shards:[[188,146],[278,196],[365,110],[530,79],[710,124],[843,139],[1043,185],[1194,101],[1425,146],[1560,101],[1670,190]]
}
const stages=[...levels,express,underworks,interception]
const campaign=[0,1,2,3,4,7,8,5]
campaign.forEach((index,position)=>{
  const level=stages[index]
  level.speed=position*.23
  level.number=String(position+1).padStart(2,'0')
  level.chapter='Sector '+level.number
})
const displayOrder=[0,1,2,3,6,4,7,8,5]
const expressIndex=stages.indexOf(express)
const nextIndex=i=>i===expressIndex?4:campaign[campaign.indexOf(i)+1]??null
function enter(index,from){
  const next=globalThis.IIIRun.createWorld(stages[index])
  if(from){
    for(const k of ['score','lives','small','shield','tommy','god','hp','armor','nano','points','weapon','rescued','peace'])
      next[k]=from[k]
    next.stats={...from.stats}
    next.weapons=[...from.weapons]
  }
  return next
}
Object.assign(globalThis.IIIRun,{levels:campaign.map(i=>stages[i]),stages,campaign,displayOrder,enter,nextIndex,expressIndex})
})()
