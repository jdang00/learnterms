export const HARNESS_VERSION = 'question-types-v38';
export const PREVIOUS_VERSION = 'question-types-v37';

/** Jobs started before v38 have no stored version. Never change providers mid-run. */
export function jobVersion(job: { production?: { harnessVersion?: string } }) {
	const version =
		job.production?.harnessVersion ?? (job.production ? PREVIOUS_VERSION : HARNESS_VERSION);
	if (version !== HARNESS_VERSION && version !== PREVIOUS_VERSION)
		throw Error('Unknown Studio version.');
	return version;
}
