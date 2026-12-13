/** Exercise the real development workflow without saving any questions or logging course text. */
import { parseArgs } from 'node:util';
import type { Id } from '../../src/convex/_generated/dataModel';
import type {
	GenerationJobSnapshot,
	TopicMapItem,
	StoredMarkdownPage
} from '../../src/convex/questionStudio/shared';
import {
	questionTypes,
	MAX_GENERATED_QUESTIONS,
	runBudget
} from '../../src/convex/questionStudio/questionTypes';
import { normalizeSelectedPages } from '../../src/convex/questionStudio/pageSelection';
import { scoreDuplicateRisk } from '../../src/convex/questionStudio/duplicates';
import { mechanicalCandidateGate } from '../../src/convex/questionStudio/candidates';
import { reviewFlags } from '../../src/convex/questionStudio/checks';
import { remainingCounts } from '../../src/convex/questionStudio/coverage';

const { values } = parseArgs({
	args: Bun.argv.slice(2),
	options: {
		module: { type: 'string' },
		document: { type: 'string' },
		pages: { type: 'string' },
		topics: { type: 'string' },
		counts: { type: 'string' },
		budget: { type: 'string' },
		resume: { type: 'string' },
		compare: { type: 'string' },
		run: { type: 'boolean' },
		close: { type: 'boolean' },
		help: { type: 'boolean' }
	}
});
if (values.help) {
	console.log(
		'Set STUDIO_EVAL_SUBJECT to your dev curator subject. Use --module ID --document ID --pages 2-12,14 --counts 6,3,1. In topic mode replace --pages with --topics 1-5,7 (one-based map positions). Add --run --budget USD to launch. --close dismisses only the newly created run. --resume ID reports an existing dev run. Add --compare ID to also check overlap with a second completed run in the same module.'
	);
	process.exit(0);
}

const deployment = process.env.CONVEX_DEPLOYMENT?.split(/\s/)[0];
if (
	!deployment?.startsWith('dev:') ||
	process.env.CONVEX_DEPLOY_KEY ||
	process.env.CONVEX_SELF_HOSTED_URL
)
	throw Error(
		'Only a configured personal Convex development deployment without an override may be evaluated.'
	);
const subject = process.env.STUDIO_EVAL_SUBJECT;
async function run<T>(fn: string, args: unknown): Promise<T> {
	if (!subject) throw Error('Set STUDIO_EVAL_SUBJECT to your dev curator subject.');
	const proc = Bun.spawn(
		[
			'bunx',
			'convex',
			'run',
			'--deployment',
			'dev',
			'--codegen',
			'disable',
			'--identity',
			JSON.stringify({ subject }),
			'questionStudio/' + fn,
			JSON.stringify(args)
		],
		{ stdout: 'pipe', stderr: 'pipe' }
	);
	const [out, err] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text()
	]);
	if (await proc.exited)
		throw Error(
			'Convex ' +
				fn +
				' failed. ' +
				err
					.split('\n')
					.find((line) => line.includes('Uncaught Error:'))
					?.slice(0, 180)
		);
	return JSON.parse(out);
}

type SourcePage = {
	pages: StoredMarkdownPage[];
	nextOffset: number | null;
	pageNumbers: number[];
	sourceIndexedAt: number;
};
const read = (documentId: string, offset = 0) =>
	run<SourcePage>('context:getSourcePages', { documentId, offset });
function pageList(value: string) {
	const result = value.split(',').flatMap((part) => {
		const match = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
		if (!match) throw Error('Use page numbers and ranges, e.g. 1,3-5.');
		const from = Number(match[1]),
			to = Number(match[2] ?? match[1]);
		if (to < from || to - from > 150) throw Error('Invalid range');
		return Array.from({ length: to - from + 1 }, (_, i) => from + i);
	});
	return normalizeSelectedPages(result);
}

async function launch() {
	const { document: documentId, module: moduleId, pages, topics, counts: mix } = values;
	if (
		!documentId ||
		!moduleId ||
		Boolean(pages) === Boolean(topics) ||
		!mix ||
		!/^\d+,\d+,\d+$/.test(mix)
	)
		throw Error(
			'Provide --module, --document, either --pages or --topics, and --counts. See --help.'
		);
	const [learn, clinical, criticalThinking] = mix.split(',').map(Number);
	const requestedCount = learn + clinical + criticalThinking;
	if (requestedCount < 1 || requestedCount > MAX_GENERATED_QUESTIONS) throw Error('Invalid total');
	const counts = { learn, clinical, criticalThinking };
	const positions = pageList((pages ?? topics)!);
	const selectedPageNumbers = pages ? positions : undefined;
	const estimate = runBudget(requestedCount);
	console.log({
		deployment,
		counts,
		mode: pages ? 'pages' : 'topics',
		selected: positions.length,
		estimatedLimitUsd: estimate
	});
	if (!values.run) {
		console.log('Dry run. No requests made.');
		process.exit(0);
	}
	if (!Number.isFinite(Number(values.budget)) || Number(values.budget) < estimate)
		throw Error('Specify a per-run --budget in USD covering the estimated limit.');
	const source = await read(documentId);
	if (selectedPageNumbers && !selectedPageNumbers.every((p) => source.pageNumbers.includes(p)))
		throw Error('Unknown source page.');
	const map = topics
		? await run<{ _id: string; updatedAt: number; topics: TopicMapItem[] } | null>(
				'context:getLatestSavedTopicMap',
				{ moduleId, documentId }
			)
		: null;
	if (topics && (!map || positions.some((i) => !map.topics[i - 1])))
		throw Error('Select valid topic positions on a current saved map.');
	return await run<Id<'questionStudioJobs'>>('jobs:createGenerationJob', {
		moduleId,
		documentId,
		requestedCount,
		counts,
		sourceMode: topics ? 'topics' : 'pages',
		topicMap: map ? { id: map._id, updatedAt: map.updatedAt } : undefined,
		selectedPageNumbers,
		sourceIndexedAt: source.sourceIndexedAt,
		launch: { topics: map ? positions.map((i) => map.topics[i - 1]) : [] }
	});
}

if (values.resume && (values.close || values.run))
	throw Error('--resume only reads an existing run.');
const jobId = values.resume ?? (await launch());
console.log('Tracking dev run', jobId);
let last = '';
const deadline = Date.now() + 810000;
while (true) {
	const job = await run<GenerationJobSnapshot | null>('jobs:getGenerationJob', { jobId });
	if (!job?.production || !job.requestedCounts) throw Error('Expected a Studio v37 dev run.');
	const snapshot = [
		job.status,
		job.production.round,
		job.candidates.length,
		job.usage?.calls ?? 0,
		job.usage?.costUsd.toFixed(4) ?? 'unknown'
	].join(' ');
	if (snapshot !== last) {
		console.log(snapshot);
		last = snapshot;
	}
	if (job.status !== 'ready' && job.status !== 'failed') {
		if (Date.now() >= deadline) throw Error('Stopping observation. Resume with --resume ' + jobId);
		await Bun.sleep(5500);
		continue;
	}
	const peer = values.compare
		? await run<GenerationJobSnapshot | null>('jobs:getGenerationJob', { jobId: values.compare })
		: null;
	if (
		values.compare &&
		(!peer || peer._id === job._id || peer.moduleId !== job.moduleId || peer.status !== 'ready')
	)
		throw Error('Use a different completed comparison run in the same module.');
	const crossRisk = peer
		? job.candidates.map((c) => scoreDuplicateRisk(c, [], peer.candidates).risk)
		: [];
	const crossDuplicates = crossRisk.filter((r) => r === 'high').length;
	const pages = new Map<number, string>();
	let offset: number | null = 0;
	do {
		const batch: SourcePage = await read(job.documentId, offset);
		if (batch.sourceIndexedAt !== job.sourceIndexedAt)
			throw Error('Source changed. No comparison made.');
		for (const p of batch.pages) pages.set(p.pageNumber, p.text);
		offset = batch.nextOffset;
	} while (offset !== null);
	let anchors = 0,
		citations = 0,
		mismatch = 0,
		duplicates = 0,
		invalid = 0;
	const visited = new Set<number>();
	for (const [i, c] of job.candidates.entries()) {
		if (
			!mechanicalCandidateGate(c).pass ||
			c.metadata.jobId !== jobId ||
			!c.questionType ||
			c.metadata.sourceDocumentId !== job.documentId ||
			c.metadata.reviewMode !== 'independent' ||
			!c.sourceCitations?.some((c) => c.anchor)
		)
			invalid++;
		if (scoreDuplicateRisk(c, [], job.candidates.slice(0, i)).risk === 'high') duplicates++;
		const allowed = c.questionType ? job.production.supportPages?.[c.questionType] : undefined;
		for (const citation of c.sourceCitations ?? []) {
			const { quote, pageNumber, anchor } = citation;
			visited.add(pageNumber);
			citations++;
			if (anchor) anchors++;
			if (
				!quote ||
				!pages.get(pageNumber)?.includes(quote) ||
				(anchor && !quote.includes(anchor)) ||
				(job.selectedPageNumbers && !job.selectedPageNumbers.includes(pageNumber)) ||
				!allowed?.includes(pageNumber)
			)
				mismatch++;
		}
	}
	const delivered = Object.fromEntries(
		questionTypes.map((t) => [t, job.candidates.filter((c) => c.questionType === t).length])
	);
	const cost = job.usage?.costUsd;
	const remaining = remainingCounts(job.requestedCounts, job.candidates);
	const full = questionTypes.every((t) => delivered[t] === job.requestedCounts![t]);
	console.log(
		JSON.stringify(
			{
				requested: job.requestedCounts,
				delivered,
				remaining,
				full,
				seconds: ((job.completedAt ?? job.updatedAt) - job.createdAt) / 1000,
				attempts: job.production.attempted,
				rounds: job.production.round,
				withheld: job.production.withheld,
				alternates: job.production.alternates,
				repeatsBlocked: job.blockedDuplicateCount,
				coverageWarning: job.production.coverageWarning,
				editorial: job.production.editorial && {
					checked: job.production.editorial.checked,
					flagged: job.production.editorial.flaggedIndexes.length,
					includingCurrentWarnings: reviewFlags(
						job.candidates,
						job.production.editorial.flaggedIndexes
					).length,
					suggestions: job.production.editorial.suggestions
				},
				comparison: peer
					? {
							otherCount: peer.candidates.length,
							high: crossDuplicates,
							medium: crossRisk.filter((r) => r === 'medium').length
						}
					: undefined,
				invalid,
				duplicates,
				differentPages: visited.size,
				citations,
				anchors,
				mismatch,
				costUsd: cost,
				costPerDelivered: cost && job.candidates.length ? cost / job.candidates.length : null,
				calls: job.usage?.calls,
				known: job.usage?.costKnownCalls,
				failures: job.usage?.failedCalls,
				stages: job.usage?.byStage
			},
			null,
			2
		)
	);
	if (values.close && !job.savedCandidateIndexes?.length)
		await run('jobs:clearCurrentGenerationJob', { jobId });
	if (
		invalid ||
		duplicates ||
		crossDuplicates ||
		mismatch ||
		!full ||
		job.production.coverageWarning ||
		job.usage?.calls !== job.usage?.costKnownCalls
	)
		process.exitCode = 1;
	break;
}
