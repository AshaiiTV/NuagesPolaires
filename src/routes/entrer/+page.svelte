<script lang="ts">
	import { resolve } from '$app/paths';
	// Entrer : rouvrir le carnet. Une page sobre, une seule action principale ; les refus disent ce qui
	// n'a pas été fait et gardent la saisie (03-vision §4, §8 ; P6).
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import Champ from '$lib/ui/Champ.svelte';
	import MotDePasse from '$lib/ui/MotDePasse.svelte';
	import Bouton from '$lib/ui/Bouton.svelte';
	import NoteDeMarge from '$lib/ui/NoteDeMarge.svelte';
	import { creerEcriture } from '$lib/ui/ecriture.svelte';

	let { data, form } = $props();
	const ecriture = creerEcriture();
	// La saisie du pseudo survit à un refus, avec ou sans JavaScript.
	let pseudo = $state(untrack(() => form?.values?.pseudo?.toString() ?? ''));

	// Un refus de connexion est un 401 « Pseudo ou mot de passe inconnu. Le carnet reste fermé. » : c'est le message du
	// serveur qui s'écrit, pas la phrase de session refermée.
	const refus = $derived(
		ecriture.note?.ton === 'refus'
			? (form?.message ?? ecriture.note.texte)
			: !ecriture.note && form?.message
				? form.message
				: null
	);
</script>

<svelte:head>
	<title>Entrer — Nuages Polaires</title>
	<meta
		name="description"
		content="Rouvre ton carnet de Nuages Polaires : ton personnage, tes rendez-vous, la suite de ton histoire."
	/>
</svelte:head>

<main class="connexion" id="page">
	<div class="bloc">
		<header>
			<h1>Nuages Polaires</h1>
			<p>Connexion</p>
		</header>
		<section class="carte" aria-label="Connexion à l’espace joueur">
			{#if data.retour}
				<NoteDeMarge>Cette page s’ouvre une fois le carnet rouvert.</NoteDeMarge>
			{/if}
			{#if data.discordRefus}
				<NoteDeMarge ton="refus">{data.discordRefus}</NoteDeMarge>
			{/if}

			<form
				method="POST"
				action="?/entrer"
				use:enhance={ecriture.enhance({ verbe: 'Ouvert' })}
				class="formulaire"
			>
				{#if data.retour}<input type="hidden" name="retour" value={data.retour} />{/if}
				<Champ
					libelle="Pseudo"
					name="pseudo"
					placeholder="Ton pseudo"
					autocomplete="username"
					autocapitalize="off"
					spellcheck={false}
					maxlength={64}
					required
					bind:value={pseudo}
				/>
				<MotDePasse
					libelle="Mot de passe"
					name="password"
					autocomplete="current-password"
					required
				/>

				<div class="reponse" aria-live="polite">
					{#if ecriture.note?.ton === 'attente'}
						<NoteDeMarge ton="attente">{ecriture.note.texte}</NoteDeMarge>
					{:else if refus}
						<NoteDeMarge ton="refus">{refus}</NoteDeMarge>
					{/if}
				</div>

				<div class="gestes">
					<Bouton variante="ruban" type="submit" disabled={ecriture.enCours}>Se connecter</Bouton>
				</div>
			</form>

			{#if data.discordActif}
				<form method="POST" action="?/discord" class="discord">
					<p class="ou" aria-hidden="true"><span>ou</span></p>
					<Bouton variante="trait" type="submit" fleche="↗">Entrer avec Discord</Bouton>
				</form>
			{/if}

			<nav class="liens" aria-label="Accès au compagnon">
				<a href={resolve('/entrer/inscription')}>Rejoindre l’aventure</a>
				<a href={resolve('/')}>← Retour à l’accueil</a>
			</nav>
		</section>
		<details class="aide">
			<summary>Besoin d’aide pour entrer ?</summary>
			<p>
				Si un administrateur t’a donné un code temporaire sur Discord, utilise-le comme mot de
				passe. Tu pourras ensuite en choisir un nouveau.
			</p>
			<p>
				Ta session reste ouverte trente jours. « Quitter le carnet » la ferme sur tous tes
				appareils.
			</p>
			<a href={resolve('/univers/premiers-pas')}>Lire les premiers pas</a>
		</details>
	</div>
</main>

<style>
	.connexion {
		min-height: 100svh;
		display: grid;
		place-items: center;
		padding: 3rem 1.5rem;
		background: var(--bureau);
	}
	.bloc {
		width: min(100%, 26rem);
	}
	header {
		text-align: center;
		margin-bottom: 2rem;
	}
	h1 {
		font: 500 clamp(2.1rem, 7vw, 2.55rem)/1.05 var(--voix);
		text-transform: uppercase;
		letter-spacing: 0.015em;
	}
	header p {
		margin-top: 0.5rem;
		font: var(--t-libelle);
		letter-spacing: 0.12em;
		color: var(--encre-2);
	}
	.carte {
		border: 1px solid color-mix(in srgb, var(--encre-humide) 23%, var(--bureau));
		border-radius: 4px;
		padding: clamp(1.25rem, 4vw, 2.125rem);
		background: var(--page);
		box-shadow: 0 24px 70px #0002;
	}
	form {
		display: grid;
		gap: 1rem;
	}
	.carte :global(label) {
		margin-bottom: 0.35rem;
	}
	.carte :global(input) {
		background: var(--bureau);
		border: 1px solid color-mix(in srgb, var(--encre-humide) 22%, var(--bureau));
		border-radius: 3px;
		min-height: 48px;
		padding: 0.65rem 0.9rem;
	}
	.carte :global(input:focus-visible) {
		outline: 2px solid var(--encre-humide);
		outline-offset: 1px;
	}
	.carte :global(.secret input) {
		padding-right: 5.25rem;
	}
	.carte :global(.oeil) {
		top: auto;
		bottom: 2px;
		right: 0.6rem;
		justify-content: center;
	}
	.reponse:empty {
		display: none;
	}
	.carte :global(.bouton) {
		width: 100%;
		justify-content: center;
	}
	.carte :global(.ruban) {
		min-height: 48px;
		background: var(--encre-humide);
		color: var(--bureau);
		border-color: transparent;
		text-transform: uppercase;
	}
	.discord {
		margin-top: 0.75rem;
	}
	.ou {
		text-align: center;
		color: var(--encre-2);
		font: var(--t-libelle);
	}
	.liens {
		margin-top: 1.6rem;
		border-top: 1px solid var(--reglure);
		padding-top: 0.75rem;
		display: grid;
	}
	.liens a,
	.aide summary,
	.aide a {
		min-height: 44px;
		align-content: center;
	}
	.liens a {
		text-align: center;
		font: var(--t-libelle);
		color: var(--encre-2);
	}
	.liens a:last-child {
		border: 1px solid var(--reglure);
		background: var(--page-2);
		border-radius: 3px;
		text-decoration: none;
		text-transform: uppercase;
	}
	.aide {
		padding: 0.4rem 0.25rem;
		font: var(--t-libelle);
		color: var(--encre-2);
	}
	.aide summary {
		cursor: pointer;
	}
	.aide p {
		margin: 0.4rem 0;
	}
	.aide a {
		display: inline-block;
	}
</style>
