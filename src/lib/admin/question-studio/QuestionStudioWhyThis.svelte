<script lang="ts">
	import { wordingConcern } from '../../../convex/questionStudio/checks';
	import QuestionStudioPassage from './QuestionStudioPassage.svelte';
	import QuestionStudioRelated from './QuestionStudioRelated.svelte';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import FileText from '@lucide/svelte/icons/file-text';
	import { useConvexClient } from 'convex-svelte';
	import { api } from '../../../convex/_generated/api';
	import { getPostHog } from '#lib/analytics/posthogClient.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { questionTypeLabel } from './questionStudioTypes';
	import type { CandidateQuestion } from './questionStudioTypes';
	import type { CandidateReview } from './questionStudioRun';

	interface Props {
		candidate: CandidateQuestion;
		index: number;
		review?: CandidateReview;
		objective?: string;
		compact?: boolean;
	}

	let { candidate, index, review, objective = '', compact = false }: Props = $props();

	const client = useConvexClient();
	let openingCitationId = $state<string | null>(null);
	let evidenceError = $state('');

	const citations = $derived(candidate.sourceCitations ?? []);
	const evidence = $derived(citations.find((c) => c.anchor && c.quote?.includes(c.anchor)));
	const checks = $derived(
		candidate.metadata.curatorEditedAt
			? 'You edited this question after screening. Check the new wording and answer against the cited text.'
			: candidate.metadata.reviewMode === 'local'
				? 'Quotes and answer structure checked. This draft still needs an independent answer and distractor check.'
				: [
						review &&
							{
								strong:
									wordingConcern(candidate)?.issue === 'unsupported'
										? 'Check the strength of the claim against the highlighted text.'
										: 'The source check passed on the original draft.',
								partial: 'Check the flagged claim against the cited text.',
								weak: 'Weakly supported by the document.'
							}[review.sourceSupport],
						review &&
							(review.answerQuality === 'clear'
								? 'A second model chose the same answer.'
								: 'The editor could not confirm a unique answer.'),
						{
							low: '',
							medium: 'Possible overlap. Compare related questions below.',
							high: 'Likely repeats an existing question.'
						}[candidate.duplicateRisk],
						review?.revisedStem && !review.editorialNote && 'The reviewer rewrote the wording.'
					]
						.filter(Boolean)
						.join(' ')
	);
	const intent = $derived(
		objective || `${questionTypeLabel(candidate.questionType)} · ${candidate.topicTitle}`
	);

	async function openEvidence(citationId: string, pageNumber: number) {
		evidenceError = '';
		const sourceWindow = window.open('about:blank', '_blank');
		if (!sourceWindow) {
			evidenceError = 'Allow pop-ups to open the document.';
			return;
		}
		sourceWindow.opener = null;
		openingCitationId = citationId;

		try {
			const signedUrl = await client.query(api.r2Documents.getDocumentUrl, {
				documentId: candidate.metadata.sourceDocumentId
			});
			const sourceUrl = `${signedUrl.split('#')[0]}#page=${Math.max(1, Math.floor(pageNumber))}`;
			sourceWindow.location.replace(sourceUrl);
			void getPostHog().then((posthog) =>
				posthog?.capture('question_generation_evidence_opened', {
					job_id: candidate.metadata.jobId,
					candidate_index: index,
					page_number: pageNumber,
					harness_version: candidate.metadata.harnessVersion
				})
			);
		} catch (error) {
			sourceWindow.close();
			evidenceError = error instanceof Error ? error.message : 'Unable to open the document.';
		} finally {
			openingCitationId = null;
		}
	}
</script>

<section class="border-t border-border {compact ? 'pt-4' : 'pt-6'}">
	<h3 class="mb-2 text-sm font-semibold">Why this question</h3>
	<div class="space-y-2 text-sm leading-relaxed text-foreground/70">
		<p>{intent}</p>
		{#if evidence?.anchor}
			<blockquote class="border-l-2 border-primary/40 pl-3 text-foreground">
				<span class="mr-1 text-xs font-medium text-primary-ink">Page {evidence.pageNumber}</span>
				{evidence.anchor}
			</blockquote>
		{/if}
		{#if checks}<p>{checks}</p>{/if}
		<div class="flex flex-wrap items-center gap-1.5">
			{#if citations.length}
				<span>From</span>
				{#each citations as citation, citationIndex (`${citation.citationId}:${citationIndex}`)}
					<Button
						variant="outline"
						tone="neutral"
						size="xs"
						class="gap-1 font-normal"
						tooltip={`Open the document at page ${citation.pageNumber}`}
						disabled={openingCitationId !== null}
						onclick={() => openEvidence(citation.citationId, citation.pageNumber)}
					>
						{#if openingCitationId === citation.citationId}
							<Spinner class="size-[11px]" />
						{:else}
							<FileText size={11} />
						{/if}
						page {citation.pageNumber}
					</Button>
				{/each}
			{:else}
				<span class="text-foreground/45">No page reference was attached.</span>
			{/if}
		</div>
		{#if citations.some((c) => c.quote)}
			<details class="surface-inset p-3">
				<summary class="cursor-pointer text-xs font-medium text-primary-ink"
					>Read cited passages</summary
				>
				{#each citations as citation, i (candidate.topicId + ':' + citation.citationId + ':' + i)}
					{#if citation.quote}
						<QuestionStudioPassage
							page={citation.pageNumber}
							quote={citation.quote}
							anchor={citation.anchor}
						/>
					{/if}
				{/each}
			</details>
		{/if}
		{#if candidate.metadata.jobId && review}
			<QuestionStudioRelated jobId={candidate.metadata.jobId} {index} />
		{/if}
		{#if evidenceError}
			<p class="text-xs text-error-ink" role="alert">{evidenceError}</p>
		{/if}
	</div>
</section>
