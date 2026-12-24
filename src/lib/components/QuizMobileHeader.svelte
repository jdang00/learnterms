<script lang="ts">
	import BookmarkCheck from '@lucide/svelte/icons/bookmark-check';
	import ChartPie from '@lucide/svelte/icons/chart-pie';
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import Flag from '@lucide/svelte/icons/flag';
	import ListRestart from '@lucide/svelte/icons/list-restart';
	import { Button } from '#lib/components/ui/button/index.js';
	import { hasRationale } from '#lib/utils/rationale.js';
	import type { NavigatorItem } from './study/navigator.js';
	import MobileStudyBar from './MobileStudyBar.svelte';
	import ProgressRing from './ProgressRing.svelte';
	import QuestionNavigatorSheet from './QuestionNavigatorSheet.svelte';
	import QuizToolsBar from './quiz-dock/QuizToolsBar.svelte';

	let {
		module,
		qs,
		items,
		onselect,
		onback,
		handleFilterToggle
	}: {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- detached Convex query result
		module: any;
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- QuizState, shared untyped with MainQuiz
		qs: any;
		items: NavigatorItem[];
		onselect: (index: number) => void;
		onback: () => void;
		handleFilterToggle: (filter: 'flagged' | 'incomplete') => Promise<void> | void;
	} = $props();
	let navigatorOpen = $state(false);

	const summary = $derived(qs.getCompletionSummary());
	const position = $derived(Math.min(qs.currentQuestionIndex + 1, items.length));
	const subtitle = $derived(
		!items.length
			? 'No questions'
			: qs.showFlagged
				? `${position} of ${items.length} flagged`
				: qs.showIncomplete
					? `${position} of ${items.length} unanswered`
					: `Question ${position} of ${items.length}`
	);
	const ringPercent = (n: number) => (summary.total ? Math.round((n / summary.total) * 100) : 0);

	type Filter = 'all' | 'flagged' | 'incomplete';
	const activeFilter: Filter = $derived(
		qs.showFlagged ? 'flagged' : qs.showIncomplete ? 'incomplete' : 'all'
	);

	async function setFilter(next: Filter) {
		if (next === activeFilter) return;
		if (qs.showFlagged) await handleFilterToggle('flagged');
		if (qs.showIncomplete) await handleFilterToggle('incomplete');
		if (next !== 'all') await handleFilterToggle(next);
	}

	// The phone version of the sidebar's eye: reveal the answer, then read why.
	const canShowRationale = $derived(hasRationale(qs.getCurrentFilteredQuestion()));
	function showRationale() {
		if (!qs.showSolution) qs.handleSolution();
		else if (!canShowRationale) {
			qs.handleSolution();
			return;
		}
		if (canShowRationale) qs.isModalOpen = true;
	}
</script>

<MobileStudyBar
	title={module.data?.title ?? 'Study module'}
	emoji={module.data?.emoji || '📘'}
	{subtitle}
	backLabel="Back to modules"
	{onback}
	onnavigate={() => (navigatorOpen = true)}
>
	{#snippet trailing()}
		<button
			type="button"
			class="grid size-11 shrink-0 place-items-center rounded-full active:bg-muted"
			aria-label="Progress overview: {summary.answered} of {summary.total} answered"
			onclick={() => qs.openCompletion()}
		>
			<ProgressRing
				correct={ringPercent(summary.correct)}
				review={ringPercent(summary.incorrect)}
				label={summary.completion}
				size="size-10"
			/>
		</button>
	{/snippet}
	{#snippet tools()}
		<Button
			variant="ghost"
			tone={qs.showSolution ? 'success' : 'neutral'}
			shape="circle"
			class="size-11 shrink-0"
			aria-label={canShowRationale
				? qs.showSolution
					? 'Show rationale'
					: 'Reveal answer and rationale'
				: qs.showSolution
					? 'Hide answer'
					: 'Reveal answer'}
			onclick={showRationale}
		>
			{#if qs.showSolution && !canShowRationale}<EyeOff size={20} />{:else}<Eye size={20} />{/if}
		</Button>
		<QuizToolsBar variant="sheet" />
	{/snippet}
</MobileStudyBar>

<QuestionNavigatorSheet
	bind:open={navigatorOpen}
	title={module.data?.title ?? 'Questions'}
	description="{summary.answered} of {summary.total} answered"
	{items}
	currentIndex={qs.currentQuestionIndex}
	{onselect}
>
	{#snippet filters()}
		{@const flaggedCount = qs.liveFlaggedQuestions.length}
		<Button
			variant={activeFilter === 'all' ? 'solid' : 'ghost'}
			tone="neutral"
			size="sm"
			class="h-10 shrink-0 px-3 {activeFilter === 'all' ? '' : 'bg-muted'}"
			aria-pressed={activeFilter === 'all'}
			onclick={() => setFilter('all')}>All {summary.total}</Button
		>
		<Button
			variant={activeFilter === 'flagged' ? 'solid' : 'ghost'}
			tone={activeFilter === 'flagged' ? 'warning' : 'neutral'}
			size="sm"
			class="h-10 shrink-0 px-3 {activeFilter === 'flagged' ? '' : 'bg-muted'}"
			aria-pressed={activeFilter === 'flagged'}
			disabled={!flaggedCount && activeFilter !== 'flagged'}
			onclick={() => setFilter('flagged')}><Flag size={14} /> Flagged {flaggedCount}</Button
		>
		<Button
			variant={activeFilter === 'incomplete' ? 'solid' : 'ghost'}
			tone={activeFilter === 'incomplete' ? 'primary' : 'neutral'}
			size="sm"
			class="h-10 shrink-0 px-3 {activeFilter === 'incomplete' ? '' : 'bg-muted'}"
			aria-pressed={activeFilter === 'incomplete'}
			disabled={!summary.unanswered && activeFilter !== 'incomplete'}
			onclick={() => setFilter('incomplete')}
			><BookmarkCheck size={14} /> Unanswered {summary.unanswered}</Button
		>
	{/snippet}
	{#snippet footer()}
		<div class="flex gap-2">
			<Button
				variant="ghost"
				tone="neutral"
				class="h-11 flex-1"
				onclick={() => {
					navigatorOpen = false;
					qs.openCompletion();
				}}><ChartPie size={16} /> Progress overview</Button
			>
			<Button
				variant="ghost"
				tone="error"
				class="h-11 flex-1"
				onclick={() => {
					navigatorOpen = false;
					qs.isResetModalOpen = true;
				}}><ListRestart size={16} /> Reset module</Button
			>
		</div>
	{/snippet}
</QuestionNavigatorSheet>
