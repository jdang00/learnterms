<script lang="ts">
	import Calculator from '@lucide/svelte/icons/calculator';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Eye from '@lucide/svelte/icons/eye';
	import FileText from '@lucide/svelte/icons/file-text';
	import Flag from '@lucide/svelte/icons/flag';
	import Flame from '@lucide/svelte/icons/flame';
	import Highlighter from '@lucide/svelte/icons/highlighter';
	import Info from '@lucide/svelte/icons/info';
	import Shuffle from '@lucide/svelte/icons/shuffle';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import StickyNote from '@lucide/svelte/icons/sticky-note';
	import { Confetti } from 'svelte-confetti';
	import MobileStudyBar from '#lib/components/MobileStudyBar.svelte';
	import ModuleProgress from '#lib/components/ModuleProgress.svelte';
	import QuestionNavigatorSheet from '#lib/components/QuestionNavigatorSheet.svelte';
	import ProgressRing from '#lib/components/ProgressRing.svelte';
	import { moduleNavigatorItems } from '#lib/components/study/navigator.js';
	import QuestionNavigator from '#lib/components/study/QuestionNavigator.svelte';
	import StudyFooter from '#lib/components/study/StudyFooter.svelte';
	import StudyPanel from '#lib/components/study/StudyPanel.svelte';
	import StudyShell from '#lib/components/study/StudyShell.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { summarizeModule } from '#lib/utils/moduleCompletion.js';
	import type { StudyEvidence } from '#lib/utils/studyMastery.js';
	import type { Id } from '../../../convex/_generated/dataModel';

	type Option = { id: string; text: string };
	type Question = {
		_id: string;
		stem: string;
		options: Option[];
		correctAnswers: string[];
		rationale: string;
		pages: number[];
	};

	// One module from one lecture, so every question belongs together.
	const moduleInfo = {
		emoji: '👁️',
		title: 'Lids & Adnexa',
		description: 'Blepharitis, meibomian gland dysfunction, and lid lesions from Lecture 6.',
		source: 'Lecture 6 – Lids and Adnexa'
	};

	const questions: Question[] = [
		{
			_id: 'q1',
			stem: 'An acute, tender, red swelling centered on a lash follicle at the lid margin is most consistent with:',
			options: [
				{ id: 'A', text: 'External hordeolum' },
				{ id: 'B', text: 'Chalazion' },
				{ id: 'C', text: 'Preseptal cellulitis' },
				{ id: 'D', text: 'Dacryocystitis' }
			],
			correctAnswers: ['A'],
			rationale:
				'An external hordeolum is an acute staphylococcal infection of a lash follicle or its glands of Zeis or Moll. It is tender and sits on the lid margin, unlike a chalazion.',
			pages: [8]
		},
		{
			_id: 'q2',
			stem: 'Clear, cylindrical collarettes wrapping the base of the lashes are pathognomonic for:',
			options: [
				{ id: 'A', text: 'Demodex blepharitis' },
				{ id: 'B', text: 'Seborrheic blepharitis' },
				{ id: 'C', text: 'Meibomian gland dysfunction' },
				{ id: 'D', text: 'Allergic conjunctivitis' }
			],
			correctAnswers: ['A'],
			rationale:
				'Collarettes are made of mite waste, keratinized cells, and eggs, and are considered pathognomonic for Demodex blepharitis. Seborrheic disease leaves greasy scales instead.',
			pages: [12]
		},
		{
			_id: 'q3',
			stem: 'A firm, painless nodule set back from the lid margin that has persisted for six weeks is most likely a:',
			options: [
				{ id: 'A', text: 'Chalazion' },
				{ id: 'B', text: 'External hordeolum' },
				{ id: 'C', text: 'Preseptal cellulitis' },
				{ id: 'D', text: 'Xanthelasma' }
			],
			correctAnswers: ['A'],
			rationale:
				'A chalazion is a sterile lipogranuloma from a blocked meibomian gland. It is painless and sits within the tarsus, away from the margin.',
			pages: [9]
		},
		{
			_id: 'q4',
			stem: 'Which two findings best support meibomian gland dysfunction?',
			options: [
				{ id: 'A', text: 'Capped meibomian gland orifices' },
				{ id: 'B', text: 'Turbid, toothpaste-like meibum on expression' },
				{ id: 'C', text: 'Collarettes at the lash base' },
				{ id: 'D', text: 'Follicular conjunctival reaction' }
			],
			correctAnswers: ['A', 'B'],
			rationale:
				'MGD is posterior lid margin disease: capped orifices and thick, turbid meibum on expression point to it. Collarettes are an anterior (Demodex) sign, and follicles suggest viral or chlamydial conjunctivitis.',
			pages: [15, 16]
		},
		{
			_id: 'q5',
			stem: 'Which topical treatment is FDA-approved specifically for Demodex blepharitis?',
			options: [
				{ id: 'A', text: 'Lotilaner ophthalmic solution 0.25%' },
				{ id: 'B', text: 'Cyclosporine ophthalmic emulsion 0.05%' },
				{ id: 'C', text: 'Loteprednol etabonate 0.5%' },
				{ id: 'D', text: 'Azithromycin ophthalmic solution 1%' }
			],
			correctAnswers: ['A'],
			rationale:
				'Lotilaner blocks the GABA-gated chloride channels of the mite, paralyzing and killing it. It was the first treatment approved for Demodex blepharitis.',
			pages: [13]
		},
		{
			_id: 'q6',
			stem: 'Which feature of a recurring “chalazion” should raise concern for sebaceous gland carcinoma?',
			options: [
				{ id: 'A', text: 'Recurrence at the same site with loss of lashes' },
				{ id: 'B', text: 'Resolution with warm compresses' },
				{ id: 'C', text: 'Tenderness that began within 48 hours' },
				{ id: 'D', text: 'A pointing, pus-filled head at the lash line' }
			],
			correctAnswers: ['A'],
			rationale:
				'Sebaceous gland carcinoma can masquerade as a chalazion or chronic unilateral blepharitis. Recurrence at the same site, madarosis, and lid thickening warrant a biopsy.',
			pages: [21]
		}
	];

	const START = 3;
	const startAnswers = { selected: ['A'], eliminated: ['D'] };

	let evidence = $state<Record<string, StudyEvidence>>({
		q1: { questionId: 'q1', checkedAt: 1, latestCorrect: true, cleanRecallCount: 2, masteredAt: 1 },
		q2: { questionId: 'q2', checkedAt: 1, latestCorrect: true, cleanRecallCount: 1 },
		q3: { questionId: 'q3', checkedAt: 1, latestCorrect: false, cleanRecallCount: 0 }
	});
	let flagged = $state<string[]>(['q3', 'q5']);
	let interacted = $state<string[]>(['q1', 'q2', 'q3', 'q4']);

	let currentIndex = $state(START);
	let selected = $state<string[]>([...startAnswers.selected]);
	let eliminated = $state<string[]>([...startAnswers.eliminated]);
	let showSolution = $state(false);
	let autoRevealed = $state(false);
	let outcome = $state<'correct' | 'incorrect' | null>(null);
	let resultNonce = $state(0);
	let showBanner = $state(false);
	let showConfetti = $state(false);
	let streak = $state(3);
	let highlightOn = $state(false);
	let isShuffled = $state(false);
	let collapsed = $state(false);
	let navigatorOpen = $state(false);

	const current = $derived(questions[currentIndex]);
	const isFlagged = $derived(flagged.includes(current._id));
	const summary = $derived(
		summarizeModule(
			questions.map((q) => ({
				_id: q._id as Id<'question'>,
				type: 'multiple_choice',
				options: q.options,
				correctAnswers: q.correctAnswers
			})),
			evidence,
			flagged
		)
	);
	const ring = $derived({
		correct: Math.round((summary.correct / summary.total) * 100),
		review: Math.round((summary.incorrect / summary.total) * 100)
	});

	const items = $derived(
		moduleNavigatorItems({
			getFilteredQuestions: () => questions,
			getCompletionSummary: () => summary,
			liveInteractedQuestions: interacted,
			liveFlaggedQuestions: flagged
		})
	);

	$effect(() => {
		if (!resultNonce) return;
		showBanner = true;
		const timeout = setTimeout(() => (showBanner = false), 1800);
		return () => clearTimeout(timeout);
	});

	function select(index: number) {
		currentIndex = index;
		outcome = null;
		showSolution = false;
		autoRevealed = false;
		selected = index === START ? [...startAnswers.selected] : [];
		eliminated = index === START ? [...startAnswers.eliminated] : [];
	}

	function toggleOption(id: string) {
		if (eliminated.includes(id) || showSolution) return;
		selected = selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id];
		outcome = null;
		if (!interacted.includes(current._id)) interacted = [...interacted, current._id];
	}

	function toggleElimination(id: string) {
		if (showSolution) return;
		eliminated = eliminated.includes(id) ? eliminated.filter((e) => e !== id) : [...eliminated, id];
		selected = selected.filter((s) => s !== id);
		outcome = null;
	}

	function check() {
		if (!selected.length) return;
		const expected = [...current.correctAnswers].sort();
		const actual = [...selected].sort();
		const correct = expected.length === actual.length && expected.every((a, i) => a === actual[i]);
		outcome = correct ? 'correct' : 'incorrect';
		resultNonce += 1;
		evidence[current._id] = {
			questionId: current._id,
			checkedAt: Date.now(),
			latestCorrect: correct,
			cleanRecallCount: correct ? 1 : 0
		};
		streak = correct ? streak + 1 : 0;
		if (!correct) return;
		showSolution = true;
		autoRevealed = true;
		showConfetti = false;
		requestAnimationFrame(() => {
			showConfetti = true;
			setTimeout(() => (showConfetti = false), 1200);
		});
	}

	function clear() {
		selected = [];
		eliminated = [];
		outcome = null;
	}

	function toggleFlag() {
		flagged = isFlagged ? flagged.filter((id) => id !== current._id) : [...flagged, current._id];
	}

	// A correct check reveals the answer without marking the other options wrong, as in the app.
	function optionLook(id: string) {
		if (showSolution) {
			if (current.correctAnswers.includes(id)) return 'border-success bg-success/8';
			return autoRevealed ? 'border-border bg-muted' : 'border-error bg-muted';
		}
		return selected.includes(id) ? 'border-primary bg-primary/8' : 'border-border bg-muted';
	}
</script>

{#snippet sources()}
	<div class="mt-3 border-t border-border pt-3">
		<p class="mb-2 flex items-start gap-1.5 text-xs font-medium text-foreground/60">
			<FileText size={12} class="mt-0.5 shrink-0" />
			<span class="break-words">{moduleInfo.source}</span>
		</p>
		<div class="flex flex-wrap gap-2">
			{#each current.pages as page (page)}
				<Badge
					variant="outline"
					tone="neutral"
					size="sm"
					class="pointer-events-none gap-1.5 font-mono font-normal"
				>
					<FileText size={12} /> p. {page}<ExternalLink size={11} />
				</Badge>
			{/each}
		</div>
	</div>
{/snippet}

<div class="relative bg-background">
	{#if showBanner && outcome}
		<div class="pointer-events-none absolute inset-x-0 top-16 z-[120] flex justify-center px-3">
			<div
				class="rounded-full px-4 py-2.5 shadow-lg sm:px-6 {outcome === 'correct'
					? 'bg-success text-success-foreground'
					: 'bg-error text-error-foreground'}"
			>
				<span class="text-base font-extrabold sm:text-lg"
					>{outcome === 'correct' ? 'Correct!' : 'Incorrect. Please try again.'}</span
				>
			</div>
		</div>
	{/if}

	<div class="lg:h-[44rem] [&_header]:static">
		<StudyShell>
			{#snippet header()}
				<MobileStudyBar
					title={moduleInfo.title}
					emoji={moduleInfo.emoji}
					subtitle="Question {currentIndex + 1} of {questions.length}"
					onback={() => {}}
					onnavigate={() => (navigatorOpen = true)}
				/>
			{/snippet}
			{#snippet navigator()}
				<QuestionNavigator {items} {currentIndex} onselect={select} />
			{/snippet}
			{#snippet panel()}
				<StudyPanel title={moduleInfo.title} emoji={moduleInfo.emoji} bind:collapsed>
					{#snippet rail()}
						<Button variant="soft" size="lg" shape="circle" aria-label="Module information">
							<Info />
						</Button>
						<ProgressRing correct={ring.correct} review={ring.review} label={summary.completion} />
						<Button
							variant="soft"
							tone="neutral"
							size="lg"
							shape="circle"
							aria-label="Show rationale"
							onclick={() => (showSolution = !showSolution)}
						>
							<Eye />
						</Button>
					{/snippet}

					<p class="-mt-2 text-sm text-foreground/70">{moduleInfo.description}</p>
					<ModuleProgress {summary} currentId={current._id} onclick={() => {}} onreset={() => {}} />
					<section aria-label="Tools">
						<div class="mb-1.5 flex items-center justify-between px-1">
							<h3 class="label-caps">Tools</h3>
							<span class="pointer-events-none grid size-6 place-items-center text-foreground/40">
								<SlidersHorizontal size={13} />
							</span>
						</div>
						<div class="grid grid-cols-4 gap-1 surface-muted p-1">
							<button
								type="button"
								class="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[0.68rem] font-medium transition-colors {highlightOn
									? 'bg-[var(--highlighter)]/25 font-semibold text-[var(--highlighter-ink)] ring-1 ring-current/25 ring-inset'
									: 'text-foreground/70 hover:bg-background hover:text-foreground'}"
								aria-pressed={highlightOn}
								onclick={() => (highlightOn = !highlightOn)}
							>
								<Highlighter size={18} class={highlightOn ? '' : 'text-[var(--highlighter-ink)]'} />
								Highlight
							</button>
							<span
								class="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[0.68rem] font-medium text-foreground/70"
							>
								<Calculator size={18} class="text-info" /> Calculator
							</span>
							<span
								class="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[0.68rem] font-medium text-foreground/70"
							>
								<StickyNote size={18} class="text-info" /> Notes
							</span>
							<span
								class="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[0.68rem] tabular-nums"
							>
								<span class="flex items-center gap-1 text-sm font-semibold text-foreground">
									<Flame
										size={16}
										class={streak ? 'text-ember' : 'text-foreground/40'}
										fill={streak ? 'currentColor' : 'none'}
									/>
									{streak}
								</span>
								<span class="font-medium text-foreground/55"
									>{streak === 1 ? 'correct' : 'in a row'}</span
								>
							</span>
						</div>
					</section>
					<Card.Root class="gap-0 text-base">
						<Card.Content class="gap-2">
							<div class="flex items-center justify-between border-b pb-2">
								<h3 class="text-lg font-semibold">Rationale</h3>
								<Button
									variant="ghost"
									tone="neutral"
									shape="circle"
									aria-label="Show rationale"
									onclick={() => {
										showSolution = !showSolution;
										autoRevealed = false;
									}}
								>
									<Eye />
								</Button>
							</div>
							<div
								class="mt-2 break-words transition-[filter] duration-300 {showSolution
									? 'blur-none'
									: 'blur-xs select-none'}"
								aria-hidden={!showSolution}
							>
								<p class="tiptap-content">{current.rationale}</p>
								{@render sources()}
							</div>
						</Card.Content>
					</Card.Root>
				</StudyPanel>
			{/snippet}
			{#snippet footer()}
				<StudyFooter
					label="Quiz controls"
					arrowKeys={false}
					previous={{ run: () => select(currentIndex - 1), disabled: currentIndex === 0 }}
					next={{
						run: () => select(currentIndex + 1),
						disabled: currentIndex === questions.length - 1
					}}
				>
					{#if showConfetti}
						<div class="pointer-events-none absolute -top-8 left-1/2 z-[65] size-0">
							<Confetti />
						</div>
					{/if}
					<div class="flex min-w-0 flex-1 items-center gap-1 md:gap-2">
						<Button variant="ghost" tone="neutral" class="hidden h-11 md:flex" onclick={clear}
							>Clear</Button
						>
						<Button
							tone="success"
							class="h-11 max-md:flex-1"
							disabled={!selected.length}
							onclick={check}>Check</Button
						>
						<Button
							variant={isFlagged ? 'solid' : 'outline'}
							tone="warning"
							shape="circle"
							class="size-11"
							aria-label="Flag question"
							aria-pressed={isFlagged}
							onclick={toggleFlag}
						>
							<Flag size={18} />
						</Button>
						<Button
							tone="secondary"
							class="hidden h-11 md:flex"
							onclick={() => (isShuffled = !isShuffled)}
						>
							<Shuffle size={18} />
							{isShuffled ? 'Unshuffle' : 'Shuffle'}
						</Button>
					</div>
				</StudyFooter>
			{/snippet}

			<div class="p-3 sm:p-4 sm:text-lg lg:text-xl">
				<div class="ms-2 text-base leading-tight font-medium sm:text-xl">{current.stem}</div>
				<div class="my-3 ms-2 text-base leading-tight font-medium text-foreground/70 sm:text-lg">
					Select {current.correctAnswers.length}.
				</div>

				<div class="flex flex-col justify-start space-y-2 md:space-y-3 lg:space-y-4">
					{#each current.options as option, i (option.id)}
						<label
							class="flex w-full cursor-pointer items-center rounded-2xl border-2 p-2 transition-colors duration-200 sm:rounded-full md:p-3 {optionLook(
								option.id
							)}"
						>
							<Checkbox
								class="ms-4 size-4 border-primary/50"
								checked={selected.includes(option.id)}
								onCheckedChange={() => toggleOption(option.id)}
								disabled={eliminated.includes(option.id) || showSolution}
							/>
							<span class="my-3 ml-3 grow text-base text-wrap break-words md:ml-4">
								<span class="mr-2 font-semibold select-none">{String.fromCharCode(65 + i)}.</span>
								<span class={eliminated.includes(option.id) ? 'line-through opacity-50' : ''}
									>{option.text}</span
								>
							</span>
							<div class="mr-2 flex w-12 items-center justify-center md:mr-4 md:w-16">
								<Button
									variant="ghost"
									tone="neutral"
									shape="circle"
									onclick={() => toggleElimination(option.id)}
									disabled={showSolution}
									aria-label="eliminate option {option.id}"
								>
									<Eye />
								</Button>
							</div>
						</label>
					{/each}
				</div>
			</div>
		</StudyShell>
	</div>
</div>

<QuestionNavigatorSheet
	bind:open={navigatorOpen}
	title={moduleInfo.title}
	{items}
	{currentIndex}
	onselect={select}
/>
