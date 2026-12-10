<script lang="ts">
	import { untrack } from 'svelte';
	import { useConvexClient } from 'convex-svelte';
	import PrintStudio from '#lib/print/PrintStudio.svelte';
	import { PrintStudioState } from '#lib/print/printStudio.svelte.js';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const client = useConvexClient();

	// One studio per document: edits stay local and save in the background, while the live query
	// keeps question content current.
	const documentId = $derived(data.document.data?._id);
	const studio = $derived.by(() => {
		if (!documentId) return null;
		return untrack(
			() => new PrintStudioState(data.document.data!, () => data.document.data, client)
		);
	});
</script>

{#if studio}<PrintStudio {studio} />{/if}
