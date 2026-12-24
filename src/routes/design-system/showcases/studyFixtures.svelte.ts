import type { NavigatorItem, NavigatorStatus } from '#lib/components/study/navigator.js';

const OPTIONS = [
	{ id: 'a', text: 'Only epinephrine is involved in the fight-or-flight response.' },
	{ id: 'b', text: 'Norepinephrine acts mainly on alpha receptors to hold blood pressure.' },
	{ id: 'c', text: 'Norepinephrine is released only during stress.' },
	{ id: 'd', text: 'Epinephrine is inhibitory at every receptor.' }
];

/** Stands in for QuizState in AnswerOptions; option b is correct. */
export class OptionsFixture {
	selected = $state<string[]>([]);
	eliminated = $state<string[]>([]);
	showSolution = $state(false);
	solutionAutoRevealed = false;
	constructor(selected: string[], eliminated: string[], showSolution = false) {
		this.selected = selected;
		this.eliminated = eliminated;
		this.showSolution = showSolution;
	}
	getOrderedOptions = () => OPTIONS;
	isOptionSelected = (id: string) => this.selected.includes(id);
	isOptionEliminated = (id: string) => this.eliminated.includes(id);
	isCorrect = (id: string) => id === 'b';
	toggleOption = (id: string) => {
		this.selected = this.selected.includes(id) ? [] : [id];
	};
	toggleElimination = (id: string) => {
		this.eliminated = this.eliminated.includes(id)
			? this.eliminated.filter((x) => x !== id)
			: [...this.eliminated, id];
	};
}

const STATUSES: NavigatorStatus[] = [
	'answered',
	'answered',
	'unanswered',
	'correct',
	'incorrect',
	'mastered'
];

export const navigatorItems = (length: number): NavigatorItem[] =>
	Array.from({ length }, (_, i) => ({
		id: `q${i}`,
		status: STATUSES[i] ?? 'unanswered',
		flagged: i === 0 || i === 7
	}));
