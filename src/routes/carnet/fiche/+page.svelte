<script lang="ts">
	import { SvelteDate, SvelteURLSearchParams } from 'svelte/reactivity';
	import { chemin } from '$lib/ui/adresse';
	// Ma fiche (03-vision §5.4) : le dossier du personnage, consulté pendant le RP, jamais un tableau
	// de bord. Le sommaire du dossier donne accès aux ressources, à l’équipement, aux traces
	// du journal et au Serment. Le joueur n'écrit que son portrait,
	// ses consommations et le sort de ses déclarations ; tout le reste porte un tampon.
	import type { SubmitFunction } from '@sveltejs/kit';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Page from '$lib/ui/Page.svelte';
	import Chapitre from './ChapitreFiche.svelte';
	import Bouton from '$lib/ui/Bouton.svelte';
	import Champ from '$lib/ui/Champ.svelte';
	import Encre from '$lib/ui/Encre.svelte';
	import NoteDeMarge from '$lib/ui/NoteDeMarge.svelte';
	import Losange from '$lib/ui/Losange.svelte';
	import Vide from '$lib/ui/Vide.svelte';
	import { texteConsequence } from '$lib/ui/table/texte';
	import Portrait from '$lib/ui/Portrait.svelte';
	import Consequence from '$lib/ui/Consequence.svelte';
	import Rature from '$lib/ui/Rature.svelte';
	import { creerEcriture } from '$lib/ui/ecriture.svelte';
	import { dateCourte, heure, joursCalendaires } from '$lib/ui/dates';
	import { palierAtteint, palierSuivant } from '$lib/ui/scene/paliers';
	import { signaturePersonnelle, signature as signatureTampon } from '$lib/ui/tampons';
	import {
		EQUIPMENT_LABELS,
		EQUIPMENT_SLOTS,
		ITEM_CATEGORIES,
		RESOURCES
	} from '$lib/schemas/characters';
	import type {
		ConsequenceFilter,
		ConsequenceView,
		ItemView,
		ResourceKey
	} from '$lib/schemas/characters';
	import type { DeclarationView } from '$lib/schemas/declarations';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const fiche = $derived(data.fiche);

	// ---- Sommaire : quatre chapitres, suivi au défilement, focus déplacé au clavier -----------------
	const CHAPITRES = [
		{ id: 'ressources', numero: '01', titre: 'Ressources' },
		{ id: 'equipement', numero: '02', titre: 'Équipement' },
		{ id: 'consequences', numero: '03', titre: 'Journal' },
		{ id: 'serment', numero: '04', titre: 'Serment' }
	] as const;
	type IdChapitre = (typeof CHAPITRES)[number]['id'];
	let courant = $state<IdChapitre>('ressources');

	/** Sur téléphone, les chapitres se replient (01 ouvert) ; sur ordinateur, tout est déplié. */
	let telephone = $state(false);
	$effect(() => {
		const requete = window.matchMedia('(max-width: 760px)');
		const maj = () => (telephone = requete.matches);
		maj();
		requete.addEventListener('change', maj);
		return () => requete.removeEventListener('change', maj);
	});
	const consequencesOuvertes = $derived(
		!!data.filtre || page.url.searchParams.has('page') || page.url.hash === '#consequences'
	);

	$effect(() => {
		void telephone;
		const cibles = CHAPITRES.map((c) => document.getElementById(c.id)).filter(
			(e): e is HTMLElement => !!e
		);
		const observateur = new IntersectionObserver(
			(entrees) => {
				for (const e of entrees) if (e.isIntersecting) courant = e.target.id as IdChapitre;
			},
			{ rootMargin: '-20% 0px -70% 0px' }
		);
		cibles.forEach((c) => observateur.observe(c));
		const suivreBas = () => {
			if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) courant = 'serment';
		};
		window.addEventListener('scroll', suivreBas, { passive: true });
		return () => {
			observateur.disconnect();
			window.removeEventListener('scroll', suivreBas);
		};
	});

	function allerA(evenement: MouseEvent, id: IdChapitre) {
		const cible = document.getElementById(id);
		if (!cible) return;
		evenement.preventDefault();
		if (cible instanceof HTMLDetailsElement) cible.open = true;
		const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		cible.scrollIntoView({ behavior: reduit ? 'auto' : 'smooth', block: 'start' });
		const focus = cible instanceof HTMLDetailsElement ? cible.querySelector('summary') : cible;
		(focus as HTMLElement | null)?.focus({ preventScroll: true });
		history.replaceState(history.state, '', `#${id}`);
		courant = id;
	}

	// ---- Relevé et synchronisation interrompue ---------------------------------------------------
	function releve(iso: string): string {
		return joursCalendaires(iso) === 0 ? heure(iso) : `${dateCourte(iso)}, ${heure(iso)}`;
	}
	let horsLigne = $state(false);
	let depuis = $state('');
	$effect(() => {
		depuis = heure(new SvelteDate());
		const maj = () => {
			horsLigne = !navigator.onLine;
			if (!horsLigne) depuis = heure(new SvelteDate());
		};
		maj();
		window.addEventListener('online', maj);
		window.addEventListener('offline', maj);
		return () => {
			window.removeEventListener('online', maj);
			window.removeEventListener('offline', maj);
		};
	});

	// ---- Écritures : une seule note de marge à la fois ------------------------------------------
	const ecriture = creerEcriture();
	let cible = $state('');
	/** Après un conflit, la fiche se relit ; la saisie reste dans son champ. */
	function ecrire(qui: string, verbe: string, apres?: () => void): SubmitFunction {
		const soumettre = ecriture.enhance({ verbe, apres });
		return async (entree) => {
			cible = qui;
			const suite = await soumettre(entree);
			if (!suite) return;
			return async (sortie) => {
				await suite(sortie);
				if (sortie.result.type === 'failure' && sortie.result.status === 409) await invalidateAll();
			};
		};
	}
	$effect(() => {
		if (ecriture.note?.ton !== 'fait') return;
		const t = setTimeout(() => ecriture.effacer(), 3000);
		return () => clearTimeout(t);
	});
	const noteDe = (prefixe: string) =>
		cible.startsWith(prefixe) && ecriture.note ? ecriture.note : null;

	// ---- Portrait ------------------------------------------------------------------------------
	let portraitOuvert = $state(false);
	let portraitLien = $derived(
		data.fiche?.portraitUrl.startsWith('data:') ? '' : (data.fiche?.portraitUrl ?? '')
	);

	// ---- Ressources et déclarations -------------------------------------------------------------
	const NOMS: Record<ResourceKey, string> = {
		pv: 'Points de Vie',
		ep: 'Énergie Physique',
		em: 'Énergie Magique'
	};
	const part = (cur: number, max: number) =>
		max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
	const signe = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

	let maintenant = $state(Date.now());
	$effect(() => {
		const ouvertes = data.declarations.some((d) => Date.parse(d.cancelUntil) > Date.now());
		if (!ouvertes) return;
		const t = setInterval(() => {
			maintenant = Date.now();
			if (!data.declarations.some((d) => Date.parse(d.cancelUntil) > Date.now())) clearInterval(t);
		}, 1000);
		return () => clearInterval(t);
	});
	const restant = (d: DeclarationView) =>
		Math.ceil((Date.parse(d.cancelUntil) - maintenant) / 1000);
	const declarationsDe = (r: ResourceKey) => data.declarations.filter((d) => d.resource === r);

	// ---- Inventaire ----------------------------------------------------------------------------
	const groupes = $derived.by(() => {
		if (!fiche) return [];
		const ordre: string[] = [...ITEM_CATEGORIES];
		for (const i of fiche.items) if (!ordre.includes(i.category)) ordre.push(i.category);
		return ordre
			.map((categorie) => ({
				categorie,
				objets: fiche.items.filter((i) => i.category === categorie)
			}))
			.filter((g) => g.objets.length > 0);
	});
	let objetOuvert = $state<string | null>(null);
	let contexte = $state('');

	const declarable = (i: ItemView) => i.category === 'Consommable';

	// ---- Conséquences --------------------------------------------------------------------------
	const FILTRES: { cle: ConsequenceFilter | null; libelle: string }[] = [
		{ cle: null, libelle: 'Tous' },
		{ cle: 'xp', libelle: 'XP' },
		{ cle: 'gemme', libelle: 'Gemmes' },
		{ cle: 'combat', libelle: 'Combats' },
		{ cle: 'item', libelle: 'Objets' },
		{ cle: 'status', libelle: 'Statuts' },
		{ cle: 'serment', libelle: 'Serment' }
	];
	function lienFiltre(cle: ConsequenceFilter | null, numero = 1): string {
		const p = new SvelteURLSearchParams();
		if (cle) p.set('filtre', cle);
		if (numero > 1) p.set('page', String(numero));
		const q = p.toString();
		return `/carnet/fiche${q ? `?${q}` : ''}#consequences`;
	}
	let voirRatures = $state(false);
	const lignes = $derived((data.consequences?.rows ?? []).filter((c) => voirRatures || !c.struck));
	const raturees = $derived((data.consequences?.rows ?? []).filter((c) => c.struck).length > 0);
	const CHAMPS: Record<string, string> = {
		pv: 'PV',
		ep: 'EP',
		em: 'EM',
		xp: 'XP',
		level: 'niveau',
		qty: 'quantité'
	};
	function tampon(c: ConsequenceView): string | null {
		return c.stamp ? signatureTampon(c.stamp.role, c.stamp.name, c.at) : null;
	}
	function signature(c: ConsequenceView): string | null {
		if (c.stamp) return null;
		if (c.signature === 'toi') return signaturePersonnelle('toi', c.at);
		if (c.signature === 'regles') return `règles · ${dateCourte(c.at)}`;
		return dateCourte(c.at);
	}
	/** Une correction (rature d’une conséquence précédente) se lit « ~~120~~ 150 » ; sinon le texte dit déjà le changement. */
	const avecRature = (c: ConsequenceView) =>
		!!c.replacesId && c.oldValue !== null && c.newValue !== null && c.oldValue !== c.newValue;
</script>

<svelte:head><title>{fiche ? `${fiche.name} — Ma fiche` : 'Ma fiche'}</title></svelte:head>

{#snippet filtres(classe: string)}
	<nav class="filtres {classe}" aria-label="Filtrer les conséquences">
		<ul>
			{#each FILTRES as f (f.libelle)}
				<li>
					<a
						href={chemin(lienFiltre(f.cle))}
						aria-current={data.filtre === f.cle ? 'true' : undefined}
						data-sveltekit-noscroll>{f.libelle}</a
					>
				</li>
			{/each}
		</ul>
	</nav>
{/snippet}

{#snippet ligneReleve()}
	{#if fiche}
		<p class="releve chiffres" class:retard={horsLigne} role={horsLigne ? 'status' : undefined}>
			relevé {releve(fiche.releveAt)}{#if horsLigne}
				· le carnet n’a pas pu se mettre à jour depuis {depuis}{/if}
		</p>
	{/if}
{/snippet}

{#if fiche}
	<article class="dossier">
		<header class="identite">
			<a class="retour" href={chemin('/carnet')} aria-label="Fermer la fiche et revenir au carnet"
				>×</a
			>
			<button
				class="cadre-portrait"
				type="button"
				aria-label={portraitOuvert ? 'Garder ce portrait' : 'Changer de portrait'}
				aria-expanded={portraitOuvert}
				aria-controls="portrait-form"
				onclick={() => (portraitOuvert = !portraitOuvert)}
			>
				{#key fiche.portraitUrl}<Portrait
						nom={fiche.name}
						src={fiche.portraitUrl || null}
						taille={telephone ? 76 : 120}
					/>{/key}
				<span class="modifier" aria-hidden="true">Modifier</span>
			</button>
			<div class="qui">
				<p class="kicker">Le Compagnon <span aria-hidden="true">/</span> Dossier de personnage</p>
				<h1>{fiche.name}</h1>
				<p class="serment">{fiche.oath.name}</p>
				{#if fiche.oath.weapon}<p class="arme">{fiche.oath.weapon}</p>{/if}
				{#if fiche.branch}<p class="branche">Branche · {fiche.branch}</p>{/if}
			</div>
			{#if portraitOuvert}
				<form
					novalidate
					id="portrait-form"
					class="portrait-form"
					method="POST"
					action="?/portrait"
					use:enhance={ecrire('portrait', 'Noté', () => (portraitOuvert = false))}
				>
					<input type="hidden" name="expectedRevision" value={fiche.revision} />
					<Champ
						libelle="Lien de l’image"
						name="url"
						type="url"
						inputmode="url"
						bind:value={portraitLien}
						placeholder="https://…"
						aide="Une image carrée en lien http(s). Laisse vide pour retrouver l’initiale de ton personnage."
					/>
					<div class="gestes">
						<Bouton variante="ruban" type="submit"
							><Encre etat={cible === 'portrait' ? ecriture.etat : 'prise'}>Noter</Encre></Bouton
						>
					</div>
				</form>
			{/if}
			{#if noteDe('portrait')}
				<div class="note-identite">
					<NoteDeMarge ton={noteDe('portrait')!.ton}>{noteDe('portrait')!.texte}</NoteDeMarge>
				</div>
			{/if}
		</header>
		<nav class="sommaire" aria-label="Chapitres de la fiche">
			{#each CHAPITRES as c (c.id)}
				<a
					href="#{c.id}"
					aria-current={courant === c.id ? 'location' : undefined}
					onclick={(e) => allerA(e, c.id)}
				>
					<span class="num">{c.numero}</span>{c.titre}
				</a>
			{/each}
		</nav>

		{#key telephone}
			<!-- 01 Ressources -->
			<Chapitre
				numero="01"
				titre="Ressources"
				voix="Les forces du moment."
				description="Ressources, progression et état du personnage."
				id="ressources"
				repliable={telephone}
				ouvert
			>
				<div class="cartes">
					<section class="carte">
						<h3>Statistiques</h3>
						<ul class="ressources">
							{#each RESOURCES as r (r)}
								{@const v = fiche[r]}
								<li class="ressource {r}">
									<p class="r-titre">{NOMS[r]}</p>
									<p class="r-valeur chiffres">
										<span class="cur">{v.cur}</span><span class="max"> / {v.max}</span>
									</p>
									<span class="trait r-trait" aria-hidden="true"
										><span
											class="encre-r"
											class:bas={r === 'pv' && part(v.cur, v.max) < 32}
											style:width="{part(v.cur, v.max)}%"
										></span></span
									>
									{#if declarationsDe(r).length}
										<ul class="declarations">
											{#each declarationsDe(r) as d (d.id)}
												<li>
													<span class="decl-texte chiffres"
														>{signe(d.delta)}
														{d.resource.toUpperCase()} ({d.word}) · {heure(d.at)} · attend un MJ</span
													>
													{#if restant(d) > 0}
														<form
															method="POST"
															action="?/annuler"
															use:enhance={ecrire(`decl:${d.id}`, 'Annulé')}
														>
															<input type="hidden" name="id" value={d.id} />
															<button class="lien-discret" type="submit"
																>Annuler · <span class="chiffres">{restant(d)}</span> s</button
															>
														</form>
													{:else}
														<form
															method="POST"
															action="?/rayer"
															use:enhance={ecrire(`decl:${d.id}`, 'Rayé')}
														>
															<input type="hidden" name="id" value={d.id} />
															<button class="lien-discret" type="submit">Rayer</button>
														</form>
													{/if}
												</li>
												{#if cible === `decl:${d.id}` && ecriture.note}
													<li class="note-ligne">
														<NoteDeMarge ton={ecriture.note.ton}>{ecriture.note.texte}</NoteDeMarge>
													</li>
												{/if}
											{/each}
										</ul>
									{/if}
								</li>
							{/each}
						</ul>
					</section>
					<section class="carte progression">
						<h3>Progression</h3>
						<p class="ligne"><span>Niveau</span><strong>Niveau {fiche.level}</strong></p>
						<p class="ligne">
							<span>Expérience</span><strong
								>{#if fiche.xpMax > 0}{fiche.xp} / {fiche.xpMax} XP{:else}{fiche.xp} XP{/if}</strong
							>
						</p>
						<span class="trait" aria-hidden="true"
							><span class="encre-xp" style:width="{part(fiche.xp, fiche.xpMax)}%"></span></span
						>
						<p class="progression-note">
							Un seul niveau fait progresser tes statistiques et les capacités de ton serment.
						</p>
					</section>
					<section class="carte statuts">
						<h3>Statuts</h3>
						{#if fiche.statuses.length}
							<ul class="sens-liste">
								{#each fiche.statuses as s (s.id)}
									<li title={s.note || undefined}>
										<Losange
											couleur={s.color}
											libelle={s.label}
											detail={s.turns ? `${s.turns} t.` : undefined}
										/>
									</li>
								{/each}
							</ul>
						{:else}
							<p class="rien">Aucun statut en cours.</p>
						{/if}
					</section>
					<section class="carte gemmes">
						<h3>Gemmes de sang</h3>
						{#if fiche.gems.length}
							<ul class="sens-liste">
								{#each fiche.gems as g (g.kind)}
									<li><Losange couleur={g.color} libelle={g.label} detail={`×${g.qty}`} /></li>
								{/each}
							</ul>
						{:else}
							<p class="rien">Aucune gemme.</p>
						{/if}
					</section>
				</div>
			</Chapitre>

			<!-- 02 Équipement et inventaire -->
			<Chapitre
				numero="02"
				titre="Équipement et inventaire"
				voix="Ce que tu emportes."
				description="Équipement, objets et traces de leurs usages."
				id="equipement"
				repliable={telephone}
				ouvert={!telephone}
			>
				<dl class="emplacements">
					{#each EQUIPMENT_SLOTS as slot (slot)}
						<div class="emplacement">
							<dt>{EQUIPMENT_LABELS[slot]}</dt>
							<dd class:vide-slot={!fiche.equipment[slot]}>{fiche.equipment[slot] || 'rien'}</dd>
						</div>
					{/each}
				</dl>

				{#if noteDe('objet:')}
					<NoteDeMarge ton={noteDe('objet:')!.ton}>{noteDe('objet:')!.texte}</NoteDeMarge>
				{/if}
				{#if groupes.length}
					<div class="inventaire">
						{#each groupes as g (g.categorie)}
							<section class="categorie" aria-label={g.categorie}>
								<p class="repere">{g.categorie}</p>
								<ul>
									{#each g.objets as i (i.id)}
										<li class="objet">
											<div class="objet-ligne">
												<p class="objet-nom">{i.name} <span class="qte chiffres">×{i.qty}</span></p>
												{#if declarable(i) && objetOuvert !== i.id}
													<button
														class="lien-discret"
														type="button"
														onclick={() => {
															objetOuvert = i.id;
															contexte = '';
														}}>Déclarer</button
													>
												{/if}
											</div>
											{#if i.description}<p class="objet-desc">{i.description}</p>{/if}
											{#if objetOuvert === i.id}
												<form
													class="consommer"
													method="POST"
													action="?/consommer"
													use:enhance={ecrire(`objet:${i.id}`, 'Noté', () => (objetOuvert = null))}
												>
													<input type="hidden" name="itemId" value={i.id} />
													<input type="hidden" name="expectedRevision" value={fiche.revision} />
													<p class="question">Tu déclares avoir utilisé « {i.name} » ?</p>
													<Champ
														libelle="Contexte (facultatif)"
														name="note"
														bind:value={contexte}
														maxlength={2000}
														placeholder="Après la chute dans le ravin…"
														id="contexte-{i.id}"
													/>
													<div class="gestes">
														<Bouton variante="ruban" type="submit"
															><Encre etat={cible === `objet:${i.id}` ? ecriture.etat : 'prise'}
																>Oui, je le note.</Encre
															></Bouton
														>
														<button
															class="lien-discret"
															type="button"
															onclick={() => (objetOuvert = null)}>Laisser</button
														>
													</div>
												</form>
											{/if}
										</li>
									{/each}
								</ul>
							</section>
						{/each}
					</div>
				{:else}
					<Vide>Rien dans les poches.</Vide>
				{/if}
			</Chapitre>

			<!-- 03 Journal et conséquences -->
			<Chapitre
				numero="03"
				titre="Conséquences"
				voix="Les traces du voyage."
				description="Journal de ton personnage et conséquences de ses actions."
				id="consequences"
				repliable={telephone}
				ouvert={!telephone || consequencesOuvertes}
			>
				<div class="gestes">
					<Bouton variante="trait" href="/carnet/journal">Ouvrir mon journal</Bouton>
					<Bouton variante="texte" href="/carnet/journal?voix=recits" fleche="→"
						>Lire mes récits</Bouton
					>
				</div>
				{@render filtres('en-corps')}
				{#if raturees || voirRatures}
					<div class="ratures-bascule">
						<button
							class="lien-discret"
							type="button"
							aria-pressed={voirRatures}
							onclick={() => (voirRatures = !voirRatures)}
						>
							{voirRatures ? 'Cacher les ratures' : 'Voir les ratures'}
						</button>
					</div>
				{/if}
				{#if lignes.length}
					<ul class="consequences">
						{#each lignes as c (c.id)}
							<Consequence
								cle={c.id}
								tampon={tampon(c)}
								signature={signature(c)}
								motif={c.motif || null}
								rayee={c.struck}
							>
								{texteConsequence(c.text)}{#if avecRature(c)}<span class="valeurs"
										>{c.field ? `${CHAMPS[c.field] ?? c.field} ` : ''}<Rature
											ancien={c.oldValue ?? ''}
											nouveau={c.newValue}
										/></span
									>{/if}
							</Consequence>
						{/each}
					</ul>
				{:else}
					<Vide
						>{data.filtre
							? 'Rien d’écrit sous ce filtre pour l’instant.'
							: 'Aucune conséquence n’est encore écrite. La première portera un tampon.'}</Vide
					>
				{/if}
				{#if data.consequences && data.consequences.pages > 1}
					<nav class="tourner" aria-label="Pages des conséquences">
						{#if data.consequences.page > 1}
							<Bouton variante="texte" href={lienFiltre(data.filtre, data.consequences.page - 1)}
								>← Page précédente</Bouton
							>
						{:else}<span></span>{/if}
						<span class="folio chiffres">{data.consequences.page} / {data.consequences.pages}</span>
						{#if data.consequences.page < data.consequences.pages}
							<Bouton
								variante="texte"
								href={lienFiltre(data.filtre, data.consequences.page + 1)}
								fleche="→">Page suivante</Bouton
							>
						{:else}<span></span>{/if}
					</nav>
				{/if}
			</Chapitre>

			<!-- 04 Serment -->
			<Chapitre
				numero="04"
				titre="Serment"
				voix="Le lien qui te définit."
				description="Ton serment, ses branches et les capacités débloquées par ton niveau."
				id="serment"
				repliable={telephone}
				ouvert={!telephone}
			>
				<dl class="serment-fiche">
					<div>
						<dt>Serment</dt>
						<dd>{fiche.oath.name}</dd>
					</div>
					<div>
						<dt>Arme</dt>
						<dd>{fiche.oath.weapon || 'non notée'}</dd>
					</div>
					<div>
						<dt>Rang</dt>
						<dd>{fiche.oath.rankLabel}</dd>
					</div>
					<div>
						<dt>Lignée</dt>
						<dd>{fiche.oath.lineage ? `Évolution de ${fiche.oath.lineage}` : 'Serment premier'}</dd>
					</div>
					<div>
						<dt>Branche</dt>
						<dd>{fiche.branch ?? 'aucune'}</dd>
					</div>
				</dl>
				{#if !fiche.branch}
					<p class="rien">Aucune branche choisie. Un administrateur la note avec toi.</p>
				{:else}
					<ol class="paliers">
						{#each fiche.tiers.reached as t, n (t.level + t.name)}
							<li class="palier atteint">
								<p class="palier-tete">
									<span class="repere chiffres">{palierAtteint(n, t.level, t.stage)}</span>
									<span class="palier-nom">{t.name}</span>
									{#if t.cost}<span class="cout chiffres">{t.cost}</span>{/if}
								</p>
								{#if t.description}<p class="palier-texte">{t.description}</p>{/if}
							</li>
						{/each}
						{#each fiche.tiers.next as t, n (t.level + t.name)}
							{@const rang = fiche.tiers.reached.length + n}
							<li class="palier suivant">
								<p class="palier-tete">
									<span class="repere chiffres">{palierSuivant(rang, t.level, t.stage)}</span>
									<span class="palier-nom">{t.name}</span>
								</p>
							</li>
						{/each}
					</ol>
				{/if}
				<div class="gestes bas-chapitre">
					<Bouton variante="texte" href="/univers/serments/{fiche.oath.id}" fleche="→"
						>Voir le Serment complet</Bouton
					>
				</div>
			</Chapitre>
		{/key}

		<footer class="pied-gestes">
			{@render ligneReleve()}
			<Bouton variante="trait" href="/carnet/fiche/imprimer">Exporter cette fiche (PDF)</Bouton>
		</footer>
	</article>
{:else}
	<Page repere="NP / 03 — Ma fiche" titre="Ma" titreVoix="fiche.">
		<p class="indisponible">Ta fiche n’a pas pu s’ouvrir. Recharge la page.</p>
		<div class="gestes">
			<Bouton variante="trait" href="/carnet/fiche" data-sveltekit-reload
				>Recharger cette page</Bouton
			>
			<Bouton variante="texte" href="/carnet" fleche="→">Dernières pages</Bouton>
		</div>
	</Page>
{/if}

<style>
	.dossier {
		position: relative;
		width: 100%;
		max-width: 1248px;
		margin: 0 auto;
		color: var(--encre);
		background: var(--bureau);
		border: 1px solid var(--reglure);
		border-top: 2px solid var(--encre-humide);
		border-radius: 3px;
	}
	.identite {
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: 32px;
		align-items: center;
		min-height: 258px;
		padding: 40px 76px 40px 36px;
		background: var(--page);
		border-bottom: 1px solid var(--reglure);
	}
	.identite::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0;
		pointer-events: none;
		background:
			linear-gradient(90deg, var(--page) 25%, transparent 95%),
			url('/images/nuages-polaires-horizon.jpg') center 46% / cover;
		opacity: 0.16;
	}
	.retour {
		position: absolute;
		top: 16px;
		right: 16px;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		text-decoration: none;
		font: 400 23px/1 var(--voix);
		color: var(--encre);
		background: var(--page-2);
		border: 1px solid var(--reglure);
		border-radius: 2px;
	}
	.retour:hover {
		border-color: var(--encre-humide);
	}
	.cadre-portrait {
		position: relative;
		padding: 0;
		border: 0;
		background: none;
	}
	.cadre-portrait :global(.portrait) {
		height: 148px;
	}
	.modifier {
		position: absolute;
		inset: auto 0 0;
		padding: 6px;
		background: var(--bureau);
		color: var(--encre);
		font: var(--t-libelle);
		opacity: 0;
	}
	.cadre-portrait:hover .modifier,
	.cadre-portrait:focus-visible .modifier {
		opacity: 1;
	}
	.qui {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.kicker,
	.carte h3 {
		font: 500 12px/1.7 var(--corps);
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}
	.kicker {
		color: var(--encre-2);
	}
	.kicker span {
		color: var(--encre-humide);
		margin-inline: 6px;
	}
	.qui h1 {
		margin: 12px 0;
		font: 500 clamp(42px, 4.2vw, 64px)/1.05 var(--voix);
		letter-spacing: -0.02em;
	}
	.serment {
		color: var(--encre-humide);
		font: 400 15px/1.75 var(--corps);
	}
	.arme,
	.branche {
		margin-top: 4px;
		color: var(--encre-2);
		font: 400 13px/1.75 var(--corps);
	}
	.branche {
		color: var(--tampon);
	}
	.sommaire {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		padding-inline: 24px;
		border-bottom: 1px solid var(--reglure);
	}
	.sommaire a {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		min-height: 64px;
		color: var(--encre);
		font: var(--t-libelle);
		text-decoration: none;
		border-bottom: 2px solid transparent;
	}
	.sommaire a:hover,
	.sommaire a:focus-visible {
		border-bottom-color: var(--encre-humide);
	}
	.sommaire .num {
		color: var(--encre-humide);
		font: 500 20px/1 var(--voix);
	}
	.releve,
	.filtres a {
		font: var(--t-libelle);
		color: var(--encre-2);
	}
	.releve.retard {
		color: var(--rouille);
	}
	.pied-gestes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin: 36px 28px 0;
		padding: 24px 0;
		border-top: 1px solid var(--reglure);
	}
	.filtres {
		margin-block: 8px;
		border-bottom: 1px solid var(--reglure);
	}
	.filtres ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0 16px;
	}
	.filtres a {
		display: inline-flex;
		align-items: center;
		min-height: var(--cible);
		min-width: var(--cible);
		text-decoration: none;
	}
	.filtres a[aria-current='true'] {
		color: var(--encre);
		text-decoration: underline;
		text-underline-offset: 6px;
		text-decoration-color: var(--encre-humide);
	}
	.portrait-form {
		grid-column: 1 / -1;
		display: grid;
		gap: calc(var(--ligne) / 2);
		max-width: 52ch;
		padding-top: var(--ligne);
	}
	.note-identite {
		grid-column: 1 / -1;
	}
	.gestes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 20px;
	}
	.lien-discret {
		min-height: var(--cible);
		padding: 0;
		background: none;
		border: 0;
		font: var(--t-libelle);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre-2);
		text-decoration: underline;
		text-decoration-color: color-mix(in srgb, var(--encre-humide) 50%, transparent);
		text-underline-offset: 4px;
		cursor: pointer;
	}
	.lien-discret:hover {
		color: var(--encre);
	}
	.rien {
		font: var(--t-recit);
		font-variant-numeric: lining-nums tabular-nums;
		font-style: italic;
		color: var(--encre-2);
	}

	/* ---- 01 Ressources ---- */
	.cartes {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-template-areas: 'stats xp' 'gemmes statuts';
		gap: 20px;
	}
	.carte {
		min-width: 0;
		padding: 24px;
		background: var(--page);
		border: 1px solid var(--reglure);
		border-radius: 3px;
	}
	.carte h3 {
		padding-bottom: 13px;
		margin-bottom: 18px;
		border-bottom: 1px solid var(--reglure);
	}
	.carte h3::before {
		content: '◆';
		font-size: 0.65em;
		color: var(--encre-humide);
		vertical-align: middle;
		margin-right: 8px;
	}
	.progression {
		grid-area: xp;
	}
	.gemmes {
		grid-area: gemmes;
	}
	.statuts {
		grid-area: statuts;
	}
	.ressource {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: baseline;
		gap: 12px;
	}
	.ressource + .ressource {
		margin-top: 19px;
	}
	.r-titre,
	.ligne,
	.progression-note {
		color: var(--encre-2);
		font: 400 13px/1.7 var(--corps);
	}
	.r-valeur,
	.ligne strong {
		color: var(--encre);
		font: 500 15px/1.5 var(--corps);
		font-variant-numeric: tabular-nums;
	}
	.trait {
		display: block;
		position: relative;
		height: 5px;
		overflow: hidden;
		border-radius: 1px;
		background: var(--bureau);
	}
	.r-trait {
		grid-column: 1/-1;
	}
	.encre-xp,
	.encre-r {
		display: block;
		height: 100%;
	}
	.encre-xp {
		background: #91dbae;
	}
	.pv .encre-r {
		background: #fa8fac;
	}
	.ep .encre-r {
		background: #f4cf78;
	}
	.em .encre-r {
		background: #a5cee6;
	}
	.pv .encre-r.bas {
		background: var(--rouille);
	}
	.ligne {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}
	.ligne + .ligne {
		margin: 12px 0;
		padding-top: 12px;
		border-top: 1px solid var(--reglure);
	}
	.progression-note {
		margin-top: 18px;
	}
	.declarations {
		grid-column: 1 / -1;
		margin-top: -6px;
		padding-bottom: 6px;
	}
	.declarations li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 16px;
	}
	.decl-texte {
		font: var(--t-libelle);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre-humide);
	}
	.note-ligne {
		display: block;
	}
	.sens-liste {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 22px;
	}

	/* ---- 02 Équipement et inventaire ---- */
	.emplacements,
	.serment-fiche,
	.categorie {
		padding: 20px;
		background: var(--page);
		border: 1px solid var(--reglure);
		border-radius: 3px;
	}
	.emplacement {
		display: grid;
		grid-template-columns: 7em minmax(0, 1fr);
		gap: 0 16px;
		align-items: baseline;
		min-height: var(--ligne);
		padding: calc(var(--ligne) / 4) 0;
		border-bottom: 1px solid var(--reglure);
	}
	.emplacement dt {
		font: var(--t-repere);
		font-variant-numeric: lining-nums tabular-nums;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--encre-2);
	}
	.emplacement dd {
		font: 500 20px/28px var(--voix);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre);
	}
	.emplacement dd.vide-slot {
		font-style: italic;
		color: var(--encre-grise);
	}
	.inventaire {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--ligne) var(--gouttiere);
		padding-top: var(--ligne);
	}
	.categorie > .repere {
		padding-bottom: 6px;
		border-bottom: 1px solid var(--encre-grise);
	}
	.objet {
		border-bottom: 1px solid var(--reglure);
	}
	.objet-ligne {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: var(--cible);
	}
	.objet-nom {
		font: var(--t-liste);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.qte {
		margin-left: 6px;
		color: var(--encre-2);
	}
	.objet-desc {
		margin-top: -8px;
		padding-bottom: 8px;
		font: var(--t-libelle);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre-2);
	}
	.consommer {
		display: grid;
		gap: 8px;
		padding: 4px 0 calc(var(--ligne) / 2);
	}
	.question {
		font: italic 400 19px/28px var(--voix);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre-humide);
	}

	/* ---- 03 Serment ---- */
	.serment-fiche {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: 0 var(--gouttiere);
		padding-top: calc(var(--ligne) / 2);
	}
	.serment-fiche div {
		padding: calc(var(--ligne) / 4) 0;
		border-bottom: 1px solid var(--reglure);
	}
	@media (min-width: 761px) {
		.serment-fiche div:last-child {
			grid-column: span 2;
		}
	}
	.serment-fiche dt {
		font: var(--t-repere);
		font-variant-numeric: lining-nums tabular-nums;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--encre-2);
	}
	.serment-fiche dd {
		font: 500 20px/28px var(--voix);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre);
		overflow-wrap: anywhere;
	}
	.serment-fiche + .rien {
		padding-top: var(--ligne);
	}
	.paliers {
		padding-top: var(--ligne);
	}
	.palier {
		padding: calc(var(--ligne) / 2) 0;
		border-bottom: 1px solid var(--reglure);
	}
	.palier-tete {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 2px 16px;
	}
	.palier-nom {
		font: 500 22px/28px var(--voix);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre);
	}
	.cout {
		font: var(--t-libelle);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre-2);
	}
	.palier-texte {
		margin-top: 4px;
		font: var(--t-recit);
		font-variant-numeric: lining-nums tabular-nums;
		/* Valeurs de règle (« 10+Niv ») : chiffres alignés, lisibles d'un coup d'œil en plein RP. */
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre);
		max-width: var(--lecture);
	}
	.atteint .repere {
		color: var(--encre-humide);
	}
	.suivant .palier-nom,
	.suivant .repere {
		color: var(--encre-grise);
	}
	.bas-chapitre {
		padding-top: calc(var(--ligne) / 2);
	}

	/* ---- 04 Conséquences ---- */
	.ratures-bascule {
		display: flex;
		justify-content: flex-end;
	}
	.valeurs {
		margin-left: 10px;
		color: var(--encre-2);
	}
	.tourner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding-top: calc(var(--ligne) / 2);
	}
	.folio {
		font: var(--t-libelle);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre-grise);
	}

	/* ---- États ---- */
	.indisponible {
		padding-bottom: var(--ligne);
		font: italic 400 22px/28px var(--voix);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre);
		max-width: var(--lecture);
	}

	@media (max-width: 1100px) {
		.inventaire {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 760px) {
		.dossier {
			width: calc(100% - 24px);
		}
		.identite {
			grid-template-columns: 1fr;
			gap: 16px;
			min-height: 0;
			padding: 28px 20px;
		}
		.cadre-portrait {
			justify-self: start;
		}
		.cadre-portrait :global(.portrait) {
			height: 90px;
		}
		.qui {
			text-align: center;
		}
		.qui h1 {
			font-size: 34px;
		}
		.sommaire {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			padding: 0 8px;
		}
		.sommaire a {
			min-height: 48px;
		}
		.cartes {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'stats' 'xp' 'gemmes' 'statuts';
			gap: 16px;
		}
		.carte {
			padding: 18px;
		}
		.ratures-bascule {
			justify-content: flex-start;
		}
		.emplacement {
			grid-template-columns: 6.5em minmax(0, 1fr);
		}
		.pied-gestes {
			flex-direction: column;
			align-items: stretch;
		}
	}
</style>
