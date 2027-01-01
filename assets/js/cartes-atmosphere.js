/* Atmosphère de l'atlas. La profondeur de la scène place la brume sous les
 * arbres et les nuages au-dessus des cimes, même en faisant pivoter la vue. */
(() => {
  'use strict';
  // Vol en chevron. Le relief et les nuages peuvent masquer les oiseaux.
  function makeFlock(T,scene,night,camera) {
    const offsets=[[0,0,0],[-2.2,1.9,-.7],[-3.4,-2.5,.9],[-6.3,-4.2,-.4],[-5.7,3.8,.4]];
    const count=offsets.length*14*3;
    const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',positions);
    const material=new T.MeshBasicMaterial({color:0x132433,side:T.DoubleSide});
    const mesh=new T.Mesh(geometry,material);
    mesh.name='Au-dessus des bois · vol en chevron';
    mesh.frustumCulled=false;
    scene.add(mesh);
    function fly(t) {
      const {sin,cos,hypot}=Math;
      let n=0;
      offsets.forEach(([lag,gap,height],i)=>{
        const a=t*.15-.42+lag*.03;
        const vx=46*cos(a),vz=-23*sin(a);
        const length=hypot(vx,vz),dx=vx/length,dz=vz/length;
        const spacing=gap*(1+.14*sin(.7*t+i*.38));
        const x=-10+46*sin(a)-spacing*dz,z=3+23*cos(a)+spacing*dx;
        const y=16.8+height+sin(t*.72+i)*.48+2.2*sin(a*2);
        // Les ailes s'inclinent avec le virage puis se déplient en vol plané.
        const bank=.09+.35*Math.pow(23/length,3);
        const flap=Math.max(0,cos(t*1.12-.33*i));
        const beat=sin(t*11.3+i*2.7)*flap;
        const lens=camera.position;
        const near=camera.isPerspectiveCamera?
          Math.min(1,Math.max(0,(hypot(x-lens.x,y-lens.y,z-lens.z)-6)/19)):1;
        const size=(1.22-.065*cos(7*i))*near*near*(3-2*near);
        function put(u,v,h) {
          const lateral=v*cos(bank)+h*sin(bank);
          positions.setXYZ(n++,x+size*(dx*u-dz*lateral),y+size*(h*cos(bank)-v*sin(bank)),
            z+size*(dz*u+dx*lateral));
        }
        for(const s of [-1,1]) {
          const shoulder=.16+.21*beat,tip=.06+.63*beat-.15*flap*cos(t*11.3+i*2.7);
          const span=(1.34-.18*beat*beat)*s;
          put(.46,0,.03);put(-.38,0,0);put(-.13,.14*s,0);
          put(.46,0,.03);put(-.38,0,0);put(-.13,0,-.12);
          put(-.24,0,0);put(-.66,.19*s,.07);put(-.56,0,.04);
          put(.22,0,0);put(-.33,0,0);put(.18,.58*s,shoulder);
          put(-.33,0,0);put(-.18,.58*s,shoulder);put(.18,.58*s,shoulder);
          put(.18,.58*s,shoulder);put(-.18,.58*s,shoulder);put(-.19,.86*span,tip*.77);
          put(.18,.58*s,shoulder);put(-.19,.86*span,tip*.77);put(-.39,span,tip);
        }
      });
      positions.needsUpdate=true;
      material.color.setRGB(.006-.004*night.value,.014-.01*night.value,.03-.02*night.value);
    }
    return fly;
  }
  function noiseTexture(T) {
    // Precompute tileable fractal noise, not a new random field each frame.
    const n=256, data=new Uint8Array(n*n*4);
    let seed=76213;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const values=Float32Array.from({length:n*n},random);
    const blend=(a,b,t)=>a+(b-a)*t*t*(3-2*t);
    function noise(x,y,f) {
      const i=Math.floor(x), j=Math.floor(y), a=x-i, b=y-j;
      const sample=(u,v)=>values[(u&(f-1))+n*(v&(f-1))];
      return blend(blend(sample(i,j),sample(i+1,j),a),blend(sample(i,j+1),sample(i+1,j+1),a),b);
    }
    function field(x,y) {
      let sum=0, amp=.487;
      for(let f=4;f<=128;f*=2) {
        sum+=amp*noise(x*f,y*f,f);
        amp*=.526;
      }
      return Math.max(0,Math.min(1,(sum-.5)*1.32+.5));
    }
    for (let j=0;j<n;j++) for(let i=0;i<n;i++) {
      const u=i/n,v=j/n,k=(i+j*n)*4;
      const x=u+noise(8*u,8*v,8)*.061;
      const y=v+noise(8*v,8*u,8)*.057;
      data[k]=255*field(x,y);
      data[k+1]=255*field(y+.58,x+.43);
      data[k+2]=255*field(x+.27,y+.75);
      data[k+3]=255;
    }
    const texture=new T.DataTexture(data,n,n,T.RGBAFormat);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.generateMipmaps=true;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.magFilter=T.LinearFilter;
    texture.needsUpdate=true;
    return texture;
  }
  // Une petite texture remplace les tableaux de paramètres de fragment.
  // Les six lignes portent les ouvertures, raccords, secteurs, fronts,
  // pistes et facteurs. Les compteurs excluent les lieux encore inconnus.
  const exitSlots=5+Object.keys(window.NPAtlasLieux.siteParents).length;
  const columns=Math.max(64,exitSlots+5),rows=6;
  function atlasTable(T,renderer){
    const floats=renderer.capabilities.isWebGL2||renderer.extensions.has('OES_texture_float');
    const data=new Float32Array(columns*rows*4);
    const pixels=floats?data:new Uint8Array(data.length*2);
    const texture=new T.DataTexture(pixels,columns,floats?rows:rows*2,T.RGBAFormat,floats?T.FloatType:T.UnsignedByteType);
    texture.magFilter=texture.minFilter=T.NearestFilter;
    function write(row,i,x,y,z,w){
      const offset=4*(columns*row+i);
      data[offset]=x;data[offset+1]=y;data[offset+2]=z;data[offset+3]=w;
    }
    function upload(){
      // Sur les anciens appareils, coder chaque valeur sur deux octets.
      if(!floats)for(let j=0;j<data.length;j++){
        const row=Math.floor(j/(columns*4));
        const scale=row===3||row===5?16384:64;
        const n=Math.max(0,Math.min(65535,Math.round(data[j]*scale)+32768));
        pixels[j]=n>>8;pixels[j+data.length]=n&255;
      }
      texture.needsUpdate=true;
    }
    return {floats,texture,write,upload};
  }
  window.NPAtmosphere=function(T,renderer,scene,camera,time,night,dusk,opening={value:0},exits=Array.from({length:exitSlots},()=>new T.Vector4()),links=Array.from({length:exitSlots},()=>new T.Vector4()),retreat={value:0},noise,smooth) {
    const gl2=renderer.capabilities.isWebGL2;
    const useDepth=gl2 || renderer.extensions.has('WEBGL_depth_texture');
    const target=new T.WebGLRenderTarget(1,1,{
      depthBuffer:true,stencilBuffer:false,
      minFilter:gl2?T.LinearMipmapLinearFilter:T.LinearFilter,generateMipmaps:gl2
    });
    if(useDepth)target.depthTexture=new T.DepthTexture(1,1,gl2?T.UnsignedIntType:T.UnsignedShortType);
    const fogNoise=noiseTexture(T);
    const sky=window.NPAtlasAurores(T,renderer,camera,time,fogNoise);
    const fly=makeFlock(T,scene,night,camera);
    const pass=new T.Scene(), flatCamera=new T.OrthographicCamera(-1,1,1,-1,0,2);
    const size=new T.Vector2();
    const inverse=new T.Matrix4(), eye=new T.Vector3();
    const table=atlasTable(T,renderer);
    const material=new T.ShaderMaterial({
      depthTest:false,depthWrite:false,transparent:false,
      uniforms:{
        atlasData:{value:table.texture},season:{value:new T.Vector4()},bogExit:{value:exits[2]},
        central:{value:new T.Vector4(0,0,0,0)},
        areaCount:{value:0},trailCount:{value:0},exitCount:{value:0},arriving:{value:new T.Vector4()},
        terrain:{value:target.texture}, sceneDepth:{value:target.depthTexture},
        vapour:{value:fogNoise}, clock:time, night, dusk, opening, size:{value:size},
        inverseView:{value:inverse}, eye:{value:eye},retreat,skyline:{value:1.},
        distantSky:{value:fogNoise},aurora:{value:sky.texture}
      },
      defines:{INSPECTION:+(window.NPAtlasAdminReady===true&&window!==window.top),TABLE_FLOAT:+table.floats,TABLE_SIZE:columns,HAS_DEPTH:+useDepth,MIP_BLUR:+gl2,LENS_VIEW:+!!camera.isPerspectiveCamera},
      vertexShader:`
        varying vec2 coord;
        void main(){
          coord=uv;
          gl_Position=vec4(position.xy,0.,1.);
        }`,
      fragmentShader:`
        varying vec2 coord;
        uniform sampler2D terrain, sceneDepth, vapour, distantSky, aurora;
        uniform vec2 size;
        uniform mat4 inverseView;
        uniform vec3 eye;
        uniform float clock, night, dusk, opening, retreat, skyline;
        uniform int trailCount,exitCount,areaCount;
        uniform sampler2D atlasData;
        uniform vec4 season,bogExit,arriving,central;
        vec4 entry(int i,float row){
          vec2 uv=vec2((float(i)+.5)/float(TABLE_SIZE),(row+.5)/6.);
          #if TABLE_FLOAT
            return texture2D(atlasData,uv);
          #else
            uv.y*=.5;
            vec4 value=texture2D(atlasData,uv)*65280.+texture2D(atlasData,uv+vec2(0.,.5))*255.;
            return (value-32768.)/((row==3.||row==5.)?16384.:64.);
          #endif
        }
        // Une seule emprise à pans arrondis, depuis le bassin jusqu'à sa jonction.
        // La progression ne joue que sur la densité de brume, jamais sur sa largeur.
        float sector(vec2 local,vec2 axis,vec2 extent,float depth){
          vec2 uv=vec2(dot(local,axis),dot(local,vec2(-axis.y,axis.x)));
          float forward=max(extent.x,depth+.28*extent.x);
          vec2 q=abs(vec2((2.*uv.x+extent.x-forward)/(extent.x+forward),uv.y/extent.y));
          float corner=min(q.x,q.y);
          return max(q.x,q.y)+.29*corner*corner*corner;
        }
        float clearing(vec2 local,vec2 size,float ripple){
          vec2 q=abs(local)/size;
          float corner=min(q.x,q.y);
          float rim=max(q.x,q.y)+.22*corner*corner*corner;
          rim+=.055*sin(local.x*.22+local.y*.09)*smoothstep(.59,1.,rim);
          return 1.-smoothstep(.74,1.025,rim+ripple);
        }
        vec3 noiseAt(vec2 uv) { return texture2D(vapour,uv).rgb; }
        vec3 blurredGround(float falloff) {
          #if MIP_BLUR
            float bias=falloff*clamp(log2(size.x/24.),3.,6.2);
            return texture2D(terrain,coord,bias).rgb;
          #else
            vec2 d=vec2(8.*falloff)/size;
            return (texture2D(terrain,coord+d).rgb+texture2D(terrain,coord-d).rgb+
              texture2D(terrain,coord+vec2(-d.x,d.y)).rgb+texture2D(terrain,coord+vec2(d.x,-d.y)).rgb+
              2.*texture2D(terrain,coord).rgb)/6.;
          #endif
        }
        void main(){
          float t=clock;
          #if HAS_DEPTH
            float depth=texture2D(sceneDepth,coord).r;
          #else
            float depth=.42;
          #endif
          vec4 unprojected=inverseView*vec4(coord*2.-1.,depth*2.-1.,1.);
          vec3 pos=unprojected.xyz/unprojected.w;
          vec4 inc=inverseView[2];
          vec3 sight=retreat>0.?normalize(unprojected.xyz*inc.w-inc.xyz*unprojected.w):eye;
          vec2 rise=sight.xz/max(.06,sight.y);
          vec2 plane=pos.xz+(2.-pos.y)*rise;
          #if HAS_DEPTH == 0
            pos=vec3(plane.x,2.,plane.y);
          #endif
          #if HAS_DEPTH == 1 && LENS_VIEW == 0
            if(depth>.99999)pos=vec3(plane.x,2.,plane.y);
          #endif
          vec2 wind=vec2(.93,.19)*t;
          // Les volutes au loin suivent un courant de grande échelle. Cela
          // évite de répéter le même motif sur toute la vue d’ensemble.
          vec2 slow=noiseAt((plane-wind*.55)*.00184).rg-.5;
          vec2 drift=slow*63.+vec2(sin(plane.y*.013),cos(plane.x*.018))*10.;
          vec3 banks=noiseAt((plane+drift-wind*.34)/97.);
          vec2 d=abs(pos.xz/vec2(82.,58.));
          float edge=pow(pow(d.x,2.4)+pow(d.y,2.4),1./2.4);
          float mainland=edge,lakeEdge=2.;
          if(opening>0.) {
            float ridge=sector(pos.xz-vec2(5.,-122.),vec2(0.,1.),vec2(78.,93.),71.);
            lakeEdge=max(ridge,1.19-.5*opening);
            edge=min(edge,lakeEdge);
          }
          // Seuls les secteurs autorisés par le serveur ont une emprise.
          float frontier=2.,distantEdge=2.;
          for(int i=0;i<TABLE_SIZE;i++){
            if(i>=exitCount)break;
            vec4 patchData=entry(i,0.);
            if(patchData.z<=0.) continue;
            vec2 local=pos.xz-patchData.xy;
            vec2 delta=entry(i,1.).xy-patchData.xy;
            float depth=max(.01,length(delta));
            vec2 axis=delta/depth;
            // Même bassin que le maillage de cartes-lisieres, en unités du monde.
            float scale=patchData.w/7.8;
            float breadth=19.*scale+min(26.*scale,depth*.36);
            vec2 extent=i<5?mix(vec2(53.,42.),vec2(43.,49.),abs(axis.y)):vec2(.84,1.)*breadth;
            float density=1.10-.36*patchData.z;
            float horizon=sector(plane-patchData.xy,axis,extent,depth);
            distantEdge=min(distantEdge,max(horizon,density));
            if(any(greaterThan(abs(local),abs(delta)+vec2(1.65*max(extent.x,extent.y)))))continue;
            float rim=sector(local,axis,extent,depth);
            rim+=smoothstep(.48,1.,rim)*(.23*(banks.r-.5)+.18*(banks.b-.5));
            // Respecter la crête entre les deux grands versants voisins.
            if(i==1||i==2){
              float divide=smoothstep(19.,37.,i==1?-local.y:local.y);
              rim=max(rim,divide*smoothstep(6.,23.,-local.x)*1.12);
            }
            frontier=min(frontier,max(rim,density));
          }
          edge=min(edge,frontier);
          // Une piste en cours colore la nappe de brume sans percer de couloir.
          float track=0.;
          for(int i=0;i<TABLE_SIZE;i++){
            if(i>=trailCount)break;
            vec4 factors=entry(i,5.);
            vec4 path=entry(i,4.);
            vec2 offset=pos.xz-mix(path.xy,path.zw,factors.y);
            float glow=.6+.4*cos(t*1.25+3.*banks.r);
            track=max(track,glow*(.17+.28*banks.b)*exp(-dot(offset,offset)/62.));
          }
          float ripple=.103*(banks.g-.5)+.052*(banks.r-.5);
          float centralFog=0.;
          float sharedOpen=min(min(central.x,central.y),min(central.z,central.w));
          if(sharedOpen<1.){
            // Chaque accord RP découvre son bassin en entier. La nappe ne
            // se retire au raccord des quatre régions que si toutes sont ouvertes.
            vec2 grove=pos.xz-vec2(13.,-4.);
            float woods=clearing(grove,vec2(grove.x<0.?31.:39.,grove.y<0.?24.:22.),ripple);
            vec2 ruins=pos.xz-vec2(-47.,-10.);
            float city=clearing(ruins,vec2(39.,33.+14.*smoothstep(0.,21.,-ruins.x)),ripple);
            float bog=clearing(pos.xz-vec2(11.,-40.),vec2(41.,24.),ripple);
            float gorge=clearing(pos.xz-vec2(4.,38.),vec2(65.,26.),ripple);
            vec4 exposure=central*vec4(woods,city,bog,gorge);
            float localOpen=max(max(exposure.x,exposure.y),max(exposure.z,exposure.w));
            // Un secteur extérieur rejoint sa lisière sans percer le masque
            // des terres centrales voisines en cas de superposition.
            float outer=smoothstep(.86,1.12,mainland)*(1.-smoothstep(.76,1.1,min(frontier,lakeEdge)+ripple));
            centralFog=1.-max(sharedOpen,max(localOpen,outer));
          }
          edge+=ripple;
          float haze=smoothstep(.78,1.18,edge);
          float blur=smoothstep(.79,1.14,edge);
          float dissolve=smoothstep(.81,1.049,frontier+.092*(banks.r-.5))*smoothstep(.76,.97,edge);
          haze=max(haze,dissolve);
          blur=max(blur,dissolve);
          // La gorge et les chutes se perdent dans l'écume avant la limite du relief.
          float spray=smoothstep(.81,1.06,edge+.08*(banks.b-.5))*smoothstep(.65,1.08,frontier)*
            (1.-smoothstep(-6.,1.,pos.y));
          haze=max(haze,spray);
          blur=max(blur,spray);
          #if INSPECTION
            // Garder le bord du monde hors champ et dégager jusqu'aux
            // lisières des décors pendant l'inspection des vallons.
            float rim=smoothstep(.85,1.08,edge);
            haze*=rim;
            blur*=rim;
          #endif
          // La brume de découverte des lieux sur terrain déjà connu reste locale.
          if(arriving.w>0.){
            vec2 q=abs((pos.xz-arriving.xy)/arriving.w);
            float layer=(1.-smoothstep(1.85,3.05,max(q.x,q.y)+.25*(banks.r-.5)))*(1.-arriving.z);
            haze=max(haze,layer);
            blur=max(blur,layer);
          }
          vec3 ground=blurredGround(max(blur,centralFog*.68));
          // Fronts en coordonnées du relief. Les ellipses se recouvrent, les
          // teintes de deux biomes contigus se fondent jusque dans leurs vallées.
          vec4 skyState=vec4(0.);
          float sum=0.,pulse=0.;
          for(int i=0;i<TABLE_SIZE;i++){
            if(i>=areaCount)break;
            vec4 area=entry(i,2.);
            vec2 delta=(pos.xz-area.xy+3.8*(banks.rg-.5))/area.zw;
            if(dot(delta,delta)>=1.58)continue;
            float weight=1.-smoothstep(.15,1.58,dot(delta,delta));
            sum+=weight;
            skyState+=entry(i,3.)*weight;
            pulse+=entry(i,5.).x*weight;
          }
          skyState/=max(.48,sum);
          pulse/=max(.66,sum);
          float overcast=skyState.x,wet=skyState.y,snow=skyState.z;
          float sunlit=1.-night;
          float foliage=smoothstep(.006,.078,ground.g-max(.74*ground.r,1.04*ground.b));
          float moss=noiseAt(pos.xz*.052).g;
          float water=smoothstep(.005,.042,ground.b-.76*ground.g)*smoothstep(.0,.055,ground.b-ground.r);
          vec3 amber=vec3(1.63,.66,.17)*ground.g;
          ground=mix(ground,amber,foliage*season.z*(.5+.45*moss)*sunlit);
          ground+=foliage*season.x*vec3(.052,.073,.008)*sunlit;
          ground*=1.+sunlit*season.y*vec3(.105,.026,-.048);
          float rime=season.w*(.14+.52*smoothstep(4.,20.,pos.y))+snow*.86;
          float coat=smoothstep(.34,.95,moss*.37+rime+.1*banks.r);
          float luma=dot(ground,vec3(.27,.58,.15));
          vec3 frost=mix(vec3(.59,.77,.94),vec3(.05,.13,.22),night);
          frost*=mix(vec3(1.),vec3(1.23,.84,.71),dusk)*(.24+1.5*luma);
          ground=mix(ground,frost,.65*coat*(1.-water)*smoothstep(.009,.065,luma));
          ground*=1.-overcast*vec3(.33,.255,.145)-wet*vec3(.17,.145,.076);
          vec3 groundMist=noiseAt((pos.xz-wind*.72)*.021);
          float roll=smoothstep(.18,.84,.72*groundMist.g+.28*banks.g);
          float vapourLevel=skyState.w*(.18+.67*roll)*(1.-smoothstep(1.,13.,pos.y));
          ground=mix(ground,mix(vec3(.56,.71,.76),vec3(.026,.085,.15),night),vapourLevel);
          ground+=vec3(.22,.31,.52)*pulse*(.37+luma);

          // Shallow fog collects above the pools. Depth rejects tree crowns.
          vec2 bog=pos.xz+rise*clamp(3.2-pos.y,0.,3.);
          float marsh=1.-smoothstep(.48,1.08,length((bog-vec2(5.,-40.))/vec2(31.,14.)));
          if(bogExit.z>0.) marsh=max(marsh,bogExit.z*(1.-smoothstep(.31,.91,length((bog-bogExit.xy)/vec2(48.,40.)))));
          vec3 wisps=noiseAt((bog-wind*.84)*vec2(.017,.046)+vec2(0.,-.003*t));
          float low=marsh*(1.-smoothstep(2.,6.,pos.y))*
            (.06+.50*smoothstep(.36,.86,wisps.r*.62+wisps.g*.38));
          vec3 marshMist=mix(vec3(.46,.79,.73),vec3(.84,.55,.42),dusk);
          #if !INSPECTION
            ground=mix(ground,mix(marshMist,vec3(.042,.25,.32),night),low);
          #endif
          // Two moving cloud decks. Their shadow footprint follows the light.
          vec2 upper=plane+rise*19.+drift;
          vec2 uvA=(upper-wind*1.7)*vec2(.0085,.013)+vec2(.27,.47);
          vec2 uvB=(upper+rise*9.-wind*2.1)*vec2(.011,.019)+vec2(.72,.19);
          vec3 a=noiseAt(uvA);
          vec3 b=noiseAt(uvB);
          float cover=.78*a.r+.22*noiseAt(uvA*2.1+vec2(-.008*t,0.)).g;
          float cloud=smoothstep(.62-.19*overcast,.88-.12*overcast,cover)*(1.-smoothstep(16.,24.,pos.y));
          float cirrus=smoothstep(.64,.89,b.b);
          vec3 shadow=noiseAt((pos.xz-vec2(12.,5.)-wind*1.7)*vec2(.0085,.013)+vec2(.27,.47));
          ground*=1.-.28*smoothstep(.51,.91,shadow.r);
          // Puits de lumière dans les trouées du couvert. Échantillonner le
          // rayon entre le sol et les cimes puis remonter vers le soleil.
          float wood=1.-smoothstep(.48,1.,length((pos.xz-vec2(6.,-3.))/vec2(41.,28.)));
          float canopy=wood*(1.-smoothstep(3.,11.,pos.y));
          if(canopy>.001){
            vec2 sun=vec2(-.938,-.375);
            vec2 openingAt=pos.xz+(11.-pos.y)*sun+(rise-sun)*max(0.,6.-pos.y);
            vec3 gaps=noiseAt((openingAt-.29*wind)*vec2(.027,.043));
            float shaft=smoothstep(.39,.86,.54*gaps.r+.46*gaps.g);
            float foil=smoothstep(.28,.73,gaps.b);
            float glimmer=(.009+.18*shaft*shaft)*(.42+.75*foil)*canopy;
            vec3 gleam=mix(vec3(1.,.79,.32),vec3(1.,.42,.15),dusk);
            ground+=mix(gleam,vec3(.05,.14,.23),night)*glimmer*(1.-.63*cloud);
          }
          // La couleur du voile reste continue entre les sommets et les dépressions.
          edge=mix(edge,clamp(distantEdge,1.08,1.8),smoothstep(.86,1.07,edge)*(1.-smoothstep(1.68,2.,distantEdge)));
          // Diffuse tones of the adjacent terrain remain visible in the banks.
          vec3 farColour=mix(vec3(.012,.045,.099),vec3(.22,.40,.48),
            smoothstep(.18,.83,.50*banks.r+.23*a.b+.27*b.g));
          farColour*=1.-.52*smoothstep(1.05,2.52,edge);
          farColour*=.96+.48*slow.y;
          farColour=mix(farColour,farColour*vec3(1.3,.57,.72)+vec3(.085,.01,.028),dusk);
          farColour=mix(farColour,vec3(.003,.008,.036)+farColour*vec3(.05,.115,.21),night);
          vec3 lit=mix(ground,farColour,haze);
          float flock=smoothstep(.35,.76,banks.b*.51+b.r*.23+a.g*.26);
          float fringe=smoothstep(.76,1.08,edge)*(1.-.56*smoothstep(1.1,1.55,edge));
          float softness=mix(.12,.77,flock)*fringe;
          float light=smoothstep(.28,.85,.64*cover+.36*b.g);
          vec3 pearl=mix(vec3(.26,.43,.58),vec3(1.,.96,.81),light);
          pearl=mix(pearl,mix(vec3(.19,.12,.27),vec3(1.,.51,.3),light),dusk);
          pearl=mix(pearl,mix(vec3(.028,.039,.12),vec3(.095,.23,.33),light),night);
          lit=mix(lit,pearl,softness*.67);
          float blanket=(cloud*.32+cirrus*.14)*(1.-.62*opening*smoothstep(46.,85.,-pos.z));
          blanket*=1.-.52*smoothstep(1.25,2.8,edge);
          #if INSPECTION
            blanket*=rim;
          #endif
          lit=mix(lit,pearl,blanket*(.72+.28*smoothstep(.49,.97,edge)));
          #if MIP_BLUR
            // Le halo suit les feuilles de l’arbre, y compris au zoom.
            if(night>.01) {
              vec3 bloom=blurredGround(.85);
              float amber=smoothstep(.09,.64,bloom.r-bloom.b);
              lit+=vec3(.29,.145,.028)*amber*night*night;
            }
          #endif
          // La nappe du nord se dissipe sur les deux rives en même temps.
          float veil=0.;
          if(opening<1.){
            float north=-pos.z;
            float billow=.54*cover+.28*b.g+.18*banks.r;
            float front=43.+13.*(.5-billow);
            veil=smoothstep(front-4.,front+14.,north)*(1.-opening)*smoothstep(.72,1.17,frontier);
            float depthFog=smoothstep(56.,153.,north);
            vec3 cloudTop=pearl*mix(.52,1.12,smoothstep(.22,.74,billow));
            cloudTop=mix(cloudTop,farColour,depthFog*.76);
            lit=mix(lit,cloudTop,veil);
          }
          // Occulter aussi le halo nocturne et les silhouettes lumineuses.
          if(centralFog>0.){
            float billow=.54*cover+.28*b.g+.18*banks.r;
            vec3 cloudTop=pearl*mix(.48,1.1,smoothstep(.21,.76,billow));
            lit=mix(lit,cloudTop,centralFog);
            veil=max(veil,centralFog);
          }
          #if LENS_VIEW
            // À ras du sol, les plans lointains se fondent dans le ciel.
            // Le soleil couchant et les étoiles restent visibles au-dessus.
            float distanceFog=smoothstep(.98,1.58,edge)*smoothstep(.42,.8,coord.y);
            vec3 sky=mix(vec3(.64,.86,.92),vec3(.09,.39,.66),smoothstep(.57,1.1,coord.y));
            sky=mix(sky,vec3(.79,.31,.25),dusk);
            sky=mix(sky,vec3(.012,.036,.106),night);
            lit=mix(lit,sky*(.81+.37*noiseAt(coord*vec2(.51,.91)-wind*.004).r),distanceFog);
          #endif
          float horizon=smoothstep(.64,.99,coord.y);
          float zenith=max(max(haze,veil),smoothstep(.88,1.1,edge));
          lit+=vec3(.47,.092,.032)*dusk*horizon*zenith;
          lit=mix(lit,vec3(.005,.011,.043),.91*night*night*horizon*zenith);
          if(retreat>0.){
            // Le décor lointain remplace uniquement le voile opaque. Il ne
            // reçoit ni les états des lieux cachés ni la couleur de leur sol.
            vec3 valley=texture2D(distantSky,coord).rgb;
            float fade=smoothstep(.02,.58,retreat);
            float fog=max(haze,veil);
            lit=mix(lit*(1.+.13*retreat*night),valley,fade*max(fog,smoothstep(.84,1.13,edge)));
          }
          if(night>.001){
            float line=skyline-.105*(coord.x-.57)*(coord.x-.57);
            float above=coord.y-line;
            vec3 rays=texture2D(aurora,coord).rgb;
            vec2 uv=vec2(coord.x,clamp(line+.118+.044*(cover-.5)*(1.-retreat),.64,.98));
            vec3 light=texture2D(aurora,uv,4.).rgb*.5+
              .25*(texture2D(aurora,uv+vec2(.041,.032),4.).rgb+texture2D(aurora,uv-vec2(.04,.021),4.).rgb);
            // La silhouette des reliefs découpe les voiles. Leur lueur
            // diffuse, elle, éclaire la brume devant les versants.
            float visibility=1.-(1.-smoothstep(.01,.56,retreat))*
              smoothstep(5.,17.,pos.y)*(1.-step(.99999,depth));
            float windowSky=smoothstep(-.02,.067,above)*zenith*visibility;
            float mistGlow=exp(-abs(above+.04)*5.5)*(.19+.76*cover)*(1.-smoothstep(.02,.58,retreat));
            lit+=night*night*(rays*windowSky*(1.-.34*cloud*(1.-retreat))+light*mistGlow*(.036+.20*zenith));
          }
          lit+=vec3(1.,.73,.27)*track*(1.-smoothstep(.15,.55,retreat));
          gl_FragColor=vec4(lit,1.);
          #include <colorspace_fragment>
        }`
    });
    const screen=new T.Mesh(new T.PlaneGeometry(2,2),material);
    screen.frustumCulled=false; pass.add(screen);
    let panorama;
    function render() {
      renderer.getDrawingBufferSize(size);
      target.setSize(size.x,size.y);
      inverse.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
      eye.setFromMatrixColumn(camera.matrixWorld,2);
      const line=.765+.91*(eye.y-.326);
      const close=.742+.12*(eye.y-.57);
      material.uniforms.skyline.value=close+(line-close)*smooth(.62,1.,retreat.value);
      if(night.value>.001)sky.render(size,eye,material.uniforms.skyline.value);
      if(retreat.value>0){
        panorama ||= window.NPAtlasHorizon(T,renderer,camera,flatCamera,noise,smooth,material.uniforms);
        material.uniforms.distantSky.value=panorama.render(size);
      }
      fly(time.value);
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      renderer.render(pass,flatCamera);
    }
    // Estimer la portion du voile visible pour la musique, sans relire le GPU.
    // Au niveau de la bande lumineuse, la terre au premier plan masque le ciel.
    const nearPoint=new T.Vector3(),farPoint=new T.Vector3();
    function auroraPresence(zones){
      if(night.value<=.001||!size.y)return 0;
      const skyline=material.uniforms.skyline.value;
      const farSky=smooth(.02,.58,retreat.value);
      let light=0;
      for(let i=0;i<9;i++){
        const u=(i+.5)/9,line=skyline-.105*(u-.57)**2;
        const windowSky=smooth(.015,.20,1-line);
        if(!windowSky)continue;
        if(farSky===1){light+=windowSky;continue;}
        const v=Math.min(.98,line+.118);
        nearPoint.set(2*u-1,2*v-1,-1).applyMatrix4(inverse);
        farPoint.set(2*u-1,2*v-1,1).applyMatrix4(inverse);
        // Même plan de référence que la brume du shader (y = 2).
        const {x,z}=nearPoint.lerp(farPoint,(2-nearPoint.y)/(farPoint.y-nearPoint.y));
        const edge=(Math.abs(x/82)**2.4+Math.abs(z/58)**2.4)**(1/2.4);
        let visible=central.value.lengthSq()===4?smooth(.78,1.18,edge):1;
        for(const zone of zones){
          const r=Math.hypot((x-zone.x)/zone.rx,(z-zone.z)/zone.rz);
          visible=Math.min(visible,1-zone.amount*(1-smooth(.78,1.18,r)));
        }
        light+=windowSky*(farSky+(1-farSky)*visible);
      }
      return night.value**2*light/9;
    }
    function dispose(){
      sky.dispose();panorama?.dispose();
      table.texture.dispose(); target.dispose(); fogNoise.dispose(); screen.geometry.dispose(); material.dispose();
    }
    const {areaCount,exitCount,trailCount,season,central}=material.uniforms;
    const channels={foret:'x',cite:'y',marais:'z',canyon:'w'};
    const tracks=new Map(),pulses=new Float32Array(columns);
    function scout(index,points,value){
      if(value>0)tracks.set(index,{points,value});
      else tracks.delete(index);
    }
    function climate(zones,seconds,still){
      // Les cinq grandes ouvertures ont des indices réservés. Regrouper les
      // petites sans trou pour ne traiter que les découvertes effectives.
      let count=0;
      for(let i=0;i<exits.length;i++){
        const e=exits[i];
        if(i>=5&&e.z<=0)continue;
        const j=i<5?i:Math.max(count,5),l=links[i];
        table.write(0,j,e.x,e.y,e.z,e.w);
        table.write(1,j,l.x,l.y,l.z,l.w);
        if(e.z>0)count=j+1;
      }
      exitCount.value=count;
      const s=zones[0].state.season;
      season.value.set(+(s==='spring'),+(s==='summer'),+(s==='autumn'),+(s==='winter'));
      areaCount.value=zones.length;
      central.value.set(0,0,0,0);
      for(let i=0;i<zones.length;i++){
        const {key,climateKey,x,z,rx,rz,amount,state}=zones[i];
        if(channels[key])central.value[channels[key]]=amount;
        table.write(2,i,x,z,rx,rz);
        table.write(3,i,state.cloud*amount,state.rain*amount,state.snow*amount,state.mist*amount);
        pulses[i]=still?0:window.NPAtlasMeteo.lightning(climateKey,seconds)*state.storm*amount;
      }
      let j=0;
      for(const [index,track] of tracks){
        table.write(4,j,...track.points);
        table.write(5,j,pulses[j],track.value,+(index===0),0);
        j++;
      }
      trailCount.value=j;
      for(;j<zones.length;j++)table.write(5,j,pulses[j],0,0,0);
      table.upload();
    }
    let currentInterior=-1;
    function interior(index,entry){
      const cover=material.uniforms.arriving.value;
      if(entry.z<1){
        currentInterior=index;
        cover.copy(entry);
      }else if(index===currentInterior){
        cover.set(0,0,0,0);
        currentInterior=-1;
      }
    }
    return {render,dispose,scout,interior,climate,auroraPresence,aurora:material.uniforms.aurora};
  };
})();
