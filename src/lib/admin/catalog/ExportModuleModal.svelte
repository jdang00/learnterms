<script lang="ts" module>
	export type ExportFormat = 'pdf' | 'txt' | 'json' | 'csv';
</script>

<script lang="ts">
	import FileText from '@lucide/svelte/icons/file-text';
	import FileJson from '@lucide/svelte/icons/file-json';
	import FileSpreadsheet from '@lucide/svelte/icons/file-spreadsheet';
	import Printer from '@lucide/svelte/icons/printer';
	import type { LucideIcon } from '@lucide/svelte';
	import type { Doc } from '../../../convex/_generated/dataModel';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';

	type ModuleItem = Doc<'module'> & {
		questionCount: number;
		tags?: { _id: string; name: string; color?: string }[];
	};

	let {
		isOpen,
		onClose,
		onExport,
		moduleItem,
		isExporting
	}: {
		isOpen: boolean;
		onClose: () => void;
		onExport: (format: ExportFormat) => void;
		moduleItem: ModuleItem | null;
		isExporting: boolean;
	} = $props();

	const FORMATS: Array<{ format: ExportFormat; label: string; icon: LucideIcon }> = [
		{ format: 'pdf', label: 'PDF', icon: Printer },
		{ format: 'txt', label: 'Text (.txt)', icon: FileText },
		{ format: 'json', label: 'JSON (.json)', icon: FileJson },
		{ format: 'csv', label: 'Spreadsheet (.csv)', icon: FileSpreadsheet }
	];
</script>

<Dialog.Root
	open={isOpen}
	onOpenChange={(open) => {
		if (!open) onClose();
	}}
>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title class="text-lg font-bold">Export questions</Dialog.Title>
			<Dialog.Description>{moduleItem?.title}</Dialog.Description>
		</Dialog.Header>

		<div class="grid grid-cols-1 gap-2">
			{#each FORMATS as { format, label, icon: Icon } (format)}
				<Button
					variant={format === 'pdf' ? 'solid' : 'outline'}
					tone={format === 'pdf' ? 'primary' : 'neutral'}
					shape="rect"
					class="h-12 justify-start px-4"
					onclick={() => onExport(format)}
					disabled={isExporting}
				>
					<Icon />{label}
				</Button>
			{/each}
		</div>

		<Dialog.Footer>
			<Button variant="ghost" tone="neutral" onclick={onClose}>Cancel</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
