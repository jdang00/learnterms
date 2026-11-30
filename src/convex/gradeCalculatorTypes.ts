import { v } from 'convex/values';

export const gradeEntryRules = v.object({
	replacementSourceEntryIds: v.optional(v.array(v.string())),
	replacementCondition: v.optional(v.union(v.literal('if_higher'), v.literal('always'))),
	bonusTargetEntryId: v.optional(v.string()),
	bonusCap: v.optional(v.number()),
	deferDropsUntilOverCapacity: v.optional(v.boolean()),
	percentagePointPenaltyPerOccurrence: v.optional(v.number()),
	includePenaltyCountFrom: v.optional(v.string()),
	penaltyThreshold: v.optional(v.object({ count: v.number(), percentagePoints: v.number() })),
	attendanceValuePerSession: v.optional(v.number()),
	notes: v.optional(v.string())
});

export type SeedGradeBand = {
	id: string;
	label: string;
	minPercentage: number;
	maxPercentage?: number;
	colorHint?: string;
};

export type SeedRuleset = {
	slug: string;
	name: string;
	description: string;
	status: 'draft' | 'active' | 'archived';
	calculationMode: 'points' | 'weighted' | 'percentage' | 'hybrid';
	roundingStrategy: 'none' | 'nearest_hundredth' | 'nearest_tenth' | 'nearest_whole';
	passingPercentage?: number;
	gradeBands: SeedGradeBand[];
	policies: {
		allowAttendance: boolean;
		allowBonus: boolean;
		allowDrops: boolean;
		allowReplacements: boolean;
	};
};

export type SeedCourseEntry = {
	id: string;
	slug: string;
	name: string;
	shortLabel?: string;
	category:
		'assignment' | 'quiz' | 'exam' | 'project' | 'lab' | 'attendance' | 'participation' | 'custom';
	inputType: 'points' | 'percentage' | 'attendance' | 'pass_fail' | 'letter';
	contributionType?: 'standard' | 'bonus';
	aggregation: 'single' | 'set' | 'running_total';
	weight?: number;
	pointsPossible?: number;
	quantity?: number;
	instancePoints?: number[];
	instanceLabels?: string[];
	instances?: Array<{
		id: string;
		label: string;
		pointsPossible?: number;
		note?: string;
	}>;
	dropLowestCount?: number;
	required: boolean;
	rules?: {
		replacementSourceEntryIds?: string[];
		replacementCondition?: 'if_higher' | 'always';
		bonusCap?: number;
		deferDropsUntilOverCapacity?: boolean;
		percentagePointPenaltyPerOccurrence?: number;
		includePenaltyCountFrom?: string;
		penaltyThreshold?: { count: number; percentagePoints: number };
		attendanceValuePerSession?: number;
		notes?: string;
	};
};

export type SeedCourse = {
	name: string;
	code: string;
	sourceDocument: string;
	description: string;
	institution: string;
	termLabel: string;
	status: 'draft' | 'active' | 'archived';
	rulesetSlug: string;
	entries: SeedCourseEntry[];
};
