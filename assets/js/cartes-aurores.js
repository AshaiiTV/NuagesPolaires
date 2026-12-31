/* Ciel commun au paysage, aux nuages et aux reflets. Trois voiles plissés
 * entourent la carte. Leur parallaxe suit le point de vue du visiteur. */
window.NPAtlasAurores=function(T,renderer,camera,clock,noiseMap){
  'use strict';
  const sky=new T.Scene(),lens=new T.PerspectiveCamera(46,1,100,16000);
  // Une lumière diffuse pour les nuages. Les détails et les étoiles
  // restent nets dans le ciel, sans projeter de traînées sur la brume.
  const blur=renderer.capabilities.isWebGL2;
  const target=new T.WebGLRenderTarget(1,1,{
    depthBuffer:false,generateMipmaps:blur,minFilter:blur?T.LinearMipmapLinearFilter:T.LinearFilter
  });
  const geometry=new T.BufferGeometry(),vertices=[],triangles=[];
  const count=1408,steps=9;
  for(let layer=0;layer<3;layer++){
    for(let i=0;i<=count;i++)for(let j=0;j<=steps;j++){
      const n=vertices.length/3;
      vertices.push(2*Math.PI*i/count,j/steps,layer);
      if(i&&j)triangles.push(n-steps-2,n-1,n,n-steps-2,n,n-steps-1);
    }
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex(triangles);
  const material=new T.ShaderMaterial({
    uniforms:{clock,vapour:{value:noiseMap}},
    side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,forceSinglePass:true,
    depthTest:false,depthWrite:false,
    vertexShader:`
      uniform float clock;
      varying vec4 curtain;
      void main(){
        float layer=position.z;
        float a=position.x, h=position.y;
        float t=clock*(.143-.017*layer)+2.32*layer;
        float wave=sin(a*4.+t+.86*sin(5.*a-.41*t))+.34*sin(a*11.-t*.72+layer);
        float fold=sin(13.*a+wave*1.6+t*.36);
        float ripple=sin(37.*a+2.6*fold-t);
        float angle=a+.013*fold+.0017*ripple+.044*h*(.5+sin(a*6.+t));
        float r=4060.+1980.*layer+419.*wave+103.*fold+21.*ripple;
        float bottom=442.+242.*layer+302.*wave+86.*fold+16.*ripple;
        float elevation=bottom+(h-.145)*(1340.+602.*layer+286.*cos(6.*a-t));
        vec3 p=vec3(sin(angle)*(r+h*305.),elevation,-cos(angle)*(r+h*305.));
        curtain=vec4(a,h,layer,wave);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float clock;
      uniform sampler2D vapour;
      varying vec4 curtain;
      void main(){
        float h=curtain.y-.145,layer=curtain.z;
        float t=clock*.046+layer*.137;
        float u=curtain.x*.15915494;
        // Périodes entières pour fermer les voiles même à la traversée du nord.
        vec3 wide=texture2D(vapour,vec2(4.*u+.16*t,.73*t+.07*h)).rgb;
        vec3 threads=texture2D(vapour,vec2(56.*u-.88*t,.31*t+.15*h)).rgb;
        float strand=texture2D(vapour,vec2(173.*u+t*.6,.41*t+.062*h)).r;
        float pulse=.5+.5*sin(5.*curtain.x-clock*.22+layer*2.+curtain.w);
        float strength=(.027+1.23*smoothstep(.295,.74,.62*wide.r+.38*wide.b))*
          (.255+.745*smoothstep(.02,.81,pulse));
        float body=max(0.,h+.026*(threads.g-.5));
        float rays=pow(.06+.69*threads.r+.57*strand,2.5);
        float reach=exp(-body*(4.4+6.6*wide.g));
        float spark=exp(-abs(h)*37.)*(.108+.54*rays);
        float edge=smoothstep(-.046,.043,h+.034*(threads.b-.5));
        float haze=exp(-abs(h)*12.)*.15;
        float run=reach*edge*(.18+1.26*rays);
        float teal=smoothstep(-.72,.84,sin(18.849556*u+clock*.12+layer*2.)+.56*curtain.w);
        vec3 base=mix(vec3(.023,.66,.29),vec3(.008,.329,.64),teal);
        vec3 purple=mix(vec3(.155,.066,.70),vec3(.65,.041,.44),wide.b);
        vec3 tint=mix(base,purple,smoothstep(.01,.36,h+.103*layer+.039*curtain.w));
        vec3 light=(tint*(run+haze)+spark*mix(base,vec3(.42,.93,.71),.19));
        float taper=smoothstep(-.145,-.046,h)*(1.-smoothstep(.59,.847,h));
        gl_FragColor=vec4(light*strength*taper*(1.25-.31*layer),1.);
      }`
  });
  const sheets=new T.Mesh(geometry,material);
  sheets.frustumCulled=false;
  sky.add(sheets);

  // Le champ d'étoiles reste fixe dans le monde lorsque la carte tourne.
  const stars=new T.BufferGeometry(),points=[];
  for(let i=0;i<3200;i++){
    const a=2*Math.PI*((i*.61803398875)%1),e=.54*((i*.41421356)%1);
    points.push(11000*Math.sin(a),11000*e,-11000*Math.cos(a));
  }
  stars.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const shine=new T.ShaderMaterial({
    uniforms:{clock},transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,
    vertexShader:`
      uniform float clock; varying float intensity;
      void main(){
        float id=fract(sin(dot(position,vec3(.038,.805,.059)))*157.);
        intensity=(.38+.19*sin(clock*1.16+id*117.))*id*id;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=1.3+2.6*id*id*id;
      }`,
    fragmentShader:`
      varying float intensity;
      void main(){
        vec2 q=gl_PointCoord-.5;
        gl_FragColor=vec4(.71,.91,1.,intensity*exp(-dot(q,q)*19.));
      }`
  });
  sky.add(new T.Points(stars,shine));
  function render(size,eye,line){
    const scale=Math.min(1,Math.sqrt(840000/(size.x*size.y)));
    target.setSize(Math.round(size.x*scale),Math.round(size.y*scale));
    const yaw=Math.atan2(eye.x,eye.z);
    const pitch=Math.atan((line-.5)*2*Math.tan(23*Math.PI/180));
    lens.position.copy(camera.position).multiplyScalar(.54);
    lens.position.y*=.55;
    lens.aspect=size.x/size.y;
    lens.rotation.set(-pitch,yaw,0,'YXZ');
    lens.updateProjectionMatrix();
    renderer.setRenderTarget(target);
    renderer.render(sky,lens);
  }
  function dispose(){
    geometry.dispose();stars.dispose();material.dispose();shine.dispose();target.dispose();
  }
  return {render,dispose,texture:target.texture};
};
