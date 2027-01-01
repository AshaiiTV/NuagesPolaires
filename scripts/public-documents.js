'use strict';
// Documents accessibles hors connexion et sans JavaScript. Le texte est aussi
// utilisé par le lecteur de règlement dans le Compagnon.
const content = require('../assets/js/rules');

function publicDocuments() {
  const chapters = content('hrp-content').replace(/<\/div>$/, '').split('<div class="rsec">').slice(1);
  if (chapters.length !== 8 || !chapters[6].includes(content.legal()) || !chapters[7].includes(content.privacy())) {
    throw Error('Vérifier le sommaire du règlement et les notices');
  }
  const rules = chapters.slice(0, 6).map((text,index) => {
    const match = /<h2>(.*?)<\/h2>/.exec(text);
    const html = text.replace(match[0], '').replace(/<\/div>$/, '').replace(/ style="[^"]*"/g, '');
    return {title:match[1],id:'partie-'+(index+1),html};
  });
  const links = {
    reglement:'Règlement', 'mentions-legales':'Mentions légales',
    confidentialite:'Confidentialité', cookies:'Cookies'
  };
  function page(route, title, article) {
    const navigation = Object.entries(links).map(([name,label]) =>
      `<a href="/${name}/"${name === route ? ' aria-current="page"' : ''}>${label}</a>`
    ).join('');
    return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Nuages Polaires</title><link rel="icon" href="/assets/favicon.svg">
<link rel="stylesheet" href="/assets/css/public-documents.css"></head>
<body id="top"><main>
<a class="brand" href="/"><img src="/assets/favicon.svg" width="38" height="38" alt="">Nuages Polaires</a>
<nav aria-label="Documents du Compagnon">${navigation}<a href="/mentions-legales/#contact">Contact</a></nav>
<h1>${title}</h1>
${article}
<footer><a href="#top">Haut de page ↑</a><a href="/">Retour au Compagnon</a></footer>
</main></body></html>`;
  }
  function section(c) {
    return `<section id="${c.id}"><h2>${c.title}</h2>${c.html}</section>`;
  }
  function summary(list) {
    return '<details open><summary>Sommaire</summary><ol>' +
      list.map(c=>`<li><a href="#${c.id}">${c.title}</a></li>`).join('') + '</ol></details>';
  }
  function notice(text, ids) {
    const [intro,...parts] = text.split('<h3>');
    if (parts.length !== ids.length) throw Error('Vérifier les ancres de la notice');
    const sections = parts.map((part,index)=>{
      const [title,html] = part.split('</h3>');
      return {id:ids[index],title,html};
    });
    return intro + (sections.length > 4 ? summary(sections) : '') + sections.map(section).join('');
  }
  // Conserver les liens directs historiques des chapitres légaux.
  const legacy = '<p id="partie-7"><a href="/mentions-legales/">Consulter les mentions légales</a></p>' +
    '<p id="partie-8"><a href="/confidentialite/">Consulter la politique de confidentialité</a></p>';
  return {
    reglement:page('reglement', 'Règlement', summary(rules)+rules.map(section).join('')+legacy),
    'mentions-legales':page('mentions-legales', 'Mentions légales',
      notice(content.legal(), ['editeur','contact','hebergement','contributions'])),
    confidentialite:page('confidentialite', 'Politique de confidentialité',
      notice(content.privacy(), ['contact','compte','discord','utilisations','destinataires','conservation','droits'])),
    cookies:page('cookies', 'Cookies et stockage local',
      notice(content.cookies(), ['connexion','preferences','effacer']))
  };
}
module.exports=publicDocuments;
