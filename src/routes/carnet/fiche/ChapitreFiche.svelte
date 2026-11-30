<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		id: string;
		numero: string;
		titre: string;
		voix: string;
		description: string;
		repliable: boolean;
		ouvert: boolean;
		children: Snippet;
	}
	let { id, numero, titre, voix, description, repliable, ouvert, children }: Props = $props();
</script>

{#snippet entete()}
	<div>
		<p class="repere">Chapitre {numero}</p>
		<h2><span class="sr-only">{titre} — </span>{voix}</h2>
		<p class="description">{description}</p>
	</div>
	<span class="numero" aria-hidden="true">{numero}</span>
{/snippet}

{#if repliable}
	<details {id} open={ouvert}>
		<summary>{@render entete()}</summary>
		{@render children()}
	</details>
{:else}
	<section {id} tabindex="-1" aria-label={titre}>
		<header>{@render entete()}</header>
		{@render children()}
	</section>
{/if}

<style>
	section,
	details {
		padding: 40px 28px 0;
		scroll-margin-top: 90px;
	}
	header,
	summary {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 20px;
		margin-bottom: 22px;
	}
	summary {
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary::marker {
		content: '';
	}
	.repere {
		color: var(--encre-humide);
		font: 500 12px/1.6 var(--corps);
		letter-spacing: 0.12em;
	}
	h2 {
		margin: 7px 0;
		color: var(--encre);
		font: 500 clamp(30px, 3vw, 40px)/1.15 var(--voix);
		letter-spacing: -0.01em;
	}
	.description {
		color: var(--encre-2);
		font: 400 13px/1.75 var(--corps);
	}
	.numero {
		flex: none;
		color: color-mix(in srgb, var(--encre-humide) 32%, var(--bureau));
		font: 400 54px/1 var(--voix);
	}
	details:not([open]) summary {
		margin: 0;
	}
	details:not([open]) .description {
		display: none;
	}
	@media (max-width: 760px) {
		section,
		details {
			padding: 30px 16px 0;
		}
		.numero {
			font-size: 38px;
		}
		header,
		summary {
			gap: 12px;
			margin-bottom: 18px;
		}
		summary .numero::after {
			content: '⌄';
			display: block;
			text-align: center;
			color: var(--encre-2);
			font: 14px/1 var(--corps);
		}
		details[open] .numero::after {
			transform: rotate(180deg);
		}
	}
</style>
