/* Cité en ruines. Construction en pierre autour d'une cour pavée.
   Toutes les façades et leurs ornements partagent une seule géométrie. */
(() => {
  'use strict';
  window.NPCite = function ({ T, group, ground }) {
    const positions = [], colors = [], palette = new Map();
    const { cos, sin, PI, hypot } = Math;
    const tau = 2 * PI;
    const ivory=0xefd9ad, chalk=0xffecc9, ochre=0xc39a68, gold=0xf6b44b,
      stone=0xc5b49b, weathered=0xa9977f, lichen=0x898267,
      slate=0x406078, lead=0x283c50, recess=0x222a36, copper=0xaa5629;
    let seed=9421;
    function random() {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }
    const pick=list=>list[Math.floor(random()*list.length)];
    const block=()=>pick([ivory,stone,stone,weathered,0xe1c79f,0xceb997]);
    // Repère local en unités du monde, centré sur le plateau à (228,392).
    const level=(x,z)=>ground(228+x/.16,392+z/.112);
    function frame(x,z,angle=0,floor=level(x,z)) {
      const ca=cos(angle),sa=sin(angle);
      return (u,h,v)=>[x+ca*u-sa*v,floor+h,z+sa*u+ca*v];
    }
    function tri(a,b,c,color,shade=1) {
      if (!palette.has(color)) palette.set(color,new T.Color(color));
      const tone=palette.get(color);
      positions.push(...a,...b,...c);
      for (let i=0;i<3;i++) colors.push(tone.r*shade,tone.g*shade,tone.b*shade);
    }
    function quad(a,b,c,d,color,shade) {
      tri(a,b,c,color,shade); tri(a,c,d,color,shade);
    }
    // Le profil peut avoir des hauteurs irrégulières pour les arases brisées.
    function prism(f,profile,z,depth,color,top=color) {
      const front=profile.map(([x,y])=>f(x,y,z+depth/2));
      const back=profile.map(([x,y])=>f(x,y,z-depth/2));
      for (let i=1;i<profile.length-1;i++) {
        tri(front[0],front[i],front[i+1],color);
        tri(back[0],back[i+1],back[i],color);
      }
      for (let i=0;i<profile.length;i++) {
        const j=(i+1)%profile.length;
        const up=profile[j][0]<profile[i][0];
        quad(front[i],back[i],back[j],front[j],up?top:color,up?1:.86);
      }
    }
    function box(f,x,y,z,w,h,d,color,top) {
      prism(f,[[x-w/2,y],[x+w/2,y],[x+w/2,y+h],[x-w/2,y+h]],z,d,color,top);
    }
    function peak(f,x,y,z,w,d,h,color) {
      const tip=f(x,y+h,z);
      const a=f(x-w/2,y,z+d/2),b=f(x+w/2,y,z+d/2),c=f(x+w/2,y,z-d/2),e=f(x-w/2,y,z-d/2);
      tri(a,b,tip,color); tri(b,c,tip,color,.78); tri(c,e,tip,color); tri(e,a,tip,color,.9);
    }
    function pillar(f,x,z,width,h,finial=false) {
      box(f,x,-.56,z,width*1.52,1.02,width*1.52,weathered,ivory);
      box(f,x,.46,z,width*1.22,.19,width*1.22,ochre,ivory);
      box(f,x,.65,z,width,h-.65,width,block());
      box(f,x,h-.18,z,width*1.28,.25,width*1.28,ivory,chalk);
      if (finial) {
        box(f,x,h+.07,z,width*.78,.34,width*.78,stone);
        peak(f,x,h+.41,z,width,width,width*2.7,ivory);
        peak(f,x,h+.41+width*2.25,z,width*.24,width*.24,width*.75,gold);
      }
    }
    // Les voussoirs suivent le profil en ogive et entourent une ouverture réelle.
    function arch(f,x,z,span,spring,rise,band,depth,filled=false) {
      const n=6, half=span/2;
      function curve(i,outer) {
        const u=(i-n)/n, s=Math.sign(u);
        const bend=1-Math.cos(Math.abs(u)*PI/2);
        return [x+s*(half+outer)*Math.sin(Math.abs(u)*PI/2),
          spring+(rise+outer)*(1-.59*Math.abs(u)-.41*bend)];
      }
      for(let i=0;i<2*n;i++) {
        const l=curve(i,0),r=curve(i+1,0);
        const lt=curve(i,band),rt=curve(i+1,band);
        prism(f,[l,r,rt,lt],z,depth,i===n||i===n-1?ochre:block(),ivory);
        if (filled) {
          const top=spring+rise+band+.08;
          prism(f,[lt,rt,[rt[0],top],[lt[0],top]],z,depth*.81,stone);
        }
      }
    }
    function windowSlot(f,x,y,z,w,h) {
      prism(f,[[x-w/2,y],[x+w/2,y],[x+w/2,y+h*.76],[x,y+h],[x-w/2,y+h*.76]],z,.046,recess);
      box(f,x,y-.08,z,w+.18,.1,.16,ochre,ivory);
    }
    function road(x1,z1,x2,z2,w) {
      const dx=x2-x1,dz=z2-z1,d=hypot(dx,dz),steps=Math.ceil(d/.82),angle=Math.atan2(dz,dx);
      for (let j=0;j<steps;j++) {
        const s=(j+.5)/steps;
        const f=frame(x1+dx*s,z1+dz*s,angle);
        const cut=w*(.3+.38*random());
        box(f,0,-.28,-(w-cut)/2,d/steps-.018,.37,cut-.024,block());
        box(f,0,-.28,cut/2,d/steps-.018,.37,w-cut-.024,block());
      }
    }
    road(1.6,.34,-16.6,-3,1.55);
    road(1.6,.34,19.1,8.05,1.85);
    road(1.6,.34,-8.7,15.95,1.5);
    road(1.6,.34,-2,-8,2.4);
    const plaza=frame(1.6,.34);
    function ring(r1,r2,y,n,color) {
      for (let i=0;i<n;i++) {
        const a=tau*i/n,b=tau*(i+1)/n;
        const point=(r,t,h=y)=>plaza(r*cos(t),h,r*sin(t));
        quad(point(r1,a),point(r1,b),point(r2,b),point(r2,a),color||block());
        if (r2>4) quad(point(r2,a),point(r2,b),point(r2,b,-.32),point(r2,a,-.32),weathered);
      }
    }
    ring(0,3.54,.18,40,ivory);
    ring(3.54,3.73,.18,40,ochre);
    ring(3.73,4.36,.18,40);
    ring(4.36,4.55,.18,40,stone);
    for (let i=0;i<8;i++) {
      const a=i*PI/4, tip=plaza(cos(a)*(i%2?1.85:2.96),.19,sin(a)*(i%2?1.85:2.96));
      for (const side of [-1,1]) {
        const p=plaza(cos(a+side*PI/8)*.8,.19,sin(a+side*PI/8)*.8);
        tri(plaza(0,.19,0),side===1?p:tip,side===1?tip:p,side===1?ochre:gold);
      }
    }

    // Le chemin de ronde s'interrompt aux portes et aux brèches.
    const wallPoint=a=>[20.68*cos(a),16.33*sin(a)];
    for (let i=0;i<60;i++) {
      const a=tau*i/60,b=tau*(i+1)/60;
      if ([3,4,5,6,12,13,18,19,20,21,30,31,42,43,51,52,53].includes(i)) continue;
      const [x,z]=wallPoint(a),[u,v]=wallPoint(b);
      const f=frame((x+u)/2,(z+v)/2,Math.atan2(v-z,u-x));
      const length=hypot(u-x,v-z)+.05;
      const breach=[2,7,11,14,17,22,29,32,41,44,50,54].includes(i);
      const h=breach ? .75+random()*1.25 : (i<30?2.45:3.26)+.27*sin(a*4);
      const drop=breach ? .15+.56*random() : 0;
      prism(f,[[-length/2,-1.35],[length/2,-1.35],[length/2,h-drop],[-length/2,h]],0,1.12,block(),ivory);
      box(f,0,-1.6,0,length+.06,1.99,1.49,weathered,stone);
      if (!breach) {
        box(f,0,h,0,length,.19,1.35,ivory,chalk);
        for(const k of [-.25,.25]) {
          if (random()>.29) box(f,k*length,h+.19,-.32,.56,.45,.58,stone,ivory);
        }
        if (!(i%3)) pillar(f,0,-.55,.72,h+.34);
      } else {
        for(let j=0;j<5;j++) box(f,random()-.5,-.35,.8+random(),.52,.38+random()*.51,.43,block());
      }
    }
    function gate(angle,size) {
      const [x,z]=wallPoint(angle);
      const f=frame(x,z,Math.atan2(-16.33*cos(angle),20.68*sin(angle)));
      const h=2.1*size;
      arch(f,0,0,3.35,h,1.78,.44,1.58,true);
      box(f,0,h+2.29,0,4.7,.24,1.66,ivory);
      for (let side of [-1,1]) {
        const k=side*2.32;
        pillar(f,k,0,1.34,h+2.61,true);
        box(f,k,h-.12,0,1.54,.25,1.54,ivory);
        for (const sideZ of [-.68,.68]) windowSlot(f,k,h+.47,sideZ,.39,1.37);
      }
      peak(f,0,h+2.53,0,.61,.62,1.04,gold);
    }
    gate(.498,1.34);
    gate(2.06,.83);

    // L'ancienne mairie. Nef effondrée, perron, croisées et beffroi ouvert.
    const hall=frame(-1.83,-10.07,-.075);
    for(let i=0;i<7;i++) box(hall,0,-.4,4.94-.58*i,5.51-i*.12,.58+i*.2,.59,stone,ivory);
    box(hall,0,-.61,-1.33,7.86,2.06,5.61,weathered,stone);
    for(let i=0;i<4;i++) for(let j=0;j<5;j++) {
      box(hall,(i-1.5)*.98,1.45,.95-j*.96,.94,.06,.915,(i+j)%2?0x716757:0xb99772);
    }
    // Le dallage s'arrête sur le pan de mur effondré au fond de la nef.
    for(let i=-3;i<=3;i++) {
      const h=2.16+1.93*Math.abs(i)/3;
      box(hall,i*.58,1.42,-3.94,.57,h,.58,block(),ivory);
    }
    windowSlot(hall,0,1.53,-3.64,1.4,1.94);
    for(const s of [-1,1]) {
      pillar(hall,s*2.42,.96,.98,7.62,true);
      pillar(hall,s*3.47,1.2,.56,4.36,true);
      box(hall,s*2.42,3.54,.96,1.31,.27,1.43,ivory);
      // Fragments de la bannière sous la corniche de la mairie.
      prism(hall,[[s*2.42-.26,4.88],[s*2.42+.26,5.35],[s*2.42+.26,7.08],[s*2.42-.26,7.08]],1.47,.05,lead);
      box(hall,s*2.42,6.99,1.48,.67,.085,.11,gold);
      box(hall,s*2.42,5.85,1.51,.075,.76,.045,gold);
      for (let i=0;i<3;i++) {
        const h=2.2+random()*2;
        pillar(hall,s*2.69,-1.19-i*1.55,.66,h,i===0);
        box(hall,s*2.71,1.43,-1.19-i*1.55,.59,h-1.42,1.54,block());
      }
    }
    arch(hall,0,1.02,3.98,4.55,3.67,.59,1.19);
    arch(hall,0,1.09,3.58,4.53,3.39,.18,.98);
    for(const s of [-1,1]) {
      box(hall,s*1.87,1.42,1.04,.21,3.15,.88,ivory);
      box(hall,s*1.26,4.97,1.04,.2,1.04,.32,chalk);
      arch(hall,s*.65,1.04,1.24,5.96,.89,.122,.31);
    }
    box(hall,0,5.94,1.04,.17,1.87,.32,ivory);
    peak(hall,0,8.8,1.04,.51,.51,1.33,gold);
    // Tour en gradins, étroites baies à l'étage et flèche irrégulière.
    const bell=frame(-6.34,-10.35,-.1);
    box(bell,0,-.72,0,3.62,2.2,3.64,weathered,ivory);
    box(bell,0,1.48,0,2.82,5.81,2.82,stone);
    for (const side of [-1,1]) {
      for(const depth of [-1,1]) {
        pillar(bell,side*1.36,depth*1.36,.53,7.61,true);
        const tall=side===-1&&depth===1;
        box(bell,side*.92,7.5,depth*.92,.55,3.69,.55,block());
        peak(bell,side*.92,11.19,depth*.92,.68,.68,tall?3.13:1.04+random(),ivory);
      }
      windowSlot(bell,side*.54,3.31,1.43,.44,2.85);
    }
    for (const h of [2.4,6.91,7.34]) box(bell,0,h,0,3.19,.25,3.19,ivory,chalk);
    for (let i=0;i<4;i++) {
      const f=frame(-6.34,-10.35,-.1+i*PI/2);
      arch(f,0,.92,1.4,9.52,1.34,.27,.54,true);
    }
    box(bell,0,11.19,0,2.73,.22,2.73,ivory);
    peak(bell,0,11.41,0,2.41,2.41,3.5,slate);
    peak(bell,0,14.4,0,.39,.39,1.13,gold);

    // L'aqueduc suit la courbe au nord-est. Une arcade reste en ruine.
    const aqueduct=frame(9.68,-10.92,.47);
    for(let i=-2;i<=2;i++) {
      const x=i*3.19;
      pillar(aqueduct,x,0,.73,i===2?3.12:5.63);
      box(aqueduct,x,3.15,0,1.05,.26,1.12,ivory);
      if (i===2) continue;
      if (i===1) {
        prism(aqueduct,[[x,4.98],[x+1,5.12],[x+1.23,5.67],[x,5.67]],0,.8,stone);
      } else {
        arch(aqueduct,x+1.595,0,2.52,3.34,1.75,.43,.84,true);
        box(aqueduct,x+1.595,5.61,0,3.23,.22,1.32,ivory);
        for(const side of [-1,1]) box(aqueduct,x+1.595,5.83,.47*side,3.21,.38,.28,weathered,ivory);
      }
    }
    function house(x,z,yaw,w,d,h,roof) {
      const f=frame(x,z,yaw);
      box(f,0,-.6,0,w+.34,.98,d+.29,weathered,stone);
      box(f,0,.38,0,w,h-.38,d,block());
      box(f,0,h-.19,0,w+.29,.18,d+.37,ivory);
      const a=w/2+.24;
      prism(f,[[-a,h],[a,h],[0,h+w*.48]],0,d+.44,roof,roof);
      prism(f,[[-w*.445,h],[w*.445,h],[0,h+w*.43]],d/2+.24,.08,ivory);
      box(f,0,h+w*.48,0,.14,.12,d+.42,ochre);
      for (const s of [-1,1]) {
        box(f,s*(w/2-.16),.37,0,.37,h-.49,d+.13,stone,ivory);
        for(let i=-1;i<=1;i++) {
          box(f,s*w/2,h-1.29,i*d*.26,.036,.89,.34,recess);
          box(f,s*w/2,h-1.37,i*d*.26,.13,.09,.46,ochre);
        }
      }
      windowSlot(f,0,.18,d/2+.014,.85,1.74);
      for(const side of [-1,1]) windowSlot(f,side*w*.31,h-1.23,d/2+.014,.4,.84);
      box(f,-w*.31,h+.25,-d*.25,.49,w*.33,.55,weathered,ivory);
    }
    house(-15.27,-4,.71,4.5,5.45,3.87,slate);
    house(-11.48,-7.55,.41,3.36,4.65,2.76,lead);
    house(-2.51,8.73,-.36,4.28,3.84,2.57,copper);
    house(-12.72,4.12,-.86,3.44,4.21,2.53,lead);
    house(11.02,-4.32,.26,3.33,2.9,2.29,slate);
    // Vestiges de la colonnade et pans de murs bas à l'est.
    const forum=frame(10.21,.44,.08);
    for(let i=0;i<4;i++) {
      pillar(forum,i*2.41-2.1,0,.48,i===3?1.86:3.64,i===0);
      if(i<2) arch(forum,i*2.41-.895,0,1.95,2.25,1.24,.27,.65);
    }
    for(const [x,z,a] of [[5.47,10.4,.15],[-9.66,6.5,.61],[-10.6,3.8,-1.21],[13.46,9.34,.9]]) {
      const f=frame(x,z,a);
      for(let i=0;i<5;i++) box(f,i*.71,-.35,0,.69,.76+random()*1.48,.78,block(),i%3?stone:lichen);
      for(let i=0;i<7;i++) box(f,random()*3,-.24,.59+random()*1.29,.36+random()*.5,.34+random()*.35,.49,block());
    }
    // Pierres descellées, buissons et petits arbres ayant pris racine dans les ruines.
    function clump(f,x,y,z,r,h,color) {
      const top=f(x+.08*r,y+h,z-.15*r),bottom=f(x,y-h,z);
      const points=[];
      for (let i=0;i<6;i++) {
        const a=i*tau/6, d=r*(.78+random()*.36);
        points.push(f(x+d*cos(a),y+h*(random()-.5)*.51,z+d*sin(a)));
      }
      for (let i=0;i<6;i++) {
        const p=points[i],q=points[(i+1)%6];
        tri(p,top,q,color,.84+.31*random());
        tri(p,q,bottom,color,.55+.25*random());
      }
    }
    function brush(x,z,r) {
      const f=frame(x,z,random()*tau);
      for (let i=0;i<4;i++) {
        const a=i*2.39,k=r*(.15+.34*random());
        clump(f,cos(a)*r*.44,.2*k,sin(a)*r*.44,k,k*.87,
          pick([0x527949,0x829e51,0x50724d,0x809143,0xabb352]));
      }
      for(let i=0;i<6;i++) {
        const x=(random()-.5)*r*1.72,z=(random()-.5)*r*1.72;
        tri(f(x-.12,-.06,z),f(x+.12,-.06,z),f(x+random()-.5,.2+random()*.6,z+.18),
          pick([0x719554,0x99a746,0xcac26d]));
      }
    }
    function maple(x,z,h) {
      const f=frame(x,z,random()*tau);
      const w=.063*h;
      box(f,0,-.18,0,w,h*.75,w,0x633922);
      for (const s of [-1,1]) {
        prism(f,[[0,h*.36],[s*h*.24,h*.65],[s*h*.22,h*.7],[0,h*.46]],0,w*.6,0x6a4626);
      }
      for(let i=0;i<8;i++) {
        const a=i*2.39,r=(i<5?.233:.111)*h;
        const elevation=h*((i<5?.627:.817)+.137*random());
        const tint=pick(i<5?[0xdd7a16,0xe68c1b,0xf5a01c]:[0xffc539,0xffdb55,0xffb52c]);
        clump(f,r*cos(a),elevation,r*sin(a),h*(.19+random()*.1),h*.2,tint);
      }
      brush(x,z,1.31);
    }
    for (const [x,z,h] of [
      [-16.49,1.71,3.76],[-8.37,-3.45,3.23],[4.03,-6.11,4.35],[16.27,-3.17,4.22],
      [10.47,8.48,2.95],[-10.42,10.11,2.47],[4.34,12.41,2.91],[-14.98,-8.02,2.56]
    ]) maple(x,z,h);
    for(let i=0;i<48;i++) {
      const a=i*tau/48;
      if (Math.abs(a-.49)<.19||Math.abs(a-2.06)<.19) continue;
      const x=19*cos(a),z=14.85*sin(a);
      brush(x,z,.58+random()*.85);
      if (random()<.65) {
        const f=frame(x,z,a);
        for(let j=0;j<4;j++) {
          clump(f,-random()*1.16,.06,random()*1.49-.74,.2+random()*.51,.17+random()*.4,block());
        }
      }
    }
    for(const [x,z] of [[-8.28,3.6],[5.22,5.51],[-5.48,3.12],[13,1.62],[6.76,-4.18],
      [1.73,-5.24],[-6.3,-4.19],[8.46,9.63],[-13.65,7.23],[1.9,10.78],[-2.15,12.25]]) {
      brush(x,z,1.29);
      const f=frame(x,z,random()*tau);
      for(let j=0;j<5;j++) clump(f,random()*1.78-.9,.015,random()*1.72-.86,.26+random()*.41,.18+random()*.32,block());
    }
    // Ombre de contact sur la base de la maçonnerie, y compris sans ombres dynamiques.
    const plazaLevel=level(1.6,.34);
    for (let i=0;i<positions.length;i+=3) {
      const h=positions[i+1]-plazaLevel;
      if (h>.8) continue;
      const light=.6+.4*Math.min(1,Math.max(0,h/.8));
      colors[i]*=light; colors[i+1]*=light; colors[i+2]*=light;
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    const city=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true}));
    city.name='Cité en ruines';
    city.position.set((228-500)*.16,0,(392-500)*.112);
    city.castShadow=city.receiveShadow=true;
    group.add(city);
  };
})();
