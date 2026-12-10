<script lang="ts" module>
	import type { ShowcaseMeta } from '../showcases';

	export const meta: ShowcaseMeta = {
		title: 'Test builder',
		summary:
			'New practice test as one editable sentence: drag numbers sideways, tap words for choices, pick modules below.',
		updated: '2026-12-09',
		sources: [
			'src/lib/components/test-builder/TestBuilderView.svelte',
			'src/lib/components/test-builder/TestSentence.svelte',
			'src/lib/components/test-builder/SentenceNumber.svelte',
			'src/lib/components/test-builder/ModuleShelf.svelte',
			'src/lib/components/test-builder/testBuilder.svelte.ts'
		]
	};
</script>

<script lang="ts">
	import TestBuilderView from '#lib/components/test-builder/TestBuilderView.svelte';
	import {
		TestBuilderState,
		type PoolSummary
	} from '#lib/components/test-builder/testBuilder.svelte.js';
	import type { RecentAttempt } from '#lib/components/test-builder/RecentTests.svelte';
	import ShowcaseSection from '../ShowcaseSection.svelte';
	import { fixtureAttempts, fixtureInput, fixtureSummary } from './testBuilderFixtures.js';

	function makeBuilder(setup?: (builder: TestBuilderState) => void) {
		const builder = new TestBuilderState(() => fixtureInput);
		setup?.(builder);
		return builder;
	}

	const quiz = makeBuilder((b) => b.toggleTag(fixtureInput.tagCollections[0]._id));
	const empty = makeBuilder();
	const flagged = makeBuilder((b) => {
		b.toggleTag(fixtureInput.tagCollections[0]._id);
		b.source = 'flagged';
		b.count = 50;
		b.timed = false;
		b.shuffleOptions = false;
	});

	const summaryFor = (builder: TestBuilderState): PoolSummary =>
		fixtureSummary(builder.selectedModuleIds, builder.source, builder.types);

	let starting = $state(false);
	function fakeStart() {
		starting = true;
		setTimeout(() => (starting = false), 1200);
	}

	const attempts: RecentAttempt[] = fixtureAttempts;
</script>

{#snippet frame(builder: TestBuilderState, error: string | null = null)}
	<div class="-m-4 h-[40rem] overflow-hidden sm:-m-6">
		<TestBuilderView
			{builder}
			summary={summaryFor(builder)}
			{attempts}
			backHref="#"
			backLabel="Ocular Disease II"
			{starting}
			{error}
			onStart={fakeStart}
		/>
	</div>
{/snippet}

<ShowcaseSection
	title="Quiz 4 picked"
	note="Tap a tag to pull in its modules; the sentence names it."
>
	{@render frame(quiz)}
</ShowcaseSection>

<ShowcaseSection
	title="Nothing picked"
	note="The module phrase turns amber and Start waits for a module."
>
	{@render frame(empty)}
</ShowcaseSection>

<ShowcaseSection
	title="Asking for more than exists"
	note="Flagged only, 50 asked: the count caps at what matches and turns amber."
>
	{@render frame(flagged, null)}
</ShowcaseSection>

<ShowcaseSection title="Phone" note="Same sentence at phone width; Start moves to a bottom bar.">
	<div class="mx-auto w-[390px] max-w-full">
		{@render frame(makeBuilder((b) => b.toggleTag(fixtureInput.tagCollections[2]._id)))}
	</div>
</ShowcaseSection>
