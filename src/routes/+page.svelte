<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { chemin } from '$lib/ui/adresse';
	import Colophon from '$lib/ui/Colophon.svelte';
	import Feuillet from '$lib/ui/Feuillet.svelte';
	import Tampon from '$lib/ui/Tampon.svelte';
	import BandeVisiteur from '$lib/ui/BandeVisiteur.svelte';
	import { suivrePaysage } from './paysage';
	import './accueil.css';

	let { data } = $props();
	let accueil: HTMLElement;
	let hero: HTMLElement;
	let depths: HTMLElement;
	const biais = [-1.6, 1.1, -0.7];
	const figures = $derived([
		{ label: 'Serments', value: data.oaths.length },
		{ label: 'Zones du bestiaire', value: data.counts?.zones },
		{ label: 'Créatures recensées', value: data.counts?.beasts },
		{ label: 'Rendez-vous publics', value: data.counts?.events },
		{ label: 'Extraits publiés', value: data.counts?.stories }
	]);
	onMount(() => suivrePaysage(accueil, hero, depths));
</script>

<svelte:head>
	<title>Nuages Polaires — Le compagnon</title>
	<meta
		name="description"
		content="Le compagnon de Nuages Polaires, roleplay textuel dans un univers original, sur Discord. Un futur inconnu, une marque en vous, et tout ce qui reste à écrire, ensemble."
	/>
</svelte:head>

<div id="s-home" bind:this={accueil}>
	<a class="np-skip" href="#np-home-content">Aller au contenu</a>
	<header class="np-masthead">
		<a class="np-wordmark" href={resolve('/')} aria-label="Nuages Polaires, accueil">
			<img src="/favicon.svg" width="44" height="44" alt="" />
			<span>Nuages<br />Polaires<span class="np-wordmark-note">LE COMPAGNON</span></span>
		</a>
		<nav class="np-public-nav" aria-label="Navigation de l'accueil">
			<a href={resolve('/univers')}>L’univers</a>
			<a href={resolve('/univers/serments')}>Les Serments</a>
			<a class="np-nav-login" href={chemin(data.compte ? '/carnet' : '/entrer')}
				>{data.compte ? 'Mon carnet' : 'Espace joueur'} <span aria-hidden="true">↗</span></a
			>
		</nav>
	</header>

	<main id="np-home-content" tabindex="-1">
		<section bind:this={hero} class="np-hero" aria-labelledby="np-home-title">
			<img
				class="np-hero-landscape"
				src="/images/nuages-polaires-horizon.jpg"
				width="1672"
				height="941"
				alt="Un vaste paysage naturel se dessine sous d’immenses nuages blancs, éclairés d’une lueur froide."
				fetchpriority="high"
			/>
			<div class="np-hero-shade" aria-hidden="true"></div>
			<div class="np-hero-copy">
				<p class="np-eyebrow">
					<span class="np-signal" aria-hidden="true"></span> ROLEPLAY TEXTUEL · UNIVERS ORIGINAL
				</p>
				<h1 id="np-home-title">Nuages<br /><em>Polaires.</em></h1>
				<p class="np-hero-tagline">Le monde attend.<br />Votre histoire commence.</p>
				<p class="np-hero-description">
					Un futur inconnu. Une marque en vous.<br />Et tout ce qui reste à écrire, ensemble.
				</p>
				<div class="np-hero-actions">
					<a
						class="np-action np-action-primary"
						href={chemin(data.compte ? '/carnet' : '/entrer/inscription')}
						>{data.compte ? 'Ouvrir mon carnet' : 'Rejoindre l’aventure'}
						<span aria-hidden="true">↗</span></a
					>
					<a class="np-action np-action-quiet" href="#np-univers"
						>Découvrir l’univers <span aria-hidden="true">↓</span></a
					>
				</div>
				<p class="np-platform-note">
					Une histoire collective, sur Discord. <a
						class="np-guide-link"
						href={resolve('/univers/premiers-pas')}>Comment commencer ?</a
					>
				</p>
			</div>
			<div class="np-hero-coordinate" aria-hidden="true">
				<span>NP / 01</span><i></i><span>APRÈS LE BASCULEMENT</span>
			</div>
			<div class="np-hero-caption">
				<span class="np-caption-rule" aria-hidden="true"></span>
				<p>« Le monde n’est pas mort.<br /><em>Il attend.</em> »</p>
			</div>
		</section>

		<div bind:this={depths} class="np-world-depths">
			<div class="np-world-scenery" aria-hidden="true">
				<img
					src="/images/nuages-polaires-depths-v2.jpg"
					width="1024"
					height="1536"
					alt=""
					loading="lazy"
					decoding="async"
				/>
			</div>
			<div class="np-world-mist" aria-hidden="true"></div>

			<section class="np-community" aria-label="La vie du serveur">
				<div class="np-community-title">
					<span class="np-eyebrow">LES TRACES DE NOTRE PASSAGE</span><span
						>Un monde qui s’écrit à plusieurs.</span
					>
				</div>
				<dl class="np-metrics">
					{#each figures as figure (figure.label)}
						<div class="np-metric">
							<dt>{figure.label}</dt>
							<dd>{figure.value ?? '—'}</dd>
						</div>
					{/each}
				</dl>
			</section>

			<div class="np-depth-passage" aria-hidden="true">
				<span>SOUS LA SURFACE</span><i></i><span>↓</span>
			</div>

			<section class="np-story np-section" id="np-univers" aria-labelledby="np-story-title">
				<div class="np-section-label"><span>01</span> L’UNIVERS</div>
				<div class="np-story-heading">
					<h2 id="np-story-title">Tout commence<br /><em>après la chute.</em></h2>
					<p class="np-story-marginal">Le passé s’est dérobé.<br />Le reste vous appartient.</p>
				</div>
				<div class="np-story-text">
					<p>
						L’Argonaute a perdu. Le Dimenséa a changé de mains. Alors les nuages ont couvert le
						ciel, et la réalité s’est pliée.
					</p>
					<p>
						L’humanité s’éveille dans un futur lointain. Les anciens repères se sont effacés. Un
						horizon méconnaissable s’étend dans le silence. Parmi les survivants, certains portent
						une marque intérieure : un <strong>Serment</strong>.
					</p>
					<p class="np-story-end">Ce qui reste à écrire dépend de ceux qui se relèvent.</p>
					<a class="np-text-link" href={resolve('/univers/synopsis')}
						>Lire le synopsis <span aria-hidden="true">↗</span></a
					>
				</div>
			</section>

			<section class="np-oath np-section" id="np-serments" aria-labelledby="np-oath-title">
				<div class="np-section-label"><span>02</span> LES SERMENTS</div>
				<div class="np-oath-visual" aria-hidden="true">
					<div class="np-oath-orbit"></div>
					<img src="/favicon.svg" alt="" width="260" height="260" /><span
						>LE LIEN · LE CHOIX · LA TRACE</span
					>
				</div>
				<div class="np-oath-copy">
					<p class="np-eyebrow">CE QUI VOUS LIE À CE MONDE</p>
					<h2 id="np-oath-title">Une marque.<br /><em>Un chemin.</em></h2>
					<blockquote>
						« Nul ne choisit son Serment.<br />C’est le Serment qui reconnaît son porteur. »
					</blockquote>
					<p>
						Votre Serment grandit à travers vos choix, vos sorties et vos combats. Ici, votre
						personnage se construit autant dans l’histoire que vous écrivez que dans les pouvoirs
						qu’il découvre.
					</p>
					<a
						class="np-text-link"
						href={chemin(data.compte ? '/carnet/fiche' : '/entrer/inscription')}
						>{data.compte ? 'Retrouver mon Serment' : 'Faire le premier pas'}
						<span aria-hidden="true">↗</span></a
					><a class="np-text-link" href={resolve('/univers/serments')}
						>Parcourir les Serments <span aria-hidden="true">↗</span></a
					>
				</div>
			</section>

			<section class="np-invitation np-section" aria-labelledby="np-invitation-title">
				<span class="np-eyebrow">LA SUITE N’EST PAS ENCORE ÉCRITE</span>
				<h2 id="np-invitation-title">Laissez votre trace.</h2>
				<p>Découvrez les règles, créez votre compte et rejoignez une histoire collective.</p>
				<a
					class="np-action np-action-primary"
					href={chemin(data.compte ? '/carnet' : '/entrer/inscription')}
					>{data.compte ? 'Ouvrir mon carnet' : 'Commencer l’aventure'}
					<span aria-hidden="true">↗</span></a
				>
			</section>
		</div>
		<section class="dernieres" aria-labelledby="titre-dernieres">
			<header>
				<h2 id="titre-dernieres">Dernières pages</h2>
			</header>
			{#if data.leaves === null}
				<p class="voix muet">Les dernières pages reviendront quand le serveur répondra.</p>
			{:else if data.leaves.length === 0}
				<div class="feuillets seul">
					<Feuillet blanc biais={-1.2}>Les récits restent à écrire.</Feuillet>
				</div>
			{:else}
				<div class="feuillets" class:deux={data.leaves?.length === 2}>
					{#each data.leaves as leaf, i (leaf.id)}
						<Feuillet
							marge={leaf.margin}
							titre={leaf.title}
							href={leaf.href ?? undefined}
							biais={biais[i % biais.length]}
						>
							{leaf.excerpt}
							{#snippet pied()}
								{#if leaf.stamp}<Tampon cle={leaf.id} support="papier">{leaf.stamp}</Tampon>{/if}
							{/snippet}
						</Feuillet>
					{/each}
				</div>
			{/if}
		</section>
	</main>

	<Colophon discord={data.discord} />
</div>

{#if !data.compte}<BandeVisiteur chemin="/" />{/if}
