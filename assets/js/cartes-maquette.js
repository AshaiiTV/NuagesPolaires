/* Maquette de Nuages Polaires. Relief en unités de scène, carte en millièmes.
 * Un seul repère pour les chemins, les objets, la caméra et les étiquettes. */
(() => {
  'use strict';
  const X=u=>(u-500)*.16, Z=v=>(v-500)*.112;
  const {sin,cos,abs,min,max,pow,sqrt,exp,PI,floor}=Math;
  const clamp=x=>max(0,min(1,x)), mix=(a,b,t)=>a+(b-a)*t;
  function smooth(a,b,x) {const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}
  function hash(x,y) {
    let n=Math.imul(x,374761393)+Math.imul(y,668265263);
    n=Math.imul(n^(n>>>13),1274126177);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  function noise(x,z,scale) {
    x/=scale; z/=scale;
    const i=floor(x), j=floor(z), a=smooth(0,1,x-i), b=smooth(0,1,z-j);
    return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b)-.5;
  }
  const ell=(x,y,u,v,a,b)=>Math.hypot((x-u)/a,(y-v)/b);
  const city=(u,v)=>ell(u,v,228,392,137,156);
  const river=v=>mix(524+sin(v*.025)*17+cos(v*.043)*9+smooth(525,715,v)*(48+26*sin((v-732)*.045)),
    500,smooth(900,990,v));
  const edge=v=>{
    const f=clamp(1-pow(abs((v-505)/488),2.35)), r=459*pow(f,.435);
    return [500-r*(1+.052*sin(v*.023)+.06*noise(0,v,32)+.039*noise(0,v,9)),
            500+r*(1+.042*sin(v*.033)+.105*noise(900,v,29)+.046*noise(900,v,11))];
  };
  const peaks=[
    [137,195,14,104,144],[246,128,20,127,148],[312,136,14,87,135],[342,220,10,75,105],
    [735,139,14,101,135],[803,196,23,121,174],[876,296,19,120,164],
    [792,333,12,105,127],[869,475,17,133,211],[806,538,12,109,153],
    [217,718,9,65,112]
  ];
  function land(u,v) {
    const d=city(u,v);
    if (d<1) return 6.6;
    const a=noise(u,v,74), b=noise(u,v,28), c=noise(u,v,11), fine=noise(u,v,5);
    const fold=a*1.72+b*.85+c*.42+fine*.15;
    let y=2.3+fold*1.45+1.6*noise(u+70,v-111,146);
    const marsh=(1-smooth(190,304,v))*smooth(333,397,u)*smooth(770,682,u);
    y=mix(y,1.48+a*2.8+b*1.75+c*.92,marsh);
    let summit=0;
    for (const [px,pz,h,rx,rz] of peaks) {
      if(abs(u-px)>rx*1.3 || abs(v-pz)>rz*1.3) continue;
      const radius=ell(u+fold*15,v+c*27,px,pz,rx,rz);
      summit=max(summit,h*max(0,1-radius));
    }
    y+=summit+smooth(0,6,summit)*(b*3.2+c*2.5+fine*1.8);
    const gap=abs(u-river(v));
    const canyon=smooth(604,710,v+fold*26)*smooth(225,336,u)*smooth(893,785,u);
    if (canyon) {
      const wall=4+3.1*noise(u,v,104)+1.4*fold+max(0,abs(u-560)/67-1);
      const spurs=5.5*smooth(.06,.43,noise(u-27,v,42))+4.5*smooth(.08,.47,noise(u+230,v,80));
      const steps=wall+spurs;
      const rock=mix(steps,Math.round(steps/1.35)*1.35,.72)+c*.4;
      y=mix(y,rock,canyon);
    }
    // A gorge incised into the mesas. Its bed is below the water plane.
    const delta=gap-(9+smooth(593,712,v)*19+4*sin(v*.074)+b*9+c*4);
    const bed=mix(.37,-6.8,smooth(596,673,v));
    y=mix(bed,y,smooth(-5,13+4*c,delta));
    if (d<1.23) y=mix(6.6,y,smooth(1.005,1.21,d+.04*b));
    if(u<202 && v>454) {
      const fall=6.66-4.1*smooth(472,578,v)-2.5*smooth(596,726,v);
      y=mix(y,fall+fold*.29,smooth(201,165,u)*smooth(454,498,v));
    }
    const clearing=ell(u,v,616,475,77,107);
    return mix(3.12,y,smooth(.52,1.1,clearing));
  }
  function water(u,v) {
    if (v>594 && abs(u-river(v))>56) return -8;
    return mix(1.36,-4.75,smooth(596,673,v));
  }
  const ground=(u,v)=>max(land(u,v),water(u,v));
  const biome=(u,v)=>{
    const [l,r]=edge(v);
    if (u<l+4 || u>r-4 || v<20 || v>990) return 'vide';
    for (const [source,start,end] of [[121,452,702],[152,498,762],[181,530,806]]) {
      const progress=(v-start)/(end-start);
      if (progress>=0 && progress<=1 && abs(u-(source-39*progress+6*sin(3*PI*progress)))<12) return 'eau';
    }
    if (city(u,v)<1.02) return 'ville';
    const y=land(u,v);
    if (y<water(u,v)+.14) return 'eau';
    if (v>646 && u>250 && u<855) return 'canyon';
    if (y>7.5) return 'montagne';
    if(v<237 && u>348 && u<730) return 'marais';
    return 'foret';
  };
  function makePaths(places,edges) {
    const paths=edges.map(([a,b,via])=>{
      const pos=i=>[places[i].x,places[i].y];
      const result=[pos(a)];
      const line=(x,y)=>{
        const [u,v]=result.at(-1), steps=Math.ceil(Math.hypot(x-u,y-v)/4);
        for (let i=1;i<=steps;i++) result.push([mix(u,x,i/steps),mix(v,y,i/steps)]);
      };
      for (let i=0;i<via.length;i++) {
        const [x,y]=via[i], [u,v]=result.at(-1), [s,t]=via[i+1]||pos(b);
        for (let j=1;j<=7;j++) {
          const f=j/7;
          line(mix(mix(u,x,f),mix(x,(s+x)*.5,f),f),mix(mix(v,y,f),mix(y,(t+y)*.5,f),f));
        }
      }
      line(...pos(b));
      return result;
    });
    const grid=new Set();
    for(const path of paths) for(const [x,y] of path) {
      for(let j=-2;j<=2;j++) for(let i=-1;i<=1;i++) grid.add((floor(y/6)+j)*256+floor(x/6)+i);
    }
    return {paths,trail:(x,y)=>grid.has(floor(y/6)*256+floor(x/6))};
  }
  function create(canvas,places,edges) {
    const T=window.THREE;
    const opts={alpha:true,antialias:true,powerPreference:'low-power'};
    const context=canvas.getContext('webgl2',opts)||canvas.getContext('webgl',opts);
    if(!context) return null;
    const renderer=new T.WebGLRenderer({...opts,canvas,context});
    renderer.setClearColor(0x000000,0);
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=true;
    const scene=new T.Scene(), group=new T.Group();
    scene.add(group);
    const camera=new T.OrthographicCamera(-90,90,54,-54,1,680);
    const sun=new T.DirectionalLight(0xffe0a6,3.1);
    sun.position.set(-105,112,-42);
    sun.castShadow=true;
    sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-92,right:92,top:82,bottom:-82,near:18,far:300});
    sun.shadow.normalBias=.108; sun.shadow.bias=-.00023;
    const fill=new T.DirectionalLight(0x9addee,.72);
    fill.position.set(45,34,72);
    const sky=new T.HemisphereLight(0xdce9ff,0x9390ac,1.36);
    const hearth=new T.PointLight(0xffaf47,0,29,1.8);
    hearth.position.set(X(616),ground(616,475)+7,Z(475));
    scene.add(sky,sun,fill,hearth);
    const {paths,trail}=makePaths(places,edges);
    const time={value:0}, night={value:0}, dusk={value:0};
    const attrs={T,group,ground,biome,trail,time,night};
    const palette=new Map();
    function color(hex) {
      if(!palette.has(hex))palette.set(hex,new T.Color(hex));
      return palette.get(hex);
    }
    const blend=(a,b,k)=>color(a).clone().lerp(color(b),clamp(k));
    // Keep the baked shadow direction. The light over the clearing is local.
    function setLight(n,d) {
      night.value=n; dusk.value=d;
      sun.color.copy(color(0xffe0a6)).lerp(color(0xff9565),d).lerp(color(0x779eff),n);
      sun.intensity=mix(3.1-d*.75,1.04,n);
      sky.color.copy(color(0xdce9ff)).lerp(color(0xfaa3be),d).lerp(color(0x809cff),n);
      sky.groundColor.copy(color(0x9390ac)).lerp(color(0x644baa),n);
      sky.intensity=mix(1.36,.63,n);
      fill.color.copy(color(0x9addee)).lerp(color(0x8984ff),n);
      fill.intensity=mix(.72,.31,n);
      hearth.intensity=255*n*n;
    }
    // Indexed facets, shared by the terraces, cut rock and waterways.
    function batch() {
      const pos=[],col=[],indices=[];
      function point(x,y,z,c) {
        pos.push(x,y,z); col.push(c.r,c.g,c.b); return pos.length/3-1;
      }
      function quad(a,b,c,d) { indices.push(a,b,c,c,b,d); }
      function finish(settings={},shadow=true) {
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
        geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
        geo.setIndex(indices); geo.computeVertexNormals();
        const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true,...settings});
        const mesh=new T.Mesh(geo,material);
        mesh.castShadow=shadow;mesh.receiveShadow=true;group.add(mesh);
        return mesh;
      }
      return {point,quad,finish};
    }
    function pigment(u,v,y) {
      const b=noise(u,v,31), c=noise(u,v,11), q=b+c*.42, s=hash(floor(u*3),floor(v*3));
      const arid=smooth(599,715,v+40*q)*smooth(240,328,u)*smooth(880,768,u);
      const marble=city(u,v);
      let tint=blend(0x255747,0x88aa55,q+.44);
      if(v<294&&u>342&&u<742) tint=blend(0x667036,0xcbc87c,.4+q);
      if (marble<1.05) tint=blend(0x777951,0xc0ad76,.58+q);
      else if (marble<1.18) tint=blend(0x5b6255,0xa88367,.48+c);
      else if(y>4.5) {
        const stone=blend(0x324760,0x7d8d90,.46+q);
        stone.lerp(color(0xe4f7fc),smooth(10,15,y-4*b+1.3*c));
        tint.lerp(stone,smooth(4.5,8,y));
      }
      if(arid) {
        const grit=sin(y*3.1+u*.026+v*.035+q*.5)*.19+.44+q*.38;
        const sediment=blend(0x76232b,0xff8240,grit);
        sediment.lerp(color(0xffc478),.38*smooth(5,9,y));
        sediment.lerp(color(0x571f27),.57*smooth(4,-3,y));
        tint.lerp(sediment,arid);
      }
      tint.lerp(color(arid>.3?0xffbe70:0xc2b86e),.7*smooth(1.13,.14,y-water(u,v)));
      if (v<625) tint.lerp(color(0xb7c861),.5*(1-smooth(0,78,Math.hypot(u-616,v-475))));
      return tint.multiplyScalar(.82+s*.19);
    }

    const earth=batch(), lakes=batch(), rock=batch(), sand=batch(), foam=batch(), gold=batch();
    const nx=266, nz=194, rim=[], left=[], right=[], south=[];
    let previous=[];
    for (let j=0;j<=nz;j++) {
      const t=2*j/nz-1;
      const row=[], v=505+487.8*t*(1.34-.34*t*t), [l,r]=edge(v);
      for (let i=0;i<=nx;i++) {
        const u=mix(l,r,i/nx), x=X(u), z=Z(v);
        const y=land(u,v), level=water(u,v);
        const landId=earth.point(x,y,z,pigment(u,v,y));
        const waterHue=blend(v<230?0x174947:0x164976,v<230?0x8dd3ad:0x46d5d0,
          .83+noise(u,v,32)*.28+(y-level)*.28+.07*sin(v*.65+sin(u*.22)));
        const riverEnd=mix(x,max(-3.43,min(3.43,x)),smooth(972,987,v));
        const lakeId=lakes.point(riverEnd,level,z,waterHue);
        row.push({landId,lakeId,y,level});
        if(i && j) {
          const a=previous[i-1], b=previous[i], c=row[i-1];
          earth.quad(a.landId,c.landId,b.landId,landId);
          if(level>y || a.level>a.y || b.level>b.y || c.level>c.y) lakes.quad(a.lakeId,c.lakeId,b.lakeId,lakeId);
        }
        const p=[u,v,max(y,level)];
        if (j===0) rim.push(p);
        else if(j===nz) south.push(p);
        else if(i===nx) right.push(p);
        else if(!i) left.push(p);
      }
      previous=row;
    }
    earth.finish();
    // Marais, cours d'eau et embruns partagent une horloge. Les coordonnées
    // suivent le lit ou la longueur de la chute, même sur une paroi verticale.
    const streamShader=new T.ShaderMaterial({
      uniforms:{seconds:time,night,dusk},vertexColors:true,side:T.DoubleSide,
      vertexShader:`
        uniform float seconds;
        attribute vec4 flow;
        varying vec4 vFlow;
        varying vec3 vPaint;
        void main(){
          vec3 p=position;
          vPaint=color;
          vFlow=flow;
          if (flow.z<0.0) {
            float t=fract(seconds*(1.15+0.3*flow.x)+flow.y);
            p.x+=flow.x*t;
            p.z+=0.95*t;
            p.y+=t*(-flow.z-3.85*t);
            vPaint*=0.76+0.22*sin(t*3.14159);
          }
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
        }`,
      fragmentShader:`
        uniform float seconds, night, dusk;
        varying vec4 vFlow;
        varying vec3 vPaint;
        float rand2(vec2 p){
          vec3 q=fract(p.xyx*vec3(0.1031,0.1030,0.0973));
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float eddy(vec2 p){
          vec2 cell=floor(p),f=fract(p);
          f=f*f*(3.0-2.0*f);
          return mix(mix(rand2(cell),rand2(cell+vec2(1.,0.)),f.x),
                     mix(rand2(cell+vec2(0.,1.)),rand2(cell+1.),f.x),f.y);
        }
        void main(){
          float rapid=clamp(vFlow.z,0.,1.);
          vec2 p=vFlow.xy;
          // Une dérive lente sur les lacs, plus rapide et étirée dans les chutes.
          float drift=smoothstep(-32.,-21.,p.y);
          float run=p.y-seconds*vFlow.w;
          float curl=eddy(vec2(p.x*0.93,run*0.54));
          vec2 uv=vec2(p.x+curl*0.57,run+curl*0.34);
          float crest=eddy(uv*mix(vec2(0.8,3.8),vec2(3.2,0.86),rapid));
          float fleck=eddy(vec2(uv.x*2.7+seconds*0.53,uv.y*5.7));
          float foam=smoothstep(0.71-rapid*0.21,0.985,crest*0.68+fleck*0.34+curl*0.15);
          vec3 surface=vPaint*(0.58+0.54*curl)+vec3(0.0,0.02,0.03);
          surface+=vec3(0.12,0.58,0.67)*smoothstep(0.46,0.93,crest)*(0.08+0.18*drift);
          surface=mix(surface,vec3(0.91,1.0,1.0),foam*(0.22+drift*0.38+rapid*0.38));
          vec3 water=vFlow.z<0.?vPaint:surface;
          water*=mix(mix(vec3(1.),vec3(1.32,.68,.72),dusk),vec3(.09,.29,.49),night);
          gl_FragColor=vec4(water,1.0);
          #include <colorspace_fragment>
        }`
    });
    function runningWater(bucket,name,coords) {
      const mesh=bucket.finish({},false), geo=mesh.geometry;
      mesh.name=name;
      mesh.material.dispose(); mesh.material=streamShader;
      if (!coords) {
        coords=[];
        const p=geo.attributes.position;
        for (let i=0;i<p.count;i++) {
          const x=p.getX(i),z=p.getZ(i),v=z/.112+500;
          const rapid=smooth(578,635,v)*(1-smooth(655,696,v));
          const along=z-.67*max(0,min(8,z-Z(595)));
          coords.push(x-X(river(v))*smooth(215,330,v),along,rapid*.94,.70);
          // Remonter le miroir dans la gorge pour le rendre visible en vue oblique.
          if (v>596&&v<975&&p.getY(i)>-7) {
            const lift=2.65*smooth(596,684,v)*(1-smooth(902,975,v));
            p.setY(i,p.getY(i)+lift);
            const shade=.97-.67*(1-smooth(4,26,abs(v-767)));
            geo.attributes.color.setXYZ(i,.015,(.25+.06*sin(v*.05))*shade,.355*shade);
          }
        }
      }
      geo.setAttribute('flow',new T.Float32BufferAttribute(coords,4));
    }
    runningWater(lakes,'Eaux · marais et gorge');
    // Continue the landscape past the explored zone. The ring contains no new
    // destinations. The cliff faces at the mouths of the rivers stay visible.
    rim.push(...right,...south.reverse(),...left.reverse(),rim[0]);
    let prev=null;
    for(const [u,v,y] of rim) {
      const drop=(u<191&&v>475&&v<825)||(v>965&&abs(u-500)<55);
      const row=[];
      for(const [idx,d] of [0,.018,.036,.066,.094,.14,.19,.25,.32,.4,.51,.65,.82,1.1,1.6,2.4,4,8].entries()) {
        const k=1+d, a=(u-500)*k+500, b=(v-500)*k+500;
        const fold=noise(a,b,146)*12+noise(a,b,47)*5+noise(a,b,18)*1.5;
        const altitude=mix(y,1+fold,smooth(0,.27,d))-(drop?14*smooth(0,.02,d)*(1-smooth(.03,.46,d)):0);
        const c=pigment(a,b,altitude);
        c.lerp(color(0x24485b),smooth(.01,.43,d)*.78);
        if(drop) c.lerp(color(0x244b59),smooth(0,.04,d));
        row.push(rock.point(X(u)*k,altitude,Z(v)*k,c));
        if (idx && prev) rock.quad(prev[idx-1],prev[idx],row[idx-1],row[idx]);
      }
      prev=row;
    }
    rock.finish({},false);
    // Raised paths have the same topology as the route planner.
    const bridgeU=river(765), bridgeX=X(bridgeU), planks=batch();
    function deck(u,v) {
      const entry=abs(v-765)<30&&abs(u-bridgeU)<57;
      return max(ground(u,v),entry?5.8-abs(u-bridgeU)*.012:-50);
    }
    function strip(bucket,coords,shade) {
      let last;
      for(const [x,y,z,dx,dz,lit] of coords) {
        const c=lit||color(shade);
        const a=bucket.point(x-dx,y,z-dz,c), b=bucket.point(x+dx,y,z+dz,c);
        if(last)bucket.quad(last[0],last[1],a,b);
        last=[a,b];
      }
    }
    for (const [k,p] of paths.entries()) {
      if (k<5) continue;
      const ribbon=p.map(([u,v],i)=>{
        const [l,b]=p[max(0,i-1)], [r,f]=p[min(p.length-1,i+1)];
        const x=(r-l)*.16,z=(f-b)*.112, factor=(.29+hash(i,k)*.12)/max(.001,Math.hypot(x,z));
        const bridge=water(u,v)>land(u,v)+.03 && v<650;
        if(bridge) {
          const unit=.255/max(.001,Math.hypot(x,z));
          const xo=x*unit,zo=z*unit, top=deck(u,v)+.24;
          const plank=blend(0x724629,0xe6b473,hash(i,k)*.9);
          strip(planks,[[X(u)-xo,top,Z(v)-zo,-zo*2.7,xo*2.7,plank],[X(u)+xo,top,Z(v)+zo,-zo*2.7,xo*2.7,plank]],0x886538);
          if(!(i%3))for(const side of [-1,1]) {
            const px=X(u)+zo*side*2.4,pz=Z(v)-xo*side*2.4;
            strip(planks,[[px,top-.9,pz,.085,0],[px,top+.24,pz,.085,0]],0x684730);
            strip(planks,[[px,top-.9,pz,0,.085],[px,top+.24,pz,0,.085]],0x784c2c);
          }
        }
        return [X(u),deck(u,v)+.11,Z(v),-z*factor,x*factor,bridge?color(0x895834):null];
      });
      strip(sand,ribbon,k>13?0xffc377:0xe6ca8b);
    }
    sand.finish({},false); planks.finish();
    // Masonry arch across the gorge and the brass coping along its parapets.
    const bridge=batch(), width=1.09;
    for(const side of [-1,1]) {
      const rail=[],stones=[], underside=[];
      for(let i=0;i<=36;i++){
        const s=i/18-1, x=bridgeX+s*8.6, y=5.86-abs(s)*.66, z=Z(765);
        const arch=4.78-8.5*pow(abs(s),3.7);
        const tint=blend(0xab754e,0xefcb97,hash(i,8));
        stones.push([bridge.point(x,y,z+side*width,tint),bridge.point(x,arch,z+side*width,tint)]);
        underside.push([bridge.point(x,side===1?arch:y,z+width,tint),bridge.point(x,side===1?arch:y,z-width,tint)]);
        if(i)for(const r of [stones,underside]) bridge.quad(...r[i-1],...r[i]);
        rail.push([x,y+.16,z+side*width,0,.14]);
      }
      strip(gold,rail,0xffdb8a);
    }
    bridge.finish(); gold.finish({emissive:0x623720},false);
    // Narrow streams on the western cliffs, ending beyond the cut of the island.
    const flow=[];
    function wet(x,y,z,cross,along,speed,c) {
      flow.push(cross,along,speed,4.85);
      return foam.point(x,y,z,c);
    }
    // Petits éclats en trajectoire balistique. Le shader pilote les positions,
    // aucune mise à jour par particule n'est nécessaire sur le processeur.
    function spray(x,y,z,radius,count) {
      for (let i=0;i<count;i++) {
        const k=flow.length, px=x+radius*(hash(i,k)*2-1), pz=z+hash(k,i)*.6;
        const r=.036+hash(k,5)*.09;
        const drift=hash(k,13)*1.9-.95, phase=hash(k,22), jump=-1.85-2.28*hash(k,31);
        const drop=(dx,dy,dz)=>wet(px+dx,y+dy,pz+dz,drift,phase,jump,color(0xe4ffff));
        foam.quad(drop(-r,0,0),drop(0,r,-r),drop(0,-r,r),drop(r,0,0));
      }
    }
    function fall(x,y,z,radius,lean) {
      let prev;
      for (let j=0;j<=15;j++) {
        const t=j/15,row=[];
        for(let i=0;i<=16;i++) {
          const across=i/8-1;
          const a=across*radius*(1-.2*t)+lean*t;
          const drop=t*t*(8.9+hash(i,77)*1.68);
          const tint=blend(0x1d7f9d,0xcdf9ff,.16+.51*hash(i,13)+.29*(1-t));
          row.push(wet(x+a,y-drop,z+t*1.72-.11*across*across,
            across*radius,drop+t*1.72,1,tint));
          if (prev&&i) foam.quad(prev[i-1],row[i-1],prev[i],row[i]);
        }
        prev=row;
      }
      spray(x,y,z,radius,42);
    }
    for (const [u0,v0,v1,span,phase] of [[121,452,702,1.47,0],[152,498,762,1.06,2],[181,530,806,.73,3.8]]) {
      let prev, last, distance=0;
      for (let j=0;j<=105;j++) {
        const t=j/105, v=mix(v0,v1,t), u=u0-39*t+sin(t*PI*3+phase*.18)*6+noise(u0,v,28)*4;
        const x=X(u), z=Z(v), [l]=edge(v), y=ground(u,v)+.18;
        const r=span*(.92+.19*sin(j*.19+phase)+.29*noise(u,v,8)+.39*pow(sin(j*.056+phase),10))*smooth(-1,7,j);
        if (last&&(u<l+3 || j===105)) {
          fall(...last,r,-1.62); break;
        }
        if (last) distance+=Math.hypot(x-last[0],y-last[1],z-last[2]);
        if (j===23||j===52||j===77) spray(x,y,z,r*.88,19);
        const row=[];
        for(let i=-3;i<=3;i++) {
          const k=i/3, a=k*r, u1=u+a/.16;
          // La lèvre projette la nappe au-delà des faces triangulées de la falaise.
          const h=max(ground(u1,v),ground(u1,v-6)-.09,ground(u1+3,v-4)-.09)+.15+.055*(1-abs(k));
          const tint=blend(0x0b8297,0x9feef6,.34+.21*abs(k)+.28*noise(u,v,7));
          row.push(wet(x+a,h,z,a,distance,.88,tint));
          if(prev&&i>-3) foam.quad(prev[i+2],row[i+2],prev[i+3],row[i+3]);
        }
        prev=row; last=[x,y,z];
      }
    }
    // Les rapides en amont du pont et le déversoir sud.
    for (const v of [603,619,638,657]) {
      spray(X(river(v)),water(river(v),v)+2.65*smooth(596,684,v)+.03,Z(v),1.27,20);
    }
    fall(X(500),-4.68,Z(991.25),3.49,0);
    runningWater(foam,'Cascades · eaux vives et embruns',flow);
    window.NPCite(attrs);
    window.NPArbres(attrs);

    const weather=window.NPAtmosphere(T,renderer,scene,camera,time,night,dusk);
    const center=new T.Vector3(), temp=new T.Vector3();
    let w=0,h=0, unit=1, azimuth=0, elevation=0;
    function draw(cam,width,height,seconds=0) {
      if(w!==width||h!==height) {
        w=width;h=height;
        renderer.setPixelRatio(min(max(devicePixelRatio||1,1.12),2,sqrt(1850000/(w*h))));
        renderer.setSize(w,h,false);
      }
      azimuth=(cam.angle+cam.dx*2.6)*PI/180;
      elevation=(cam.pitch-cam.dy*2.3)*PI/180;
      const yaw=abs(sin(azimuth));
      const span=mix(131,105,yaw*yaw);
      const depth=mix(92,132,yaw*yaw)*sin(elevation)+18*cos(elevation);
      const portrait=w/h<1.17;
      // Garder les symboles de la Caserne et du canyon dans le cadre, y
      // compris au format portrait. La réserve disparaît en vue rapprochée.
      const gutter=portrait ? 28*clamp(2-cam.z) : 0;
      unit=min(max(1,w-gutter)/span,h/(depth+6))*cam.z;
      const distance=270;
      const zoomed=clamp(cam.z-1);
      center.set(X(cam.x*1000),mix(1.7,ground(cam.x*1000,cam.y*1000)+2,zoomed),Z(cam.y*1000));
      camera.position.set(sin(azimuth)*cos(elevation),sin(elevation),cos(azimuth)*cos(elevation)).multiplyScalar(distance).add(center);
      camera.lookAt(center);
      camera.left=-w/(2*unit);camera.right=-camera.left;
      camera.top=h/(2*unit);camera.bottom=-camera.top;
      camera.updateProjectionMatrix();camera.updateMatrixWorld();
      animate(seconds);
    }
    function animate(seconds) {
      time.value=seconds;
      weather.render();
      canvas.dataset.time=seconds.toFixed(3);
    }
    function project(u,v,lift=.32) {
      temp.set(X(u),deck(u,v)+lift,Z(v)).project(camera);
      return [(temp.x+1)*w*.5,(1-temp.y)*h*.5];
    }
    function pan(dx,dy) {
      const down=dy/sin(elevation);
      return [(dx*cos(azimuth)+down*sin(azimuth))/(160*unit),(-dx*sin(azimuth)+down*cos(azimuth))/(112*unit)];
    }
    function dispose() {
      weather.dispose();
      scene.traverse(o=>{if(o.geometry&&o.material){o.geometry.dispose();o.material.dispose();}});
      sun.shadow.dispose(); renderer.dispose();
    }
    return {draw,animate,setLight,project,pan,dispose,paths,revision:T.REVISION};
  }
  window.NPAtlas3D={create};
})();
