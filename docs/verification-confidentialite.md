# Nuages Polaires · Vérifications avant publication

La version locale ajoute deux pages publiques et révise les notices du Compagnon. Le contrôle porte sur les écrans et le code du projet. Il ne valide ni les contrats ni les démarches déjà faites auprès des prestataires.

## Décisions à prendre

1. **Éditeur particulier.** Le nom et le courriel fournis pour le public figurent dans les notices. Le domicile et le téléphone restent privés. Vérifier par le support authentifié de Netlify si l’hébergeur a reçu tous les éléments d’identification et comment les compléter en privé. Conserver la confirmation hors du dépôt. Le régime réservé à l’anonymat des éditeurs non professionnels doit être vérifié, notamment si l’on conserve le nom public tout en omettant les autres coordonnées. [LCEN, article 1-1, I et II](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000049568614/2026-04-25)
2. **Hébergement.** Contrôler dans le contrat le téléphone actuel de Netlify et la personne morale assurant réellement le stockage PostgreSQL. L’adresse indiquée pour Neon est celle du groupe Databricks. Relever les régions, les accès du support, les éventuels sous-traitants, les délais de sauvegarde et les garanties de transfert pour chaque service réellement activé. [Netlify](https://www.netlify.com/legal/terms-of-use/) · [Numéro déclaré à la SEC](https://www.sec.gov/Archives/edgar/data/1672598/000167259821000003/xslFormDX01/primary_doc.xml) · [Neon](https://neon.com/platform-terms) · [CNIL, transferts](https://www.cnil.fr/fr/adequation-des-etats-unis-les-premieres-questions-reponses)
3. **Suivi du jeu.** Justifier dans le registre ce qui est indispensable au service demandé. Documenter séparément l’intérêt poursuivi, la nécessité et l’équilibre avec les droits des joueurs pour chaque usage complémentaire, notamment les scènes contenant des joueurs sans compte et le recours à l’IA. Prévoir une voie d’opposition et une relecture humaine. Si le service accueille des mineurs, tenir compte de leurs attentes et examiner le niveau de risque du suivi. [CNIL, contrat](https://www.cnil.fr/fr/les-bases-legales/contrat) · [CNIL, intérêt légitime](https://www.cnil.fr/fr/les-bases-legales/interet-legitime)
4. **Conservation.** Définir et appliquer des durées justifiables pour les comptes inactifs, les dossiers, les liens Discord, les archives, les journaux, les copies de sauvegarde et les fragments vidéo incomplets. Les plafonds en nombre de lignes et les délais de validité d’un envoi ne donnent aucune date certaine d’effacement. Désigner qui revoit chaque ensemble et à quelle échéance. Tester d’abord sur des données fictives. [CNIL, durées](https://www.cnil.fr/fr/cnil-direct/question/dois-je-fixer-une-duree-de-conservation-des-donnees-dans-mon-fichier)
5. **Avant de suivre un salon.** Informer aussi les participants qui ne passent pas par le site. Prévoir l’avis dans le salon concerné, l’accueil Discord et avant la liaison d’un personnage. Vérifier que les joueurs savent distinguer un lieu suivi d’un espace HRP. [CNIL, articles 12 à 14 du RGPD](https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre3)

## Demande au support de l’hébergeur

Utiliser la [rubrique d’assistance de Netlify](https://docs.netlify.com/manage/support/overview/) depuis le compte du site. Choisir un échange privé. Ne jamais déposer de pièce d’identité ou de coordonnées personnelles dans un forum public. Ce brouillon n’a pas été envoyé.

> Bonjour, j’édite à titre personnel et non professionnel le site nuages-polaires.netlify.app. Pouvez-vous m’indiquer comment vérifier que Netlify détient mes éléments d’identification en tant qu’éditeur au sens de l’article 1-1 de la loi française du 21 juin 2004, et comment les compléter par un moyen sécurisé si nécessaire ? Pourriez-vous également confirmer les coordonnées publiques de l’hébergeur à indiquer dans les mentions légales et les prestataires de stockage associés au projet ? Merci.

## Message proposé pour les salons concernés

À adapter selon l’activation réelle de l’IA et à diffuser seulement lorsque les liens sont en ligne. Aucun message n’a été envoyé.

> **Ce salon RP est suivi par le bot NP.** Il relève régulièrement les nouveaux messages. Une fois ton personnage lié, tes actions peuvent mettre à jour ta fiche et ton dossier de jeu. NP utilise l’IA pour analyser le RP et arbitrer les actions déclarées. Tes choix et tes paroles t’appartiennent. En mode autonome, NP peut répondre dans ce salon et appliquer les gains, l’équipement et les points d’expérience sans relecture de l’équipe. Identifie les échanges hors rôle et contacte l’équipe si une correction est nécessaire.
>
> Si l’assistance par IA est activée, des extraits de scène peuvent être envoyés à OpenAI. Une scène préparée par un MJ peut aussi inclure les messages de joueurs sans fiche liée. Évite les informations personnelles. Pour demander une vérification humaine, une correction, un retrait ou t’opposer au suivi, consulte [les explications du Compagnon](https://nuages-polaires.netlify.app/confidentialite/#discord) ou [contacte l’éditeur](https://nuages-polaires.netlify.app/mentions-legales/#contact).

## En cas de demande d’un joueur

- Noter la date de réception et le périmètre. Vérifier l’identité de façon proportionnée en cas de doute. Éviter les documents d’identité par défaut et les conversations publiques.
- Rechercher séparément compte, fiche, associations de connexion, liaison au bot, messages, dossiers RP, souvenirs, brouillons, journaux, archives, fichiers, sauvegardes et copies éventuelles chez les prestataires. Protéger les données des autres joueurs.
- Examiner chaque élément au regard du droit invoqué, documenter la décision et la bonne exécution. Pour les sauvegardes, prévoir aussi la conduite à tenir en cas de restauration.
- Répondre sous un mois. Si la complexité ou le nombre de demandes le justifie, expliquer la prolongation de deux mois maximum durant le premier mois. Indiquer les motifs et voies de recours en cas de refus. [CNIL, droits des personnes](https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre3)

## Vérification technique

Les textes proviennent de `assets/js/rules.js`. Les pages sans JavaScript sont générées par `scripts/public-documents.js`. Tester avec `npm run build` et `node scripts/test-legal-footer-browser.js` sous Chromium et avec la variable `NP_BROWSER=webkit`. Après tout déploiement autorisé, contrôler de nouveau les requêtes sortantes, les cookies et les quatre pages publiques depuis une session vierge. Si un nouvel outil non essentiel est installé, vérifier le besoin de consentement avant tout dépôt ou lecture. [CNIL, traceurs](https://www.cnil.fr/fr/cookies-et-autres-traceurs/que-dit-la-loi)
