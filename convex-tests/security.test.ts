/// <reference types="vite/client" />
import { expect, test } from 'vitest';
import { convexTest } from 'convex-test';
import polar from '@convex-dev/polar/test';
import rateLimiter from '@convex-dev/rate-limiter/test';
import schema from '../src/convex/schema';
import { api, internal } from '../src/convex/_generated/api';
import * as migrationAttempts from '../src/convex/migrations/attempts';
import * as migrationLookups from '../src/convex/migrations/lookups';
import * as migrationModules from '../src/convex/migrations/modules';
import * as migrationProgressStats from '../src/convex/migrations/progressStats';
import * as migrationQuestions from '../src/convex/migrations/questions';
import * as migrationUsers from '../src/convex/migrations/users';
import { syncProducts } from '../src/convex/polar';

const modules = import.meta.glob('../src/convex/**/*.ts');

async function setup() {
	const t = convexTest(schema, modules);
	polar.register(t);
	rateLimiter.register(t);
	const ids = await t.run(async (ctx) => {
		const schoolId = await ctx.db.insert('school', {
			name: 'School',
			description: '',
			metadata: {},
			updatedAt: 1
		});
		const cohortId = await ctx.db.insert('cohort', {
			name: 'Cohort',
			schoolId,
			startYear: '2026',
			endYear: '2027',
			classCode: 'JOIN',
			metadata: {},
			updatedAt: 1
		});
		const otherCohortId = await ctx.db.insert('cohort', {
			name: 'Other',
			schoolId,
			startYear: '2026',
			endYear: '2027',
			classCode: 'OTHER',
			metadata: {},
			updatedAt: 1
		});
		const semesterId = await ctx.db.insert('semester', {
			name: 'Semester',
			metadata: {},
			updatedAt: 1
		});
		const classId = await ctx.db.insert('class', {
			name: 'Class',
			description: '',
			code: 'T',
			order: 0,
			cohortId,
			semesterId,
			metadata: {},
			updatedAt: 1
		});
		const otherClassId = await ctx.db.insert('class', {
			name: 'Other',
			description: '',
			code: 'O',
			order: 0,
			cohortId: otherCohortId,
			semesterId,
			metadata: {},
			updatedAt: 1
		});
		const moduleId = await ctx.db.insert('module', {
			title: 'Module',
			description: '',
			order: 0,
			classId,
			cohortId,
			status: 'published',
			questionCount: 1,
			metadata: {},
			updatedAt: 1
		});
		const questionId = await ctx.db.insert('question', {
			moduleId,
			stem: 'Question',
			type: 'multiple_choice',
			options: [{ id: 'a', text: 'A' }],
			correctAnswers: ['a'],
			rationale: 'Because',
			aiGenerated: false,
			status: 'published',
			order: 0,
			metadata: {},
			updatedAt: 1
		});
		const studentId = await ctx.db.insert('users', {
			name: 'Student',
			clerkUserId: 'student',
			email: 'student@example.invalid',
			cohortId,
			metadata: {},
			updatedAt: 1
		});
		const peerId = await ctx.db.insert('users', {
			name: 'Peer',
			clerkUserId: 'peer',
			cohortId,
			metadata: {},
			updatedAt: 1
		});
		const adminId = await ctx.db.insert('users', {
			name: 'Admin',
			clerkUserId: 'admin',
			role: 'admin',
			cohortId,
			metadata: {},
			updatedAt: 1
		});
		const devId = await ctx.db.insert('users', {
			name: 'Dev',
			clerkUserId: 'dev',
			role: 'dev',
			cohortId,
			metadata: {},
			updatedAt: 1
		});
		await ctx.db.insert('users', {
			name: 'Curator',
			clerkUserId: 'curator',
			role: 'curator',
			cohortId,
			metadata: {},
			updatedAt: 1
		});
		await ctx.db.insert('users', {
			name: 'Outside',
			clerkUserId: 'outside',
			role: 'admin',
			cohortId: otherCohortId,
			metadata: {},
			updatedAt: 1
		});
		return {
			schoolId,
			cohortId,
			otherCohortId,
			semesterId,
			classId,
			otherClassId,
			moduleId,
			questionId,
			studentId,
			peerId,
			adminId,
			devId
		};
	});
	return {
		t,
		ids,
		student: t.withIdentity({ subject: 'student' }),
		peer: t.withIdentity({ subject: 'peer' }),
		admin: t.withIdentity({ subject: 'admin' }),
		curator: t.withIdentity({ subject: 'curator' }),
		dev: t.withIdentity({ subject: 'dev' }),
		outside: t.withIdentity({ subject: 'outside' })
	};
}

test('anonymous and student callers cannot create or delete administrative records; admins retain catalogue writes', async () => {
	const { t, student, admin, ids } = await setup();
	for (const caller of [t, student]) {
		await expect(
			caller.mutation(api.school.createSchool, {
				name: 'Injected',
				description: '',
				metadata: {},
				updatedAt: 1
			})
		).rejects.toThrow('Unauthorized');
		await expect(
			caller.mutation(api.school.deleteSchool, { schoolId: ids.schoolId })
		).rejects.toThrow('Unauthorized');
		await expect(
			caller.mutation(api.semester.createSemester, { name: 'Injected', metadata: {}, updatedAt: 1 })
		).rejects.toThrow('Unauthorized');
		await expect(
			caller.mutation(api.semester.deleteSemester, { semesterId: ids.semesterId })
		).rejects.toThrow('Unauthorized');
		await expect(
			caller.mutation(api.cohort.createCohort, {
				name: 'Injected',
				schoolId: ids.schoolId,
				startYear: '2026',
				endYear: '2027',
				metadata: {},
				updatedAt: 1
			})
		).rejects.toThrow('Unauthorized');
		await expect(
			caller.mutation(api.cohort.deleteCohort, { cohortId: ids.cohortId })
		).rejects.toThrow('Unauthorized');
	}
	const schoolId = await admin.mutation(api.school.createSchool, {
		name: 'Authorized',
		description: '',
		metadata: {},
		updatedAt: 1
	});
	await admin.mutation(api.school.deleteSchool, { schoolId });
	const semesterId = await admin.mutation(api.semester.createSemester, {
		name: 'Authorized',
		metadata: {},
		updatedAt: 1
	});
	await admin.mutation(api.semester.deleteSemester, { semesterId });
	await admin.mutation(api.cohort.createCohort, {
		name: 'Authorized',
		schoolId: ids.schoolId,
		startYear: '2026',
		endYear: '2027',
		metadata: {},
		updatedAt: 1
	});
	await admin.mutation(api.cohort.deleteCohort, { cohortId: ids.cohortId });
	expect(await t.run((ctx) => ctx.db.get(ids.cohortId))).toBeNull();
});

test('maintenance and bootstrap endpoints are internal; authenticated CLI maintenance still works', async () => {
	for (const fn of [
		...Object.values(migrationAttempts),
		...Object.values(migrationLookups),
		...Object.values(migrationModules),
		...Object.values(migrationProgressStats),
		...Object.values(migrationQuestions),
		...Object.values(migrationUsers),
		syncProducts
	]) {
		expect(fn).toHaveProperty('isInternal', true);
		expect(fn).not.toHaveProperty('isPublic');
	}
	const { t, ids } = await setup();
	await t.mutation(internal.migrations.users.bootstrapDev, { clerkUserId: 'student' });
	expect((await t.run((ctx) => ctx.db.get(ids.studentId)))?.role).toBe('dev');
	await expect(
		t.mutation(internal.migrations.modules.backfillQuestionCounts, {})
	).resolves.toMatchObject({
		totalModules: 1
	});
});

test('onboarding and profile sync are self-only and repeated onboarding cannot duplicate a user', async () => {
	const { t, student, ids } = await setup();
	await expect(
		t.mutation(api.users.addUser, { clerkUserId: 'student', name: 'Spoof' })
	).rejects.toThrow('Unauthorized');
	await expect(
		student.mutation(api.users.addUser, { clerkUserId: 'admin', name: 'Spoof' })
	).rejects.toThrow('Unauthorized');
	await expect(
		t.mutation(api.users.syncUserFromClerk, {
			clerkUserId: 'student',
			email: 'spoof@example.invalid'
		})
	).rejects.toThrow('Unauthorized');
	await expect(
		student.mutation(api.users.syncUserFromClerk, {
			clerkUserId: 'admin',
			email: 'spoof@example.invalid'
		})
	).rejects.toThrow('Unauthorized');
	const newcomer = t.withIdentity({ subject: 'newcomer' });
	expect(await newcomer.query(api.users.getUserById, { id: 'newcomer' })).toBeNull();
	const first = await newcomer.mutation(api.users.addUser, {
		clerkUserId: 'newcomer',
		name: 'New User'
	});
	const second = await newcomer.mutation(api.users.addUser, {
		clerkUserId: 'newcomer',
		name: 'New User'
	});
	expect(second).toBe(first);
	await student.mutation(api.users.syncUserFromClerk, {
		clerkUserId: 'student',
		firstName: 'Updated',
		email: 'updated@example.invalid'
	});
	expect(await student.query(api.users.getUserById, { id: 'student' })).toMatchObject({
		_id: ids.studentId,
		firstName: 'Updated',
		email: 'updated@example.invalid'
	});
});

test('joining requires the caller identity and correct invitation; staff cannot transfer their privileges', async () => {
	const { t, student, admin, dev, ids } = await setup();
	const join = { clerkUserId: 'student', cohortId: ids.otherCohortId, code: 'OTHER' };
	await expect(t.mutation(api.cohort.joinCohort, join)).rejects.toThrow('Unauthorized');
	await expect(admin.mutation(api.cohort.joinCohort, join)).rejects.toThrow('Unauthorized');
	await expect(student.mutation(api.cohort.joinCohort, { ...join, code: 'wrong' })).rejects.toThrow(
		'Invalid code'
	);
	await expect(
		admin.mutation(api.cohort.joinCohort, { ...join, clerkUserId: 'admin' })
	).rejects.toThrow('already joined a class');
	await expect(student.mutation(api.cohort.joinCohort, join)).rejects.toThrow(
		'already joined a class'
	);
	expect((await t.run((ctx) => ctx.db.get(ids.studentId)))?.cohortId).toBe(ids.cohortId);
	await expect(
		admin.mutation(api.authQueries.joinCohort, {
			clerkUserId: 'student',
			cohortId: ids.otherCohortId
		})
	).rejects.toThrow('Unauthorized');
	await dev.mutation(api.authQueries.joinCohort, {
		clerkUserId: 'student',
		cohortId: ids.cohortId
	});
	expect((await t.run((ctx) => ctx.db.get(ids.studentId)))?.cohortId).toBe(ids.cohortId);
});

test('progress writes and resets remain available to the owner, never other callers', async () => {
	const { t, student, peer, ids } = await setup();
	const args = {
		userId: ids.studentId,
		classId: ids.classId,
		questionId: ids.questionId,
		selectedOptions: ['a'],
		isMastered: true
	};
	for (const caller of [t, peer]) {
		await expect(caller.mutation(api.userProgress.saveUserProgress, args)).rejects.toThrow(
			'Unauthorized'
		);
		await expect(
			caller.mutation(api.userProgress.deleteUserProgress, {
				userId: ids.studentId,
				questionId: ids.questionId
			})
		).rejects.toThrow('Unauthorized');
		await expect(
			caller.mutation(api.userProgress.clearUserProgressForModule, {
				userId: ids.studentId,
				moduleId: ids.moduleId
			})
		).rejects.toThrow('Unauthorized');
	}
	await expect(
		student.mutation(api.userProgress.saveUserProgress, { ...args, classId: ids.otherClassId })
	).rejects.toThrow('Question does not belong');
	await student.mutation(api.userProgress.saveUserProgress, args);
	expect(
		await student.query(api.userProgress.checkExistingRecord, {
			userId: ids.studentId,
			questionId: ids.questionId
		})
	).toMatchObject({ isMastered: false });
	expect(
		await student.mutation(api.userProgress.deleteUserProgress, {
			userId: ids.studentId,
			questionId: ids.questionId
		})
	).toBe(true);
	await student.mutation(api.userProgress.saveUserProgress, args);
	expect(
		await student.mutation(api.userProgress.clearUserProgressForModule, {
			userId: ids.studentId,
			moduleId: ids.moduleId
		})
	).toBe(1);
	expect(await t.run((ctx) => ctx.db.query('userProgress').collect())).toMatchObject([
		{
			userId: ids.studentId,
			questionId: ids.questionId,
			selectedOptions: [],
			eliminatedOptions: [],
			isFlagged: false,
			isMastered: false,
			attempts: 0
		}
	]);
});

test('private profiles, subscriptions and progress allow self and cohort staff, reject anonymous/peers/foreign staff', async () => {
	const { t, student, peer, admin, curator, dev, outside, ids } = await setup();
	for (const caller of [t, peer, outside]) {
		await expect(caller.query(api.users.getUserById, { id: 'student' })).rejects.toThrow();
		await expect(
			caller.query(api.polar.getUserWithSubscriptionById, { userId: ids.studentId })
		).rejects.toThrow();
		await expect(
			caller.query(api.polar.getUserWithSubscriptionByClerkId, { clerkUserId: 'student' })
		).rejects.toThrow();
		await expect(
			caller.query(api.userProgress.checkExistingRecord, {
				userId: ids.studentId,
				questionId: ids.questionId
			})
		).rejects.toThrow();
		await expect(
			caller.query(api.userProgress.getProgressForClass, {
				userId: ids.studentId,
				classId: ids.classId
			})
		).rejects.toThrow();
		await expect(
			caller.query(api.userProgress.getUserProgressForModule, {
				userId: ids.studentId,
				classId: ids.classId,
				questionIds: [ids.questionId]
			})
		).rejects.toThrow();
	}
	for (const caller of [student, admin, curator, dev]) {
		expect(await caller.query(api.users.getUserById, { id: 'student' })).toMatchObject({
			email: 'student@example.invalid'
		});
		expect(
			await caller.query(api.polar.getUserWithSubscriptionById, { userId: ids.studentId })
		).toMatchObject({ isPro: false });
		expect(
			await caller.query(api.polar.getUserWithSubscriptionByClerkId, { clerkUserId: 'student' })
		).toMatchObject({ isPro: false });
		await expect(
			caller.query(api.userProgress.checkExistingRecord, {
				userId: ids.studentId,
				questionId: ids.questionId
			})
		).resolves.toBeNull();
	}
});

test('analytics cannot bypass the private-profile restrictions; intended curator dashboards work', async () => {
	const { t, student, outside, curator, ids } = await setup();
	for (const caller of [t, student, outside]) {
		await expect(
			caller.query(api.progress.getStudentsWithProgress, { cohortId: ids.cohortId })
		).rejects.toThrow('Unauthorized');
		await expect(
			caller.query(api.curatorAnalytics.getModuleOverviewAnalytics, {
				cohortId: ids.cohortId,
				moduleId: ids.moduleId
			})
		).rejects.toThrow('Unauthorized');
	}
	expect(
		await curator.query(api.progress.getStudentsWithProgress, { cohortId: ids.cohortId })
	).toHaveLength(5);
	await expect(
		curator.query(api.curatorAnalytics.getModuleOverviewAnalytics, {
			cohortId: ids.cohortId,
			moduleId: ids.moduleId
		})
	).resolves.toBeDefined();
});

test('module activity is staff-only and scoped to the cohort', async () => {
	const { t, student, outside, curator, ids } = await setup();
	const calls = [
		(caller: typeof curator) =>
			caller.query(api.moduleActivity.getRecentModuleActivity, {
				cohortId: ids.cohortId,
				since: 0
			}),
		(caller: typeof curator) =>
			caller.query(api.moduleActivity.getClassModuleGrid, {
				cohortId: ids.cohortId,
				classId: ids.classId
			}),
		(caller: typeof curator) =>
			caller.query(api.moduleActivity.getModuleRoster, {
				cohortId: ids.cohortId,
				moduleId: ids.moduleId
			}),
		(caller: typeof curator) =>
			caller.query(api.liveResults.getRecentChecks, { cohortId: ids.cohortId, since: 0 })
	];
	for (const call of calls) {
		for (const caller of [t, student, outside]) await expect(call(caller)).rejects.toThrow();
		await expect(call(curator)).resolves.toBeDefined();
	}
	await expect(
		outside.query(api.moduleActivity.getModuleRoster, {
			cohortId: ids.otherCohortId,
			moduleId: ids.moduleId
		})
	).rejects.toThrow();
});

test('print documents are Pro, staff-only, cohort-scoped and cannot pull in foreign questions', async () => {
	const { t, student, outside, curator, dev, ids } = await setup();
	const create = (caller: typeof curator) =>
		caller.mutation(api.print.documents.create, {
			classId: ids.classId,
			moduleIds: [ids.moduleId],
			title: 'Midterm'
		});
	for (const caller of [t, student, outside]) await expect(create(caller)).rejects.toThrow();
	await expect(create(curator)).rejects.toThrow('Printing is a Pro feature');
	const documentId = await create(dev);

	const list = (caller: typeof curator) =>
		caller.query(api.print.documents.list, { classId: ids.classId });
	const get = (caller: typeof curator) => caller.query(api.print.documents.get, { documentId });
	for (const caller of [t, student, outside]) {
		await expect(list(caller)).rejects.toThrow();
		await expect(get(caller)).rejects.toThrow();
	}
	await expect(list(curator)).resolves.toHaveLength(1);
	await expect(get(curator)).rejects.toThrow('Printing is a Pro feature');
	await expect(get(dev)).resolves.toBeDefined();
	for (const caller of [t, student, outside]) {
		await expect(
			caller.mutation(api.print.documents.update, { documentId, title: 'Injected' })
		).rejects.toThrow();
		await expect(caller.mutation(api.print.documents.remove, { documentId })).rejects.toThrow();
	}

	const foreignQuestionId = await t.run(async (ctx) => {
		const moduleId = await ctx.db.insert('module', {
			title: 'Foreign',
			description: '',
			order: 0,
			classId: ids.otherClassId,
			cohortId: ids.otherCohortId,
			status: 'published',
			metadata: {},
			updatedAt: 1
		});
		return await ctx.db.insert('question', {
			moduleId,
			stem: 'Secret',
			type: 'multiple_choice',
			options: [{ id: 'a', text: 'A' }],
			correctAnswers: ['a'],
			aiGenerated: false,
			status: 'published',
			order: 0,
			metadata: {},
			updatedAt: 1
		});
	});
	await expect(
		curator.mutation(api.print.documents.update, {
			documentId,
			questionIds: [ids.questionId, foreignQuestionId]
		})
	).rejects.toThrow('Questions can only be reordered or removed');
	await expect(
		dev.mutation(api.print.documents.create, {
			classId: ids.classId,
			moduleIds: [
				ids.moduleId,
				await t.run(async (ctx) => (await ctx.db.get(foreignQuestionId))!.moduleId)
			],
			title: 'Mixed'
		})
	).rejects.toThrow('Module not found');

	const printed = await dev.query(api.print.documents.get, { documentId });
	expect(printed.questions.map((question) => question._id)).toEqual([ids.questionId]);
	await curator.mutation(api.print.documents.remove, { documentId });
});

test('AI assist runs are curator-only, cohort-scoped and visible only to the curator who started them', async () => {
	const { t, student, outside, curator, admin, ids } = await setup();
	const start = (caller: typeof curator) =>
		caller.mutation(api.questionAssist.runs.startQuestionAssist, {
			moduleId: ids.moduleId,
			questionType: 'multiple_choice',
			stem: 'Which drug contracts the ciliary muscle?',
			correct: ['Pilocarpine'],
			wrong: [],
			distractorCount: 3,
			rationale: ''
		});
	for (const caller of [t, student, outside]) await expect(start(caller)).rejects.toThrow();
	const runId = await start(curator);
	await expect(
		curator.query(api.questionAssist.runs.getQuestionAssistRun, { runId })
	).resolves.toMatchObject({ status: 'running' });
	await expect(
		admin.query(api.questionAssist.runs.getQuestionAssistRun, { runId })
	).resolves.toBeNull();
	await expect(
		student.query(api.questionAssist.runs.getQuestionAssistRun, { runId })
	).rejects.toThrow();
});

test('ordinary admins cannot promote themselves or anyone to dev/admin or manage foreign users', async () => {
	const { t, admin, dev, outside, ids } = await setup();
	await expect(
		admin.mutation(api.users.updateUserRole, { userId: ids.adminId, role: 'dev' })
	).rejects.toThrow();
	await expect(
		admin.mutation(api.users.updateUserRole, { userId: ids.studentId, role: 'dev' })
	).rejects.toThrow();
	await expect(
		admin.mutation(api.users.updateUserRole, { userId: ids.studentId, role: 'admin' })
	).rejects.toThrow();
	await expect(
		outside.mutation(api.users.updateUserRole, { userId: ids.studentId, role: 'curator' })
	).rejects.toThrow();
	await admin.mutation(api.users.updateUserRole, { userId: ids.studentId, role: 'curator' });
	expect((await t.run((ctx) => ctx.db.get(ids.studentId)))?.role).toBe('curator');
	await admin.mutation(api.users.updateUserRole, { userId: ids.studentId, role: null });
	await dev.mutation(api.users.updateUserRole, { userId: ids.studentId, role: 'admin' });
	expect((await t.run((ctx) => ctx.db.get(ids.studentId)))?.role).toBe('admin');
});

test('first enrollment succeeds, repeat enrollment is safe, and only developers can self-switch', async () => {
	const { t, student, dev, ids } = await setup();
	await t.run(async (ctx) => {
		await ctx.db.patch(ids.studentId, { cohortId: undefined });
	});
	const join = { clerkUserId: 'student', cohortId: ids.cohortId, code: 'JOIN' };
	await student.mutation(api.cohort.joinCohort, join);
	await student.mutation(api.cohort.joinCohort, join);
	await expect(
		student.mutation(api.cohort.joinCohort, {
			...join,
			cohortId: ids.otherCohortId,
			code: 'OTHER'
		})
	).rejects.toThrow('already joined a class');
	await dev.mutation(api.cohort.joinCohort, {
		clerkUserId: 'dev',
		cohortId: ids.otherCohortId,
		code: 'OTHER'
	});
	expect((await t.run((ctx) => ctx.db.get(ids.devId)))?.cohortId).toBe(ids.otherCohortId);
});

test('class and module APIs enforce cohort boundaries for every non-developer role', async () => {
	const { t, student, admin, dev, ids } = await setup();
	for (const caller of [student, admin, t.withIdentity({ subject: 'curator' })]) {
		await expect(caller.query(api.class.getUserClasses, { id: ids.otherCohortId })).rejects.toThrow(
			'access denied'
		);
		await expect(caller.query(api.class.getClassById, { id: ids.otherClassId })).rejects.toThrow(
			'access denied'
		);
		await expect(
			caller.query(api.module.getClassModules, { id: ids.otherClassId })
		).rejects.toThrow('access denied');
		await expect(
			caller.query(api.class.getClassContentCounts, { classId: ids.otherClassId })
		).rejects.toThrow('access denied');
		await expect(
			caller.query(api.tags.getTagsForClass, { classId: ids.otherClassId })
		).rejects.toThrow('access denied');
	}
	for (const subject of ['outside', 'unregistered']) {
		const caller = t.withIdentity({ subject });
		await expect(caller.query(api.module.getModuleById, { id: ids.moduleId })).rejects.toThrow();
		await expect(
			caller.query(api.module.getModuleQuestionCount, { moduleId: ids.moduleId })
		).rejects.toThrow();
		await expect(
			caller.query(api.questions.read.getQuestionsByModule, { id: ids.moduleId })
		).rejects.toThrow();
		await expect(
			caller.query(api.studyProgress.getStatesForModule, { moduleId: ids.moduleId })
		).rejects.toThrow();
		await expect(
			caller.query(api.questions.read.getFirstQuestionInModule, { id: ids.moduleId })
		).rejects.toThrow();
		await expect(
			caller.query(api.questions.read.getQuestionsByModuleAdmin, { id: ids.moduleId })
		).rejects.toThrow();
		await expect(
			caller.query(api.questions.search.searchQuestionsByModuleAdmin, {
				id: ids.moduleId,
				query: ''
			})
		).rejects.toThrow();
		await expect(
			caller.query(api.tags.getTagsForModule, { moduleId: ids.moduleId })
		).rejects.toThrow();
	}
	await expect(
		student.query(api.questions.read.getQuestionsByModule, { id: ids.moduleId })
	).resolves.toHaveLength(1);
	await expect(student.query(api.module.getAdminModule, { id: ids.classId })).rejects.toThrow(
		'Unauthorized'
	);
	await expect(admin.query(api.module.getAdminModule, { id: ids.classId })).resolves.toHaveLength(
		1
	);
	await expect(dev.query(api.class.getClassById, { id: ids.otherClassId })).resolves.toMatchObject({
		_id: ids.otherClassId
	});
	await t.run((ctx) => ctx.db.patch(ids.devId, { cohortId: ids.otherCohortId }));
	await expect(
		dev.query(api.questions.read.getQuestionsByModuleAdmin, { id: ids.moduleId })
	).resolves.toHaveLength(1);
	for (const query of [
		api.class.getAllClasses,
		api.module.getAllModules,
		api.questions.read.getAllQuestions
	]) {
		await expect(student.query(query, {})).rejects.toThrow('Unauthorized');
		await expect(dev.query(query, {})).resolves.toBeInstanceOf(Array);
	}
});

test('foreign staff cannot edit, delete, or create content through direct requests', async () => {
	const { outside, t, ids } = await setup();
	await expect(
		outside.mutation(api.class.deleteClass, { classId: ids.classId, cohortId: ids.cohortId })
	).rejects.toThrow('Unauthorized');
	await expect(
		outside.mutation(api.module.deleteModule, { moduleId: ids.moduleId, classId: ids.classId })
	).rejects.toThrow('access denied');
	await expect(
		outside.mutation(api.tags.createTag, { classId: ids.classId, name: 'Foreign tag' })
	).rejects.toThrow('access denied');
	const tagId = await t.run((ctx) =>
		ctx.db.insert('tags', {
			name: 'Midterm',
			slug: 'midterm',
			classId: ids.classId,
			createdAt: 0,
			updatedAt: 0,
			deletedAt: 1
		})
	);
	await expect(
		outside.mutation(api.tags.restoreTag, {
			tagId,
			classId: ids.classId,
			moduleIds: [ids.moduleId]
		})
	).rejects.toThrow('access denied');
	await expect(
		outside.mutation(api.questions.write.deleteQuestion, {
			questionId: ids.questionId,
			moduleId: ids.moduleId
		})
	).rejects.toThrow('access denied');
	await expect(
		outside.mutation(api.questions.bulk.bulkInsertQuestions, {
			moduleId: ids.moduleId,
			questions: []
		})
	).rejects.toThrow('access denied');
	await expect(
		outside.mutation(api.questions.duplicate.duplicateQuestion, { questionId: ids.questionId })
	).rejects.toThrow('access denied');
	expect(await t.run((ctx) => ctx.db.get(ids.questionId))).not.toBeNull();
});

test('topic mapping retries are curator-only and scoped to the document cohort', async () => {
	const { t, ids, student, outside, curator } = await setup();
	const documentId = await t.run((ctx) =>
		ctx.db.insert('contentLib', {
			title: 'Lecture',
			cohortId: ids.cohortId,
			updatedAt: 1,
			metadata: {
				storageProvider: 'r2',
				ragEntryId: 'entry',
				ingestionStatus: 'indexed',
				indexedAt: 1,
				topicMapping: { sourceIndexedAt: 1, status: 'failed', startedAt: 1, error: 'x' }
			}
		})
	);
	const retry = (caller: typeof curator) =>
		caller.mutation(api.questionStudio.mappingState.retryDocumentTopicMapping, { documentId });
	await expect(retry(t)).rejects.toThrow();
	await expect(retry(student)).rejects.toThrow();
	await expect(retry(outside)).rejects.toThrow('Unauthorized');
	await expect(retry(curator)).resolves.toBeNull();
});

test('shared access helpers reject deleted users and foreign or deleted classes across modules', async () => {
	const { t, student, dev, ids } = await setup();
	await expect(
		student.query(api.tests.results.getUserAttemptsForClass, { classId: ids.classId })
	).resolves.toEqual([]);
	await expect(
		student.query(api.tests.results.getUserAttemptsForClass, { classId: ids.otherClassId })
	).rejects.toThrow('access denied');
	await expect(
		dev.query(api.tests.results.getUserAttemptsForClass, { classId: ids.otherClassId })
	).resolves.toEqual([]);

	await t.run((ctx) => ctx.db.patch(ids.classId, { deletedAt: 1 }));
	await expect(
		student.query(api.tests.results.getUserAttemptsForClass, { classId: ids.classId })
	).rejects.toThrow('access denied');

	await t.run((ctx) => ctx.db.patch(ids.studentId, { deletedAt: 1 }));
	await expect(
		student.query(api.tests.results.getUserAttemptsForClass, { classId: ids.otherClassId })
	).rejects.toThrow('Unauthorized');
	await expect(student.query(api.featureAnnouncements.getCurrentForViewer, {})).rejects.toThrow(
		'Unauthorized'
	);
	await expect(
		student.mutation(api.r2Documents.generateUploadUrl, {
			cohortId: ids.cohortId,
			fileName: 'notes.pdf'
		})
	).rejects.toThrow('Unauthorized');
});

test('study overview only reports the caller’s own progress inside their cohort', async () => {
	const { t, student, ids } = await setup();
	await t.run(async (ctx) => {
		for (const [userId, interacted] of [
			[ids.studentId, 1],
			[ids.peerId, 1]
		] as const) {
			await ctx.db.insert('userModuleStats', {
				userId,
				moduleId: ids.moduleId,
				classId: ids.classId,
				questionsInteracted: interacted,
				questionsMastered: userId === ids.peerId ? 1 : 0,
				questionsFlagged: 0,
				lastActivityAt: 5,
				updatedAt: 5
			});
		}
	});
	await expect(t.query(api.studyOverview.getMine, {})).rejects.toThrow('Unauthorized');
	await expect(
		t.withIdentity({ subject: 'unregistered' }).query(api.studyOverview.getMine, {})
	).rejects.toThrow('Unauthorized');

	const mine = await student.query(api.studyOverview.getMine, {});
	expect(mine.classes.map((c) => c.classId)).toEqual([ids.classId]);
	expect(mine.classes[0].modules).toEqual([
		{ moduleId: ids.moduleId, total: 1, answered: 1, mastered: 0, flagged: 0 }
	]);
	expect(mine.recent).toMatchObject([{ moduleId: ids.moduleId, remaining: 0, progress: 100 }]);

	const outside = await t.withIdentity({ subject: 'outside' }).query(api.studyOverview.getMine, {});
	expect(outside.classes.map((c) => c.classId)).toEqual([ids.otherClassId]);
	expect(outside.recent).toEqual([]);
});

test('layout queries tolerate signed-in users who have not onboarded, but never anonymous callers', async () => {
	const { t, student, ids } = await setup();
	const unregistered = t.withIdentity({ subject: 'unregistered' });
	await expect(t.query(api.cohort.getCurrentUserQuickLinks, {})).rejects.toThrow('Unauthorized');
	await expect(t.query(api.badges.getNextUnseenBadgeAwardForViewer, {})).rejects.toThrow(
		'Unauthorized'
	);
	await expect(unregistered.query(api.cohort.getCurrentUserQuickLinks, {})).resolves.toEqual([]);
	await expect(
		unregistered.query(api.badges.getNextUnseenBadgeAwardForViewer, {})
	).resolves.toBeNull();
	// Every other wrapped function rejects identities without a users doc before touching data.
	await expect(
		unregistered.query(api.tests.results.getUserAttemptsForClass, { classId: ids.classId })
	).rejects.toThrow('Unauthorized');
	await expect(student.query(api.cohort.getCurrentUserQuickLinks, {})).resolves.toBeInstanceOf(
		Array
	);
});

test('only curators can list their own open Studio runs', async () => {
	const { t, student, curator, admin } = await setup();
	for (const caller of [t, student])
		await expect(caller.query(api.questionStudio.jobs.listOpenRuns, {})).rejects.toThrow();
	for (const caller of [curator, admin])
		await expect(caller.query(api.questionStudio.jobs.listOpenRuns, {})).resolves.toEqual([]);
});

test('Studio coverage requires a curator in the same cohort and returns only aggregate counts', async () => {
	const { t, ids, student, outside, curator, admin } = await setup();
	const documentId = await t.run((ctx) =>
		ctx.db.insert('contentLib', {
			title: 'Coverage',
			updatedAt: 1,
			cohortId: ids.cohortId,
			metadata: { indexedAt: 1 }
		})
	);
	const args = { moduleId: ids.moduleId, documentId };
	for (const caller of [t, student, outside])
		await expect(caller.query(api.questionStudio.preflight.getCoverage, args)).rejects.toThrow();
	for (const caller of [curator, admin]) {
		const result = await caller.query(api.questionStudio.preflight.getCoverage, args);
		expect(result.pages).toEqual([]);
		expect(result).not.toHaveProperty('questions');
	}
});

test('only the owner can skip or restore and only staff in the cohort can read Studio drafts', async () => {
	const { t, ids, student, admin, curator, outside } = await setup();
	const jobId = await t.run(async (ctx) => {
		const documentId = await ctx.db.insert('contentLib', {
			title: 'Test',
			updatedAt: 1,
			cohortId: ids.cohortId,
			metadata: { indexedAt: 1 }
		});
		return ctx.db.insert('questionStudioJobs', {
			documentId,
			moduleId: ids.moduleId,
			cohortId: ids.cohortId,
			createdByUserId: ids.adminId,
			sourceIndexedAt: 1,
			kind: 'candidate_generation',
			status: 'ready',
			statusText: 'Ready',
			model: 'fixture',
			requestedCount: 1,
			createdAt: 1,
			updatedAt: 1,
			production: {
				workflowId: 'test',
				round: 1,
				attempted: 1,
				withheld: 0,
				budgetUsd: 1,
				reservedUsd: 0,
				reserve: [],
				reasons: []
			}
		});
	});
	const input = { jobId, candidateIndex: 0, skipped: true, expectedRevision: 0 };
	for (const caller of [t, student, curator, outside])
		await expect(caller.mutation(api.questionStudio.saving.setSkipped, input)).rejects.toThrow();
	await expect(admin.mutation(api.questionStudio.saving.setSkipped, input)).rejects.toThrow(
		'draft changed'
	);
	await t.run(async (ctx) => {
		const job = await ctx.db.get(jobId);
		await ctx.db.insert('questionStudioJobCandidates', {
			cohortId: ids.cohortId,
			jobId,
			index: 0,
			createdAt: 1,
			candidate: {
				type: 'multiple_choice',
				stem: 'Not for students',
				options: ['a', 'b', 'c', 'd'],
				correctAnswers: ['a'],
				rationale: 'evidence',
				topicId: 'a',
				topicTitle: 'Private',
				sourcePageNumbers: [1],
				duplicateRisk: 'low',
				similarQuestionIds: [],
				metadata: { model: 'fixture', sourceDocumentId: job!.documentId }
			}
		});
	});
	const selection = api.questionStudio.preflight.checkSelection;
	const picks = { jobId, candidateIndexes: [0] };
	for (const actor of [t, student, curator, outside])
		await expect(actor.query(selection, picks)).rejects.toThrow();
	await expect(admin.query(selection, picks)).resolves.toEqual({
		high: [],
		medium: [0],
		limited: false
	});
	const compare = api.questionStudio.preflight.compareCandidate;
	for (const caller of [t, student, outside])
		await expect(caller.query(compare, { jobId, candidateIndex: 0 })).rejects.toThrow();
	for (const caller of [curator, admin])
		await expect(caller.query(compare, { jobId, candidateIndex: 0 })).resolves.toBeInstanceOf(
			Array
		);
	for (const caller of [t, student, outside])
		await expect(
			caller.query(api.questionStudio.jobs.listReviewDrafts, { jobId })
		).rejects.toThrow();
	for (const caller of [admin, curator])
		await expect(
			caller.query(api.questionStudio.jobs.listReviewDrafts, { jobId })
		).resolves.toHaveLength(1);
});
