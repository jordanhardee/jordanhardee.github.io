// The three exposures share the same horizon, island and camera. Use image
// coordinates throughout so the lighting follows the crop on portrait screens.
(() => {
  const root = document.documentElement;
  const layer = document.querySelector('.site-matrix-background');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.id = 'lagoon-ocean';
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
    uniform sampler2D day, dusk, dark;
    uniform float t, evening, night, crop, aspect;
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
      float a = k*dot(p,dir)-sqrt(9.81*k)*t+seed;
      return vec3(amp*sin(a),dir*(amp*k*cos(a)));
    }
    void main(){
      vec2 p=vec2(.7+(uv.x-.7)*crop,uv.y);
      vec2 q=p;
      float band=smoothstep(.285,.326,p.y)*(1.-smoothstep(.365,.49,p.y));
      float sand=smoothstep(.94,1.12,p.y+p.x*.39);
      vec3 sea=vec3(0.);
      float focus=0.;
      if(p.y<.322){
        float cloud=1.-smoothstep(.19,.315,p.y);
        float protect=1.-smoothstep(.025,.065,length((p-vec2(.61,.097))*vec2(2.,1.)));
        float island=smoothstep(.56,.625,p.x)*(1.-smoothstep(.79,.855,p.x))*smoothstep(.075,.155,p.y);
        float boat=1.-smoothstep(.022,.062,length((p-vec2(.378,.295))*vec2(2.,1.)));
        q.x-=.008*sin(.074*t+p.y*2.)*cloud*(1.-island)*(1.-protect)*(1.-boat);
        q+=palm(p,vec2(.664,.228),0.)+palm(p,vec2(.731,.229),.48)+palm(p,vec2(.772,.20),1.03);
      }
      if(band>0.){
        vec2 ocean=vec2(p.x*18.,(p.y-.33)*42.);
        sea=swell(ocean,vec2(.89,.456),.64,.075,.8)
           +swell(ocean,vec2(-.63,.777),1.25,.037,2.)
           +swell(ocean,vec2(.32,.947),2.3,.012,4.);
        q.y+=band*(sea.x*.057+sea.z*.008);
        q.x+=band*sea.y*.022;
      }
      if(sand>0.){
        // A gently sloping sand bed seen in perspective. Refracted wave
        // slopes move the light web, with compression brightening its ridges.
        vec2 bed=vec2(p.x*2.-1.,1.)*7./(p.y-.24);
        vec3 rays=swell(bed,vec2(.91,.415),.83,.052,1.)
                 +swell(bed,vec2(-.35,.937),1.39,.031,2.);
        q+=sand*rays.yz*vec2(.021,.041);
        focus=rays.x*sand;
      }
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
      if(band>0.){
        float crosswind=sin(780.*q.y+65.*q.x+2.1*t+sea.y*13.);
        float glint=pow(max(0.,crosswind),8.)*smoothstep(-.08,.08,sea.z);
        float trail=exp(-abs(p.x-sunX+sea.y*.16)*(39.-14.*band));
        color+=band*glint*(.065+trail*(power*1.12+night*.38))*mix(vec3(1.,.83,.48),vec3(.72,.9,1.),night);
        color*=1.+band*sea.z*.71;
      }
      color*=1.+focus*1.08;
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
    for(const name of ['t','evening','night','crop','aspect']) uniforms[name]=gl.getUniformLocation(program,name);
    return true;
  }
  function upload(img,i){
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program,['day','dusk','dark'][i]),i);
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
    gl.uniform1f(uniforms.t,now*.001);
    gl.uniform1f(uniforms.evening,Number(root.style.getPropertyValue('--dusk')));
    gl.uniform1f(uniforms.night,Number(root.style.getPropertyValue('--night')));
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
        const images=await Promise.all(['lagoon','sunset','moonlight'].map(async name=>{
          const img=new Image();
          img.src='assets/aquarium/'+name+'.webp';
          await img.decode();
          return img;
        }));
        images.forEach(upload);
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
