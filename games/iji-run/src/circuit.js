(() => {
'use strict'
// Digits are relays that become passable at that Crack rank.
// A gold contact must be visited before the exit will accept the signal.
const layouts=[
  ['....#....',
   '.##.#.##.',
   'S.1.*.2.E',
   '.#..#..#.',
   '....3....'],
  ['....#....',
   '.#.*#..#.',
   'S1..2..3E',
   '.#..#*.#.',
   '.......#.']
]
function circuit(boss,rank){
  const rows=layouts[boss?1:0]
  const cells=[...rows.join('')].map(s=>s>='1' && s<='3' && Number(s)<=rank?'+':s)
  const start=cells.indexOf('S')
  return {cells,width:rows[0].length,pos:start,path:new Set([start]),
    contacts:new Set(cells.flatMap((s,i)=>s==='*'?[i]:[]))}
}
function route(board,next){
  const {width,pos,cells}=board
  const dx=Math.abs(pos%width-next%width)
  const dy=Math.abs(Math.floor(pos/width)-Math.floor(next/width))
  if(dx+dy!==1 || !cells[next] || '#123'.includes(cells[next])) return 'blocked'
  if(cells[next]==='E' && board.contacts.size) return 'locked'
  board.pos=next
  board.path.add(next)
  if(cells[next]==='E') return 'complete'
  return board.contacts.delete(next)?'contact':'step'
}
Object.assign(globalThis.IIIRun,{circuit,route})
})()
