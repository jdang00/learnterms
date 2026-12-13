import { HARNESS_VERSION } from './version';
import type { CandidateQuestion, GenerationJobSnapshot } from './shared';
import { HTML_TAG } from './text';
/** Deterministic item-writing checks. Failures go back to the model through the repair or
 * replacement loop, so they cost a retry rather than a curator's time. */

type Item = { stem: string; options: string[]; answerIndex: number; rationale: string };

const plain = (text: string) =>
	text.normalize('NFKC').replace(HTML_TAG, ' ').replace(/\s+/g, ' ').trim();
const wordCount = (text: string) => plain(text).split(' ').filter(Boolean).length;

/** Writer and reviewer vocabulary that should never reach students. */
export function hasRubricVocabulary(text: string) {
	return /\b(?:near[- ]miss(?:es)?|distractors?|closest\s+(?:wrong|incorrect|alternative|miss|error|choice|option|competitor|confusion)|tempting\s+(?:choice|option|answer|pick)|(?:likely|common|tempting)\s+wrong\s+(?:pick|choice|answer|option)|wrong\s+pick)\b/i.test(
		plain(text)
	);
}

const CONNECTORS = [' whereas ', ' while ', ' with ', ' but ', '; '];

/** Options built by crossing two features (A+X, A+Y, B+X, B+Y) or by "both"/"neither" variants. */
export function isFeatureGrid(options: string[]) {
	const normalized = options.map((option) => plain(option).toLowerCase());
	if (normalized.filter((option) => /^(?:both|neither)\b/.test(option)).length >= 2) return true;
	return CONNECTORS.some((connector) => {
		const parts = normalized.map((option) => option.split(connector));
		if (parts.some((split) => split.length !== 2)) return false;
		return (
			new Set(parts.map(([first]) => first)).size <= 2 &&
			new Set(parts.map(([, second]) => second)).size <= 2
		);
	});
}

const frequencyNote =
	'Each wrong answer changes one different feature. The key can be guessed by choosing the most frequent terms. Rewrite the options.';

/** Three variants each change a different part of the key, so every word of
 * the answer can be reconstructed by majority vote without reading the stem. */
function frequencyCue(options: string[], index: number) {
	if (options.length !== 4 || !options[index]) return false;
	const terms = options.map(
		(option) =>
			new Set(
				plain(option)
					.toLowerCase()
					.match(/[\p{L}\p{N}]+/gu)
			)
	);
	const key = terms[index];
	if (key.size < 3) return false;
	const changed = new Set<number>();
	for (const word of key) {
		const missing = terms.flatMap((set, i) => (set.has(word) ? [] : [i]));
		if (missing.length > 1) return false;
		if (missing.length) changed.add(missing[0]);
	}
	return (
		changed.size === 3 &&
		terms.every(
			(set, i) =>
				i === index ||
				[...set].some((word) => terms.every((other, j) => j === i || !other.has(word)))
		)
	);
}

const PERSON =
	/\b(?:patients?|\d{1,3}[- ](?:year|month|week)[- ]old|man|woman|child|boy|girl|infant|adult|newborn|student|subjects?|wearers?|toddler|adolescent|teenager)\b/i;
const CLINICAL_DETAIL =
	/\b(?:presents?|presenting|reports?|complains?|history|exam(?:ination)?|shows?|finds?|found|symptoms?|signs?|findings?|diagnos\w*|acuity|vision|pain|tests?|tested|testing|measure(?:d|ments?)|latency|keratometry|pupils?|wearing|lenses|lens|pressure|perimetry|glaucoma|ptosis|eyelids?|saccades?|refraction|ocular|lesions?|diplopia|deficits?|paralysis|asymmetry|weakness|lost|loss|numbness|sensation|retinoscopy|fundus|labs?|treat\w*|prescri\w*)\b/i;

/** Cheap type screens; the type contracts themselves are judged by the writer and the eval. */
export function typeIssues(
	stem: string,
	questionType: 'learn' | 'clinical' | 'criticalThinking',
	verifiedClue?: string
) {
	const text = plain(stem);
	if (
		questionType === 'learn' &&
		(/\b\d{1,3}[- ](?:year|month|week)[- ]old\b/i.test(text) ||
			/^(?:a|an|your|this|the)\s+(?:(?:young|older|adult|elderly|pediatric|male|female)\s+)?(?:patient|man|woman|child|infant|wearer|boy|girl|toddler)\b/i.test(
				text
			))
	)
		return ['Learn stems test the concept directly, without a patient vignette.'];
	// A reviewer can identify an exact clinical observation outside the small vocabulary below.
	const observed =
		verifiedClue &&
		verifiedClue.length >= 3 &&
		text.toLowerCase().includes(verifiedClue.toLowerCase());
	if (
		questionType === 'clinical' &&
		!(PERSON.test(text) && (observed || CLINICAL_DETAIL.test(text)))
	)
		return ['A Clinical stem needs a patient with findings, history or a clinical decision.'];
	return [];
}

const ECHO_STOPWORDS = new Set(
	'which what where while these those their there about after before other following usually typically typical common commonly characteristic patient patients cause causes caused finding findings would could should most likely between during within without'.split(
		' '
	)
);
const roots = (text: string) =>
	new Set(
		(
			plain(text)
				.toLowerCase()
				.match(/[a-z]{5,}/g) ?? []
		)
			.filter((word) => !ECHO_STOPWORDS.has(word))
			.map((word) => word.slice(0, 6))
	);

/** Stem words whose root reappears in the key and in no wrong option, e.g. "calcified valve" →
 * "calcific". A reader can match the key to the stem without knowing the concept. */
export function stemEchoes(item: Item) {
	const stem = roots(item.stem);
	const others = item.options.filter((_, index) => index !== item.answerIndex).map(roots);
	return [...roots(item.options[item.answerIndex] ?? '')].filter(
		(root) => stem.has(root) && others.every((option) => !option.has(root))
	);
}

export const CUE_FEEDBACK =
	'A test-wise reader picked the key from the options alone, twice. Remove the cue: make every wrong option as specific and plausible as the key, drop qualifiers such as alone or only, and do not let the key be the only option that shares the stem’s salient feature.';

const absolute = /\b(?:only|always|never|alone|exclusively)\b/i;
export const ISOLATED_KEY_NOTE =
	'Three options share a qualifier or phrasing that singles out the answer. Use parallel alternatives.';

/** Three variants of one diagnosis make a lone unrelated key easy to pick by sight. */
export function isolatedKey(options: string[], answerIndex: number) {
	const others = options.filter((_, i) => i !== answerIndex).map((o) => plain(o).toLowerCase());
	if (others.length !== 3) return false;
	const key = plain(options[answerIndex] ?? '').toLowerCase();
	if (!absolute.test(key) && others.every((o) => absolute.test(o))) return true;
	const [first, second] = others[0].split(/\s+/);
	if (!first || !second || first.length + second.length < 9) return false;
	const prefix = first + ' ' + second + ' ';
	return !key.startsWith(prefix) && others.every((o) => o.startsWith(prefix));
}

/** Catch a broad answer listed alongside its own expressly qualified subset.
 * Avoid substring tests that would also collapse "normal" and "abnormal". */
export function nestedChoices(options: string[]) {
	const values = options.map((s) => plain(s).toLowerCase().replace(/[.,]$/, ''));
	return values.some(
		(broad) =>
			broad.length > 2 &&
			values.some(
				(specific) =>
					specific !== broad &&
					(specific.startsWith(broad + ' with ') ||
						specific.endsWith(' but ' + broad) ||
						specific.endsWith(' but still ' + broad) ||
						specific.startsWith(broad + ' or ') ||
						specific.endsWith(' or ' + broad))
			)
	);
}

export function itemWritingIssues(item: Item): string[] {
	const issues: string[] = [];
	if ([item.stem, item.rationale, ...item.options].some(hasRubricVocabulary))
		issues.push(
			'Refer to options by their content; never call one a distractor, near miss, closest, or tempting choice.'
		);
	if (
		/\b(?:is|are)\s+(?:classified|grouped|categorized|labeled)\s+(?:as|with|among|under)\b/i.test(
			plain(item.stem)
		)
	)
		issues.push(
			'The stem asks how items are classified or grouped. Ask about the concept that makes the answer true.'
		);
	if (isolatedKey(item.options, item.answerIndex)) issues.push(ISOLATED_KEY_NOTE);
	if (nestedChoices(item.options))
		issues.push('Options must not include a broader choice alongside an overlapping subset.');
	if (frequencyCue(item.options, item.answerIndex)) issues.push(frequencyNote);
	if (isFeatureGrid(item.options))
		issues.push(
			'Options cross two features or use both/neither variants, so the key can be found by elimination. Write four distinct alternatives from one category.'
		);
	if (item.options.some((option) => /\b(?:all|none) of the (?:above|options)\b/i.test(option)))
		issues.push('Replace all-of-the-above or none-of-the-above options.');
	const lengths = item.options.map((option) => plain(option).length);
	const others = lengths.filter((_, index) => index !== item.answerIndex);
	const meanOther = others.reduce((sum, length) => sum + length, 0) / others.length;
	const key = lengths[item.answerIndex] ?? 0;
	if (key >= meanOther * 1.5 && key - meanOther >= 25)
		issues.push(
			'The correct option is conspicuously longer than the others; make lengths parallel.'
		);
	// One shared root is often a legitimate topic word; two rarely are (3% of judged good items).
	const echoes = stemEchoes(item);
	if (echoes.length >= 2)
		issues.push(
			`Only the key repeats the stem's wording (${echoes.join(', ')}…), so it can be matched without the concept. Reword the stem or give a wrong option the same term.`
		);
	if (
		absolute.test(plain(item.options[item.answerIndex] ?? '')) &&
		!item.options.some(
			(option, index) => index !== item.answerIndex && absolute.test(plain(option))
		)
	)
		issues.push(
			'Only the key uses an absolute word such as only; rephrase so wording gives nothing away.'
		);
	const words = wordCount(item.rationale);
	if (words < 20 || words > 130)
		issues.push(
			`Rationale is ${words} words; state the rule, apply it, and explain the closest alternative in about 30–60 words.`
		);
	return issues;
}

const tentative =
	/\b(?:(?:may|might|could|can) be (?:considered|useful|helpful|indicated|an option)|consider(?:ation of)?)\b/i;
const firm =
	/\b(?:(?:is|are) (?:specifically )?(?:indicated|required|recommended|mandatory|necessary|preferred)|must (?:be |undergo|receive)|should (?:be (?:ordered|given|prescribed)|undergo|receive))\b/i;
const bundle =
	/\b(?:broad|multiple|combined|comprehensive|multi[- ]?test|full|battery of|panel of)(?: [\w-]+){0,2} (?:tests?|testing|panels?|work[- ]?up|assessment|screening|investigations?|evaluation)\b/i;

const omission =
	/\b(?:not|never)\s+(?:explicitly )?(?:named|given|cited|listed|described|singled out|discussed|identified|mentioned|specified|stated|provided|presented|included|shown) (?:by|in|as|on|to|among|for|there|here|with|under)\b|\bnot (?:on|in) (?:that|the|this) list\b/i;
const repeatedSubject =
	/\b(?:which|what) ([\p{L}-]{4,}(?: [\p{L}-]{4,}){0,2}) [\p{L}-]+ (?:is|are|can|will|would|could)\b[^?.!]{0,50}\b(?:associated with|linked to|related to|causes?|leads? to|results? in|explains?) (?:the )?\1\b/iu;
export function indirectExplanation(rationale: string) {
	const text = plain(rationale);
	if (omission.test(text))
		return {
			issue: 'unsupported',
			note: 'Check the reason for excluding the alternative. A missing mention does not establish that it is wrong.'
		} as const;
	if (/\blisted\b/i.test(text))
		return {
			issue: 'wording',
			note: 'Explain the relationship directly. Check that the rationale does more than say where an answer was listed.'
		} as const;
}

// A worked example can establish the arithmetic without defining the
// direction of the deviation. Ask for that evidence without inferring a key.
function unexplainedDirection(text: string, citations: CandidateQuestion['sourceCitations']) {
	const labels = text.matchAll(/\b(exo|eso|hyper|hypo)[ -]?(phoria|tropia)s?\b/gi);
	for (const [, direction, kind] of labels) {
		const source = citations?.map((s) => s.quote).join(' ') ?? '';
		if (!/\b(?:BI|BO|BU|BD)\b/i.test(source)) return;
		if (!new RegExp('\\b' + direction + '(?:[ -]?' + kind + ')?s?\\b', 'i').test(source))
			return (direction + kind).toLowerCase();
	}
}

function quantitativeWording(c: CandidateQuestion) {
	const stem = plain(c.stem);
	if (
		/\b(?:prism|lens power|focal length|intraocular pressure|thickness|diameter|wavelength)\b/i.test(
			stem
		) &&
		c.options.length &&
		c.options.every((o) => /^[+−-]?(?:\d*\.)?\d+$/.test(plain(o))) &&
		!/(?:[Δ∆△]|\b(?:diopt(?:er|re)s?|D|PD|mm\s?Hg|[µμmcn]?m|(?:micro|milli|centi|nano)?met(?:er|re)s?)\b)/i.test(
			stem
		)
	)
		return {
			issue: 'wording',
			note: 'The answers are bare numbers. Check that the question specifies the measurement unit.'
		} as const;
	const rationale = plain(c.rationale);
	if (
		/\b(?:calculation|criterion|formula|equation)\b/i.test(stem) &&
		!/\d/.test([stem, ...c.options.map(plain)].join(' ')) &&
		new Set(rationale.match(/\b\d+(?:\.\d+)?\b/g)).size >= 2 &&
		!/\b(?:example|suppose|imagine|assuming|if|consider|illustrat\w+)\b/i.test(rationale)
	)
		return {
			issue: 'wording',
			note: 'The explanation introduces numbers. Check whether they are constants or measurements from a case the learner cannot see.'
		} as const;
}

/** An advisory for the editor. A cue alone cannot prove that a claim is false. */
export function wordingConcern(c: CandidateQuestion) {
	const anchors = c.sourceCitations?.map((s) => s.anchor ?? '').filter(Boolean) ?? [];
	const text = plain([c.stem, c.rationale, c.correctAnswers?.[0]].join(' '));
	if (anchors.some((anchor) => tentative.test(anchor) && !firm.test(anchor)) && firm.test(text))
		return {
			issue: 'unsupported',
			note: 'The highlighted text gives a possibility. Check whether the question turns it into a recommendation or requirement.'
		} as const;
	const direction = unexplainedDirection(text, c.sourceCitations);
	if (direction)
		return {
			issue: 'unsupported',
			note: `Check how the measurement notation establishes ${direction}. Cite the relationship or use the original notation.`
		} as const;
	const quantitative = quantitativeWording(c);
	if (quantitative) return quantitative;
	const key = c.correctAnswers?.[0];
	if (key && frequencyCue(c.options, c.options.indexOf(key)))
		return { issue: 'choices', note: frequencyNote } as const;
	if (key && bundle.test(key) && !c.options.some((o) => o !== key && bundle.test(o)))
		return {
			issue: 'choices',
			note: 'The key groups several tests or actions. Check that the other options are comparable and the text supports that whole group.'
		} as const;
	if (repeatedSubject.test(plain(c.stem)))
		return {
			issue: 'wording',
			note: 'The question repeats its subject in the relationship it asks about. Name the condition once and ask directly for the distinguishing finding or cause.'
		} as const;
	return indirectExplanation(c.rationale) ?? indirectExplanation(c.stem);
}

/** Re-evaluate the current text also on older open runs and after a curator edit. */
export function reviewFlags(items: CandidateQuestion[], flagged: number[] = []) {
	const indexes = new Set(flagged);
	items.forEach((c, i) => {
		if (c.duplicateRisk === 'medium' || c.duplicateRisk === 'high' || wordingConcern(c))
			indexes.add(i);
	});
	return [...indexes].sort((a, b) => a - b);
}

/** An interrupted pass has no reliable per-item clear list. The same confirmation
 * must apply on the server and when publishing from a second browser tab. */
export function publicationFlags(
	items: CandidateQuestion[],
	production: NonNullable<GenerationJobSnapshot['production']>
) {
	if (
		production.harnessVersion === HARNESS_VERSION &&
		(production.coverageWarning || production.editorial?.checked !== items.length)
	)
		return items.map((_, i) => i);
	return reviewFlags(items, production.editorial?.flaggedIndexes);
}
