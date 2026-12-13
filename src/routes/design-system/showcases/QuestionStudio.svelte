<script lang="ts" module>
	import type { ShowcaseMeta } from '../showcases';
	export const meta: ShowcaseMeta = {
		title: 'Question Studio',
		summary: 'Review evidence, skip a draft, fill a gap and publish only after confirmation.',
		updated: '2026-12-13',
		sources: [
			'src/lib/admin/question-studio/QuestionStudioNotice.svelte',
			'src/lib/admin/question-studio/QuestionStudioOpenRuns.svelte',
			'src/lib/admin/question-studio/QuestionStudioCoverage.svelte',
			'src/lib/admin/question-studio/QuestionStudioRelated.svelte',
			'src/lib/admin/question-studio/QuestionStudioYield.svelte',
			'src/lib/admin/question-studio/QuestionStudioContextMeter.svelte',
			'src/lib/admin/question-studio/QuestionStudioTelemetryStrip.svelte',
			'src/lib/admin/question-studio/QuestionStudioPassage.svelte',
			'src/lib/admin/question-studio/QuestionStudioWhyThis.svelte',
			'src/lib/admin/question-studio/QuestionStudioRunStage.svelte',
			'src/lib/admin/question-studio/QuestionStudioPublish.svelte',
			'src/lib/admin/question-studio/QuestionStudioCandidateInspector.svelte',
			'src/convex/questionStudio/workflow.ts'
		]
	};
</script>

<script lang="ts">
	import ShowcaseSection from '../ShowcaseSection.svelte';
	import { HARNESS_VERSION } from '../../../convex/questionStudio/version';
	import QuestionStudioContextMeter from '#lib/admin/question-studio/QuestionStudioContextMeter.svelte';
	import QuestionStudioNotice from '#lib/admin/question-studio/QuestionStudioNotice.svelte';
	import QuestionStudioRelated from '#lib/admin/question-studio/QuestionStudioRelated.svelte';
	import QuestionStudioCoverage from '#lib/admin/question-studio/QuestionStudioCoverage.svelte';
	import QuestionStudioOpenRuns from '#lib/admin/question-studio/QuestionStudioOpenRuns.svelte';
	import QuestionStudioRunStage from '#lib/admin/question-studio/QuestionStudioRunStage.svelte';
	import QuestionStudioCandidateModal from '#lib/admin/question-studio/QuestionStudioCandidateModal.svelte';
	import { SegmentedControl } from '#lib/components/ui/segmented-control/index.js';
	import {
		buildRunRows,
		runTelemetry,
		type AgentJob,
		type CandidateReview
	} from '#lib/admin/question-studio/questionStudioRun.js';
	import type { CandidateQuestion } from '#lib/admin/question-studio/questionStudioTypes.js';
	import type { Id } from '../../../convex/_generated/dataModel';
	import { runBudget } from '../../../convex/questionStudio/questionTypes';

	let overlaps = $state([0, 1]);
	const pageStats = Array.from({ length: 16 }, (_, i) => ({
		pageNumber: i + 1,
		characters: i === 0 ? 0 : 250
	}));
	let chosen = $state(pageStats.map((p) => p.pageNumber));
	const jobId = 'sample-review' as Id<'questionStudioJobs'>;
	const secondId = 'sample-active' as Id<'questionStudioJobs'>;
	const moduleTitle = 'Optics lab';
	const source = 'Thin lenses and prisms';
	const now = 1797110000000;
	const examples = [
		{
			name: 'Lens power',
			type: 'learn',
			page: 8,
			stem: 'Which focal length corresponds to a +4.00 D thin lens in air?',
			options: ['+0.25 m', '+0.50 m', '+2.00 m', '+4.00 m'],
			answer: 0,
			rule: 'Convert lens power to focal length in meters.',
			quote:
				'Power in diopters equals the reciprocal of the focal length in meters. A positive lens has positive focal length.',
			rationale:
				'Take the reciprocal of the lens power. A +4.00 D lens has a focal length of +0.25 m. A +0.50 m focal length would correspond to +2.00 D.'
		},
		{
			name: 'Prism displacement',
			type: 'clinical',
			page: 12,
			stem: 'A patient sees two targets 6 cm apart on a screen 3 m away. How many prism diopters correspond to this separation?',
			options: ['1 Δ', '2 Δ', '3 Δ', '6 Δ'],
			answer: 1,
			rule: 'Apply a prism displacement measurement at a new test distance.',
			quote:
				'One prism diopter displaces a ray by 1 cm at 1 m. Displacement scales with test distance.',
			rationale:
				'Divide the separation in centimeters by the distance in meters. At 3 m, 2 Δ produces 6 cm of displacement. A value of 6 Δ would fit a 1 m test distance.'
		},
		{
			name: 'Combined lenses',
			type: 'criticalThinking',
			page: 14,
			stem: 'Two thin lenses in contact have powers of +5.00 D and −3.00 D. Where do parallel rays focus relative to the pair?',
			options: ['0.125 m behind', '0.125 m in front', '0.50 m behind', '0.50 m in front'],
			answer: 2,
			rule: 'Combine signed powers and infer focus location.',
			quote:
				'Thin lenses in contact add in signed power. Positive power focuses incoming parallel light behind the lens. Focal length in meters equals the reciprocal of power in diopters.',
			rationale:
				'The signed sum is +2.00 D. Its reciprocal gives 0.50 m, and the positive sign puts the focus behind the lenses. A distance of 0.125 m would result from adding the magnitudes and ignoring the negative sign.'
		}
	] as const;
	const bank: CandidateQuestion[] = examples.map((q, i) => ({
		type: 'multiple_choice',
		questionType: q.type,
		stem: q.stem,
		options: [...q.options],
		correctAnswers: [q.options[q.answer]],
		rationale: q.rationale,
		topicId: 'topic' + i,
		topicTitle: q.name,
		objective: q.rule,
		sourcePageNumbers: [q.page],
		sourceCitations: [
			{
				citationId: 'p' + q.page + 'c0',
				pageNumber: q.page,
				noteFile: source,
				chunkIndex: 0,
				chunkTitle: q.name,
				quote: '### ' + q.name + '\n\n' + q.quote,
				anchor: q.quote.split('.')[0]
			}
		],
		duplicateRisk: i === 1 ? 'medium' : 'low',
		similarQuestionIds: [],
		metadata: {
			model: 'fixture',
			reviewMode: 'independent',
			sourceDocumentId: 'fixture' as Id<'contentLib'>,
			...(i === 2 ? { curatorEditedAt: now } : {})
		}
	}));
	const states = ['Planning', 'Refilling', 'Partial', 'Ready', 'Saved', 'Failed'];
	let phase = $state('Partial');
	let selected = $state<Set<number>>(new Set());
	let saved = $state<Set<number>>(new Set());
	let skipped = $state<Set<number>>(new Set());
	let active = $state<number | null>(null);
	let note = $state('');
	const failed = $derived(phase === 'Failed');
	const running = $derived(phase === 'Planning' || phase === 'Refilling');
	const candidates = $derived(
		failed || phase === 'Planning' ? [] : phase === 'Refilling' ? bank.slice(0, 1) : bank
	);
	const partial = $derived(phase === 'Partial' || running || failed);
	const reviews = $derived(
		candidates.map((_, candidateIndex): CandidateReview => ({
			candidateIndex,
			verdict: candidateIndex === 1 && !running ? 'revise' : 'accept',
			editorialNote:
				candidateIndex === 1 && !running
					? 'Explain why using the 1 m convention directly gives the wrong displacement at 3 m.'
					: undefined,
			revisedStem:
				candidateIndex === 1 && phase === 'Partial'
					? 'A patient reports two images 6 cm apart at a test distance of 3 m. What is the separation in prism diopters?'
					: undefined,
			revisedOptions:
				candidateIndex === 1 && phase === 'Partial' ? ['0.5 Δ', '2 Δ', '6 Δ', '18 Δ'] : undefined,
			revisedRationale:
				candidateIndex === 1 && !running
					? 'At 3 m each prism diopter displaces the target 3 cm. Divide 6 cm by 3 cm per prism diopter to get 2 Δ. Choosing 6 Δ assumes the screen is only 1 m away.'
					: undefined,
			sourceSupport: 'strong',
			answerQuality: 'clear',
			reasons: ['The key is supported by the cited passage.']
		}))
	);
	const usage = {
		calls: 3,
		costKnownCalls: 3,
		costEstimatedCalls: 3,
		failedCalls: 0,
		inputTokens: 6000,
		outputTokens: 2000,
		reasoningTokens: 800,
		latencyMsTotal: 20000,
		costUsd: 0.08
	};
	const job = $derived<AgentJob>({
		_id: jobId,
		_creationTime: now,
		createdAt: now,
		updatedAt: now + 54000,
		kind: 'candidate_generation',
		pending: !failed && phase !== 'Saved',
		status: failed ? 'failed' : running ? 'running' : 'ready',
		model: 'fixture',
		requestedCount: partial ? 4 : 3,
		moduleId: 'module' as Id<'module'>,
		cohortId: 'cohort' as Id<'cohort'>,
		createdByUserId: 'owner' as Id<'users'>,
		documentId: 'fixture' as Id<'contentLib'>,
		requestedCounts: { learn: 1, clinical: partial ? 2 : 1, criticalThinking: 1 },
		statusText: failed
			? 'No readable text. Select other pages.'
			: phase === 'Planning'
				? 'Finding uncovered decisions in your source.'
				: running
					? 'Filling gaps with 3 distinct objectives.'
					: partial
						? '3 of 4 ready. Select more material for 1 clinical question.'
						: '3 ready for review.',
		production: {
			harnessVersion: HARNESS_VERSION,
			workflowId: 'example',
			editorial:
				running || failed
					? undefined
					: { checked: partial ? 2 : 3, flaggedIndexes: [1], suggestions: 1 },
			supportPages:
				phase === 'Planning' || failed
					? undefined
					: { learn: [7, 8, 9], clinical: [10, 11, 12], criticalThinking: [13, 14, 15, 16] },
			round: phase === 'Planning' ? 0 : 2,
			attempted: 5,
			withheld: 2,
			reserve: [],
			reservedUsd: 0,
			budgetUsd: runBudget(partial ? 4 : 3),
			reasons: [
				'Repeated coverage of prism displacement.',
				'The rationale did not explain why the other choices were wrong.'
			]
		},
		usage:
			!failed && phase !== 'Planning'
				? {
						...usage,
						costUsd: 0.2,
						calls: 6,
						costKnownCalls: 6,
						costEstimatedCalls: 6,
						inputTokens: 12000,
						outputTokens: 4000,
						reasoningTokens: 1600,
						latencyMsTotal: 40000,
						byStage: [
							{ ...usage, stage: 'draft', costUsd: 0.12 },
							{ ...usage, stage: 'grounding' }
						]
					}
				: undefined,
		blockedDuplicateCount: 1,
		candidates,
		savedCandidateIndexes: [...saved],
		skippedCandidateIndexes: [...skipped]
	});
	const rows = $derived(buildRunRows({ job, candidates, reviews, savedIndexes: saved }));

	function show(next: string) {
		phase = next;
		selected = new Set();
		saved = new Set(next === 'Saved' ? [0, 1, 2] : []);
		skipped = new Set();
		active = null;
		note = '';
	}
	function toggle(i: number) {
		if (!saved.has(i) && !skipped.has(i))
			selected = new Set(selected.has(i) ? [...selected].filter((v) => v !== i) : [...selected, i]);
	}
	function skip(i: number) {
		skipped = new Set(skipped.has(i) ? [...skipped].filter((v) => v !== i) : [...skipped, i]);
		selected = new Set([...selected].filter((v) => v !== i));
	}
	function navigate(direction: 'prev' | 'next') {
		active = Math.max(
			0,
			Math.min(candidates.length - 1, (active ?? 0) + (direction === 'next' ? 1 : -1))
		);
	}
</script>

<ShowcaseSection
	title="Source coverage"
	note="Check class and module coverage before assigning more work. Try narrowing the selection and undoing it."
>
	<QuestionStudioContextMeter {pageStats} selectedPageNumbers={chosen} track />
	<QuestionStudioCoverage
		inventory={{
			moduleCount: 37,
			relatedCount: 3,
			courseCount: 126,
			relatedLimited: false,
			pending: 2,
			assigned: 3,
			room: 113,
			launchWarning:
				phase === 'Failed'
					? 'This module has 8 open runs. Finish or close a run here, or choose another module.'
					: undefined,
			pages: [
				{ page: 2, saved: 2, pending: 0, active: false },
				{ page: 3, saved: 2, pending: 0, active: false },
				{ page: 8, saved: 0, pending: 1, active: false },
				{ page: 9, saved: 0, pending: 1, active: true },
				{ page: 11, saved: 0, pending: 0, active: true }
			]
		}}
		{pageStats}
		selected={chosen}
		onSelect={(pages) => (chosen = pages)}
	/>
</ShowcaseSection>
<ShowcaseSection
	title="Related questions"
	note="See a potential repeat beside a different decision about the same concept."
>
	<QuestionStudioRelated
		index={1}
		example={[
			{
				origin: 'Published',
				pages: [12],
				risk: 'medium',
				stem: 'A prism moves an image 8 cm at 4 m. What is its power?',
				answer: '2 Δ'
			},
			{
				origin: 'Other open run',
				pages: [12, 13],
				risk: 'low',
				stem: 'Which direction does the apparent image shift relative to the base of the prism?',
				answer: 'Toward the apex'
			}
		]}
	/>
	<QuestionStudioRelated index={2} example={[]} />
</ShowcaseSection>
<ShowcaseSection
	title="Open runs"
	note="Resume a review or inspect work in progress. These examples use fictional data."
>
	<QuestionStudioOpenRuns
		runs={[
			{
				jobId,
				module: moduleTitle,
				source,
				requested: 4,
				harnessVersion: HARNESS_VERSION,
				costUsd: 0.08,
				partialCost: false,
				ready: 3,
				saved: 0,
				skipped: 0,
				createdAt: now,
				status: 'ready'
			},
			{
				jobId: secondId,
				module: 'Visual perception',
				source: 'Spatial frequency',
				requested: 20,
				harnessVersion: HARNESS_VERSION,
				costUsd: 0.26,
				partialCost: true,
				ready: 11,
				saved: 0,
				skipped: 0,
				createdAt: now,
				status: 'running'
			}
		]}
		onOpen={(id) => show(id === jobId ? 'Partial' : 'Refilling')}
	/>
</ShowcaseSection>

<ShowcaseSection
	title="Save conflict"
	note="Open a conflicting question in the example below, or leave it out of the next save."
>
	{#if overlaps.length}
		<QuestionStudioNotice
			message=""
			conflicts={overlaps}
			onSelect={(i) => {
				show('Ready');
				active = i;
			}}
			onRemove={() => {
				overlaps = [];
				selected = new Set([2]);
			}}
			onDismiss={() => (overlaps = [])}
		/>
	{:else}
		<button class="text-sm text-primary-ink underline" onclick={() => (overlaps = [0, 1])}
			>Reset example</button
		>
	{/if}
</ShowcaseSection>
<ShowcaseSection
	title="Review a batch"
	note="The second draft has related coverage. The third has a curator edit. Changes here stay local to the example."
>
	<div class="mb-4 overflow-x-auto">
		<SegmentedControl
			aria-label="Run phase"
			value={phase}
			options={states.map((value) => ({ value, label: value }))}
			onValueChange={show}
		/>
	</div>
	{#if note}<p role="status" class="mb-3 text-sm text-primary-ink">{note}</p>{/if}
	{#if failed}<p class="mb-3 text-sm text-error-ink">{job.statusText}</p>{/if}
	<div class="h-[43rem]">
		<QuestionStudioRunStage
			{job}
			{rows}
			{candidates}
			{reviews}
			selectedCandidateIndexes={selected}
			publishExample={{
				high: phase === 'Partial' && selected.has(1) ? [1] : [],
				medium: selected.has(0) ? [0] : [],
				limited: phase === 'Partial'
			}}
			savedIndexes={saved}
			selectedIndex={active}
			isSaving={false}
			isReady={job.status === 'ready'}
			{moduleTitle}
			savedDraftsLink={null}
			telemetry={runTelemetry({ job, candidates, reviews, now: now + 54000 })}
			onSelectCandidate={(i) => (active = i)}
			onToggleCandidate={toggle}
			onSkip={job.status === 'ready' ? skip : undefined}
			onSelectAllCandidates={(yes) =>
				(selected = new Set(
					Array.isArray(yes)
						? yes
						: yes
							? candidates.map((_, i) => i).filter((i) => !saved.has(i) && !skipped.has(i))
							: []
				))}
			onSaveSelected={(status) => {
				saved = new Set([...saved, ...selected]);
				note =
					status === 'draft'
						? 'Saved privately in this example.'
						: 'Publication confirmed in this example.';
				selected = new Set();
			}}
			onFill={() => show('Refilling')}
			onStartNewRun={() => show('Planning')}
			onNavigateCandidate={navigate}
		/>
	</div>
	<QuestionStudioCandidateModal
		{job}
		{candidates}
		{reviews}
		savedIndexes={saved}
		selectedCandidateIndexes={selected}
		bind:selectedCandidateIndex={active}
		onToggleCandidate={toggle}
		onSkip={job.status === 'ready' ? skip : undefined}
		onNavigateCandidate={navigate}
	/>
</ShowcaseSection>
