import {
	calculateCourseSummary,
	expandCourseEntries,
	getExemptItemKeys,
	type CalculationSummary,
	type CalculatorCourse,
	type ItemInputMap
} from './runtime.js';

export function remainingGradeTargets(
	course: CalculatorCourse | null,
	inputs: ItemInputMap,
	summary: CalculationSummary
) {
	if (!course?.ruleset || summary.enteredItemCount === 0) return [];
	const bands = [...course.ruleset.gradeBands]
		.filter((band) => band.label !== 'F')
		.sort((a, b) => b.minPercentage - a.minPercentage);
	const remaining = expandCourseEntries(course)
		.flatMap((group) => {
			const exemptKeys = getExemptItemKeys(group, inputs);
			return group.items.filter((item) => !exemptKeys.has(item.key));
		})
		.filter(
			(item) =>
				item.contributionType === 'standard' &&
				(item.inputType === 'percentage' || (item.pointsPossible ?? 0) > 0) &&
				(!inputs[item.key]?.trim() || !Number.isFinite(Number(inputs[item.key])))
		);
	if (!remaining.length) return [];
	// Fill blanks together so a future quiz can displace a previously dropped score.
	const projectedAt = (percent: number) => {
		const scenario = { ...inputs };
		for (const item of remaining) {
			scenario[item.key] = String(
				item.inputType === 'percentage' ? percent : (percent * (item.pointsPossible ?? 0)) / 100
			);
		}
		return calculateCourseSummary(course, scenario).projectedPercentage ?? 0;
	};
	const minimum = projectedAt(0);
	const maximum = projectedAt(100);
	return bands.map((band) => {
		const cutoff = band.minPercentage - 1e-12;
		if (minimum >= cutoff) return { label: band.label, neededPercent: 0, status: 'achieved' };
		if (maximum < cutoff)
			return { label: band.label, neededPercent: Infinity, status: 'impossible' };
		// Search the displayed tenths for the first score that meets the cutoff.
		let low = 0;
		let high = 1000;
		while (low < high) {
			const mid = Math.floor((low + high) / 2);
			if (projectedAt(mid / 10) >= cutoff) high = mid;
			else low = mid + 1;
		}
		return { label: band.label, neededPercent: low / 10, status: 'possible' };
	});
}
