<script lang="ts">
	import type { PrintMode, PrintSettings } from './settings.js';

	let {
		title,
		settings,
		mode,
		questionCount,
		version = null,
		sheet = false
	}: {
		title: string;
		settings: PrintSettings;
		mode: PrintMode;
		questionCount: number;
		/** "B" when the document prints several versions. */
		version?: string | null;
		/** The answer sheet's own first page. */
		sheet?: boolean;
	} = $props();

	const totalPoints = $derived(settings.points * questionCount);
	const fields = $derived(
		mode === 'test' && (settings.nameLine || settings.idLine || totalPoints > 0)
	);
</script>

<header class="paper-block" style="padding-bottom: 1.6em">
	<div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem">
		<div style="min-width: 0">
			{#if settings.subtitle.trim()}<div class="paper-subtitle">{settings.subtitle}</div>{/if}
			<h1 class="paper-title" style="margin-top: 0.2em">{sheet ? 'Answer sheet' : title}</h1>
			<div
				style="margin-top: 0.4em; font-size: 0.88em; color: var(--paper-ink-2); font-variant-numeric: tabular-nums"
			>
				{[
					sheet ? title : '',
					settings.dateLine.trim(),
					`${questionCount} question${questionCount === 1 ? '' : 's'}`,
					totalPoints > 0 && mode !== 'study' ? `${totalPoints} points` : ''
				]
					.filter(Boolean)
					.join('  ·  ')}
			</div>
		</div>
		{#if mode === 'key' || version}
			<span class="paper-stamp" data-neutral={mode === 'key' ? undefined : ''}>
				{[mode === 'key' ? 'Answer key' : '', version ? `Version ${version}` : '']
					.filter(Boolean)
					.join('  ·  ')}
			</span>
		{/if}
	</div>
	<div style="margin-top: 0.9em; border-top: 1.5px solid var(--paper-ink)"></div>
	{#if fields}
		<div class="paper-fields">
			{#if settings.nameLine}<div class="paper-field" style="flex: 1">
					<span>Name</span><span style="flex: 1"></span>
				</div>{/if}
			{#if settings.idLine}<div class="paper-field">
					<span>ID</span><span style="--w: 8em"></span>
				</div>{/if}
			{#if totalPoints > 0 && !sheet}<div class="paper-field">
					<span>Score</span><span style="--w: 5.5em">/ {totalPoints}</span>
				</div>{/if}
		</div>
	{/if}
	{#if settings.instructions.trim() && !sheet}
		<div class="paper-instructions">{settings.instructions.trim()}</div>
	{/if}
</header>
