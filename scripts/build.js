'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const dist=path.join(root,'dist');
fs.rmSync(dist,{recursive:true,force:true});
fs.mkdirSync(dist,{recursive:true});
fs.copyFileSync(path.join(root,'index.html'),path.join(dist,'index.html'));
fs.cpSync(path.join(root,'assets'),path.join(dist,'assets'),{recursive:true,filter:source=>path.basename(source)!=='.DS_Store'});
for(const [route,html] of Object.entries(require('./public-documents')())){
  const dir=path.join(dist,route);
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'index.html'),html);
}
for(const provider of ['discord','google','apple']){
  const dir=path.join(dist,'connexion',provider);
  fs.mkdirSync(dir,{recursive:true});
  fs.copyFileSync(path.join(root,'assets','connexion','retour.html'),path.join(dir,'index.html'));
}
console.log('Site statique préparé dans dist/ ; sources serveur et tests exclus.');
