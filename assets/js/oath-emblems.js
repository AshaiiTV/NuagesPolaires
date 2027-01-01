/* Gravures de l'arbre des Serments. Les couleurs de gemme suivent l'émail du nœud.
   Seuls les motifs fixes de cette table sont utilisés dans le SVG. */
window.NPOathEmblems = (function () {
  'use strict';

  const ink = '#091526', steel = '#819cb2', light = '#d7ecf2', white = '#fff9df';
  const bronze = '#9b6030', gold = '#eabb65', gilding = '#ffe4a3', glow = 'currentColor';
  const face = (d, fill = white) => '<path d="' + d + '" fill="' + fill + '"/>';
  const stroke = (d, color = glow, width = 2) =>
    '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + width + '"/>';
  const metal = (d, fill = gold) => stroke(d,ink,3.2) + face(d,fill);
  const circle = (x,y,r,fill) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"/>';
  const place = (transform, drawing) => '<g transform="' + transform + '">' + drawing + '</g>';
  const shine = (x,y,size,color = white) => place('translate(' + x + ' ' + y + ') scale(' + size + ')',
    face('M0-1 .21-.2 1 0 .21.2 0 1-.21.2-1 0-.21-.2Z', color));
  const stone = (x,y,size) => place('translate(' + x + ' ' + y + ') scale(' + size + ')',
    face('M0-1 .83 0 0 1-.83 0Z', white) + face('M0-.78 .61 0 0 .79-.61 0Z', glow) +
    '<path d="M.61 0 0 .79-.61 0H0V-.78Z" fill="#071126" opacity=".42"/>');
  const wrap = marks => marks.map(y =>
    stroke('M29 ' + y + 'l6 -2', gilding, 1.8)).join('');
  const glyphs = new Map();

  // Grande gravure sur 64 unités, deux techniques sur 32.
  glyphs.set('Duelliste', [
    stroke('M8 34Q8 14 33 8M14 30Q17 18 27 15',glow,1.8) +
    face('M18 45Q45 57 56 26Q52 53 24 52Z',glow) +
    place('rotate(43 32 32)',
      metal('M32-6 38 7 37 40 27 40 26 7Z',light) +
      face('M32-6 32 39 27 37 26 7Z') +
      face('M32 0 36 9 35 39H32Z',steel) +
      face('M32 10 34 31 32 38 30 31Z',glow) +
      metal('M29 43H35V60L37 63 32 69 27 63 29 60Z',bronze) +
      wrap([50,54,58]) + stone(32,63,4) +
      metal('M12 38 23 37 30 40H34L41 37 52 38 46 45 45 41 35 46 32 50 29 46 19 41 18 45Z') +
      face('M12 38 23 37 32 41 41 37 52 38 41 39 32 45 23 39Z',white) +
      face('M32 32 39 42 32 51 25 42Z',ink) + stone(32,42,8)) +
    shine(28,12,5) + shine(49,45,4,glow),

    face('M1 22 17 20 24 24 10 25Z M2 14 11 12 16 15 8 16Z',glow) +
    face('M2 28 20 10 31 2 24 14 5 31 10 23Z') +
    face('M9 25 24 11 31 2 24 14Z',glow) + shine(9,8,5),
    face('M2 23Q19 18 27 1Q27 17 2 23Z M6 30Q22 25 31 11Q29 28 6 30Z') +
    face('M2 27Q16 21 24 14Q18 23 2 27Z',glow) + shine(7,11,6,glow)
  ]);

  glyphs.set('Sauvageon', [
    place('translate(-3 0) rotate(33 32 32)',
      metal('M29 0 36 0 35 54 37 63 32 68 27 63 29 52Z',bronze) +
      face('M29 0H32V61L29 64Z',gold) +
      stroke('M29 31H35M29 35H35M28 52H36M28 62H36',ink,3) +
      wrap([40,44,48,53,57,62]) +
      metal('M30 7 23 7 9 17 21 16 30 22Z',steel) +
      face('M30 7 23 7 9 17 24 12 30 13Z') +
      metal('M34 7Q48 12 55 3 65 21 52 40 47 25 34 23Z',steel) +
      face('M34 8Q48 13 55 3L52 9Q47 15 35 13Z') +
      face('M35 14Q50 16 53 8Q56 19 51 31L46 23 35 20Z',ink) +
      face('M36 15Q48 18 52 13L50 25 46 20 36 19Z',glow) +
      face('M55 3Q66 22 52 40L50 34Q59 20 55 3Z') +
      metal('M26 3 37 4 38 25 31 30 26 25Z') +
      face('M26 5 29 3V24L31 30 26 25Z',white) + stone(32,15,7)) +
    stroke('M28 46L31 50 24 57M18 57 20 51 17 47',glow,2.4) +
    shine(10,31,5,glow),

    face('M2 7 12 14 14 3 20 14 30 7 24 18 31 20 21 22 16 17 10 22 1 20 7 17Z',glow) +
    face('M4 13 14 18 17 11 20 18 27 15 21 22 16 20 11 22Z') +
    stroke('M2 27 10 25 8 29M15 24 16 29M23 25 29 28',white,2.4),
    stroke('M4 19Q-1 4 17 4M19 29Q27 28 29 21',glow,2.5) +
    place('rotate(35 16 16)', face('M14 3H18V30H14Z',gilding) +
      face('M6 9 12 6V12Z M19 6Q25 6 27 2 33 11 25 18 23 13 19 13Z') +
      face('M19 8 26 7 26 12Z',glow))
  ]);

  glyphs.set('Croisé', [
    metal('M32 2Q46 10 57 10L55 31Q53 49 32 62Q11 49 9 31L7 10Q18 10 32 2Z',bronze) +
    face('M32 2Q46 10 57 10L54 14 32 8 10 14 7 10Q18 10 32 2Z',white) +
    face('M7 10 13 15Q13 46 32 62 11 49 9 31Z',gold) +
    face('M57 10 51 15Q51 44 32 62 53 49 55 31Z',gilding) +
    face('M32 6Q42 12 53 13L51 31Q49 46 32 57Q15 46 13 31L11 13Q22 12 32 6Z',ink) +
    face('M32 9 49 15 47 31Q46 42 32 53Q18 42 17 31L15 15Z',glow) +
    '<path d="M32 9 49 15 47 31Q46 42 32 53Z" fill="#071126" opacity=".52"/>' +
    face('M12 17 23 21 32 32 41 21 52 17 48 32 32 50 16 32Z',ink) +
    face('M32 8 37 17 35 23 47 21 51 23 44 28 35 28 35 42 32 54 29 42 29 28 20 28 13 23 17 21 29 23 27 17Z',gold) +
    face('M32 8V54L29 42V28L14 23 29 23 27 17Z',white) +
    face('M32 16 40 25 32 35 24 25Z',bronze) + stone(32,25,7) +
    circle(17,16,1.6,white) + circle(47,16,1.6,white),

    face('M2 10H9L8 13H1ZM1 17H8V20H3ZM24 8 29 4 27 12 32 15 27 18 29 25 23 21Z',glow) +
    face('M9 7 19 3 22 13Q23 24 16 29L11 24Z') +
    face('M12 10 18 7 19 17 16 23Z',glow),
    stroke('M8 8Q2 15 8 22M4 4Q-4 15 4 26M24 8Q30 15 24 22M28 4Q36 15 28 26',glow,2) +
    face('M9 9 16 5 23 9 22 20 16 27 10 20Z') +
    face('M16 9 20 11 19 18 16 22Z',ink)
  ]);

  glyphs.set('Rôdeur', [
    face('M36 8Q16 19 22 39 7 19 36 8ZM3 28Q7 17 19 14Q9 20 3 28Z',glow) +
    place('rotate(33 32 32)',
      metal('M17 0Q41 6 39 35L29 38Q35 18 17 0Z',light) +
      face('M17 0Q35 5 38 23Q32 10 17 0Z') +
      face('M17 0Q36 11 36 31L30 38Q35 18 17 0Z',steel) +
      face('M25 10Q35 20 35 32L32 35Q34 24 25 10Z',glow) +
      metal('M29 39 36 40Q28 54 42 60L34 64Q23 60 29 39Z',bronze) +
      stroke('M28 46 34 45M27 50 33 49M28 55 34 53M30 59 36 56',gilding) +
      stone(36,60,4) +
      metal('M17 33Q17 44 29 44L35 39Q47 39 49 30L41 33 32 32 27 38Z') +
      face('M17 33Q17 44 29 44L25 40Z M49 30Q47 39 36 39L43 35Z') +
      stone(32,38,7)) + shine(43,22,5),

    face('M1 19Q6 8 20 2L8 17 5 24Z M7 24Q13 12 27 5L15 21 11 29Z M15 28Q22 16 31 14L21 27 16 31Z') +
    face('M1 19 4 28 6 22ZM7 24 10 32 12 26ZM15 28 18 32 21 27Z',glow),
    stroke('M4 16C-3 32 26 34 28 17',glow,3) +
    face('M22 18 28 10 32 20Z',glow) +
    face('M2 11Q11 2 22 4L12 12 11 16 7 14 9 12Z M12 14 15 11 21 18 17 21Z')
  ]);

  glyphs.set('Traqueur', [
    face('M38 26Q24 38 6 29L13 34 5 38Q21 39 38 26ZM31 33Q17 51 3 48L11 44 8 41Z',glow) +
    place('rotate(45 32 32)',
      metal('M29 22H35L34 65 32 70 30 65Z',bronze) +
      face('M29 22H32V70L30 65Z',gilding) +
      metal('M32-7 42 13 32 29 22 13Z',steel) +
      face('M32-7V28L22 13Z') +
      face('M32 1 38 13 32 23 26 13Z',ink) + stone(32,13,9) +
      metal('M18 14 29 23 32 21 35 23 46 14 40 27 32 34 24 27Z') +
      face('M18 14 32 29 46 14 37 28H27Z') +
      stroke('M27 33H37M28 37H36M29 49H35M29 59H35',gold,3) +
      wrap([42,46,54,63])) + shine(26,12,5,glow),

    face('M3 19 12 11 9 19 17 20 4 31 8 23Z',glow) +
    face('M11 18 20 7 19 4 31 1 27 14 24 12 17 18Z') +
    stroke('M15 5 7 12M26 17 16 26M30 20 24 26',glow),
    face('M2 14H20V9L30 16 20 23V18H2Z') +
    stroke('M7 5V11M7 21V27M13 5V11M13 21V27',glow,3) +
    face('M5 10 5 5 1 5Z M5 22V27H1Z',glow)
  ]);

  glyphs.set('Flécheur', [
    place('rotate(45 32 32)',
      stroke('M1 29 32 56 63 29',ink,3.8) + stroke('M1 29 32 56 63 29',white,1.8) +
      metal('M-3 23Q3 31 8 23 15 8 32 17Q49 8 56 23 61 31 67 23 63 36 53 29L45 22 32 25 19 22 11 29Q1 36-3 23Z',bronze) +
      face('M-3 23Q3 31 8 23 15 8 32 17Q49 8 56 23 61 31 67 23 62 34 55 27L48 19Q43 16 32 22 21 16 16 19L9 27Q2 34-3 23Z',gilding) +
      face('M7 27 16 13 21 15 15 19Z M57 27 48 13 43 15 49 19Z') +
      stroke('M32 12V57',ink,5.5) + stroke('M32 12V57',light,3) +
      metal('M32-7 40 13 32 9 24 13Z',steel) +
      face('M32-7 32 9 24 13Z') +
      face('M25 14H39L36 24 32 28 28 24Z',ink) + stone(32,20,7) +
      metal('M25 60 25 50 32 44 39 50V60L32 55Z',glow) +
      stroke('M32 44V58',white,2)) +
    shine(17,23,4,glow),

    face('M4 28 6 18 9 21 24 6 27 9 12 24 15 27Z M0 20 2 12 4 14 15 2 18 5 7 17 9 18Z M13 32 16 24 19 26 29 16 32 19 22 29 24 31Z') +
    stroke('M7 4 2 9M25 29 30 24M27 5 29 3',glow,2),
    stroke('M18 5A11 11 0 1 0 27 14M17 11A6 6 0 1 0 21 15',glow,2.4) +
    face('M12 17 21 7 18 5 31 1 27 14 25 11 15 20Z')
  ]);

  glyphs.set('Elementaliste', [
    place('rotate(-19 32 32)',
      metal('M8 22V16L14 10H23L28 5H36L43 10H51L57 18V32L49 50 35 58 16 53 7 40Z',bronze) +
      face('M8 22V16L14 10H23L28 5H36L43 10H51L57 18V32L47 36 40 32 29 35 19 31 8 33Z',gilding) +
      face('M10 19 17 13 22 20 29 10 35 10 42 20 48 14 55 20 55 31 47 35 40 31 30 34 20 30 10 32Z',ink) +
      stone(16,23,7) + stone(31,20,11) + stone(48,24,7) +
      face('M54 33 47 39 28 37 20 42 11 35 17 50 35 55 45 48Z',gold) +
      metal('M4 35 12 29 27 35 32 46 18 42 12 48Z',bronze) +
      face('M4 35 12 29 27 35 32 46 23 38 12 34Z',white) +
      face('M35 42 47 41 37 52 24 49Z',ink) +
      face('M35 44 42 43 37 49 30 48Z',glow)) +
    shine(9,12,7,glow) + shine(22,5,4) + shine(56,44,5,glow),

    face('M13 30C0 30-2 17 8 10L7 18Q16 10 11 1Q22 6 19 19L14 15Q4 24 13 30Z') +
    face('M23 7 31 21 22 31 16 22Z',glow) +
    face('M23 11 27 21 22 28Z'),
    face('M13 1Q12 6 7 12C-6 28 13 36 22 28L15 27Q5 26 13 16L17 11Z',glow) +
    face('M22 4H31L23 14H31L15 31 19 19H12Z')
  ]);

  glyphs.set('Evocateur', [
    place('rotate(34 32 32)',
      metal('M29 23 35 23 34 62 32 68 29 62Z',bronze) +
      face('M29 23 32 27V68L29 62Z',gilding) +
      wrap([34,38,47,51,59]) +
      face('M19-1Q1 22 27 28L33 32 43 26Q58 13 44 0L45 14Q44 24 32 24 16 20 19-1Z',ink) +
      stroke('M22 1Q6 21 32 26Q58 21 42 1',gold,4) +
      stroke('M19 3Q10 19 32 24Q51 19 45 6',white,1.7) +
      metal('M19 13 33 21 45 13 37 27 32 33 26 27Z') +
      face('M19 13 33 21 45 13 32 26Z',gilding) +
      stone(32,9,13) + shine(31,9,5) +
      circle(17,22,4,gold) + circle(17,22,2,ink) +
      circle(46,22,4,gold) + circle(46,22,2,ink) +
      face('M29 30Q17 32 19 48L23 41 24 45 31 35Z',glow)) +
    shine(17,8,5,glow) + shine(52,36,6,glow),

    face('M2 17Q8-2 22 10L25 16Z',glow) +
    face('M9 10 14 8 19 11 16 15 11 15Z') +
    face('M1 19 23 18Q23 9 29 11Q34 16 27 19L23 23 24 28 19 27 16 23H11L7 28H3L5 22Z') +
    circle(28,14,1.2,ink),
    face('M6 4Q-4 5 4 17L10 19 7 12 13 9 9 4 8 8Z M26 4Q36 5 28 17L22 19 25 12 19 9 23 4 24 8Z') +
    face('M8 18 13 13 19 13 24 18 22 24 16 27 10 24Z',glow) +
    stroke('M4 28 7 23 10 21M28 28 25 23 22 21',white) +
    circle(16,19,4,ink) + circle(16,19,2,white)
  ]);

  const link = 'M32 6Q24 6 24 15V22Q24 31 32 31Q40 31 40 22V15Q40 6 32 6Z';
  glyphs.set('Conjurateur', [
    place('rotate(45 32 32)',
      [0,27].map(y => place('translate(0 ' + y + ')',
        stroke(link,ink,10) + stroke(link,steel,7) +
        stroke('M24 24V14Q24 6 32 6Q40 6 40 15',white,3) +
        stroke('M40 17V22Q40 31 32 31',light,2.4))).join('') +
      stroke('M32 18V46',ink,10) + stroke('M32 18V46',gold,7) +
      stroke('M30 19V45',gilding,2) +
      metal('M32 24 41 32 32 40 23 32Z',bronze) + stone(32,32,8)) +
    stroke('M31 10Q11 9 10 30M33 53Q54 54 54 33',glow,1.8) +
    shine(15,15,7,glow) + shine(49,49,6) + shine(10,26,3),

    stroke('M4 23Q0 28 5 30L12 24Q14 20 9 19ZM10 22 17 15',gilding,3) +
    face('M17 1 22 9 30 5 26 13 32 18 23 18 20 28 18 19 24 12 15 13 7 11 15 8Z',glow) +
    shine(18,14,7),
    stroke('M9 10 5 15Q1 19 5 23M23 22 27 17Q31 13 27 9M12 6Q16 1 21 5M11 27Q16 31 20 26',glow,3) +
    face('M13 8H19V13H24V19H19V24H13V19H8V13H13Z')
  ]);

  glyphs.set('Arcaniste', [
    stroke('M6 48Q-3 40 28 22T58 14',gold,2.4) +
    circle(32,31,23,ink) + circle(32,31,21,gilding) +
    circle(32,31,19.5,glow) +
    '<path d="M47 18A19.5 19.5 0 1 1 15 22Q27 48 47 18Z" fill="#141034" opacity=".58"/>' +
    circle(32,31,14,ink) +
    face('M32 12 36 25 44 24 39 30 48 35 36 35 32 47 28 35 17 36 25 30 20 24 28 25Z',glow) +
    shine(32,30,11) +
    face('M6 46C23 48 59 20 58 13Q69 24 31 43Q9 54 6 46Z',ink) +
    face('M5 46C22 45 58 20 57 13Q68 22 30 42Q9 53 5 46Z',gold) +
    stroke('M8 46Q39 40 56 18',white,1.6) +
    shine(12,13,7) + shine(52,48,6,glow) + stone(32,56,6),

    stroke('M10 19C-9 23 7 32 24 28 36 24 27 20 22 19',glow,2.3) +
    shine(16,12,12) + shine(5,6,4,glow) + shine(26,11,5,glow) +
    face('M14 21 16 24 18 21 16 17Z',gilding),
    face('M1 31 14 12 24 10 20 17Z',glow) +
    face('M1 31 18 12 21 14Z M22 0 24 8 32 10 24 12 22 20 20 12 12 10 20 8Z') +
    stroke('M4 18 9 11M14 27 21 22',glow)
  ]);

  const fallback = [
    stone(32,32,28) + shine(32,31,17),
    shine(16,16,15,glow) + shine(16,16,9),
    stone(16,16,15) + stone(16,16,8)
  ];
  function icon(name, branch) {
    const index = branch === 0 || branch === 1 ? branch + 1 : 0;
    const size = index ? 32 : 64;
    const drawing = branch !== undefined && !index ? fallback[0] : (glyphs.get(name) || fallback)[index];
    return '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ' +
      size + ' ' + size + '" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">' +
      drawing + '</svg>';
  }

  return { icon };
})();
