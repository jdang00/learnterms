import { Marked, Renderer } from 'marked';
import { escapeHtml } from '#lib/utils/questionAuthoring.js';

const renderer = new Renderer();
renderer.html = ({ text }) => (/^<\/?(?:sub|sup|br)\s*\/?>$/i.test(text) ? text : escapeHtml(text));
renderer.link = ({ text }) => escapeHtml(text);
renderer.image = ({ text }) => escapeHtml(text || '[Image]');
const parser = new Marked({ gfm: true, breaks: true, renderer });

/** Preserve the original when a sign could become a bullet, or when formatting
 * crosses the exact highlight. Never highlight a matching tag or URL. */
export function passageMarkup(quote: string, anchor?: string) {
	if (/^\s*[-+]\s+[.\d]/m.test(quote) || (anchor && !quote.includes(anchor))) return;
	const rendered = parser.parse(quote, { async: false });
	if (!anchor) return rendered;
	const needle = escapeHtml(anchor);
	const parts = rendered.split(/(<[^>]+>)/g);
	const index = parts.findIndex((part, i) => i % 2 === 0 && part.includes(needle));
	if (index < 0) return;
	parts[index] = parts[index].replace(needle, () => '<mark>' + needle + '</mark>');
	return parts.join('');
}
