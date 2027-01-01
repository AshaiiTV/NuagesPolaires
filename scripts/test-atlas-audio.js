'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {mix,strike,themeFor,crescendo}=require('../assets/js/atlas-audio');
const {siteParents}=require('../assets/js/atlas-lieux');
const browser={};
const file=require.resolve('../assets/js/cartes-meteo');
require('node:vm').compileFunction(require('node:fs').readFileSync(file,'utf8'),['window'],{filename:file})(browser);
const meteo=browser.NPAtlasMeteo;

const zones=[
  ['foret',13,0,39,28],['cite',-45,-12,39,33],
  ['canyon',4,36,64,23],['marais',8,-39,39,17]
].map(([climateKey,x,z,rx,rz])=>({climateKey,x,z,rx,rz,amount:1}));
const falls=[{x:1,z:14},{x:0,z:58.5},{x:-66.6,z:28}];
const hear=(frame={})=>mix({x:13,z:0,span:40,azimuth:0,night:0,dusk:0,zones,falls,...frame});
const sky=(weather,now=Date.UTC(2026,6,1))=>zones.map(area=>({
  ...area,state:meteo.sample(area.climateKey,now,'auto',weather)
}));

test('Atlas · le survol fait varier le vent, les roseaux et la vie en forêt',()=>{
  const [woods,city,canyon,swamp]=zones.map(({x,z})=>hear({x,z}));
  assert.ok(woods.feuilles>city.feuilles && woods.oiseaux>city.oiseaux);
  assert.ok(canyon.vent>woods.vent && swamp.roseaux>canyon.roseaux);
  const storm=hear({zones:sky('storm')});
  assert.ok(storm.vent>woods.vent && storm.oiseaux<woods.oiseaux);
});

test('Atlas · au crépuscule les ambiances se croisent et le timbre de la musique change',()=>{
  const day=hear(),twilight=hear({night:.5,dusk:1}),night=hear({night:1});
  assert.equal(day.nuit,0);
  assert.equal(night.oiseaux,0);
  assert.ok(day.oiseaux>twilight.oiseaux && twilight.oiseaux>0);
  assert.ok(night.nuit>twilight.nuit && twilight.nuit>0);
  assert.ok(day.cutoff>twilight.cutoff && twilight.cutoff>night.cutoff);
  assert.ok(twilight.aurore>day.aurore && day.aurore>0);
});

test('Atlas · la cascade suit la rotation et s’éloigne quand la caméra prend de la hauteur',()=>{
  const edge={x:-8,z:14},close=hear(edge),turn=hear({...edge,azimuth:Math.PI});
  assert.ok(close.pan>0 && turn.pan<0);
  assert.equal(close.cascade,turn.cascade);
  assert.ok(close.cascade>hear({...edge,span:220}).cascade);
  assert.ok(close.cascade>hear({x:-42,z:14}).cascade);
});

test('Atlas · aucun indice sonore des régions encore sous la brume',()=>{
  const hidden={climateKey:'north',x:13,z:0,rx:40,rz:40,amount:0,state:sky('storm')[0].state};
  assert.deepEqual(hear({zones:[...zones,hidden]}),hear());
  const revealed=amount=>hear({zones:[...zones,{...hidden,amount}]}).cascade;
  assert.ok(revealed(1)>revealed(.8) && revealed(.8)>revealed(0));
  const unknown=hear({zones:[],falls:[]});
  for(const key of ['feuilles','cascade','oiseaux','nuit','roseaux','pluie','canopee'])assert.equal(unknown[key],0);
  assert.ok(Object.values(unknown).every(Number.isFinite));
});

test('Atlas · gouttes sous les arbres, averse à découvert et ciel sans pluie',()=>{
  const zones=sky('rain'),woods=hear({zones}),canyon=hear({zones,x:4,z:36});
  assert.ok(woods.canopee>canyon.canopee && canyon.pluie>woods.pluie);
  assert.ok(hear({zones:sky('storm')}).pluie>woods.pluie);
  assert.ok(hear({zones,span:230}).canopee<woods.canopee);
  assert.ok(hear({zones,night:1}).nuit<hear({zones:sky('clear'),night:1}).nuit);
  for(const weather of ['snow','mist','clear']){
    const sound=hear({zones:sky(weather)});
    assert.equal(sound.canopee,0);
    assert.equal(sound.pluie,0);
  }
});

test('Atlas · le vent monte avant le seuil d’orage sans avancer les gouttes',()=>{
  const hour=Date.UTC(2026,6,1,0,10,40);
  const forest=sky('auto',hour)[0];
  assert.notEqual(forest.state.weather,'storm');
  assert.ok(forest.state.approach>.8);
  const before=hear({zones:[forest]});
  const neutral=hear({zones:[{...forest,state:{...forest.state,approach:0}}]});
  assert.ok(before.vent>neutral.vent && before.feuilles>neutral.feuilles);
  assert.equal(before.pluie,neutral.pluie);
  assert.equal(before.canopee,neutral.canopee);
});

test('Atlas · le tonnerre suit la position et la phase du véritable éclair local',()=>{
  const area=sky('storm')[0],{climateKey:key}=area;
  const {age,index,cycle}=meteo.impulse(key,6);
  const {u,v}=meteo.strikeOffset(index,cycle);
  const frame={seconds:6-age+.3,x:area.x+u*area.rx,z:area.z+v*area.rz,weatherFade:1,zones:[area]};
  assert.ok(meteo.lightning(key,frame.seconds)>.99);
  const local=strike(frame,meteo),far=strike({...frame,x:frame.x+40},meteo);
  assert.equal(local.x,frame.x);
  assert.equal(local.z,frame.z);
  assert.ok(far.due>local.due && local.due>frame.seconds+1 && far.level<local.level);
  for(const patch of [{still:true},{weatherFade:0},{zones:[{...area,amount:0}]},{zones:sky('rain')},
    {seconds:frame.seconds+2},{seconds:frame.seconds-.5}]){
    assert.equal(strike({...frame,...patch},meteo),null);
  }
});

test('Atlas · les thèmes locaux suivent le cadrage et laissent la harpe à distance',()=>{
  const [woods,city,canyon,marsh]=zones.map(({x,z})=>hear({x,z}));
  assert.ok(woods.sylve>.7 && !woods.vestiges && !woods.brumes);
  assert.ok(marsh.brumes>.7 && !marsh.sylve);
  assert.ok(!canyon.vestiges && city.vestiges>.3);
  assert.ok(canyon.canyon>.7 && !city.canyon);
  const distant=hear({span:480});
  assert.equal(distant.sylve,0);
  assert.ok(distant.aurore>woods.aurore);
  const hidden={...zones[3],x:13,z:0,amount:0,state:sky('storm')[0].state};
  assert.deepEqual(hear({zones:[...zones,hidden]}),woods);
});

test('Atlas · la lumière des voiles module le célesta et l’orage prend la priorité',()=>{
  const view={night:1,zones:sky('clear')};
  const dark=hear(view),glow=hear({...view,aurora:.16}),skyline=hear({...view,aurora:1});
  assert.equal(dark.boreale,0);
  assert.ok(glow.boreale>.1 && glow.boreale<skyline.boreale);
  assert.ok(skyline.cutoff>dark.cutoff && skyline.sylve<dark.sylve);
  const storm=hear({...view,zones:sky('storm'),aurora:1});
  assert.ok(storm.tempete>1 && storm.boreale<.01 && storm.aurore<.12);
  assert.equal(hear({...view,zones:sky('rain')}).tempete,0);
  assert.ok(hear({zones:sky('mist')}).sylve<dark.sylve);
  assert.ok(hear({zones:sky('snow')}).sylve<dark.sylve);
});

const regions=['cite','foret','marais','canyon','nord','z1','z2','z3','z4','z5'];
const tunes=regions.map(zone=>themeFor(zone,siteParents));
test('Atlas · la forêt seule conserve son thème et son climat partout sous la brume',()=>{
  const forest={...zones[0],key:'foret'};
  const masked=[...sky('storm').slice(1),{...sky('storm')[0],key:'s03'},{...sky('storm')[0],climateKey:'north'}];
  const frame={span:32,night:0,dusk:0,azimuth:0,falls,zones:[forest,...masked],allowed:new Set(['foret'])};
  for(const {x,z} of [...zones,...falls,{x:180,z:-210}]){
    const sound=mix({...frame,x,z,discovery:{theme:'nord',amount:.9}});
    assert.ok(sound.sylve>.7&&sound.feuilles>.5&&sound.oiseaux>.5);
    for(const key of [...tunes.filter(k=>k!=='sylve'),'cascade','pan','roseaux','pluie','canopee','tempete'])
      assert.equal(sound[key],0,key);
  }
  const storm=mix({...frame,x:13,z:0,zones:sky('storm')});
  assert.ok(storm.tempete>1&&storm.canopee>0);
  const night=mix({...frame,x:13,z:0,night:1});
  assert.ok(night.nuit>.5&&night.oiseaux===0);
  assert.equal(strike({...frame,weatherFade:1},{impulse:()=>assert.fail('Éclair caché')}),null);
});
test('Atlas · le son des régions suit les révélations et les corrections en direct',()=>{
  const allowed=new Set(['foret']);
  const environment=sky('clear').map(a=>({...a,key:a.climateKey}));
  const falls=[{region:'canyon',x:1,z:14},{region:'cite',x:-66.6,z:28}];
  for(const [key,theme] of [['cite','vestiges'],['marais','brumes'],['canyon','canyon']]){
    const {x,z}=environment.find(area=>area.key===key);
    const snapshot=()=>hear({allowed,zones:environment,x,z,falls,discovery:{key,theme,amount:.7}});
    const before=snapshot();
    assert.equal(before[theme],0);
    allowed.add(key);
    const open=snapshot();
    assert.equal(open[theme],crescendo(.7).gain);
    assert.equal(open.roseaux>0,key==='marais');
    assert.equal(open.cascade>0,key!=='marais');
    allowed.delete(key);
    assert.deepEqual(snapshot(),before);
  }
  const frame={allowed,zones:environment,falls};
  const discovery={key:'s03',theme:'sylve',amount:1};
  assert.deepEqual(hear({...frame,discovery}),hear(frame));
  allowed.add('s03');
  assert.equal(hear({...frame,discovery}).sylve,crescendo(1).gain);
  allowed.delete('s03');
  assert.deepEqual(hear({...frame,discovery}),hear(frame));
});
test('Atlas · aucun chargement anticipé et abandon du thème si le MJ corrige pendant le décodage',async()=>{
  const requested=[],playing=new Set(),tick=()=>new Promise(resolve=>setImmediate(resolve));
  let release,frame;
  const param=()=>({setTargetAtTime(){}});
  const node=()=>({connect(){},disconnect(){},gain:param(),Q:param(),frequency:param(),threshold:param(),knee:param(),ratio:param()});
  class AudioContext{
    currentTime=1;
    createGain=node;
    createBiquadFilter=node;
    createDynamicsCompressor=node;
    async resume(){}
    async close(){}
    async decodeAudioData(key){
      if(key==='vestiges'&&!release)await new Promise(resolve=>{release=resolve;});
      return {key,length:120,sampleRate:10,numberOfChannels:0,duration:12};
    }
    createBufferSource(){
      return {...node(),start(){playing.add(this.buffer.key);},stop(){playing.delete(this.buffer.key);}};
    }
  }
  const context={window:{NPAtlasMeteo:meteo},document:{currentScript:{src:'https://atlas.test/js/atlas-audio.js'}},
    URL,AudioContext,AbortController,clearTimeout,fetch:async url=>{
      const key=new URL(url).pathname.split('/').pop().replace('.mp3','');
      requested.push(key);
      return {ok:true,arrayBuffer:async()=>key};
    }};
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../assets/js/atlas-audio'),'utf8'),context);
  const root={querySelectorAll:()=>[],dataset:{},isConnected:true};
  const audio=context.window.NPAtlasAudio.create(root,()=>frame);
  audio.visible(true);
  audio.toggle();
  await tick();
  const allowed=new Set(['foret']);
  frame={allowed,zones,falls,x:13,z:0,span:36,night:0,dusk:0,azimuth:0,still:true};
  audio.update(true);
  await tick();
  assert.ok(playing.has('sylve'));
  for(const key of ['cascade','roseaux','vestiges','brumes','canyon'])assert.ok(!requested.includes(key),key);
  allowed.add('cite');
  frame.discovery={key:'cite',theme:'vestiges',amount:.3};
  audio.update(true);
  await tick();
  assert.ok(playing.has('cascade')&&requested.includes('vestiges'));
  audio.conceal('cite');
  allowed.delete('cite');
  release();
  await tick();
  assert.ok(!playing.has('vestiges')&&!playing.has('cascade'));
  allowed.add('cite');
  audio.update(true);
  await tick();
  assert.ok(playing.has('vestiges')&&playing.has('cascade'));
  allowed.delete('cite');
  audio.update(true);
  assert.ok(!playing.has('vestiges')&&!playing.has('cascade'));
  audio.dispose();
});

test('Atlas · dix thèmes de région hérités par tous les lieux, y compris les dix du Marais',()=>{
  assert.equal(new Set(tunes).size,10);
  for(const key of regions){
    const climateKey=key==='nord'?'north':key;
    const melody=themeFor(key,siteParents);
    const area={...zones[0],climateKey};
    const solo=hear({zones:[area]});
    assert.ok(solo[melody]>.7);
    for(const other of tunes)if(other!==melody)assert.equal(solo[other],0);
    assert.equal(hear({zones:[{...area,amount:0}]})[melody],0);
    const children=Object.keys(siteParents).filter(site=>siteParents[site]===key);
    assert.equal(children.length,key==='marais'?10:5);
    for(const id of children)assert.equal(themeFor(id,siteParents),melody);
  }
});

test('Atlas · le thème et le filtre s’ouvrent avec le fog, même sous un ciel d’orage',()=>{
  const scene={zones:sky('storm'),night:1,aurora:.9};
  for(const theme of tunes){
    let last=-1,frequency=0;
    for(let i=0;i<=100;i++){
      const amount=i/100;
      const frame=hear({...scene,discovery:{theme,amount}});
      assert.equal(frame[theme],crescendo(amount).gain);
      assert.equal(frame.tempete+frame.boreale,0);
      assert.ok(frame[theme]>last && frame.cutoff>frequency);
      last=frame[theme];frequency=frame.cutoff;
    }
    assert.ok(last>1.5 && frequency>11000);
  }
  assert.ok(hear(scene).tempete>1);
});

test('Atlas · les thèmes restent continus et ne laissent aucun blanc à la frontière',()=>{
  const keys=['aurore',...tunes,'tempete','boreale'];
  let previous;
  for(let i=0;i<=300;i++){
    const t=i/300;
    const sound=hear({zones:sky('clear'),x:13-58*t,z:-12*t,night:t,aurora:t*t});
    assert.ok(keys.every(key=>sound[key]>=0 && Number.isFinite(sound[key])));
    assert.ok(keys.some(key=>sound[key]>.25));
    if(previous)for(const key of keys)assert.ok(Math.abs(previous[key]-sound[key])<.055,key);
    previous=sound;
  }
});
