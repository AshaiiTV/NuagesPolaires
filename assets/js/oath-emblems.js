/* Gravures de l'arbre. Les armes sont tracées sur 96 unités, les gestes sur
   48. Les réserves entre les formes restent lisibles à l'échelle d'un bouton.
   Tous les tracés sont fixes. Les noms du catalogue servent uniquement de clés. */
window.NPOathEmblems = (function () {
  'use strict';
  const ivory='var(--ot-ivory,#fff2ce)', tone='currentColor', ink='#061321';
  const cut=(d,color=ivory)=>`<path fill="${color}" fill-rule="evenodd" d="${d}"/>`;
  const accent=d=>cut(d,tone);
  const facet=d=>cut(d,'#d3a265');
  const etch=(d,w=2,color=tone)=>`<path fill="none" stroke="${color}" stroke-width="${w}" d="${d}"/>`;
  const group=(t,mark)=>`<g transform="${t}">${mark}</g>`;
  const mirror=(mark,w=96)=>mark+group(`translate(${w} 0) scale(-1 1)`,mark);
  const turn=(angle,mark,c=48)=>group(`rotate(${angle} ${c} ${c})`,mark);
  // Les formes en diagonale ont besoin de marge dans les montures rondes.
  const inset=(mark,ratio,c=48)=>group(`translate(${c} ${c}) scale(${ratio}) translate(${-c} ${-c})`,mark);
  const star=(x,y,r,color=tone)=>group(`translate(${x} ${y}) scale(${r/10})`,
    cut('M0-10Q1-1 9 0Q1 1 0 10Q-1 1-9 0Q-1-1 0-10Z',color));
  const lozenge=(x,y,w,h,color=tone)=>cut(`M${x} ${y-h}l${w} ${h} -${w} ${h} -${w} -${h}Z`,color);
  const svg=(mark,size=96,cls='ot-mark')=>`<svg class="${cls}" viewBox="0 0 ${size} ${size}" width="100%" height="100%" aria-hidden="true" focusable="false">${mark}</svg>`;
  const seals=new Map();

  // La pointe et les deux ailes partagent le même axe que la garde.
  seals.set('Duelliste',[
    mirror(
      cut('M48 0L38 19L41 49L45 54L43 21L48 7Z')+
      accent('M14 37L21 23L21 33L32 45L21 42Z')+
      cut('M4 35Q22 52 38 52L43 59Q16 57 4 35ZM17 55Q26 61 39 61L44 67L27 64Z')+
      accent('M31 70L42 70L39 76Z')+
      star(30,26,8))+
    cut('M48 10L51 22L48 52L45 22Z M44 70L48 74L52 70V84L48 88L44 84Z')+
    accent('M48 53L56 61L48 70L40 61Z M48 57L45 61L48 65L51 61Z M48 86L53 91L48 96L43 91Z'),
    // Élan tranchant · Taille double
    inset(cut('M2 44L17 18L46 3L30 32ZM13 35L29 26L40 10Z')+
      accent('M0 26L14 12L27 9L15 16ZM19 45L33 33L42 17L39 33Z')+star(8,9,6),.88,24),
    cut('M1 30Q23 19 39 1Q31 25 1 30ZM7 44Q31 31 46 12Q39 39 7 44Z')+
      star(13,11,8)+accent('M7 36Q21 27 31 24Q22 32 7 36Z')
  ]);

  // Hache à double croissant. Le vide sous les deux fers dessine le manche.
  const axeBlade=mirror(
    cut('M11 8Q28 19 40 16L37 29Q27 29 24 40L28 63Q0 50 11 8ZM12 21Q10 40 21 51L18 36Z')+
    accent('M18 7L42 11L39 14L27 12Z M27 44Q30 34 40 33L37 39L33 40L31 52Z')+
    facet('M40 43L36 58L41 54Z M11 8Q28 19 40 16L37 22Q24 20 11 8Z'));
  seals.set('Sauvageon',[
    group('translate(1 10) scale(.89)',turn(28,axeBlade+cut('M48 1L55 10L54 33L48 39L42 33L41 10Z M48 11L45 22L48 29L51 22Z M43 39L48 44L53 39L52 77L48 90L44 77Z')+
      accent('M40 65L56 58L54 65L42 71Z M40 76L56 69L54 75L42 81Z')+lozenge(48,88,5,7))),
    // Spirale brisante · Lancer bestial
    cut('M3 19C-1 6 29-3 40 11Q16 4 13 14Q13 19 31 16Q12 30 3 19ZM10 26Q28 30 43 14Q44 32 19 34L24 40Z')+
      accent('M1 35L14 36L24 43L35 33L47 34L35 40L40 45L27 44L23 48L16 43L4 44L10 40Z'),
    turn(40,group('translate(2 4) scale(.43)',axeBlade+cut('M42 3H54V91L48 98L42 91Z')),24)+
      accent('M3 27L3 15L13 9L8 16ZM31 44L41 36L46 27L45 38Z')
  ]);

  // Bouclier dont les contreformes composent une croix solaire.
  const shield='M48 3Q64 14 87 15L84 42Q81 71 48 93Q15 71 12 42L9 15Q32 14 48 3Z';
  seals.set('Croisé',[
    cut(shield+'M48 11Q65 21 80 21L77 43Q74 66 48 85Q22 66 19 43L16 21Q31 21 48 11Z')+
    mirror(accent('M22 26L36 22L32 29L25 32L23 36Z M25 47L39 49L41 70L31 57Z'))+
    cut('M48 16L56 26L52 34L65 32L72 39L65 45L53 43L51 69L48 79L45 69L43 43L31 45L24 39L31 32L44 34L40 26Z M48 31L43 39L48 47L53 39Z')+
    facet('M48 16L56 26L52 34L48 31Z M53 39H72L65 45L53 43L51 69L48 79V47Z')+lozenge(48,39,2,4),
    // Bash cinglant · Appel du bouclier
    cut('M5 11Q14 12 24 5L33 10Q30 26 15 37Q3 30 5 11ZM10 16L12 27L21 13Z')+
      accent('M29 30L41 12L40 23L48 20L40 30L46 35L35 34L35 44L30 35L20 42Z'),
    group('translate(9 5) scale(.31 .4)',cut(shield+'M48 19L37 39L48 70L59 39Z'))+
      mirror(accent('M8 11Q-2 23 8 36Q-8 24 8 11ZM10 16L7 24L10 31Q3 24 10 16Z'),48)
  ]);

  // Lame recourbée et reflets parallèles, ajours sans trait de contour.
  seals.set('Rôdeur',[
    inset(cut('M8 72Q34 75 55 31L68 44Q52 81 8 72ZM23 70Q44 69 60 41Q42 63 23 70Z')+
    accent('M7 64Q30 57 43 38Q36 60 7 64ZM24 80Q49 81 66 58Q52 86 24 80Z')+
    cut('M39 17Q48 24 60 28L70 38L76 59L67 51L65 41L55 32L46 31Z M61 23L75 7L88 8L87 20L73 34L70 29L79 17L77 15L65 26Z')+
    facet('M8 72Q34 75 55 31L58 34Q39 70 8 72Z M39 17Q48 24 60 28L70 38L55 32Z')+
    lozenge(63,32,6,8,ink)+lozenge(63,32,4,5)+star(29,33,12)+lozenge(81,70,3,7),.87),
    // Rafale de lames · Lancer lié
    [0,1,2].map((i)=>group(`translate(${i*8} ${i*6})`,
      cut('M2 32Q8 14 31 2L22 15L25 14Q9 21 2 32Z',i===1?tone:ivory))).join(''),
    cut('M7 41L14 22L26 12L36 22L26 31ZM13 35L27 18L18 25Z M21 6L34 13L41 27L31 18Z M32 9L41 1L46 6L38 15Z')+
      accent('M5 10Q-3 22 5 32L9 23L5 24ZM15 42Q30 49 40 31L31 35L34 37Z')
  ]);

  // Lance et fanion. Le fer est un losange fendu, le fanion suit sa courbe.
  const spear=cut('M48 0L61 29L48 40L35 29Z M48 10L44 28L48 34L52 28Z M44 42L48 45L52 42L51 86L48 96L45 86Z')+
    facet('M48 0L61 29L52 28L48 10Z M48 45L52 42L51 86L48 96Z')+
    accent('M35 34L48 43L61 34L56 45L48 49L40 45Z');
  seals.set('Traqueur',[
    turn(32,spear+cut('M30 22L32 35L37 46L30 41L26 32Z M66 22L64 35L59 46L66 41L70 32Z')+
      accent('M41 49C26 38 21 65 6 59L17 69L11 78C28 76 25 52 41 55Z M40 60Q34 58 26 72L40 67Z')+
      star(68,59,9)),
    // Lance drainante · Tenue de ligne
    cut('M4 43L20 21L17 17L42 5L32 31L26 27Z M27 21L36 12L24 18Z')+
      accent('M11 3C10 10 3 12 4 18C5 26 17 24 17 17Q17 12 11 3Z M21 41Q36 41 43 23Q44 41 21 41Z'),
    cut('M10 1L17 15L12 20V46H8V20L3 15Z M24 7L30 20L26 25V46H22V25L18 20Z M38 1L45 15L40 20V46H36V20L31 15Z')+
      accent('M2 32H46V37H2Z M3 25H17V28H3Z M31 25H45V28H31Z')
  ]);

  // Arc bandé, corde en tension et flèche traversant la visée.
  const bow=mirror(cut('M2 71L10 52Q10 25 40 25L45 30Q18 32 16 53L8 68Z M11 31L4 48L4 35L21 21Z')+
    accent('M8 66L41 78L41 82L10 70Z M22 48Q24 35 40 35L34 41L26 42Z'));
  seals.set('Flécheur',[
    group('translate(7 5) scale(.9)',turn(38,bow+cut('M48 1L60 23L51 18V75L56 68L57 83L48 93L39 83L40 68L45 75V18L36 23Z')+
      facet('M48 1L60 23L51 18V75L48 83Z')+lozenge(48,29,6,9,ink)+lozenge(48,29,4,6)+star(66,56,8))),
    // Salve aveugle · Flèche de jugement
    turn(-38,cut('M21 0H27V31L33 27L24 47L15 27L21 31Z')+
      mirror(accent('M6 9L11 6V21L15 19L9 34L2 19L6 21Z'),48),24),
    accent('M42 20A20 20 0 1 1 28 6L23 11A15 15 0 1 0 37 25Z M32 26A10 10 0 1 1 22 16L17 22A6 6 0 1 0 26 31Z')+
      cut('M19 24L33 10L28 10L44 3L39 19L37 14L24 29L18 30Z')
  ]);

  // Poing serti de quatre gemmes, flamme et éclat de givre.
  seals.set('Elementaliste',[
    cut('M22 38L19 23L31 17L34 35Z M37 35L34 14L47 10L49 34Z M52 34L51 11L64 15L63 36Z M67 36L68 20L80 25L78 41Z')+
    accent('M17 44L32 39L56 40L49 50L34 51L44 57L35 69L28 60Z M41 67L50 54L60 53L66 43L77 46L70 61L61 72Z')+
    cut('M32 71L62 76L65 87L48 93L31 85Z M20 65L8 55L4 39L13 48L9 27L22 55Z M76 65L86 46L83 38L94 32L90 55Z')+
    facet('M19 23L25 20L27 36L22 38Z M34 14L40 12L42 35H37Z M51 11L57 13V35L52 34Z M68 20L73 22L72 38L67 36Z M32 71L48 83L65 87L48 93L31 85Z')+
    [27,42,57,73].map((x,i)=>lozenge(x,[28,23,24,30][i],3.7,6,ink)).join('')+
    lozenge(48,83,4,6,ink),
    // Feu & Glace · Foudre & Eau
    cut('M21 2C26 16 4 20 10 33Q12 25 20 23Q12 37 23 45C-5 41 1 20 11 13L10 22Q20 11 21 2Z')+
      accent('M38 5L46 20L29 45L25 23Z M37 14L30 25L30 34L40 20Z'),
    cut('M22 1H35L24 18H33L13 47L17 26H9Z')+
      accent('M35 24Q34 33 23 42C41 49 47 36 39 24Q40 35 30 38Z M15 6L4 24L3 17Z')
  ]);

  // Le sceptre s'ouvre en croissant autour d'une étoile suspendue.
  seals.set('Evocateur',[
    turn(18,
      mirror(cut('M27 6C17 35 41 31 47 51L39 60L34 48Q8 26 27 6ZM31 38L43 50L37 48Z')+
        accent('M13 21Q13 36 28 50L15 44L8 34Z M36 9L34 19L40 26L32 23Z'))+
      mirror(facet('M27 6C17 35 41 31 47 51L42 48Q18 29 27 6Z'))+
      star(48,20,19,ivory)+lozenge(48,20,4,9,ink)+lozenge(48,53,6,9)+
      cut('M41 61L48 65L55 61L51 74L48 96L45 74Z')+star(67,58,7)),
    // La Tortue bipède · Le Crabe canon
    cut('M24 10C14 10 9 20 9 30L17 38H31L39 30C39 20 34 10 24 10Z M24 14L14 21L17 32H31L34 21Z')+
      accent('M19 9Q14 0 24 0Q34 0 29 9Z M24 18L30 22L28 29H20L18 22Z M1 26Q-1 12 11 14L6 24Z M47 26Q49 12 37 14L42 24Z M12 36L18 41L9 44Z M36 36L30 41L39 44Z'),
    mirror(cut('M11 3L6 14L14 10L18 4L19 15L13 22L11 27L5 21L1 13L4 6Z M13 30L6 27L1 36L9 32L16 38L10 39L6 46L20 40Z'),48)+
      accent('M15 27L24 23L33 27L30 35L24 39L18 35Z')+star(24,16,6)
  ]);

  // Les réserves franchissent les maillons dans l'ordre dessus, dessous.
  const link=cut('M35 44V24Q35 15 48 4Q61 15 61 24V44L48 56L42 50L48 44L53 39V24L48 17L43 24V35L39 40Z');
  const paired=mark=>mark+turn(180,mark);
  seals.set('Conjurateur',[
    turn(40,paired(link+facet('M35 44V24Q35 15 48 4L43 24V35L39 40Z'))+mirror(accent('M30 21L26 38L31 52L22 44L18 33Z M28 48L34 55L31 70L19 59L24 60Z')))+
      star(22,21,13)+star(73,76,10),
    // Frappe déchaînée · Soin enchaîné
    cut('M7 22L2 15L15 2L25 11L21 18L17 13L15 9L9 15L14 21L9 26Z M40 25L47 34L34 47L23 37L27 32L34 40L40 34L36 29Z')+
      accent('M29 4L28 20L43 15L31 26L34 32L24 28L17 43L18 27L4 32L17 21L14 14L23 18Z'),
    cut('M19 3H29V14H40V24H29V35H19V24H8V14H19Z')+
      mirror(accent('M2 23L10 28L16 37L24 41V46Q6 42 2 23Z'),48)
  ]);

  // L'orbite interrompue laisse passer les pointes de l'étoile.
  seals.set('Arcaniste',[
    inset(paired(cut('M13 48C12 18 41 4 63 14L57 18Q29 13 21 37L17 45Z')+
      accent('M12 60Q1 65 8 71Q18 76 44 61L39 68Q12 84 4 75Q-3 67 12 60Z M32 26L27 36L22 39Z'))+
    star(48,48,38,ivory)+paired(facet('M48 10Q51.8 44.2 82.2 48H48Z'))+lozenge(48,48,7,14,ink)+lozenge(48,48,3.8,8)+
    star(72,13,9)+star(24,83,9)+star(32,32,5)+star(64,64,5),.94),
    // Domaine · Rayon
    accent('M3 32C0 23 12 13 25 16C44 21 31 31 21 29C15 27 21 22 26 25C24 18 8 23 10 32Q16 44 36 35Q14 53 3 32Z')+
      cut('M8 16Q30-4 44 16Q51 31 32 38Q48 21 31 15Q23 11 8 16Z')+star(14,9,8,ivory)+star(39,36,8,ivory),
    inset(star(14,14,14,ivory)+accent('M22 18L48 42L45 47L17 22Z M13 26L35 46L19 38Z M26 13L45 29L28 20Z'),.86,24)
  ]);

  const neutral=[star(48,48,47,ivory)+lozenge(48,48,9,16,ink)+lozenge(48,48,4,9),star(24,24,22),lozenge(24,24,16,22)];
  function icon(name,arm){
    const i=arm===0 || arm===1 ? arm+1 : 0;
    return svg((seals.get(name)||neutral)[i],i?48:96,i?'ot-mark ot-small-mark':'ot-mark');
  }

  // Les petites tailles conservent les huit pointes et le joyau central.
  const orbit=(count,mark,offset=0)=>Array.from({length:count},(_,i)=>
    turn(offset+i*360/count,mark)).join('');
  const ring=(radius,color,width)=>`<circle cx="48" cy="48" r="${radius}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
  const compassPoint=cut('M48 1L58 34L48 42L38 34Z')+
    facet('M48 1L58 34L48 42Z')+cut('M48 15L53 33L48 30L43 33Z',ink);
  const compassNeedle=accent('M48 11L54 30L48 37L42 30Z')+cut('M48 11L48 37L42 30Z');
  function compass(compact=false){
    const dial=compact?ring(33,'#d7ad64',2.5):
      ring(40,'#b68444',1)+ring(36.5,'#f1cb85',.7)+
      orbit(32,etch('M48 8V12',.95,'#e1bd7f'))+
      orbit(8,lozenge(48,17,1.8,4,ivory),22.5)+
      orbit(4,mirror(etch('M31 19Q28 24 33 32L39 37',1,'#c7af78')));
    return svg(dial+orbit(4,compassNeedle,45)+orbit(4,compassPoint)+
      lozenge(48,48,18,18,ink)+lozenge(48,48,15,15,ivory)+lozenge(48,48,12,12,ink)+
      cut('M48 38L58 48L48 58L38 48Z','#53ddea')+
      cut('M48 38V48H38Z','#f1fff8')+cut('M58 48L48 58V48Z','#2880a0'),96,'ot-compass');
  }

  // Bague réservée aux Serments pour les distinguer de leurs techniques.
  const rim=svg(
    mirror(
      etch('M40 7A42 42 0 0 0 8 36M8 60A42 42 0 0 0 21 80',1.25)+
      cut('M12 25Q18 12 35 6L29 11L22 14Z M8 64L14 76L22 81L15 73Z','#efd399')+
      cut('M2 48L10 34L8 48L10 62Z','#f8d58a')+
      cut('M6 48L10 34L8 48L10 62Z','#a67b45')+
      lozenge(6,48,3.8,7.5,ink)+lozenge(6,48,2.1,4.7))+
    cut('M33 8L43 7L48 0L53 7L63 8L48 12Z','#fbd590')+
    lozenge(48,7.5,5,6.8,ink)+lozenge(48,7.5,3.1,4.2),96,'ot-rim');

  const stats={
    pvN:cut('M12 22L2 12C-2 4 7 0 12 7C17 0 26 4 22 12Z M3 11H8L10 7L13 14L15 10L21 11L16 13L13 18L10 12L9 13H5Z','#ff938e'),
    epN:cut('M11 1H20L14 9H22L5 24L10 13H3Z M9 3L3 10H1Z','#ffc779'),
    emN:cut('M16 1C-5 4 1 27 17 22Q22 20 23 14C14 23 2 9 16 1Z','#83d9ff')+star(17,8,7,'#adebff'),
    dmg:cut('M2 1L7 3L18 15L20 13L22 15L20 17L24 21L21 24L17 20L15 22L13 20L15 18L3 6Z M22 1L21 6L16 12L13 9L17 3Z M8 13L11 16L9 18L11 20L9 22L7 20L3 24L0 21L4 17L2 15L4 13L6 15Z','#ffe3aa')
  };
  const stat=key=>svg(stats[key]||'',24,'ot-stat');

  // Même dessin que la couverture « Les Serments » du portail.
  const stars=[[12,72],[32,32],[89,16],[105,78],[57,94],[27,96]];
  const constellation=svg(
    '<g fill="none" stroke="currentColor" opacity=".29" stroke-width=".58">'+
      '<circle cx="68" cy="52" r="44"/><circle cx="68" cy="52" r="48" stroke-dasharray="1 4"/>'+
      '<path d="M4 90Q55 98 119 27M31 0Q41 75 110 102"/>'+
    '</g>'+
    '<path class="ot-starlines" d="M12 72L32 32 68 52 89 16 105 78 57 94 32 32M27 96L68 52 105 78" pathLength="1" fill="none" stroke="currentColor" stroke-width="1"/>'+
    '<g class="ot-star-points">'+stars.map(([x,y],i)=>
      group('translate('+x+' '+y+')','<circle r="3" fill="#0b2132" stroke="currentColor" stroke-width=".7"/>'+star(0,0,i%2?7:5,ivory))).join('')+
    star(16,24,3)+star(81,103,4)+star(111,44,3)+star(40,66,2.5)+
    '</g><g class="ot-polar-star">'+star(68,52,19)+star(68,52,12,ivory)+lozenge(68,52,2.7,3.8,ink)+lozenge(68,52,1.4,2.4,ivory)+'</g>',
    120,'ot-constellation');

  // Ciel du portrait. Chaque sommet définit une position et une magnitude
  // graphique. Les segments de chaque figure passent derrière le visage.
  const charts = new Map([
    // Pointe, garde ailée et pommeau de la rapière.
    ['Duelliste', ['#72ecff',
      [[355,23,17],[264,115,6],[389,127,7],[300,383,10],[54,185,12],[106,307,6],
       [183,372,10],[493,385,6],[563,336,12],[601,246,6],[287,505,13],[320,460,5],[269,454,5]],
      [[3,1,0,2,3],[4,5,6,3,7,8,9],[4,6],[7,9],[3,11,10,12,3]]]],
    // Les deux croissants de la hache et le long manche en biais.
    ['Sauvageon', ['#ff9558',
      [[395,130,10],[269,90,6],[172,30,13],[72,157,6],[83,295,11],[156,202,5],
       [492,141,7],[598,155,13],[586,323,7],[501,408,11],[485,270,5],[222,429,6],[177,522,14]],
      [[0,1,2,3,4,5,0],[0,6,7,8,9,10,0],[0,11,12]]]],
    // Écu incliné, surmonté d’une croix.
    ['Croisé', ['#ffdb7c',
      [[286,32,17],[152,105,6],[62,123,10],[115,329,7],[215,448,6],[362,520,14],
       [492,398,7],[546,280,8],[553,76,12],[416,82,6],[297,102,7],[228,110,5],[376,91,5]],
      [[0,1,2,3,4,5,6,7,8,9,0],[0,10,5],[11,10,12]]]],
    // La lame revient vers la poignée sous la garde oblique.
    ['Rôdeur', ['#8eed96',
      [[34,404,17],[141,361,6],[437,133,9],[516,38,12],[574,47,7],[562,103,7],
       [487,187,12],[491,311,5],[427,436,8],[236,486,6],[345,70,8],[568,249,7],[132,292,5],[194,240,7]],
      [[0,1,2,3,4,5,6,7,8,9,0],[10,2,6,11],[0,12,13]]]],
    // Fer de lance fendu, fanion flottant sur la gauche.
    ['Traqueur', ['#85bcff',
      [[542,39,17],[381,91,7],[364,219,8],[481,204,10],[439,143,6],
       [176,425,5],[110,512,13],[225,98,11],[128,164,6],[40,149,10],[82,227,6],[56,288,5],[171,247,8]],
      [[0,1,2,3,0],[0,4,2,5,6],[2,7,8,9,10,11,12,2]]]],
    // Arc, corde et flèche décochée vers le nord-est.
    ['Flécheur', ['#f9b36b',
      [[51,221,11],[120,132,6],[249,86,9],[411,160,6],[530,263,7],[561,388,11],
       [516,483,7],[165,421,10],[548,34,17],[445,57,6],[515,133,7],[100,488,6]],
      [[0,1,2,3,4,5,6,7,0],[11,7,3,8],[9,8,10]]]],
    // Les quatre pierres du gantelet, le feu et le givre.
    ['Elementaliste', ['#ff796f',
      [[127,130,11],[225,50,13],[361,40,17],[486,103,11],[545,221,6],[600,166,9],
       [540,313,8],[446,409,6],[304,513,12],[169,412,6],[72,331,9],[39,217,5],[143,274,6],[364,112,5]],
      [[0,1,2,3,4,5,6,7,8,9,10,11,12,0],[1,13,2],[13,3],[4,6],[10,12]]]],
    // L’étoile suspendue au creux du sceptre.
    ['Evocateur', ['#63f3c8',
      [[142,51,13],[62,175,6],[113,315,9],[291,411,6],[488,372,6],[572,212,11],
       [526,61,13],[462,158,5],[312,221,6],[187,145,5],[333,81,22],[268,520,12]],
      [[0,1,2,3,4,5,6,7,8,9,0],[8,3,11]]]],
    // Deux maillons en diagonale, avec deux sommets communs.
    ['Conjurateur', ['#eda0ff',
      [[192,204,7],[302,91,8],[451,32,13],[571,105,9],[585,220,6],[485,324,13],
       [342,454,5],[183,511,14],[59,417,8],[49,296,6],[135,139,14],[522,436,11]],
      [[0,1,2,3,4,5,0],[0,9,8,7,6,5]]]],
    // L’étoile à quatre pointes traversée par une orbite ouverte.
    ['Arcaniste', ['#b2a1ff',
      [[350,29,18],[424,193,7],[594,281,13],[403,362,7],[284,517,12],[205,355,5],
       [41,229,13],[230,176,6],[157,306,5],[63,394,7],[107,454,10],[237,425,6],
       [512,123,10],[552,65,6],[452,70,6],[139,111,8]],
      [[0,1,2,3,4,5,6,7,0],[8,9,10,11,12,13,14]]]]
  ]);
  const skyKey = name => name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const skyNames = new Map(Array.from(charts.keys(),name => [skyKey(name),name]));
  function sky(name) {
    const key = typeof name === 'string' && skyNames.get(skyKey(name));
    if (!key) return '';
    const [color,points,chains] = charts.get(key);
    const lines = chains.map(chain => 'M'+chain.map(i => points[i][0]+' '+points[i][1]).join('L')).join('');
    const lights = points.map(([x,y,r]) => group('translate('+x+' '+y+')',
      (r >= 11 ? group('rotate(45)', star(0,0,r*.5)) : '') +
      star(0,0,r) + lozenge(0,0,2.1,2.4,tone)
    )).join('');
    return '<svg class="au-oath-sky" aria-hidden="true" focusable="false" viewBox="0 0 640 560" '+
      'data-oath="'+key+'" style="--oath-color:'+color+'">'+
      '<path d="'+lines+'" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.25" '+
      'vector-effect="non-scaling-stroke" opacity=".66"/>'+lights+'</svg>';
  }

  return {icon,compass,rim,stat,constellation,sky};
})();
