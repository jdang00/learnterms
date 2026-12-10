<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Plus from '@lucide/svelte/icons/plus';
	import Printer from '@lucide/svelte/icons/printer';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { resolve } from '$app/paths';
	import { useConvexClient } from 'convex-svelte';
	import { toast } from 'svelte-sonner';
	import { api } from '../../../../convex/_generated/api';
	import type { Id } from '../../../../convex/_generated/dataModel';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import * as Empty from '#lib/components/ui/empty/index.js';
	import { LoadingState } from '#lib/components/ui/spinner/index.js';
	import NewPrintDocumentDialog from '#lib/print/NewPrintDocumentDialog.svelte';
	import { getErrorText } from '#lib/utils/errorHandling.js';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const client = useConvexClient();
	const classId = $derived(data.classId as Id<'class'>);
	const documents = $derived(data.documents);
	const subscription = $derived(data.subscription.data);
	const pro = $derived(subscription?.isPro || subscription?.role === 'dev');
	let creating = $state(false);

	function formatDate(timestamp: number) {
		return new Date(timestamp).toLocaleDateString(undefined, {
			month: 'short',
			day: 'numeric',
			year: 'numeric'
		});
	}

	async function remove(documentId: Id<'printDocuments'>) {
		try {
			await client.mutation(api.print.documents.remove, { documentId });
		} catch (error) {
			toast.error(getErrorText(error));
		}
	}
</script>

<div class="mx-auto max-w-3xl p-6 sm:p-8">
	<Button
		href={resolve('/admin/[classId]', { classId })}
		variant="ghost"
		tone="neutral"
		class="mb-4"><ArrowLeft size={16} />{data.classInfo.data?.name ?? 'Back'}</Button
	>
	<div class="mb-6 flex items-center justify-between gap-4">
		<h1 class="title-page">Print</h1>
		{#if pro}<Button onclick={() => (creating = true)}><Plus />New</Button>{/if}
	</div>

	{#if documents.isLoading || data.subscription.isLoading}
		<LoadingState label="Loading…" />
	{:else if !pro}
		<Empty.Root class="surface-dashed py-14">
			<Empty.Header>
				<Empty.Media variant="icon" class="size-14 bg-primary/10 text-primary-ink [&_svg]:size-6"
					><Printer /></Empty.Media
				>
				<Empty.Title>Printing is part of Curator Pro</Empty.Title>
			</Empty.Header>
			<Empty.Content>
				<Button size="sm" href={resolve('/pricing')}>See plans</Button>
			</Empty.Content>
		</Empty.Root>
	{:else if !documents.data?.length}
		<Empty.Root class="surface-dashed py-14">
			<Empty.Header>
				<Empty.Media variant="icon" class="size-14 bg-primary/10 text-primary-ink [&_svg]:size-6"
					><Printer /></Empty.Media
				>
				<Empty.Title>No print documents</Empty.Title>
			</Empty.Header>
			<Empty.Content>
				<Button size="sm" onclick={() => (creating = true)}><Plus />New</Button>
			</Empty.Content>
		</Empty.Root>
	{:else}
		<ul class="space-y-2">
			{#each documents.data as document (document._id)}
				<li
					class="surface-sm flex items-center gap-3 p-1.5 pl-4 transition-colors hover:bg-muted/50"
				>
					<a
						class="min-w-0 flex-1 py-2"
						href={resolve('/admin/[classId]/print/[documentId]', {
							classId,
							documentId: document._id
						})}
					>
						<div class="truncate font-medium">{document.title}</div>
						<div class="text-xs tabular-nums text-muted-foreground">
							{document.questionCount} questions · Edited {formatDate(
								document.updatedAt
							)}{document.printedAt ? ` · Printed ${formatDate(document.printedAt)}` : ''}
						</div>
					</a>
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<Button
									{...props}
									variant="ghost"
									tone="neutral"
									size="sm"
									shape="circle"
									aria-label="Options for {document.title}"><Ellipsis /></Button
								>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="end">
							<DropdownMenu.Item variant="destructive" onclick={() => remove(document._id)}>
								<Trash2 />Delete
							</DropdownMenu.Item>
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<NewPrintDocumentDialog bind:open={creating} {classId} modules={data.modules.data ?? []} />
