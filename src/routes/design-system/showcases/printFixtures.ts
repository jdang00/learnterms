import { getExamTest } from '#lib/examFindings/catalog.js';
import { sampleExamFinding } from '#lib/examFindings/findings.js';
import { defaultPrintSettings } from '#lib/print/settings.js';
import { toPrintItem, type SourceQuestion } from '#lib/print/questions.js';
import { cranialNerves } from './matchingFixtures';

const base = {
	rationale: '',
	examFindings: [],
	media: []
} satisfies Partial<SourceQuestion>;

const pupils = getExamTest('pupils');

const questions: SourceQuestion[] = [
	{
		...base,
		_id: 'q1',
		type: 'multiple_choice',
		stem: '<p>A 58-year-old reports a curtain over the upper half of the vision in the right eye that began this morning. Which finding best supports a <strong>retinal detachment</strong>?</p>',
		options: [
			{ id: 'a', text: 'Tobacco dust (Shafer sign) in the anterior vitreous' },
			{ id: 'b', text: 'A relative afferent pupillary defect in the left eye' },
			{ id: 'c', text: 'Bilateral optic disc edema with venous pulsations present' },
			{ id: 'd', text: 'Diffuse conjunctival injection with mucopurulent discharge' }
		],
		correctAnswers: ['a'],
		rationale:
			'<p>Pigment cells released through a retinal break appear as tobacco dust in the anterior vitreous, a strong sign of a rhegmatogenous detachment.</p>'
	},
	{
		...base,
		_id: 'q2',
		type: 'multiple_choice',
		stem: '<p>Which drugs dilate the pupil?</p>',
		options: [
			{ id: 'a', text: 'Tropicamide' },
			{ id: 'b', text: 'Pilocarpine' },
			{ id: 'c', text: 'Phenylephrine' },
			{ id: 'd', text: 'Brimonidine' }
		],
		correctAnswers: ['a', 'c'],
		rationale: '<p>Tropicamide is an antimuscarinic and phenylephrine an alpha-1 agonist.</p>'
	},
	{
		...base,
		_id: 'q3',
		type: 'true_false',
		stem: '<p>Myopia is corrected with a plus (converging) lens.</p>',
		options: [
			{ id: 't', text: 'True' },
			{ id: 'f', text: 'False' }
		],
		correctAnswers: ['f'],
		rationale: '<p>Myopia is corrected with a minus (diverging) lens.</p>'
	},
	{
		...base,
		_id: 'q4',
		type: 'fill_in_the_blank',
		stem: '<p>The ________ nerve innervates the superior oblique muscle.</p>',
		options: [
			{ id: 'a', text: 'exact:trochlear' },
			{ id: 'b', text: 'exact:fourth cranial' }
		],
		correctAnswers: ['a', 'b']
	},
	{
		...base,
		_id: 'q5',
		type: 'multiple_choice',
		stem: '<p>Interpret the pupil findings below. Where is the lesion most likely?</p>',
		examFindings: pupils ? [sampleExamFinding(pupils)] : [],
		options: [
			{ id: 'a', text: 'Left optic nerve' },
			{ id: 'b', text: 'Right oculomotor nerve' },
			{ id: 'c', text: 'Sympathetic chain' },
			{ id: 'd', text: 'Dorsal midbrain' }
		],
		correctAnswers: ['a']
	},
	{
		...base,
		_id: cranialNerves._id,
		type: 'matching',
		stem: '<p>Match each cranial nerve to how it is tested.</p>',
		options: cranialNerves.options,
		correctAnswers: cranialNerves.correctAnswers
	},
	{
		...base,
		_id: 'q7',
		type: 'free_response',
		stem: '<p>Explain why a patient with an RAPD has normal pupil sizes in ambient light.</p>',
		options: [],
		correctAnswers: [],
		rationale:
			'<p>Each iris receives equal efferent input from both Edinger–Westphal nuclei, so an afferent defect lowers both responses equally and the pupils stay equal.</p>'
	}
];

export const printItems = questions.map(toPrintItem);

export const printSettings = {
	...defaultPrintSettings('OPT 5233 · Ocular Disease I'),
	dateLine: 'March 4, 2027',
	instructions: 'Choose the best answer. You have 50 minutes.',
	points: 2,
	idLine: true
};
