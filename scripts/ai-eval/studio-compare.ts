/** Compare two development runs on the same reading. Dry run by default.
 * Source text, model output, identities and raw prompts stay out of the report. */
import { parseArgs } from 'node:util';
import { ASTRA } from '../../src/convex/aiModels';
import { reviewFlags } from '../../src/convex/questionStudio/checks';
import { mechanicalCandidateGate } from '../../src/convex/questionStudio/candidates';
import { estimateQualityInputTokens } from '../../src/convex/questionStudio/tokenEstimate';
import { callOpenAI, estimateOpenAICost } from '../../src/convex/questionStudio/openAI';
import { jobVersion } from '../../src/convex/questionStudio/version';
import { questionTypes } from '../../src/convex/questionStudio/questionTypes';
import type { QualityCaller } from '../../src/convex/questionStudio/quality';
import type { GenerationJobSnapshot } from '../../src/convex/questionStudio/shared';
import { auditItems, type AuditItem } from './studio-audit';
import { runStudioDev, sourcePage, type SourcePage } from './studio-dev';

const { values } = parseArgs({
	args: Bun.argv.slice(2),
	options: {
		before: { type: 'string' },
		after: { type: 'string' },
		run: { type: 'boolean' },
		budget: { type: 'string' },
		help: { type: 'boolean' }
	}
});
if (values.help) {
	console.log(
		'Use STUDIO_EVAL_SUBJECT and --before JOB --after JOB to inspect two finished dev runs. Add OPENAI_API_KEY, --run and --budget USD to pay for blinded review. No drafts are changed.'
	);
	process.exit(0);
}
if (!values.before || !values.after || values.before === values.after)
	throw Error('Choose two different completed development jobs. See --help.');
const budget = Number(values.budget);
const apiKey = process.env.OPENAI_API_KEY;
if (values.run && (!Number.isFinite(budget) || budget <= 0 || !apiKey))
	throw Error('Provide OPENAI_API_KEY and a positive --budget to grade.');
async function load(jobId: string) {
	const job = await runStudioDev<GenerationJobSnapshot | null>('jobs:getGenerationJob', { jobId });
	if (
		!job?.production ||
		job.status !== 'ready' ||
		!job.requestedCounts ||
		!job.candidates.length ||
		job.candidates.some((q) => q.metadata.curatorEditedAt)
	)
		throw Error('Use two ready runs with unedited questions.');
	return { ...job, requestedCounts: job.requestedCounts, production: job.production };
}
const [before, after] = await Promise.all([load(values.before), load(values.after)]);
const sameList = (a: unknown[] | undefined, b: unknown[] | undefined) =>
	JSON.stringify(a?.toSorted()) === JSON.stringify(b?.toSorted());
if (
	before.documentId !== after.documentId ||
	before.moduleId !== after.moduleId ||
	before.sourceIndexedAt !== after.sourceIndexedAt ||
	before.sourceMode !== after.sourceMode ||
	!sameList(before.selectedPageNumbers, after.selectedPageNumbers) ||
	!sameList(before.production.selectedTopicIds, after.production.selectedTopicIds) ||
	questionTypes.some((t) => before.requestedCounts[t] !== after.requestedCounts[t]) ||
	before.production.focus !== after.production.focus
)
	throw Error(
		'Compare the same document version, destination, selection, focus and requested mix.'
	);

const pages = new Map<number, string>();
let next: number | null = 0;
do {
	const chunk: SourcePage = await sourcePage(before.documentId, next);
	if (chunk.sourceIndexedAt !== before.sourceIndexedAt)
		throw Error('The document changed after generation.');
	for (const p of chunk.pages) pages.set(p.pageNumber, p.text);
	next = chunk.nextOffset;
} while (next !== null);
type Result = Awaited<ReturnType<typeof auditItems>>[number];
type Sample = { item: AuditItem; flagged: boolean; verdict?: Result };
function prepare(job: typeof before) {
	const flags = new Set(reviewFlags(job.candidates, job.production.editorial?.flaggedIndexes));
	const complete =
		job.production.editorial?.checked === job.candidates.length && !job.production.coverageWarning;
	const data: Sample[] = job.candidates.map((q, i) => {
		const type = q.questionType;
		if (
			!type ||
			!mechanicalCandidateGate(q).pass ||
			q.metadata.jobId !== job._id ||
			q.metadata.harnessVersion !== jobVersion(job) ||
			q.metadata.sourceDocumentId !== job.documentId ||
			!q.sourceCitations?.some((c) => c.anchor) ||
			q.metadata.reviewMode !== 'independent'
		)
			throw Error('Invalid candidate or provenance.');
		const evidence = q.sourceCitations.map(({ pageNumber, quote, citationId, anchor }) => {
			if (
				!quote ||
				!pages.get(pageNumber)?.includes(quote) ||
				(anchor && !quote.includes(anchor)) ||
				!job.production.supportPages?.[type].includes(pageNumber) ||
				(job.selectedPageNumbers && !job.selectedPageNumbers.includes(pageNumber))
			)
				throw Error('A citation failed source verification.');
			return { quote, citationId };
		});
		return {
			item: {
				stem: q.stem,
				type,
				options: q.options,
				answerIndex: q.options.indexOf(q.correctAnswers[0]),
				rationale: q.rationale,
				evidence
			},
			flagged: !complete || flags.has(i)
		};
	});
	return {
		data,
		report: () => {
			const eligible = data.filter((r) => !r.flagged);
			const cost = job.usage?.calls === job.usage?.costKnownCalls ? job.usage?.costUsd : undefined;
			const ratio = (n: number) => (cost !== undefined && n ? Number((cost / n).toFixed(5)) : null);
			const keep = data.filter((r) => r.verdict?.keep).length;
			return {
				version: jobVersion(job),
				requested: job.requestedCount,
				delivered: data.length,
				seconds: ((job.completedAt ?? job.updatedAt) - job.createdAt) / 1000,
				verifiedPassages: data.reduce((n, r) => n + r.item.evidence.length, 0),
				citedPages: new Set(job.candidates.flatMap((q) => q.sourcePageNumbers)).size,
				blockedRepeats: job.blockedDuplicateCount,
				completeReview: complete,
				unflagged: eligible.length,
				calls: job.usage?.calls,
				estimatedUsd: cost ?? null,
				perDelivered: ratio(data.length),
				perUnflagged: ratio(eligible.length),
				audit: values.run
					? {
							keep,
							editOrReject: data.length - keep,
							perRecommended: ratio(keep),
							unflaggedKeep: eligible.filter((r) => r.verdict?.keep).length,
							byType: questionTypes.map((type) => {
								const rows = data.filter((r) => r.item.type === type);
								return { type, n: rows.length, keep: rows.filter((r) => r.verdict?.keep).length };
							}),
							issues: Object.fromEntries(
								[
									...new Set(data.filter((r) => !r.verdict?.keep).map((r) => r.verdict?.failure))
								].map((key) => [
									key,
									data.filter((r) => !r.verdict?.keep && r.verdict?.failure === key).length
								])
							)
						}
					: undefined
			};
		}
	};
}
const left = prepare(before),
	right = prepare(after);
let graderUsd = 0;
if (values.run) {
	const call: QualityCaller = async (req) => {
		const input = estimateQualityInputTokens(req);
		const hold = estimateOpenAICost(ASTRA, {
			inputTokens: input,
			cacheWriteTokens: input,
			outputTokens: req.maxOutputTokens
		});
		if (graderUsd + hold > budget)
			throw Error(
				'Stopped before the next grading call at $' +
					graderUsd.toFixed(4) +
					'. No partial quality score.'
			);
		const res = await callOpenAI(req, apiKey!, ASTRA);
		if (res.costUsd === undefined) throw Error('Unknown grader cost. Stopping.');
		graderUsd += res.costUsd;
		return res;
	};
	const mixed = [...left.data, ...right.data];
	let seed = 741282;
	for (let i = mixed.length - 1; i > 0; i--) {
		seed = (seed * 48271) % 2147483647;
		const j = Math.floor((seed / 2147483647) * (i + 1));
		[mixed[i], mixed[j]] = [mixed[j], mixed[i]];
	}
	for (let i = 0; i < mixed.length; i += 5) {
		const group = mixed.slice(i, i + 5);
		const grades = await auditItems(
			group.map((r) => r.item),
			call
		);
		group.forEach((r, j) => {
			r.verdict = grades[j];
		});
		console.log(
			'Graded',
			i + group.length,
			'of',
			mixed.length,
			'· estimated grader spend',
			graderUsd.toFixed(4)
		);
	}
}
console.log(
	JSON.stringify(
		{
			before: left.report(),
			after: right.report(),
			graderUsd,
			caveat:
				'The saved and pending bank may have changed between runs. Model recommendations are a proxy for curator acceptance.'
		},
		null,
		2
	)
);
