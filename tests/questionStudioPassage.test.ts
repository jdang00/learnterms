import { expect, test } from 'bun:test';
import { passageMarkup } from '../src/lib/admin/question-studio/questionStudioPassage';
import { sanitizeHtml } from '../src/lib/utils/sanitizeHtml';

test('cited readings format headings, formulas and only the exact first highlight', () => {
	const quote = '##### Definitions\n\n- H<sub>2</sub>O\n- target < 5 mm\n- target < 5 mm';
	const html = sanitizeHtml(passageMarkup(quote, 'target < 5 mm'));
	expect(html).toContain('<h5>Definitions</h5>');
	expect(html).toContain('H<sub>2</sub>O');
	expect(html).toContain('<mark>target &lt; 5 mm</mark>');
	expect(html.match(/<mark>/g)).toHaveLength(1);
	expect(passageMarkup('A **lens** in air', 'A **lens**')).toBeUndefined();
	expect(passageMarkup('Prisms', 'lens')).toBeUndefined();
	expect(passageMarkup('- 3.00 D at distance')).toBeUndefined();
	expect(passageMarkup('+ 3.00 D at distance')).toBeUndefined();
});

test('course text cannot add highlights, external images or interactive markup', () => {
	const source = [
		'<mark>forged</mark> <button style="display:none">save</button>',
		'<img src="https://example.invalid" onerror=alert(1)>',
		'![alt](https://example.invalid/x.png) [more](https://example.invalid)',
		'<script>alert(1)</script>'
	].join('\n\n');
	const html = sanitizeHtml(passageMarkup(source));
	expect(html).toContain('forged');
	expect(html).not.toMatch(/<(mark|img|a |button|script)\b/);
	expect(passageMarkup('[hidden](https://example.invalid)', 'example.invalid')).toBeUndefined();
});
