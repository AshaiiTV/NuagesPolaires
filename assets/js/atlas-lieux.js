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
  // Chaque nouvelle piste reçoit une clé libre, sans recalcul des séries
  // historiques. L’ordre dans la région sert uniquement à numéroter les pistes.
  const siteGroups=Object.freeze({
    cite:Object.freeze(['s01','s02','s21','s22','s23']),
    foret:Object.freeze(['s03','s04','s24','s25','s26']),
    marais:Object.freeze(['s05','s06','s27','s28','s29','s51','s52','s53','s54','s55']),
    canyon:Object.freeze(['s07','s08','s30','s31','s32']),
    nord:Object.freeze(['s09','s10','s33','s34','s35']),
    z1:Object.freeze(['s11','s12','s36','s37','s38']),
    z2:Object.freeze(['s13','s14','s39','s40','s41']),
    z3:Object.freeze(['s15','s16','s42','s43','s44']),
    z4:Object.freeze(['s17','s18','s45','s46','s47']),
    z5:Object.freeze(['s19','s20','s48','s49','s50'])
  });
  const siteParents=Object.freeze(Object.fromEntries(Object.entries(siteGroups)
    .flatMap(([parent,ids])=>ids.map(id=>[id,parent])).sort(([a],[b])=>a.localeCompare(b))));
  // La campagne d'exploration commence en forêt. Les anciennes validations
  // restent conservées séparément et ne rouvrent aucun secteur à la migration.
  const regionalFog=true;
  const origins=Object.freeze({nord:'marais',z1:'cite',z2:'foret',z3:'marais',z4:'canyon',z5:'nord'});
  function requiredRegions(zone='nord'){
    const result=[];
    let parent=siteParents[zone]||origins[zone];
    while(typeof parent==='string'&&parent!=='foret'&&(api.regionalFog||!Object.hasOwn(regions,parent))){
      result.unshift(parent);
      parent=origins[parent];
    }
    return result;
  }
  function discoveryKey(zone='nord'){
    return (api.regionalFog?'np_atlas_rp_':'np_atlas_')+zone;
  }
  const api={regions,places,valid,resolve,siteParents,siteGroups,regionalFog,origins,requiredRegions,discoveryKey};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else window.NPAtlasLieux=api;
})();
