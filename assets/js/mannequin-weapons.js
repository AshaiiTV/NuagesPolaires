// Armes dans le repère local de la main du mannequin (490 × 900).
// Les tracés restent disponibles si une illustration ne charge pas.
(() => {
  'use strict';
  const hi = 'var(--np-hi)', base = 'var(--np-base)', dark = 'var(--np-dark)';
  const edge = 'var(--np-edge)', gem = 'var(--np-gem)';
  const ink = '#09152d', light = '#f1fbff', navy = '#28395b';
  const path = (color,d) => '<path fill="'+color+'" d="'+d+'"/>';
  const plate = (color,d) => '<path fill="'+color+'" stroke="'+ink+'" stroke-width="4" d="'+d+'"/>';
  const line = (color,width,d) => '<path fill="none" stroke="'+color+'" stroke-width="'+width+'" d="'+d+'"/>';
  const group = (transform,content) => '<g transform="'+transform+'">'+content+'</g>';
  const mirror = part => part+group('scale(-1 1)',part);
  const gleam = (x,y,size=1) => group('translate('+x+' '+y+') scale('+size+')',
    path('#fff','M0-15 3-3 13 0 3 3 0 15-3 3-13 0-3-3Z'));
  const jewel = (x,y,size=1) => group('translate('+x+' '+y+') scale('+size+')',
    plate(edge,'M0-20 15 0 0 20-15 0Z')+path(dark,'M0-15 11 0 0 15-11 0Z')+
    path(gem,'M0-13 9 0 0 10-9 0Z')+path(light,'M0-13 0-2-9 0Z'));
  const compass = (x,y,size=1) => group('translate('+x+' '+y+') scale('+size+')',
    path(edge,'M-23-23 0-12 23-23 12 0 23 23 0 12-23 23-12 0Z')+
    plate(gem,'M0-46 9-9 40 0 9 9 0 46-9 9-40 0-9-9Z')+
    path(light,'M0-46V0L-9-9Z M40 0H0L9-9Z M0 46V0L9 9Z M-40 0H0L-9 9Z')+
    path(hi,'M0-12 10 0 0 12-10 0Z')+gleam(0,0,.7));

  // Gantelet refermé sur la poignée, commun aux différentes silhouettes.
  const grip = plate(navy,'M-13-18-1-21 12-16 16-5 13 14 2 22-13 16-17 1Z')+
    path('#43557d','M-14-14-3-19 10-14 3-8-15-5Z')+
    line(ink,3,'M-14-4 3-7 12-4 M-13 5 4 2 13 4 M-10 13 3 10 12 12')+
    path(hi,'M-14-14-3-19 8-15-4-16Z M-15-2-3-5-11-1Z');
  const handle = plate(dark,'M-8-48H8V47H-8Z')+
    line(edge,4,'M-8-42H8 M-8-28 8-33 M-8 26 8 21 M-8 37H8')+jewel(0,-53,.78)+grip;
  const guard = mirror(plate(edge,'M0 39 27 34 49 19 43 40 25 52 0 58Z')+
    path(dark,'M2 45 34 37 21 47 4 54Z')+path(light,'M5 41 28 34 46 23 32 36Z'))+jewel(0,47);
  const blade = plate(hi,'M-19 47H19L15 264 0 310-15 264Z')+
    path(base,'M0 49 15 49 12 264 0 307Z')+path(light,'M-18 50-8 65-14 263 0 303-16 264Z')+
    path(dark,'M0 55 6 76 0 244-6 76Z')+path(gem,'M0 78 3 90 0 169-3 90Z')+
    path(hi,'M3 182 12 157 12 184 3 205Z M2 217 12 193 12 201Z');
  const sword = group('rotate(18)',handle+blade+guard+gleam(-14,148,.85));
  const rapier = group('rotate(19)',handle+
    plate(hi,'M-10 38H10L5 259 0 315-5 259Z')+
    path(base,'M0 40 9 40 0 311Z')+path(light,'M-9 45-4 44-5 218Z')+
    line(ink,12,'M7-39C65-2 53 60-7 49S-34 7-14 24')+
    line(edge,7,'M7-39C65-2 53 60-7 49S-34 7-14 24')+
    plate(edge,'M-41 24Q4 47 45 35L33 47 0 57-28 47Z')+
    path(dark,'M-27 35Q0 45 34 40L0 51Z')+jewel(0,48,.85)+gleam(39,7));
  const lightblade = group('rotate(13)',handle+
    plate(hi,'M-17 44H21L19 104Q18 214-43 306Q-16 204-17 44Z')+
    path(gem,'M-2 62 16 53Q22 187-37 293Q-4 190-2 62Z')+
    path(light,'M-15 48-5 68Q-2 179-41 299Q-12 164-15 48Z')+
    path(base,'M-4 81 7 110-12 194Z')+
    mirror(plate(edge,'M0 52 22 32 48 10 40 43 21 67 24 95Z')+
      path(hi,'M7 52 43 19 32 41Z')+path(dark,'M11 53 35 42 21 62 21 76Z'))+
    compass(0,49,.7)+gleam(20,144)+gleam(-31,229,.75));
  const claymore = group('rotate(16)',handle+
    plate(hi,'M-32 44H32L39 83 29 107 27 282 0 341-27 282-29 107-39 83Z')+
    path(base,'M0 46 30 55 36 83 26 107 24 280 0 336Z')+
    path(light,'M-34 82-25 95-20 279 0 335-27 281-29 105Z')+
    path(dark,'M0 48 28 84 14 113 9 259 0 292-10 260-14 113-28 84Z')+
    path(base,'M0 58 22 85 11 110 0 256Z')+
    path(gem,'M0 113 5 141 0 224-5 141Z')+
    mirror(plate(edge,'M0 40 27 35 56 10 59 32 28 64 0 77Z')+
      path(dark,'M7 49 44 31 26 52 5 67Z')+path(light,'M30 35 54 15 53 23Z'))+
    jewel(0,62,1.35)+jewel(0,96,.55)+gleam(-25,209));

  const shaft = (top,bottom) =>
    plate(dark,'M-9 '+top+'H9V'+bottom+'H-9Z')+
    path(base,'M-7 '+top+'H-1V'+bottom+'H-7Z')+
    line(edge,6,'M-10-47H10 M-10-34H10 M-10 35H10 M-10 49H10')+grip;
  const axe = group('rotate(-5)',shaft(-158,238)+jewel(0,242,.85)+
    plate(hi,'M-6-171Q-54-158-78-214Q-117-148-69-81Q-66-131-7-125Z')+
    path(base,'M-7-170Q-56-155-78-211Q-93-139-69-86Q-59-136-7-125Z')+
    path(dark,'M-6-167-57-172-71-192-68-115-48-135-7-131Z')+
    path(light,'M-78-209Q-100-155-74-99Q-116-153-78-209Z')+
    path(hi,'M-84-172-71-192-68-159Z M-83-146-69-153-68-144-82-132Z')+
    path(edge,'M-17-158-67-181-51-154-62-128-14-141-50-140-42-154-54-169Z')+
    plate(base,'M6-167 29-165 35-140 6-132Z')+path(hi,'M9-167 28-164 34-146 19-156Z')+
    jewel(0,-150,1.7)+gleam(-84,-165));
  const shield = group('translate(-21 -12) rotate(-5)',
    plate(edge,'M0-129 43-100 82-99 73 18Q62 76 0 128Q-62 76-73 18L-82-99-43-100Z')+
    path(hi,'M0-126 0 123Q-62 72-70 14L-79-96-38-97Z')+
    path(dark,'M0-115 40-90 72-88 63 12Q58 63 0 113Q-58 63-63 12L-72-88-40-90Z')+
    path(base,'M0-111V105L-50 37-63-78-36-80Z M0-41 66-80 51 24 0 102 37 16Z')+
    path(hi,'M-60-76-11-44-31-48-50-5Z M63-72 49-7 41-53Z')+
    mirror(path(edge,'M0-53 53-73 40 27 0 87 30 23 46-61 0-45Z')+
      path(light,'M0-126 43-99 78-96 40-94Z')+path(hi,'M0 124 39 74 9 98Z'))+
    plate(navy,'M0-66 44-28 39 17 0 63-39 17-44-28Z')+
    compass(0,-4,1.06)+gleam(-69,-94)+gleam(57,54,.7));
  const dagger = group('rotate(34)',handle+
    plate(hi,'M-22 44H17Q35 114-11 178Q-2 126-22 44Z')+
    path(base,'M0 48H17Q32 109-10 173Q9 116 0 48Z')+
    path(light,'M-18 54-7 66Q6 117-10 170Q-5 119-18 54Z')+
    path(dark,'M-2 67 12 80 6 126Z')+
    group('translate(0 11) scale(.8)',guard)+gleam(19,95,.8));
  const spear = group('rotate(6)',shaft(-225,292)+jewel(0,296,.92)+
    plate(hi,'M0-375 31-267 18-249 25-226 0-206-25-226-18-249-31-267Z')+
    path(base,'M0-373 29-267 17-249 22-227 0-208Z')+
    path(light,'M0-370-20-268-28-267Z')+
    path(dark,'M0-328 14-266 0-236-14-266Z')+
    path(gem,'M0-305 7-264 0-250-7-264Z')+
    mirror(plate(edge,'M0-221 36-254 26-217 0-197Z')+
      path(dark,'M3-216 29-241 22-221 0-205Z'))+
    jewel(0,-217)+gleam(-16,-314));
  const limb = plate(base,'M-12-22Q-60-88-22-164L9-217 24-269 36-223 17-179 3-190Q-33-102 13-27Z')+
    path(hi,'M-14-31Q-52-108-15-163L11-219 23-261 21-224-8-158Q-42-85-7-32Z')+
    path(dark,'M6-35Q-29-110 8-187L25-222 32-223 16-185 3-193Q-36-95 6-35Z')+
    plate(edge,'M-27-76-54-145-27-121-11-147-16-93-8-65Z')+
    path(dark,'M-26-83-46-129-25-114-15-135-19-91Z')+jewel(-23,-94,.73);
  const bow = line(light,3,'M24-257 58 0 24 257')+limb+group('scale(1 -1)',limb)+
    plate(navy,'M-14-34H14V34H-14Z')+line(edge,6,'M-16-31H16 M-16 31H16')+
    grip+gleam(-26,-141)+gleam(17,214,.8);
  const gauntlet = group('rotate(-10)',
    plate(edge,'M-38-48-28-70 0-58 30-70 39-48 30-21 42 13 27 44-28 44-44 13-29-21Z')+
    path(dark,'M-32-47-26-63 0-51 26-63 32-47 23-19 35 14 23 38-23 38-37 14-22-19Z')+
    path(base,'M-31-45 0-33 0-9-26-24Z M-21-19 0-8-12 28-35 15Z M0-9 24-20 33 11 19 24Z')+
    path(hi,'M-31-45 0-33-6-25Z M-22-19-5-11-29 5Z M0-8 22-18 17-10Z')+
    compass(0,-18,.57)+[-24,0,24].map(x=>group('translate('+x+' 33)',
      plate(edge,'M-13-12 0-18 13-12 11 10 0 19-11 10Z')+
      path(gem,'M-9-9 0-13 9-9 6 6 0 9-6 6Z')+path(light,'M-9-9 0-13 6-10-5-5Z'))).join(''));
  const staff = shaft(-199,318)+jewel(0,320,1.05)+
    line(edge,5,'M-12-146 12-155 M-12-136 12-145 M-12 245 12 237 M-12 256 12 248')+
    mirror(plate(edge,'M0-212-30-229-51-285-39-329-25-310-34-286-20-245 0-228Z')+
      path(base,'M-2-218-26-233-46-286-39-318-31-310-39-286-24-242-2-225Z')+
      path(light,'M-40-317-46-285-27-237-51-285Z')+
      line(edge,4,'M-44-287a13 20 0 1 0-1 0')+jewel(-44,-248,.64))+
    jewel(0,-215,1.36)+plate(gem,'M0-368 28-302 0-244-28-302Z')+
    path(hi,'M0-368 0-293-28-302Z')+path(light,'M0-360-10-302 0-256-23-302Z')+
    path(base,'M0-254 0-293 24-301Z')+gleam(4,-301,1.5)+gleam(42,-318,.85);
  const link = (x,y,angle) => group('translate('+x+' '+y+') rotate('+angle+')',
    '<rect x="-12" y="-25" width="24" height="50" rx="12" fill="none" stroke="'+dark+'" stroke-width="13"/>'+
    '<rect x="-12" y="-25" width="24" height="50" rx="12" fill="none" stroke="'+hi+'" stroke-width="7"/>'+
    line(base,4,'M12-11V14Q10 26 0 25'));
  const chain = link(6,-40,12)+link(-4,28,8)+link(-9,65,5)+link(-12,103,0)+link(-12,141,0)+
    link(-10,177,-5)+link(-6,214,-7)+grip+group('translate(0 276)',
      plate(edge,'M0-47 48-46 36-17 63 0 35 14 43 45 12 34 0 64-12 34-43 45-35 14-63 0-36-17-48-46Z')+
      plate(base,'M0-42 31-24 38 11 15 36-15 36-38 11-31-24Z')+
      path(hi,'M-31-24 0-42 16-16-38 11Z')+path(dark,'M-38 11 16-16 38 11 15 36-15 36Z')+
      compass(0,0,.68));
  const orb = group('translate(-4 8)',
    '<circle r="57" fill="'+dark+'" stroke="'+edge+'" stroke-width="5"/>'+
    '<circle cx="-4" cy="-5" r="48" fill="'+base+'"/>'+
    '<circle cx="-9" cy="-10" r="39" fill="'+gem+'"/>'+
    path(hi,'M-47-5Q-40-55 5-48Q-20-34-17-18Z')+
    line(light,5,'M-43-15Q-38-33-21-39')+
    path(dark,'M-50 13Q7 49 43-16Q28 40-20 43Z')+
    line(edge,5,'M-54-40C-106-42-2 72 51 46Q64 41 55 27')+
    compass(0,-5,.82)+gleam(-25,-40,1.13)+jewel(0,71,.76));
  const hammer = group('rotate(-8)',shaft(-163,217)+jewel(0,220,.94)+
    plate(base,'M-75-196-45-204-27-187 26-187 39-200 47-194 47-119 34-119 21-129-27-129-46-116-75-123Z')+
    path(hi,'M-73-194-46-202-26-185 25-185 38-196 45-192 42-170-62-174Z')+
    path(dark,'M-71-139 45-139 46-122 36-122 21-132-26-132-46-119-72-126Z')+
    path(edge,'M-61-192-45-198-39-119-55-123Z M28-184 37-192 37-124 27-131Z')+
    path(light,'M-72-192-48-199-42-186-64-181Z')+compass(-6,-157,.79)+gleam(-55,-184,.86));
  const crossbow = group('translate(-14 0) rotate(7)',
    line(light,4,'M-80 94 0-21 80 94')+
    plate(dark,'M-18-80 19-80 11 105 0 144-11 105Z')+
    path(base,'M-13-75H5V105L0 125-7 96Z')+path(edge,'M-19-79H19V-65H-19Z')+
    mirror(plate(edge,'M0 66 44 54 74 67 83 105 64 87 38 78 0 94Z')+
      path(base,'M4 71 42 60 68 70 76 94 60 81 39 74 5 88Z')+
      path(light,'M9 65 43 56 70 68 39 62Z'))+line(hi,6,'M0 20V158')+
    plate(hi,'M0 187 18 143 0 153-18 143Z')+path(base,'M0 185V154L17 144Z')+jewel(0,74)+grip);
  const focus = group('rotate(10)',
    plate(edge,'M-51-59H47V63H-51Z')+
    path(hi,'M-46-55H43V59H-46Z')+plate(dark,'M-52-65H42V50H-52Z')+
    path(base,'M-47-60H36V42H-47Z')+path(dark,'M-35-56H34L-35 36Z')+
    line(edge,5,'M-35-61V46 M-48-47H-35 M-48 30H-35')+
    path(edge,'M17-61H38V-40Z M38 46H17L38 25Z')+compass(0,-7,.74));

  const art = new Map(Object.entries({
    sword,rapier,lightblade,claymore,axe,shield,dagger,spear,bow,gauntlet,staff,chain,orb,hammer,crossbow,focus
  }));
  // Point de prise dans la peinture 320 × 320, inclinaison en main,
  // échelles transversale et longitudinale, redressement, main visible.
  const poses = {
    sword:      [ 82,238, 18, .74,1.10,135,true ],
    rapier:     [ 80,242, 19, .78,1.10,135,true ],
    lightblade: [ 68,252, 13, .64,1.00,135,true ],
    claymore:   [ 83,243, 16, .76,1.16,135,true ],
    axe:        [124,197, -2, .93,1.46,-35,true ],
    shield:     [182,172, -4, .86, .86,  0,false],
    dagger:     [100,220, 32, .68, .78,135,true ],
    spear:      [143,177,  4, .63,1.69,-42,true ],
    bow:        [130,146,  0, .91,1.35,-41,true ],
    gauntlet:   [162,146, -9, .38, .38,145,false],
    staff:      [147,176,  1, .75,1.68,-40,true ],
    chain:      [ 78,202, 12,-.82, .96, 90,true ],
    orb:        [169,197,  0, .50, .50,  0,false],
    hammer:     [116,212, -3, .82,1.35,-39,true ],
    crossbow:   [104,193, 10, .78, .85,142,true ],
    focus:      [162,161,  5, .43, .43,  0,false]
  };
  // Les couleurs d’origine correspondent aux valeurs par défaut de character-skins.
  const natural = {
    bow:'leather', crossbow:'leather', staff:'arcane', orb:'arcane',
    focus:'arcane', gauntlet:'gold', lightblade:'ivory'
  };
  function tint(kind,tone) {
    if (!tone || tone===(natural[kind] || 'steel')) return '';
    return window.NPMannequin?.tint(kind,tone) || '';
  }
  function svg(kind,tone) {
    if (tone && art.has(kind)) {
      const [x,y,angle,width,length,align,held] = poses[kind];
      const image = '<image href="./assets/images/inventaire/armes/'+kind+'.webp" '+
        'x="'+(-x)+'" y="'+(-y)+'" width="320" height="320" style="filter:'+(tint(kind,tone)||'none')+'"/>';
      const position = 'rotate('+angle+') scale('+width+' '+length+') rotate('+align+')';
      return group(position,image)+(held ? group('scale(.84)',grip) : '');
    }
    return '<g stroke-linejoin="round" stroke-linecap="round">'+(art.get(kind) || focus)+'</g>';
  }
  window.NPMannequinWeapons = Object.freeze({svg,tint});
})();
