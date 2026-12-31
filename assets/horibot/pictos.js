'use strict';
// Dessins fixes. Aucun contenu du message ne passe par le registre des icônes.
window.horiIcon = (() => {
  const paths = {
    folder:'M2 7V5a1 1 0 0 1 1-1h6l2 3h10q1 0 1 2l-1 10q0 1-2 1H4q-2 0-2-2ZM2 10h19',
    discord:'M8 5a14 14 0 0 0-4 1Q1 11 1.5 17q2 2 6 3l1-2M16 5a14 14 0 0 1 4 1q3 5 2.5 11-2 2-6 3l-1-2M5.5 16q6.5 4 13 0M6 7q6-2 12 0M8 11a1.2 1.6 0 1 0 .1 0M16 11a1.2 1.6 0 1 0 .1 0',
    pen:'m14 5 5 5M3 21l5-1L21 7q1-1 0-2l-2-2q-1-1-2 0L4 16ZM13 21h8',
    reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
    bold:'M6 4h7a4 4 0 0 1 0 8H7h7a4 4 0 0 1 0 8H6ZM7 4v16',
    italic:'M10 4h9M5 20h9M14.5 4l-5 16',
    underline:'M6 4v7a6 6 0 0 0 12 0V4M4 21h16',
    strike:'M18 7c-1-4-10-5-11.5 0Q6 9 8 10M4 12h16M16 14c5 6-7 9-10 3',
    link:'m9 15 6-6m-4-2 2-3a5 5 0 0 1 7 7l-3 2M7 11l-3 2a5 5 0 0 0 7 7l2-3',
    quote:'M10 6H4v7h5q0 4-5 6 6 0 6-7ZM21 6h-6v7h5q0 4-5 6 6 0 6-7Z',
    code:'m7 7-5 5 5 5m10-10 5 5-5 5m-3-13-4 16',
    palette:'M12 2a10 10 0 1 0 0 20c5 0-2-6 4-6q6 0 6-5a10 9 0 0 0-10-9ZM6.5 11h.5M9 7h.5M14 6.5h.5M17.5 10h.5',
    plus:'M5 12h14M12 5v14',close:'M5 5l14 14M19 5 5 19',check:'m5 12 5 5L20 6',
    none:'M2 12a10 10 0 1 1 20 0 10 10 0 0 1-20 0m3-7 14 14',
    eye:'M2 12q10-16 20 0-10 16-20 0Zm7 0a3 3 0 1 0 6 0 3 3 0 0 0-6 0',
    monitor:'M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v4m-4 0h8',
    phone:'M7 4q0-2 2-2h6q2 0 2 2v16q0 2-2 2H9q-2 0-2-2ZM11 19h2',
    hash:'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17',
    copy:'M10 9h9q2 0 2 2v8q0 2-2 2h-9q-2 0-2-2v-8q0-2 2-2ZM5 16q-2 0-2-2V5q0-2 2-2h9q2 0 2 2v1',
    download:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',
    send:'m3 9 18-6-6 18-4-8-8-4ZM11 13 21 3',
    bell:'M19 16H5q2-3 2-7a5 5 0 1 1 10 0q0 4 2 7ZM10 19q2 3 4 0M12 2v1',
    annonce:'M9 9 20 4v14L9 14H5a2.5 2.5 0 0 1 0-5ZM6 14l2 6h3l-2-6V9',
    session:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4M8 15h2m4 0h2',
    rumeur:'M3 10h12a3.5 3.5 0 1 0-3.5-3.5M2 14h16a3 3 0 1 0-3-3M4 18h5a2 2 0 1 1-2 2',
    chronique:'M12 6q-4-3-10-2v15q5-1 10 2 5-3 10-2V4q-6-1-10 2v15',
    compagnon:'M3 12a9 9 0 1 1 18 0 9 9 0 0 1-18 0Zm4 5 3-7 7-3-3 7Z',
    pause:'M15 5a6 6 0 0 0-7 7l-5 5a2.5 2.5 0 1 0 4 4l6-6a6 6 0 0 0 7-7l-4 4-4-3Z',
    libre:'M12 2q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10ZM19 2v5m-2.5-2.5h5'
  };
  function icon(name, parent = document.createElement('i')) {
    parent.dataset.icon = name;
    parent.setAttribute('aria-hidden', 'true');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    const item = document.createElementNS(ns,'path');
    item.setAttribute('d',paths[name]);
    for (const [key,val] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
      'stroke-linecap':'round','stroke-linejoin':'round','stroke-width':name === 'bold' ? 2.3 : 1.75})) svg.setAttribute(key,val);
    svg.append(item);
    parent.replaceChildren(svg);
    return parent;
  }
  document.querySelectorAll('i[data-icon]').forEach(i => icon(i.dataset.icon, i));
  return icon;
})();
