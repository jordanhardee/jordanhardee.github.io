// Pose the original fish artwork along a curved spine. During a turn, blend
// into a shaded cross-section so the fish has volume when facing the glass.
(() => {
  const palettes = [
    ['#ff9b87', '#b83029', '#592124'], ['#84dcf9', '#367cc9', '#253956'],
    ['#969aa4', '#494a59', '#22242e'], ['#ffd385', '#ef8229', '#9e3a1f'],
    ['#ffdc9d', '#c38241', '#523823'], ['#a0eacb', '#6a94c7', '#364363'],
    ['#ffe29b', '#9f9a4c', '#473d30'], ['#e2dcdb', '#898391', '#342f3a'],
    ['#c4edac', '#679767', '#50432d']
  ];

  function front(context, h, turn, phase, colors, opacity) {
    const nose = h * .21;
    const [light, mid, dark] = colors;
    context.save();
    context.translate(turn * nose * .5, 0);
    context.globalAlpha = opacity;
    // The paired pectoral fins sweep back independently of the tail.
    for (const side of [-1, 1]) {
      context.save();
      context.rotate(side * (.28 + .13 * Math.sin(phase + side)));
      context.beginPath();
      context.moveTo(side * nose * .55, h * .02);
      context.quadraticCurveTo(side * h * .42, h * .2, side * h * .24, h * .31);
      context.quadraticCurveTo(side * nose, h * .24, side * nose * .55, h * .02);
      context.fillStyle = mid;
      context.fill();
      context.restore();
    }
    const lightField = context.createRadialGradient(-nose * .32, -h * .1, 0, 0, 0, h * .27);
    lightField.addColorStop(0, light);
    lightField.addColorStop(.62, mid);
    lightField.addColorStop(1, dark);
    context.beginPath();
    context.ellipse(0, 0, nose, h * .31, 0, 0, Math.PI * 2);
    context.fillStyle = lightField;
    context.fill();
    for (const side of [-1, 1]) {
      const eye = side * nose * .81;
      context.beginPath();
      context.ellipse(eye, -h * .055, h * .043, h * .049, 0, 0, Math.PI * 2);
      context.fillStyle = dark;
      context.fill();
      context.beginPath();
      context.arc(eye - h * .008, -h * .069, h * .014, 0, Math.PI * 2);
      context.fillStyle = light;
      context.fill();
    }
    context.beginPath();
    context.ellipse(0, h * .125, h * .055, h * .015, 0, 0, Math.PI * 2);
    context.fillStyle = dark;
    context.fill();
    context.restore();
  }

  window.drawAquariumFish = (context, image, crop, fish, w, h, yaw, elapsed, opacity, headOn) => {
    const [sx, sy, sw, sh] = crop;
    const side = Math.cos(yaw);
    const turn = Math.sin(yaw);
    const angle = Math.abs(side);
    const phase = elapsed * (6.2 + Math.min(4, Math.abs(fish.vx) * 75)) + fish.phase;
    const frontMix = headOn ? Math.max(0, Math.min(1, (.37 - angle) / .32)) : 0;
    const profileWidth = w * Math.sqrt(side * side + .045 * turn * turn);
    const strips = 18;
    // The bend grows from the shoulders towards the caudal fin. The same
    // curve drives the vertical flick and the lateral curl seen during yaw.
    const spine = u => {
      const tail = Math.pow(1 - u, 2.4);
      const beat = Math.sin(phase - (1 - u) * 2.8);
      return {
        x: (u - .5) * profileWidth + w * turn * tail * beat * .065,
        y: h * tail * Math.sin(phase - (1 - u) * 3.5) * .15
      };
    };
    context.save();
    context.scale(side < 0 ? -1 : 1, 1);
    context.globalAlpha = opacity * (1 - frontMix * .88);
    for (let i = 0; i < strips; i++) {
      const u = i / strips;
      const a = spine(u), b = spine(u + 1 / strips);
      const stripWidth = Math.max(.25, b.x - a.x);
      context.save();
      context.transform(1, (b.y - a.y) / stripWidth, 0, 1, a.x, a.y);
      context.drawImage(image, sx + u * sw, sy, sw / strips, sh, 0, -h / 2, stripWidth + .45, h);
      context.restore();
    }
    context.restore();
    if (frontMix > 0) front(context, h, turn, phase, palettes[fish.sprite], opacity * frontMix);
  };
})();
