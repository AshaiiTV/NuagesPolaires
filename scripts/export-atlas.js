'use strict';
// A single local HTML document, usable without a server or a network connection.
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..','assets');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const embed=(f,type)=>'data:'+type+';base64,'+fs.readFileSync(path.join(root,f)).toString('base64');
const css=['cartes','atlas-panels','atlas-interface'].map(name=>read('css/'+name+'.css')).join('\n');
const fonts=(read('css/polar-identity.css').match(/@font-face\s*{[^}]*}/g)||[]).join('\n')
  .replace(/\.\.\/fonts\/([\w-]+.woff2)/g,(_,n)=>embed('fonts/'+n,'font/woff2'));
const tracks=fs.readdirSync(path.join(root,'audio','atlas'),{withFileTypes:true})
  .filter(entry=>entry.isFile()&&/\.mp3$/i.test(entry.name))
  .map(entry=>entry.name).sort();
const audioFiles=Object.fromEntries(tracks.map(name=>[
  path.parse(name).name,embed('audio/atlas/'+name,'audio/mpeg')
]));
const parts=['vendor/three/three-0.160.1.min.js','js/atlas-lieux.js','js/atlas-itineraires.js','js/cartes-lisieres.js','js/cartes-meteo.js','js/cartes-maquette.js',
  'js/cartes-cite.js','js/cartes-arbres.js','js/cartes-lointains.js','js/cartes-horizon.js','js/cartes-aurores.js',
  'js/cartes-atmosphere.js','js/atlas-survol.js','js/atlas-audio.js','js/cartes.js'].map(read);
parts.unshift('window.NPAtlasAudioFiles='+JSON.stringify(audioFiles)+';');
parts.push('NPCartes.render(document.querySelector("main"));');
const html='<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<title>Nuages Polaires · Atlas 3D</title><style>'+fonts+
  'html{background:#07141f;color:#f9f8f2}body{margin:0 auto;width:min(96%,1770px);padding:clamp(8px,2.1vw,38px) 0 16px}'+css+
  'main [data-atlas]:not([data-wide=true]) .np-at-scene{height:clamp(436px,calc(100svh - 4.2vw - 4px),min(158cqw,1280px))}'+
  '</style><main></main><!-- '+read('vendor/three/LICENSE.txt')+' -->'+
  parts.map(s=>'<script>'+s.replace(/<\/script/gi,'<\\/script')+'</script>').join('\n')+'</html>';
const destination=path.resolve(process.argv[2]||'test-results/Atlas-ThreeJS.html');
fs.mkdirSync(path.dirname(destination),{recursive:true});
fs.writeFileSync(destination,html);
console.log(destination);
