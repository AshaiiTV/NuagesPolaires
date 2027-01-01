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
  // Le chenal relie l'émissaire du nord aux rapides puis au déversoir sud.
  // La même cote sert au maillage, aux passerelles et aux embruns.
  function river(v) {
    // Les lacets de la forêt laissent le sentier et son carrefour sur la rive est.
    const forest=26*smooth(322,381,v)*smooth(535,464,v)+31*smooth(460,576,v)*smooth(696,619,v);
    const gorge=smooth(525,715,v)*(48+26*sin((v-732)*.045));
    const axis=524+sin(v*.025)*17+cos(v*.043)*9+gorge-forest;
    return mix(500,axis,smooth(30,80,v)*(1-smooth(900,990,v)));
  }
  const riverLevel=v=>1.36-.24*smooth(150,575,v)-3.32*smooth(590,675,v)
    -.56*smooth(675,906,v)-1.99*smooth(880,990,v);
  const marsh=(u,v)=>smooth(306,175,v+noise(u,v,49)*64)*smooth(318,420,u)*smooth(767,660,u);
  const canyon=(u,v)=>smooth(576,735,v+noise(u,v,58)*76+noise(u,v,17)*21)
    *smooth(202,356,u)*smooth(916,745,u);
  // Une résurgence au pied du massif ouest contourne les remparts. Le torrent
  // se partage en trois bras, tous calés sur le même profil hydrologique.
  const westLevel=v=>9.74-3.34*smooth(237,315,v)-.52*smooth(312,486,v)
    -3.62*smooth(478,576,v)-2.15*smooth(583,704,v)-.48*smooth(696,823,v);
  function westAxis(v,arm) {
    const trunk=137-68*smooth(230,337,v)+18*smooth(372,467,v)+3.6*sin(v*.067);
    if(arm===0) return mix(trunk,68+sin(v*.07)*5,smooth(471,558,v));
    const branch=mix(trunk,106+cos(v*.062)*4,smooth(471,548,v));
    return arm===1 ? branch : mix(branch,151+sin(v*.057)*4,smooth(490,611,v));
  }
  function westGap(u,v) {
    if(u>208 || v<211 || v>840) return 100;
    const split=smooth(472,550,v);
    const bed=abs(u-westAxis(v,0))-mix(7.5,9.3,split)+.8*sin(v*.115);
    const head=(ell(u,v,westAxis(242,0),242,14.4,17.8)-1)*13;
    let gap=min(head,max(bed,240-v));
    if(v>471) gap=min(gap,abs(u-westAxis(v,1))-6.9,
      abs(u-westAxis(v,2))-5.5-2.7*smooth(488,528,v)*smooth(599,558,v));
    return gap+noise(u,v,16)*2.1+noise(u,v,6)*.8;
  }
  const westWet=(u,v)=>westGap(u,v)<2.5;
  const edge=v=>{
    const f=clamp(1-pow(abs((v-505)/488),2.35)), r=459*pow(f,.435);
    const left=500-r*(1+.029*sin(v*.023)+.035*noise(0,v,58)+.014*noise(0,v,24));
    // Une seule intersection de chaque bras avec la lèvre de la falaise.
    const ledge=45+(v-650)*.728+1.5*sin(v*.137)+3*noise(0,v,32);
    return [mix(left,ledge,smooth(623,655,v)*smooth(853,814,v)),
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
    const marshWeight=marsh(u,v);
    y=mix(y,1.48+a*2.8+b*1.75+c*.92,marshWeight);
    let summit=0;
    for (const [px,pz,h,rx,rz] of peaks) {
      if(abs(u-px)>rx*1.3 || abs(v-pz)>rz*1.3) continue;
      const radius=ell(u+fold*15,v+c*27,px,pz,rx,rz);
      summit=max(summit,h*max(0,1-radius));
    }
    y+=summit+smooth(0,6,summit)*(b*3.2+c*2.5+fine*1.8);
    const gap=abs(u-river(v));
    const arid=canyon(u,v);
    if (arid) {
      const wall=4+3.1*noise(u,v,104)+1.4*fold+max(0,abs(u-560)/67-1);
      const spurs=5.5*smooth(.06,.43,noise(u-27,v,42))+4.5*smooth(.08,.47,noise(u+230,v,80));
      const steps=wall+spurs;
      const rock=mix(steps,Math.round(steps/1.35)*1.35,.72)+c*.4;
      y=mix(y,rock,arid);
      // Les sentiers convergent sur un replat de grès de part et d'autre du lit.
      const ledge=smooth(194,64,abs(u-582))*smooth(82,24,abs(v-778));
      y=mix(y,5.1+.32*b,.87*ledge);
      const apron=smooth(92,53,abs(u-604))*smooth(65,32,abs(v-755));
      y=mix(y,5.08+.07*c,apron);
    }
    // A gorge incised into the mesas. Its bed is below the water plane.
    const delta=gap-(13+smooth(593,712,v)*18+3*sin(v*.074)+b*6+c*3);
    const level=riverLevel(v);
    // Hors des terres humides, seules les berges entaillées passent sous l'eau.
    // Les dépressions isolées de la forêt restent sèches.
    if(gap<108 || marshWeight>0) y=mix(y,max(y,level+.48+fold*.22),
      max(1-smooth(70,108,gap),smooth(0,.08,marshWeight))*(1-smooth(.2,.8,marshWeight)));
    const bed=level-mix(1.05,3.8,smooth(596,673,v));
    y=mix(bed,y,smooth(-5,13+4*c,delta));
    if (d<1.23) y=mix(6.6,y,smooth(1.005,1.21,d+.04*b));
    if(u<208 && v>211 && v<840) {
      const bank=westGap(u,v), flow=westLevel(v);
      const terrace=flow+.63+fold*.37;
      y=mix(y,terrace,smooth(208,165,u)*smooth(458,520,v)*smooth(837,813,v));
      const shoulder=max(y,flow+.46+b*.24+c*.13);
      y=mix(y,mix(flow-.56,shoulder,smooth(-4,3.4,bank)),1-smooth(16,26,bank));
    }
    const clearing=ell(u,v,616,475,77,107);
    return mix(3.12,y,smooth(.52,1.1,clearing));
  }
  function water(u,v) {
    if (u<208) return westGap(u,v)<12 ? westLevel(v) : -20;
    return abs(u-river(v))<61 || marsh(u,v)>.09 ? riverLevel(v) : -20;
  }
  const ground=(u,v)=>max(land(u,v),water(u,v));
  const biome=(u,v)=>{
    const [l,r]=edge(v);
    if (u<l+4 || u>r-4 || v<20 || v>990) return 'vide';
    if (westWet(u,v)) return 'eau';
    if (city(u,v)<1.02) return 'ville';
    const y=land(u,v);
    if (y<water(u,v)+.14) return 'eau';
    if (canyon(u,v)>.48) return 'canyon';
    if (y>7.5) return 'montagne';
    if(marsh(u,v)>.48) return 'marais';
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
  function create(canvas,places,edges,central=Object.keys(window.NPAtlasLieux.regions)) {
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
    const attrs={T,group,ground,biome,trail,time,night,river,marsh,canyon,westWet,water};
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
    function batch(parent=group) {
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
        mesh.castShadow=shadow;mesh.receiveShadow=true;parent.add(mesh);
        return mesh;
      }
      return {point,quad,finish,get indexCount(){return indices.length;},get vertexCount(){return pos.length/3;}};
    }
    function pigment(u,v,y) {
      const b=noise(u,v,31), c=noise(u,v,11), q=b+c*.42, s=hash(floor(u*3),floor(v*3));
      const arid=canyon(u,v);
      const marble=city(u,v);
      let tint=blend(0x255747,0x88aa55,q+.44);
      tint.lerp(blend(0x607142,0xbcc87c,.4+q),marsh(u,v));
      if(y>4.5) {
        const stone=blend(0x324760,0x7d8d90,.46+q);
        stone.lerp(color(0xe4f7fc),smooth(10,15,y-4*b+1.3*c));
        tint.lerp(stone,smooth(4.5,8,y));
      }
      if(marble<1.3) {
        const rim=blend(0x5b6255,0xa88367,.48+c);
        rim.lerp(blend(0x777951,0xc0ad76,.58+q),smooth(1.13,.97,marble));
        tint.lerp(rim,smooth(1.3,1.09,marble+.04*q));
      }
      if(arid) {
        const grit=sin(y*3.1+u*.026+v*.035+q*.5)*.19+.44+q*.38;
        const sediment=blend(0x76232b,0xff8240,grit);
        sediment.lerp(color(0xffc478),.38*smooth(5,9,y));
        sediment.lerp(color(0x571f27),.57*smooth(4,-3,y));
        tint.lerp(sediment,arid);
      }
      tint.lerp(blend(0xc2b86e,0xffbe70,arid),.65*smooth(1.13,.14,y-water(u,v)));
      if (v<625) tint.lerp(color(0xb7c861),.5*(1-smooth(0,78,Math.hypot(u-616,v-475))));
      return tint.multiplyScalar(.82+s*.19);
    }

    const earth=batch(), lakes=batch(), rock=batch(), sand=batch(), foam=batch(), gold=batch();
    const nx=266, nz=224, rim=[], left=[], right=[], south=[];
    let previous=[];
    for (let j=0;j<=nz;j++) {
      const t=2*j/nz-1;
      const row=[], v=505+487.8*t*(1.34-.34*t*t), [l,r]=edge(v);
      for (let i=0;i<=nx;i++) {
        const u=mix(l,r,i/nx), x=X(u), z=Z(v);
        const y=land(u,v), level=water(u,v);
        const landId=earth.point(x,y,z,pigment(u,v,y));
        const depth=.83+noise(u,v,32)*.28+(y-level)*.28+.07*sin(v*.65+sin(u*.22));
        const waterHue=blend(0x164976,0x46d5d0,depth);
        if(v<355)waterHue.lerp(blend(0x174947,0x8dd3ad,depth),marsh(u,v));
        if(u<208)waterHue.lerp(blend(0x106281,0x83dbea,depth*1.48-.57),.95);
        const riverEnd=mix(x,max(-3.43,min(3.43,x)),smooth(972,987,v));
        // Les coins secs d'un triangle de berge gardent la cote des coins
        // humides. Aucune pointe d'eau ne plonge sous le terrain.
        const lakeId=lakes.point(riverEnd,u<208?westLevel(v):riverLevel(v),z,waterHue);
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
    // Le clic vise les surfaces praticables, jamais les cimes, la brume ou
    // l'anneau de décor qui prolonge la carte au-delà des régions connues.
    const surfaces=[earth.finish()];
    attrs.groundMesh=surfaces[0];
    // Marais, cours d'eau et embruns partagent une horloge. Les coordonnées
    // suivent le lit ou la longueur de la chute, même sur une paroi verticale.
    const streamShader=new T.ShaderMaterial({
      uniforms:{seconds:time,night,dusk},vertexColors:true,side:T.DoubleSide,
      vertexShader:`
        uniform float seconds;
        attribute vec4 flow;
        varying vec4 vFlow;
        varying vec3 vPaint;
        varying vec4 projection;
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
          projection=gl_Position;
        }`,
      fragmentShader:`
        uniform float seconds, night, dusk;
        uniform sampler2D aurora;
        varying vec4 projection;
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
          float rapid=vFlow.z>1.5 ? 0.22 : clamp(vFlow.z,0.,1.);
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
          // Dans les vasques, l'écume se dissipe à mesure que l'onde s'étale.
          if(vFlow.z>1.5) {
            float rings=.5+.5*cos(vFlow.z*9.-seconds*4.+curl*2.);
            surface+=vec3(.39,.55,.56)*exp(-1.37*(vFlow.z-2.))*(.63+.52*rings+.4*fleck);
          }
          vec3 water=vFlow.z<0.?vPaint:surface;
          water*=mix(mix(vec3(1.),vec3(1.32,.68,.72),dusk),vec3(.09,.29,.49),night);
          if(night>.001&&vFlow.z>=0.){
            vec2 mirror=projection.xy/projection.w*.5+.5;
            vec2 rippled=vec2(mirror.x+.032*(curl-.5),.94-.24*mirror.y+.092*(fleck-.5));
            water+=texture2D(aurora,rippled).rgb*night*(.17+.28*crest)*(1.-foam*.77);
          }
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
          if (x<X(208)) {
            let cross=x-X(westAxis(v,0));
            for(let k=1;k<3;k++){
              const off=x-X(westAxis(v,k));
              if(abs(off)<abs(cross))cross=off;
            }
            const rapid=smooth(242,286,v)*smooth(325,292,v)+smooth(457,529,v)*smooth(580,546,v);
            coords.push(cross,z,.2+.73*rapid,1.42);
          } else {
            const rapid=smooth(578,635,v)*(1-smooth(655,696,v));
            const along=z-.67*max(0,min(8,z-Z(595)));
            coords.push(x-X(river(v))*smooth(215,330,v),along,rapid*.94,.70);
          }
          if (v>596&&v<975&&x>X(208)) {
            const shade=.97-.67*(1-smooth(4,26,abs(v-767)));
            const k=smooth(596,683,v);
            const rgb=geo.attributes.color;
            rgb.setXYZ(i,mix(rgb.getX(i),.015,k),mix(rgb.getY(i),(.25+.06*sin(v*.05))*shade,k),
              mix(rgb.getZ(i),.355*shade,k));
          }
        }
      }
      geo.setAttribute('flow',new T.Float32BufferAttribute(coords,4));
      return mesh;
    }
    surfaces.push(runningWater(lakes,'Eaux · sources, marais et gorge'));
    // Chacune des nappes de chute plonge dans un bassin creusé dans la roche.
    // Le déversoir de la vasque détermine la cote du cours d'eau en aval.
    const westPool={x:-66.6,z:28,y:-7.65,rx:5.5,rz:10.4,rake:1.03};
    const southPool={x:0,z:58.5,y:-14.4,rx:6.2,rz:3.85,rake:0};
    const pools=[westPool,southPool], rimBlend=[];
    function poolRadius(p,x,z) {
      return Math.hypot((x-p.x-p.rake*(z-p.z))/p.rx,(z-p.z)/p.rz);
    }
    rim.push(...right,...south.reverse(),...left.reverse(),rim[0]);
    // La couronne doit pouvoir s'abaisser sous les petits vallons du sud.
    // Garder un pas inférieur à six unités jusqu'au dernier de ces vallons.
    const rings=[0,.018,.036,.05,.066,.081,.094,.112,.14,.19,.25,.32,.4,.51,.65,
      ...Array.from({length:22},(_,i)=>.76+i*.1),3.1,3.55,4,8];
    let prev=null;
    for(const [u,v,y] of rim) {
      const row=[];
      for(const [idx,d] of rings.entries()) {
        const k=1+d, a=(u-500)*k+500, b=(v-500)*k+500;
        const fold=noise(a,b,146)*12+noise(a,b,47)*5+noise(a,b,18)*1.5;
        const x=X(u)*k,z=Z(v)*k;
        const pool=x<-40 ? westPool : southPool;
        const distance=poolRadius(pool,x,z)+.075*noise(x,z,2.5);
        const drop=smooth(1.42,.78,distance)*smooth(0,.018,d);
        let altitude=mix(y,1+fold,smooth(0,.27,d));
        altitude=mix(altitude,pool.y-2.36+fold*.21,drop);
        const c=pigment(a,b,altitude);
        c.lerp(color(0x24485b),smooth(.01,.43,d)*.78);
        c.lerp(color(pool===southPool?0x543039:0x244b59),drop*.76);
        row.push(rock.point(x,altitude,z,c));
        rimBlend.push(smooth(0,.05,d));
        if (idx && prev) rock.quad(prev[idx-1],prev[idx],row[idx-1],row[idx]);
      }
      prev=row;
    }
    const fringe=rock.finish({},false);
    // Un rebord calcaire retient la vasque de l'ouest. Une brèche sur le
    // flanc aval conduit le trop-plein vers le rivage, même à marée basse.
    const cliffs=batch();
    let lastRing;
    for(let i=0;i<=108;i++){
      const a=i/108*PI*2, j=i%108;
      const noiseA=noise(cos(a)*14,sin(a)*14,2.4);
      const r=1+noiseA*.19;
      const z=westPool.z+westPool.rz*sin(a)*r;
      const x=westPool.x+westPool.rx*cos(a)*r+westPool.rake*(z-westPool.z);
      const outlet=cos(a)<0?smooth(1.38,2.72,abs(z-27)):1;
      const top=mix(-9.57,-6.84+noiseA*1.9+.68*hash(j,8),outlet);
      const ring=[];
      for(const [k,h,tint] of [[.72,-9.6,0x53716b],[.88,top-.24,0xc0ad8e],
        [1.01,top,0xe1ce98],[1.22,top-.46,0xb6a687],[1.41,-9.8,0x6a908d],[1.48,-12,0x436d70]]) {
        const c=color(tint).clone().multiplyScalar(.7+hash(j,5)*.51);
        const point=cliffs.point(mix(westPool.x,x,k),h,mix(westPool.z,z,k),c);
        const k1=ring.push(point)-1;
        if(i&&k1)cliffs.quad(lastRing[k1-1],lastRing[k1],ring[k1-1],point);
      }
      lastRing=ring;
    }
    // Éperons irréguliers en pied de chute, sans masquer le courant.
    function spur(x,z,base,top,r,sandstone) {
      let prev;
      for(const [k,t] of [[1.21,0],[1,.31],[1.12,.42],[.83,.48],[.89,.81],[.72,.96],[0,1]]) {
        const row=[];
        for(let i=0;i<=8;i++){
          const a=i*PI/4, width=k*r*(.74+.48*hash(i%8,x*71));
          const y=mix(base,top,t)+width*.16*sin(3*a);
          const c=sandstone?blend(0x752f26,0xf29455,.11+.56*t+.21*sin(y*2.7)):
            blend(0x4c6267,0xddcfad,.22+.48*t+.16*cos(y*3.1));
          row.push(cliffs.point(x+width*cos(a),y,z+width*sin(a),c));
          if(prev&&i)cliffs.quad(prev[i-1],prev[i],row[i-1],row[i]);
        }
        prev=row;
      }
    }
    for(let i=0;i<42;i++){
      const z=16+i*.51, v=z/.112+500, x=X(edge(v)[0]);
      const atLip=min(abs(z-20.2),abs(z-26.3),abs(z-33.7));
      if(atLip<1.78) continue;
      spur(x-.46-hash(i,4),z,-10,mix(-6.3,westLevel(v)-.6,hash(3,i)),.48+hash(88,i)*.84,false);
    }
    for(const side of [-1,1]) for(let i=0;i<18;i++) {
      const x=side*(4.4+i*.52), z=54.6-abs(i*.12)+hash(i,8)*2.1;
      spur(x,z,-16.7,-9.3+hash(i,side)*8.8,.56+hash(side,i)*1.03,true);
    }
    cliffs.finish({},false);
    // Raised paths have the same topology as the route planner.
    const planks=batch();
    const span=(u,v)=>abs(v-755)<33 && abs(u-river(v))<54;
    const deckHeight=(u,v)=>5.1+.71*smooth(48,3,abs(u-river(v)));
    function deck(u,v) {
      return max(ground(u,v),span(u,v)?deckHeight(u,v):-50);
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
    surfaces.push(sand.finish({},false),planks.finish());
    // Deux arches rejoignent la même culée ouest. On suit le tracé exact de
    // chaque traversée sans poser de maçonnerie sur le sentier de la rive.
    const bridge=batch();
    for (const path of paths) {
      const p=path.filter(([u,v])=>span(u,v));
      if(p.length<2)continue;
      if(p[0][0]>p.at(-1)[0])p.reverse();
      if(p[0][0]>=river(p[0][1]) || p.at(-1)[0]<=river(p.at(-1)[1]))continue;
      const width=p.at(-1)[1]<750 ? .67 : 1.04;
      const rails=[[],[]];
      let prev;
      for (const [i,[u,v]] of p.entries()) {
        const [l,b]=p[max(0,i-1)], [r,f]=p[min(p.length-1,i+1)];
        const up=Z(f)-Z(b),run=X(r)-X(l), scale=width/max(.001,Math.hypot(run,up));
        const dx=-up*scale,dz=run*scale, y=deckHeight(u,v)+.035;
        const arch=y-.93-9.2*pow(abs(u-river(v))/47,3.7);
        const tint=blend(0xab754e,0xefcb97,hash(i,8)), row=[];
        for(const [k,s] of [-1,1].entries()) {
          const x=X(u)+dx*s,z=Z(v)+dz*s;
          row.push(bridge.point(x,y,z,tint),bridge.point(x,arch,z,tint));
          if(i>2)rails[k].push([x,y+.16,z,dx*.12,dz*.12]);
        }
        if(prev)for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]])bridge.quad(prev[a],prev[b],row[a],row[b]);
        prev=row;
      }
      for(const rail of rails)strip(gold,rail,0xffdb8a);
    }
    surfaces.push(bridge.finish()); gold.finish({emissive:0x623720},false);
    // Les nappes et leurs embruns partagent une seule géométrie animée.
    const flow=[];
    function wet(x,y,z,cross,along,speed,c) {
      flow.push(cross,along,speed,speed>=2 ? .65 : 4.85);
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
    function fall(x,y,z,radius,lean,deport,pool) {
      let prev;
      for (let j=0;j<=15;j++) {
        const t=j/15,row=[];
        for(let i=0;i<=16;i++) {
          const across=i/8-1;
          const a=across*radius*(1-.18*t);
          const drop=t*t*(y-pool.y+.38+hash(i,77)*.42);
          const crest=.16*smooth(.28,.03,t);
          const tint=blend(0x1d7f9d,0xcdf9ff,.16+.51*hash(i,13)+.29*(1-t));
          row.push(wet(x+a+lean*t,y+crest-drop,z+deport*t+(lean?a*.86:0),
            across*radius,drop+t*deport,1,tint));
          if (prev&&i) foam.quad(prev[i-1],row[i-1],prev[i],row[i]);
        }
        prev=row;
      }
      spray(x,y,z,radius,42);
      spray(x+lean,pool.y+.1,z+deport,radius,70);
      return [x+lean,z+deport,radius];
    }
    // Calculer le point d'impact depuis l'intersection du lit avec la falaise.
    westPool.hits=[1.11,.86,.92].map((radius,arm)=>{
      let a=645,b=818;
      for(let j=0;j<14;j++){
        const v=(a+b)*.5;
        if(westAxis(v,arm)>edge(v)[0])a=v;
        else b=v;
      }
      const v=a;
      return fall(X(westAxis(v,arm))+.19,westLevel(v)+.02,Z(v)-.18,radius,-2.36,2.18,westPool);
    });
    for (const v of [268,284,527,551]) spray(X(westAxis(v,0)),westLevel(v)+.05,Z(v),.8,14);
    for (const v of [603,619,638,657]) {
      spray(X(river(v)),riverLevel(v)+.03,Z(v),1.27,20);
    }
    southPool.hits=[fall(X(500),riverLevel(991)+.02,Z(991),3.43,0,2.53,southPool)];
    for (const basin of pools) {
      const cut=basin===westPool ? .905 : 1;
      let previous;
      for(let j=0;j<=52;j++){
        const v=(j/26-1)*1.15,row=[];
        for(let i=0;i<=42;i++){
          const u=(i/21-1)*sqrt(max(0,1.15*1.15-v*v));
          const x=basin.x+cut*(basin.rx*u+basin.rake*basin.rz*v), z=basin.z+cut*basin.rz*v;
          let d=99;
          for(const [px,pz,r] of basin.hits)d=min(d,Math.hypot((x-px)/max(1,r),z-pz));
          const tint=blend(0x095079,0x37bcc2,.92*poolRadius(basin,x,z)+noise(x,z,3)*.52);
          row.push(wet(x,basin.y,z,x*.76,z,2+d,tint));
          if(previous&&i)foam.quad(previous[i-1],row[i-1],previous[i],row[i]);
        }
        previous=row;
      }
    }
    runningWater(foam,'Cascades · eaux vives et embruns',flow);
    window.NPCite(attrs);
    window.NPArbres(attrs);

    // Un ruban lumineux épouse les sentiers et le tablier du pont. La distance
    // cumulée est la même que celle du calculateur, même en sens inverse.
    const progress={value:-1};
    let ribbon=null, route=null, length=0;
    function showTrail(points,proportion=null) {
      if (!points || points.length<2) {
        if (ribbon) ribbon.visible=false;
        return;
      }
      if (points!==route) {
        const xyz=[], uv=[], indices=[];
        const path=points.filter(([u,v],i)=>!i||u!==points[i-1][0]||v!==points[i-1][1]);
        length=0;
        for(let i=0;i<path.length;i++) {
          const [u,v]=path[i], [a,b]=path[max(0,i-1)], [c,d]=path[min(path.length-1,i+1)];
          length+=Math.hypot(X(u)-X(a),Z(v)-Z(b));
          // Au demi-tour, garder la normale du dernier segment praticable.
          const turn=c===a&&d===b;
          const dx=X(turn?u:c)-X(a),dz=Z(turn?v:d)-Z(b);
          const width=1.05/max(.0001,Math.hypot(dx,dz)), y=deck(u,v)+.42;
          for(const s of [-1,1]) {
            xyz.push(X(u)-s*dz*width,y,Z(v)+s*dx*width);
            uv.push(length,s);
          }
          const k=2*i;
          if (i) indices.push(k-2,k-1,k,k,k-1,k+1);
        }
        const geometry=new T.BufferGeometry();
        geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
        geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        geometry.setIndex(indices);
        if (!ribbon) {
          const material=new T.ShaderMaterial({
            uniforms:{progress,night},transparent:true,side:T.DoubleSide,depthWrite:false,
            blending:T.AdditiveBlending,
            vertexShader:`
              varying vec2 along;
              void main(){
                along=uv;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
              }`,
            fragmentShader:`
              uniform float progress,night;
              varying vec2 along;
              void main(){
                float d=progress-along.x;
                float side=along.y*along.y;
                float activePath=step(0.,progress);
                float spark=activePath*exp(-2.2*d*d);
                float wake=activePath*exp(-.22*abs(d))*smoothstep(-.5,.4,d);
                float lit=mix(1.,.12+.82*smoothstep(-.6,.6,d),activePath);
                float halo=exp(-4.2*side)*(.26+.78*wake+.91*spark);
                float line=exp(-66.*side)*(.88+.6*wake+.5*spark);
                vec3 gold=mix(vec3(1.,.34,.04),vec3(1.,.47,.07),night);
                vec3 ink=gold*halo+vec3(1.,.8,.38)*line+vec3(1.,.96,.81)*spark*exp(-9.*side);
                gl_FragColor=vec4(ink,lit*(1.-.25*night));
                #include <colorspace_fragment>
              }`
          });
          material.forceSinglePass=true;
          ribbon=new T.Mesh(geometry,material);
          ribbon.name='Itinéraire';
          group.add(ribbon);
        } else {
          ribbon.geometry.dispose();
          ribbon.geometry=geometry;
        }
        route=points;
      }
      ribbon.visible=true;
      progress.value=Number.isFinite(proportion)?clamp(proportion)*length:-1;
    }

    // La brume ne dépend ni de l'heure ni du temps passé à explorer la carte.
    const opening={value:0}, chapters=new Map();
    const parents=window.NPAtlasLieux.siteParents;
    const weatherKey=key=>parents[key]==='nord'?'north':parents[key]||key;
    const vectors=()=>Array.from({length:5+Object.keys(parents).length},()=>new T.Vector4());
    const exits=vectors(), links=vectors();
    const heightOfView={value:0};
    const weather=window.NPAtmosphere(T,renderer,scene,camera,time,night,dusk,opening,exits,links,heightOfView,noise,smooth);
    streamShader.uniforms.aurora=weather.aurora;
    const climate=window.NPAtlasMeteo.create({T,scene,camera,renderer});
    const districts=new Map(),allowed=new Set();
    function district(key,[x,y,z],rx,rz){
      allowed.add(key);
      districts.set(key,{key,climateKey:weatherKey(key),x,y,z,rx,rz,amount:1,state:null});
    }
    district('cite',[-45,0,-12],39,33);
    district('foret',[13,0,0],39,28);
    district('marais',[8,0,-39],39,17);
    district('canyon',[4,-4,36],64,23);
    const core=[...districts.keys()];
    let season,skyMode,still,pausedAt,nextWeather=0;
    // Une nouvelle lecture du serveur ne doit pas interrompre un fondu en cours.
    function setCentral(keys){
      for(const key of core){
        const visible=key==='foret'||keys.includes(key);
        if(visible===allowed.has(key))continue;
        if(visible)allowed.add(key);else allowed.delete(key);
        districts.get(key).amount=+visible;
        nextWeather=0;
      }
    }
    setCentral(central);
    function setClimate(period,mode,reducedMotion,freezeTime){
      season=period; skyMode=mode; still=reducedMotion; pausedAt=freezeTime; nextWeather=0;
    }
    const visibleZones=[];
    function climateFrame(seconds){
      const now=pausedAt||Date.now();
      const update=!nextWeather||now>=nextWeather||now<nextWeather-4000;
      if(update)nextWeather=now+3000;
      visibleZones.length=0;
      for(const zone of districts.values()){
        if(zone.key==='north')zone.amount=opening.value;
        else if(chapters.has(zone.key))zone.amount=exits[chapters.get(zone.key).index].z;
        if(!zone.amount)continue;
        if(update||!zone.state)zone.state=window.NPAtlasMeteo.sample(zone.climateKey,now,season,skyMode);
        visibleZones.push(zone);
      }
      weather.climate(visibleZones,seconds,still);
      climate.update({time:seconds,night:night.value,retreat:heightOfView.value,zones:visibleZones,reducedMotion:still});
    }
    const altitude=window.NPAtlasLointains.terrain(noise,smooth);
    const center=new T.Vector3(), temp=new T.Vector3();
    const fringeMesh=fringe.geometry.attributes.position;
    const originalRim=fringeMesh.array.slice();
    let north=null,rimDirty=false;
    const centralBasin={origin:[0,0,0],rx:78,rz:54};
    const lakeBasin={origin:[5,1,-122],rx:79,rz:65};
    // Toujours repartir de la couronne initiale. Deux découvertes dans un ordre
    // différent doivent donner un relief identique, y compris au rechargement.
    function blendRim(){
      // Les bassins s'effacent sous les paysages déjà modélisés, quel que
      // soit l'ordre d'arrivée des scènes autorisées.
      const basins=north?[centralBasin,lakeBasin]:[centralBasin];
      for(const {origin,small,scale,inset} of chapters.values()){
        if(!inset)basins.push({origin,rx:small?16*scale:43,rz:small?16*scale:34});
      }
      for(const {fit} of chapters.values())fit?.(basins);
      const p=fringeMesh;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i);
        let y=originalRim[3*i+1];
        if(north){
          const c=smooth(46,57,-z)*(1-smooth(68,96,abs(x-5)));
          y=mix(y,-6,c);
        }
        let bed=y;
        for(const {origin:[cx,cy,cz],carve,small} of chapters.values()){
          const q=small?Infinity:Math.hypot((x-cx)/57,(z-cz)/47);
          if(q<1.38){
            const outer=smooth(1.07,1.52,Math.hypot(x/80,z/56));
            bed=min(bed,mix(y,cy-3.5,smooth(1.16+.22*outer,.83+.27*outer,q)));
          }
          if(carve)bed=carve(x,z,bed);
        }
        p.setY(i,mix(originalRim[3*i+1],bed,rimBlend[i]));
      }
      p.needsUpdate=true;
      fringe.geometry.computeVertexNormals();
      fringe.geometry.computeBoundingSphere();
      // Refaire les berges en partant du relief intact, que la découverte
      // arrive avant ou après le premier chargement du lac.
      if(north?.banks){
        const geo=north.banks.geometry, v=geo.attributes.position;
        north.original ||= v.array.slice();
        const bankHeight=(x,z,y)=>{
          for(const {carve} of chapters.values()) if(carve)y=carve(x,z,y);
          return y;
        };
        for(let i=0;i<v.count;i++)
          v.setY(i,bankHeight(v.getX(i),v.getZ(i),north.original[i*3+1]));
        north.trimBanks?.(bankHeight);
        v.needsUpdate=true;
        geo.computeVertexNormals();
      }
      const bounds=chapters.size?
        {left:-222,right:314,top:282,bottom:-218,near:-78,far:482}:
        {left:-120,right:210,top:224,bottom:-125,near:2,far:390};
      Object.assign(sun.shadow.camera,bounds);
      sun.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate=true;
    }
    function extend(region) {
      if(north) return;
      const terrain=new T.Group();
      district('north',[5,2,-122],88,71);
      north=region.create({T,group:terrain,scene,renderer,camera,center,time,night,dusk,sky,sun,fill,aurora:weather.aurora,
        batch:()=>batch(terrain),blend,color,noise,smooth,mix});
      group.add(terrain);
      rimDirty=true;
    }
    function attach(key,region) {
      const small=Object.hasOwn(parents,key), parent=parents[key];
      if(chapters.has(key)||(!small&&!/^z[1-5]$/.test(key)))return;
      if((key==='z5'||parent==='nord')&&!north)return;
      if(small&&parent.startsWith('z')&&!chapters.has(parent))return;
      const index=small?4+Number(key.slice(1)):Number(key[1])-1, [x,y,z]=region.origin;
      const terrain=new T.Group();
      terrain.name=region.name;
      terrain.position.set(x,y,z);
      const scale=small?region.scale||1:1;
      terrain.scale.setScalar(scale);
      // Une région ouverte sur ces versants reçoit le sol qui portait ses
      // cimes dans le panorama. La scène locale ne fournit que ses détails.
      if(!small&&Math.hypot(x,z+55)>=255){
        const slope=altitude.tile(T,{x:x-64,z:z-64,size:128,segments:144});
        slope.position.set(-x,-y,-z);
        terrain.add(slope);
      }
      const ctx={T,group:terrain,batch:()=>batch(terrain),blend,color,noise,smooth,mix,time,night,dusk,hash,altitude};
      if(region.inset){
        const heightAt=sample=>(u,v)=>(sample(500+(x+u*scale)/.16,500+(z+v*scale)/.112)-y)/scale;
        ctx.surface=heightAt(ground);
        ctx.water=heightAt(water);
      }
      const extras=small?window.NPAtlasSites.create(region,ctx):region.create(ctx);
      const [ax,az,bx,bz,r]=region.link || [x*.48,z*.48,x,z,19];
      exits[index].set(x,z,0,r);
      links[index].set(ax,az,bx,bz);
      if(key==='z5'||parent==='z5') terrain.traverse(o=>o.layers.enable(1));
      district(key,region.origin,small?18*scale:49,small?17*scale:39);
      chapters.set(key,{index,small,scale,inset:region.inset,terrain,origin:region.origin,fit:extras?.fit,
        carve:extras?.carve,animate:typeof extras==='function'?extras:extras?.animate});
      group.add(terrain);
      if(key==='z5') north.join?.();
      rimDirty=true;
    }
    function reveal(key,amount){
      if(core.includes(key)){
        if(allowed.has(key)&&key!=='foret')districts.get(key).amount=clamp(amount);
        return;
      }
      const entry=chapters.get(key);
      if(!entry)return;
      const progress=clamp(amount);
      exits[entry.index].z=progress;
      entry.terrain.visible=progress>0;
      if(entry.inset)weather.interior(entry.index,exits[entry.index]);
    }
    function worldPoint(x,y,z){
      temp.set(x,y,z).project(camera);
      return [(temp.x+1)*w*.5,(1-temp.y)*h*.5];
    }
    // Cadrer ensemble les régions atteintes sans changer l'échelle de chaque itinéraire.
    function frameWorld(angle,pitch){
      const extents=core.every(key=>allowed.has(key))?[[0,0,0,77,55,18]]:
        core.filter(key=>allowed.has(key)).map(key=>{
          const {x,y,z,rx,rz}=districts.get(key);
          return [x,y,z,rx,rz,18];
        });
      if(north)extents.push([5,2,-121,92,73,29]);
      for(const {origin,small,scale} of chapters.values()) extents.push(small?[...origin,20*scale,19*scale,12*scale]:[...origin,51,43,21]);
      return frameExtents(angle,pitch,extents);
    }
    function frameExtents(angle,pitch,extents,local=false){
      const ca=cos(angle),sa=sin(angle),sp=sin(pitch),cp=cos(pitch);
      let lo=Infinity,hi=-Infinity,top=Infinity,bottom=-Infinity;
      for(const [x,y,z,rx,rz,rise] of extents){
        const u=x*ca-z*sa,v=(x*sa+z*ca)*sp-y*cp;
        const a=Math.hypot(rx*ca,rz*sa),b=Math.hypot(rx*sa,rz*ca)*sp;
        lo=min(lo,u-a);hi=max(hi,u+a);top=min(top,v-b-rise*cp);bottom=max(bottom,v+b);
      }
      const portrait=w<620;
      const t=local?min(h*.36,portrait?166:161):(portrait?106:99);
      const b=local?min(h*.24,portrait?107:116):(portrait?115:72);
      const l=local?min(w*.13,100):portrait?7:47,r=l;
      const scale=min(max(w*.45,w-l-r)/(hi-lo),max(h*.42,h-t-b)/(bottom-top));
      const u=(lo+hi)/2+(r-l)/2/scale, v=((top+bottom)/2+(b-t)/2/scale)/sp;
      return {x:u*ca+v*sa,z:v*ca-u*sa,scale};
    }
    // Garder le centre de la région et les destinations de sa périphérie
    // dans le même cadre, en réservant la place des commandes de la carte.
    function fitSites(origin,sites,angle,pitch,places=[]){
      const a=angle*PI/180,e=pitch*PI/180;
      const bounds=[[...origin,places.length?11:25,places.length?11:24,12]];
      for(const {x,y} of places)bounds.push([X(x),deck(x,y)+.32,Z(y),2,2,1]);
      for(const key of sites){
        const {origin:[x,y,z],scale=1}=chapters.get(key);
        bounds.push([x,y+3*scale,z,3,3,2]);
      }
      const area=frameExtents(a,e,bounds,true),low=frameWorld(a,e).scale;
      const high=baseScale(a,e,2)*4.5,scale=min(high,max(low,area.scale));
      return {x:.5+area.x/160,y:.5+area.z/112,z:1+3.5*clamp((scale-low)/(high-low)),
        span:min(w,h)/scale,minSpan:min(w,h)/high,free:1,lift:0,world:0};
    }
    let w=0,h=0, unit=1, azimuth=0, elevation=0;
    function baseScale(angle,pitch,zoom) {
      const yaw=abs(sin(angle));
      const span=mix(131,105,yaw*yaw);
      const depth=mix(92,132,yaw*yaw)*sin(pitch)+18*cos(pitch);
      // Garder les symboles de la Caserne et du canyon dans le cadre, y
      // compris au format portrait. La réserve disparaît en vue rapprochée.
      const gutter=w/h<1.17 ? 28*clamp(2-zoom) : 0;
      return min(max(1,w-gutter)/span,h/(depth+6));
    }
    // Convertir le cadrage d’une région en une vue libre sans déplacer le décor.
    // La portée, exprimée en unités de terrain, suit le petit côté de l’écran.
    function framingOf(cam,azimuth,elevation) {
      if(cam.free===1)return {x:X(cam.x*1000),y:cam.lift,z:Z(cam.y*1000),unit:min(w,h)/cam.span};
      const portrait=w/h<1.17;
      const cx=X(cam.x*1000),cz=Z(cam.y*1000);
      const polar=north?smooth(0,-.48,cam.y)*(1-smooth(52,101,abs(cx-5))):0;
      const scale=baseScale(azimuth,elevation,cam.z);
      let unit=mix(scale,min(w/(portrait?139:222),h/151),polar)*cam.z;
      const retreat=clamp(cam.horizon||0);
      const zoomed=clamp(cam.z-1);
      let focus=cam.y<0?mix(3.2,6.6,polar):ground(cam.x*1000,cam.y*1000)+2;
      for(const {origin:[x,y,z],small} of chapters.values()){
        if(small)continue;
        const a=smooth(1.36,.63,Math.hypot((cx-x)/57,(cz-z)/47));
        if(!a)continue;
        focus=mix(focus,y+5.7,a);
        unit=mix(unit,min(w/(portrait?97:145),h/106)*cam.z,a);
      }
      for(const {origin:[x,y,z],small,scale:siteScale} of chapters.values()){
        if(!small)continue;
        const a=smooth(1.35,.58,Math.hypot(cx-x,cz-z)/(21*siteScale));
        if(!a)continue;
        focus=mix(focus,y+2.7*siteScale,a);
        unit=mix(unit,min(w/(portrait?123:172),h/106)*cam.z/mix(1,siteScale,zoomed),a);
      }
      let x=cx,y=mix(1.7,focus,zoomed),z=cz;
      const framing=max(cam.world||0,(north||chapters.size)?smooth(0,.62,retreat):0);
      if(framing>0){
        const all=frameWorld(azimuth,elevation);
        x=mix(x,all.x,framing);y*=1-framing;z=mix(z,all.z,framing);
        unit=mix(unit,all.scale,framing);
      }
      if(cam.free){
        x=mix(x,cx,cam.free);y=mix(y,cam.lift,cam.free);z=mix(z,cz,cam.free);
        unit=mix(unit,min(w,h)/cam.span,cam.free);
      }
      return {x,y,z,unit};
    }
    // La projection orthographique permet d’ancrer n’importe quel relief sans
    // lancer de rayons. Calculer sur la cible inclut les gestes entre deux images.
    function navigate(cam,factor,px,py,dx,dy,extended,focus=null) {
      const a=(cam.angle+cam.dx*2.6)*PI/180,e=(cam.pitch-cam.dy*2.3)*PI/180;
      const before=framingOf(cam,a,e);
      const low=extended?frameWorld(a,e).scale:baseScale(a,e,1);
      // Certains petits lieux s’ouvrent déjà plus près que la limite du monde.
      // Garder leur amplitude pendant le déplacement et à travers les rotations.
      const high=cam.free===1?min(w,h)/cam.minSpan:max(baseScale(a,e,2),before.unit/cam.z)*4.5;
      const scale=factor===1?before.unit:min(high,max(low,before.unit*factor));
      const step=1-before.unit/scale;
      const u=((px-w*.5)*step-dx)/before.unit;
      const v=((py-h*.5)*step-dy)/(before.unit*sin(e));
      let cx=before.x+u*cos(a)+v*sin(a),cz=before.z-u*sin(a)+v*cos(a),lift=before.y;
      if(focus){
        const [x,y,z]=Array.isArray(focus)?focus:[X(focus.x),deck(focus.x,focus.y)+.32,Z(focus.y)];
        const amount=clamp(.34+.68*smooth(.42,1,scale/high));
        cx=mix(cx,x,amount);cz=mix(cz,z,amount);lift=mix(lift,y,amount);
      }
      return {
        x:.5+cx/160,
        y:.5+cz/112,
        z:1+3.5*clamp((scale-low)/(high-low)),span:min(w,h)/scale,minSpan:min(w,h)/high,
        lift,free:1,world:1-smooth(1.04,1.5,scale/low)
      };
    }
    function draw(cam,width,height,seconds=0) {
      if(rimDirty){blendRim();rimDirty=false;}
      if(w!==width||h!==height) {
        w=width;h=height;
        renderer.setPixelRatio(min(max(devicePixelRatio||1,1.12),2,sqrt(1850000/(w*h))));
        renderer.setSize(w,h,false);
      }
      azimuth=(cam.angle+cam.dx*2.6)*PI/180;
      elevation=(cam.pitch-cam.dy*2.3)*PI/180;
      const portrait=w/h<1.17;
      const pose=framingOf(cam,azimuth,elevation);
      center.set(pose.x,pose.y,pose.z);
      unit=pose.unit;
      const retreat=clamp(cam.horizon||0);
      heightOfView.value=retreat;
      canvas.dataset.horizon=retreat.toFixed(4);
      let distance=270;
      // Recul du film. Au loin, conserver les commandes d'inclinaison et de
      // rotation, et recentrer la trouée sur les seules terres déjà atteintes.
      const perspective=smooth(0,.93,retreat);
      if(retreat){
        const basePitch=cam.world>0?54:(w<620?54:42);
        const tilt=clamp((cam.pitch-cam.dy*2.3-basePitch)/60+.5);
        elevation=mix(elevation,(19+20*(tilt-.5))*PI/180,perspective);
        const farScale=min(h/(portrait?890:1030),w/565);
        unit*=pow(farScale/unit,retreat);
        distance=max(270,h/(2*unit*Math.tan(PI/8)));
        center.y=mix(center.y,3,perspective);
      }
      camera.position.set(sin(azimuth)*cos(elevation),sin(elevation),cos(azimuth)*cos(elevation)).multiplyScalar(distance).add(center);
      camera.lookAt(center);
      camera.left=-w/(2*unit);camera.right=-camera.left;
      camera.top=h/(2*unit);camera.bottom=-camera.top;
      camera.near=1+distance*.09*perspective;
      camera.far=680+5100*smooth(0,.6,retreat);
      camera.updateProjectionMatrix();camera.updateMatrixWorld();
      if(retreat){
        // À la distance visée, w vaut toujours 1. Modifier seulement les
        // termes de profondeur fait évoluer la perspective sans saut d'échelle.
        const e=camera.projectionMatrix.elements,near=camera.near,far=camera.far;
        const k=perspective/distance,atNear=1-perspective+k*near,atFar=1-perspective+k*far;
        e[10]=-(atNear+atFar)/(far-near);
        e[14]=-atNear+near*e[10];
        e[11]=-k;
        e[15]=1-perspective;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      animate(seconds);
    }
    function animate(seconds) {
      time.value=seconds;
      for(const entry of chapters.values())entry.animate?.(seconds);
      north?.animate(seconds);
      climateFrame(seconds);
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
    const ray=new T.Raycaster(), cursor=new T.Vector2();
    function pick(x,y) {
      if (!(x>=0&&x<w&&y>=0&&y<h)) return null;
      cursor.set(2*x/w-1,1-2*y/h);
      if(heightOfView.value){
        const line=ray.ray;
        line.origin.set(cursor.x,cursor.y,-1).unproject(camera);
        line.direction.set(cursor.x,cursor.y,0).unproject(camera).sub(line.origin).normalize();
      }else ray.setFromCamera(cursor,camera);
      const hit=ray.intersectObjects(surfaces,false)[0];
      return hit ? [500+hit.point.x/.16,500+hit.point.z/.112] : null;
    }

    // Cadrer tous les détours de la route, y compris la montée vers le pont.
    // Essayer plusieurs orientations en privilégiant le nord en haut à zoom égal.
    function fit(points,pad={}) {
      const pitch=w<h?54:46;
      let best={x:.5,y:.5,z:1,angle:-7,pitch}, score=-Infinity;
      if (!w || !h || !points?.length) return best;
      const margin=(key,defaultPx,size)=>max(0,min(size*.36,Number.isFinite(pad)?pad:pad[key]??defaultPx));
      const t=margin('top',98,h), b=margin('bottom',w<620?112:76,h);
      const l=margin('left',w<620?33:72,w), r=margin('right',w<620?33:88,w);
      const world=points.map(([u,v])=>[X(u),deck(u,v)+.48,Z(v)]);
      const pitchRad=pitch*PI/180, se=sin(pitchRad),ce=cos(pitchRad);
      for (const angle of [-7,16,-30,42,-55,67,-75]) {
        const a=angle*PI/180,sa=sin(a),ca=cos(a);
        let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
        for(const [x,y,z] of world) {
          const right=x*ca-z*sa, down=(x*sa+z*ca)*se-y*ce;
          x0=min(x0,right);x1=max(x1,right);y0=min(y0,down);y1=max(y1,down);
        }
        const scale=min((w-l-r-4)/max(.01,x1-x0),(h-t-b-4)/max(.01,y1-y0));
        let low=1,high=3.8;
        for(let i=0;i<11;i++) {
          const mid=(low+high)*.5;
          if(mid*baseScale(a,pitchRad,mid)<=scale) low=mid;
          else high=mid;
        }
        const z=low, px=z*baseScale(a,pitchRad,z);
        const right=(x0+x1+(r-l)/px)*.5, down=(y0+y1+(b-t)/px)*.5;
        // À fort zoom le centre suit l'altitude. Résoudre sa profondeur dans
        // le plan de la caméra avant de revenir aux coordonnées de l'atlas.
        const bound=.5*clamp((1.3-z)/.3);
        const limit=v=>max(bound,min(1-bound,v));
        let near=(down-10*ce)/se,far=(down+35*ce)/se;
        let x,y,error=Infinity;
        for(let j=0;j<13;j++) {
          const d=(near+far)*.5;
          const cx=limit(.5+(right*ca+d*sa)/160),cy=limit(.5+(d*ca-right*sa)/112);
          const height=mix(1.7,ground(cx*1000,cy*1000)+2,clamp(z-1));
          const delta=(d*se-height*ce)-down;
          if (abs(delta)<error) {x=cx;y=cy;error=abs(delta);}
          if (delta<0) near=d; else far=d;
        }
        const cx=X(x*1000),cz=Z(y*1000);
        const cy=mix(1.7,ground(x*1000,y*1000)+2,clamp(z-1));
        const sx=w*.5-(cx*ca-cz*sa)*px,sy=h*.5-((cx*sa+cz*ca)*se-cy*ce)*px;
        const crop=max(0,l-sx-x0*px,sx+x1*px-w+r,t-sy-y0*px,sy+y1*px-h+b);
        const quality=z*(1-.28*abs(sin(a+.12)))-crop;
        if (quality>score) {best={x,y,z,angle,pitch};score=quality;}
      }
      return best;
    }
    function dispose() {
      north?.dispose();
      climate.dispose();
      weather.dispose();
      scene.traverse(o=>{if(o.geometry&&o.material){o.geometry.dispose();o.material.dispose();}});
      sun.shadow.dispose(); renderer.dispose();
    }
    const falls=[{x:westPool.x,z:westPool.z,region:'cite'},
      {x:southPool.x,z:southPool.z,region:'canyon'},{x:X(river(632)),z:Z(632),region:'canyon'}];
    function soundFrame(){
      return {x:center.x,z:center.z,span:min(w,h)/unit,azimuth,night:night.value,dusk:dusk.value,
        zones:visibleZones,falls,allowed,seconds:time.value,still,aurora:weather.auroraPresence(visibleZones),
        weatherFade:1-smooth(.035,.46,heightOfView.value)};
    }
    return {soundFrame,setCentral,setClimate,scout:weather.scout,draw,animate,setLight,project,pan,pick,navigate,fit,fitSites,trail:showTrail,dispose,paths,extend,attach,reveal,worldPoint,opening,revision:T.REVISION,
      get mapZoom(){return unit/frameWorld(azimuth,elevation).scale;},
      get span(){return Math.min(w,h)/unit;}
    };
  }
  window.NPAtlas3D={create,makePaths,noise,smooth};
})();
