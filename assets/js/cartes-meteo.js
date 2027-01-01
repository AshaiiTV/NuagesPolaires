/* Météo de l'atlas. L'heure UTC pilote les fronts, le temps d'animation
 * de la maquette pilote les particules et les éclairs. */
(() => {
  'use strict';
  const clamp=x=>Math.max(0,Math.min(x,1));
  const mix=(a,b,u)=>a+(b-a)*u;
  const smooth=(a,b,x)=>{
    const u=clamp((x-a)/(b-a));
    return u*u*(3-2*u);
  };
  function random(n,seed) {
    let v=Math.imul(n,0x9e3779b1)^Math.imul(seed,0x85ebca77);
    v=Math.imul(v^(v>>>16),0x7feb352d);
    v=Math.imul(v^(v>>>15),0x846ca68b);
    return ((v^(v>>>16))>>>0)/4294967296;
  }

  // Combinaisons de masses d'air. Aucune coordonnée ni description de
  // scène privée n'est requise pour calculer le climat d'une direction.
  //                   pluie, froid, brume, orages, poussières végétales
  const profiles={
    cite:  [.47,.68,.26,.43,.26],
    foret: [.53,.44,.47,.42,1.0],
    marais:[.69,.34,.98,.46,.39],
    canyon:[.22,.13,.06,.65,.38],
    north: [.58,.86,.54,.32,.11],
    z1:    [.52,.60,.39,.45,.22],
    z2:    [.51,.41,.38,.38,.92],
    z3:    [.66,.46,.77,.44,.55],
    z4:    [.20,.15,.07,.63,.40],
    z5:    [.58,1.0,.48,.21,.08]
  };
  const names=Object.keys(profiles);
  const seasons={winter:'Hiver',spring:'Printemps',summer:'Été',autumn:'Automne'};
  const quarters=Object.keys(seasons);
  const labels={clear:'Ciel clair',rain:'Pluie',storm:'Orage',snow:'Neige',mist:'Brume'};
  const frontMs=20*60*1000;
  function stateAt(index,now,season,weather) {
    const [wet,cold,damp,electric,drift]=profiles[names[index]];
    const selected=Object.hasOwn(seasons,season);
    if(!selected)season=quarters[Math.floor(((new Date(now).getUTCMonth()+1)%12)/3)];
    // Le même front traverse tous les biomes en quelques minutes. Une part
    // de variation locale conserve des temps distincts sous le même ciel.
    const t=now/frontMs-index*.036;
    const slot=Math.floor(t),u=smooth(0,1,t-slot);
    function air(offset) {
      const field=k=>.62*random(k,offset)+.38*random(k,offset+31+index*7);
      return mix(field(slot),field(slot+1),u);
    }
    const pressure=air(11),humidity=air(12),heat=air(13),breeze=air(14);
    const winter=+(season==='winter'), autumn=+(season==='autumn');
    const summer=+(season==='summer'), spring=+(season==='spring');
    const front=.70*pressure+.30*humidity+.54*(wet-.44)+autumn*.061+spring*.041-summer*.04;
    const water=smooth(.48,.78,front);
    const freeze=smooth(.40,.81,cold-heat*.31+.39*winter-.46*summer-.21*spring-.16*autumn);
    const charge=pressure+.40*(electric-.48)+.055*summer-.035*autumn-.27*winter;
    let storm=water*(1-freeze)*smooth(.61,.86,charge);
    let rain=water*(1-freeze),snow=water*freeze;
    let mist=clamp(damp*(.20+1.24*humidity+.16*autumn-.31*summer-.40*breeze));
    let cloud=clamp(.06+.86*smooth(.17,.79,front)+mist*.23);
    if(Object.hasOwn(labels,weather)){
      storm=+(weather==='storm');
      rain=storm||+(weather==='rain')*(.62+.36*wet);
      snow=+(weather==='snow')*(.64+.34*cold);
      mist=weather==='mist' ? .78+.21*damp : .12*damp*rain;
      cloud=clamp(.085+.81*storm+.66*rain+.74*snow+.61*mist);
    }else{
      weather=storm>.28?'storm':snow>.18&&snow>rain?'snow':rain>.19?'rain':mist>.48?'mist':'clear';
    }
    const wind=clamp(.06+.52*breeze+.48*storm+.14*rain+.11*autumn);
    const pollen=clamp(drift*(.92*spring+.56*summer+.84*autumn)*(1-Math.max(snow,rain,mist*.9)));
    const label=weather==='clear'&&cloud>.48?'Nuageux':labels[weather];
    return {season,seasonLabel:seasons[season],weather,label,cloud,mist,rain,storm,snow,pollen,wind};
  }

  function sample(key,epochMs,season='auto',weather='auto') {
    const now=Number.isFinite(epochMs)?epochMs:Date.now();
    const index=Math.max(0,names.indexOf(key));
    const state=stateAt(index,now,season,weather);
    state.approach=0;
    if(Object.hasOwn(labels,weather)||state.weather==='storm')return state;
    // Le vent sonore annonce le seuil réel du front local, sans modifier
    // le vent des particules. Rechercher aussi les orages brefs dans la minute.
    const stormAt=delay=>stateAt(index,now+delay,season,weather).weather==='storm';
    const step=15000,horizon=60000;
    for(let delay=step;delay<=horizon;delay+=step){
      if(!stormAt(delay))continue;
      let lo=delay-step,hi=delay;
      while(hi-lo>500){
        const mid=(lo+hi)/2;
        if(stormAt(mid))hi=mid;
        else lo=mid;
      }
      state.approach=1-smooth(0,horizon,hi);
      break;
    }
    return state;
  }

  // Une seule décharge par cycle, décalée d'une région à l'autre.
  // La lumière monte progressivement puis s'estompe en plus d'une seconde.
  function impulse(key,time) {
    const index=Math.max(0,names.indexOf(key));
    const t=(time+index*3.1+2.7)/14;
    const cycle=Math.floor(t);
    return {age:(t-cycle)*14-1.6-4.8*random(cycle,61+index),cycle,index};
  }
  function strikeOffset(index,cycle) {
    return {u:random(cycle,142+index)-.5,v:random(cycle,192+index)-.5};
  }
  function lightning(key,time) {
    const {age}=impulse(key,time);
    return smooth(0,.29,age)*(1-smooth(.29,1.47,age));
  }

  // Les gouttes, flocons et feuilles partagent une géométrie instanciée.
  // Une trajectoire débute au-dessus de la canopée et disparaît dans le sol.
  const windVertex=`
    attribute vec4 seed;
    uniform float seconds,phase,wind,night,fade,pixels,autumn,dust;
    uniform vec2 radius;
    uniform vec3 density;
    varying vec4 tint;
    varying vec2 point;
    varying float kind;
    void main(){
      float rain=1.-step(.55,seed.w);
      float snow=step(.55,seed.w)-step(.90,seed.w);
      float leaf=step(.90,seed.w);
      kind=snow+2.*leaf;
      float intensity=dot(density,vec3(rain,snow,leaf));
      float chance=fract(37.39*seed.w+12.83*seed.z);
      float weight=smoothstep(chance*.87,chance*.87+.13,intensity)*fade;
      if(weight<.003){gl_Position=vec4(2.,2.,2.,1.);return;}
      float grain=fract(seed.x*48.1+seed.w*92.);
      float speed=mix(.66,1.22,grain)*dot(vec3(rain,snow,leaf),vec3(.69,.078,.048));
      float ft=seconds*speed+seed.z+phase;
      float life=fract(ft);
      float angle=6.2831853*fract(seed.x+phase+.61803*floor(ft));
      float power=sqrt(fract(seed.y+.3707*floor(ft)));
      vec2 ground=vec2(cos(angle),sin(angle))*power*radius;
      float h=mix(22.,-5.,life);
      float sway=sin(seconds*.74+angle+ground.y*.13);
      float gust=wind*(.74+.23*sin(.86*seconds+ground.x*.09)+.12*sway);
      vec2 lean=vec2(.12+.31*gust,.046+.12*gust);
      vec2 travel=ground-lean*h;
      travel+=(snow+leaf)*vec2(.86*sway+.48*sin(2.5*seconds+angle),cos(angle+seconds*.74));
      h+=leaf*(1.9*sway-5.);
      weight*=1.-smoothstep(.59,1.06,length(travel/radius));
      weight*=smoothstep(.0,.13,life)*(1.-smoothstep(.86,1.,life));
      vec4 mv=modelViewMatrix*vec4(travel.x,h,travel.y,1.);
      vec4 center=projectionMatrix*mv;
      float px=max(.01,center.w)/pixels;
      vec2 dir=(mat3(viewMatrix)*vec3(-lean.x,1.,-lean.y)).xy;
      float span=length(dir);
      float spin=angle+seconds*(.76+grain);
      vec2 axis=mix(vec2(cos(spin),sin(spin)),dir/max(.02,span),rain);
      vec2 width=vec2(axis.y,-axis.x);
      float size=mix(.082,.20,grain);
      float lift=leaf*autumn*(1.-dust);
      float r=clamp(size,1.22*px,3.8*px);
      float w=mix(r*(1.-.56*lift),clamp(.06,1.03*px,1.8*px),rain);
      float len=mix(r*(1.+.55*lift),clamp(span*(.74+.54*wind)*(.78+.36*grain),2.3*px,25.*px),rain);
      point=position.xy;
      mv.xy+=point.x*w*width+point.y*len*axis;
      gl_Position=projectionMatrix*mv;
      vec3 ice=mix(vec3(.92,.97,1.),vec3(.55,.78,1.),night);
      vec3 gold=mix(vec3(1.,.80,.34),vec3(.94,.31,.069),autumn*(1.-dust));
      vec3 tone=rain*vec3(.47,.73,.92)+snow*ice+leaf*gold;
      float opacity=rain*.42+snow*.84+leaf*(.44+.29*lift);
      tint=vec4(tone,weight*opacity*(.56+.44*grain)*(1.-.42*night));
    }
  `;
  const windFragment=`
    varying vec4 tint;
    varying vec2 point;
    varying float kind;
    void main(){
      float alpha=1.-smoothstep(.09,1.,dot(point,point));
      if(kind<.5)alpha=(1.-smoothstep(.01,.95,abs(point.x)))*(1.-smoothstep(-.73,1.,point.y))*smoothstep(-1.,-.66,point.y);
      gl_FragColor=vec4(tint.rgb,tint.a*alpha);
      #include <colorspace_fragment>
    }
  `;

  // Le voile diffus est limité au nuage où se dessinent les branches de
  // la décharge. Les volumes opaques devant lui restent intacts.
  const glowFragment=`
    uniform float pulse,seed,night;
    varying vec2 point;
    float arc(vec2 p){
      float y=p.y+seed;
      float axis=p.x+.059*sin(y*8.)+.032*sin(y*23.)+.017*sin(y*46.);
      return exp(-abs(axis)*57.)+.37*exp(-abs(axis)*12.);
    }
    void main(){
      float v=1.-smoothstep(.11,.88,abs(point.y));
      float trunk=arc(point)*v;
      float fork=arc(vec2(point.x-.22*point.y+.05,point.y))*v*(1.-smoothstep(-.33,.06,point.y));
      vec2 p=point-vec2(.0,.28);
      float glow=exp(-4.2*p.x*p.x-7.3*p.y*p.y);
      float halo=glow*.23+.57*trunk+.25*fork;
      gl_FragColor=vec4(.55,.77,1.,halo*pulse*(1.-.38*night));
      #include <colorspace_fragment>
    }
  `;

  function create({T,scene,camera,renderer}) {
    const count=2020;
    const geometry=new T.InstancedBufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
    geometry.setIndex([0,1,2,2,1,3]);
    const seeds=new Float32Array(count*4);
    for(let i=0;i<seeds.length;i++)seeds[i]=random(i,578);
    geometry.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4));
    geometry.instanceCount=count;
    const glowGeometry=new T.PlaneGeometry(2,2);
    const patches=new Map(),screen=new T.Vector2();
    const seconds={value:0},night={value:0},pixels={value:1};
    function make(key,climateKey) {
      const index=Math.max(0,names.indexOf(climateKey));
      const uniforms={
        seconds,night,pixels,phase:{value:random(index,337)},radius:{value:new T.Vector2()},
        wind:{value:0},fade:{value:0},density:{value:new T.Vector3()},
        autumn:{value:0},dust:{value:+(climateKey==='canyon'||climateKey==='z4')}
      };
      const layer=new T.Mesh(geometry,new T.ShaderMaterial({
        uniforms,vertexShader:windVertex,fragmentShader:windFragment,transparent:true,depthWrite:false
      }));
      layer.frustumCulled=false;
      layer.renderOrder=8;
      layer.name='Météo · précipitations';
      const glow=new T.Mesh(glowGeometry,new T.ShaderMaterial({
        uniforms:{night,pulse:{value:0},seed:{value:0}},transparent:true,
        depthWrite:false,blending:T.AdditiveBlending,fragmentShader:glowFragment,
        vertexShader:`
          varying vec2 point;
          void main(){
            point=position.xy;
            vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
            mv.xy+=point*vec2(11.,9.2);
            gl_Position=projectionMatrix*mv;
          }
        `
      }));
      glow.frustumCulled=false;
      glow.renderOrder=7;
      glow.name='Météo · lueur d’orage';
      scene.add(layer,glow);
      const entry={layer,glow,uniforms};
      patches.set(key,entry);
      return entry;
    }
    function update({time=0,night:level=0,retreat=0,zones=[],reducedMotion=false}){
      seconds.value=time;
      night.value=level;
      renderer.getDrawingBufferSize(screen);
      pixels.value=Math.max(.01,screen.x*.5*camera.projectionMatrix.elements[0]);
      const near=1-smooth(.035,.46,retreat);
      for(const {layer,glow} of patches.values())layer.visible=glow.visible=false;
      if(!near)return;
      for(const {key,climateKey=key,x,y,z,rx,rz,amount,state} of zones){
        const opacity=near*clamp(amount);
        if(!state||opacity<.005||!(rx>0&&rz>0))continue;
        const {rain,snow,storm,pollen,wind,season}=state;
        if(Math.max(rain,snow,storm,pollen)<.005)continue;
        const {layer,glow,uniforms}=patches.get(key)||make(key,climateKey);
        layer.position.set(x,y,z);
        uniforms.density.value.set(rain,snow,pollen);
        uniforms.radius.value.set(rx,rz);
        uniforms.fade.value=opacity;
        uniforms.wind.value=wind;
        uniforms.autumn.value=+(season==='autumn');
        layer.visible=true;
        const pulse=reducedMotion?0:lightning(climateKey,time)*storm*opacity;
        if(pulse>.001){
          const {cycle,index}=impulse(climateKey,time);
          const {u,v}=strikeOffset(index,cycle);
          glow.position.set(x+u*rx,y+12,z+v*rz);
          glow.material.uniforms.seed.value=16*u;
          glow.material.uniforms.pulse.value=pulse;
          glow.visible=true;
        }
      }
    }
    function dispose(){
      for(const {layer,glow} of patches.values()){
        scene.remove(layer,glow);
        layer.material.dispose();
        glow.material.dispose();
      }
      patches.clear();
      geometry.dispose();
      glowGeometry.dispose();
    }
    return {update,dispose};
  }
  window.NPAtlasMeteo={sample,impulse,strikeOffset,lightning,create};
})();
