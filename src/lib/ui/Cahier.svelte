<script lang="ts">
	import { resolve } from '$app/paths';
	import { chemin } from '$lib/ui/adresse';
	import type { Snippet } from 'svelte';
	import Portrait from './Portrait.svelte';

	export interface Onglet {
		id: string;
		libelle: string;
		court?: string;
		href: string;
		courant?: boolean;
		corne?: boolean;
	}
	interface Props {
		cahiers: Onglet[];
		bande?: Onglet[];
		ruban?: { href: string; libelle?: string; corne?: boolean } | null;
		compte?: { pseudo: string; portrait?: string | null; serment?: string; role?: string } | null;
		regime?: 'carnet' | 'serre' | 'scene';
		children: Snippet;
	}
	let {
		cahiers,
		bande,
		ruban = null,
		compte = null,
		regime = 'carnet',
		children
	}: Props = $props();
	const basse = $derived((bande ?? cahiers).slice(0, 5));
</script>

<a class="evitement" href="#page">Aller à la page</a>
<div class="bureau" data-regime={regime}>
	{#if regime !== 'scene'}
		<header class="entete">
			<a class="signature" href={resolve('/')} aria-label="Nuages Polaires, accueil">
				<img src="/favicon.svg" width="36" height="36" alt="" />
				<span>Nuages Polaires<small>Le compagnon</small></span>
			</a>
			<nav class="tranche" aria-label="Cahiers">
				{#each cahiers as onglet (onglet.id)}
					<a
						class="onglet"
						href={chemin(onglet.href)}
						aria-current={onglet.courant ? 'page' : undefined}
					>
						{onglet.libelle}
						{#if onglet.corne}<i class="signal" aria-hidden="true"></i><span class="sr-only">
								— pages non lues</span
							>{/if}
					</a>
				{/each}
			</nav>
			<div class="outils">
				{#if ruban}
					<a class="ruban" href={chemin(ruban.href)}>
						{ruban.libelle ?? 'En scène'}
						{#if ruban.href.startsWith('/table/')}<span class="sr-only">
								— mène à la Table ouverte</span
							>{/if}
						{#if ruban.corne}<i class="signal" aria-hidden="true"></i><span class="sr-only">
								— pages non lues</span
							>{/if}
					</a>
				{/if}
				{#if compte}
					<a class="compte" href={resolve('/compte')}>
						<Portrait nom={compte.pseudo} src={compte.portrait} taille={38} />
						<span class="identite"
							><span class="pseudo">{compte.pseudo}</span>
							{#if compte.role}<small>{compte.role}</small>{/if}</span
						>
					</a>
				{/if}
			</div>
		</header>
	{/if}
	<main class="feuille" id="page" tabindex="-1">{@render children()}</main>
</div>

<nav class="bande-basse" data-regime={regime} aria-label="Cahiers">
	{#each basse as onglet (onglet.id)}
		<a href={chemin(onglet.href)} aria-current={onglet.courant ? 'page' : undefined}>
			{onglet.court ?? onglet.libelle}
			{#if onglet.corne}<i class="signal" aria-hidden="true"></i>{/if}
		</a>
	{/each}
</nav>

<style>
	.bureau {
		min-height: 100svh;
	}
	.entete {
		position: sticky;
		top: 0;
		z-index: 4;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 20px;
		padding: 8px clamp(16px, 2vw, 32px);
		min-height: 66px;
		background: var(--bureau);
		border-bottom: 1px solid var(--reglure);
	}
	/* Les outils ont leurs propres sommaires et commandes fixes pendant le défilement. */
	.bureau[data-regime='serre'] .entete {
		position: relative;
	}
	.signature {
		display: inline-flex;
		align-items: center;
		gap: 12px;
		flex: none;
		min-height: var(--cible);
		text-decoration: none;
		font: 500 19px/1.1 var(--voix);
		letter-spacing: 0.025em;
		color: var(--encre);
	}
	.signature small,
	.identite small {
		display: block;
		margin-top: 5px;
		text-transform: uppercase;
		font: 500 12px/1.2 var(--corps);
		letter-spacing: 0.13em;
		color: var(--encre-2);
	}
	.tranche,
	.outils,
	.ruban,
	.onglet,
	.compte {
		display: flex;
		align-items: center;
	}
	.tranche {
		justify-content: center;
		flex-wrap: wrap;
		gap: 2px;
	}
	.onglet,
	.ruban,
	.compte,
	.bande-basse a {
		position: relative;
		min-height: var(--cible);
		text-decoration: none;
		color: var(--encre-2);
		font: 500 12px/1.4 var(--corps);
	}
	.onglet {
		padding: 0 12px;
		border-bottom: 1px solid transparent;
	}
	.onglet:hover,
	.onglet[aria-current] {
		color: var(--encre);
		border-color: var(--encre-humide);
	}
	.outils {
		gap: 12px;
		flex: none;
	}
	.ruban {
		padding: 0 14px;
		border: 1px solid var(--reglure);
		border-radius: var(--rayon);
		color: var(--encre-humide);
	}
	.ruban:hover {
		background: var(--page);
		border-color: var(--encre-humide);
	}
	.signal {
		width: 5px;
		height: 5px;
		margin-left: 6px;
		background: var(--encre-humide);
		transform: rotate(45deg);
	}
	.compte {
		gap: 9px;
		padding-left: 12px;
		border-left: 1px solid var(--reglure);
	}
	.identite {
		min-width: 0;
		max-width: 120px;
	}
	.pseudo {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.identite small {
		font-size: 12px;
		letter-spacing: 0.08em;
	}
	.feuille {
		width: min(calc(100% - 48px), var(--page-max));
		min-width: 0;
		margin: 36px auto 64px;
		outline: none;
	}
	.bande-basse {
		display: none;
	}
	.bureau[data-regime='scene'] .feuille {
		max-width: 640px;
	}
	@media (min-width: 761px) and (max-width: 1050px) {
		.entete {
			gap: 8px;
		}
		.onglet {
			padding-inline: 6px;
		}
		.signature {
			gap: 6px;
			font-size: 17px;
		}
		.outils {
			gap: 6px;
		}
	}
	@media (max-width: 760px) {
		.bureau {
			padding-bottom: calc(56px + env(safe-area-inset-bottom));
		}
		.entete {
			position: relative;
			min-height: 60px;
			gap: 8px;
			padding: 6px 12px;
		}
		.signature {
			gap: 7px;
			font-size: 17px;
		}
		.signature img {
			width: 30px;
			height: 30px;
		}
		.signature small {
			font-size: 12px;
		}
		.tranche {
			display: none;
		}
		.outils {
			gap: 7px;
		}
		.ruban {
			padding: 0 10px;
		}
		.compte {
			padding-left: 6px;
		}
		.identite {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.feuille {
			width: calc(100% - 24px);
			margin: 16px auto 24px;
		}
		.bande-basse:not([data-regime='scene']) {
			position: fixed;
			z-index: 10;
			inset: auto 0 0;
			display: grid;
			grid-auto-flow: column;
			grid-auto-columns: minmax(0, 1fr);
			padding-bottom: env(safe-area-inset-bottom);
			background: var(--bureau);
			border-top: 1px solid var(--reglure);
		}
		.bande-basse a {
			display: flex;
			justify-content: center;
			align-items: center;
			min-height: 56px;
			border-top: 2px solid transparent;
		}
		.bande-basse a[aria-current] {
			color: var(--encre);
			border-color: var(--encre-humide);
		}
		.bureau[data-regime='scene'] {
			padding: 0;
		}
		.bureau[data-regime='scene'] .feuille {
			width: 100%;
			margin: 0 auto;
		}
	}
	@media print {
		.entete,
		.bande-basse {
			display: none;
		}
		.feuille {
			width: 100%;
			margin: 0;
		}
	}
</style>
