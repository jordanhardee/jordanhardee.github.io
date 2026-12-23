// The three exposures share the same horizon, island and camera. Use image
// coordinates throughout so the lighting follows the crop on portrait screens.
(() => {
  const root = document.documentElement;
  const layer = document.querySelector('.site-matrix-background');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.id = 'lagoon-ocean';
  // The glass simulation reports a viewport fraction during both drain and refill.
  let level=.33;
  document.addEventListener('xp:aquarium-drain', ({detail})=>{
    level=detail.stage>=4 ? Math.max(.33,Math.min(1,detail.level)) : .33;
    layer.style.setProperty('--lagoon-level', (level*100)+'%');
  });
  const vertex = `
    attribute vec2 position;
    varying vec2 uv;
    void main(){
      uv = vec2(position.x,-position.y)*.5+.5;
      gl_Position = vec4(position,0.,1.);
    }`;
  const fragment = `
    precision highp float;
    varying vec2 uv;
    uniform sampler2D day, dusk, dark, tones, seabed, flux, wind;
    uniform float t, evening, night, crop, aspect, level;
    const float sunX = .5955;

    // Bend each crown around its own attachment point. Tips yield most,
    // with a shorter, out-of-phase response along the windward fronds.
    vec2 palm(vec2 p,vec2 joint,float phase){
      vec2 r = (p-joint)*vec2(2.,1.);
      float d = length(r);
      float leaf = smoothstep(.004,.041,d)*(1.-smoothstep(.048,.073,d))
                 * (1.-smoothstep(.016,.049,r.y));
      float gust = sin(t*.89+phase)+.35*sin(t*1.79+phase);
      float bend = .039*gust+.016*sin(t*2.3+phase+r.x*103.);
      return leaf*(vec2(-.5*r.y,r.x)*bend+vec2(.00065*gust,0.));
    }
    // Deep water dispersion. Each component returns height and two
    // horizontal slopes, used both for refraction and specular lighting.
    vec3 swell(vec2 p,vec2 dir,float k,float amp,float seed){
      float a = k*dot(p,dir)-sqrt(9.81*k)*(.23*t)+seed;
      return vec3(amp*sin(a),dir*(amp*k*cos(a)));
    }
    vec3 exposure(vec2 coord){
      return mix(mix(texture2D(day,coord).rgb,texture2D(dusk,coord).rgb,evening),
                 texture2D(dark,coord).rgb,night);
    }
    void main(){
      vec2 p=vec2(.7+(uv.x-.7)*crop,uv.y);
      vec2 q=p;
      float drop=level-.33;
      float exposed=smoothstep(0.,.024,drop);
      float waterY=p.y-drop;
      float band=1.-smoothstep(.366,.462,waterY);
      // One stationary floor for the wet and dry views, including the
      // shells, seaweed, coral and channels. Only the light changes.
      vec3 ground=texture2D(seabed,p).rgb;
      float sand=smoothstep(.85,1.10,p.y+p.x*.41+.13*drop)*smoothstep(.331,.385,waterY);
      vec3 sea=vec3(0.);

      if(p.y<.322){
        float cloud=1.-smoothstep(.19,.315,p.y);
        float protect=1.-smoothstep(.025,.065,length((p-vec2(.61,.097))*vec2(2.,1.)));
        float island=smoothstep(.56,.625,p.x)*(1.-smoothstep(.79,.855,p.x))*smoothstep(.075,.155,p.y);
        float boat=1.-smoothstep(.022,.062,length((p-vec2(.378,.295))*vec2(2.,1.)));
        q.x-=.008*sin(.074*t+p.y*2.)*cloud*(1.-island)*(1.-protect)*(1.-boat);
        q+=palm(p,vec2(.664,.228),0.)+palm(p,vec2(.731,.229),.48)+palm(p,vec2(.772,.20),1.03);
      }
      // The water meets the photographic shoreline at a shallow moving edge.
      float horizon=.328+drop+.002*exposed+
        (.0019*sin(42.*p.x-.59*t)+.0012*sin(73.*p.x+.43*t))*(1.+exposed);
      if(level>=1.) horizon=1.02;
      float water=smoothstep(horizon-.002,horizon+.002,p.y);
      vec3 sunlight=texture2D(day,q).rgb;
      vec3 ember=texture2D(dusk,q).rgb;
      vec3 blue=texture2D(dark,q).rgb;
      // Keep direct light separate from the sky exposure. The disk drops
      // behind the wave crest before the moon becomes fully visible.
      float lunar=1.-smoothstep(.015,.063,length((p-vec2(.61,.097))*vec2(2.,1.)));
      float mixNight=mix(night,smoothstep(.53,.92,night),lunar);
      vec3 color=mix(mix(sunlight,ember,evening),blue,mixNight);
      float power=smoothstep(.05,.95,evening)*(1.-smoothstep(.57,.82,night));
      vec2 sun=vec2(sunX,.303+.028*smoothstep(.48,.80,night));
      float r=length((p-sun)*vec2(aspect,1.));
      float sky=1.-smoothstep(.318,.325,q.y);
      float disk=1.-smoothstep(.014,.0155,r);
      float halo=.84*exp(-r*53.)+.32*exp(-r*11.);
      color+=power*sky*halo*vec3(1.,.64,.21);
      color=mix(color,vec3(1.,1.,.93),disk*sky*power);

      vec3 light=mix(mix(vec3(.74,.96,1.),vec3(1.,.76,.42),evening),vec3(.61,.84,1.),night);
      float source=mix(mix(.78,sunX,evening),.61,night);
      // Keep the sky and island anchored. Reveal the ground behind the
      // receding surface, shading the freshly exposed strip of wet sand.
      if(drop>0. && p.y>.268){
        // Discard the daylight blue surrounding the distant palm silhouettes.
        float skyBlue=smoothstep(.055,.20,ground.b-ground.r)*(1.-smoothstep(.322,.33,p.y));
        vec3 tint=mix(mix(vec3(1.),vec3(1.,.69,.48),evening),
                      vec3(.31,.45,.66),night);
        float wet=(1.-smoothstep(0.,.075,horizon-p.y))*(1.-smoothstep(.91,1.,level));
        vec3 land=ground*tint*(1.-.23*wet);
        float islands=.041*smoothstep(.846,.884,p.x);
        color=mix(color,land,(1.-skyBlue)*exposed*smoothstep(.311-islands,.327-islands,p.y));
      }
      if(water>0.){
        // Keep the original water column and the shafts of light. Fade to
        // the diffuse color palette before reaching the old seabed highlights.
        vec2 palette=vec2(p.x,clamp((waterY-.34)/.66,.0625,.9375)/3.);
        vec3 base=mix(mix(texture2D(tones,palette).rgb,
                      texture2D(tones,palette+vec2(0.,1./3.)).rgb,evening),
                      texture2D(tones,palette+vec2(0.,2./3.)).rgb,night);
        float clearWater=smoothstep(.415,.48,waterY)*(1.-smoothstep(.82,.93,p.y+p.x*.41));
        if(drop>0. && clearWater>0.) color=exposure(vec2(p.x,waterY));
        color=mix(color,base,water*(1.-clearWater));
        float depth=max(0.,p.y-horizon);
        float distanceX=p.x-source;
        float beam=exp(-abs(distanceX+.105*depth)*4.3);
        if(band>0.){
          // Project the wave field onto the surface. Long swells advect the
          // short ripples, so the moving reflection breaks up into patches.
          float z=1./(1.+depth*12.);
          vec2 ocean=vec2(distanceX*100.*z,45.*(1.-z));
          // Different wind scales break up the crests into short wavelets.
          vec2 gust=texture2D(wind,(ocean*.33+vec2(.064,-.11)*t)/128.).rg-.5;
          ocean+=gust*2.6;
          sea=swell(ocean,vec2(.41,.912),.69,.068,.8)
             +swell(ocean,vec2(-.63,.777),1.05,.033,2.)
             +swell(ocean,vec2(.18,.984),1.65,.013,4.);
          vec2 drift=ocean+vec2(sea.x*2.,sea.z*3.);
          vec2 slopes=sea.yz+swell(drift,vec2(.52,.854),2.53,.010,1.).yz
            +swell(drift,vec2(-.31,.951),3.75,.005,3.).yz
            +swell(drift,vec2(.94,.341),4.7,.002,7.).yz;
          vec2 capillary=texture2D(wind,(drift*1.68+vec2(.23,.18)*t)/128.).rg-.5;
          vec2 fine=texture2D(wind,(drift*4.4-vec2(.21,.13)*t)/128.).rg-.5;
          slopes=slopes*.68+gust*.083+capillary*.14+fine*.085;
          vec2 delta=slopes-vec2(distanceX*1.65,.026-depth*.4);
          float d=dot(delta,delta);
          float facet=smoothstep(-.105,.11,slopes.y);
          float shine=.14*exp(-d*135.)+.56*exp(-d*1530.);
          // Low-angle sky reflection gives way to transmitted light.
          float fresnel=.28+.72*z*z;
          // Transport fine surface detail with local wave velocity. Two
          // staggered samples hand off at zero weight rather than snapping back.
          float phase=fract(t*.086+.26*gust.x+.08*sin(17.*p.x));
          float other=fract(phase+.5);
          vec2 flow=vec2(.024+.016*gust.y,.014+.008*gust.x);
          vec2 crest=vec2(.02+p.x*.96,.334+depth*.91)
                    +sea.yz*vec2(.019,.021)+vec2(.001,.048)*sea.x;
          vec2 a=crest-flow*(phase-.5);
          vec2 b=crest-flow*(other-.5);
          a.y=max(.332,a.y);
          b.y=max(.332,b.y);
          vec3 detail=mix(exposure(a),exposure(b),smoothstep(.15,.85,abs(phase*2.-1.)));
          color=mix(color,detail,.91*water*band);

          color+=water*band*(color*((facet-.5)*.32-.035)
            +light*fresnel*(shine+.07*facet*facet));
        }
        // Integrate light scattered along a short underwater sightline.
        // Perspective fans the rays outward beneath the sun or moon.
        vec2 ray=vec2(distanceX/(.49+depth)+.1,.19+depth*.09);
        float scatter=texture2D(flux,ray).r*.45
          +texture2D(flux,ray+vec2(.007,.017)).r*.33
          +texture2D(flux,ray+vec2(-.01,.032)).r*.22;
        color+=light*beam*water*(1.-smoothstep(.04,.57,depth))*(.023+.18*scatter);
        if(sand>0.){
          // The beach rises to the right. Project onto that plane, then
          // rotate the wave coordinates away from the screen axes.
          vec2 bed=vec2((p.x-.5)*2.3,1.92)/(p.y+.22*p.x-.355);
          bed=mat2(.86,.51,-.51,.86)*bed;
          vec2 surge=texture2D(wind,(bed*3.2+vec2(.066,-.05)*t)/128.).rg-.5;
          bed+=.074*surge;
          vec2 swellOffset=texture2D(wind,(bed*9.+vec2(.19,-.12)*t)/128.).rg-.5;
          bed+=swellOffset*.022;
          // Give each bundle a soft penumbra as it travels to the floor.
          vec2 radius=vec2(.003,0.);
          float energy=.48*texture2D(flux,bed).r+.13*(
            texture2D(flux,bed+radius).r+texture2D(flux,bed-radius).r+
            texture2D(flux,bed+radius.yx).r+texture2D(flux,bed-radius.yx).r);
          // The seabed has a fixed perspective and physical relief. It is
          // illuminated by the moving flux, never displaced by the waves.
          vec3 tint=mix(mix(vec3(.62,.96,1.12),vec3(.86,.86,.79),evening),
                        vec3(.29,.48,.70),night);
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          float silt=texture2D(wind,bed*.73).r-.5;
          vec3 floorColor=tint*ground*(.78+.34*(ground.r-.55));
          color=mix(color,floorColor,sand*.89);
          color+=sand*((grain-.5)*.023+silt*.012);
          // Uneven illumination from the wave groups above the bottom.
          float soft=texture2D(flux,bed.yx*1.41+vec2(.24,.15)).r;
          energy=energy*(.74+.44*surge.x)+.22*soft;
          float lit=sand*(.54+.46*beam);
          color*=1.-.12*lit;
          color+=lit*light*(energy*.39+energy*energy*.14)*(.35+.74*ground.r);
        }
      }
      color=mix(color,vec3(0.,.141,.294),.5*max(0.,1.-uv.x/.36));
      gl_FragColor=vec4(color,1.);
    }`;

  let gl, program, frame, last=0, failed=false;
  const uniforms={};
  function setup(){
    gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'});
    if(!gl || !gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT).precision) return false;
    program=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    const pos=gl.getAttribLocation(program,'position');
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    for(const name of ['t','evening','night','crop','aspect','level']) uniforms[name]=gl.getUniformLocation(program,name);
    return true;
  }
  function upload(img,i){
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program,['day','dusk','dark','tones','seabed'][i]),i);
  }
  // Forward-project a periodic grid of rays through the wave field. A
  // converging bundle hits fewer texels and forms a bright caustic. Bilinear
  // splatting and two samples per axis prevent single-pixel flicker.
  const N=256, side=N/2, density=new Float32Array(side*side);
  const energy=new Uint8Array(side*side);
  const waves=[[3,1,2.85],[-2,4,2.4],[1,6,1.48],[5,-3,1.83],[8,3,.95],[-4,9,.75],[4,4,1.49],[-7,1,1.15],[2,-8,.84],[9,-5,.57]];
  const dx=new Float32Array(N*N), dy=new Float32Array(N*N);
  const table=new Float32Array(N);
  function projectLight(seconds){
    dx.fill(0); dy.fill(0); density.fill(0);
    for(const [kx,ky,amplitude] of waves){
      const k=Math.hypot(kx,ky);
      const phase=seconds*Math.sqrt(k)*.39;
      for(let i=0;i<N;i++) table[i]=amplitude*Math.cos(i*2*Math.PI/N-phase)/k;
      for(let y=0,i=0;y<N;y++){
        for(let x=0;x<N;x++,i++){
          const slope=table[(kx*x+ky*y)&255];
          dx[i]+=slope*kx;
          dy[i]+=slope*ky;
        }
      }
    }
    for(let y=0,i=0;y<N;y++){
      for(let x=0;x<N;x++,i++){
        const u=x*.5+dx[i]+side, v=y*.5+dy[i]+side;
        const a=u|0,b=v|0,fx=u-a,fy=v-b;
        const l=a&127,r=(a+1)&127,top=(b&127)*side,bot=((b+1)&127)*side;
        density[top+l]+=(1-fx)*(1-fy);
        density[top+r]+=fx*(1-fy);
        density[bot+l]+=(1-fx)*fy;
        density[bot+r]+=fx*fy;
      }
    }
    for(let i=0;i<density.length;i++) energy[i]=Math.min(255,density[i]*11);
    return energy;
  }
  function prepareLight(images){
    const small=document.createElement('canvas');
    small.width=24; small.height=24;
    const ctx=small.getContext('2d');
    ctx.imageSmoothingQuality='high';
    images.slice(0,3).forEach((image,i)=>{
      // Area-average only underwater pixels, excluding the sky and island.
      const cut=Math.ceil(image.height*.34);
      ctx.drawImage(image,0,cut,image.width,image.height-cut,0,i*8,small.width,8);
    });
    upload(small,3);
    upload(images[3],4);
    // Seed once so ripples stay coherent across frames and scene changes.
    const wind=new Uint8Array(128*128*4);
    let seed=7381;
    for(let i=0;i<wind.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      wind[i]=seed>>>24;
    }
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,128,128,0,gl.RGBA,gl.UNSIGNED_BYTE,wind);
    gl.uniform1i(gl.getUniformLocation(program,'wind'),7);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,side,side,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,null);
    gl.uniform1i(gl.getUniformLocation(program,'flux'),6);
  }
  function size(){
    const w=innerWidth,h=innerHeight;
    const scale=Math.min(devicePixelRatio,1800/w,1080/h);
    canvas.width=Math.round(w*scale);
    canvas.height=Math.round(h*scale);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform1f(uniforms.crop,Math.min(1,w/(1.74*h)));
    gl.uniform1f(uniforms.aspect,Math.max(w/h,1.74));
  }
  function draw(now){
    frame=requestAnimationFrame(draw);
    if(now-last<32) return;
    last=now;
    gl.uniform1f(uniforms.level,level);
    gl.uniform1f(uniforms.t,now*.001);
    gl.uniform1f(uniforms.evening,Number(root.style.getPropertyValue('--dusk')));
    gl.uniform1f(uniforms.night,Number(root.style.getPropertyValue('--night')));
    if(level<1) gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,side,side,gl.LUMINANCE,gl.UNSIGNED_BYTE,projectLight(now*.001));
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  let loading=false,ready=false;
  async function sync(){
    cancelAnimationFrame(frame);
    if(failed || calm.matches || root.dataset.aquarium!=='starlight'){
      layer.classList.remove('ocean-ready');
      canvas.remove();
      return;
    }
    if(document.hidden || loading) return;
    if(!ready){
      loading=true;
      try {
        if(!setup()){ failed=true; return; }
        const images=await Promise.all(['lagoon','sunset','moonlight','exposed'].map(async name=>{
          const img=new Image();
          img.src='assets/aquarium/'+name+'.webp';
          await img.decode();
          return img;
        }));
        images.slice(0,3).forEach(upload);
        prepareLight(images);
        ready=true;
      } catch {failed=true;}
      finally {loading=false;}
      return sync();
    }
    size();
    layer.prepend(canvas);
    layer.classList.add('ocean-ready');
    draw(performance.now());
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    failed=true;
    sync();
  });
  canvas.addEventListener('webglcontextrestored',()=>{ready=failed=false; sync();});
  window.addEventListener('resize',()=>{if(ready && canvas.isConnected) size();});
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('aquarium:scene',sync);
  calm.addEventListener('change',sync);
  sync();
})();
