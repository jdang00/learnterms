export type NavigatorStatus = 'mastered' | 'correct' | 'incorrect' | 'answered' | 'unanswered';

/** One question in the desktop column and the phone question sheet. */
export type NavigatorItem = {
	id: string;
	status: NavigatorStatus;
	flagged: boolean;
	/** Shown instead of the position, for lists that are filtered. */
	number?: number;
};

export const STATUS_FILL: Record<NavigatorStatus, string> = {
	mastered: 'bg-mastered text-mastered-foreground',
	correct: 'bg-success/20 text-success-ink',
	incorrect: 'bg-error/20 text-error-ink',
	answered: 'bg-accent/20 text-foreground',
	unanswered: 'bg-foreground/6 text-foreground/70'
};

export const STATUS_LABEL: Record<NavigatorStatus, string> = {
	mastered: 'Mastered',
	correct: 'Correct',
	incorrect: 'Needs review',
	answered: 'Answered',
	unanswered: 'Not answered'
};

/** Navigator items for a study module, in the order and filter the student sees. */
export function moduleNavigatorItems(qs: {
	getFilteredQuestions: () => { _id: string }[];
	getCompletionSummary: () => { results: { questionId: string; status: NavigatorStatus }[] };
	liveInteractedQuestions: string[];
	liveFlaggedQuestions: string[];
}): NavigatorItem[] {
	const statuses = new Map(
		qs.getCompletionSummary().results.map((result) => [result.questionId, result.status])
	);
	return qs.getFilteredQuestions().map(({ _id }) => {
		const status = statuses.get(_id) ?? 'unanswered';
		return {
			id: _id,
			status:
				status === 'unanswered' && qs.liveInteractedQuestions.includes(_id) ? 'answered' : status,
			flagged: qs.liveFlaggedQuestions.includes(_id)
		};
	});
}
