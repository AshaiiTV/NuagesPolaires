'use strict';
// En CI publique, les décors de contrôle remplacent les créations de l'atelier.
// Les tests utilisent une clé éphémère indépendante de la production.
const {randomBytes}=require('node:crypto');
const {ids,pack,readScenes,siteIds,readSites}=require('../pack-atlas');
function fixture(id,i){
  const name='Pays '+(i+1);
  if(!i)return 'window.NPAtlasNorth={name:'+JSON.stringify(name)+',description:"Scène de test",create(){return {animate(){},dispose(){}}}};';
  return 'window.NPAtlasZones.'+id+'={name:'+JSON.stringify(name)+',description:"Scène de test",origin:['+((i%2?1:-1)*103)+',0,'+(i*40-125)+'],create(){}};';
}
const scenes=process.env.NP_ATLAS_FIXTURE_DIR ? readScenes(process.env.NP_ATLAS_FIXTURE_DIR)
  : Object.fromEntries(ids.map((id,i)=>[id,fixture(id,i)]));
const titles=Object.fromEntries(ids.map(id=>[id,scenes[id].match(/\bname:\s*['"]([^'"]+)/)[1]]));
const sites=process.env.NP_ATLAS_SITE_FIXTURE_DIR ? readSites(process.env.NP_ATLAS_SITE_FIXTURE_DIR)
  : Object.fromEntries(siteIds.map((id,i)=>{
    const x=(i%2?1:-1)*100,z=55-34*Math.floor(i/2);
    return [id,'window.NPAtlasZones.'+id+'={name:"Site '+(i+1)+'",description:"Petit lieu de test",origin:['+x+',1,'+z+'],link:['+x*.69+','+z+','+x+','+z+',7],create(){}};'];
  }));
const siteTitles=Object.fromEntries(siteIds.map(id=>[id,JSON.parse(sites[id].match(/"?name"?:\s*("(?:[^"\\]|\\.)*")/)[1])]));
function sample(){
  const key=randomBytes(32),siteKey=randomBytes(32);
  return {scenes:{...scenes,...sites},encrypted:pack(scenes,key),secret:key.toString('base64'),
    encryptedSites:pack(sites,siteKey,siteIds),siteSecret:siteKey.toString('base64')};
}
module.exports={sample,titles,siteTitles};
