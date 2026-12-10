<script lang="ts" module>
	import type { ShowcaseMeta } from '../showcases';

	export const meta: ShowcaseMeta = {
		title: 'Source citations',
		summary:
			'Page chips under a rationale, citing one or several documents. Past two documents or four page groups, the rest opens in a sources dialog.',
		updated: '2026-12-09',
		sources: [
			'src/lib/components/QuestionSources.svelte',
			'src/lib/admin/questions/QuestionSourceEditor.svelte',
			'src/lib/utils/questionSources.ts',
			'src/convex/questions/sourceTools.ts'
		]
	};
</script>

<script lang="ts">
	import type { Id } from '../../../convex/_generated/dataModel';
	import QuestionSources from '#lib/components/QuestionSources.svelte';
	import { citedSources, type CitedSource } from '#lib/utils/questionSources.js';
	import ShowcaseSection from '../ShowcaseSection.svelte';

	const doc = (title: string, pages: number[], quotes: Record<number, string> = {}) => ({
		sourceDocumentId: `fixture-${title}` as Id<'contentLib'>,
		sourceTitle: `${title}.pdf`,
		sourcePageNumbers: pages,
		sourceCitations: Object.entries(quotes).map(([page, quote]) => ({
			pageNumber: Number(page),
			noteFile: `${title}.pdf`,
			quote
		}))
	});

	const glaucoma = doc('Glaucoma Pharmacology', [14, 15, 22], {
		14: 'Pilocarpine contracts the ciliary muscle, opening the trabecular meshwork.',
		15: 'Miosis follows contraction of the iris sphincter.',
		22: 'Timolol lowers aqueous production by blocking beta receptors.'
	});
	const single = citedSources({ generation: glaucoma });
	const pair = citedSources({
		sources: [
			glaucoma,
			doc('Autonomic Nervous System', [40, 41], { 40: 'M3 receptors mediate ciliary contraction.' })
		]
	});
	const many = citedSources({
		sources: [
			doc('Glaucoma Pharmacology', [3, 7, 9, 12, 14, 15, 22, 30]),
			doc('Autonomic Nervous System', [40, 41]),
			doc('Ocular Anatomy Atlas', [8], { 8: 'The ciliary body sits behind the iris root.' }),
			doc('Clinical Procedures Manual', [112, 113]),
			doc('Board Review Notes', [5])
		]
	});

	let editing = $state<CitedSource[]>(pair);
</script>

<ShowcaseSection title="One document" note="An AI citation. Hover a chip for its quote.">
	<QuestionSources sources={single} />
</ShowcaseSection>

<ShowcaseSection title="Two documents" note="Each document gets its own row of page chips.">
	<QuestionSources sources={pair} />
</ShowcaseSection>

<ShowcaseSection
	title="Over the inline cap"
	note="Two documents and four page groups show inline. +N on a row opens the dialog at that document; the button below opens all of them, with quotes readable on touch."
>
	<QuestionSources sources={many} />
</ShowcaseSection>

<ShowcaseSection
	title="Editing"
	note="The question editor shows every document and page, with edit and remove controls."
>
	<QuestionSources
		sources={editing}
		onEditDocument={() => {}}
		onRemoveDocument={(id) => (editing = editing.filter((s) => s.sourceDocumentId !== id))}
		onRemovePage={(id, page) =>
			(editing = editing.flatMap((s) => {
				if (s.sourceDocumentId !== id) return [s];
				const pages = s.sourcePageNumbers.filter((p) => p !== page);
				return pages.length ? [{ ...s, sourcePageNumbers: pages }] : [];
			}))}
	/>
</ShowcaseSection>
