<script lang="ts">
	import { untrack } from 'svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '../../../../convex/_generated/api.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import QuestionAssistPanel from './QuestionAssistPanel.svelte';
	import type { QuestionAssist } from './questionAssist.svelte';

	let { assist, moduleId }: { assist: QuestionAssist; moduleId: string } = $props();

	const run = useQuery(api.questionAssist.runs.getQuestionAssistRun, () =>
		assist.runId ? { runId: assist.runId } : 'skip'
	);
	const current = $derived(run.data && run.data._id === assist.runId ? run.data : null);

	$effect(() => {
		const done = current?.status === 'done' ? current : null;
		if (done?.result) {
			const result = done.result;
			untrack(() => assist.apply(done._id, result));
		}
	});
</script>

{#if assist.runId || assist.starting || assist.error}
	<QuestionAssistPanel
		run={current}
		error={assist.error}
		onUndo={assist.undo ? () => assist.revert() : undefined}
		onDismiss={() => assist.dismiss()}
		onRetry={() => {
			assist.dismiss();
			void assist.start(moduleId);
		}}
	/>
{:else if assist.supported}
	<Button
		variant="ghost"
		tone="primary"
		size="xs"
		class="gap-1"
		disabled={Boolean(assist.blocker)}
		title={assist.blocker ?? undefined}
		onclick={() => assist.start(moduleId)}
	>
		<Sparkles size={12} />Draft with AI
	</Button>
{/if}
