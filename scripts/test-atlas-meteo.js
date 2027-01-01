'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {compileFunction}=require('node:vm');
const T=require('../assets/vendor/three/three-0.160.1.min.js');

const window={};
const file=require.resolve('../assets/js/cartes-meteo.js');
compileFunction(readFileSync(file,'utf8'),['window'],{filename:file})(window);
const {sample,impulse,strikeOffset,lightning,create}=window.NPAtlasMeteo;
const keys=['cite','foret','marais','canyon','north','z1','z2','z3','z4','z5'];
const factors=['rain','storm','snow','pollen','wind','cloud','mist'];
const start=Date.UTC(2026,0,1);

test('Les saisons suivent les mois UTC et les aperçus ne modifient pas le temps partagé',()=>{
  for(const [month,before,after] of [[2,'winter','spring'],[5,'spring','summer'],[8,'summer','autumn'],[11,'autumn','winter']]){
    const utc=Date.UTC(2026,month,1);
    assert.equal(sample('cite',utc-1).season,before);
    assert.equal(sample('cite',utc).season,after);
  }
  for(const key of keys){
    const live=sample(key,start);
    for(const weather of ['clear','rain','storm','snow','mist']){
      const state=sample(key,start,'spring',weather);
      assert.equal(state.weather,weather);
      assert.equal(state.season,'spring');
      assert.ok(state.label.length&&state.seasonLabel.length);
      assert.equal(state.snow>0,weather==='snow');
      assert.equal(state.rain>0,weather==='rain'||weather==='storm');
      assert.equal(state.storm>0,weather==='storm');
      assert.equal(state.mist>.5,weather==='mist');
    }
    assert.deepEqual(sample(key,start,'auto','auto'),live);
  }
});

test('Les fronts évoluent en continu avec une humidité et une température propres aux biomes',()=>{
  const total={};
  for(const key of keys){
    const sums=total[key]={winterSnow:0,summerSnow:0,mist:0,pollen:0,storm:0};
    for(let i=0;i<720;i++){
      const now=start+i*7*60*1000;
      const winter=sample(key,now,'winter');
      const summer=sample(key,now,'summer');
      const next=sample(key,now+1000,'summer');
      for(const field of factors){
        assert.ok(winter[field]>=0&&winter[field]<=1);
        assert.ok(summer[field]>=0&&summer[field]<=1);
        assert.ok(Math.abs(summer[field]-next[field])<.02,field+' varie trop vite');
      }
      sums.winterSnow+=winter.snow;
      sums.summerSnow+=summer.snow;
      sums.mist+=winter.mist+summer.mist;
      sums.pollen+=summer.pollen;
      sums.storm+=summer.storm;
    }
  }
  assert.ok(total.marais.mist>total.canyon.mist*3);
  assert.ok(total.north.winterSnow>total.north.summerSnow);
  assert.ok(total.north.winterSnow>total.canyon.winterSnow);
  assert.ok(total.foret.pollen>total.cite.pollen);
  assert.ok(total.marais.storm>0);
});

test('Le vent annonce seulement les orages automatiques de chaque biome dans la minute à venir',()=>{
  const summer=Date.UTC(2026,6,1);
  for(const key of keys){
    // Chercher une entrée en orage au pas d’une minute sur les fronts réels.
    let onset=summer;
    while(onset<summer+86400000){
      onset+=60000;
      if(sample(key,onset).weather==='storm'&&sample(key,onset-60000).weather!=='storm')break;
    }
    assert.ok(onset<summer+86400000,key);
    while(sample(key,onset-1000).weather==='storm')onset-=1000;
    assert.equal(sample(key,onset-61000).approach,0);
    let previous=0;
    for(let delay=55;delay>=5;delay-=5){
      const {weather,approach}=sample(key,onset-delay*1000);
      assert.notEqual(weather,'storm');
      assert.ok(approach>previous&&approach<=1,key);
      previous=approach;
    }
    assert.ok(previous>.95);
    assert.equal(sample(key,onset).approach,0);
    for(const mode of ['clear','rain','storm','snow','mist']){
      assert.equal(sample(key,onset-10000,'auto',mode).approach,0);
    }
  }
});

test('Les lueurs d’orage montent et décroissent progressivement, sans rafale',()=>{
  for(const key of keys){
    let previous=0,first=true,last=0;
    for(let i=0;i<60*60;i++){
      const pulse=lightning(key,i/60);
      const {age}=impulse(key,i/60);
      assert.equal(pulse>0,age>0&&age<1.47);
      assert.ok(pulse>=0&&pulse<=1);
      if(i)assert.ok(Math.abs(pulse-previous)<.09);
      if(pulse>.5&&previous<=.5){
        if(!first)assert.ok(i-last>8*60);
        last=i;
        first=false;
      }
      previous=pulse;
    }
    assert.equal(first,false);
  }
});

test('Seules les régions à découvert reçoivent des particules, ancrées au terrain et figées en pause',()=>{
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-90,90,54,-54,1,680);
  const renderer={getDrawingBufferSize:out=>out.set(900,540)};
  scene.add(camera);
  const climate=create({scene,camera,renderer,T});
  const zone={key:'cite',x:-40,y:6,z:-13,rx:33,rz:22,amount:1,state:sample('cite',start,'summer','storm')};
  const hidden={...zone,key:'north',amount:0};
  let time=0;
  while(time<14&&lightning('cite',time)<.9)time+=.01;
  const frame={time,night:.67,retreat:0,zones:[zone,hidden]};
  climate.update(frame);
  const rain=scene.children.find(o=>o.geometry?.isInstancedBufferGeometry);
  const glow=scene.children.find(o=>o.material?.uniforms.pulse);
  assert.equal(scene.children.length,3);
  assert.deepEqual(rain.position.toArray(),[zone.x,zone.y,zone.z]);
  assert.ok(glow.visible&&rain.visible);
  assert.ok(rain.material.depthTest&&glow.material.depthTest);
  const {index,cycle}=impulse(zone.key,time);
  const {u,v}=strikeOffset(index,cycle);
  assert.deepEqual(glow.position.toArray(),[zone.x+u*zone.rx,zone.y+12,zone.z+v*zone.rz]);
  const position=glow.position.clone(),pulse=glow.material.uniforms.pulse.value;
  climate.update(frame);
  assert.deepEqual(glow.position,position);
  assert.equal(glow.material.uniforms.pulse.value,pulse);
  assert.equal(rain.material.uniforms.seconds.value,time);
  climate.update({...frame,reducedMotion:true});
  assert.ok(!glow.visible&&rain.visible);
  climate.update({...frame,retreat:.28});
  const fade=rain.material.uniforms.fade.value;
  assert.ok(fade>0&&fade<1);
  climate.update({...frame,retreat:1});
  assert.ok(!rain.visible&&!glow.visible);
  climate.update({...frame,zones:[hidden]});
  assert.ok(!rain.visible&&!glow.visible);
  climate.update({...frame,zones:[zone,{...hidden,amount:1}]});
  const meshes=scene.children.filter(o=>o.isMesh);
  assert.equal(meshes.length,4);
  const resources=new Set(meshes.flatMap(o=>[o.geometry,o.material]));
  const releases=[];
  for(const resource of resources)resource.addEventListener('dispose',()=>releases.push(resource));
  climate.dispose();
  assert.deepEqual(scene.children,[camera]);
  assert.equal(releases.length,resources.size);
  assert.deepEqual(new Set(releases),resources);
});
