/* Les petits lieux n'existent dans la scène qu'après confirmation par le serveur.
 * La même géométrie sert à la visite libre et à la cinématique de découverte. */
(()=>{
  'use strict';
  const {sin,cos,hypot,min,max,PI,abs}=Math;
  const tau=2*PI;
  function create(region,ctx){
    const {T,group,batch,blend,color,noise,smooth,mix,time,night}=ctx;
    const {origin:[cx,cy,cz],link:[ax,az],kind='pine',startY=cy,scale=1}=region;
    const [earth,grass,stone,leaf,flower,path]=region.palette||
      [0x38504a,0x709b52,0x807d72,0x336347,0xe3bd5a,0xcebb95];
    let seed=region.seed||541;
    function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    const hard=kind==='dry'||kind==='ice';
    const dx=(ax-cx)/scale,dz=(az-cz)/scale,length=hypot(dx,dz)||1,ux=dx/length,uz=dz/length;
    const bend=min(4.6,length*.057);
    const curve=d=>bend*sin(2*PI*d/length);
    const scatter=(x,z)=>noise(cx+x,cz+z,5.4)+.48*noise(cx+x,cz+z,2.1);
    // Rivage, fond et végétation utilisent la même courbe de niveau.
    let pool=null;
    function shore(x,z){
      if(!pool)return 10;
      return hypot((x-pool.x)/pool.rx,(z-pool.z)/pool.rz)+scatter(x,z)*.14;
    }
    function ground(x,z){
      if(region.inset)return ctx.surface(x,z);
      const r=hypot(x,z),d=x*ux+z*uz,n=scatter(x,z);
      const lateral=abs(z*ux-x*uz-curve(d));
      const road=mix(1,smooth(2,7,lateral),smooth(-3,4,d));
      const hill=smooth(7,18,r+n*3)*(.36+.64*smooth(10,-11,z))*road;
      const top=.29+(.6+hill*3.4)*n+hill*(hard?4.7:3.3);
      if(!pool)return top;
      return mix(pool.level-1.6,top+.11,smooth(.7,1.08,shore(x,z)));
    }
    function pond(x,z,rx,rz,tint){
      pool={x,z,rx,rz,tint,level:-.25};
      return pool.level;
    }

    // Une seule géométrie indexée pour tous les végétaux, pierres et charpentes.
    const solids=batch(),lights=[];
    function join(a,b){
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length;
        solids.quad(a[i],a[j],b[i],b[j]);
      }
    }
    function beam(x,y,z,X,Y,Z,r,tint,end=r,sides=7){
      const axis=new T.Vector3(X-x,Y-y,Z-z).normalize();
      const u=new T.Vector3(abs(axis.y)>.95?1:0,abs(axis.y)>.95?0:1,0).cross(axis).normalize();
      const v=new T.Vector3().crossVectors(axis,u);
      const first=[],last=[],shade=color(tint);
      const a=solids.point(x,y,z,shade),b=solids.point(X,Y,Z,shade);
      for(let i=0;i<sides;i++){
        const turn=tau*i/sides,p=cos(turn),q=sin(turn);
        const j=u.x*p+v.x*q,k=u.y*p+v.y*q,l=u.z*p+v.z*q;
        first.push(solids.point(x+j*r,y+k*r,z+l*r,shade));
        last.push(solids.point(X+j*end,Y+k*end,Z+l*end,shade));
      }
      join(first,last);
      for(let i=1;i<=sides;i++){
        solids.quad(a,first[i%sides],first[i-1],first[i-1]);
        solids.quad(b,last[i-1],last[i%sides],last[i%sides]);
      }
    }
    function rock(x,z,rx,h,rz,tint,base=ground(x,z),twist=0){
      const sides=6,baseShade=color(tint);
      let previous;
      for(const [rise,width] of [[-.12,.87],[.43,1],[.89,.54],[1,0]]){
        const ring=[];
        for(let i=0;i<sides;i++){
          const a=tau*i/sides+twist+.23*rise,w=width*(.83+.3*rand());
          const shade=baseShade.clone().multiplyScalar(.73+rise*.35+.13*rand());
          ring.push(solids.point(x+rx*cos(a)*w,base+h*(rise+width*.21*(rand()-.5)),z+rz*sin(a)*w,shade));
        }
        if(previous)join(previous,ring);
        previous=ring;
      }
    }
    function tree(x,z,h,tint,shape='pine',base=ground(x,z)){
      const bark=0x594032;
      beam(x,base-.25,z,x,base+h*.77,z,h*.045,bark,h*.018,5);
      if(shape==='pine'){
        for(let i=0;i<3;i++){
          const y=base+h*(.15+.2*i);
          beam(x,y,z,x,y+.48*h,z,h*(.235-.044*i),tint,0,7);
        }
        return;
      }
      const bare=shape==='bare',willow=shape==='willow';
      for(let i=0;i<(bare?6:4);i++){
        const a=i*2.4+x,bx=x+cos(a)*h*.18,bz=z+sin(a)*h*.18,by=base+h*(.5+.07*i);
        beam(x,by-h*.19,z,bx,by,bz,h*.026,bark,h*.011,4);
        if(bare){
          beam(bx,by,bz,bx+h*.11*cos(a+.8),by+h*.16,bz+.03*h,.013*h,bark,0,4);
          continue;
        }
        rock(bx,bz,h*.2,h*.33,h*.21,tint,by-.04*h);
        if(willow)for(let k=-1;k<=1;k++){
          const tx=bx+h*.13*cos(a+k),tz=bz+h*.13*sin(a+k);
          beam(tx,by+.14*h,tz,tx+.06*h,by-h*(.2+.22*rand()),tz,.065*h,tint,.009*h,4);
        }
      }
    }
    function tuft(x,z,size,tint,base=ground(x,z)){
      for(let i=0;i<3;i++){
        const a=i*2.09+x,b=cos(a)*size,c=sin(a)*size;
        const top=solids.point(x+.46*b,base+size*(.6+.5*rand()),z+.46*c,color(tint));
        const bottom=blend(tint,earth,.61);
        solids.quad(solids.point(x-.13*c,base-.08,z+.13*b,bottom),
          solids.point(x+.13*c,base-.08,z-.13*b,bottom),top,top);
      }
    }
    function glow(x,y,z,radius,tint){lights.push([x,y,z,radius,tint]);}
    const animate=region.create({...ctx,ground,rand,rock,tree,tuft,beam,pond,glow});

    // Un lieu intérieur emprunte le sol et le cours d'eau existants.
    // Les lisières extérieures ont un bassin continu, de la rive au fond du vallon.
    const breadth=19+min(26,length*.36),back=.84*breadth;
    const front=max(back,length+.28*back);
    function contour(d,side){
      const u=abs((2*d+back-front)/(back+front)),v=abs(side/breadth);
      return max(u,v)+.29*min(u,v)**3;
    }
    function field(x,z,d,side){
      const r=hypot(x,z),n=scatter(x,z),edge=contour(d,side)+.096*n;
      const along=mix(.3,(startY-cy)/scale,smooth(10,length,d));
      const bank=smooth(2,12,abs(side-curve(d)));
      const ridge=bank*(1.55+3.1*n+2.3*noise(x+cx,z+cz,15))+.42*n;
      const y=mix(ground(x,z),along+ridge,smooth(14,24,r));
      const foot=smooth(length-6,length+back*.29,d);
      return y-17*smooth(.91,1.31,edge)-foot*6;
    }
    const outskirts=[];
    let basin;
    if(!region.inset)buildTerrain();
    function buildTerrain(){
      const land=batch();
      function hue(x,z,y,d,side){
        const n=scatter(x,z),t=blend(earth,grass,.54+n+.23*noise(x,z,1.2));
        t.lerp(color(stone),smooth(1,4,y+n));
        if(pool)t.lerp(color(path),.75*smooth(1.24,.95,shore(x,z)));
        const lateral=abs(side-curve(d));
        return t.lerp(color(path),.32*smooth(4.5,.7,lateral+n*2.6)*smooth(pool?8:3,11,d));
      }
      // La largeur dépend du relief à couvrir. Le sol déborde sous la
      // brume de tous côtés, même lorsque ce lieu est le seul à être ouvert.
      const mid=(front-back)*.5,span=(front+back)*.68;
      const rows=Math.ceil(span/1.12),cols=Math.ceil(breadth*1.24);
      let previous;
      for(let i=0;i<=rows;i++){
        const d=mid+span*(2*i/rows-1),row=[];
        for(let k=0;k<=cols;k++){
          const side=breadth*1.36*(2*k/cols-1),x=d*ux-side*uz,z=d*uz+side*ux;
          const y=field(x,z,d,side);
          row.push(land.point(x,y,z,hue(x,z,y,d,side)));
          if(k&&previous)land.quad(previous[k-1],previous[k],row[k-1],row[k]);
        }
        previous=row;
      }
      basin=land.finish({},false).geometry;
      if(pool){
        const {x,z,rx,rz,tint,level}=pool,water=batch();
        let last;
        for(let i=0;i<=10;i++){
          const ring=[];
          for(let j=0;j<48;j++){
            const a=tau*j/48,X=x+rx*.114*i*cos(a),Z=z+rz*.114*i*sin(a);
            const tone=blend(tint,0xb6ffff,.34*smooth(.52,1,shore(X,Z))+.18*rand());
            ring.push(water.point(X,level+.026*sin(X*2+Z),Z,tone));
          }
          if(last)for(let j=0;j<48;j++){
            const k=(j+1)%48;
            water.quad(last[j],ring[j],last[k],ring[k]);
          }
          last=ring;
        }
        water.finish({emissive:tint,emissiveIntensity:.23},false);
      }
      for(let i=0;i<76;i++){
        const a=tau*rand(),r=10.4+rand()*7.8,x=r*cos(a),z=r*sin(a);
        if(z>6&&abs(x)<9||x*ux+z*uz>0&&abs(z*ux-x*uz)<4)continue;
        const size=.6+1.6*rand();
        if(i%4===0&&kind!=='dry')tree(x,z,(3+3*rand())*(z>5?.62:1),leaf,kind==='ice'?'pine':kind);
        else rock(x,z,size,size*(hard?1.67:.89),size*.87,stone,ground(x,z)-.25,a);
      }
      for(let i=0;i<178;i++){
        const a=tau*rand(),r=5+rand()*12,x=r*cos(a),z=r*sin(a);
        if(shore(x,z)<1.02||x*ux+z*uz>0&&abs(z*ux-x*uz)<2)continue;
        tuft(x,z,.24+rand()*.63,i%5?leaf:flower);
      }
      for(let i=0;i<(front+back)*breadth*.085;i++){
        const d=rand()*(length+back)-back,side=(rand()*2-1)*breadth;
        if(contour(d,side)>.94||hypot(d,side)<17||abs(side-curve(d))<2.6)continue;
        const x=d*ux-side*uz,z=d*uz+side*ux;
        const edge=smooth(.98,.58,contour(d,side))*smooth(length,length-16,d);
        const base=field(x,z,d,side)-.24,grove=noise(x,z,11)+rand();
        const from=solids.vertexCount;
        if(kind!=='dry'&&grove>.6&&edge>.13)tree(x,z,2.1+edge*(2+rand()*5),leaf,kind==='ice'?'pine':kind,base);
        else if(i%3)rock(x,z,1.2,1+rand()*1.8,1.4,stone,base,d);
        else tuft(x,z,.92,flower,base+.24);
        outskirts.push({x,z,base,from,to:solids.vertexCount,offset:0});
      }
    }
    const details=solids.finish().geometry;
    if(lights.length){
      const geo=new T.BufferGeometry(),pos=[],rgb=[],radii=[];
      for(const [x,y,z,r,tint] of lights){
        pos.push(x,y,z);radii.push(region.inset?r*scale:r);color(tint).toArray(rgb,rgb.length);
      }
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('shade',new T.Float32BufferAttribute(rgb,3));
      geo.setAttribute('radius',new T.Float32BufferAttribute(radii,1));
      const mat=new T.ShaderMaterial({
        uniforms:{night,time},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        vertexShader:`attribute vec3 shade; attribute float radius; uniform float time;
          varying vec3 tint;
          void main(){
            tint=shade*(.86+.14*sin(time*1.5+position.x*5.));
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            gl_PointSize=clamp(radius*projectionMatrix[1][1]*880.,1.,88.);
          }`,
        fragmentShader:`varying vec3 tint;uniform float night;
          void main(){float d=length(gl_PointCoord-.5);
            gl_FragColor=vec4(tint,(exp(-d*d*24.)+.7*exp(-d*d*220.))*(.22+night));}`
      });
      group.add(new T.Points(geo,mat));
    }
    if(region.inset)return {animate};
    const original=basin.attributes.position.array.slice();
    const fitted=new Set();
    function fit(bounds){
      const nearby=bounds.filter(({origin,rx,rz})=>{
        if(origin===region.origin||fitted.has(origin))return false;
        fitted.add(origin);
        const d=1.5*scale*breadth;
        return origin[0]+1.2*rx>=min(cx,ax)-d&&origin[0]-1.2*rx<=max(cx,ax)+d&&
          origin[2]+1.2*rz>=min(cz,az)-d&&origin[2]-1.2*rz<=max(cz,az)+d;
      });
      if(!nearby.length)return;
      function lower(x,z,y,margin){
        const X=cx+x*scale,Z=cz+z*scale,outer=smooth(12,21,hypot(x,z));
        if(!outer)return y;
        let height=y;
        for(const {origin,rx,rz} of nearby){
          const d=((X-origin[0])/rx)**2+((Z-origin[2])/rz)**2;
          if(d>1.48)continue;
          height=min(height,mix(y,(origin[1]-cy-margin)/scale,outer*smooth(1.48,.88,d)));
        }
        return height;
      }
      const p=basin.attributes.position,v=details.attributes.position;
      for(let i=0;i<p.count;i++){
        const top=lower(p.getX(i),p.getZ(i),original[i*3+1],3);
        p.setY(i,min(p.getY(i),top));
      }
      // Déplacer la plante entière avec son pied, sans déformer le feuillage.
      for(const item of outskirts){
        const {x,z,base,from,to,offset}=item;
        const target=lower(x,z,base,9)-base;
        if(target>=offset)continue;
        for(let i=from;i<to;i++)v.setY(i,v.getY(i)+target-offset);
        item.offset=target;
      }
      p.needsUpdate=v.needsUpdate=true;
      basin.computeVertexNormals();
      basin.computeBoundingSphere();
      details.computeBoundingSphere();
    }
    function carve(X,Z,y){
      const x=(X-cx)/scale,z=(Z-cz)/scale;
      const d=x*ux+z*uz,side=z*ux-x*uz;
      const edge=contour(d,side);
      if(edge>1.17||d>length)return y;
      const weight=smooth(1.17,.69,edge)*smooth(length,length-9,d);
      return min(y,mix(y,cy+scale*field(x,z,d,side)-3,weight));
    }
    return {animate,carve,fit};
  }
  window.NPAtlasSites={create};
})();
