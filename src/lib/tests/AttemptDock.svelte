<script lang="ts">
	import Eraser from '@lucide/svelte/icons/eraser';
	import Flag from '@lucide/svelte/icons/flag';
	import Save from '@lucide/svelte/icons/save';
	import Send from '@lucide/svelte/icons/send';
	import StudyFooter from '#lib/components/study/StudyFooter.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import type { AttemptRunnerState } from './attempt.svelte';

	let { runner, onSubmitRequest }: { runner: AttemptRunnerState; onSubmitRequest: () => void } =
		$props();
	const flagged = $derived(runner.currentResponse?.isFlagged ?? false);
	const flagLabel = $derived(flagged ? 'Remove flag' : 'Flag for review');
</script>

<StudyFooter
	label="Test controls"
	previous={{ run: () => runner.previousQuestion(), disabled: runner.currentIndex === 0 }}
	next={{ run: () => runner.nextQuestion(), disabled: runner.isLastQuestion }}
>
	<div class="flex min-w-0 flex-1 items-center gap-1 md:gap-2">
		<Button
			variant="ghost"
			tone="neutral"
			class="h-11 max-md:w-11 max-md:px-0"
			aria-label="Clear answer"
			onclick={() => runner.clearCurrent()}
		>
			<Eraser size={18} class="md:hidden" /><span class="max-md:hidden">Clear</span>
		</Button>
		<Button
			variant={flagged ? 'solid' : 'outline'}
			tone="warning"
			shape="circle"
			class="size-11"
			onclick={() => runner.toggleCurrentFlag()}
			aria-label={flagLabel}
			aria-pressed={flagged}
			tooltip={flagLabel}
			tooltipKbd="F"
			data-command="flag"
		>
			<Flag size={18} />
		</Button>
		<Button
			variant="ghost"
			tone="neutral"
			shape="circle"
			class="size-11 max-md:hidden"
			onclick={() => void runner.flushSync(true)}
			aria-label="Save progress"
			tooltip="Save progress"
		>
			<Save size={18} />
		</Button>
		<Button
			variant={runner.isLastQuestion ? 'solid' : 'soft'}
			class="h-11 max-md:min-w-28 max-md:flex-1"
			onclick={onSubmitRequest}
			disabled={runner.isSubmitting}
		>
			<Send size={16} />
			{runner.isSubmitting ? 'Submitting…' : 'Submit'}
		</Button>
	</div>
</StudyFooter>
