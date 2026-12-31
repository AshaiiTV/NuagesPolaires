'use strict';
// Les liens du portail et les écrans de consentement utilisent exactement les
// textes lus pendant l’inscription. Les deux pages sont lisibles sans JavaScript.
const content = require('../assets/js/rules');
function publicDocuments() {
  const chapters = content('hrp-content').split('<div class="rsec">').slice(1).map((text,index) => {
    const match = /<h2>(.*?)<\/h2>/.exec(text);
    const html = text.replace(match[0],'').replace(/<\/div>$/,'');
    return {title:match[1],id:'partie-'+(index+1),html:html.replace(/ style="[^"]*"/g,'')};
  });
  const privacy = chapters.pop();
  if (privacy.title !== 'Politique de confidentialité' || !chapters.length) throw Error('Vérifier le sommaire du règlement');
  privacy.html = privacy.html.replace(/<\/div>$/,'');
  const nav = '<nav><a href="/">← Accueil</a><a href="/reglement/">Règlement</a><a href="/confidentialite/">Confidentialité</a></nav>';
  const page = (title,article) => `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Nuages Polaires</title><link rel="stylesheet" href="/assets/css/public-documents.css"></head>
<body><main>${nav}<h1>${title}</h1>${article}<a class="top" href="#top">Haut de page ↑</a></main></body></html>`;
  const summary = '<details open><summary>Sommaire</summary><ol>' + chapters.map(c=>`<li><a href="#${c.id}">${c.title}</a></li>`).join('') + '</ol></details>';
  const rules = chapters.map(c=>`<section id="${c.id}"><h2>${c.title}</h2>${c.html}</section>`).join('');
  return {
    reglement:page('Règlement',summary+rules),
    confidentialite:page(privacy.title,privacy.html)
  };
}
module.exports=publicDocuments;
