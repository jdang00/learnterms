<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ExamFindings from '#lib/components/exam-findings/ExamFindings.svelte';
	import { sanitizeHtml } from '#lib/utils/sanitizeHtml.js';
	import type { PrintBlock } from './layout.js';
	import { choiceLayout } from './layout.js';
	import { keySummary, visibleMedia, type PrintItem } from './questions.js';
	import type { PrintMode, PrintSettings } from './settings.js';

	let {
		block,
		items,
		mode,
		settings
	}: { block: PrintBlock; items: PrintItem[]; mode: PrintMode; settings: PrintSettings } = $props();

	const answered = $derived(mode !== 'test');
</script>

{#snippet rich(html: string, className = '')}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	<div class="paper-rich {className}">{@html sanitizeHtml(html)}</div>
{/snippet}

{#snippet choices(item: PrintItem)}
	<div class="paper-choices" data-layout={choiceLayout(item, settings.columns)}>
		{#each item.choices as choice (choice.id)}
			<div
				class="paper-choice"
				data-correct={answered && choice.correct ? '' : undefined}
				data-dim={answered && !choice.correct ? '' : undefined}
			>
				<span class="paper-letter">{choice.letter}.</span>
				<div class="paper-choice-text">
					{@render rich(choice.html)}
					{#if answered && choice.correct}<Check class="paper-check" aria-label="Correct" />{/if}
				</div>
			</div>
		{/each}
	</div>
{/snippet}

{#snippet prompts(item: PrintItem)}
	<ol>
		{#each item.matching.prompts as prompt, i (prompt.id)}
			<li class="paper-match-row">
				<span class="paper-blank" data-filled={answered ? '' : undefined}
					>{answered ? (prompt.letters[0] ?? '–') : ''}</span
				>
				<span class="paper-num">{i + 1}.</span>
				{@render rich(prompt.html)}
			</li>
		{/each}
	</ol>
{/snippet}

{#snippet bank(item: PrintItem)}
	<ol>
		{#each item.matching.answers as answer (answer.id)}
			<li class="paper-match-answer">
				<span class="paper-num">{answer.letter}.</span>
				{@render rich(answer.html)}
			</li>
		{/each}
	</ol>
{/snippet}

{#if block.type === 'keygrid'}
	<div class="paper-block" data-last>
		<div class="paper-label">Answers</div>
		<div class="paper-keylist">
			{#each items as item (item.id)}
				<div><span>{item.number}</span><span>{keySummary(item)}</span></div>
			{/each}
		</div>
	</div>
{:else if block.type === 'sheet'}
	<div class="paper-block">
		{#each block.items as item (item.id)}
			<div class="paper-sheet-row">
				<span class="paper-num">{item.number}</span>
				<span class="paper-blank"></span>
			</div>
		{/each}
	</div>
{:else}
	{@const item = block.item}
	<div class="paper-block paper-q" data-last={block.last ? '' : undefined}>
		{#if block.part === 'head'}
			<span class="paper-num">{item.number}.</span>
			<div>
				{#if settings.points > 0 && mode !== 'study'}
					<span class="paper-points">{settings.points} pt{settings.points === 1 ? '' : 's'}</span>
				{/if}
				{@render rich(item.stem)}
				{#if item.kind === 'multi'}
					<p class="paper-hint">Select all that apply.</p>
				{:else if item.kind === 'matching'}
					<p class="paper-hint">Write the letter of the matching answer in each blank.</p>
				{/if}
			</div>
		{:else if block.part === 'media'}
			<div class="paper-media">
				{#each visibleMedia(item, answered) as media (media._id)}
					<figure>
						<img src={media.url} alt={media.altText} loading="eager" decoding="sync" />
						{#if media.caption}<figcaption>{media.caption}</figcaption>{/if}
					</figure>
				{/each}
			</div>
		{:else if block.part === 'findings'}
			<div class="paper-findings" data-theme="light">
				<ExamFindings findings={item.findings} compact reveal={answered} />
			</div>
		{:else if block.part === 'answers'}
			{#if item.kind === 'matching' && settings.columns === 2}
				<div class="paper-matching" data-stacked>{@render prompts(item)}</div>
			{:else if item.kind === 'matching'}
				<div class="paper-matching">{@render prompts(item)}{@render bank(item)}</div>
			{:else if item.kind === 'fill_in'}
				<div class="paper-fill">
					<span class="paper-label">Answer</span>
					<span class="paper-blank" data-filled={answered ? '' : undefined}
						>{answered ? (item.fillAnswers[0] ?? '') : ''}</span
					>
				</div>
				{#if answered && item.fillAnswers.length > 1}
					<p class="paper-hint">Also accepted: {item.fillAnswers.slice(1).join(', ')}</p>
				{/if}
			{:else if item.kind === 'free_response'}
				<div class="paper-lines">
					{#each { length: settings.responseLines }, i (i)}<div></div>{/each}
				</div>
			{:else}
				{@render choices(item)}
			{/if}
		{:else if block.part === 'bank'}
			<div class="paper-matching" data-stacked>{@render bank(item)}</div>
		{:else if block.part === 'rationale'}
			<div class="paper-rationale">
				<div class="paper-label">
					{item.kind === 'free_response' ? 'Model answer' : 'Rationale'}
				</div>
				{@render rich(item.rationale)}
			</div>
		{/if}
	</div>
{/if}
