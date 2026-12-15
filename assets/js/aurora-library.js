/* Bibliothèque Aurore. Les motifs ne dépendent ni de l’ordre des cartes ni du réseau. */
window.NPLibrary = (function () {
  'use strict';
  const seals = {
    duelliste: ['#c0f6ee', '#225358', 'Deux courbes en équilibre',
      '<g transform="rotate(30 80 80)"><path d="M80 33C30 76 57 115 97 120Q43 89 80 33ZM80 127C130 84 103 45 63 40Q117 71 80 127Z" fill="currentColor" fill-opacity=".12"/><path d="M80 65L86 80 80 95 74 80Z" fill="currentColor"/></g>'],
    sauvageon: ['#ffdc9e', '#754431', 'Une crête fracturée',
      '<path d="M39 99L55 70 66 83 80 52 92 80 104 70 121 99 80 116Z M48 96L66 91 80 70 94 91 112 96 80 108Z M80 86V108 M67 91L73 104M93 91L87 104"/><path d="M80 35L83 43 90 45 83 47 80 55 77 47 70 45 77 43Z" fill="currentColor"/>'],
    croise: ['#f1e4be', '#5e562c', 'Une voûte protectrice',
      '<path d="M37 97A43 43 0 0 1 123 97M45 97A35 35 0 0 1 115 97M52 97A28 28 0 0 1 108 97M44 97H116M58 104H102M69 111H91M80 44V32M45 49L52 56M107 56L115 48M34 65L41 68M119 68L126 65"/><path d="M80 72L84 83 92 85 84 87 80 96 76 87 68 85 76 83Z" fill="currentColor"/>'],
    rodeur: ['#c3efd4', '#2a503f', 'Deux feuilles en lisière',
      '<path d="M52 49C33 70 35 104 70 119Q41 89 58 67Q82 42 110 61Q97 44 79 42M106 68Q97 98 72 92Q77 77 106 68ZM73 91Q63 98 69 113M57 89Q79 70 73 58Q58 64 57 89Z"/><circle cx="107" cy="99" r="3" fill="currentColor"/><circle cx="92" cy="111" r="2" fill="currentColor"/>'],
    traqueur: ['#d7ecff', '#365670', 'Une piste dans la neige',
      '<g transform="rotate(-25 80 80)"><ellipse cx="70" cy="65" rx="4" ry="12"/><ellipse cx="84" cy="57" rx="4" ry="13"/><ellipse cx="98" cy="65" rx="4" ry="12"/><path d="M84 76Q62 89 64 106Q84 98 104 106Q107 89 84 76Z" fill="currentColor" fill-opacity=".26"/><circle cx="46" cy="84" r="2"/><circle cx="49" cy="95" r="2"/><circle cx="56" cy="106" r="2"/><circle cx="68" cy="115" r="2"/></g>'],
    flecheur: ['#ffdbb0', '#683a30', 'Un envol au crépuscule',
      '<path d="M34 62Q66 59 80 88Q94 59 126 62Q118 73 104 74L115 75Q107 85 96 85L106 87Q97 95 92 96L95 99 80 111 65 99 68 96Q63 95 54 87L64 85Q53 85 45 75L56 74Q42 73 34 62ZM80 90V111M55 71L80 96 105 71"/><path d="M80 37L84 53 95 57 84 60 80 76 76 60 65 57 76 53Z" fill="currentColor"/>'],
    elementaliste: ['#ffcdc3', '#7c3d39', 'Une braise dans une goutte',
      '<path d="M80 36C81 57 42 68 52 96C66 134 118 114 108 80Q98 95 100 70Q100 56 80 36Z M80 115Q116 101 81 72Q84 84 69 91Q68 82 66 86Q58 101 80 115Z"/><path d="M80 82C85 93 98 102 80 112Q61 105 80 82Z" fill="currentColor" fill-opacity=".47"/>'],
    evocateur: ['#a5f2e7', '#216162', 'Trois orbites liées',
      '<g transform="translate(80 80)"><ellipse rx="17" ry="43" transform="rotate(0)"/><ellipse rx="17" ry="43" transform="rotate(60)"/><ellipse rx="17" ry="43" transform="rotate(120)"/><circle r="8" fill="currentColor" fill-opacity=".5"/></g>'],
    conjurateur: ['#ebcfff', '#543876', 'Un nœud de triangles',
      '<path d="M80 37L117 101H43ZM80 123L43 59H117Z"/><circle cx="80" cy="80" r="20"/><path d="M80 63L83 76 96 80 83 83 80 97 77 83 64 80 77 76Z" fill="currentColor"/>'],
    arcaniste: ['#d4e5ff', '#323c78', 'Une constellation ouverte',
      '<path d="M40 89L56 61 85 77 103 47 116 96 77 108 56 61M51 111L85 77 116 96" stroke-width="1.1"/><circle cx="40" cy="89" r="3" fill="#0c1a29"/><circle cx="56" cy="61" r="3" fill="#0c1a29"/><circle cx="85" cy="77" r="3" fill="#0c1a29"/><circle cx="103" cy="47" r="3" fill="#0c1a29"/><circle cx="116" cy="96" r="3" fill="#0c1a29"/><circle cx="77" cy="108" r="3" fill="#0c1a29"/><circle cx="51" cy="111" r="3" fill="#0c1a29"/><path d="M85 62L88 74 99 77 88 80 85 92 82 80 71 77 82 74Z" fill="currentColor"/>']
  };
  function oathHeader(name,content) {
    const key = normalizeFilterText(name);
    const mark = Object.hasOwn(seals,key) ? seals[key] : null;
    const symbol = mark ? mark[3] : '<text x="80" y="104" text-anchor="middle" fill="currentColor" stroke="none">'+
      esc((Array.from(name.trim())[0] || '✦').toLocaleUpperCase('fr'))+'</text>';
    const color = mark ? mark[0] : '#b8e4fa';
    const hue = mark ? mark[1] : '#363f65';
    return '<div class="serm-head" style="--seal-color:'+color+';--seal-sky:'+hue+'">'+
      '<svg class="serm-seal" viewBox="0 0 160 160" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+
      '<title>'+ (mark ? mark[2] : 'Monogramme') +'</title>'+
      '<g opacity=".65" stroke-width="1"><circle cx="80" cy="80" r="52"/>'+
      '<circle class="serm-outer-ring" cx="80" cy="80" r="60" stroke-dasharray=".1 5" stroke-width="1.6"/>'+
      '<path d="M80 13V31M80 129V147M13 80H31M129 80H147"/></g>'+
      '<path fill="currentColor" stroke="none" d="M80 4L82 11 80 16 78 11ZM147 78L155 80 147 82 143 80ZM80 144L82 149 80 156 78 149ZM17 80L12 82 5 80 12 78Z"/>'+
      symbol+'</svg><div class="serm-head-copy">'+content+'</div></div>';
  }

  function story(lore) {
    const text=String(lore||'').trim();
    if(text.length<=180) return '<p class="serm-lore">'+esc(text)+'</p>';
    const start=text.slice(0,175);
    const lead=start.match(/^.*[.!?](?=\s)/)?.[0] || start.replace(/\s+\S*$/,'');
    return '<details class="serm-lore"><summary>'+esc(lead)+
      ' <span>Lire la suite</span><span>Réduire</span></summary><p>'+
      esc(text.slice(lead.length).trim())+'</p></details>';
  }

  function sort(value) {
    const [field,order] = value.split('-');
    _beastPvSort = field==='pv' ? order : null;
    _beastNivSort = field==='niv' ? order : null;
    _beastAlpha = field==='name' ? order : null;
    renderBGrid('p-bgrd',false);
  }

  function resetBestiary() {
    ge('beast-search-input').value='';
    _beastSearch='';
    _beastFilter='all';
    sort('name-asc');
    ge('beast-search-input').focus();
  }

  function updateBestiary(total) {
    const bar=ge('beast-filters');
    const behavior=ge('beast-behavior');
    if(!bar || !behavior) return;
    const buttons=bar.querySelectorAll('button[data-beh]');
    if(!behavior.options.length){
      buttons.forEach(button=>behavior.add(new Option(button.textContent,button.dataset.beh)));
    }
    behavior.value=_beastFilter;
    buttons.forEach(button=>{
      const active=button.dataset.beh===_beastFilter;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
    const sortKey=_beastPvSort ? 'pv-'+_beastPvSort : _beastNivSort ? 'niv-'+_beastNivSort : 'name-'+(_beastAlpha || 'asc');
    ge('beast-order').value=sortKey;
    ge('beast-count').textContent=total+' créature'+(total>1?'s':'');
    ge('beast-reset').hidden=!_beastSearch && _beastFilter==='all' && sortKey==='name-asc';
  }
  return {oathHeader,story,sort,resetBestiary,updateBestiary};
})();
