<script lang="ts">
	import { LoadingState } from '#lib/components/ui/spinner/index.js';
	import { provideStudyToolContext } from '#lib/analytics/studyToolContext.js';
	import QuestionNotesTool from './question-notes/QuestionNotesTool.svelte';
	import CalculatorTool from './calculator/CalculatorTool.svelte';
	import HighlightedStem from './HighlightedStem.svelte';
	import QuizSideBar from '#lib/components/QuizSideBar.svelte';
	import AnswerOptions from '#lib/components/AnswerOptions.svelte';
	import FillInTheBlank from '#lib/components/FillInTheBlank.svelte';
	import FreeResponse from './FreeResponse.svelte';
	import Matching from '#lib/components/matching/Matching.svelte';
	import QuizFooter from '#lib/components/quiz-dock/QuizFooter.svelte';
	import QuestionNavigator from '#lib/components/study/QuestionNavigator.svelte';
	import StudyShell from '#lib/components/study/StudyShell.svelte';
	import { moduleNavigatorItems } from '#lib/components/study/navigator.js';
	import { questionSwipe } from '#lib/utils/questionSwipe.js';
	import { cameFrom } from '#lib/utils/backNavigation.js';
	import { goto } from '$app/navigation';
	import QuizShortcuts from '#lib/components/quiz-dock/QuizShortcuts.svelte';
	import {
		createQuizCommands,
		setQuizCommands
	} from '#lib/components/quiz-dock/commands.svelte.js';
	import DockCustomizer from '#lib/components/quiz-dock/DockCustomizer.svelte';
	import {
		DockPreferences,
		setDockPreferences
	} from '#lib/components/quiz-dock/dockPreferences.svelte.js';
	import QuizMobileHeader from '#lib/components/QuizMobileHeader.svelte';
	import { useAuth, useQuery } from 'convex-svelte';
	import { untrack } from 'svelte';
	import { api } from '../../convex/_generated/api';
	import QuestionMediaStrip from '#lib/components/QuestionMediaStrip.svelte';
	import ExamFindings from '#lib/components/exam-findings/ExamFindings.svelte';
	import ErrorDisplay from '#lib/components/ErrorDisplay.svelte';
	import ModuleEmpty from '#lib/components/ModuleEmpty.svelte';
	import Flag from '@lucide/svelte/icons/flag';
	import BookmarkCheck from '@lucide/svelte/icons/bookmark-check';
	import ArrowDownNarrowWide from '@lucide/svelte/icons/arrow-down-narrow-wide';
	import Pencil from '@lucide/svelte/icons/pencil';
	import { QUESTION_TYPES } from '#lib/utils/questionType.js';
	import { isConvexAuthError } from '#lib/utils/errorHandling.js';
	import { useClerkContext } from 'svelte-clerk/client';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';

	let {
		qs,
		questions,
		currentlySelected,
		data,
		handleSelect,
		handleFilterToggle,
		client,
		module,
		suppressAuthErrors = false
	} = $props();

	provideStudyToolContext(() => ({
		surface: 'module_quiz',
		questionId: currentlySelected?._id,
		moduleId: currentlySelected?.moduleId ?? data.moduleId,
		classId: data.classId,
		questionType: currentlySelected?.type
	}));
	const clerk = useClerkContext();
	// The page's server load already subscribes to the viewer's user row.
	const userDataQuery = $derived(data.convexID);
	$effect(() => {
		qs.saveHighlightPreference = (enabled: boolean) =>
			client.mutation(api.stemHighlights.setEnabled, { enabled });
		return () => {
			qs.saveHighlightPreference = null;
		};
	});
	$effect(() => {
		if (userDataQuery?.data && !qs.highlightModeSaving) {
			qs.highlightEnabled = userDataQuery.data.stemHighlightEnabled ?? false;
		}
	});
	const canEdit = $derived(
		userDataQuery?.data?.role === 'dev' ||
			userDataQuery?.data?.role === 'admin' ||
			userDataQuery?.data?.role === 'curator'
	);

	const quizCommands = setQuizCommands(
		createQuizCommands({
			get qs() {
				return qs;
			},
			question: () => currentlySelected,
			classId: () => data.classId,
			toggleFilter: (filter) => handleFilterToggle(filter),
			selectQuestion: (question) => handleSelect(question),
			canEdit: () => canEdit,
			editHref: () =>
				canEdit && currentlySelected
					? resolve(`admin/${data.classId}/module/${data.moduleId}?edit=${currentlySelected._id}`)
					: null
		})
	);

	const dockPreferences = setDockPreferences(new DockPreferences());
	dockPreferences.connect({
		save: (layout) => client.mutation(api.quizDock.saveLayout, { layout })
	});
	const convexAuth = useAuth();
	const dockLayoutQuery = useQuery(api.quizDock.getLayout, () =>
		convexAuth.isAuthenticated ? {} : 'skip'
	);
	$effect(() => dockPreferences.load());
	$effect(() => {
		const remote = dockLayoutQuery.data;
		if (remote === undefined) return;
		untrack(() => dockPreferences.hydrate(remote));
	});

	const navigatorItems = $derived(moduleNavigatorItems(qs));
	function selectAt(index: number) {
		const question = qs.getFilteredQuestions()[index];
		if (question) void handleSelect(question);
	}

	function runStep(id: 'previous' | 'next') {
		const command = quizCommands.get(id);
		if (command && command.enabled?.() !== false) void command.run('mobile');
	}

	async function goToModuleSelection() {
		if (cameFrom('/classes')) history.back();
		else await goto(resolve('/classes'), { state: { classId: data.classId } });
	}

	let shouldShowError = $derived(
		questions.error && !(suppressAuthErrors && isConvexAuthError(questions.error))
	);
</script>

{#if questions.isLoading}
	<LoadingState label="Loading questions…" />
{:else if shouldShowError}
	<ErrorDisplay error={questions.error} showReload={true} class="mb-4" />
{:else if currentlySelected}
	<StudyShell>
		{#snippet header()}
			<QuizMobileHeader
				{module}
				{qs}
				items={navigatorItems}
				onselect={selectAt}
				onback={goToModuleSelection}
				{handleFilterToggle}
			/>
		{/snippet}
		{#snippet navigator()}
			<QuestionNavigator
				items={navigatorItems}
				currentIndex={qs.currentQuestionIndex}
				onselect={selectAt}
				onback={goToModuleSelection}
				backLabel="Back to modules"
			/>
		{/snippet}
		{#snippet tools()}
			{#if clerk.user}{#key clerk.user.id}<QuestionNotesTool
						questionId={currentlySelected._id}
						userKey={clerk.user.id}
					/>{/key}{/if}
			{#key clerk.user?.id}<CalculatorTool storageKey={clerk.user?.id ?? 'guest'} />{/key}
		{/snippet}
		{#snippet panel()}
			<QuizSideBar {qs} {module} {currentlySelected} />
		{/snippet}
		{#snippet footer()}
			<QuizFooter bind:qs {currentlySelected} />
		{/snippet}

		{#if qs.noFlags}
			<Alert.Root
				variant="outline"
				tone="warning"
				class="fixed top-4 sm:top-6 md:top-8 left-1/2 transform -translate-x-1/2 z-50 flex w-11/12 sm:w-max max-w-xs sm:max-w-sm md:max-w-md items-center justify-center gap-2 p-4 text-center rounded-full"
			>
				<Flag size="16" />
				<span class="align-middle">No Questions Flagged.</span>
				<Button
					variant="ghost"
					tone="warning"
					size="sm"
					onclick={() => {
						qs.noFlags = false;
					}}>X</Button
				>
			</Alert.Root>
		{/if}

		<div
			class="p-3 sm:p-4 sm:text-lg lg:text-xl"
			style:zoom={quizCommands.textScale === 1 ? undefined : quizCommands.textScale}
			use:questionSwipe={{
				onnext: () => runStep('next'),
				onprevious: () => runStep('previous'),
				enabled: () => !qs.highlightEnabled
			}}
		>
			<div class="flex flex-row justify-between">
				{#if currentlySelected.type !== QUESTION_TYPES.FILL_IN_THE_BLANK}
					<div class="items-end gap-1 sm:gap-2 self-center">
						<div class="text-base sm:text-xl leading-tight tiptap-content font-medium ms-2">
							<HighlightedStem
								question={currentlySelected}
								enabled={qs.highlightEnabled}
								resetVersion={qs.highlightResetVersion}
							/>
						</div>
					</div>
				{/if}

				<div class="lg:flex hidden items-center gap-2">
					{#if canEdit && currentlySelected}
						<Button
							variant="soft"
							tone="secondary"
							shape="circle"
							class="m-1"
							href={resolve(
								`admin/${data.classId}/module/${data.moduleId}?edit=${currentlySelected._id}`
							)}
							target="_blank"
							rel="noopener noreferrer"
							tooltip="Edit"
						>
							<Pencil size="16" />
						</Button>
					{/if}
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<Button {...props} variant="soft" tone="accent" shape="circle" class="m-1">
									<ArrowDownNarrowWide />
								</Button>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="end" class="w-52">
							<DropdownMenu.Item onSelect={() => handleFilterToggle('flagged')}>
								<Flag size="16" />
								{qs.showFlagged ? 'Show All' : 'Show Flagged'}
							</DropdownMenu.Item>
							<DropdownMenu.Item onSelect={() => handleFilterToggle('incomplete')}>
								<BookmarkCheck size="16" />
								{qs.showIncomplete ? 'Show All' : 'Show Incomplete'}
							</DropdownMenu.Item>
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				</div>
			</div>

			{#snippet examFindings()}
				<ExamFindings
					findings={currentlySelected.examFindings}
					compact={currentlySelected.examFindingsStyle === 'compact'}
					reveal={qs.showSolution}
					class="ms-2"
				/>
			{/snippet}
			{#if currentlySelected.type !== QUESTION_TYPES.FILL_IN_THE_BLANK}
				{@render examFindings()}
			{/if}
			<QuestionMediaStrip questionId={currentlySelected._id} showSolution={qs.showSolution} />

			{#if currentlySelected.type === QUESTION_TYPES.FILL_IN_THE_BLANK}
				<!-- Fill in the blank draws its own stem, so findings go inside, under it. -->
				<FillInTheBlank
					bind:qs
					{currentlySelected}
					highlightEnabled={qs.highlightEnabled}
					highlightResetVersion={qs.highlightResetVersion}
					belowStem={examFindings}
				/>
			{:else if currentlySelected.type === QUESTION_TYPES.FREE_RESPONSE}
				{#key currentlySelected._id}<FreeResponse {qs} question={currentlySelected} />{/key}
			{:else if currentlySelected.type === QUESTION_TYPES.MATCHING}
				<Matching {qs} {currentlySelected} />
			{:else}
				<div class="text-foreground/70 font-medium text-base sm:text-lg leading-tight my-3 ms-2">
					Select {currentlySelected.correctAnswers.length}.
				</div>
				<AnswerOptions bind:qs {currentlySelected} />
			{/if}

			{#if qs.highlightPreferenceError}<p role="alert" class="text-sm text-error-ink">
					{qs.highlightPreferenceError}
				</p>{/if}
		</div>
	</StudyShell>
	<QuizShortcuts disabled={qs.isResetModalOpen || dockPreferences.customizing} />
	<DockCustomizer />
{:else}
	<ModuleEmpty
		title={module.data?.title ?? 'Study module'}
		emoji={module.data?.emoji || '📘'}
		classId={data.classId}
		moduleId={data.moduleId}
		{canEdit}
		unpublished={module.data?.questionCount ?? 0}
	/>
{/if}
