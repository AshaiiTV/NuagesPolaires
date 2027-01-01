/* Mannequin. Les points d’ancrage sont dans le repère des illustrations (490 × 900).
   Seuls les identifiants du catalogue sont dessinés. Les textes de fiche restent dans l’interface. */
window.NPMannequin = (() => {
  'use strict';
  // Centre du buste, bas du col, haut de ceinture, largeur aux épaules,
  // position des genoux et des chevilles, puis main droite à l’écran.
  const fits = {
    'base-f': [245,180,359,209, [204,285,595,197,292,0.89], [359,478]],
    'base-m': [245,160,368,265, [190,299,591,179,311,1.05], [378,477]],
    'base-n': [245,180,364,223, [200,289,595,194,296,0.94], [360,478]]
  };
  // Lumière, demi-teinte, ombre, galon, gemme.
  const colors = {
    steel:   ['#f3fcff','#7d9bb9','#253a63','#ffdb95','#9dfcff'],
    frost:   ['#eeffff','#55b5ef','#123c8d','#bbf7ff','#70fff2'],
    gold:    ['#fff8c6','#eca244','#72351d','#ffec99','#8ffff8'],
    bronze:  ['#ffd9a1','#cb7744','#602835','#ffc777','#aafff4'],
    leather: ['#ffdaaf','#a4633c','#45212a','#eebe7a','#84f9e4'],
    crimson: ['#ffd5ca','#e03951','#650f38','#ffd693','#fff4ba'],
    pine:    ['#c5fff3','#199f86','#103349','#edcf80','#7cfff6'],
    arcane:  ['#f1e4ff','#9563eb','#3c1b73','#ffde90','#ffbcff'],
    shadow:  ['#afb9ec','#465178','#0b0f24','#acbbee','#beccff'],
    ivory:   ['#fffef3','#e1d4ae','#736585','#ffe399','#efffff']
  };
  const path = (d,fill,stroke='none',w=1) =>
    '<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
  const move = (transform,shapes) => '<g transform="'+transform+'">'+shapes+'</g>';
  const mirror = part => part+move('scale(-1 1)',part);
  const ink='#0b1126', hi='var(--np-hi)', base='var(--np-base)', dark='var(--np-dark)',
        edge='var(--np-edge)', gem='var(--np-gem)';
  const line = (d,color,w=2) => path(d,'none',color,w);

  function gradients(id, palette) {
    const [h,m,d] = palette;
    function ramp(name, diagonal, stops) {
      return '<linearGradient id="'+id+name+'" x2="'+(diagonal?'35%':'100%')+'" y2="'+(diagonal?'100%':'0%')+'">'+
        stops.map(([offset,color])=>'<stop offset="'+offset+'%" stop-color="'+color+'"/>').join('')+'</linearGradient>';
    }
    return ramp('metal',false,[[0,d],[15,m],[34,h],[50,m],[79,d],[95,m],[100,d]])+
      ramp('satin',true,[[0,h],[22,m],[68,d],[96,m],[100,d]]);
  }
  function star(size) {
    return move('scale('+size/30+')',
      path('M-16 -16L0 -9 16 -16 9 0 16 16 0 9 -16 16 -9 0Z',base,hi,1.5)+
      path('M0 -31L7 -7 28 0 7 7 0 31 -7 7 -28 0 -7 -7Z',gem,'#fff',1.8)+
      path('M0 0V-29L6 -6 27 0H0V29L-6 6 -27 0Z',hi)+
      path('M0 -8L6 0 0 8 -6 0Z','#fff'));
  }

  function helmet(kind,metal,satin) {
    if (kind==='cloth') {
      return path('M0 6Q54 36 73 87L95 140 68 159 3 197 -60 167 -96 131 -64 81Q-43 32 0 6Z',satin,ink,4)+
        path('M0 10L0 56 -82 131 -37 59Z',base)+
        path('M0 48Q26 65 76 129L0 182 -74 127Q-30 65 0 48Z',ink,edge,5)+
        path('M0 49L45 117 -1 161 -55 125Z','#05091b')+
        mirror(path('M0 9L35 64 44 72 79 125 46 58Z',metal)+
          line('M6 38L37 70 46 71 50 85 88 130',hi,2))+
        path('M-71 130Q-15 129 55 171L0 197Z',satin,edge,2)+
        path('M70 130Q-30 165 -68 162L-2 196 51 171Z',satin,edge,2)+
        move('translate(0 38)',star(15));
    }
    if (kind==='leather') {
      return path('M-69 113L-54 59 -34 39 0 31 39 41 59 70 70 122 42 160 0 174 -51 146Z',dark,ink,4)+
        path('M-53 93L52 93 47 139 0 169 -48 139Z',ink)+
        path('M-71 112L-54 57 -25 32 0 21 29 38 55 63 72 111 0 79Z',satin,edge,3)+
        mirror(path('M0 27L22 72 64 102 37 58Z',base)+
          path('M0 87L61 107 49 130 33 115 0 125Z',metal,ink,2)+
          path('M6 105L47 100 31 116 11 114Z',ink)+
          path('M13 109L39 104 29 111Z',gem)+
          path('M0 127L48 123 31 160 0 178Z',satin,edge,2)+
          line('M5 141L26 134M5 151L21 146',ink,3))+
        move('translate(0 81)',star(16));
    }
    return path('M-64 132L-60 65 -34 37 0 22 37 38 60 65 64 131 42 154 0 184 -45 155Z',satin,ink,5)+
      path('M-62 87L0 63 63 87 49 133 0 154 -52 127Z',ink)+
      mirror(path('M0 27L41 49 63 79 49 98 0 74Z',satin,hi,2)+
        path('M0 28L38 71 60 81 37 52Z',metal)+
        path('M0 88L53 79 44 100 8 117Z',ink,edge,3)+
        path('M8 109L45 91 37 103 13 113Z',gem)+
        path('M0 125L41 111 61 86 59 134 34 162 0 182Z',satin,hi,2)+
        path('M1 128L45 114 28 150 0 181Z',metal)+
        line('M15 130L12 152M28 125L24 144M41 117L36 134',ink,4)+
        path('M49 73L93 36 77 83 56 105Z',metal,edge,2)+
        path('M54 76L90 41 69 75 54 88Z',hi))+
      path('M0 0L17 53 6 108 0 148 -8 112 -15 53Z',metal,edge,3)+
      move('translate(0 69)',star(14));
  }

  function chest(kind,metal,satin) {
    // Col en V et rose au centre du torse, épaulières plus larges sur les pièces rigides.
    const seal=move('translate(0 63)',star(26));
    if(kind==='cloth'){
      return path('M-65 9L0 32 64 6 80 73 46 132 88 199 0 249 -85 199 -47 132 -73 74Z',satin,ink,4)+
        mirror(path('M6 138L50 115 83 198 30 196 0 243Z',satin,edge,2)+
          path('M0 33L53 0 133 20 181 121 106 88 50 56 1 98Z',satin,ink,4)+
          path('M0 32L66 -14 136 14 63 17Z',metal,edge,3)+
          line('M30 28Q79 80 162 106L124 28',edge,3)+
          path('M137 73L145 87 134 87 126 71Z',gem)+
          line('M48 51L15 128M60 164L44 187 35 164',hi,2))+
        path('M-60 125L-2 137 60 124 59 146 0 161 -59 149Z',dark,edge,4)+
        path('M0 125L14 149 0 180 -13 149Z',gem,edge,5)+seal;
    }
    if(kind==='leather'){
      return path('M-100 35L-70 2 0 23 69 3 99 40 56 130 74 164 0 184 -76 164 -55 127Z',satin,ink,5)+
        mirror(path('M0 26L66 2 95 36 61 95 0 135Z',satin,edge,3)+
          path('M0 117L49 80 65 96 53 131 0 144Z',base,ink,2)+
          path('M69 6Q146 -13 155 66L100 81 72 56Z',satin,ink,4)+
          path('M71 12L103 -3 144 15 163 47 103 58Z',satin,edge,3)+
          path('M118 22L125 31 116 38 110 29Z',hi)+
          line('M44 21L75 41 52 67 21 91',dark,6))+
        path('M-67 3L-48 1 71 115 55 133Z',dark,edge,2)+
        path('M81 8L56 1 -76 121 -60 136Z',dark,edge,2)+
        path('M-52 97L-32 78 -15 96 -34 117Z',base,edge,5)+
        path('M-63 121L0 139 64 121 65 145 0 168 -68 143Z',dark,edge,3)+
        path('M21 136L70 128 79 168 37 179Z',satin,edge,3)+
        path('M20 134L73 128 69 146 46 157Z',base,edge,2)+seal;
    }
    return path('M-95 34L-47 -4 0 17 47 -4 95 34 56 126 64 150 0 174 -65 150 -56 126Z',metal,ink,5)+
      mirror(path('M0 96L78 62 61 117 0 158Z',satin,ink,4)+
        path('M0 17L45 -8 91 23 80 80 0 130Z',satin,hi,3)+
        path('M0 19L46 -7 71 15 79 57 23 43Z',metal)+
        path('M32 46L78 58 76 72 56 94Z',dark)+
        path('M33 47L71 53 53 64Z',hi)+
        line('M70 87L53 98 50 96 31 108',edge,2)+
        path('M0 24L33 41 56 77 0 119Z',satin,edge,3)+
        path('M0 29L30 44 14 57 0 62Z',base)+
        path('M9 85L48 75 4 110Z',dark)+
        path('M0 141L59 106 57 125 0 165Z',metal,ink,3)+
        path('M68 8L125 8 165 83 115 79 75 58Z',metal,ink,5)+
        path('M58 10L98 -22 144 4 175 62 108 54Z',satin,edge,4)+
        path('M60 10L98 -22 115 18 174 61 108 53Z',metal)+
        path('M98 -20L141 5 163 48 124 12Z',hi)+
        path('M109 22L123 31 111 42 100 30Z',gem,ink,3)+
        line('M9 158L57 133',edge,4))+
      path('M-19 154L0 136 19 154 0 184Z',metal,edge,4)+seal;
  }

  // La pointe de la botte s’oriente vers l’extérieur.
  function legs(kind,metal,satin,fit) {
    const [left,right,y,footL,footR,width]=fit;
    const plate=kind==='plate',cloth=kind==='cloth';
    function boot(knee,foot,side) {
      const height=810-y;
      const toe=path('M-23 -29L19 -27 33 9 61 40 61 55Q36 66 -21 54L-31 13Z',satin,ink,4)+
        path('M-25 46L7 53 61 44 61 56Q24 68 -24 55Z',ink)+
        path('M-20 41L-8 22 17 9 55 34 6 49Z',plate?metal:satin,edge,2)+
        path('M-10 34L17 11 22 25Z',hi);
      const guard=path('M-39 19L37 19 40 89 21 186 31 218 0 206 -31 218 -21 187 -42 85Z',satin,ink,4)+
        (plate?
          path('M-43 26L0 -16 47 25 36 83 0 115 -36 84Z',metal,edge,4)+
          path('M0 7L31 34 0 80 -31 34Z',satin,hi,3)+
          path('M0 20L13 34 0 57 -13 34Z',gem)+
          path('M-30 98L0 116 30 98 0 202Z',metal,edge,2)+
          path('M-35 177L0 190 35 177 31 205 0 213 -32 205Z',metal,ink,2) :
        cloth?
          path('M-45 0L45 0 32 63 0 110 -34 59Z',satin,edge,4)+
          path('M-40 4L32 57 39 15 -38 67Z',base,hi,2)+
          path('M0 60L14 77 0 104 -14 76Z',gem,edge,2)+
          line('M-29 122L23 154 -22 183 27 205M27 107L-26 145 22 177 -27 209',edge,6):
          path('M-49 14L0 30 48 14 40 76 0 94 -41 74Z',satin,edge,4)+
          path('M-48 14L0 22 47 14 39 43 0 55 -40 41Z',satin,ink,2)+
          line('M-40 20L0 29 40 20',hi,2)+
          path('M0 34L14 47 0 68 -14 47Z',dark,edge,3)+
          path('M0 38L9 48 0 58Z',base)+
          line('M-25 97L25 121 -19 142 23 164 -17 186M25 97L-25 121 19 142 -23 164 17 186',edge,5)+
          path('M-34 180L32 170 31 192 -26 203Z',dark,edge,3)+
          path('M6 177L24 173 25 192 7 197Z',base,edge,4));
      return move('translate('+foot+' 810) scale('+(side*width)+' 1)',toe)+
        move('matrix('+(width*side)+' 0 '+((foot-knee)/210)+' '+(height/210)+' '+knee+' '+y+')',guard);
    }
    return boot(left,footL,-1)+boot(right,footR,1);
  }

  // Pour rester lisible à 26 px, une arme longue est montrée en diagonale.
  // Les colonnes indiquent centre, taille de cadre, angle et élargissement.
  const weaponFrames={
    sword:[-37,115,365,-155,1.35],rapier:[-35,118,365,-155,1.4],lightblade:[-27,116,373,-151,1.3],
    claymore:[-38,131,410,-150,1.3],axe:[-29,12,522,30,1.5],shield:[-21,-12,288,0,1.2],
    dagger:[-31,45,282,-171,1.25],spear:[3,-30,578,40,2.1],bow:[2,0,526,27,2.15],
    gauntlet:[-3,-9,151,0,1],staff:[0,-13,630,39,2],chain:[0,137,449,-26,1.5],
    orb:[-9,23,160,0,1],hammer:[-11,9,493,30,1.5],crossbow:[-21,53,308,-157,1.1],
    focus:[-2,-1,154,0,1]
  };
  function icon(slot,item,detail=false) {
    const art=window.NPInventoryArt?.gear?.(slot,item,detail);
    if (art) return art;
    const id=(detail?'np-detail-':'np-slot-')+slot+'-';
    const palette=colors[item.tone];
    const metal='url(#'+id+'metal)',satin='url(#'+id+'satin)';
    let frame,body;
    if(slot==='weapon') {
      const [x,y,size,angle,width]=weaponFrames[item.kind] || weaponFrames.focus;
      frame=[-size/2,-size/2,size,size];
      body=move('rotate('+angle+') scale('+width+' 1) translate('+(-x)+' '+(-y)+')',NPMannequinWeapons.svg(item.kind));
    } else if(slot==='helmet') {
      frame=[-110,-13,220,220];
      body=helmet(item.kind,metal,satin);
    } else if(slot==='chest') {
      frame=[-185,-90,370,370];
      body=chest(item.kind,metal,satin);
    } else {
      frame=[90,570,310,310];
      body=legs(item.kind,metal,satin,[187,303,593,161,329,1.12]);
    }
    const defs=slot==='weapon'?'':'<defs>'+gradients(id,palette)+'</defs>';
    return '<svg class="np-inv-art" aria-hidden="true" focusable="false" width="48" height="48" '+
      'stroke-linecap="round" stroke-linejoin="round" style="'+paints(palette)+'" viewBox="'+frame.join(' ')+'">'+defs+body+'</svg>';
  }

  const order=['legs','chest','helmet','weapon'];
  const variables=['hi','base','dark','edge','gem'];
  const paints = palette => variables.map((name,i)=>'--np-'+name+':'+palette[i]).join(';');

  // Les neuf originaux conservent leurs couleurs naturelles sauf si la fiche
  // impose une autre teinte. Le sac et le mannequin partagent ces patines.
  const natural = { plate:'steel', leather:'leather', cloth:'shadow' };
  // Sépia, rotation de teinte, saturation et luminosité.
  const patinas = {
    steel:   [0,    0,  .38, 1.12],
    frost:   [.78,153, 1.82, 1.12],
    gold:    [.95,  0, 1.82, 1.12],
    bronze:  [.9, -16, 2.15, 1],
    leather: [.86,-18, 1.65, .92],
    crimson: [.94,-46, 2.8,  .9],
    pine:    [.9, 103, 1.7,  .88],
    arcane:  [.9, 206, 2.6,  1.1],
    shadow:  [.65,172, 1.4,  .72],
    ivory:   [.35,  0, .62,  1.46]
  };
  function tint(kind,tone) {
    if (natural[kind]===tone || !Object.hasOwn(patinas,tone)) return '';
    const [sepia,angle,saturation,light]=patinas[tone];
    return `sepia(${sepia}) hue-rotate(${angle}deg) saturate(${saturation}) brightness(${light})`;
  }

  // WebKit ignore les filtres CSS sur les images internes du SVG. Reprendre
  // les quatre opérations en sRGB pour obtenir la même patine que sur l’icône.
  function svgPatina(id,tone) {
    const [s,angle,saturation,light]=patinas[tone];
    const sepia=[
      1-.607*s,.769*s,.189*s,0,0,
      .349*s,1-.314*s,.168*s,0,0,
      .272*s,.534*s,1-.869*s,0,0,
      0,0,0,1,0
    ];
    return `<filter id="${id}" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="${sepia.join(' ')}"/>
      <feColorMatrix type="hueRotate" values="${angle}"/>
      <feColorMatrix type="saturate" values="${saturation}"/>
      <feComponentTransfer>
        <feFuncR type="linear" slope="${light}"/>
        <feFuncG type="linear" slope="${light}"/>
        <feFuncB type="linear" slope="${light}"/>
      </feComponentTransfer>
    </filter>`;
  }

  function paintedArmor(slot,item,fit) {
    if (!Object.hasOwn(natural,item.kind)) return '';
    const [center,collar,waist,shoulders,knees] = fit;
    let width,top,bottom;
    if (slot==='helmet') {
      const hood = item.kind==='cloth';
      width = hood ? 153 : 126;
      top = collar - (fit===fits['base-m'] ? 151 : 158);
      bottom = collar + (hood ? 21 : -8);
    } else if (slot==='chest') {
      width = shoulders + (item.kind==='cloth' ? 45 : 28);
      top = collar - 33;
      bottom = waist + 67;
    } else {
      width = (knees[4]-knees[3])*1.9 + (item.kind==='plate' ? 8 : 0);
      top = knees[2] - 15;
      bottom = 884;
    }
    return '<image href="./assets/images/inventaire/'+slot+'-'+item.kind+'.webp" '+
      'x="'+(center-width/2)+'" y="'+top+'" width="'+width+'" height="'+(bottom-top)+'" '+
      'preserveAspectRatio="none" style="filter:'+(tint(item.kind,item.tone)||'none')+'"/>';
  }

  let drawing = 0;
  function draw(canvas,outfit) {
    const {key}=outfit.skin;
    const [center,collar,waist,width,knees,hand]=fits[key];
    // Une couleur peut changer sans que la fiche renomme la pièce.
    const signature=[key,...order.map(slot=>outfit[slot]?outfit[slot].kind+'-'+outfit[slot].tone:'')].join('/');
    if(canvas.dataset.outfit===signature) return;
    canvas.dataset.outfit=signature;
    // Chaque mannequin possède ses dégradés et ses filtres dans le document.
    const prefix='np-worn-'+(++drawing)+'-';
    let defs='',layers='';
    const fallback = new Map();
    for(const slot of order) {
      const item=outfit[slot];
      if(!item) continue;
      const palette=colors[item.tone];
      const id=prefix+slot+'-';
      const metal='url(#'+id+'metal)',satin='url(#'+id+'satin)';
      const style=paints(palette);
      if(slot!=='weapon') defs+=gradients(id,palette);
      const weapon = tone => move('translate('+hand.join(' ')+')',NPMannequinWeapons.svg(item.kind,tone));
      function vector() {
        if (slot==='chest') return move('translate('+center+' '+collar+') scale('+(width/230)+' '+((waist-collar)/145)+')',chest(item.kind,metal,satin));
        if (slot==='helmet') return move('translate('+center+' '+(collar-155)+') scale(.82 .77)',helmet(item.kind,metal,satin));
        if (slot==='legs') return legs(item.kind,metal,satin,knees);
        return weapon();
      }
      const art=slot==='weapon' ? weapon(item.tone) : paintedArmor(slot,item,fits[key]);
      if (art.includes('<image ')) fallback.set(slot,vector);
      const body=art || vector();
      layers+='<g data-worn="'+slot+'" data-kind="'+item.kind+'" data-tone="'+item.tone+'" style="'+style+'">'+body+'</g>';
    }
    canvas.innerHTML=layers?'<defs>'+defs+'</defs>'+layers:'';
    for (const [slot,vector] of fallback) {
      const layer=canvas.querySelector('g[data-worn="'+slot+'"]');
      const image=layer.querySelector('image');
      if (image.style.filter && image.style.filter!=='none') {
        const id=prefix+slot+'-patina';
        canvas.querySelector('defs').insertAdjacentHTML('beforeend',svgPatina(id,layer.dataset.tone));
        image.style.filter='url(#'+id+')';
      }
      image.addEventListener('error',()=>{ layer.innerHTML=vector(); },{once:true});
    }
  }
  return Object.freeze({draw,icon,tint});
})();
