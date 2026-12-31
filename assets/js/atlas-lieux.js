/* Référentiel partagé par la carte, le panneau MJ et le serveur.
   La clé est stable même si le libellé ou l’ordre des épingles change. */
(function () {
  'use strict';
  const regions = {
    cite:   { name:'Cité en ruines', center:[222,385], label:[226,425], scale:2.22, symbol:'cite' },
    foret:  { name:'Forêt calme', center:[575,469], label:[603,514], scale:2.32, symbol:'foret' },
    marais: { name:'Marais crasseux', center:[567,158], label:[568,152], scale:2.18, symbol:'marais' },
    canyon: { name:'Canyon', center:[559,787], label:[552,794], scale:2.16, symbol:'canyon' }
  };
  // Positions sur l’illustration en millièmes. Les distances graphiques ne sont pas à l’échelle.
  const places = [
    ['place-centrale','Place centrale','cite',238,395],
    ['caserne','Caserne','cite',124,365],
    ['ancienne-mairie','Ancienne mairie','cite',215,280,'Le bâtiment est en partie effondré.'],
    ['entree-des-ruines-du-village','Entrée des ruines du village','cite',348,465],
    ['taverne','Taverne','cite',208,466,'Un sous-sol se trouve sous la taverne.'],
    ['entree-sud-des-ruines','Entrée sud des ruines','cite',172,535],
    ['foret-centrale','Forêt centrale','foret',531,487],
    ['foret-aux-lianes','Forêt aux lianes','foret',433,451],
    ['foret-aux-arbres-sombres','Forêt aux arbres sombres','foret',517,310],
    ['arbre-geant','Arbre géant','foret',616,475],
    ['lisiere-du-canyon','Lisière du canyon','foret',567,624],
    ['marais-crasseux','Marais crasseux','marais',568,152],
    ['bord-du-canyon','Bord du canyon','canyon',555,765],
    ['bord-ouest-du-canyon','Bord ouest du canyon','canyon',426,809],
    ['bord-est-du-canyon','Bord est du canyon','canyon',709,770]
  ].map(([key,name,region,x,y,note],id)=>({key,id,name,region,x,y,note}));
  const keys=new Set(places.map(place=>place.key));
  const valid=key=>keys.has(key);
  function resolve(name) {
    if (typeof name!=='string') return null;
    // Accepter les ornements typographiques Discord et les articles français.
    // Ne jamais confondre « près de la taverne » ou « hors RP » avec le lieu lui-même.
    const normalized=name.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
      .replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'')
      .replace(/^rp-/,'').replace(/^(?:le|la|les|l)-/,'');
    return valid(normalized)?normalized:null;
  }
  // Les identifiants sont stables. Noms et géométrie restent côté serveur.
  // Les deux premières pistes gardent leurs anciennes clés, y compris les
  // validations partielles. Les trois suivantes occupent une nouvelle série.
  const siteGroups=Object.freeze(Object.fromEntries(
    ['cite','foret','marais','canyon','nord','z1','z2','z3','z4','z5'].map((parent,i)=>
      [parent,Object.freeze([2*i+1,2*i+2,21+3*i,22+3*i,23+3*i].map(n=>'s'+String(n).padStart(2,'0')))])));
  const siteParents=Object.freeze(Object.fromEntries(Object.entries(siteGroups)
    .flatMap(([parent,ids])=>ids.map(id=>[id,parent])).sort(([a],[b])=>a.localeCompare(b))));
  const api={regions,places,valid,resolve,siteParents,siteGroups};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else window.NPAtlasLieux=api;
})();
