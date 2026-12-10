// Packs measured blocks into fixed-size pages and columns. Pure, so the on-screen sheets and the
// printed pages come from the same layout.

export type FlowBlock = {
	id: string;
	height: number;
	/** Keep on the same column as the next block (a stem stays with its options). */
	keepWithNext?: boolean;
};

export type FlowPage = { columns: string[][] };

export type FlowOptions = {
	columns: number;
	/** Usable column height on every page. */
	height: number;
	/** Extra space taken on the first page (the title block). */
	firstPageReserve?: number;
	/** Extra space taken on later pages (the running header). */
	laterPageReserve?: number;
};

/** Consecutive keep-with-next blocks form one group that moves to the next column together. */
function groups(blocks: FlowBlock[]) {
	const out: FlowBlock[][] = [];
	let current: FlowBlock[] = [];
	for (const block of blocks) {
		current.push(block);
		if (!block.keepWithNext) {
			out.push(current);
			current = [];
		}
	}
	if (current.length) out.push(current);
	return out;
}

export function paginate(blocks: FlowBlock[], options: FlowOptions): FlowPage[] {
	const { columns, height } = options;
	const pages: FlowPage[] = [];
	let page: FlowPage | null = null;
	let column = 0;
	let used = 0;

	const capacity = () =>
		height -
		(pages.length === 1 ? (options.firstPageReserve ?? 0) : (options.laterPageReserve ?? 0));

	const newPage = () => {
		page = { columns: Array.from({ length: columns }, () => []) };
		pages.push(page);
		column = 0;
		used = 0;
	};
	const nextColumn = () => {
		if (column + 1 < columns) {
			column++;
			used = 0;
		} else newPage();
	};
	const place = (block: FlowBlock) => {
		page!.columns[column].push(block.id);
		used += block.height;
	};
	const columnEmpty = () => page!.columns[column].length === 0;

	newPage();
	for (const group of groups(blocks)) {
		const total = group.reduce((sum, block) => sum + block.height, 0);
		if (used + total > capacity() && !columnEmpty()) nextColumn();
		// Under the title there is less room; a group that fits a full page waits for one.
		const fullPage = height - (options.laterPageReserve ?? 0);
		while (total > capacity() && total <= fullPage && pages.length === 1) nextColumn();
		if (used + total <= capacity()) {
			group.forEach(place);
			continue;
		}
		// Taller than a whole column: break between its blocks instead.
		for (const block of group) {
			if (used + block.height > capacity() && !columnEmpty()) nextColumn();
			place(block);
		}
	}

	const last = pages.at(-1);
	if (pages.length > 1 && last?.columns.every((ids) => ids.length === 0)) pages.pop();
	return pages;
}
