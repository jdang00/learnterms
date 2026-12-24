<script lang="ts" module>
	import type { ShowcaseMeta } from '../showcases';

	export const meta: ShowcaseMeta = {
		title: 'Study layout',
		summary:
			'One frame for quizzes, tests and results: questions left, panel right, footer across the bottom.',
		updated: '2026-12-24',
		sources: [
			'src/lib/components/study/StudyShell.svelte',
			'src/lib/components/study/QuestionNavigator.svelte',
			'src/lib/components/study/QuestionCell.svelte',
			'src/lib/components/study/StudyPanel.svelte',
			'src/lib/components/study/StudyFooter.svelte',
			'src/lib/components/QuestionNavigatorSheet.svelte',
			'src/lib/components/AnswerOptions.svelte'
		]
	};
</script>

<script lang="ts">
	import Flag from '@lucide/svelte/icons/flag';
	import AnswerOptions from '#lib/components/AnswerOptions.svelte';
	import MobileStudyBar from '#lib/components/MobileStudyBar.svelte';
	import QuestionNavigatorSheet from '#lib/components/QuestionNavigatorSheet.svelte';
	import QuestionCell from '#lib/components/study/QuestionCell.svelte';
	import QuestionNavigator from '#lib/components/study/QuestionNavigator.svelte';
	import StudyFooter from '#lib/components/study/StudyFooter.svelte';
	import StudyPanel from '#lib/components/study/StudyPanel.svelte';
	import StudyShell from '#lib/components/study/StudyShell.svelte';
	import { STATUS_LABEL, type NavigatorStatus } from '#lib/components/study/navigator.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Progress } from '#lib/components/ui/progress/index.js';
	import ShowcaseSection from '../ShowcaseSection.svelte';
	import { navigatorItems, OptionsFixture } from './studyFixtures.svelte';

	const items = navigatorItems(28);
	const answered = items.filter((item) => item.status !== 'unanswered').length;
	const statuses = Object.entries(STATUS_LABEL) as [NavigatorStatus, string][];

	let current = $state(2);
	let sheetOpen = $state(false);
	let answering = $state(new OptionsFixture(['b'], ['c']));
	let reviewed = $state(new OptionsFixture(['a'], [], true));
</script>

<ShowcaseSection
	title="Shell"
	note="From lg up the column and panel show. Below that the top bar and question sheet replace them."
>
	<div class="h-[40rem] overflow-hidden rounded-xl border border-border">
		<StudyShell>
			{#snippet header()}
				<MobileStudyBar
					title="Autonomic Drugs"
					emoji="💊"
					subtitle="Question {current + 1} of {items.length}"
					onback={() => {}}
					onnavigate={() => (sheetOpen = true)}
				/>
			{/snippet}
			{#snippet navigator()}
				<QuestionNavigator
					{items}
					currentIndex={current}
					onselect={(index) => (current = index)}
					onback={() => {}}
				/>
			{/snippet}
			{#snippet panel()}
				<StudyPanel title="Autonomic Drugs" emoji="💊">
					{#snippet rail()}
						<span class="text-xs font-semibold tabular-nums">{answered}/{items.length}</span>
					{/snippet}
					<div class="space-y-2 text-sm text-muted-foreground">
						<p>{answered} of {items.length} answered</p>
						<Progress value={(answered / items.length) * 100} />
					</div>
				</StudyPanel>
			{/snippet}
			{#snippet footer()}
				<StudyFooter
					label="Example controls"
					arrowKeys={false}
					previous={{ run: () => (current -= 1), disabled: current === 0 }}
					next={{ run: () => (current += 1), disabled: current === items.length - 1 }}
				>
					<Button variant="ghost" tone="neutral" class="h-11">Clear</Button>
					<Button tone="success" class="h-11">Check</Button>
					<Button
						variant="outline"
						tone="warning"
						shape="circle"
						class="size-11"
						aria-label="Flag question"
					>
						<Flag size={18} />
					</Button>
				</StudyFooter>
			{/snippet}
			<div class="space-y-4 p-4">
				<p class="ms-2 text-xl leading-tight font-medium">
					Which statement about the sympathetic response is correct?
				</p>
				<AnswerOptions qs={answering} currentlySelected={answering.selected} />
			</div>
		</StudyShell>
	</div>
	<QuestionNavigatorSheet
		bind:open={sheetOpen}
		title="Autonomic Drugs"
		{items}
		currentIndex={current}
		onselect={(index) => (current = index)}
	/>
</ShowcaseSection>

<ShowcaseSection title="Question states" note="The same cell in the column and the phone sheet.">
	<div class="flex flex-wrap gap-6 text-xs text-muted-foreground">
		{#each statuses as [status, label], index (status)}
			<div class="flex flex-col items-center gap-2">
				<QuestionCell number={index + 1} {status} onclick={() => {}} />
				{label}
			</div>
		{/each}
		<div class="flex flex-col items-center gap-2">
			<QuestionCell number={6} flagged onclick={() => {}} />
			Flagged
		</div>
		<div class="flex flex-col items-center gap-2">
			<QuestionCell number={7} current onclick={() => {}} />
			Current
		</div>
	</div>
</ShowcaseSection>

<ShowcaseSection title="Answer options after submit">
	<AnswerOptions qs={reviewed} currentlySelected={reviewed.selected} allowElimination={false} />
</ShowcaseSection>
