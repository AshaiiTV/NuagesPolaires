/* L'horizon ne reçoit aucune donnée de campagne. Cette seconde scène a son
 * propre tampon de profondeur : une cime proche ne peut pas cacher la carte.
 * Le voile des découvertes est composé ensuite, à la résolution de l'atlas. */
window.NPAtlasHorizon=function(T,renderer,camera,flatCamera,noise,smooth,shared){
  'use strict';
  const ranges=new T.Scene(),sky=new T.Scene();
  const peaks=window.NPAtlasLointains(T,noise,smooth);
  ranges.add(peaks);
  const relief=new T.WebGLRenderTarget(1,1);
  const clouds=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const material=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{
      ranges:{value:relief.texture},vapour:shared.vapour,inverseView:shared.inverseView,
      clock:shared.clock,night:shared.night,dusk:shared.dusk,retreat:shared.retreat,
      skyline:shared.skyline,aurora:shared.aurora,lens:{value:camera.position}
    },
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D ranges,vapour,aurora;
      uniform mat4 inverseView;
      uniform vec3 lens;
      uniform float clock,night,dusk,retreat,skyline;
      vec3 palette(vec3 daylight,vec3 sunset,vec3 moon){
        return mix(mix(daylight,sunset,dusk),moon,night);
      }
      void main(){
        // Les deux extrémités du rayon se déduisent de la même projection
        // que le terrain, même pendant le passage de la carte au panorama.
        vec4 at=inverseView*vec4(coord*2.-1.,0.,1.);
        vec3 p=at.xyz/at.w;
        vec4 inc=inverseView[2];
        vec3 sight=normalize(at.xyz*inc.w-inc.xyz*at.w);
        vec2 slope=sight.xz/max(.06,sight.y);
        vec2 foot=p.xz-slope*p.y;
        vec4 ridge=texture2D(ranges,coord);
        float level=ridge.a*255.;
        float summit=smoothstep(10.,46.,level);
        float rangeFog=smoothstep(870.,3550.,length(vec3(foot.x,0.,foot.y)-lens));
        float bend=.105*(coord.x-.57)*(coord.x-.57);
        float high=coord.y-skyline+bend;
        float glow=exp(-4.9*abs(coord.x-.703));
        vec3 sunset=palette(vec3(.74,.52,.19),vec3(1.48,.5,.122),vec3(1.05,.364,.103))*glow;
        vec3 bright=palette(vec3(.56,.745,.87),vec3(.69,.314,.208),vec3(.036,.122,.235));
        vec3 zenith=palette(vec3(.081,.35,.72),vec3(.106,.092,.259),vec3(.004,.012,.048));
        vec3 sky=mix(zenith,bright,exp(-max(0.,high)*12.));
        vec3 distant=palette(vec3(.26,.444,.594),vec3(.258,.153,.177),vec3(.028,.091,.169));
        vec3 rock=ridge.rgb*palette(vec3(3.35,3.04,2.38),vec3(2.81,1.51,1.19),vec3(.91,.97,1.));
        rock+=palette(vec3(.024,.057,.086),vec3(.047,.021,.047),vec3(.002,.003,.008));
        rock=mix(rock,distant,.11+.79*rangeFog);
        vec3 shadow=palette(vec3(.108,.237,.331),vec3(.071,.058,.123),vec3(.007,.017,.056));
        vec3 crest=palette(vec3(1.09,1.1,1.08),vec3(.93,.51,.369),vec3(.33,.605,.976));
        vec3 field=mix(shadow,rock,summit);

        // Le même bruit que dans la brume proche, échantillonné dans le
        // monde et non sur l'écran. Chaque nappe dérive à une vitesse propre.
        vec3 vapourLight=vec3(0.);
        float cover=0.;
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        for(int j=0;j<16;j++){
          float q=(float(j)+grain)/16.;
          float altitude=117.-146.*q;
          vec2 pos=foot+slope*altitude;
          vec2 wind=vec2(-4.65,1.16)*clock;
          vec2 w=pos+wind+vec2(.41,.24)*altitude;
          vec3 a=texture2D(vapour,w/1260.).rgb;
          vec2 uv=w+101.*(a.rg-.5);
          vec3 b=texture2D(vapour,uv/542.).rgb;
          vec3 c=texture2D(vapour,uv/185.+.18*b.gr).rgb;
          float cloud=.38*a.r+.27*b.g+.19*b.r+.16*c.b;
          float opacity=.79*smoothstep(.43,.58,cloud+(q-.59)*.72);
          opacity*=1.-summit*smoothstep(-8.,8.,level-altitude);
          float side=texture2D(vapour,(uv+vec2(9.,-19.))/542.).g;
          float face=clamp(.24+1.23*(b.g-side)+.67*(c.g-.45)+.25*a.b,0.,1.);
          float shape=pow(1.-q,2.65)*(.14+1.17*face);
          float softness=smoothstep(120.,392.,length(pos));
          vec3 tint=shadow+shape*(crest+sunset*(.08+smoothstep(.15,.83,coord.y)));
          tint*=mix(.67,1.,softness);
          vapourLight+=(1.-cover)*opacity*tint;
          cover+=(1.-cover)*opacity;
        }
        // Les crêtes de nuages reçoivent la couleur des rideaux au-dessus
        // d'elles. Leurs creux et la roche restent à l'ombre.
        if(night>.001&&high<.03){
          vec2 uv=vec2(coord.x,clamp(skyline+.108-bend,.61,.955));
          vec3 halo=.48*texture2D(aurora,uv,4.4).rgb+
            .26*(texture2D(aurora,uv+vec2(.066,.03),4.).rgb+texture2D(aurora,uv-vec2(.066,.03),4.).rgb);
          float surface=cover*smoothstep(.04,.29,vapourLight.b);
          vapourLight+=halo*(.095+.35*surface)*night*night*exp(-abs(high+.108)*3.2);
        }
        field=field*(1.-cover)+vapourLight;
        field=mix(field,bright*.75,smoothstep(-.25,.025,high)*.8);
        vec3 lit=mix(field,sky,smoothstep(-.016,.03,high));
        lit+=exp(-46.*abs(high))*(sunset*(.54+.46*night)+bright*.27);
        lit+=vec3(.67,.281,.124)*exp(-125.*abs(high))*glow*glow;
        gl_FragColor=vec4(lit,1.);
      }`
  });
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),material);
  screen.frustumCulled=false;
  sky.add(screen);
  function render(size){
    // Borner le coût du brouillard, en particulier sur les écrans haute densité.
    const ratio=Math.min(.78,Math.sqrt(425000/(size.x*size.y)));
    const width=Math.max(1,Math.round(size.x*ratio)),height=Math.max(1,Math.round(size.y*ratio));
    relief.setSize(width,height);
    clouds.setSize(width,height);
    renderer.setRenderTarget(relief);
    renderer.render(ranges,camera);
    renderer.setRenderTarget(clouds);
    renderer.render(sky,flatCamera);
    return clouds.texture;
  }
  function dispose(){
    relief.dispose();clouds.dispose();
    screen.geometry.dispose();material.dispose();
    peaks.geometry.dispose();peaks.material.dispose();
  }
  return {render,dispose};
};
