'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {compileFunction}=require('node:vm');
const T=require('../assets/vendor/three/three-0.160.1.min.js');

// Exercer la géométrie réellement livrée au navigateur sans contexte WebGL.
const window={};
for(const name of ['cartes-maquette','cartes-lointains']){
  const file=require.resolve('../assets/js/'+name+'.js');
  compileFunction(readFileSync(file,'utf8'),['window'],{filename:file})(window);
}
const {noise,smooth}=window.NPAtlas3D;
const relief=window.NPAtlasLointains(T,noise,smooth);
const altitude=window.NPAtlasLointains.terrain(noise,smooth);
const p=relief.geometry.attributes.position;
const radius=i=>Math.hypot(p.getX(i),p.getZ(i)+55);

test('Le relief à 360° est continu, seuls les deux bords de la couronne sont ouverts',()=>{
  const idx=relief.geometry.index.array;
  const edges=new Map();
  function edge(a,b){
    const key=Math.min(a,b)*p.count+Math.max(a,b);
    edges.set(key,(edges.get(key)||0)+1);
  }
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2];
    const area=(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))
      -(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a));
    assert.ok(area>0,'Triangle retourné ou dégénéré');
    edge(a,b);edge(b,c);edge(c,a);
  }
  let inner=0,outer=0;
  for(const [key,n] of edges){
    if(n===2)continue;
    assert.equal(n,1,'Arête partagée par plus de deux faces');
    const a=radius(Math.floor(key/p.count)),b=radius(key%p.count);
    if(Math.abs(a-255)<.001&&Math.abs(b-255)<.001)inner++;
    else if(Math.abs(a-3400)<.001&&Math.abs(b-3400)<.001)outer++;
    else assert.fail('Trou entre les rayons '+a+' et '+b);
  }
  assert.ok(inner>0&&outer>0);
  assert.equal(p.count-edges.size+idx.length/3,0);
});

test('Les vallées rejoignent le socle central et les sommets du film conservent leur altitude',()=>{
  for(let i=0;i<360;i+=5){
    const a=i*Math.PI/180,x=255*Math.cos(a),z=255*Math.sin(a)-55;
    const u=x/.16+500,v=z/.112+500;
    const expected=1+12*noise(u,v,146)+5*noise(u,v,47)+1.5*noise(u,v,18);
    assert.ok(Math.abs(altitude(x,z)-expected)<1e-8);
  }
  // Repères du relief utilisé par Immensité, indépendants du découpage des tuiles.
  for(const [x,z,h] of [[-680,-417,161.82],[390,-325,148.56],[621,59,126.91],
      [25,-1283,183.31],[-998,634,147.24]]){
    assert.ok(Math.abs(altitude(x,z)-h)<.02,'Cime déplacée en '+x+', '+z);
  }
  const sectors=new Float32Array(36);
  let low=Infinity,high=-Infinity;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),h=p.getY(i);
    assert.equal(h,Math.fround(altitude(x,z)));
    if(radius(i)>=330&&radius(i)<850&&h<14){
      low=Math.min(low,h);high=Math.max(high,h);
    }
    const k=(36+Math.floor(Math.atan2(z+55,x)*18/Math.PI))%36;
    sectors[k]=Math.max(sectors[k],h);
  }
  assert.ok(low>0&&high-low>7,'Le terrain des vallées doit rester modelé');
  assert.ok(Math.min(...sectors)>100,'Un secteur entier a perdu ses cimes');
});

test('Une tuile de proximité reprend le sommet du panorama et se raccorde aux tuiles voisines',()=>{
  let highest=0;
  for(let i=1;i<p.count;i++)if(p.getY(i)>p.getY(highest))highest=i;
  const x=p.getX(highest)-32,z=p.getZ(highest)-32;
  const options={x,z,size:64,segments:64};
  const middle=relief.userData.altitude.tile(T,options);
  const east=altitude.tile(T,{...options,x:x+64});
  const south=altitude.tile(T,{...options,z:z+64});
  const pos=middle.geometry.attributes.position;
  assert.equal(pos.getY(32*65+32),p.getY(highest));
  assert.equal(middle.geometry.index.count,6*64*64);
  for(let i=0;i<pos.count;i++){
    assert.equal(pos.getY(i),Math.fround(altitude(pos.getX(i),pos.getZ(i))));
  }
  for(const name of ['position','normal','color']){
    const a=middle.geometry.attributes[name],b=east.geometry.attributes[name],c=south.geometry.attributes[name];
    for(let i=0;i<=64;i++){
      assert.deepEqual(new T.Vector3().fromBufferAttribute(a,i*65+64),new T.Vector3().fromBufferAttribute(b,i*65));
      assert.deepEqual(new T.Vector3().fromBufferAttribute(a,64*65+i),new T.Vector3().fromBufferAttribute(c,i));
    }
  }
  const ray=new T.Raycaster(new T.Vector3(x+32,300,z+32),new T.Vector3(0,-1,0));
  const hit=ray.intersectObject(middle,false)[0];
  assert.ok(hit&&Math.abs(hit.point.y-p.getY(highest))<.001);
});
