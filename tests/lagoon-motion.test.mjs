import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Dock zoom and spread remain continuous across every icon boundary',()=>{
  const events={};
  const icons=Array.from({length:9},()=>({
    style:{setProperty(key,val){this[key]=parseFloat(val)}},
    getBoundingClientRect:()=>({top:0,height:50})
  }));
  let frame;
  const dock={children:icons,addEventListener:(key,fn)=>events[key]=fn};
  vm.runInNewContext(read('js/leopard-dock.js'),{
    document:{getElementById:()=>dock},window:{addEventListener(){}},
    requestAnimationFrame:fn=>{frame=fn;return 1},matchMedia:()=>({matches:false})
  });
  const sample=y=>{
    events.pointermove({clientY:y,pointerType:'mouse'});
    frame();
    return icons.flatMap(i=>[i.style['--zoom'],i.style['--spread']/100]);
  };
  for(let y=50;y<450;y+=50){
    const left=sample(y-.01),right=sample(y+.01);
    assert.ok(left.every((v,i)=>Math.abs(v-right[i])<.002));
  }
  assert.equal(sample(225)[8],1.5);
  events.pointerleave();frame();
  assert.ok(icons.every(i=>i.style['--zoom']===.94));
  assert.doesNotMatch(read('css/lagoon.css'),/transition:height/);
});

test('static ocean stays in place for reduced motion or missing WebGL',()=>{
  for(const matches of [true,false]){
    let requests=0;
    const canvas={addEventListener(){},remove(){},getContext(){requests++;return null}};
    const layer={classList:{remove(){}}};
    vm.runInNewContext(read('js/lagoon-ocean.js'),{
      document:{documentElement:{dataset:{aquarium:'starlight'}},querySelector:()=>layer,
        createElement:()=>canvas,addEventListener(){}},
      window:{addEventListener(){}},cancelAnimationFrame(){},
      matchMedia:()=>({matches,addEventListener(){}})
    });
    assert.equal(requests,matches?0:1);
  }
});

test('refracted light moves across fixed floor coordinates and retains stable average energy',()=>{
  const src=read('js/lagoon-ocean.js');
  const project=vm.runInNewContext(src.slice(src.indexOf('  const N='),src.indexOf('  function prepareLight'))+'; projectLight');
  const a=project(3).slice(), b=project(3.5).slice();
  const mean=values=>values.reduce((sum,x)=>sum+x,0)/values.length;
  assert.ok(a.some(x=>x>200) && a.some(x=>x<20));
  assert.ok(Math.abs(mean(a)-mean(b))<3);
  assert.ok(mean(a.map((x,i)=>Math.abs(x-b[i])))>8);
  assert.deepEqual(project(3),a);
});

test('lagoon renderer and motion fallback track the glass through collapse and refill',()=>{
  const events={};
  const values={};
  const layer={classList:{add(){},remove(){}},style:{setProperty:(key,v)=>values[key]=v}};
  const src=read('js/lagoon-ocean.js');
  const scope={document:{documentElement:{dataset:{aquarium:'starlight'}},querySelector:()=>layer,
    createElement:()=>({}),addEventListener:(key,fn)=>events[key]=fn},matchMedia:()=>({matches:false})};
  const current=vm.runInNewContext(src.slice(0,src.indexOf('  const vertex ='))+'return ()=>level;})();',scope);
  for(const [stage,level,expected] of [[3,0,.33],[4,.57,.57],[5,1.05,1],[6,1,1],[6,.72,.72],[7,.33,.33],[0,0,.33]]){
    events['xp:aquarium-drain']({detail:{stage,level}});
    assert.equal(current(),expected);
    assert.equal(values['--lagoon-level'],expected*100+'%');
  }
});

test('the tray slider overrides the time of day until it is handed back to the clock',()=>{
  const node=()=>({hidden:true,disabled:true,value:'',on:{},attrs:{},
    addEventListener(type,fn){this.on[type]=fn},setAttribute(k,v){this.attrs[k]=v},focus(){},contains:()=>false});
  const nodes=Object.fromEntries(['toggle','popup','slider','readout','reset'].map(id=>['xp-time-'+id,node()]));
  const vars={};
  class Clock { getHours(){return 12} getMinutes(){return 0} }
  vm.runInNewContext(read('js/lagoon-clock.js'),{Date:Clock,setInterval(){},document:{
    documentElement:{style:{setProperty:(k,v)=>vars[k]=v}},getElementById:id=>nodes[id],addEventListener(){}}});
  const {'xp-time-toggle':toggle,'xp-time-popup':popup,'xp-time-slider':slider,'xp-time-readout':readout,'xp-time-reset':reset}=nodes;
  assert.deepEqual([vars['--dusk'],vars['--night'],slider.value],[0,0,'720']);
  toggle.on.click();
  assert.equal(popup.hidden,false);
  slider.value='1380'; slider.on.input();
  assert.deepEqual([vars['--night'],readout.textContent,reset.disabled],[1,'11:00 PM',false]);
  reset.on.click();
  assert.deepEqual([vars['--night'],readout.textContent,reset.disabled],[0,'12:00 PM',true]);
});
