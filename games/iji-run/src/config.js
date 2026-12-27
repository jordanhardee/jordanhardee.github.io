(() => {
'use strict'
// Distances in canvas pixels, time in seconds
const physics = {
  speed: 128, acceleration: 950, gravity: 780, jump: 303,
  coyoteTime: .085, jumpBuffer: .12, shortJump: 221,
  dashSpeed: 355, dashTime: .14, dashRecharge: 1.05
}

Object.assign(globalThis.IIIRun ??= {}, { physics })
})()
