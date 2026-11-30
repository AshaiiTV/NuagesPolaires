<script lang="ts">
	// Un champ écrit sur la réglure : pas de cadre, la ligne du carnet sert de trait d'écriture.
	import type { HTMLInputAttributes, HTMLTextareaAttributes } from 'svelte/elements';

	type Props = {
		libelle: string;
		name: string;
		value?: string | number | null;
		/** Aide écrite sous le champ, en encre secondaire. */
		aide?: string;
		/** Refus du serveur ou de la validation : ce qui n'a pas été fait. */
		erreur?: string | null;
		multiligne?: boolean;
		lignes?: number;
	} & Omit<HTMLInputAttributes & HTMLTextareaAttributes, 'value' | 'name'>;

	let {
		libelle,
		name,
		value = $bindable(''),
		aide,
		erreur = null,
		multiligne = false,
		lignes = 4,
		id,
		...reste
	}: Props = $props();

	const identifiant = $derived(id ?? `champ-${name}`);
</script>

<div class="champ" class:refuse={!!erreur}>
	<label for={identifiant}>{libelle}</label>
	{#if multiligne}
		<textarea
			id={identifiant}
			{name}
			rows={lignes}
			bind:value
			aria-invalid={erreur ? 'true' : undefined}
			aria-describedby={erreur ? `${identifiant}-erreur` : aide ? `${identifiant}-aide` : undefined}
			{...reste}></textarea>
	{:else}
		<input
			id={identifiant}
			{name}
			bind:value
			aria-invalid={erreur ? 'true' : undefined}
			aria-describedby={erreur ? `${identifiant}-erreur` : aide ? `${identifiant}-aide` : undefined}
			{...reste}
		/>
	{/if}
	{#if erreur}
		<p class="erreur" id="{identifiant}-erreur">{erreur}</p>
	{:else if aide}
		<p class="aide" id="{identifiant}-aide">{aide}</p>
	{/if}
</div>

<style>
	.champ {
		display: flex;
		flex-direction: column;
	}
	label {
		font: var(--t-libelle);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre-2);
	}
	input,
	textarea {
		width: 100%;
		min-height: var(--cible);
		padding: 10px 14px;
		background: var(--bureau);
		border: 1px solid color-mix(in srgb, var(--encre) 24%, var(--bureau));
		border-radius: 3px;
		font: var(--t-corps);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre);
		caret-color: var(--encre-humide);
		transition: border-color 160ms;
	}
	textarea {
		field-sizing: content;
		min-height: calc(var(--ligne) * 3 + 8px);
		resize: vertical;
		line-height: var(--ligne);
	}
	input::placeholder,
	textarea::placeholder {
		color: var(--encre-grise);
		font-style: italic;
	}
	input:hover,
	textarea:hover {
		border-color: var(--encre-2);
	}
	input:focus-visible,
	textarea:focus-visible {
		outline: 2px solid var(--encre-humide);
		outline-offset: 2px;
	}
	.aide,
	.erreur {
		margin-top: 4px;
		font: var(--t-libelle);
		font-variant-numeric: lining-nums tabular-nums;
		color: var(--encre-grise);
	}
	.refuse input,
	.refuse textarea {
		border-color: var(--rouille);
	}
	.erreur {
		color: var(--rouille);
	}
</style>
