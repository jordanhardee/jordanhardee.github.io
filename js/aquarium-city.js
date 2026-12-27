// A distant, hand-drawn Bikini Bottom vignette, clipped by the falling water.
(() => {
  let skyline;
  function makeSkyline() {
    const art = document.createElement('canvas');
    art.width = 420;
    art.height = 155;
    const ctx = art.getContext('2d');
    const shape = (fill, path) => {
      ctx.fillStyle = fill;
      ctx.fill(new Path2D(path));
    };
    // Haze and curved sandbanks below the far-off skyline.
    const mist = ctx.createRadialGradient(210, 102, 5, 210, 102, 210);
    mist.addColorStop(0, '#6eafac99');
    mist.addColorStop(1, '#6eafac00');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, 420, 155);
    shape('#4e7380', 'M4 137Q94 104 170 128Q277 110 412 140Q365 151 210 151Q74 150 4 137Z');
    shape('#83988b', 'M8 138Q101 117 186 136Q277 121 410 140Q341 151 221 151Q70 148 8 138Z');
    // Tin-can buildings with tilted roofs and tiny warm windows.
    const buildings = [[25,89,19,46],[48,76,27,59],[78,96,21,39],[101,57,26,77],
      [129,79,19,56],[149,101,16,35],[287,98,22,38],[312,78,21,57],[337,55,26,78],
      [367,87,24,48],[395,101,15,33]];
    buildings.forEach(([x,y,w,h], i) => {
      shape(i % 2 ? '#678c94' : '#537781', `M${x} ${y}l${w - 3} -6 3 ${h}h${-w - 4}Z`);
      shape('#9db8b2', `M${x - 3} ${y}l${w + 4} -8 1 5 -${w + 4} 8Z`);
      ctx.fillStyle = '#d1c791';
      for (let fy = y + 10; fy < y + h - 5; fy += 13) {
        ctx.fillRect(x + 4, fy, 3, 4);
        ctx.fillRect(x + 11, fy - 2, 3, 4);
      }
    });
    // The rock, the moai and the pineapple sit in front of town.
    shape('#625d69', 'M155 140Q158 112 179 111Q197 114 202 140Z');
    shape('#7e7a84', 'M157 130Q163 113 179 111Q190 113 195 122Q173 116 157 130Z');
    shape('#688c9b', 'M207 143l-2-34 5-6-2-9 6-21q9-9 18-1l7 23-2 12 4 36Z');
    shape('#4a697d', 'M229 80l5 18 9 12-12 2-2 12h-14l-1-4h12l-2-17 4-8Z');
    shape('#455f72', 'M213 96l8-2 2 4-10 2m15-6 8 2 1 5-9-3');
    shape('#c78952', 'M246 141q-8-12-4-29 6-18 21-17 20 2 23 23 2 14-5 23Z');
    shape('#638b74', 'M250 98q-4-16-12-20 11 1 19 10-3-15 2-24 7 9 9 22 6-12 17-15-7 8-8 26Z');
    ctx.strokeStyle = '#8d684d';
    ctx.lineWidth = 1;
    ctx.stroke(new Path2D('M245 112l29 27m-25-36 33 28m-21-33 24 20m-5-11-31 32m21-40-27 29m41-8-20 21'));
    shape('#60949a', 'M255 141v-9a7 7 0 0 1 14 0v9Z');
    shape('#638e95', 'M272 112a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z');
    return art;
  }

  window.drawAquariumCity = (ctx, width, height, level) => {
    if (level <= .44) return;
    skyline ??= makeSkyline();
    const w = Math.min(width * .42, height * .57, 430);
    const h = w * skyline.height / skyline.width;
    const x = width * .025;
    const y = height * .67 - h;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, level * height);
    ctx.clip();
    ctx.globalAlpha = Math.min(.79, (level - .44) * 4);
    ctx.drawImage(skyline, x, y, w, h);
    ctx.restore();
  };
})();
