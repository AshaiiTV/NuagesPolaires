/* Atmosphère de l'atlas. La profondeur de la scène place la brume sous les
 * arbres et les nuages au-dessus des cimes, même en faisant pivoter la vue. */
(() => {
  'use strict';
  // A small flock over the ruins alternates gliding and flapping. Vertices
  // remain in world space so the flock can fly behind a peak or a cloud.
  function makeFlock(T,scene) {
    const offsets=[[0,0,0],[-2.2,1.9,-.7],[-3.4,-2.5,.9],[-6.3,-4.2,-.4],[-5.7,3.8,.4]];
    const count=offsets.length*8*3;
    const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',positions);
    const material=new T.MeshBasicMaterial({color:0x172b37,side:T.DoubleSide});
    const mesh=new T.Mesh(geometry,material);
    mesh.frustumCulled=false;
    scene.add(mesh);
    function fly(t) {
      const {sin,cos,hypot}=Math;
      let n=0;
      offsets.forEach(([lag,gap,height],i)=>{
        const a=t*.166+.07+lag*.028;
        const vx=35*cos(a),vz=-19*sin(a);
        const length=hypot(vx,vz),dx=vx/length,dz=vz/length;
        const x=-19+35*sin(a)-gap*dz,z=4+19*cos(a)+gap*dx;
        const y=15.4+height+sin(t*.72+i)*.37+1.6*sin(a*2);
        const beat=sin(t*12+i*2.7)*Math.max(0,cos(t*1.72+i*.5));
        function put(u,v,h) {
          positions.setXYZ(n++,x+dx*u-dz*v,y+h-.21*v,z+dz*u+dx*v);
        }
        for(const s of [-1,1]) {
          const shoulder=.15+.17*beat,tip=.06+.69*beat;
          put(.32,0,0);put(-.51,0,0);put(-.22,.13*s,0);
          put(.19,0,0);put(-.29,0,0);put(.05,.52*s,shoulder);
          put(-.29,0,0);put(-.18,.54*s,shoulder);put(.05,.52*s,shoulder);
          put(.05,.52*s,shoulder);put(-.18,.54*s,shoulder);put(-.28,1.12*s,tip);
        }
      });
      positions.needsUpdate=true;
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
  window.NPAtmosphere=function(T,renderer,scene,camera,time,night,dusk) {
    const gl2=renderer.capabilities.isWebGL2;
    const useDepth=gl2 || renderer.extensions.has('WEBGL_depth_texture');
    const target=new T.WebGLRenderTarget(1,1,{
      depthBuffer:true,stencilBuffer:false,
      minFilter:gl2?T.LinearMipmapLinearFilter:T.LinearFilter,generateMipmaps:gl2
    });
    if(useDepth)target.depthTexture=new T.DepthTexture(1,1);
    const fogNoise=noiseTexture(T);
    const fly=makeFlock(T,scene);
    const pass=new T.Scene(), flatCamera=new T.OrthographicCamera(-1,1,1,-1,0,2);
    const size=new T.Vector2();
    const inverse=new T.Matrix4(), eye=new T.Vector3();
    const material=new T.ShaderMaterial({
      depthTest:false,depthWrite:false,transparent:false,
      uniforms:{
        terrain:{value:target.texture}, sceneDepth:{value:target.depthTexture},
        vapour:{value:fogNoise}, clock:time, night, dusk, size:{value:size},
        inverseView:{value:inverse}, eye:{value:eye}
      },
      defines:{HAS_DEPTH:+useDepth,MIP_BLUR:+gl2},
      vertexShader:`
        varying vec2 coord;
        void main(){
          coord=uv;
          gl_Position=vec4(position.xy,0.,1.);
        }`,
      fragmentShader:`
        varying vec2 coord;
        uniform sampler2D terrain, sceneDepth, vapour;
        uniform vec2 size;
        uniform mat4 inverseView;
        uniform vec3 eye;
        uniform float clock, night, dusk;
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
        // Une lisière lumineuse, puis des filaments qui se perdent en altitude.
        vec3 curtain(vec2 p,float k) {
          float t=clock*.17+k*4.32;
          float x=p.x+.055*(p.y-.8)*sin(3.2*p.x+t);
          float u=x+.028*sin(14.*x+t)+.012*sin(22.*x-t*.76);
          float low=.812+.064*k+.048*sin(8.*u+t*.6)+.025*sin(16.*u-t)+.014*cos(26.*u+t);
          float h=p.y-low;
          float arc=sin(7.*u-t*.67);
          vec3 folds=noiseAt(vec2(1.7*u-.042*t,.094*t));
          float ray=noiseAt(vec2(7.7*u+.085*t,.07*t)).g;
          float fine=noiseAt(vec2(19.*u-.08*t,.052*t)).b;
          float density=.36*folds.r+.40*ray+.24*fine;
          float sheet=smoothstep(-.009,.013,h)*exp(-max(0.,h)*(8.+11.*folds.b));
          float intensity=(.08+3.1*density*density*density)*sheet+.15*exp(-abs(h)*32.);
          vec3 mint=mix(vec3(.015,.84,.42),vec3(.025,.43,.78),smoothstep(-.88,.75,arc));
          vec3 tint=mix(mint,vec3(.43,.074,.72),smoothstep(.01,.18,h+.082*k+.027*arc));
          return tint*intensity*(.28+folds.g)*(.82-.36*k);
        }
        float stars(vec2 p) {
          vec2 cell=floor(p);
          float id=fract(sin(dot(mod(cell,1000.),vec2(11.13,77.09)))*9711.53);
          vec2 offset=vec2(fract(147.19*id),fract(621.21*id))*.78+.11;
          vec2 delta=(fract(p)-offset);
          float d2=dot(delta,delta);
          return step(.84,id)*(.54+.31*sin(clock*1.6+id*563.))*
            (exp(-d2*410.)+.12*exp(-d2*54.));
        }
        void main(){
          float t=clock;
          #if HAS_DEPTH
            float depth=texture2D(sceneDepth,coord).r;
          #else
            float depth=.42;
          #endif
          vec3 pos=(inverseView*vec4(coord*2.-1.,depth*2.-1.,1.)).xyz;
          // The view direction is constant across the orthographic frustum.
          vec2 rise=eye.xz/max(.31,eye.y);
          vec2 plane=pos.xz+(2.-pos.y)*rise;
          #if HAS_DEPTH == 0
            pos=vec3(plane.x,2.,plane.y);
          #endif
          vec2 wind=vec2(.93,.19)*t;
          vec3 banks=noiseAt((pos.xz-wind*.34)/83.);
          vec2 d=abs(pos.xz/vec2(82.,58.));
          float edge=pow(pow(d.x,2.4)+pow(d.y,2.4),1./2.4);
          edge+=.115*(banks.g-.5)+.055*(banks.r-.5);
          float haze=smoothstep(.78,1.18,edge);
          float blur=smoothstep(.79,1.14,edge);
          vec3 ground=blurredGround(blur);

          // Shallow fog collects above the pools. Depth rejects tree crowns.
          vec2 bog=pos.xz+rise*clamp(3.2-pos.y,0.,3.);
          float marsh=1.-smoothstep(.48,1.08,length((bog-vec2(5.,-40.))/vec2(31.,14.)));
          vec3 wisps=noiseAt((bog-wind*.84)*vec2(.017,.046)+vec2(0.,-.003*t));
          float low=marsh*(1.-smoothstep(2.,6.,pos.y))*
            (.06+.50*smoothstep(.36,.86,wisps.r*.62+wisps.g*.38));
          ground=mix(ground,mix(vec3(.56,.79,.78),vec3(.065,.24,.31),night),low);
          // Two moving cloud decks. Their shadow footprint follows the light.
          vec2 upper=plane+rise*19.;
          vec2 uvA=(upper-wind*1.7)*vec2(.0085,.013)+vec2(.27,.47);
          vec2 uvB=(upper+rise*9.-wind*2.1)*vec2(.011,.019)+vec2(.72,.19);
          vec3 a=noiseAt(uvA);
          vec3 b=noiseAt(uvB);
          float cover=.78*a.r+.22*noiseAt(uvA*2.1+vec2(-.008*t,0.)).g;
          float cloud=smoothstep(.58,.87,cover)*(1.-smoothstep(16.,24.,pos.y));
          float cirrus=smoothstep(.64,.89,b.b);
          vec3 shadow=noiseAt((pos.xz-vec2(12.,5.)-wind*1.7)*vec2(.0085,.013)+vec2(.27,.47));
          ground*=1.-.28*smoothstep(.51,.91,shadow.r);
          // Diffuse tones of the adjacent terrain remain visible in the banks.
          vec3 farColour=mix(vec3(.012,.045,.099),vec3(.22,.40,.48),
            smoothstep(.18,.83,.50*banks.r+.23*a.b+.27*b.g));
          farColour*=1.-.45*smoothstep(1.05,1.8,edge);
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
          float blanket=cloud*.34+cirrus*.14;
          lit=mix(lit,pearl,blanket*(.72+.28*smoothstep(.49,.97,edge)));
          #if MIP_BLUR
            // Le halo suit les feuilles de l’arbre, y compris au zoom.
            if(night>.01) {
              vec3 bloom=blurredGround(.85);
              float amber=smoothstep(.09,.64,bloom.r-bloom.b);
              lit+=vec3(.29,.145,.028)*amber*night*night;
            }
          #endif
          if(coord.y>.62) {
            float horizon=smoothstep(.64,.99,coord.y);
            float peak=1.-.82*smoothstep(5.,15.,pos.y)*(1.-haze);
            lit+=vec3(.47,.092,.032)*dusk*horizon*peak;
            if(night>.001) {
              float n=night*night;
              vec2 uv=coord;
              uv.x=(uv.x-.5)*clamp(size.x/(1.65*size.y),.65,1.45)+.5;
              lit=mix(lit,vec3(.005,.011,.043),.91*n*horizon*peak);
              vec3 lights=curtain(uv,0.)+curtain(uv,1.);
              lights+=vec3(.64,.89,1.)*stars(coord*size/16.)*horizon;
              lit+=lights*n*peak*smoothstep(.62,.75,coord.y)*(1.-.35*cloud);
            }
          }
          gl_FragColor=vec4(lit,1.);
          #include <colorspace_fragment>
        }`
    });
    const screen=new T.Mesh(new T.PlaneGeometry(2,2),material);
    screen.frustumCulled=false; pass.add(screen);
    function render() {
      renderer.getDrawingBufferSize(size);
      target.setSize(size.x,size.y);
      inverse.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
      eye.setFromMatrixColumn(camera.matrixWorld,2);
      fly(time.value);
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      renderer.render(pass,flatCamera);
    }
    function dispose(){
      target.dispose(); fogNoise.dispose(); screen.geometry.dispose(); material.dispose();
    }
    return {render,dispose};
  };
})();
