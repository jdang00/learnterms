<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { useQuery, useConvexClient } from 'convex-svelte';
	import { api } from '../../../../../convex/_generated/api';
	import type { Id } from '../../../../../convex/_generated/dataModel';
	import { getErrorText } from '#lib/utils/errorHandling.js';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { LoadingState } from '#lib/components/ui/spinner/index.js';
	import TestBuilderView from '#lib/components/test-builder/TestBuilderView.svelte';
	import { TestBuilderState } from '#lib/components/test-builder/testBuilder.svelte.js';

	let { data } = $props();

	const client = useConvexClient();
	const classId = $derived(page.params.classId as Id<'class'>);
	const builderQuery = $derived(data.builder);
	const builderData = $derived(builderQuery?.data);

	const builder = new TestBuilderState(() => ({
		modules: builderData?.modules ?? [],
		tagCollections: builderData?.tagCollections ?? [],
		maxQuestions: builderData?.limits.maxQuestionsPerAttempt ?? 100
	}));

	const classDashboardHref = $derived.by(() => {
		const href = resolve('/classes');
		return classId ? `${href}?classId=${encodeURIComponent(String(classId))}` : href;
	});

	// Module taps come in bursts; wait for them to settle before asking for a new count.
	let poolModuleIds = $state<Id<'module'>[]>([]);
	$effect(() => {
		const next = [...builder.selectedModuleIds].sort();
		const handle = setTimeout(() => (poolModuleIds = next), 250);
		return () => clearTimeout(handle);
	});

	const summaryQuery = useQuery(
		api.tests.builder.getEligibleQuestionPoolSummary,
		() =>
			classId && poolModuleIds.length > 0
				? {
						classId,
						moduleIds: poolModuleIds,
						sourceFilter: builder.source,
						questionTypes: builder.types
					}
				: 'skip',
		{ keepPreviousData: true }
	);
	const summary = $derived(poolModuleIds.length > 0 ? summaryQuery.data : undefined);
	const summaryLoading = $derived(
		builder.selectedModuleIds.length > 0 &&
			(summaryQuery.isLoading ||
				[...builder.selectedModuleIds].sort().join() !== poolModuleIds.join())
	);

	const attempts = $derived(
		(data.attempts?.data ?? []).map((attempt) => ({
			...attempt,
			href:
				attempt.status === 'in_progress' || !attempt.resultSummary
					? resolve('/classes/[classId]/tests/[attemptId]', { classId, attemptId: attempt._id })
					: resolve('/classes/[classId]/tests/[attemptId]/results', {
							classId,
							attemptId: attempt._id
						})
		}))
	);

	let starting = $state(false);
	let createError = $state<string | null>(null);

	async function startTest(questionCount: number) {
		createError = null;
		starting = true;
		try {
			const result = await client.mutation(api.tests.builder.createCustomQuizAttempt, {
				classId,
				...builder.mutationArgs(questionCount)
			});
			await goto(
				resolve('/classes/[classId]/tests/[attemptId]', { classId, attemptId: result.attemptId })
			);
		} catch (error: unknown) {
			createError = getErrorText(error) || 'The test could not be created. Try again.';
		} finally {
			starting = false;
		}
	}
</script>

<main class="h-[calc(100dvh-4rem)]">
	{#if builderQuery?.isLoading}
		<LoadingState class="h-full" />
	{:else if builderData}
		<TestBuilderView
			{builder}
			{summary}
			{summaryLoading}
			{attempts}
			backHref={classDashboardHref}
			backLabel={builderData.class.name}
			{starting}
			error={createError}
			onStart={startTest}
		/>
	{:else}
		<div class="mx-auto max-w-5xl p-4 sm:p-8">
			<Alert.Root tone="error">
				<CircleAlert />
				<Alert.Title>
					{data.loadError ?? builderQuery?.error?.toString() ?? 'This class could not be loaded.'}
				</Alert.Title>
			</Alert.Root>
		</div>
	{/if}
</main>
