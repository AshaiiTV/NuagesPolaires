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

    // Le terrain s'étire jusqu'au sentier du biome voisin. Les flancs se
    // rabattent derrière la brume pour ne jamais laisser de bord à pic.
    const land=batch(),water=batch();
    function disc(bucket,count,segments,point){
      let last;
      for(let i=0;i<=count;i++){
        const ring=[];
        for(let j=0;j<segments;j++)ring.push(point(i/count,tau*j/segments));
        if(last)for(let j=0;j<segments;j++){
          const k=(j+1)%segments;
          bucket.quad(last[j],ring[j],last[k],ring[k]);
        }
        last=ring;
      }
    }
    function hue(x,z,y){
      const n=scatter(x,z),t=blend(earth,grass,.54+n+.23*noise(x,z,1.2));
      t.lerp(color(stone),smooth(1,4,y+n));
      if(pool)t.lerp(color(path),.75*smooth(1.24,.95,shore(x,z)));
      const d=x*ux+z*uz,lateral=abs(z*ux-x*uz-curve(d));
      return t.lerp(color(path),.84*smooth(2.1,.48,lateral+n)*smooth(pool?8:3,11,d));
    }
    disc(land,24,64,(u,a)=>{
      const r=u*(25+1.5*sin(a*7)+sin(11*a)),x=r*cos(a),z=r*sin(a);
      const y=ground(x,z);
      return land.point(x,y-smooth(18,25,r)*14,z,hue(x,z,y));
    });
    function roadHeight(d){return mix(.3,(startY-cy)/scale,smooth(13,length,d));}
    // Le sentier suit un col sinueux. Le col s'évase aux deux extrémités
    // et se couvre de la végétation de la région à distance du passage.
    function shoulder(d){
      return 1+.57*smooth(22,0,min(d,length-d))+.36*noise(d,cx,9);
    }
    function roadBed(x,z,d,side){
      const offset=abs(side)/shoulder(d);
      const high=roadHeight(d)+smooth(1,7,offset)*(.72+scatter(x,z)*3.2);
      return mix(ground(x,z)-.13,high,smooth(11,17,d))-smooth(7,12,offset)*10-smooth(length-3,length+3,d)*4;
    }
    let previous;
    const steps=max(24,Math.ceil(length/1.6));
    for(let i=0;i<=steps;i++){
      const d=mix(9,length+3,i/steps),row=[];
      for(let k=-9;k<=9;k++){
        const side=k*1.35*shoulder(d),w=side+curve(d),x=d*ux-w*uz,z=d*uz+w*ux;
        const y=roadBed(x,z,d,side);
        row.push(land.point(x,y,z,hue(x,z,y)));
        if(k>-9&&previous)land.quad(previous[k+8],previous[k+9],row[k+8],row[k+9]);
      }
      previous=row;
    }
    land.finish({},false);
    if(pool){
      const {x,z,rx,rz,tint,level}=pool;
      disc(water,10,48,(u,a)=>{
        const X=x+rx*1.14*u*cos(a),Z=z+rz*1.14*u*sin(a);
        const tone=blend(tint,0xb6ffff,.34*smooth(.52,1,shore(X,Z))+.18*rand());
        return water.point(X,level+.026*sin(X*2+Z),Z,tone);
      });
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
    for(let i=0;i<length-23;i++){
      const d=18+rand()*(length-22),side=(i%2?-1:1)*(3.1+rand()*3.5)*shoulder(d);
      const w=side+curve(d),x=d*ux-w*uz,z=d*uz+w*ux;
      const base=roadBed(x,z,d,side)-.24;
      if(i%3===0&&kind!=='dry')tree(x,z,2.2+rand()*3.6,leaf,kind==='ice'?'pine':kind,base);
      else if(i%3===1)rock(x,z,1.3,1+rand()*1.8,1.4,stone,base,d);
      else tuft(x,z,.92,flower,base+.24);
    }
    solids.finish();
    if(lights.length){
      const geo=new T.BufferGeometry(),pos=[],rgb=[],radii=[];
      for(const [x,y,z,r,tint] of lights){
        pos.push(x,y,z);radii.push(r);color(tint).toArray(rgb,rgb.length);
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
    const spread=23+max(0,-cy)*1.75;
    function carve(X,Z,y){
      const x=(X-cx)/scale,z=(Z-cz)/scale;
      if(abs(x)>abs(dx)+spread||abs(z)>abs(dz)+spread)return y;
      const d=x*ux+z*uz;
      const bed=smooth(spread,15,hypot(x,z));
      const track=d<=8||d>=length?0:smooth(14,6,abs(z*ux-x*uz-curve(d)))*smooth(8,15,d)*smooth(length,length-7,d);
      return min(y,mix(y,cy-3,bed),mix(y,cy+scale*roadHeight(d)-2,track));
    }
    return {animate,carve};
  }
  window.NPAtlasSites={create};
})();
