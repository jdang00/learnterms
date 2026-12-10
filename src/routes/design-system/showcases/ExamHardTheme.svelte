<script lang="ts" module>
	import type { ShowcaseMeta } from '../showcases';

	export const meta: ShowcaseMeta = {
		title: 'ExamHard theme',
		summary:
			'Third theme mode that restyles quiz and test surfaces after the exam client students test in.',
		updated: '2026-12-09',
		sources: [
			'src/styles/examhard.css',
			'src/lib/theme.svelte.ts',
			'src/lib/components/ThemeToggle.svelte',
			'src/lib/components/AnswerOptions.svelte',
			'src/lib/tests/AttemptNavigator.svelte'
		]
	};
</script>

<script lang="ts">
	import Flag from '@lucide/svelte/icons/flag';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import AnswerOptions from '#lib/components/AnswerOptions.svelte';
	import AttemptNavigator from '#lib/tests/AttemptNavigator.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { SegmentedControl } from '#lib/components/ui/segmented-control/index.js';
	import type { AttemptRunnerState } from '#lib/tests/attempt.svelte.js';
	import ShowcaseSection from '../ShowcaseSection.svelte';

	const OPTIONS = [
		{ id: 'a', text: 'Only epinephrine is involved in the fight-or-flight response.' },
		{ id: 'b', text: 'Norepinephrine acts mainly on alpha receptors to hold blood pressure.' },
		{ id: 'c', text: 'Norepinephrine is released only during stress.' },
		{ id: 'd', text: 'Epinephrine is inhibitory at every receptor.' }
	];

	class OptionsFixture {
		selected = $state<string[]>([]);
		eliminated = $state<string[]>([]);
		showSolution = $state(false);
		solutionAutoRevealed = false;
		constructor(selected: string[], eliminated: string[], showSolution = false) {
			this.selected = selected;
			this.eliminated = eliminated;
			this.showSolution = showSolution;
		}
		getOrderedOptions = () => OPTIONS;
		isOptionSelected = (id: string) => this.selected.includes(id);
		isOptionEliminated = (id: string) => this.eliminated.includes(id);
		isCorrect = (id: string) => id === 'b';
		toggleOption = (id: string) => {
			this.selected = this.selected.includes(id) ? [] : [id];
		};
		toggleElimination = (id: string) => {
			this.eliminated = this.eliminated.includes(id)
				? this.eliminated.filter((x) => x !== id)
				: [...this.eliminated, id];
		};
	}

	let answering = $state(new OptionsFixture(['b'], ['c']));
	let reviewed = $state(new OptionsFixture(['a'], [], true));

	let current = $state(2);
	const items = Array.from({ length: 10 }, (_, i) => ({ _id: `q${i}` }));
	const responses: Record<string, { isFlagged: boolean; answered: boolean }> = {
		q0: { isFlagged: true, answered: true },
		q1: { isFlagged: false, answered: true },
		q4: { isFlagged: true, answered: false },
		q5: { isFlagged: false, answered: true }
	};
	const runner = $derived({
		bundle: { items },
		responses,
		currentIndex: current,
		scrollRequest: 0,
		isAnswered: (item: { _id: string }) => responses[item._id]?.answered ?? false,
		jumpToQuestion: (index: number) => (current = index)
	} as unknown as AttemptRunnerState);

	let flagged = $state(false);
	let view = $state('all');
</script>

<ShowcaseSection
	title="Theme picker"
	note="Light, Dark and ExamHard; the choice persists per device."
>
	<ThemeToggle />
</ShowcaseSection>

<div data-theme="examhard" class="space-y-10 bg-background text-foreground">
	<ShowcaseSection
		title="Answer options"
		note="Pill rows; selection tints blue, crossed-out rows dim."
	>
		<AnswerOptions qs={answering} currentlySelected={answering.selected} />
	</ShowcaseSection>

	<ShowcaseSection title="Answer options after submit">
		<AnswerOptions qs={reviewed} currentlySelected={reviewed.selected} allowElimination={false} />
	</ShowcaseSection>

	<ShowcaseSection
		title="Question navigator"
		note="Answered fills dark, current gets the blue ring, flagged shows a pennant. In the runner it becomes a fixed left column on wide screens."
	>
		<div class="[&_[data-exam-nav]]:flex">
			<AttemptNavigator {runner} />
		</div>
	</ShowcaseSection>

	<ShowcaseSection
		title="Footer controls"
		note="Previous and Next pills; Flag turns amber when set."
	>
		<div data-dock="phone" class="flex flex-wrap items-center gap-3 p-4">
			<Button variant="outline" size="sm">Clear</Button>
			<Button
				variant="outline"
				shape="circle"
				size="sm"
				data-command="flag"
				aria-pressed={flagged}
				aria-label="Flag for review"
				onclick={() => (flagged = !flagged)}
			>
				<Flag size={16} />
			</Button>
			<span class="flex-1"></span>
			<Button variant="outline" data-command="previous" data-display="both">
				<ChevronLeft size={16} /> Previous
			</Button>
			<Button data-command="next" data-display="both">
				Next <ChevronRight size={16} />
			</Button>
		</div>
	</ShowcaseSection>

	<ShowcaseSection title="Primitives" note="Square 4px corners, Arial, flat fills.">
		<div class="flex flex-wrap items-center gap-3">
			<Button>Submit</Button>
			<Button variant="outline">Cancel</Button>
			<Button tone="success" variant="soft">Saved</Button>
			<Badge>Flagged</Badge>
			<Badge tone="success" variant="soft">Correct</Badge>
			<SegmentedControl
				bind:value={view}
				options={[
					{ value: 'all', label: 'All' },
					{ value: 'flagged', label: 'Flagged' },
					{ value: 'unanswered', label: 'Unanswered' }
				]}
			/>
		</div>
	</ShowcaseSection>
</div>
