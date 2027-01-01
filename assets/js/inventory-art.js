// Les dessins embarqués restent disponibles hors connexion ou si un WebP manque.
(() => {
  'use strict';

  function glint(x, y, size) {
    return `<path fill="#fff" transform="translate(${x} ${y}) scale(${size})" d="M0-1 .2-.2 1 0 .2.2 0 1-.2.2-1 0-.2-.2Z"/>`;
  }

  function gem([rim, light, face, side, shadow]) {
    return `
      <path fill="${side}" stroke="${rim}" stroke-width="2" d="M5 26 17 12H47L59 26 32 56Z"/>
      <path fill="${shadow}" d="M6 26H58L32 55Z"/>
      <path fill="${face}" d="M6 26 17 13 22 26 32 55Z"/>
      <path fill="${light}" d="M6 26 17 13 22 26Z M22 26 32 13 42 26Z"/>
      <path fill="${rim}" d="M17 13H32L22 26Z M42 26 47 13 58 26Z"/>
      <path fill="${face}" d="M32 13H47L42 26Z M22 26H42L32 55Z"/>
      <path fill="${light}" d="M22 26H31L32 55Z"/>
      <path fill="${side}" d="M42 26H58L32 55Z"/>
      <path fill="${shadow}" d="M42 26H51L32 55Z"/>
      <path fill="${rim}" d="M6 26 25 24 57 26 23 27Z"/>
      ${glint(18, 18, 8)}`;
  }

  const illustrations = {
    helmet: `
      <path fill="#45648b" stroke="#bce9ff" stroke-width="2" d="M10 47V27Q10 10 31 8C45 8 53 18 53 30V50L40 56 33 46 24 55Z"/>
      <path fill="#142b49" d="M13 30 35 33 52 28V49L40 54 34 44 24 53 13 46Z"/>
      <path fill="#a2d9ec" d="M11 28C12 15 20 9 31 9L37 29 21 32Z"/>
      <path fill="#e1faff" d="M13 25Q15 13 30 10L23 21Z"/>
      <path fill="#7099bc" d="M36 29 32 9C43 10 51 18 52 28Z"/>
      <path fill="#c2efff" d="M12 30 20 36 29 40 24 54 11 47Z"/>
      <path fill="#5a83a8" d="M12 33 20 38 24 54 11 47Z"/>
      <path fill="#80b1cc" d="M44 38 52 30V49L40 55Z"/>
      <path fill="#123457" d="M10 22 37 28 54 22V31L37 37 10 31Z"/>
      <path fill="#fff1bc" d="M9 22 37 27 54 22V27L38 32 9 27Z"/>
      <path fill="#e3a34e" d="M9 27 37 31 54 26V29L37 35 9 29Z"/>
      <path fill="#ffdb85" stroke="#fff1bc" stroke-width="1.5" d="M29 9 32 4 38 9 41 28 37 46 33 31Z"/>
      <path fill="#cd7940" d="M32 6 37 10 40 28 37 45 37 26Z"/>
      <path fill="#18476a" d="M36 18 42 26 37 33 31 26Z"/>
      <path fill="#6affec" d="M36 21 40 26 37 30 33 26Z"/>
      ${glint(20, 17, 5)}`,
    chest: `
      <path fill="#365578" stroke="#bfeeff" stroke-width="2" d="M22 7 32 13 42 7 53 12 50 31 46 37 47 51 32 59 17 51 18 37 14 31 11 12Z"/>
      <path fill="#102b46" d="M20 9 32 15 44 9 42 16 32 24 22 16Z"/>
      <path fill="#699ab7" d="M15 22 21 16 32 23 43 16 49 22 46 36 32 43 18 36Z"/>
      <path fill="#abe0ef" d="M15 22 21 16 32 23V42L18 36Z"/>
      <path fill="#eaffff" d="M16 23 22 17 29 22 20 24 18 31Z"/>
      <path fill="#426b93" d="M18 29 32 36 46 29 45 36 32 43 19 36Z"/>
      <path fill="#153452" d="M14 26 31 31 48 26 47 30 32 35 17 30Z"/>
      <path fill="#ffce76" d="M13 23 32 29 51 23 48 27 32 33 16 27Z"/>
      <path fill="#7badcc" d="M18 39 32 46 46 39V43L32 50 18 43Z M18 47 32 53 46 47V50L32 57 18 50Z"/>
      <path fill="#dbf9ff" d="M18 39 32 46V49L18 43Z M18 47 32 53V56L18 50Z"/>
      <path fill="#8bc2df" stroke="#dbf9ff" stroke-width="1.8" d="M4 23 9 12 20 7 23 16 14 28Z M60 23 55 12 44 7 41 16 50 28Z"/>
      <path fill="#edfdff" d="M5 22 10 13 19 9 17 15Z M42 16 45 9 54 13Z"/>
      <path fill="#4d759d" d="M6 23 22 16 14 27Z M42 16 59 23 50 27Z"/>
      <path fill="#fff0b0" d="M32 19 40 29 32 40 24 29Z"/>
      <path fill="#108c9a" d="M32 22 37 29 32 37 27 29Z"/>
      <path fill="#7ffff0" d="M32 22 32 32 27 29Z"/>
      ${glint(32, 28, 4)}`,
    legs: `
      <path fill="#385672" stroke="#95c7df" stroke-width="2" d="M10 9H29L25 33 35 39 36 46 29 49H8L6 43 11 33Z"/>
      <path fill="#557fa3" d="M13 18H27L23 34 16 38 10 34Z"/>
      <path fill="#92c8df" d="M11 18H18L16 38 10 34Z M19 45 24 37 32 39 35 45Z"/>
      <path fill="#a1d6e8" stroke="#d7f6ff" stroke-width="1.6" d="M8 8H30L27 17 17 21 10 18Z"/>
      <path fill="#406e96" d="M18 20 28 10 26 16Z"/>
      <path fill="#efb35c" d="M9 30 25 26 24 31 9 35Z"/>
      <path fill="#20354c" d="M7 43 35 44 35 46 29 48H9Z"/>
      <path fill="#304e73" stroke="#caf4ff" stroke-width="2" d="M32 13 51 10 47 33 46 40 56 45Q60 47 59 53L54 56H29L26 51 32 36Z"/>
      <path fill="#6c9bbe" d="M33 21 48 17 43 37 35 45 30 39Z"/>
      <path fill="#b9e8f4" d="M33 21 41 21 35 42 30 39Z"/>
      <path fill="#d0eef9" stroke="#edffff" stroke-width="1.5" d="M30 12 52 9 49 19 39 24 32 21Z"/>
      <path fill="#6d9fc6" d="M38 23 51 11 48 18Z"/>
      <path fill="#ffdc89" d="M30 34 48 29 47 34 29 39Z"/>
      <path fill="#ad6936" d="M41 32 45 31 43 35 40 36Z"/>
      <path fill="#89bada" d="M28 48 32 41 36 45 36 51 28 51Z M39 51 46 41 55 45 58 50Z"/>
      <path fill="#e2fbff" d="M43 48 47 42 56 46Z"/>
      <path fill="#162a43" d="M27 50 58 51 58 53 53 55H29Z"/>
      ${glint(36, 16, 5)}`,
    weapon: `
      <path fill="#537ba9" stroke="#e5fbff" stroke-width="2" d="M19 36 44 10 59 5 54 21 28 46Z"/>
      <path fill="#e7fcff" d="M20 36 45 11 58 6 24 40Z"/>
      <path fill="#96ddee" d="M23 39 46 14 58 6 24 41Z M24 41 58 6 50 19 29 43Z"/>
      <path fill="#196784" d="M26 40 47 18 29 42Z"/>
      <path fill="#6a3952" stroke="#e9b474" stroke-width="1.6" d="M6 52 19 39 25 45 12 58Z"/>
      <path fill="#ffdb88" d="M10 49 12 47 18 52 16 54Z M15 44 17 42 23 47 21 49Z"/>
      <path fill="#e7a14e" stroke="#ffe0a2" stroke-width="2" d="M9 25 18 29 20 35 29 44 36 46 39 55 33 52 24 46 18 40 12 32Z"/>
      <path fill="#fff4c9" d="M10 26 17 29 21 39Z M24 41 35 47 38 53Z"/>
      <path fill="#20537b" stroke="#ffe7a7" stroke-width="2" d="M22 32 31 35 32 43 23 46 17 40Z"/>
      <path fill="#6bf9ed" d="M23 35 28 36 23 43 20 40Z"/>
      <path fill="#ffc572" stroke="#fff0af" stroke-width="1.4" d="M4 55 8 50 14 56 9 60 5 59Z"/>
      ${glint(44, 13, 7)}`,
    potion: `
      <g transform="rotate(15 32 32)">
        <path fill="#407691" stroke="#dcf8ff" stroke-width="2.4" d="M24 13H40V23C61 31 55 58 32 58S3 31 24 23Z"/>
        <path fill="#9de6f8" d="M13 40Q13 30 26 24V17H31V27Q21 27 13 40Z"/>
        <path fill="#9a255c" d="M14 39 48 32C55 44 45 56 32 56 21 56 14 49 14 39Z"/>
        <path fill="#f6537e" d="M14 39 48 32Q44 48 27 54 16 51 14 39Z"/>
        <path fill="#ffabb0" d="M14 39Q24 32 34 33L48 32Q40 38 14 39Z"/>
        <path fill="#ffe1df" d="M32 36 34 42 39 44 34 46 32 52 30 46 25 44 30 42Z"/>
        <path fill="#985136" stroke="#ffcd7b" stroke-width="2" d="M23 6H41L39 16H25Z"/>
        <path fill="#fcb969" d="M24 7H34L30 14H26Z"/>
        <path fill="#fbd489" stroke="#fff1cd" stroke-width="1.6" d="M21 13H43V18H21Z"/>
        <path fill="#c98149" d="M23 19H41V21H23Z"/>
        <path fill="#fff" d="M17 37Q18 31 24 30L23 34 20 40Z M18 42H21L22 45H19Z"/>
      </g>
      ${glint(47, 28, 6)}`,
    herb: `
      <path fill="#128974" stroke="#82f7c4" stroke-width="1.7" d="M25 35Q10 19 29 4 38 22 25 35Z M32 31Q35 10 57 13 52 34 32 31Z M21 47Q3 45 7 22 24 31 21 47Z M23 49Q41 32 56 47 40 61 23 49Z"/>
      <path fill="#8ceec3" d="M25 34Q13 20 28 6Z M34 29Q37 14 55 14Z M19 45Q6 40 8 25Z M25 49Q40 34 54 47Z"/>
      <path fill="none" stroke="#ffe0a2" stroke-width="2.8" stroke-linecap="round" d="M14 58 25 43 41 22M25 43 26 24M22 48 39 47M21 48 15 37"/>
      <path fill="#6c5cc9" stroke="#d3c3ff" stroke-width="1.6" d="M35 32a6 6 0 1 1-12 0 6 6 0 0 1 12 0 M48 31a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M41 41a6 6 0 1 1-12 0 6 6 0 0 1 12 0"/>
      <path fill="#fff" d="M27 29h3v3h-3Z M38 27h4v4h-4Z M32 38h3v3h-3Z"/>
      ${glint(47, 14, 5)}`,
    food: `
      <path fill="#e1c0a3" stroke="#fff2d5" stroke-width="2" d="M22 35 29 42 18 51C21 58 12 62 10 54 2 54 4 44 12 46Z"/>
      <path fill="#fff9dc" d="M21 37 23 41 12 51 7 50 11 47 12 48Z"/>
      <path fill="#aa482e" stroke="#ffda8b" stroke-width="2" d="M15 35 22 19Q28 6 41 7C58 8 65 29 48 40L30 48Q24 50 18 44T15 35Z"/>
      <path fill="#e9843a" d="M16 36 23 19Q31 3 48 11L52 17Q48 35 24 43L19 42Z"/>
      <path fill="#ffbf59" d="M18 32 24 19Q29 9 40 10L45 13Q40 24 18 32Z"/>
      <path fill="#a34631" d="M27 15 31 12 35 21 34 26Z M37 9 42 9 46 17 45 22Z M22 23 29 31 29 35 20 27Z"/>
      <path fill="#ffdf91" d="M39 36 52 23Q53 32 39 36Z"/>
      <path fill="#fff2c7" d="M24 21 27 17 29 21 26 23Z M32 12 36 11 37 14 34 16Z"/>
      ${glint(50, 14, 5)}`,
    scroll: `
      <g transform="rotate(13 32 32)">
        <path fill="#ce824e" stroke="#ffdf95" stroke-width="2" d="M14 8H47Q54 8 54 15V18H46L44 49Q44 56 36 56H13Q6 56 9 46H14Z"/>
        <path fill="#ffdc94" d="M16 11Q16 8 20 8H46Q41 10 41 15V48Q41 53 37 54L34 45H15Z"/>
        <path fill="#fff3c8" d="M18 13 40 10 38 26 16 38Z"/>
        <path fill="#ad694a" d="M9 46H34L37 55H13Q8 55 9 46Z"/>
        <path fill="#ffcf83" d="M10 46H34L35 50H10Z"/>
        <path stroke="#a56240" stroke-width="2.5" stroke-linecap="round" d="M22 17H34M21 24H36M21 31H30M20 38H27"/>
        <path fill="#c43352" d="M37 38 48 36 54 51 47 48 44 55Z"/>
        <circle cx="41" cy="33" r="10" fill="#b83251" stroke="#ffad79" stroke-width="2"/>
        <circle cx="40" cy="31" r="7" fill="#ef5963"/>
        <path fill="#ffeab0" d="M41 25 43 31 48 32 43 34 41 39 39 34 34 32 39 31Z"/>
      </g>`,
    gem: gem(['#a8ffee', '#e3ffff', '#4df3db', '#0fb8b1', '#156782']),
    'gem-white': gem(['#e3fcff', '#fff', '#cbecff', '#82bfdf', '#5182ae']),
    'gem-crimson': gem(['#ffb59f', '#fff1cb', '#ff606e', '#e42d51', '#921948']),
    'gem-violet': gem(['#ecc4ff', '#fff1ff', '#de89ff', '#a455ed', '#6030ac']),
    crystal: `
      <path fill="#2687af" stroke="#adf1ff" stroke-width="1.8" d="M16 54 5 35 8 21 20 29 25 44 39 27 56 16 57 34 44 54 29 59Z"/>
      <path fill="#80eff2" d="M6 35 8 22 15 35 19 53Z M42 28 55 18 50 34 37 51Z"/>
      <path fill="#d2fffa" d="M8 22 20 30 15 35Z M55 18 56 34 50 34Z"/>
      <path fill="#477cce" stroke="#c3f6ff" stroke-width="1.7" d="M21 48 19 17 32 4 42 21 33 55Z"/>
      <path fill="#6ed4ff" d="M21 48 20 18 29 23 33 54Z"/>
      <path fill="#a8f3ff" d="M29 23 32 5 41 21 33 53Z"/>
      <path fill="#409ddb" d="M29 23 41 21 33 53Z"/>
      <path fill="#fff" d="M20 18 32 5 29 23Z"/>
      <path fill="#1e5b90" stroke="#8fd6ff" stroke-width="1.4" d="M13 52 19 43 30 49 41 38 48 45 41 56 29 59Z"/>
      <path fill="#7ef6ff" d="M14 52 19 44 30 49 22 53Z M30 49 40 40 34 54Z"/>
      <path fill="#40afdb" d="M40 40 47 45 35 54Z"/>
      ${glint(39, 18, 7)}`,
    key: `
      <path fill="#c08145" stroke="#ffe49d" stroke-width="2" d="M7 49 36 20 43 27 24 46 29 51 24 56 19 51 15 55 17 58 11 60 5 54Z"/>
      <path fill="#ffd67a" d="M6 52 36 22 39 25 9 55Z M21 46 24 44 28 50 25 52Z"/>
      <path fill="#fff3c7" d="M7 51 36 22 26 35Z"/>
      <path fill="#eab051" stroke="#fff0b0" stroke-width="2" d="M25 15 36 15 40 5 54 6 59 20 51 28 50 39 37 35 28 26Z"/>
      <path fill="#fff2af" d="M26 16 37 16 41 6 53 7 37 23 29 25Z"/>
      <path fill="#a3592f" d="M34 19 45 10 54 17 48 29 41 30Z"/>
      <path fill="#156f8d" stroke="#ffdb7c" stroke-width="1.5" d="M34 20 42 10 53 17 46 28Z"/>
      <path fill="#5cfce0" d="M35 20 42 11 52 17 43 20Z"/>
      <path fill="#fff4c9" d="M22 27 35 40 31 43 19 31Z"/>
      ${glint(46, 14, 6)}`,
    bag: `
      <path fill="none" stroke="#dfa259" stroke-width="5" d="M21 19V12Q21 5 28 5H36Q43 5 43 12V19"/>
      <path fill="#614354" stroke="#efbc7c" stroke-width="2" d="M11 24H53L57 49 50 57H14L7 49Z"/>
      <path fill="#ad6035" d="M13 29H48L50 49 44 54H14L10 48Z"/>
      <path fill="#224959" stroke="#82d8d1" stroke-width="1.7" d="M16 29H48L50 52H15Z"/>
      <path fill="#36727e" d="M17 36 35 42 23 51H16Z"/>
      <path fill="#b66c43" stroke="#ffcf86" stroke-width="2" d="M9 29 12 17Q14 13 21 13H43Q50 13 52 17L55 29 32 40Z"/>
      <path fill="#da9350" d="M10 28 14 17 20 14H42L31 31 24 34Z"/>
      <path fill="#fdd790" d="M13 22Q14 14 22 14H39L18 17Z M10 27 32 35 54 27V30L32 39 10 30Z"/>
      <path fill="#5f3840" d="M27 15H37V43L32 49 27 43Z"/>
      <path fill="#ffd679" d="M32 21 44 34 32 46 20 34Z"/>
      <path fill="#117789" d="M32 24 40 34 32 42 24 34Z"/>
      <path fill="#7effe2" d="M32 24V35L24 34Z"/>
      ${glint(32, 34, 6)}`
  };

  const weapons = new Set('sword rapier lightblade claymore axe shield dagger spear bow gauntlet staff chain orb hammer crossbow focus'.split(' '));
  const slots = new Set(['helmet','chest','legs']);
  const materials = new Set(['plate','leather','cloth']);
  const supplies = new Set('potion mana herb food scroll key bag crystal gem gem-white gem-crimson gem-violet bandage coins lantern journal'.split(' '));
  const substitutes = {mana:'potion',bandage:'herb',journal:'scroll'};

  function frame(content, patina='') {
    const style = patina ? ` style="--inv-patina:${patina}"` : '';
    return `<svg class="np-inv-art" aria-hidden="true" focusable="false" width="48" height="48" viewBox="0 0 64 64" stroke-linejoin="round"${style}>${content}</svg>`;
  }

  function painted(file, fallback, patina) {
    return frame(`<image href="./assets/images/inventaire/${file}.webp" width="64" height="64" preserveAspectRatio="xMidYMid meet" data-inv-fallback="${fallback}"/>`,patina);
  }

  function gear(slot,item) {
    const kind = item?.kind;
    if (slot==='weapon' && weapons.has(kind)) {
      return painted('armes/'+kind,slot,window.NPMannequinWeapons.tint(kind,item.tone));
    }
    if (slots.has(slot) && materials.has(kind)) {
      return painted(slot+'-'+kind,slot,window.NPMannequin.tint(kind,item.tone));
    }
    return '';
  }

  function svg(kind) {
    if (slots.has(kind)) return painted(kind+'-plate',kind);
    if (kind==='weapon') return painted('armes/sword',kind);
    const key = supplies.has(kind) ? kind : 'bag';
    return painted('sac/'+key,substitutes[key] || key);
  }

  document.addEventListener('error', event => {
    const image = event.target;
    if (!image?.matches?.('svg.np-inv-art > image[data-inv-fallback]')) return;
    const key = image.dataset.invFallback;
    image.parentNode.innerHTML = Object.hasOwn(illustrations,key) ? illustrations[key] : illustrations.bag;
  },true);

  window.NPInventoryArt = Object.freeze({svg,gear});
})();
