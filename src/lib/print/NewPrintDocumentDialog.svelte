<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { useConvexClient } from 'convex-svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { api } from '../../convex/_generated/api';
	import type { Id } from '../../convex/_generated/dataModel';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { getErrorText } from '#lib/utils/errorHandling.js';

	type ModuleRow = { _id: Id<'module'>; title: string; emoji?: string; questionCount: number };

	let {
		open = $bindable(false),
		classId,
		modules
	}: { open?: boolean; classId: Id<'class'>; modules: ModuleRow[] } = $props();

	const client = useConvexClient();
	let title = $state('');
	const selected = new SvelteSet<Id<'module'>>();
	let creating = $state(false);
	let error = $state<string | null>(null);

	const withQuestions = $derived(modules.filter((module) => module.questionCount > 0));
	const total = $derived(
		withQuestions
			.filter((module) => selected.has(module._id))
			.reduce((sum, module) => sum + module.questionCount, 0)
	);
	const allSelected = $derived(
		withQuestions.length > 0 && withQuestions.every((module) => selected.has(module._id))
	);

	function toggle(id: Id<'module'>, checked: boolean) {
		if (checked) selected.add(id);
		else selected.delete(id);
	}

	function toggleAll() {
		const select = !allSelected;
		selected.clear();
		if (select) for (const module of withQuestions) selected.add(module._id);
	}

	async function create() {
		if (!selected.size || creating) return;
		creating = true;
		error = null;
		try {
			const documentId = await client.mutation(api.print.documents.create, {
				classId,
				moduleIds: [...selected],
				title
			});
			open = false;
			await goto(resolve('/admin/[classId]/print/[documentId]', { classId, documentId }));
		} catch (err) {
			error = getErrorText(err);
		} finally {
			creating = false;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>New print document</Dialog.Title>
		</Dialog.Header>

		<div class="space-y-4">
			<div class="space-y-1.5">
				<Label for="print-new-title">Title</Label>
				<Input id="print-new-title" bind:value={title} placeholder="Midterm" />
			</div>
			<div class="space-y-1.5">
				<div class="flex items-center justify-between">
					<span class="text-sm font-medium">Modules</span>
					<Button variant="ghost" tone="neutral" size="xs" onclick={toggleAll}>
						{allSelected ? 'Clear' : 'Select all'}
					</Button>
				</div>
				<ul class="surface-inset max-h-72 overflow-y-auto p-1">
					{#each withQuestions as module (module._id)}
						<li>
							<label
								class="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-muted"
							>
								<Checkbox
									checked={selected.has(module._id)}
									onCheckedChange={(checked) => toggle(module._id, checked === true)}
								/>
								<span class="min-w-0 flex-1 truncate text-sm">
									{module.emoji || '📘'}&nbsp; {module.title}
								</span>
								<span class="text-xs tabular-nums text-muted-foreground"
									>{module.questionCount}</span
								>
							</label>
						</li>
					{/each}
				</ul>
			</div>
			{#if error}<p role="alert" class="text-sm text-error-ink">{error}</p>{/if}
		</div>

		<Dialog.Footer>
			<Button variant="ghost" tone="neutral" onclick={() => (open = false)}>Cancel</Button>
			<Button onclick={create} disabled={!selected.size} loading={creating}>
				Create{total ? ` · ${total} questions` : ''}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
