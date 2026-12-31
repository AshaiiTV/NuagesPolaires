'use strict';
// Les sources privées restent dans l'atelier. Seul le paquet chiffré est versionné.
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes,createCipheriv}=require('node:crypto');
const ids=['nord','z1','z2','z3','z4','z5'];
function readScenes(dir) {
  return Object.fromEntries(ids.map(id=>[id,fs.readFileSync(path.join(dir,
    'atlas-'+(id==='nord'?'nord-scene':id)+'.js'),'utf8')]));
}
function pack(scenes,key) {
  const bundle={};
  for (const id of ids) {
    const iv=randomBytes(12);
    const cipher=createCipheriv('aes-256-gcm',key,iv);
    cipher.setAAD(Buffer.from(id));
    const data=Buffer.concat([cipher.update(scenes[id],'utf8'),cipher.final()]);
    bundle[id]=Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');
  }
  return bundle;
}
if(require.main===module){
  const key=Buffer.from(process.env.NP_ATLAS_SCENES_V1_C7A2 || '','base64');
  if(key.length!==32||!process.argv[2])throw Error('Clé de publication et répertoire source nécessaires');
  const bundle=pack(readScenes(process.argv[2]),key);
  fs.writeFileSync(path.join(__dirname,'../netlify/functions/_shared/atlas-scenes.json'),JSON.stringify(bundle,null,2)+'\n');
}
module.exports={pack,readScenes,ids};
