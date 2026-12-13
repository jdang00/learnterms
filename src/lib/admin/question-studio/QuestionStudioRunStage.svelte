<script lang="ts">
	import { reviewFlags } from '../../../convex/questionStudio/checks';
	import Link from '@lucide/svelte/icons/link';
	import { MediaQuery } from 'svelte/reactivity';
	import { toast } from 'svelte-sonner';
	import {
		ReviewCursor,
		decideAndAdvance,
		nextUndecided,
		unflaggedPicks,
		type SkipDraft
	} from './questionStudioReview.svelte';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import QuestionStudioYield from './QuestionStudioYield.svelte';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	let publishing = $state(false);
	let approvedFlags = $state(false);
	let snapshot = $state('');
	import Clock3 from '@lucide/svelte/icons/clock-3';
	import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
	import ChartNoAxesCombined from '@lucide/svelte/icons/chart-no-axes-combined';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Save from '@lucide/svelte/icons/save';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import { resolve } from '$app/paths';
	import { fade } from 'svelte/transition';

	import { Button } from '#lib/components/ui/button/index.js';
	import { Kbd } from '#lib/components/ui/kbd/index.js';
	import QuestionStudioCandidateCard from './QuestionStudioCandidateCard.svelte';
	import QuestionStudioCandidateInspector from './QuestionStudioCandidateInspector.svelte';
	import QuestionStudioSlotRow from './QuestionStudioSlotRow.svelte';
	import QuestionStudioCoveragePanel from './QuestionStudioCoveragePanel.svelte';
	import QuestionStudioActivityTicker from './QuestionStudioActivityTicker.svelte';
	import QuestionStudioTelemetryStrip from './QuestionStudioTelemetryStrip.svelte';
	import {
		acceptedReviews,
		candidateConcern,
		formatDuration,
		coverageRows,
		objectiveForCandidate,
		topRejectReason
	} from './questionStudioRun';
	import type {
		AgentJob,
		CandidateReview,
		JobActivity,
		RunRow,
		RunTelemetry
	} from './questionStudioRun';
	import type { CandidateQuestion } from './questionStudioTypes';

	interface Props {
		job?: AgentJob | null;
		rows: RunRow[];
		candidates: CandidateQuestion[];
		reviews: CandidateReview[];
		selectedCandidateIndexes: Set<number>;
		savedIndexes: Set<number>;
		selectedIndex: number | null;
		canEdit?: boolean;
		editing?: boolean;
		isSaving: boolean;
		isReady: boolean;
		telemetry?: RunTelemetry | null;
		activity?: JobActivity | null;
		moduleTitle: string;
		savedDraftsLink: { classId: string; moduleId: string; query: string } | null;
		onEditingChange?: (editing: boolean) => void;
		onSelectCandidate: (index: number) => void;
		onToggleCandidate: (index: number) => void;
		onSelectAllCandidates: (selected: boolean | number[]) => void;
		onSaveSelected: (status: 'draft' | 'published', confirmedFlags?: number[]) => void;
		onFill?: () => void;
		onSkip?: SkipDraft;
		onStartNewRun: () => void;
		onNavigateCandidate: (direction: 'prev' | 'next') => void;
	}

	let {
		job = null,
		rows,
		candidates,
		reviews,
		selectedCandidateIndexes,
		savedIndexes,
		selectedIndex,
		canEdit = false,
		editing = false,
		isSaving,
		isReady,
		telemetry = null,
		activity = null,
		moduleTitle,
		savedDraftsLink,
		onEditingChange,
		onSelectCandidate,
		onToggleCandidate,
		onSelectAllCandidates,
		onSaveSelected,
		onFill,
		onSkip,
		onStartNewRun,
		onNavigateCandidate
	}: Props = $props();

	const desktop = new MediaQuery('(min-width: 1024px)');
	const cursor = new ReviewCursor();
	$effect(() => cursor.remember(job, selectedIndex));
	const displayIndex = $derived(cursor.position(job, selectedIndex, desktop.current));
	let list: HTMLDivElement;
	$effect(() => {
		if (displayIndex === null) return;
		const item = list.querySelector('[aria-current="true"]')?.getBoundingClientRect();
		if (!item) return;
		const bounds = list.getBoundingClientRect();
		if (item.top < bounds.top) list.scrollTop += item.top - bounds.top - 8;
		else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom + 8;
	});

	const earlierReview = $derived(
		!job?.production && candidates.some((c) => c.metadata.harnessVersion === 'question-types-v36')
	);
	const keptReviews = $derived(acceptedReviews(reviews));
	const selectableCount = $derived(
		candidates.length - savedIndexes.size - (job?.skippedCandidateIndexes?.length ?? 0)
	);
	const selectedCount = $derived(
		[...selectedCandidateIndexes].filter((index) => !savedIndexes.has(index)).length
	);
	const flags = $derived(
		(job?.production
			? reviewFlags(candidates, job.production.editorial?.flaggedIndexes)
			: []
		).filter((i) => !savedIndexes.has(i) && !job?.skippedCandidateIndexes?.includes(i))
	);
	const unflagged = $derived(unflaggedPicks(job, keptReviews));
	const nextFlag = $derived(flags.find((i) => i > (displayIndex ?? -1)) ?? flags[0]);
	const selectedFlags = $derived(flags.filter((i) => selectedCandidateIndexes.has(i)));
	const selection = $derived(
		JSON.stringify([
			job?._id,
			selectedFlags,
			[...selectedCandidateIndexes].map((i) => [i, candidates[i]?.metadata.curatorRevision ?? 0])
		])
	);
	const cutRows = $derived(rows.filter((row) => row.kind === 'cut'));
	const running = $derived(job?.status === 'queued' || job?.status === 'running');
	const coverage = $derived(coverageRows({ job, candidates, reviews }));
	const topReject = $derived(topRejectReason(reviews));

	let diagnosticsOpen = $state(false);
	let pendingTopic = $state<string>();
	function afterDetails(open: boolean) {
		if (open || pendingTopic === undefined) return;
		const index = candidates.findIndex((c) => c.topicId === pendingTopic);
		pendingTopic = undefined;
		if (index >= 0) onSelectCandidate(index);
	}
	let activityExpanded = $state(true);
	let coverageOpen = $state(true);
	const activeCandidate = $derived(displayIndex !== null ? candidates[displayIndex] : undefined);
	// Nothing left to commit — the run is done, so the way forward is a fresh one.
	const runFinished = $derived(
		!isSaving && selectableCount === 0 && (isReady || job?.status === 'failed')
	);
	async function copyRun() {
		if (!job) return;
		try {
			await navigator.clipboard.writeText(
				window.location.origin +
					resolve('/admin/question-studio') +
					'?run=' +
					encodeURIComponent(job._id)
			);
			toast.success('Copied a link to your open run.');
		} catch {
			toast.error('Could not copy this link.');
		}
	}
</script>

<div class="flex h-full min-h-0 flex-col gap-3">
	{#if earlierReview}<p class="text-xs text-warning-ink">
			This run predates the independent answer check. Save as drafts and review the evidence before
			publishing from the question bank.
		</p>{/if}
	{#if job}<QuestionStudioYield {job} {onFill} disabled={editing || isSaving} />{/if}
	<div class="grid min-h-72 flex-1 gap-3 lg:grid-cols-12">
		<!-- Question list -->
		<div class="flex min-h-0 flex-col gap-3 lg:col-span-5 xl:col-span-4">
			<aside class="flex min-h-0 flex-1 flex-col overflow-hidden surface shadow-xs">
				<div class="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
					<h2 class="text-sm font-semibold">Questions</h2>
					<span class="text-xs text-foreground/45">
						{selectedCount} of {selectableCount} selected
					</span>
					<div class="ml-auto flex items-center gap-0.5">
						<Button
							variant="ghost"
							tone="neutral"
							size="xs"
							disabled={editing || isSaving || selectableCount === 0}
							onclick={() => onSelectAllCandidates(true)}
						>
							All
						</Button>
						<Button
							variant="ghost"
							tone="neutral"
							size="xs"
							disabled={editing || isSaving || selectedCount === 0}
							onclick={() => onSelectAllCandidates(false)}
						>
							None
						</Button>
					</div>
				</div>

				{#if isReady && (flags.length || (unflagged.length && unflagged.length < selectableCount))}
					<div
						class="flex flex-wrap items-center justify-between gap-1 border-b border-border bg-warning/5 px-3 py-1.5"
					>
						{#if unflagged.length}
							<Button
								size="xs"
								variant="ghost"
								tone="neutral"
								disabled={editing || isSaving}
								tooltip="Replace the selection with unedited drafts that cleared all checks and have no overlap warnings."
								onclick={() => onSelectAllCandidates(unflagged)}
								>Select {unflagged.length} unflagged</Button
							>
						{:else}
							<span class="text-xs font-medium text-warning-ink"
								>{flags.length} flagged for review</span
							>
						{/if}
						{#if flags.length}
							<Button
								size="xs"
								variant="ghost"
								tone="warning"
								disabled={editing || isSaving}
								onclick={() => onSelectCandidate(nextFlag)}
								>{flags.length === 1 ? 'Review flag' : 'Next flag · ' + flags.length}</Button
							>
						{/if}
					</div>
				{/if}
				<div
					bind:this={list}
					class="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2"
					inert={editing || isSaving}
				>
					{#each rows as row (row.key)}
						{#if row.kind === 'candidate'}
							<div in:fade={{ duration: 180 }}>
								<QuestionStudioCandidateCard
									candidate={row.candidate}
									isActive={displayIndex === row.index}
									isIncluded={selectedCandidateIndexes.has(row.index)}
									isSaved={row.saved}
									isSkipped={job?.skippedCandidateIndexes?.includes(row.index)}
									review={row.review}
									onSelect={() => onSelectCandidate(row.index)}
									onToggleInclude={() => onToggleCandidate(row.index)}
								/>
							</div>
						{:else if row.kind === 'pending'}
							<QuestionStudioSlotRow slot={row.slot} writing={row.writing} />
						{/if}
					{/each}
				</div>
			</aside>
		</div>

		<!-- Inspector -->
		<section
			class="hidden min-h-0 overflow-hidden surface shadow-xs lg:col-span-7 lg:flex xl:col-span-8"
		>
			{#if activeCandidate && displayIndex !== null}
				<QuestionStudioCandidateInspector
					{canEdit}
					{onEditingChange}
					candidate={activeCandidate}
					index={displayIndex}
					total={candidates.length}
					isIncluded={selectedCandidateIndexes.has(displayIndex)}
					isSaved={savedIndexes.has(displayIndex)}
					isSkipped={job?.skippedCandidateIndexes?.includes(displayIndex)}
					onSkip={onSkip ? () => onSkip?.(displayIndex!) : undefined}
					busy={isSaving}
					onAdvance={job &&
					onSkip &&
					nextUndecided(job, selectedCandidateIndexes, displayIndex) !== null
						? (decision) =>
								decideAndAdvance(
									job!,
									selectedCandidateIndexes,
									displayIndex!,
									decision,
									onToggleCandidate,
									onSkip!,
									onSelectCandidate
								)
						: undefined}
					review={keptReviews[displayIndex]}
					objective={objectiveForCandidate(job, activeCandidate)}
					onToggleInclude={() => onToggleCandidate(displayIndex)}
					onPrev={() => onNavigateCandidate('prev')}
					onNext={() => onNavigateCandidate('next')}
				/>
			{:else}
				<div class="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-center">
					<span
						class="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-foreground/35"
					>
						<MousePointerClick size={18} />
					</span>
					<p class="max-w-56 text-sm text-foreground/45">
						Pick a question to read it here while the rest are written.
					</p>
				</div>
			{/if}
		</section>
	</div>

	<!-- Commit bar -->
	<div class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 surface px-3 py-2 shadow-xs">
		{#if telemetry}
			<span class="flex items-center gap-1.5 text-xs text-foreground/55" aria-label="Elapsed time">
				<Clock3 size={14} />
				<span class="tabular-nums">{formatDuration(telemetry.elapsedMs)}</span>
			</span>
		{/if}
		<Button
			variant="ghost"
			tone="neutral"
			shape="circle"
			size="sm"
			aria-label="Open run details"
			tooltip="run details"
			aria-haspopup="dialog"
			aria-expanded={diagnosticsOpen}
			onclick={() => {
				diagnosticsOpen = true;
			}}
		>
			<ChartNoAxesCombined size={16} />
		</Button>
		{#if editing}
			<p class="text-xs text-foreground/55">Apply or cancel this edit before saving.</p>
		{:else}
			<p class="min-w-0 truncate text-xs text-foreground/55">
				{#if savedIndexes.size > 0}
					<span class="font-medium text-success-ink">Saved {savedIndexes.size}</span>
					to {moduleTitle}.
				{:else}
					Drafts stay private until published.
				{/if}
			</p>
			<p class="hidden items-center gap-1 text-xs text-foreground/35 sm:flex">
				<Kbd>↑</Kbd>
				<Kbd>↓</Kbd> browse
				<Kbd class="ml-2">space</Kbd> select
			</p>
			<div class="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
				{#if savedDraftsLink}
					<Button
						variant="ghost"
						tone="neutral"
						size="sm"
						href="{resolve('/admin/[classId]/module/[moduleId]', {
							classId: savedDraftsLink.classId,
							moduleId: savedDraftsLink.moduleId
						})}?{savedDraftsLink.query}"
					>
						Open module
					</Button>
				{/if}
				{#if runFinished}
					<Button size="sm" onclick={onStartNewRun}>
						<RotateCcw size={14} />
						Start a new run
					</Button>
				{:else}
					<Button
						size="sm"
						disabled={selectedCount === 0 || isSaving || !isReady}
						onclick={() => onSaveSelected('draft')}
					>
						<Save size={14} />{isSaving
							? 'Saving…'
							: 'Save ' + selectedCount + ' as draft' + (selectedCount === 1 ? '' : 's')}
					</Button>
					<Button
						size="sm"
						variant="outline"
						tone="neutral"
						disabled={earlierReview || selectedCount === 0 || isSaving || !isReady}
						onclick={() => {
							snapshot = selection;
							approvedFlags = false;
							publishing = true;
						}}>Publish…</Button
					>
				{/if}
			</div>
		{/if}
	</div>
</div>

<Dialog.Root bind:open={publishing}>
	<Dialog.Content sheet>
		<Dialog.Header>
			<Dialog.Title
				>Publish {selectedCount} question{selectedCount === 1 ? '' : 's'} to {moduleTitle}?</Dialog.Title
			>
			<Dialog.Description
				>Students can see published questions. Confirm you checked each selected answer and
				explanation against the cited passages, including any edits made after screening.</Dialog.Description
			>
		</Dialog.Header>
		{#if snapshot !== selection}
			<p class="text-sm text-warning-ink">The selection changed. Go back and check it again.</p>
		{:else if selectedFlags.length}
			<div class="surface-muted space-y-3 p-3">
				<p class="text-sm font-medium text-warning-ink">Flagged in your selection</p>
				<ul class="max-h-44 space-y-2 overflow-y-auto text-sm">
					{#each selectedFlags as i (i)}
						<li>
							<strong>Q{i + 1}</strong>
							{candidateConcern(candidates[i], keptReviews[i]) ||
								'Review this question against the quoted material.'}
						</li>
					{/each}
				</ul>
				<div class="flex items-center gap-2 text-sm">
					<Checkbox id="studio-confirm-flags" bind:checked={approvedFlags} />
					<label for="studio-confirm-flags">I checked these flags against the source.</label>
				</div>
			</div>
		{/if}
		<Dialog.Footer>
			<Button variant="ghost" tone="neutral" onclick={() => (publishing = false)}
				>Keep reviewing</Button
			>
			<Button
				disabled={!selectedCount ||
					isSaving ||
					!isReady ||
					snapshot !== selection ||
					(selectedFlags.length > 0 &&
						(!approvedFlags ||
							selectedFlags.some(
								(i) =>
									!keptReviews[i] ||
									(job?.production?.editorial?.flaggedIndexes.includes(i) &&
										!keptReviews[i].editorialNote)
							)))}
				onclick={() => {
					publishing = false;
					onSaveSelected('published', selectedFlags);
				}}>Confirm and publish</Button
			>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
<Sheet.Root bind:open={diagnosticsOpen} onOpenChangeComplete={afterDetails}>
	<Sheet.Content
		side="right"
		class="gap-0 bg-muted data-[side=right]:w-full data-[side=right]:sm:max-w-md"
	>
		<Sheet.Header class="border-b border-border bg-background">
			<div class="flex items-center gap-3">
				<Sheet.Title>Run details</Sheet.Title>
				{#if job?.pending}
					<Button
						size="xs"
						variant="ghost"
						tone="neutral"
						tooltip="Only you can use this link while the run is open."
						onclick={copyRun}><Link size={13} />Copy link</Button
					>
				{/if}
			</div>
			<Sheet.Description>Coverage, timing, activity and quality checks</Sheet.Description>
		</Sheet.Header>
		<div class="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
			{#if telemetry}
				<QuestionStudioTelemetryStrip {telemetry} />
			{/if}

			<QuestionStudioCoveragePanel
				rows={coverage}
				{job}
				{topReject}
				bind:open={coverageOpen}
				onSelect={(i) => {
					pendingTopic = candidates[i]?.topicId;
					diagnosticsOpen = false;
				}}
			/>
			<QuestionStudioActivityTicker
				events={activity?.events ?? []}
				{running}
				bind:expanded={activityExpanded}
			/>
			{#if job?.production?.reasons.length}
				<section class="surface p-3 text-xs">
					<h3 class="mb-2 font-semibold">Why drafts were withheld</h3>
					<ul class="space-y-2 text-foreground/75">
						{#each job.production.reasons as reason, i (i + reason)}<li>{reason}</li>{/each}
					</ul>
				</section>
			{:else if cutRows.length > 0}
				<details class="rounded-2xl px-3 py-2 text-xs text-foreground/50">
					<summary class="cursor-pointer select-none hover:text-foreground/75">
						{cutRows.length}
						{cutRows.length === 1 ? "wasn't" : "weren't"} kept. See why
					</summary>
					<ul class="mt-2 space-y-2 leading-relaxed">
						{#each cutRows as row (row.key)}
							{#if row.kind === 'cut'}
								<li>
									{#if row.slot.topicTitle}
										<span class="font-medium text-foreground/70">{row.slot.topicTitle}:</span>
									{/if}
									{row.reason}
								</li>
							{/if}
						{/each}
					</ul>
				</details>
			{/if}
		</div>
	</Sheet.Content>
</Sheet.Root>
