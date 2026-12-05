// Pure checks on a drafted rationale and options. No Convex imports, so tests run them directly.

/** Lowercase, plain-ASCII punctuation, no markdown emphasis, single spaces. */
export function normalizeForQuote(text: string) {
	return text
		.toLowerCase()
		.replace(/[‘’‛]/g, "'")
		.replace(/[“”‟]/g, '"')
		.replace(/[‐-―−]/g, '-')
		.replace(/[*_`#>|]/g, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Quoted passages of three or more words; shorter quotes are terms, not citations. */
export function extractQuotes(text: string): string[] {
	const quotes: string[] = [];
	for (const match of text.matchAll(/["“]([^"“”]{6,400})["”]/g)) {
		const quote = match[1].trim();
		if (quote.split(/\s+/).length >= 3) quotes.push(quote);
	}
	return quotes;
}

/** Quotes that don't appear word for word in the material the agent read. */
export function unsupportedQuotes(rationale: string, corpus: string): string[] {
	const haystack = normalizeForQuote(corpus);
	return extractQuotes(rationale).filter((quote) => {
		const needle = normalizeForQuote(quote).replace(/^[.,;:]+|[.,;:]+$/g, '');
		return needle.length > 0 && !haystack.includes(needle);
	});
}

const SOURCE_TALK =
	/\b(according to|as (stated|noted|shown|described) in|per) (the )?(slides?|lecture|course|notes|deck|handout|material|readings?|textbook)\b|\b(the|these|this|our) (slides?|lecture|course( material)?|notes|deck|handout|presentation) (says?|states?|notes?|explains?|describes?|shows?|mentions?|emphasizes?)\b|\b(slide|page) \d+/i;
const NOT_X_BUT_Y =
	/\b(it'?s|it is|this is|that'?s|that is) not (just |simply |merely |only )?[^.;:]{1,60}[,;—–-]\s*(it'?s|it is|but)\b/i;

export function rationaleStyleIssues(rationale: string): string[] {
	const issues: string[] = [];
	if (SOURCE_TALK.test(rationale))
		issues.push(
			'The rationale mentions the slides, course, notes or a page. State the facts directly; the quotes speak for themselves.'
		);
	if (NOT_X_BUT_Y.test(rationale))
		issues.push(
			'The rationale uses a "it\'s not X, it\'s Y" construction. Say what is true plainly.'
		);
	return issues;
}

const optionKey = (text: string) =>
	normalizeForQuote(text)
		.replace(/[^a-z0-9 ]/g, '')
		.trim();

export function distractorIssues(
	distractors: string[],
	expected: number,
	taken: string[]
): string[] {
	const issues: string[] = [];
	if (distractors.length !== expected)
		issues.push(`Write exactly ${expected} new wrong option${expected === 1 ? '' : 's'}.`);
	const seen = new Set(taken.map(optionKey));
	for (const option of distractors) {
		const key = optionKey(option);
		if (!key) issues.push('A wrong option is empty.');
		else if (seen.has(key)) issues.push(`"${option}" repeats an option that is already there.`);
		seen.add(key);
		if (/\b(all|none|both|neither) of (the|these) (above|options)\b/i.test(option))
			issues.push(`"${option}" is an all/none option; use a real alternative.`);
	}
	return issues;
}

/** Joins a continuation onto the curator's text with one space where the text needs it. */
export function joinContinuation(existing: string, addition: string) {
	const head = existing.replace(/\s+$/, '');
	const tail = addition.replace(/^\s+/, '');
	if (!head) return tail;
	if (!tail) return head;
	return /^[,.;:)!?]/.test(tail) ? `${head}${tail}` : `${head} ${tail}`;
}

/** Page ranges like "12–14, 20". */
export function formatPageList(pages: number[]) {
	const sorted = [...new Set(pages)].sort((a, b) => a - b);
	const runs: string[] = [];
	for (let i = 0; i < sorted.length; i++) {
		let end = i;
		while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end++;
		runs.push(end > i ? `${sorted[i]}–${sorted[end]}` : String(sorted[i]));
		i = end;
	}
	return runs.join(', ');
}

const STOP_WORDS = new Set(
	'the a an and or of to in on for with by from at as is are was were be which what that this these those it its into than then most best following patient'.split(
		' '
	)
);

export function topicWords(text: string) {
	return new Set(
		normalizeForQuote(text)
			.replace(/[^a-z0-9 ]/g, ' ')
			.split(' ')
			.filter((word) => word.length > 2 && !STOP_WORDS.has(word))
	);
}

/** Share of `a`'s topic words that also appear in `b`. */
export function topicOverlap(a: Set<string>, b: Set<string>) {
	if (a.size === 0) return 0;
	let shared = 0;
	for (const word of a) if (b.has(word)) shared++;
	return shared / a.size;
}
