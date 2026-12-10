// Turns stored questions into what a printed page needs: kinds, letters, keyed answers. Pure.
import type { ExamFinding } from '#lib/examFindings/findings.js';
import { responseText } from '#lib/utils/freeResponse.js';
import {
	matchingKey,
	matchingLabel,
	matchingSides,
	resolveOptionToken,
	shuffledAnswers
} from '#lib/utils/matching.js';

export type PrintMedia = {
	_id: string;
	url: string;
	altText: string;
	caption: string;
	showOnSolution: boolean;
};

export type SourceQuestion = {
	_id: string;
	type: string;
	stem: string;
	options: Array<{ id: string; text: string }>;
	correctAnswers: string[];
	rationale: string;
	examFindings: ExamFinding[];
	media: PrintMedia[];
};

export type PrintKind =
	'single' | 'multi' | 'true_false' | 'fill_in' | 'matching' | 'free_response';

export type PrintChoice = { id: string; letter: string; html: string; correct: boolean };

export type PrintItem = {
	id: string;
	number: number;
	kind: PrintKind;
	stem: string;
	choices: PrintChoice[];
	fillAnswers: string[];
	matching: {
		prompts: Array<{ id: string; html: string; letters: string[] }>;
		answers: Array<{ id: string; letter: string; html: string }>;
	};
	rationale: string;
	findings: ExamFinding[];
	media: PrintMedia[];
};

export function letter(index: number) {
	let out = '';
	let n = index;
	do {
		out = String.fromCharCode(65 + (n % 26)) + out;
		n = Math.floor(n / 26) - 1;
	} while (n >= 0);
	return out;
}

const FITB_MODES = ['exact', 'exact_cs', 'contains', 'regex'];

/** `mode:answer | flags=…` → `answer`. */
export function fillInAnswerText(raw: string) {
	const [before] = String(raw ?? '').split(' | flags=');
	const colon = before.indexOf(':');
	if (colon > -1 && FITB_MODES.includes(before.slice(0, colon))) return before.slice(colon + 1);
	return before;
}

export function printKind(question: Pick<SourceQuestion, 'type' | 'correctAnswers'>): PrintKind {
	switch (question.type) {
		case 'true_false':
			return 'true_false';
		case 'fill_in_the_blank':
			return 'fill_in';
		case 'matching':
			return 'matching';
		case 'free_response':
			return 'free_response';
		case 'multiple_select':
			return 'multi';
		default:
			return question.correctAnswers.length > 1 ? 'multi' : 'single';
	}
}

export function toPrintItem(question: SourceQuestion, index: number): PrintItem {
	const kind = printKind(question);
	const correct = new Set(
		question.correctAnswers
			.map((token) => resolveOptionToken(token, question.options))
			.filter((id): id is string => Boolean(id))
	);

	const choices =
		kind === 'single' || kind === 'multi' || kind === 'true_false'
			? question.options.map((option, i) => ({
					id: option.id,
					letter: letter(i),
					html: option.text,
					correct: correct.has(option.id)
				}))
			: [];

	let fillAnswers: string[] = [];
	if (kind === 'fill_in') {
		const byId = new Map(question.options.map((option) => [option.id, option.text]));
		const keyed = question.correctAnswers.map((token) => byId.get(token) ?? token);
		const source = keyed.length ? keyed : question.options.map((option) => option.text);
		fillAnswers = [...new Set(source.map(fillInAnswerText).filter((text) => text.trim()))];
	}

	const matching: PrintItem['matching'] = { prompts: [], answers: [] };
	if (kind === 'matching') {
		const key = matchingKey(question);
		matching.answers = shuffledAnswers(question).map((option, i) => ({
			id: option.id,
			letter: letter(i),
			html: matchingLabel(option.text)
		}));
		const letterById = new Map(matching.answers.map((answer) => [answer.id, answer.letter]));
		matching.prompts = matchingSides(question.options).prompts.map((prompt) => ({
			id: prompt.id,
			html: matchingLabel(prompt.text),
			// Duplicate answer texts are accepted alike; the key shows the first.
			letters: (key.get(prompt.id) ?? [])
				.map((id) => letterById.get(id))
				.filter((value): value is string => Boolean(value))
				.slice(0, 1)
		}));
	}

	return {
		id: question._id,
		number: index + 1,
		kind,
		stem: question.stem,
		choices,
		fillAnswers,
		matching,
		rationale: question.rationale,
		findings: question.examFindings,
		media: question.media
	};
}

/** The short answer shown in the key grid. */
export function keySummary(item: PrintItem): string {
	switch (item.kind) {
		case 'single':
		case 'multi':
			return (
				item.choices
					.filter((choice) => choice.correct)
					.map((choice) => choice.letter)
					.join(', ') || '—'
			);
		case 'true_false': {
			const choice = item.choices.find((c) => c.correct);
			const text = choice ? responseText(choice.html).trim() : '';
			return text ? text[0].toUpperCase() : '—';
		}
		case 'fill_in':
			return item.fillAnswers[0] ? responseText(item.fillAnswers[0]).trim() : '—';
		case 'matching':
			return item.matching.prompts
				.map((prompt, i) => `${i + 1}\u2009${prompt.letters[0] ?? '–'}`)
				.join(' ');
		case 'free_response':
			return 'Written';
	}
}

/** Images shown with the question; solution images join them on keys and study guides. */
export function visibleMedia(item: PrintItem, withSolutions: boolean) {
	return item.media.filter((media) => withSolutions || !media.showOnSolution);
}
