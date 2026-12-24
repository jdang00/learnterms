import type { Action } from 'svelte/action';

type SwipeHandlers = {
	onnext: () => void;
	onprevious: () => void;
	enabled?: () => boolean;
};

const IGNORE = '[data-option], input, textarea, [contenteditable], pre, table, button';

// Swipe a question sideways to change questions on touch screens. A shortcut for Previous and Next.
export const questionSwipe: Action<HTMLElement, SwipeHandlers> = (node, initial) => {
	let handlers = initial;
	let start: { x: number; y: number; time: number } | null = null;

	function down(event: TouchEvent) {
		const touch = event.touches[0];
		const nearEdge = touch.clientX < 24 || touch.clientX > window.innerWidth - 24;
		start =
			event.touches.length === 1 &&
			!nearEdge &&
			handlers.enabled?.() !== false &&
			!(event.target as Element).closest(IGNORE)
				? { x: touch.clientX, y: touch.clientY, time: event.timeStamp }
				: null;
	}

	function up(event: TouchEvent) {
		if (!start) return;
		const touch = event.changedTouches[0];
		const dx = touch.clientX - start.x;
		const dy = touch.clientY - start.y;
		const quick = event.timeStamp - start.time < 600;
		start = null;
		if (!quick || Math.abs(dx) < 80 || Math.abs(dy) > Math.abs(dx) * 0.5) return;
		if (window.getSelection()?.toString()) return;
		if (dx < 0) handlers.onnext();
		else handlers.onprevious();
	}

	node.addEventListener('touchstart', down, { passive: true });
	node.addEventListener('touchend', up);
	return {
		update: (next) => void (handlers = next),
		destroy() {
			node.removeEventListener('touchstart', down);
			node.removeEventListener('touchend', up);
		}
	};
};
