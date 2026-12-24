<script lang="ts">
	import ModuleProgress from './ModuleProgress.svelte';
	import QuestionSources from '#lib/components/QuestionSources.svelte';
	import { citedSources } from '#lib/utils/questionSources.js';
	import Eye from '@lucide/svelte/icons/eye';
	import Info from '@lucide/svelte/icons/info';
	import Settings from '@lucide/svelte/icons/settings';
	import SettingsModal from '#lib/components/SettingsModal.svelte';
	import QuestionAttachmentsSidebar from '#lib/components/QuestionAttachmentsSidebar.svelte';
	import QuizToolsBar from '#lib/components/quiz-dock/QuizToolsBar.svelte';
	import { getRationale, hasRationale } from '#lib/utils/rationale.js';
	import { sanitizeHtml } from '#lib/utils/sanitizeHtml.js';
	import ProgressRing from './ProgressRing.svelte';
	import StudyPanel from './study/StudyPanel.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';

	let { qs = $bindable(), module, currentlySelected } = $props();
	let collapsed = $state(false);
	let isInfoModalOpen = $state(false);
	let isSolutionModalOpen = $state(false);
	let isSettingsModalOpen = $state(false);
	let descriptionExpanded = $state(false);
	let descriptionEl = $state<HTMLParagraphElement>();
	let descriptionClamped = $state(false);

	$effect(() => {
		const el = descriptionEl;
		void module.data.description;
		if (!el || descriptionExpanded) return;
		const measure = () => (descriptionClamped = el.scrollHeight > el.clientHeight + 1);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	});
	const ring = $derived.by(() => {
		const summary = qs.getCompletionSummary?.();
		if (!summary?.total) return null;
		const pct = (n: number) => Math.round((n / summary.total) * 100);
		return {
			correct: pct(summary.correct),
			review: pct(summary.incorrect),
			answered: summary.completion
		};
	});
	const sanitizedRationale = $derived(sanitizeHtml(getRationale(currentlySelected)));
</script>

<StudyPanel title={module.data?.title ?? ''} emoji={module.data?.emoji || '📘'} bind:collapsed>
	{#snippet actions()}
		<Button
			variant="ghost"
			tone="neutral"
			shape="circle"
			class="size-9"
			onclick={() => (isSettingsModalOpen = true)}
			aria-label="Settings"
		>
			<Settings size={18} />
		</Button>
	{/snippet}

	{#snippet rail()}
		<Button
			variant="soft"
			shape="circle"
			size="lg"
			aria-label="Module information"
			onclick={() => (isInfoModalOpen = true)}><Info /></Button
		>
		<button
			type="button"
			onclick={() => qs.openCompletion()}
			title="View module progress"
			aria-label="View module progress"
			class="rounded-full"
		>
			<ProgressRing
				correct={ring?.correct ?? 0}
				review={ring?.review ?? 0}
				label={ring?.answered ?? qs.getProgressPercentage()}
			/>
		</button>
		<Button
			variant="soft"
			tone="neutral"
			shape="circle"
			size="lg"
			aria-label="Reveal answer and rationale"
			onclick={async () => {
				if (!qs.showSolution) await qs.handleSolution();
				if (qs.showSolution) isSolutionModalOpen = true;
			}}><Eye /></Button
		>
		<QuestionAttachmentsSidebar
			questionId={currentlySelected?._id}
			showSolution={qs.showSolution}
			solutionOnlyBehavior="blur"
			collapsed={true}
		/>
		<QuizToolsBar variant="rail" />
		<Button
			variant="soft"
			tone="neutral"
			shape="circle"
			size="lg"
			onclick={() => (isSettingsModalOpen = true)}
			aria-label="Settings"
		>
			<Settings />
		</Button>
	{/snippet}

	{#if module.data?.description}
		<div class="-mt-2">
			<p
				bind:this={descriptionEl}
				class="text-sm text-foreground/70 break-words hyphens-auto {descriptionExpanded
					? ''
					: 'line-clamp-2'}"
			>
				{module.data.description}
			</p>
			{#if descriptionClamped || descriptionExpanded}
				<Button
					variant="link"
					tone="neutral"
					size="xs"
					class="mt-1 text-xs font-medium text-foreground/60 hover:text-foreground"
					aria-expanded={descriptionExpanded}
					onclick={() => (descriptionExpanded = !descriptionExpanded)}
					>{descriptionExpanded ? 'Show less' : 'Show more'}</Button
				>
			{/if}
		</div>
	{/if}

	<ModuleProgress
		summary={qs.getCompletionSummary()}
		currentId={currentlySelected?._id}
		onclick={() => qs.openCompletion()}
		onreset={() => (qs.isResetModalOpen = true)}
	/>

	<QuizToolsBar variant="panel" />

	<QuestionAttachmentsSidebar
		questionId={currentlySelected?._id}
		showSolution={qs.showSolution}
		solutionOnlyBehavior="blur"
	/>

	{#if hasRationale(currentlySelected)}
		<Card.Root class="gap-0 text-base">
			<Card.Content class="gap-2">
				<div class="flex flex-row flex-wrap items-center justify-between border-b pb-2">
					<h3 class="text-lg font-semibold">Rationale</h3>
					<Button
						variant="ghost"
						tone="neutral"
						shape="circle"
						aria-label={qs.showSolution ? 'Hide answer' : 'Reveal answer and rationale'}
						tooltip={qs.showSolution ? 'Hide answer' : 'Reveal answer'}
						tooltipKbd="tab"
						onclick={() => qs.handleSolution()}
					>
						<Eye />
					</Button>
				</div>
				<div
					class="mt-2 break-words hyphens-auto transition-[filter] duration-300 {qs.showSolution
						? 'blur-none'
						: 'blur-xs select-none'}"
					inert={!qs.showSolution}
					aria-hidden={!qs.showSolution}
				>
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					<div class="tiptap-content">{@html sanitizedRationale}</div>
					<QuestionSources sources={citedSources(currentlySelected?.metadata)} />
				</div>
			</Card.Content>
		</Card.Root>
	{/if}
</StudyPanel>

<Dialog.Root bind:open={isInfoModalOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Module Information</Dialog.Title>
		</Dialog.Header>
		<div>
			<p class="font-2xl font-semibold">Module {module.data.order + 1}: {module.data.title}</p>
			<p class="text-foreground/70">{module.data.description}</p>
		</div>
		<Dialog.Footer>
			<Button variant="soft" tone="neutral" onclick={() => (isInfoModalOpen = false)}>Close</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={isSolutionModalOpen}>
	<Dialog.Content class="max-h-[90dvh] overflow-y-auto">
		<Dialog.Header>
			<Dialog.Title>Rationale</Dialog.Title>
		</Dialog.Header>
		{#if hasRationale(currentlySelected)}
			<div>
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				<div class="tiptap-content">{@html sanitizedRationale}</div>
				<QuestionSources sources={citedSources(currentlySelected?.metadata)} />
			</div>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<SettingsModal bind:qs bind:isOpen={isSettingsModalOpen} />
