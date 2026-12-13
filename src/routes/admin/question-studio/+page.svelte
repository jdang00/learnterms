<script lang="ts">
	import { untrack } from 'svelte';
	import {
		StudioReview,
		readSavedCounts,
		distribute
	} from '#lib/admin/question-studio/questionStudioReview.svelte.js';
	import { useStudioJob } from '#lib/admin/question-studio/useStudioJob.svelte.js';
	import QuestionStudioOpenRuns from '#lib/admin/question-studio/QuestionStudioOpenRuns.svelte';
	import { MAX_GENERATED_QUESTIONS as MAX_QUESTIONS } from '../../../convex/questionStudio/questionTypes';
	import AlertTriangle from '@lucide/svelte/icons/alert-triangle';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { fade } from 'svelte/transition';
	import QuestionStudioCandidateModal from '#lib/admin/question-studio/QuestionStudioCandidateModal.svelte';
	import QuestionStudioHeader from '#lib/admin/question-studio/QuestionStudioHeader.svelte';
	import QuestionStudioRunBar from '#lib/admin/question-studio/QuestionStudioRunBar.svelte';
	import QuestionStudioRunStage from '#lib/admin/question-studio/QuestionStudioRunStage.svelte';
	import QuestionStudioSetupCard from '#lib/admin/question-studio/QuestionStudioSetupCard.svelte';
	import QuestionStudioTopicDetailModal from '#lib/admin/question-studio/QuestionStudioTopicDetailModal.svelte';
	import { buildRunRows, runTelemetry } from '#lib/admin/question-studio/questionStudioRun.js';
	import type { CandidateReview } from '#lib/admin/question-studio/questionStudioRun.js';
	import type {
		CandidateQuestion,
		QuestionType,
		TopicMapItem
	} from '#lib/admin/question-studio/questionStudioTypes.js';
	import type { Doc, Id } from '../../../convex/_generated/dataModel';
	import { api } from '../../../convex/_generated/api';
	import { useQuery, useConvexClient } from 'convex-svelte';
	import type { ClassWithSemester } from '#lib/types.js';
	import { pickDefaultSemesterName, setLastSemesterName } from '#lib/utils/semester.js';
	import { useClerkContext } from 'svelte-clerk';
	import { onMount } from 'svelte';

	let { data } = $props();

	const client = useConvexClient();
	const clerk = useClerkContext();
	const clerkUser = $derived(clerk.user);
	const SELECTION_STORAGE_KEY = 'question-studio-selection';

	type SourceMode = 'topics' | 'pages';
	// Pages is the default for curators who haven't picked a mode yet.
	let sourceMode = $state<SourceMode>('pages');
	let preferredSourceMode = $state<SourceMode>('pages');
	let preferenceUserId = $state<string | null>(null);
	let selectedPageNumbers = $state<number[]>([]);
	let sourceIndexedAt = $state<number | undefined>();
	let restoredScopeJobId = $state('');

	type SavedStudioSelection = {
		semesterName: string;
		classId: string;
		moduleId: string;
		counts?: Record<QuestionType, number>;
	};

	let selectedSourceSummary = $state('');
	let selectedDocumentId: Id<'contentLib'> | null = $state(null);
	let lastDocumentId: Id<'contentLib'> | null = $state(null);
	let selectedClass: ClassWithSemester | null = $state(null);
	let selectedModuleId: Id<'module'> | null = $state(null);
	let selectedModuleTitle = $state('');
	let currentSemester = $state('');
	let classSearch = $state('');
	let moduleSearch = $state('');
	let classOpen = $state(false);
	let moduleOpen = $state(false);
	let detailTopic = $state<TopicMapItem | null>(null);
	let guidanceNotes = $state('');

	let topics = $state<TopicMapItem[]>([]);
	let selectedTopicIds = $state<Set<string>>(new Set());
	let candidates = $state<CandidateQuestion[]>([]);
	const review = new StudioReview();
	const selectedCandidateIndexes = $derived(review.selected);
	let selectedCandidateIndex = $state<number | null>(null);
	let counts = $state<Record<QuestionType, number>>({
		learn: 10,
		clinical: 0,
		criticalThinking: 0
	});
	let isGenerating = $state(false);
	let isSaving = $state(false);
	let workflowError = $state('');
	let savedDraftsLink = $state<{ classId: string; moduleId: string; query: string } | null>(null);
	let isEditingCandidate = $state(false);
	let lastThreadId = $state('');
	let loadedTopicMapId: Id<'questionStudioTopicMaps'> | null = $state(null);
	let loadedTopicMapUpdatedAt = $state(0);
	let restoredMixJobId = $state('');
	let activeJobId: Id<'questionStudioJobs'> | null = $state(null);
	let loadedGenerationJobId: Id<'questionStudioJobs'> | null = $state(null);
	let savedSelection = $state<SavedStudioSelection | null>(null);
	let restoredSelection = $state(false);
	let resumingJobId: Id<'questionStudioJobs'> | null = $state(null);
	let allowServerResume = $state(true);

	// Only explicit mode changes update the preference. Restoring a saved run must
	// preserve its own source mode without replacing the user's new-run default.
	$effect(() => {
		const userId = clerkUser?.id ?? null;
		if (userId === preferenceUserId) return;
		preferenceUserId = userId;
		preferredSourceMode = 'pages';
		try {
			const saved = userId && localStorage.getItem(`question-studio-source-mode:${userId}`);
			if (saved === 'pages' || saved === 'topics') preferredSourceMode = saved;
		} catch {
			// Storage can be unavailable in private or restricted browser sessions.
		}
		if (!activeJobId) sourceMode = preferredSourceMode;
	});

	function selectSourceMode(mode: SourceMode) {
		sourceMode = mode;
		preferredSourceMode = mode;
		try {
			if (clerkUser?.id) localStorage.setItem(`question-studio-source-mode:${clerkUser.id}`, mode);
		} catch {
			// Keep the current selection usable even if persistence is unavailable.
		}
	}

	const convexUser = $derived(data.convexUser);
	const semesters = $derived(data.semesters);
	const classes = $derived(data.classes);

	const modules = useQuery(api.module.getClassModules, () =>
		selectedClass ? { id: selectedClass._id } : 'skip'
	);

	const savedTopicMap = useQuery(api.questionStudio.context.getLatestSavedTopicMap, () =>
		selectedDocumentId && selectedModuleId
			? {
					documentId: selectedDocumentId,
					moduleId: selectedModuleId
				}
			: 'skip'
	);

	const activeJob = useStudioJob(() => activeJobId);

	// Verdicts only exist once the reviewer has run; they drive the per-question quality panel.
	const jobReviews = useQuery(api.questionStudio.jobs.getGenerationJobReviews, () =>
		activeJobId && (activeJob.data?.reviewCount ?? 0) > 0 ? { jobId: activeJobId } : 'skip'
	);

	// The event log is fetched apart from the job snapshot so worker writes don't re-send it.
	const jobActivity = useQuery(api.questionStudio.jobs.getGenerationJobActivity, () =>
		activeJobId ? { jobId: activeJobId } : 'skip'
	);

	// Elapsed time and stall detection need a clock that moves on its own.
	let now = $state(Date.now());
	$effect(() => {
		if (
			!isGenerating &&
			activeJob.data?.status !== 'running' &&
			activeJob.data?.status !== 'queued'
		)
			return;
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});

	const reviews = $derived((jobReviews.data ?? []) as CandidateReview[]);
	const telemetry = $derived(
		runTelemetry({
			job: activeJob.data,
			candidates,
			reviews,
			activity: jobActivity.data,
			now
		})
	);
	const skipped = $derived(new Set(activeJob.data?.skippedCandidateIndexes ?? []));
	const savedIndexes = $derived(new Set(activeJob.data?.savedCandidateIndexes ?? []));
	const selectedTopics = $derived(topics.filter((topic) => selectedTopicIds.has(topic.topicId)));
	const totalRequested = $derived(counts.learn + counts.clinical + counts.criticalThinking);
	const hasStudioContext = $derived(Boolean(selectedDocumentId && selectedModuleId));
	const isTopicMapLoading = $derived(Boolean(hasStudioContext && savedTopicMap.isLoading));
	const canGenerate = $derived(
		hasStudioContext &&
			(sourceMode === 'pages'
				? selectedPageNumbers.length > 0 && sourceIndexedAt !== undefined
				: selectedTopics.length > 0 && Boolean(savedTopicMap.data)) &&
			totalRequested > 0 &&
			totalRequested <= MAX_QUESTIONS
	);
	const inRunMode = $derived(isGenerating || Boolean(activeJob.data));
	const isReady = $derived(activeJob.data?.status === 'ready');
	// Show the first draft the moment it lands so the reading pane fills while the run continues.
	const displayCandidateIndex = $derived(
		selectedCandidateIndex ?? (candidates.length > 0 ? 0 : null)
	);
	const unsavedCount = $derived(
		candidates.map((_, index) => index).filter((index) => !savedIndexes.has(index)).length
	);
	const runRows = $derived(
		buildRunRows({ job: activeJob.data, candidates, reviews, savedIndexes })
	);
	const sourceTitle = $derived(
		data.openRuns.data?.find((run) => run.jobId === activeJobId)?.source ??
			selectedSourceSummary
				.split('\n')
				.find((line) => line.startsWith('Document: '))
				?.slice('Document: '.length) ??
			''
	);

	$effect(() => {
		if (semesters.data && !currentSemester) {
			currentSemester = pickDefaultSemesterName(semesters.data);
		}
	});

	$effect(() => {
		if (currentSemester) setLastSemesterName(currentSemester);
	});

	$effect(() => {
		if (selectedClass && currentSemester !== (selectedClass as ClassWithSemester).semester?.name) {
			selectedClass = null;
			selectedModuleId = null;
			selectedModuleTitle = '';
			topics = [];
			resetGenerated();
		}
	});

	$effect(() => {
		if (restoredSelection || !savedSelection || !classes.data) return;
		if (savedSelection.semesterName) currentSemester = savedSelection.semesterName;
		const classItem = ((classes.data ?? []) as ClassWithSemester[]).find(
			(item) => String(item._id) === savedSelection?.classId
		);
		if (classItem) selectedClass = classItem;
		restoredSelection = true;
	});

	$effect(() => {
		if (!restoredSelection || !savedSelection || !modules.data || !selectedClass) return;
		const moduleItem = ((modules.data ?? []) as Doc<'module'>[]).find(
			(item) => String(item._id) === savedSelection?.moduleId
		);
		if (!moduleItem) return;
		selectedModuleId = moduleItem._id;
		selectedModuleTitle = moduleItem.title;
		savedSelection = null;
	});

	$effect(() => {
		const documentId = selectedDocumentId;
		if (lastDocumentId === null) {
			lastDocumentId = documentId;
			return;
		}
		if (documentId !== lastDocumentId) {
			lastDocumentId = documentId;
			if (resumingJobId && activeJobId === resumingJobId) {
				resumingJobId = null;
				return;
			}
			allowServerResume = false;
			selectedPageNumbers = [];
			sourceIndexedAt = undefined;
			resetPlan();
			workflowError = '';
			lastThreadId = '';
			loadedTopicMapId = null;
			activeJobId = null;
			loadedGenerationJobId = null;
		}
	});

	// Topics hydrate in both modes, so switching to Topics is instant and the chip can
	// always say how many the document has.
	$effect(() => {
		const map = savedTopicMap.data;
		if (!map || (map._id === loadedTopicMapId && map.updatedAt === loadedTopicMapUpdatedAt)) return;
		topics = map.topics as TopicMapItem[];
		selectedTopicIds = new Set(
			activeJob.data?.production?.selectedTopicIds ?? map.topics.map((topic) => topic.topicId)
		);
		if (!activeJobId) resetGenerated();
		lastThreadId = map.agentThreadId ?? '';
		loadedTopicMapId = map._id;
		loadedTopicMapUpdatedAt = map.updatedAt;
		workflowError = '';
	});

	$effect(() => {
		const newest = data.openRuns.data?.[0];
		if (!newest || activeJobId || !allowServerResume) return;
		allowServerResume = false;
		resumingJobId = newest.jobId;
		activeJobId = newest.jobId;
	});

	$effect(() => {
		const job = activeJob.data;
		if (!job || job._id !== activeJobId) return;
		if (restoredScopeJobId !== String(job._id)) {
			sourceMode = job.sourceMode ?? 'topics';
			guidanceNotes = job.production?.focus ?? '';
			if (job.production?.selectedTopicIds)
				selectedTopicIds = new Set(job.production.selectedTopicIds);
			selectedPageNumbers = job.selectedPageNumbers ?? [];
			sourceIndexedAt = job.sourceIndexedAt;
			restoredScopeJobId = String(job._id);
		}
		if (job.requestedCounts && restoredMixJobId !== String(job._id)) {
			counts = { ...job.requestedCounts };
			restoredMixJobId = String(job._id);
		}
		if (selectedDocumentId !== job.documentId || selectedModuleId !== job.moduleId) {
			resumingJobId = job._id;
			selectedDocumentId = job.documentId;
			selectedModuleId = job.moduleId;
		}
		if (job.moduleTitle) selectedModuleTitle = job.moduleTitle;
		if (job.moduleClassId && classes.data) {
			const classItem = ((classes.data ?? []) as ClassWithSemester[]).find(
				(item) => String(item._id) === String(job.moduleClassId)
			);
			if (classItem) {
				selectedClass = classItem;
				currentSemester = classItem.semester?.name ?? currentSemester;
			}
		}
		lastThreadId = job.threadId ?? lastThreadId;
		if (job.status === 'queued' || job.status === 'running') {
			isGenerating = true;
		}
		untrack(() => {
			const incoming = job.candidates as CandidateQuestion[];
			if (job.production && selectedCandidateIndex !== null) {
				const id = candidates[selectedCandidateIndex]?.topicId;
				const index = incoming.findIndex((q) => q.topicId === id);
				selectedCandidateIndex = index < 0 ? null : index;
			}
			candidates = incoming;
			review.sync(job);
			if (selectedCandidateIndex !== null && selectedCandidateIndex >= incoming.length) {
				selectedCandidateIndex = null;
			}
		});
		if (job.status === 'ready' && job._id !== loadedGenerationJobId) {
			loadedGenerationJobId = job._id;
			isGenerating = false;
		}
		if (job.status === 'failed') {
			workflowError = job.error ?? job.statusText;
			isGenerating = false;
		}
	});

	const filteredClasses = $derived.by<ClassWithSemester[]>(() => {
		const items = (classes.data ?? []) as ClassWithSemester[];
		if (!currentSemester) return items;
		return items.filter((classItem) => classItem.semester?.name === currentSemester);
	});

	const searchedClasses = $derived.by<ClassWithSemester[]>(() =>
		filteredClasses.filter(
			(classItem) =>
				classItem.name.toLowerCase().includes(classSearch.toLowerCase()) ||
				(classItem.code?.toLowerCase().includes(classSearch.toLowerCase()) ?? false)
		)
	);

	const searchedModules = $derived.by<Doc<'module'>[]>(() =>
		((modules.data ?? []) as Doc<'module'>[]).filter((moduleItem) =>
			moduleItem.title.toLowerCase().includes(moduleSearch.toLowerCase())
		)
	);

	function resetGenerated() {
		candidates = [];
		review.reset();
		restoredScopeJobId = '';
		restoredMixJobId = '';
		selectedCandidateIndex = null;
		activeJobId = null;
		loadedGenerationJobId = null;
		savedDraftsLink = null;
	}

	function resetPlan(preserveGuidance = false) {
		topics = [];
		selectedTopicIds = new Set();
		loadedTopicMapId = null;
		if (!preserveGuidance) guidanceNotes = '';
		resetGenerated();
	}

	function saveStudioSelection() {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem(
				SELECTION_STORAGE_KEY,
				JSON.stringify({
					semesterName: currentSemester,
					classId: selectedClass ? String(selectedClass._id) : '',
					moduleId: selectedModuleId ? String(selectedModuleId) : '',
					counts
				})
			);
		} catch {
			// Ignore local storage failures.
		}
	}

	function selectSemester(name: string) {
		allowServerResume = false;
		currentSemester = name;
		selectedClass = null;
		selectedModuleId = null;
		selectedModuleTitle = '';
		resetPlan(true);
		saveStudioSelection();
	}

	function selectClass(classItem: ClassWithSemester) {
		allowServerResume = false;
		selectedClass = classItem;
		selectedModuleId = null;
		selectedModuleTitle = '';
		resetPlan(true);
		classOpen = false;
		saveStudioSelection();
	}

	function selectModule(moduleItem: Doc<'module'>) {
		allowServerResume = false;
		selectedModuleId = moduleItem._id;
		selectedModuleTitle = moduleItem.title;
		resetPlan(true);
		moduleOpen = false;
		saveStudioSelection();
	}

	function toggleTopic(topicId: string) {
		allowServerResume = false;
		selectedTopicIds = new Set(
			selectedTopicIds.has(topicId)
				? [...selectedTopicIds].filter((id) => id !== topicId)
				: [...selectedTopicIds, topicId]
		);
		resetGenerated();
	}

	function setAllTopics(selected: boolean) {
		allowServerResume = false;
		selectedTopicIds = selected ? new Set(topics.map((topic) => topic.topicId)) : new Set();
		resetGenerated();
	}

	function setCount(type: QuestionType, value: number) {
		if (!Number.isFinite(value)) return;
		const others = totalRequested - counts[type];
		const next = Math.max(0, Math.min(Math.floor(value), MAX_QUESTIONS - others));
		counts = { ...counts, [type]: next };
		saveStudioSelection();
	}

	function setTotal(value: number) {
		const target = Math.max(1, Math.min(Math.floor(value), MAX_QUESTIONS));
		if (target === totalRequested) return;
		counts = distribute(counts, target);
		saveStudioSelection();
	}

	function toggleCandidate(index: number) {
		if (isEditingCandidate || isSaving || skipped.has(index) || savedIndexes.has(index)) return;
		review.toggle(index);
	}
	function selectAllCandidates(selected: boolean | number[]) {
		review.set(Array.isArray(selected) ? selected : selected ? candidates.map((_, i) => i) : []);
	}

	function selectCandidate(index: number) {
		if (isEditingCandidate || isSaving) return;
		selectedCandidateIndex = index;
	}

	function navigateCandidate(direction: 'prev' | 'next') {
		if (isEditingCandidate || isSaving) return;
		if (candidates.length === 0) return;
		const current = selectedCandidateIndex ?? displayCandidateIndex;
		if (current === null) {
			selectedCandidateIndex = 0;
			return;
		}
		const next = direction === 'next' ? current + 1 : current - 1;
		if (next < 0 || next >= candidates.length) return;
		selectedCandidateIndex = next;
	}

	async function generateCandidates() {
		if (!selectedDocumentId || !selectedModuleId || !canGenerate) return;
		allowServerResume = false;
		isGenerating = true;
		workflowError = '';
		resetGenerated();
		try {
			const jobId = await client.mutation(api.questionStudio.jobs.createGenerationJob, {
				documentId: selectedDocumentId,
				moduleId: selectedModuleId,
				requestedCount: totalRequested,
				sourceMode,
				selectedPageNumbers: sourceMode === 'pages' ? selectedPageNumbers : undefined,
				sourceIndexedAt: sourceMode === 'pages' ? sourceIndexedAt : undefined,
				topicMap:
					sourceMode === 'topics' && savedTopicMap.data
						? { id: savedTopicMap.data._id, updatedAt: savedTopicMap.data.updatedAt }
						: undefined,
				counts,
				launch: {
					topics: sourceMode === 'pages' ? [] : selectedTopics,
					focusNotes: guidanceNotes.trim() || undefined
				}
			});
			activeJobId = jobId;
		} catch (error) {
			workflowError = error instanceof Error ? error.message : 'Failed to generate questions';
			isGenerating = false;
		}
	}

	function startNewRun() {
		if (isEditingCandidate || isSaving) return;
		allowServerResume = false;
		isGenerating = false;
		workflowError = '';
		resetGenerated();
	}
	function planMissing() {
		const job = activeJob.data;
		if (!job?.requestedCounts) return;
		counts = { ...job.requestedCounts };
		for (const [index, c] of candidates.entries())
			if (!skipped.has(index) && c.questionType)
				counts[c.questionType] = Math.max(0, counts[c.questionType] - 1);
		startNewRun();
	}
	function openRun(jobId: Id<'questionStudioJobs'>) {
		startNewRun();
		resumingJobId = jobId;
		activeJobId = jobId;
	}
	async function toggleSkip(index: number) {
		if (!activeJobId || isEditingCandidate || isSaving || !isReady) return false;
		isSaving = true;
		workflowError = '';
		try {
			await client.mutation(api.questionStudio.saving.setSkipped, {
				jobId: activeJobId,
				candidateIndex: index,
				skipped: !skipped.has(index),
				expectedRevision: candidates[index].metadata.curatorRevision ?? 0
			});
		} catch (error) {
			workflowError = error instanceof Error ? error.message : 'Cannot change this draft';
			return false;
		} finally {
			isSaving = false;
		}
	}
	async function closeRun() {
		if (!activeJobId || isEditingCandidate || isSaving) return;
		try {
			await client.mutation(api.questionStudio.jobs.clearCurrentGenerationJob, {
				jobId: activeJobId
			});
			review.set([]);
			startNewRun();
		} catch (error) {
			workflowError = error instanceof Error ? error.message : 'Could not close run';
		}
	}
	async function saveSelected(status: 'draft' | 'published', confirmedFlags?: number[]) {
		if (isEditingCandidate || isSaving || !activeJobId || !isReady) return;
		if (!selectedDocumentId || !selectedModuleId || selectedCandidateIndexes.size === 0) return;
		const indexes = [...selectedCandidateIndexes].filter(
			(index) => !savedIndexes.has(index) && !skipped.has(index)
		);
		if (indexes.length === 0) return;
		isSaving = true;
		const savedJobId = activeJobId;
		const savedModuleId = selectedModuleId;
		const savedClassId = activeJob.data?.moduleClassId ?? selectedClass?._id;
		workflowError = '';
		try {
			const result = await client.mutation(api.questionStudio.saving.saveSelectedCandidates, {
				moduleId: selectedModuleId,
				documentId: selectedDocumentId,
				jobId: activeJobId,
				candidateIndexes: indexes,
				status,
				confirmEditedEvidence: status === 'published',
				confirmedFlags,
				expectedRevisions: indexes.map((i) => candidates[i].metadata.curatorRevision ?? 0)
			});
			if (savedClassId && result.insertedIds.length)
				savedDraftsLink = {
					classId: String(savedClassId),
					moduleId: String(savedModuleId),
					query: `generationJob=${savedJobId}&review=${result.insertedIds[0]}`
				};
			review.set([...selectedCandidateIndexes].filter((i) => !indexes.includes(i)));
		} catch (error) {
			workflowError = error instanceof Error ? error.message : 'Failed to save questions';
		} finally {
			isSaving = false;
		}
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (
			isEditingCandidate ||
			isSaving ||
			(event.target instanceof HTMLElement &&
				(event.target.isContentEditable || event.target.closest('button, select, a')))
		)
			return;
		if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
			return;
		if (candidates.length === 0) return;
		if (event.key === 'ArrowUp') {
			event.preventDefault();
			navigateCandidate('prev');
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			navigateCandidate('next');
		} else if (event.key === ' ') {
			if (displayCandidateIndex !== null) {
				event.preventDefault();
				toggleCandidate(displayCandidateIndex);
			}
		} else if (event.key === 'Escape') {
			selectedCandidateIndex = null;
		}
	}

	onMount(() => {
		try {
			const raw = localStorage.getItem(SELECTION_STORAGE_KEY);
			if (raw) {
				savedSelection = JSON.parse(raw) as SavedStudioSelection;
				const savedCounts = readSavedCounts(savedSelection.counts);
				if (savedCounts) counts = savedCounts;
			} else restoredSelection = true;
		} catch {
			restoredSelection = true;
		}
		window.addEventListener('keydown', handleKeyDown);
		return () => window.removeEventListener('keydown', handleKeyDown);
	});
</script>

<div
	class="qs-shell relative isolate flex h-[calc(100vh-4rem)] flex-col overflow-hidden bg-background"
>
	{#if inRunMode}
		<QuestionStudioRunBar
			job={activeJob.data}
			candidateCount={candidates.length}
			className={selectedClass?.name ?? ''}
			moduleTitle={selectedModuleTitle}
			{sourceTitle}
			{counts}
			topicsSelected={selectedTopics.length}
			topicsTotal={topics.length}
			canStartNewRun={Boolean(activeJob.data) && !isEditingCandidate && !isSaving}
			onCloseRun={closeRun}
			{unsavedCount}
			onStartNewRun={startNewRun}
		/>

		<div class="qs-canvas relative min-h-0 flex-1 overflow-hidden bg-muted">
			<div class="qs-grid pointer-events-none absolute inset-0"></div>
			<div class="relative flex h-full min-h-0 flex-col gap-3 p-3 sm:p-4">
				{#if workflowError}
					<div class="shrink-0" in:fade={{ duration: 200 }}>
						<Alert.Root tone="error" class="rounded-2xl text-sm">
							<AlertTriangle size={16} />
							<Alert.Title>{workflowError}</Alert.Title>
							<Alert.Action>
								<Button
									variant="ghost"
									tone="neutral"
									size="xs"
									onclick={() => (workflowError = '')}
								>
									Dismiss
								</Button>
							</Alert.Action>
						</Alert.Root>
					</div>
				{/if}

				<QuestionStudioRunStage
					job={activeJob.data}
					rows={runRows}
					{candidates}
					{reviews}
					{selectedCandidateIndexes}
					{savedIndexes}
					displayIndex={displayCandidateIndex}
					canEdit={isReady && !isSaving}
					editing={isEditingCandidate}
					{isSaving}
					{isReady}
					{telemetry}
					activity={jobActivity.data}
					moduleTitle={selectedModuleTitle}
					{savedDraftsLink}
					onEditingChange={(value) => (isEditingCandidate = value)}
					onSelectCandidate={selectCandidate}
					onToggleCandidate={toggleCandidate}
					onSkip={isReady && activeJob.data?.production ? toggleSkip : undefined}
					onSelectAllCandidates={selectAllCandidates}
					onSaveSelected={saveSelected}
					onFill={planMissing}
					onStartNewRun={startNewRun}
					onNavigateCandidate={navigateCandidate}
				/>
			</div>
		</div>
	{:else}
		<div class="mx-auto flex w-full max-w-[1800px] min-h-0 flex-1 flex-col p-4 sm:p-6">
			<QuestionStudioHeader />

			<section class="flex min-h-0 flex-1 flex-col overflow-hidden surface shadow-xs">
				<div class="qs-canvas relative min-h-0 flex-1 overflow-y-auto rounded-2xl bg-muted">
					<div class="qs-grid pointer-events-none absolute inset-0"></div>
					<div class="relative mx-auto w-full max-w-5xl space-y-3 p-4 sm:p-10">
						{#if workflowError}
							<div in:fade={{ duration: 200 }}>
								<Alert.Root tone="error" class="rounded-2xl text-sm">
									<AlertTriangle size={16} />
									<Alert.Title>{workflowError}</Alert.Title>
									<Alert.Action>
										<Button
											variant="ghost"
											tone="neutral"
											size="xs"
											onclick={() => (workflowError = '')}
										>
											Dismiss
										</Button>
									</Alert.Action>
								</Alert.Root>
							</div>
						{/if}

						<QuestionStudioOpenRuns runs={data.openRuns.data ?? []} onOpen={openRun} />
						<QuestionStudioSetupCard
							cohortId={convexUser.data?.cohortId as Id<'cohort'> | null | undefined}
							cohortLoading={convexUser.isLoading}
							bind:selectedDocumentId
							bind:selectedSourceSummary
							{currentSemester}
							semesters={semesters.data}
							{selectedClass}
							{selectedModuleId}
							{selectedModuleTitle}
							{searchedClasses}
							{searchedModules}
							bind:classOpen
							bind:moduleOpen
							bind:classSearch
							bind:moduleSearch
							{sourceMode}
							onSelectSourceMode={selectSourceMode}
							bind:selectedPageNumbers
							bind:sourceIndexedAt
							{topics}
							{selectedTopicIds}
							bind:detailTopic
							{counts}
							{totalRequested}
							bind:guidanceNotes
							{hasStudioContext}
							{isTopicMapLoading}
							{canGenerate}
							{isGenerating}
							maxQuestions={MAX_QUESTIONS}
							onSelectSemester={selectSemester}
							onSelectClass={selectClass}
							onSelectModule={selectModule}
							onToggleTopic={toggleTopic}
							onSetAllTopics={setAllTopics}
							onSetCount={setCount}
							onSetTotal={setTotal}
							onGenerate={generateCandidates}
						/>
					</div>
				</div>
			</section>
		</div>
	{/if}
</div>

<div class="lg:hidden">
	<QuestionStudioCandidateModal
		{isSaving}
		job={activeJob.data}
		{reviews}
		{savedIndexes}
		canEdit={isReady && !isSaving}
		editing={isEditingCandidate}
		onEditingChange={(value) => (isEditingCandidate = value)}
		{candidates}
		{selectedCandidateIndexes}
		bind:selectedCandidateIndex
		onToggleCandidate={toggleCandidate}
		onSkip={isReady && activeJob.data?.production ? toggleSkip : undefined}
		onNavigateCandidate={navigateCandidate}
	/>
</div>

<QuestionStudioTopicDetailModal bind:detailTopic />

<style>
	/* Grid texture for the agent workspace surface */
	.qs-grid {
		background:
			linear-gradient(
					to right,
					color-mix(in oklab, var(--foreground) 10%, transparent) 1px,
					transparent 1px
				)
				0 0 / 38px 38px,
			linear-gradient(
					to bottom,
					color-mix(in oklab, var(--foreground) 10%, transparent) 1px,
					transparent 1px
				)
				0 0 / 38px 38px;
		opacity: 0.6;
		mask-image: linear-gradient(to bottom, black 0%, black 55%, transparent 100%);
		-webkit-mask-image: linear-gradient(to bottom, black 0%, black 55%, transparent 100%);
	}
</style>
