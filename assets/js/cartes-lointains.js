// Terrain d’Immensité. La carte, les tuiles de proximité et les prises de vue
// utilisent les mêmes altitudes, indépendamment de la progression de la partie.
(() => {
  'use strict';
  const {sin,cos,abs,max,sqrt,PI,fround}=Math;
  const inner=255,outer=3400,centerZ=-55;
  // Abscisse, profondeur, orientation, demi-longueur, demi-largeur et altitude.
  const chains=[
    [-680,-417,.23,490,153,190],[-394,-50,-.73,272,117,127],[-173,368,.28,315,127,99],
    [390,-325,-.63,335,140,183],[621,59,.46,561,152,138],[75,-734,-.33,710,112,159],
    [-1011,253,.64,505,197,143],[25,-1283,.12,1654,192,201],[-515,-1804,-.17,2407,320,253],
    [1159,-925,-.81,724,180,251],[1052,333,.46,258,201,196],[532,523,-.28,784,155,148],
    [-1300,-1002,.82,703,128,244],[-452,710,-.1,841,137,156],[-928,-1255,-.4,1646,201,236],
    [-835,999,-.36,702,171,226],[51,1302,.17,1072,181,197],[706,1040,-.55,797,198,231],
    [1425,1081,1.04,824,237,251],[1620,-291,-1.28,1180,244,197],[1903,-1250,-.38,895,211,243],
    [-1472,412,-1.23,887,220,204],[-1959,-322,1.13,1120,268,237],[-1396,1604,-.59,1121,191,216],
    [-58,2091,.26,1532,268,250],[1156,2010,-.47,1218,304,237],[2373,623,1.28,1497,265,231],
    [-2476,661,-.89,1249,286,235],[832,-2446,.31,1809,354,232],[-2036,-1798,.73,1296,263,245],
    [-998,634,.82,453,153,181]
  ].map(([x,z,a,l,w,h])=>({
    x,z,h,ux:cos(a)/l,uz:sin(a)/l,vx:-sin(a)/w,vz:cos(a)/w,
    dx:1.55*(abs(cos(a))*l+abs(sin(a))*w),dz:1.55*(abs(sin(a))*l+abs(cos(a))*w)
  }));
  function terrain(noise,smooth){
    const ridge=(x,z,f)=>1-2*abs(noise(x,z,f));
    function altitude(x,z){
      const r=sqrt(x*x+(z-centerZ)**2);
      // Même socle que la couronne extérieure des terres centrales.
      const ramp=smooth(inner,326,r);
      let base=0;
      if(ramp<1){
        const u=x/.16+500,v=z/.112+500;
        base=1+noise(u,v,146)*12+noise(u,v,47)*5+noise(u,v,18)*1.5;
        if(!ramp)return base;
      }
      const a=x+noise(x,z,155)*89+noise(x,z,30)*13;
      const b=z+noise(x,z,116)*52+noise(x,z,46)*17;
      let crest=0,foot=0;
      for(let i=0;i<chains.length;i++){
        const m=chains[i],dx=a-m.x,dz=b-m.z;
        if(abs(dx)>m.dx||abs(dz)>m.dz)continue;
        const u=m.ux*dx+m.uz*dz,v=m.vx*dx+m.vz*dz;
        const d=sqrt(u*u+v*v);
        crest=max(crest,m.h*(1-d));
        foot=max(foot,m.h*.092*smooth(1.55,.65,d));
      }
      // Les versants se prolongent en piémonts jusqu'aux talwegs.
      const grain=ridge(a,b,85)*.56+ridge(a,b,37)*.27+ridge(a,b,13)*.17;
      const valley=4.8+5*noise(a,b,118)+2.6*noise(a,b,41)+1.2*noise(a,b,12);
      const ground=valley+foot*(.38+.75*grain);
      let y=ground;
      if(crest>0){
        const strata=29*noise(a,b,103)+14*noise(a,b,21)+8*noise(a,b,8);
        const top=crest*(.23+1.01*grain)+strata-7;
        const peak=top<210?top:250-40*Math.exp((210-top)/40);
        const high=-45+smooth(320,408,r)*smooth(outer,2980,r)*smooth(0,21,crest)*(peak+45);
        // Maximum adouci sur douze unités, sans raboter les crêtes.
        const joint=max(0,12-abs(high-ground));
        y=max(ground,high)+joint*joint/48;
      }
      return base+(y-base)*ramp;
    }
    // x,z donnent le coin nord-ouest en unités monde. La même dérivée de
    // part et d'autre d'une limite évite une couture à la jonction de tuiles.
    altitude.tile=function(T,{x,z,size=96,segments=96}){
      if(![x,z,size].every(Number.isFinite)||size<=0||
          !Number.isInteger(segments)||segments<1||segments>512)throw new RangeError('Tuile de relief invalide');
      const geo=new T.PlaneGeometry(size,size,segments,segments);
      const {position,normal}=geo.attributes;
      const color=new T.BufferAttribute(new Float32Array(position.count*3),3);
      const n=new T.Vector3(),shade=new T.Color();
      const grass=new T.Color(0x697959),stone=new T.Color(0x44576f),snow=new T.Color(0xd0e7f2);
      for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
        const k=j*(segments+1)+i,u=fround(x+size*i/segments),v=fround(z+size*j/segments);
        const h=altitude(u,v);
        position.setXYZ(k,u,h,v);
        n.set(altitude(u-.5,v)-altitude(u+.5,v),1,altitude(u,v-.5)-altitude(u,v+.5)).normalize();
        normal.setXYZ(k,n.x,n.y,n.z);
        const detail=noise(u,v,3.8)+.6*noise(u,v,1.9);
        const rock=max(smooth(13,54,h+8*detail),smooth(.85,.46,n.y+.14*detail));
        const ice=smooth(63,118,h+24*noise(u,v,18))*smooth(.32,.85,n.y+noise(u,v,11)*.4);
        const veins=rock*(1-ice)*sin(.49*h+u*.14-v*.11+2*detail);
        shade.copy(grass).lerp(stone,rock).lerp(snow,ice);
        shade.multiplyScalar(.96+.48*noise(u,v,13)+.38*detail+.13*veins);
        color.setXYZ(k,shade.r,shade.g,shade.b);
      }
      geo.setAttribute('color',color);
      const patch=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
      patch.receiveShadow=true;
      patch.userData.altitude=altitude;
      return patch;
    };
    return altitude;
  }

  function create(T,noise,smooth){
    const altitude=terrain(noise,smooth);
    // Pas logarithmique pour garder des triangles fins au premier plan.
    // La dernière colonne rejoint la première sans dupliquer de sommets.
    // Dix anneaux intérieurs prolongent le relief sans déplacer les sommets.
    const sectors=408,rings=160,count=sectors*rings;
    const position=new Float32Array(count*3),color=new Float32Array(count*3);
    const indices=new Uint16Array((rings-1)*sectors*6);
    const ratio=(outer/320)**(1/(rings-11));
    let written=0;
    for(let j=0;j<rings;j++){
      const radius=j<10?inner+(320-inner)*j/10:320*ratio**(j-10);
      for(let i=0;i<sectors;i++){
        const k=j*sectors+i;
        const theta=(i+.5*(j%2))*2*PI/sectors;
        const x=fround(radius*cos(theta)),z=fround(radius*sin(theta)+centerZ);
        position[k*3]=x;
        position[k*3+1]=altitude(x,z);
        position[k*3+2]=z;
      }
      if(!j)continue;
      for(let i=0;i<sectors;i++){
        const k=j*sectors+i,left=i?k-1:k+sectors-1;
        const a=left-sectors,b=k-sectors;
        indices[written++]=a;indices[written++]=b;indices[written++]=left;
        indices[written++]=left;indices[written++]=b;indices[written++]=k;
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(position,3));
    geo.setIndex(new T.BufferAttribute(indices,1));
    geo.computeVertexNormals();
    const normal=geo.attributes.normal.array;
    // Couleurs linéaires du film, déjà ombrées. L’atmosphère applique ensuite
    // la teinte de l’heure et voile les falaises selon la profondeur.
    for(let i=0;i<position.length;i+=3){
      const x=position[i],y=position[i+1],z=position[i+2],slope=normal[i+1];
      const light=max(0,.61*normal[i]+.46*slope-.72*normal[i+2]);
      const snow=smooth(63,118,y+24*noise(x,z,18))*smooth(.32,.85,slope+noise(x,z,11)*.4);
      const diffuse=(.54+.42*noise(x,z,13))*(.2+.8*light);
      color[i]=.006+.087*diffuse+.39*snow*light;
      color[i+1]=.015+.119*diffuse+.43*snow*light;
      color[i+2]=.047+.21*diffuse+.58*snow*light;
    }
    geo.deleteAttribute('normal');
    geo.setAttribute('color',new T.BufferAttribute(color,3));
    // La passe de brume relit l’altitude dans le canal alpha de sa texture
    // dédiée. Le mélange doit rester désactivé pour préserver cette valeur.
    const material=new T.ShaderMaterial({
      vertexColors:true,blending:T.NoBlending,
      vertexShader:`
        varying vec3 tint;
        varying float altitude;
        void main(){
          tint=color;
          altitude=position.y;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 tint;
        varying float altitude;
        void main(){
          gl_FragColor=vec4(tint,clamp(altitude/255.,0.,1.));
        }`
    });
    const peaks=new T.Mesh(geo,material);
    peaks.userData.altitude=altitude;
    peaks.name='Relief des massifs';
    return peaks;
  }
  create.terrain=terrain;
  window.NPAtlasLointains=create;
})();
