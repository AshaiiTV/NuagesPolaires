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
  window.NPAtmosphere=function(T,renderer,scene,camera,time) {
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
        vapour:{value:fogNoise}, clock:time, size:{value:size},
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
        uniform float clock;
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
          ground=mix(ground,vec3(.56,.79,.78),low);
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
          vec3 lit=mix(ground,farColour,haze);
          float flock=smoothstep(.35,.76,banks.b*.51+b.r*.23+a.g*.26);
          float fringe=smoothstep(.76,1.08,edge)*(1.-.56*smoothstep(1.1,1.55,edge));
          float softness=mix(.12,.77,flock)*fringe;
          float light=smoothstep(.28,.85,.64*cover+.36*b.g);
          vec3 pearl=mix(vec3(.26,.43,.58),vec3(1.,.96,.81),light);
          lit=mix(lit,pearl,softness*.67);
          float blanket=cloud*.34+cirrus*.14;
          lit=mix(lit,pearl,blanket*(.72+.28*smoothstep(.49,.97,edge)));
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
