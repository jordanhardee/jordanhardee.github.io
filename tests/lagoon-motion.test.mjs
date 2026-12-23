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
