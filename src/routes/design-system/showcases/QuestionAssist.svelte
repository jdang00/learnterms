<script lang="ts" module>
	import type { ShowcaseMeta } from '../showcases';

	export const meta: ShowcaseMeta = {
		title: 'Question AI assist',
		summary:
			'Draft with AI in the options header: one line of live progress, a details card that stays open, then Undo.',
		updated: '2026-12-04',
		sources: [
			'src/lib/admin/questions/editor/QuestionAssistPanel.svelte',
			'src/lib/admin/questions/editor/QuestionAssistControl.svelte',
			'src/lib/admin/questions/editor/questionAssist.svelte.ts',
			'src/convex/questionAssist/loop.ts'
		]
	};
</script>

<script lang="ts">
	import QuestionAssistPanel, {
		type AssistRunView
	} from '#lib/admin/questions/editor/QuestionAssistPanel.svelte';
	import type { Id } from '../../../convex/_generated/dataModel';
	import ShowcaseSection from '../ShowcaseSection.svelte';

	const started = 1_796_400_000_000;
	const search = {
		id: 'search-0',
		kind: 'search',
		label: 'Found 8 matching pages',
		detail: 'Lecture 7 Arteriolar Diseases, Cardiovascular and Hematologic',
		items: [
			'Lecture 7 Arteriolar Diseases · p. 50–53',
			'Cardiovascular and Hematologic · p. 22, 24',
			'HEENT Physical Exam · p. 9'
		],
		status: 'done'
	} satisfies AssistRunView['steps'][number];
	const result: NonNullable<AssistRunView['result']> = {
		distractors: [
			'Cotton-wool spots',
			'Flame-shaped hemorrhages',
			'Neovascularization of the disc'
		],
		rationaleMode: 'replace',
		rationale: '',
		coverage: 'full',
		quotes: ['indicating intact choroidal circulation'],
		unverifiedQuotes: [],
		sources: [
			{
				sourceDocumentId: 'kd7e1z0a44m8d47y6srcsa6bxn8eremg' as Id<'contentLib'>,
				sourceTitle: 'Lecture 7 Arteriolar Diseases',
				sourcePageNumbers: [52, 53]
			},
			{
				sourceDocumentId: 'kd7e1z0a44m8d47y6srcsa6bxn8erem2' as Id<'contentLib'>,
				sourceTitle: 'Fundus Photography Atlas',
				sourcePageNumbers: [8]
			}
		]
	};
	const write = (label: string, status: 'active' | 'done') =>
		({ id: 'write', kind: 'write', label, status }) satisfies AssistRunView['steps'][number];

	const runs: Record<string, AssistRunView> = {
		searching: {
			status: 'running',
			startedAt: started,
			steps: [
				{ id: 'search-0', kind: 'search', label: 'Searching course material', status: 'active' }
			]
		},
		writing: {
			status: 'running',
			startedAt: started,
			steps: [
				search,
				{
					id: 'search-1',
					kind: 'search',
					label: 'Searched “Roth spots endocarditis”',
					detail: '2 matches',
					items: ['Cardiovascular and Hematologic · p. 31, 32'],
					status: 'done'
				},
				{
					id: 'read-1',
					kind: 'read',
					label: 'Read Lecture 7 Arteriolar Diseases',
					detail: 'p. 52–53',
					status: 'done'
				},
				write('Writing 3 options and the rationale', 'active')
			]
		},
		revising: {
			status: 'running',
			startedAt: started,
			steps: [
				search,
				write('Writing 3 options and the rationale', 'active'),
				{
					id: 'check',
					kind: 'check',
					label: 'Revising',
					detail: '1 fix',
					items: ['Quote didn’t match the material: “pale, swollen inner retina”'],
					status: 'active'
				}
			]
		},
		done: {
			status: 'done',
			startedAt: started,
			finishedAt: started + 4400,
			model: 'claude-sonnet-5-5',
			costUsd: 0.0057,
			result,
			steps: [search, write('Wrote 3 options and the rationale', 'done')]
		},
		selectMultiple: {
			status: 'done',
			startedAt: started,
			finishedAt: started + 5200,
			model: 'claude-sonnet-5-5',
			costUsd: 0.0061,
			hadRationale: true,
			result: {
				...result,
				distractors: ['Timolol', 'Brimonidine', 'Dorzolamide', 'Latanoprost', 'Netarsudil'],
				rationaleMode: 'append',
				quotes: [],
				sources: [
					{ ...result.sources![0], sourceTitle: 'Glaucoma Pharmacology', sourcePageNumbers: [14] }
				]
			},
			steps: [search, write('Wrote 5 options and the rationale', 'done')]
		},
		warnings: {
			status: 'done',
			startedAt: started,
			finishedAt: started + 9100,
			model: 'claude-sonnet-5-5',
			costUsd: 0.0204,
			hadRationale: true,
			result: {
				...result,
				sources: undefined,
				coverage: 'none',
				quotes: ['pale retina with a cherry red fovea'],
				unverifiedQuotes: ['pale retina with a cherry red fovea']
			},
			steps: [
				{
					...search,
					label: 'No matching pages',
					detail: undefined,
					items: undefined,
					status: 'error'
				},
				{
					id: 'check',
					kind: 'check',
					label: 'Revised',
					items: ['Mentioned the source instead of stating facts'],
					status: 'done'
				},
				write('Wrote 3 options and the rationale', 'done')
			]
		}
	};
	const noop = () => {};
</script>

{#snippet header(run: AssistRunView | null, error: string | null = null)}
	<div class="flex max-w-xl items-center justify-between gap-2 border-b border-border pb-2">
		<div class="label-caps shrink-0">Options</div>
		<QuestionAssistPanel
			{run}
			{error}
			onUndo={run?.status === 'done' ? noop : undefined}
			onDismiss={noop}
			onRetry={error ? noop : undefined}
		/>
	</div>
{/snippet}

<ShowcaseSection
	title="Starting"
	note="The run is being created. Click any status to see every step."
>
	{@render header(null)}
</ShowcaseSection>

<ShowcaseSection title="Searching">{@render header(runs.searching)}</ShowcaseSection>

<ShowcaseSection title="Writing">{@render header(runs.writing)}</ShowcaseSection>

<ShowcaseSection title="Revising" note="A check sent the draft back once.">
	{@render header(runs.revising)}
</ShowcaseSection>

<ShowcaseSection
	title="Done"
	note="The draft is already in the form. Click the line for the details card; it stays open until closed."
>
	{@render header(runs.done)}
</ShowcaseSection>

<ShowcaseSection
	title="Select multiple, five new options"
	note="Every correct answer stays as marked; it continued the curator’s rationale."
>
	{@render header(runs.selectMultiple)}
</ShowcaseSection>

<ShowcaseSection title="Done with warnings" note="Warnings lead the details card.">
	{@render header(runs.warnings)}
</ShowcaseSection>

<ShowcaseSection title="Failed">
	{@render header(null, 'Too many AI drafts in a row. Try again in a few minutes.')}
</ShowcaseSection>
