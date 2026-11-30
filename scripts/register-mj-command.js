'use strict';

const { registerGuildCommand } = require('../netlify/functions/_shared/mj-discord');

registerGuildCommand().then(() => {
  console.log('La commande /mj est enregistrée sur le serveur Discord configuré.');
}).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
