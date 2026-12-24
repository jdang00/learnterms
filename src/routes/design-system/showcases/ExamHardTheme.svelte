<script lang="ts" module>
	import type { ShowcaseMeta } from '../showcases';

	export const meta: ShowcaseMeta = {
		title: 'ExamHard theme',
		summary: 'Third theme mode: exam-client colors, type and corners over the shared study layout.',
		updated: '2026-12-24',
		sources: [
			'src/styles/examhard.css',
			'src/lib/theme.svelte.ts',
			'src/lib/components/ThemeToggle.svelte',
			'src/lib/components/AnswerOptions.svelte',
			'src/lib/components/study/QuestionCell.svelte',
			'src/lib/components/study/StudyFooter.svelte'
		]
	};
</script>

<script lang="ts">
	import Flag from '@lucide/svelte/icons/flag';
	import AnswerOptions from '#lib/components/AnswerOptions.svelte';
	import QuestionCell from '#lib/components/study/QuestionCell.svelte';
	import StudyFooter from '#lib/components/study/StudyFooter.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { SegmentedControl } from '#lib/components/ui/segmented-control/index.js';
	import ShowcaseSection from '../ShowcaseSection.svelte';
	import { navigatorItems, OptionsFixture } from './studyFixtures.svelte';

	let answering = $state(new OptionsFixture(['b'], ['c']));
	let reviewed = $state(new OptionsFixture(['a'], [], true));

	let current = $state(2);
	const items = navigatorItems(10);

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
		title="Question circles"
		note="Answered fills dark, current gets the blue ring, flagged shows a pennant."
	>
		<div class="flex flex-wrap gap-4">
			{#each items as item, index (item.id)}
				<QuestionCell
					number={index + 1}
					status={item.status}
					flagged={item.flagged}
					current={index === current}
					onclick={() => (current = index)}
				/>
			{/each}
		</div>
	</ShowcaseSection>

	<ShowcaseSection title="Footer" note="Previous and Next are pills; Flag turns amber when set.">
		<StudyFooter
			label="Example controls"
			previous={{ run: () => (current -= 1), disabled: current === 0 }}
			next={{ run: () => (current += 1), disabled: current === items.length - 1 }}
		>
			<Button variant="outline" tone="neutral" class="h-11">Clear</Button>
			<Button
				variant="outline"
				shape="circle"
				class="size-11"
				data-command="flag"
				aria-pressed={flagged}
				aria-label="Flag for review"
				onclick={() => (flagged = !flagged)}
			>
				<Flag size={18} />
			</Button>
		</StudyFooter>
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
