(() => {
'use strict'
// Each one-way roof is [left edge, top, width].
const relay = {
  id:'1-1',name:'Relay District',theme:'sunset',track:'relay',title:'Kinda Green',
  goal:'Find the source of the distress call.',
  log:'Dan — I can hear a child counting between the bursts of static. She gets to thirty-seven and starts over.',
  items:[[225,193,'nano'],[515,208,'nano'],[810,146,'med'],[950,188,'scatter']],
  station:[727,175],
  bridge:{pad:[318,85],deck:[338,106,204]},
  // First practice a jump, then repeat it after an enemy. The third gap is open.
  catches:[[170,236,33],[303,213,39]],balconies:[[540,106,128]],
  // Each lift ends flush with the next walkway. [x, floor, dock X, top, sign]
  lifts:[[510,208,510,106,'POSTER']],poster:[609,106,'Last sunset'],
  spawn: [44, 216],
  finish: 1440,
  checkpoint: [686,175],
  // Center X, underside Y, power
  blocks: [[86,184,'shield'], [568,176,'rapid'], [990,156,'shield'],
           [106,184,null], [588,176,null], [1010,156,null],
           [-108,184,'tommy'],
           [154,129,null],[174,129,null],[224,94,null],[244,94,null],[308,105,null],[328,105,null]],
  // Patrol center X, floor Y, half range
  patrols: [[278,193,12],[401,171,9],[590,208,13],[846,146,18],
            [1014,188,14],[1137,160,8],[1262,192,15],[1399,171,24]],
  roofs: [
    [-168,216,338], [203,193,100], [342,171,71], [465,208,153],
    [657,175,92], [786,146,95], [928,188,116],
    [1080,160,78], [1202,192,90], [1330,171,200]
  ],
  // The first five play a scale. The final three mark the upper path.
  shards: [[136,188],[162,164],[184,147],[209,146],[234,159],
           [382,140],[607,176],[704,144],
           [830,116],[966,158],[1119,130],[1247,158],[1358,136],
           [164,94],[234,59],[318,70]]
}

Object.assign(globalThis.IIIRun ??= {}, { relay })
})()
