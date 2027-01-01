'use strict';
// Les sources privées restent dans l'atelier. Seul le paquet chiffré est versionné.
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes,createCipheriv}=require('node:crypto');
const ids=['nord','z1','z2','z3','z4','z5'];
const siteIds=Object.keys(require('../assets/js/atlas-lieux').siteParents);
const musicIds=ids.map(id=>'musique:'+id);
function readMusic(dir) {
  return Object.fromEntries(ids.map(id=>['musique:'+id,fs.readFileSync(path.join(dir,id+'.mp3'))]));
}
function readSites(dir) {
  return Object.fromEntries(siteIds.map(id=>[id,fs.readFileSync(path.join(dir,'atlas-'+id+'.js'),'utf8')]));
}
function readScenes(dir) {
  return Object.fromEntries(ids.map(id=>[id,fs.readFileSync(path.join(dir,
    'atlas-'+(id==='nord'?'nord-scene':id)+'.js'),'utf8')]));
}
function pack(scenes,key,keys=ids) {
  const bundle={};
  for (const id of keys) {
    const iv=randomBytes(12);
    const cipher=createCipheriv('aes-256-gcm',key,iv);
    cipher.setAAD(Buffer.from(id));
    const data=Buffer.concat([cipher.update(scenes[id]),cipher.final()]);
    bundle[id]=Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');
  }
  return bundle;
}
if(require.main===module){
  const [dir,mode]=process.argv.slice(2);
  if(process.argv.length>4 || ![undefined,'--sites','--music'].includes(mode))throw Error('Option de conditionnement inconnue');
  const key=Buffer.from((mode?process.env.NP_ATLAS_SITES_V1:process.env.NP_ATLAS_SCENES_V1_C7A2) || '','base64');
  if(key.length!==32||!dir)throw Error('Clé de publication et répertoire source nécessaires');
  const [read,keys,file]=mode==='--music'?[readMusic,musicIds,'atlas-musiques.json']:
    mode==='--sites'?[readSites,siteIds,'atlas-sites.json']:[readScenes,ids,'atlas-scenes.json'];
  const bundle=pack(read(dir),key,keys);
  fs.writeFileSync(path.join(__dirname,'../netlify/functions/_shared',file),JSON.stringify(bundle,null,2)+'\n');
}
module.exports={pack,readScenes,ids,siteIds,readSites,musicIds,readMusic};
