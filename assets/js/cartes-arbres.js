/* Atlas de Nuages Polaires. Végétation générée une fois, en coordonnées du relief. */
(() => {
  'use strict';
  // La grille est plus serrée aux extrémités de l'île. Les rangées ont le
  // même nombre de sommets mais leurs abscisses et leurs longueurs varient.
  // Retrouver la facette sous le tronc plutôt que rééchantillonner le bruit
  // du relief, qui pourrait placer son pied quelques décimètres au-dessus.
  function soilSampler(mesh) {
    const position=mesh.geometry.attributes.position;
    const x=i=>position.getX(i), y=i=>position.getY(i), z=i=>position.getZ(i);
    let columns=1;
    while(columns<position.count && z(columns)===z(0)) columns++;
    const rows=position.count/columns;
    return (px,pz)=>{
      let lo=0, hi=rows-1;
      while(hi-lo>1) {
        const mid=(lo+hi)>>1;
        if(z(mid*columns)>pz) hi=mid; else lo=mid;
      }
      const start=lo*columns, end=start+columns-1;
      const t=(pz-z(start))/(z(start+columns)-z(start));
      const at=(i,j)=>x(i)+(x(j)-x(i))*t;
      const left=at(start,start+columns), right=at(end,end+columns);
      if(t<0 || t>1 || px<left || px>=right) return null;
      const i=start+Math.floor((px-left)/(right-left)*(columns-1));
      const lower=px>at(i+1,i+columns);
      const a=lower?i+columns+1:i, b=lower?i+columns:i+1, c=lower?i+1:i+columns;
      const dx=(y(b)-y(a))/(x(b)-x(a));
      const dz=(y(c)-y(a)-dx*(x(c)-x(a)))/(z(c)-z(a));
      return {y:y(a)+dx*(px-x(a))+dz*(pz-z(a)),slope:Math.hypot(dx,dz)};
    };
  }
  window.NPArbres = function ({ T, group, ground, groundMesh, biome, trail, river, marsh, canyon, water, time, night }) {
    // L'aléatoire est local. La même graine restitue les mêmes clairières à chaque visite.
    let seed = 716121;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const range = (a,b) => a + random() * (b-a);
    const turn = Math.PI * 2;
    const vec = (x,y,z) => new T.Vector3(x,y,z);
    const offset = (p,a,r,h) => vec(p.x+r*Math.cos(a),p.y+h,p.z+r*Math.sin(a));
    const soil=soilSampler(groundMesh);
    function smooth(a,b,n) {
      const t=Math.max(0,Math.min(1,(n-a)/(b-a)));
      return t*t*(3-2*t);
    }
    const shade = (hex,k=1) => new T.Color(hex).multiplyScalar(k);
    const mix = (a,b,t) => new T.Color(a).lerp(new T.Color(b),t);

    // Un lot par matériau, sans objet Three.js supplémentaire par arbre ou par feuille.
    const forest = { xyz:[], rgb:[], wind:[] }, gold = { xyz:[], rgb:[], wind:[] };
    const veins = { xyz:[], wind:[] }, clock=time || {value:0};
    const triangles = () => (forest.xyz.length+gold.xyz.length)/9;
    // Même profil pour les branches, les feuilles et les sommets communs d'un arbre.
    // La flexion croît avec la hauteur. Les grandes cimes répondent avec du retard.
    let foot, scale, reach, phase, inertia;
    function profile(p,h,amplitude,base=0) {
      foot=p.y+base;
      scale=1/(h-base);
      reach=amplitude;
      phase=p.x*.064+p.z*.019+.06*Math.sin(p.x*4.8+p.z*8.6);
      inertia=.07+h*.047;
    }
    function flexibility(batch,p) {
      const t=Math.max(0,Math.min(1,(p.y-foot)*scale));
      batch.wind.push(reach*t*(.18+.82*t),phase+t*inertia);
    }
    function windShader(shader) {
      shader.uniforms.npWindTime=time;
      shader.vertexShader='uniform float npWindTime;\nattribute vec2 npWind;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Front de rafale vers l'est, ondulation secondaire dans les branchages.
        float wave=npWindTime-npWind.y-dot(position.xz,vec2(.045,.015));
        float gust=.5+.5*sin(.93*wave+.46*sin(.59*wave+position.z*.16));
        float push=.22+.36*sin(1.65*wave)+.36*gust*gust+.16*sin(3.31*wave+position.z*.19);
        float flex=npWind.x*smoothstep(0.,.72,npWindTime);
        transformed.x+=flex*push;
        transformed.z+=flex*.21*sin(1.59*wave+.86);
        transformed.y-=flex*.09*push*push;`
      );
    }
    // Garder les facettes et la teinte de chaque bouquet jusque dans l'émission.
    // Les fleurs proches du sol partagent le lot ambré, mais restent dans l'ombre.
    function honeyShader(shader) {
      if (time) windShader(shader);
      shader.uniforms.npDusk=night;
      shader.uniforms.npClock=clock;
      shader.uniforms.npRootY={value:heart.y};
      shader.vertexShader='uniform float npClock, npRootY;\nvarying float npHoney;\n'+shader.vertexShader.replace(
        '#include <project_vertex>',
        `float spark=sin(npClock*.81-position.y*.47+position.x*.42+position.z*.28);
        npHoney=smoothstep(3.,7.,position.y-npRootY)*(.89+.11*spark);
        #include <project_vertex>`
      );
      shader.fragmentShader='uniform float npDusk;\nvarying float npHoney;\n'+shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance+=npDusk*npHoney*diffuseColor.rgb*vec3(.79,.88,.57);`
      );
    }
    function face(a,b,c,color,light=1,batch=forest) {
      batch.xyz.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
      const r=color.r*light, g=color.g*light, blue=color.b*light;
      batch.rgb.push(r,g,blue,r,g,blue,r,g,blue);
      if (time) { flexibility(batch,a); flexibility(batch,b); flexibility(batch,c); }
    }
    function mount(batch,name,emissive) {
      if (!batch.xyz.length) return;
      const geom = new T.BufferGeometry();
      geom.setAttribute('position',new T.Float32BufferAttribute(batch.xyz,3));
      geom.setAttribute('color',new T.Float32BufferAttribute(batch.rgb,3));
      geom.computeVertexNormals();
      const material = new T.MeshLambertMaterial({
        vertexColors:true, flatShading:true, emissive, side:T.DoubleSide
      });
      if (time) {
        geom.setAttribute('npWind',new T.Float32BufferAttribute(batch.wind,2));
        material.onBeforeCompile=windShader;
      }
      if (night && batch===gold) {
        material.onBeforeCompile=honeyShader;
        material.customProgramCacheKey=()=>time?'np-honey-wind':'np-honey';
      }
      const mesh = new T.Mesh(geom,material);
      mesh.name=name;
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }

    // Section effilée suivant la direction de la branche. Les cannelures suivent la torsion.
    function limb(spine,widths,color,sides=5,twist=0,lit=false) {
      let ring, tangent, axis;
      const grain = Array.from({length:sides},()=>range(.76,1.23));
      for (let i=0;i<spine.length;i++) {
        const p=spine[i], radius=widths[i];
        tangent=spine[Math.min(spine.length-1,i+1)].clone().sub(spine[Math.max(0,i-1)]).normalize();
        if (!axis || Math.abs(axis.dot(tangent))>.97) {
          axis=Math.abs(tangent.x)>.85 ? vec(0,0,1) : vec(1,0,0);
        }
        axis.addScaledVector(tangent,-axis.dot(tangent)).normalize();
        const binormal = new T.Vector3().crossVectors(tangent,axis);
        const next=[];
        for (let j=0;j<sides;j++) {
          const angle=turn*j/sides+i*twist;
          const r=radius*(twist && j%2 ? .82 : 1);
          next.push(p.clone().addScaledVector(axis,r*Math.cos(angle)).addScaledVector(binormal,r*Math.sin(angle)));
        }
        if (ring) for(let j=0;j<sides;j++) {
          const k=(j+1)%sides;
          face(ring[j],ring[k],next[j],color,grain[j]);
          face(next[j],ring[k],next[k],color,grain[j]*1.05);
          if (lit && night && j%4===0) {
            // Une ligne lumineuse suit une arête de l'écorce et sa flexion exacte.
            const a=spine[i-1].clone().lerp(ring[j],1.04);
            const b=p.clone().lerp(next[j],1.04);
            veins.xyz.push(a.x,a.y,a.z,b.x,b.y,b.z);
            if (time) { flexibility(veins,a); flexibility(veins,b); }
          }
        }
        ring=next;
      }
    }

    // Houppier irrégulier composé de deux couronnes décalées, plus sombre en sous-face.
    function crown(p,r,h,color,batch=forest) {
      const a=range(0,turn), top=offset(p,a,r*.14,h), base=offset(p,a,-r*.08,-h);
      const up=[], down=[];
      for (let i=0;i<5;i++) {
        up.push(offset(p,a+turn*i/5,r*range(.75,1.13),h*range(.22,.62)));
        down.push(offset(p,a+turn*(i+.5)/5,r*range(.75,1.08),-h*range(.26,.64)));
      }
      for (let i=0;i<5;i++) {
        const j=(i+1)%5;
        face(up[i],top,up[j],color,range(1.05,1.35),batch);
        face(down[i],up[i],up[j],color,range(.82,1.16),batch);
        face(down[i],up[j],down[j],color,range(.65,.97),batch);
        face(down[i],down[j],base,color,.57,batch);
      }
    }
    function spray(p,a,h,r,color,batch=forest) {
      const tip=offset(p,a,r,h), knee=offset(p,a,r*.39,h*.64);
      const w=Math.min(r+h,.9)*.13;
      const left=offset(knee,a+Math.PI/2,w,0), right=offset(knee,a-Math.PI/2,w,0);
      face(p,left,right,color,.67,batch);
      face(left,tip,right,color,1.18,batch);
    }

    const heart=vec((616-500)*.16,ground(616,475),(475-500)*.112);
    function elder() {
      profile(heart,16,.91,2.4);
      const trunk=[offset(heart,0,0,-.7),offset(heart,0,0,.52),offset(heart,-.8,.4,2.4),
        offset(heart,2.4,.51,4.6),offset(heart,1.6,.33,6.8),offset(heart,3.8,.5,9),offset(heart,1,.25,12.5)];
      const bark=shade(0x714124);
      limb(trunk,[2.65,1.96,1.29,1.21,.95,.64,.25],bark,20,.14,true);
      // Contreforts et racines rampantes ancrées au sol autour de l'arbre.
      for(let i=0;i<14;i++) {
        const a=i*turn/14, radius=range(3.4,6);
        const root=[offset(trunk[3],a,.82,range(-1.3,1.5)),offset(trunk[2],a+.41,1.03,0)];
        for (const [k,e] of [[.39,.62],[.64,.18],[.78,.09],[1,-.28]]) {
          const p=offset(heart,a+range(-.16,.16)+.2,k*radius,0);
          p.y=soil(p.x,p.z).y+e;
          root.push(p);
        }
        limb(root,[.31,.53,.52,.33,.2,.05],mix(0x623924,0xb07133,random()),7,.1,true);
      }
      // Silhouette en parasol à trois étages de branches. Chaque branche se ramifie
      // en éventail avant de porter des bouquets aux teintes miel, orange et safran.
      for (const [tier,count,distance,altitude] of [[0,9,6.8,7.8],[1,7,4.65,10.8],[2,5,2.25,13.3]]) {
        for (let i=0;i<count;i++) {
          const a=turn*i/count+tier*.43+range(-.17,.17);
          const r=distance*range(.84,1.1), y=altitude+range(-.59,.48);
          const elbow=offset(heart,a-.24,r*.54,y-1.42);
          const tip=offset(heart,a,r,y);
          limb([trunk[2+tier],offset(heart,a+.19,r*.31,y-2.04),elbow,offset(heart,a-.05,r*.82,y-.86),tip],
            [.72-tier*.12,.56-tier*.09,.36,.25,.12],bark,7,.14,true);
          for(let k=0;k<4;k++) {
            const angle=a+(k-1.5)*.81;
            const end=offset(tip,angle,range(.64,1.65),range(.23,1.08));
            const bend=offset(tip,angle,.51,-.28);
            limb([elbow,bend,end],[.18,.13,.038],shade(0x8c4c1a),4);
            crown(end,range(1.1,1.66),range(.78,1.21),mix(0xc95b0c,0xf6a416,random()),gold);
            for(let j=0;j<5;j++) {
              const theta=angle+j*turn/5;
              const tuft=offset(end,theta,range(.65,1.4),range(.22,1.03));
              const leaf=mix(0xe5780c,0xffdc4f,range(.03,.78)+.10*tier);
              crown(tuft,range(.48,.97),range(.43,.88),leaf,gold);
              for (let s=0;s<4;s++) {
                const phi=theta+range(-1.7,1.7);
                const start=offset(tuft,phi,range(.25,.55),range(0,.39));
                spray(start,phi,range(.22,.76),range(.17,.57),shade(0xffda56,range(.68,1.36)),gold);
              }
            }
          }
        }
      }
    }

    function pine(p,h,tone,aridity) {
      profile(p,h,.13*h);
      const a=range(0,turn), width=h*range(.145,.245);
      const foot=offset(p,a,0,-.24), lean=range(-.048,.048)*h;
      const bole=offset(p,a,lean*.28,h*.4);
      limb([foot,bole],[.045*h,.026*h],shade(0x513824),3);
      const color= tone>.75 ? mix(0x317569,0x68aca1,random()) :
        tone<.27 ? mix(0x345431,0x849a43,random()) : mix(0x154e42,0x2d7953,random());
      color.lerp(shade(0xb79744),aridity*.75);
      const tiers=h>2.9 ? 4 : 3;
      for(let k=0;k<tiers;k++) {
        const f=k/(tiers-1), height=.16+.50*f;
        const tip=offset(p,a,lean*(.54+.46*f),h*(.54+.46*f));
        const center=offset(p,a,lean*height,h*height);
        const rim=[];
        for(let i=0;i<8;i++) {
          rim.push(offset(center,a+i*turn/8+k*.45,width*(1-.47*f)*range(.8,1.19),
            h*((i%2?.052:-.029)+range(-.023,.024))));
        }
        for(let i=0;i<8;i++) {
          face(rim[i],tip,rim[(i+1)%8],color,(.56+f*.79)*range(.79,1.18));
        }
      }
    }
    function birch(p,h) {
      profile(p,h,.116*h);
      const a=range(0,turn);
      const fork=offset(p,a,h*.06,h*.39);
      limb([offset(p,a,0,-.21),fork,offset(p,a+.8,h*.1,.84*h)],[h*.065,h*.037,.035],shade(0x896a45),4);
      for(let i=0;i<5;i++) {
        const az=a+i*turn/5;
        const q=offset(p,az,range(.08,.27)*h,range(.59,.91)*h);
        limb([fork,q],[.081,.028],shade(0x77533b),3);
        crown(q,h*range(.16,.29),h*range(.16,.27),mix(0xc25a11,0xfbc53b,random()));
      }
    }
    function cypress(p,h) {
      profile(p,h,.069*h);
      const a=range(0,turn), color=shade(0x5d4931);
      const bend=offset(p,a,h*.12,h*.52), top=offset(p,a-2,.11*h,h*.83);
      limb([offset(p,0,0,-.14),offset(p,a+.6,h*.03,h*.23),bend,top,offset(p,a+.8,.14*h,h)],
        [h*.135,h*.08,h*.063,h*.03,.016],color,5,.24);
      for(let i=0;i<4;i++) {
        const az=a+turn*i/4, end=offset(p,az,h*range(.34,.55),h*range(.68,.94));
        const joint=offset(p,az+.29,h*.31,h*.62);
        limb([i===0?top:bend,joint,end,offset(end,az-.76,h*.09,h*.18)],[h*.048,h*.027,.049,.008],color,3);
        limb([joint,offset(joint,az+1,.18*h,.19*h)],[.051,.009],color,3);
        if (random()<.63) crown(joint,h*.15,h*.069,shade(0x81843b));
      }
    }
    // Saules de berge. Le tronc et les filets de feuillage partagent le
    // profil de vent pour que les frondes restent attachées aux branches.
    function willow(p,h) {
      profile(p,h,.085*h);
      const a=range(0,turn), bark=shade(0x684934);
      const fork=offset(p,a,.09*h,.52*h);
      limb([offset(p,a,0,-.22),offset(p,a+.7,.04*h,.2*h),fork],
        [.093*h,.066*h,.046*h],bark,4);
      const leaf=mix(0x347455,0x9cae48,random());
      for(let j=0;j<3;j++) {
        const az=a+j*turn/3;
        const tip=offset(p,az,.23*h,h*range(.64,.8));
        limb([fork,tip],[.047*h,.02*h],bark,3);
        crown(tip,.28*h,.19*h,leaf);
        for(let i=0;i<5;i++){
          const phi=az+range(-1.6,1.6);
          const edge=offset(tip,phi,.19*h,-.036*h);
          const left=offset(edge,phi-1,.095*h,-.13*h),right=offset(edge,phi+1,.095*h,-.13*h);
          face(tip,left,right,leaf,1.06);
          face(left,offset(edge,phi,.09*h,-h*range(.21,.5)),right,leaf,range(.66,1.18));
        }
      }
    }

    // À l'approche du canyon, les touffes ligneuses deviennent plus petites,
    // puis les feuilles cèdent la place aux brins de graminées blondes.
    function scrub(p,dry,cover) {
      const h=range(.43,.88)*(.54+.46*cover);
      const leaf=mix(0x629644,0xd39844,dry).multiplyScalar(range(.7,1.25));
      profile(p,h,.18*h);
      if(random()<.18+.65*cover) {
        crown(offset(p,0,0,h*.22),h*range(.81,1.32),h*.68,leaf);
      }
      for(let n=0;n<6;n++) {
        spray(p,n*2.4,h*range(.53,1.27),h*range(.37,1.17),leaf);
      }
      if(dry>.36 && random()<.45) {
        const stems=mix(0xd19a4d,0xffdb94,random());
        for(let n=0;n<3;n++) spray(p,n*2.4,h*range(1.37,1.87),h*.43,stems);
      }
    }

    // Au bord de l'eau, les massettes se regroupent en touffes sur la terre émergée.
    function rushes(p) {
      const reeds=mix(0x788738,0xc0ad4a,random());
      const count=random()<.35?4:2;
      for (let i=0;i<count;i++) {
        const q=offset(p,i*2.4,.45*i/count,0);
        const u=q.x/.16+500, v=q.z/.112+500;
        if (trail(u,v) || !['marais','foret'].includes(biome(u,v))) continue;
        const site=soil(q.x,q.z);
        if (!site || site.y<water(u,v) || site.slope>.82) continue;
        q.y=site.y-.11;
        profile(q,1.22,.43,.11);
        for(let n=0;n<6;n++) spray(q,n*2.4,range(.39,1.19),range(.18,.58),reeds);
        if (i===0) {
          const top=offset(q,.4,.15,1.14);
          limb([q,top,offset(top,.4,.05,.31)],[.035,.069,.043],shade(0x79501c),3);
        }
      }
    }

    function glade() {
      for (let i=0;i<80;i++) {
        const a=i*2.4, distance=range(3.2,10.6);
        const p=offset(heart,a,distance,0), u=p.x/.16+500, v=p.z/.112+500;
        if (biome(u,v)!=='foret' || trail(u,v)) continue;
        p.y=soil(p.x,p.z).y-.06;
        if (i%7===0) {
          profile(p,1,0); // Les pierres ne bougent pas.
          const height=range(.54,1.27);
          crown(p,range(.59,1.01),height,mix(0x81765d,0xc0c3ab,random()));
          crown(offset(p,a,.65,.04),.42,height*.53,shade(0x929785));
        }
        profile(p,.69,.15,.06);
        const leaves=mix(0x579451,0xacc84b,random());
        for(let n=0;n<7;n++) spray(p,n*2.4,range(.21,.79),range(.14,.66),leaves);
        const tint=shade([0xffcf49,0xe9ebfc,0xaecff9,0xac8cde][i%4]);
        for(let n=0;n<3;n++) {
          const center=offset(p,n*2.4,range(.12,.44),range(.39,.66));
          limb([p,center],[.024,.012],leaves,3);
          for(let petal=0;petal<4;petal++) {
            const az=petal*turn/4;
            face(center,offset(center,az-.49,.17,.086),offset(center,az+.49,.18,.094),tint,1.25,gold);
          }
        }
      }
    }

    // Deux pans par feuille, autour d'une nervure. Le vent qui plie la cime
    // emporte aussi les feuilles jusqu'au sol. Un lot opaque pour la clairière.
    function fallingLeaves() {
      const xyz=[], seeds=[], indices=[];
      for (let i=0;i<78;i++) {
        const k=xyz.length/3, a=range(0,turn), speed=range(.086,.18);
        const radius=range(5,9), scale=range(.14,.29);
        for(const [x,y,z] of [[-1,0,0],[.1,.24,.49],[1,0,0],[.1,.24,-.49]]) {
          xyz.push(x*scale,y*scale,z*scale);
          seeds.push(a,speed,radius,i/78);
        }
        indices.push(k,k+1,k+2,k,k+2,k+3);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      geo.setAttribute('npSeed',new T.Float32BufferAttribute(seeds,4));
      geo.setIndex(indices);
      geo.boundingSphere=new T.Sphere(heart.clone().add(vec(2,5,0)),17);
      const mat=new T.ShaderMaterial({
        side:T.DoubleSide,
        uniforms:{seconds:clock, night, base:{value:heart}},
        vertexShader:`
          uniform float seconds,night;
          uniform vec3 base;
          attribute vec4 npSeed;
          varying vec3 pigment;
          void main(){
            float age=fract(seconds*npSeed.y+npSeed.w);
            float phase=seconds*(1.9+npSeed.y*5.)+npSeed.x;
            float twist=npSeed.x+age*1.04+.08*sin(phase);
            vec3 p=base+vec3(cos(twist)*npSeed.z+5.*age,9.3-9.75*age+.34*sin(phase),
              sin(twist)*npSeed.z+1.6*age);
            float fold=phase*1.41;
            vec3 leaf=position*smoothstep(.0,.13,age)*(1.-smoothstep(.76,.97,age));
            leaf.xy=mat2(cos(fold),sin(fold),-sin(fold),cos(fold))*leaf.xy;
            leaf.xz=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*leaf.xz;
            pigment=mix(vec3(.94,.28,.013),vec3(1.,.86,.19),.5+.5*cos(fold));
            pigment*=mix(.9,1.34,night);
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p+leaf,1.);
          }`,
        fragmentShader:`
          varying vec3 pigment;
          void main(){
            gl_FragColor=vec4(pigment,1.);
            #include <colorspace_fragment>
          }`
      });
      const leaves=new T.Mesh(geo,mat);
      leaves.name='Arbre géant · feuilles au vent';
      group.add(leaves);
    }

    // Deux lots transparents seulement. Le test de profondeur laisse les troncs,
    // les murailles et le relief masquer les traits et les insectes lointains.
    function nightLights(sites) {
      const glow={
        transparent:true, blending:T.AdditiveBlending, depthWrite:false,
        uniforms:{seconds:clock, dusk:night}
      };
      const bark=new T.BufferGeometry();
      bark.setAttribute('position',new T.Float32BufferAttribute(veins.xyz,3));
      const sap=new T.ShaderMaterial({
        ...glow,
        vertexShader:`
          uniform float seconds,dusk;
          varying float strength;
          void main() {
            #include <begin_vertex>
            float flow=.5+.5*sin(.91*position.y+position.x*.37-1.6*seconds);
            strength=smoothstep(.15,.95,dusk)*(.32+.61*flow*flow);
            gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
          }`,
        fragmentShader:`
          varying float strength;
          void main() {
            gl_FragColor=vec4(1.,.51,.09,strength);
            #include <colorspace_fragment>
          }`
      });
      if (time) {
        bark.setAttribute('npWind',new T.Float32BufferAttribute(veins.wind,2));
        sap.onBeforeCompile=windShader;
      }
      const lines=new T.LineSegments(bark,sap);
      lines.name='Arbre géant · sève lumineuse';
      group.add(lines);

      const xyz=[], params=[];
      function swarm(p,count,spread,tint) {
        const beat=range(0,turn);
        for(let i=0;i<count;i++) {
          const spot=offset(p,range(0,turn),range(.4,spread),range(.1,2.4));
          xyz.push(spot.x,spot.y,spot.z);
          params.push(beat+range(-.55,.55),range(0,turn),range(.75,1.26),tint);
        }
      }
      for (let i=0;i<8;i++) {
        const p=offset(heart,i*turn/8,range(6.6,10.8),i%3===0?5.4:1.04);
        swarm(p,5,2.8,range(.0,.32));
      }
      // Les sites sont déjà mélangés et exclus des chemins. Garder des espaces
      // de silence entre les groupes, y compris au niveau de zoom le plus large.
      const centers=[];
      for (const {p,kind,u,v} of sites) {
        if (centers.length===19) break;
        if (kind!=='foret' || u<316 || u>809 || v<200 || v>664) continue;
        if (centers.some(q=>q.distanceToSquared(p)<64)) continue;
        centers.push(p);
        swarm(offset(p,0,0,1.86),4,3.8,range(.32,1));
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      geo.setAttribute('npSwarm',new T.Float32BufferAttribute(params,4));
      const pixels={value:1};
      const light=new T.ShaderMaterial({
        ...glow, uniforms:{...glow.uniforms,pixels},
        vertexShader:`
          uniform float seconds,dusk,pixels;
          attribute vec4 npSwarm;
          varying vec2 glow;
          void main() {
            float t=seconds, id=npSwarm.y;
            float phase=t*(.32+.54*npSwarm.z)+id;
            float glide=.67*sin(.53*phase+npSwarm.x);
            vec3 p=position+vec3(.91*sin(phase+glide)+.23*sin(2.16*phase),
              .41*cos(phase*1.51)+.39*glide+.17*sin(phase*3.1),
              .89*sin(.79*phase+id)+.21*cos(phase*1.93));
            // Les voisins se répondent, avec un second éclat plus bref.
            float beat=1.68*t+npSwarm.x+.63*sin(phase);
            float pulse=.5+.5*sin(beat+.62*sin(beat*2.+id*.21));
            glow=vec2((.09+.91*pulse*pulse)*smoothstep(.07,.88,dusk),npSwarm.w);
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            gl_PointSize=clamp(12.+pixels*.56,14.,34.)*npSwarm.z;
            if (glow.x<.002) gl_Position=vec4(2.,2.,2.,1.);
          }`,
        fragmentShader:`
          varying vec2 glow;
          void main() {
            float d=length(gl_PointCoord-.5)*2.;
            float core=1.-smoothstep(.04,.18,d);
            float edge=max(1.-d,0.);
            vec3 tint=mix(vec3(1.,.66,.08),vec3(.54,1.,.12),glow.y);
            vec3 color=mix(tint,vec3(1.,1.,.54),core*.83);
            gl_FragColor=vec4(color,glow.x*(.97*core+.44*edge*edge*edge));
            #include <colorspace_fragment>
          }`
      });
      const motes=new T.Points(geo,light);
      const size=new T.Vector2();
      motes.name='Forêt calme · lucioles';
      motes.onBeforeRender=(renderer,scene,camera)=>{
        renderer.getDrawingBufferSize(size);
        pixels.value=.5*size.x*camera.projectionMatrix.elements[0];
      };
      group.add(motes);
    }

    // Étendre la lisière au-delà du changement de couleur du sol. Les
    // petites irrégularités font pénétrer les bouquets dans la prairie.
    function habitat(p,u,v,slope,distance,clearance) {
      const clump=.5+.24*Math.sin(p.x*.44+p.z*.23)+.26*Math.cos(p.z*.53-p.x*.17);
      const shift=32*(clump-.5)+17*Math.sin(u*.056+v*.013);
      const lowland=smooth(5.1,1.85,p.y);
      const meadow=smooth(330,163,v+shift)*smooth(284,409,u)*smooth(782,683,u);
      const bog=Math.max(marsh(u,v),meadow)*lowland;
      const riverBank=smooth(65,13,Math.abs(u-river(v)))*lowland*smooth(652,582,v);
      const bank=smooth(1.45,.17,clearance)*smooth(653,564,v);
      const wet=Math.max(bog,riverBank*.84,bank*.81);
      const rainShadow=smooth(521,746,v+shift)*smooth(176,334,u)*smooth(944,777,u);
      const dry=Math.max(rainShadow,.82*canyon(u,v))*(1-.56*wet);
      const rock=Math.max(smooth(.45,1.45,slope),smooth(5.8,11.3,p.y+clump));
      const cover=(1-dry)*(1-wet*.94)*(1-rock)*smooth(8.7,16,distance);
      return {clump,wet,dry,rock,cover};
    }

    // Réserver un disque de terre ferme autour de la souche, y compris au
    // bord des méandres et des chutes où la pente change entre deux faces.
    function dryFoot(p,clearance) {
      if(clearance>1.5) return true;
      for (const [dx,dz] of [[.33,0],[-.33,0],[0,.33],[0,-.33]]) {
        const x=p.x+dx,z=p.z+dz;
        const site=soil(x,z);
        if(!site || site.y<water(x/.16+500,z/.112+500)+.045) return false;
      }
      return true;
    }

    elder();
    glade();
    const sites=[];
    const across=110, along=79;
    for(let i=0;i<across;i++) for(let j=0;j<along;j++) {
      const u=(i+range(.12,.88))*1000/across, v=(j+range(.12,.88))*1000/along;
      const kind=biome(u,v);
      if (kind==='vide' || kind==='eau' || kind==='ville' || trail(u,v)) continue;
      const x=(u-500)*.16,z=(v-500)*.112, distance=Math.hypot(x-heart.x,z-heart.z);
      if(distance<8.7) continue;
      const site=soil(x,z);
      if (!site || site.slope>1.45) continue;
      const clearance=site.y-water(u,v);
      if (clearance<.08) continue;
      const p=vec(x,site.y,z);
      const climate=habitat(p,u,v,site.slope,distance,clearance);
      sites.push({p,kind,u,v,clearance,...climate});
    }
    // Répartir le budget sur toute l'île indépendamment de la densité des biomes.
    for(let k=sites.length-1;k>0;k--) {
      const j=Math.floor(random()*(k+1));
      [sites[k],sites[j]]=[sites[j],sites[k]];
    }
    let snags=0, birches=0, willows=0;
    for (const {p,u,v,clump,wet,dry,rock,cover,clearance} of sites) {
      if (triangles()>99500) break;
      const rooted=clearance>.14 && rock<.8 && dryFoot(p,clearance);
      const cityDistance=Math.hypot((u-228)/137,(v-392)/156);
      if (rooted && cityDistance<1.46 && birches<21 && random()<.15*cover) {
        birch(p,range(2.8,4.6)); birches++;
      } else if (rooted && random()<(.47+clump*.72)*cover) {
        const tone=.5+.21*Math.cos(p.x*.46)+.21*Math.sin(p.z*.68)+range(-.14,.14);
        const h=(range(1.48,3.4)+clump*1.57)*(.41+.59*cover);
        pine(p,h,tone,dry);
      } else if(random()<wet*(1-rock)) {
        if (rooted && willows<34 && random()<.14*(.48+clump)) {
          willow(p,range(2.1,3.58)); willows++;
        } else if (rooted && snags<21 && random()<.11*wet) {
          cypress(p,range(2.2,4.3)); snags++;
        } else if (random()<.84) rushes(p);
      } else if (random()<(1-.94*rock)*(1-.83*dry)*(.67+.45*clump)) {
        scrub(p,dry,cover);
      }
    }
    mount(forest,'Sous-bois, futaie et marais',0x000000);
    mount(gold,'Arbre géant · feuillage ambré',0x582500);
    if (night) {
      nightLights(sites);
      fallingLeaves();
    }
  };
})();
