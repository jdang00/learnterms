import type { StoredMarkdownPage } from '../../src/convex/questionStudio/shared';

export function developmentTarget() {
	const deployment = process.env.CONVEX_DEPLOYMENT?.split(/\s/)[0];
	if (
		!deployment?.startsWith('dev:') ||
		process.env.CONVEX_DEPLOY_KEY ||
		process.env.CONVEX_SELF_HOSTED_URL
	)
		throw Error(
			'Only a configured personal Convex development deployment without an override may be evaluated.'
		);
	return deployment;
}

const subject = process.env.STUDIO_EVAL_SUBJECT;
export async function runStudioDev<T>(fn: string, args: unknown): Promise<T> {
	developmentTarget();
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

export type SourcePage = {
	pages: StoredMarkdownPage[];
	nextOffset: number | null;
	pageNumbers: number[];
	sourceIndexedAt: number;
};
export const sourcePage = (documentId: string, offset = 0) =>
	runStudioDev<SourcePage>('context:getSourcePages', { documentId, offset });
