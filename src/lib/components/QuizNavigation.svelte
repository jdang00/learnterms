<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	let { questions, handleSelect, currentlySelected, qs } = $props();

	let reactiveInteractedQuestions = $derived(qs?.liveInteractedQuestions || []);
	let reactiveFlags = $derived(qs?.liveFlaggedQuestions || []);
</script>

<div
	data-exam-nav
	class="flex flex-row w-full overflow-x-auto overflow-y-hidden whitespace-nowrap space-x-4 relative items-center border border-border px-6 py-3 rounded-4xl h-20 min-h-20 max-h-20 flex-none"
>
	{#each questions.data as question, index (question._id)}
		<div
			class="relative inline-flex"
			data-exam-nav-item
			data-current={currentlySelected._id === question._id || undefined}
			data-answered={reactiveInteractedQuestions.includes(question._id) || undefined}
			data-flagged={reactiveFlags.includes(question._id) || undefined}
		>
			{#if reactiveFlags.includes(question._id)}
				<span
					data-exam-flag
					class="pointer-events-none absolute -top-0.5 -right-0.5 z-[1] size-3.5 rounded-full bg-warning ring-2 ring-background"
					aria-hidden="true"
				></span>
			{/if}
			<Button
				bind:ref={qs.questionButtons[index]}
				variant="soft"
				shape="circle"
				tone={reactiveInteractedQuestions.includes(question._id) ? 'accent' : 'neutral'}
				class={currentlySelected._id === question._id
					? 'ring-2 ring-primary ring-offset-2 ring-offset-background'
					: ''}
				aria-current={currentlySelected._id === question._id ? 'step' : undefined}
				aria-label="Question {index + 1}"
				onclick={() => handleSelect(question)}>{index + 1}</Button
			>
		</div>
	{/each}
</div>
