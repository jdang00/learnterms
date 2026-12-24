/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as aiModels from "../aiModels.js";
import type * as aiTelemetry from "../aiTelemetry.js";
import type * as authQueries from "../authQueries.js";
import type * as badgeEngine from "../badgeEngine.js";
import type * as badges from "../badges.js";
import type * as class_ from "../class.js";
import type * as cohort from "../cohort.js";
import type * as contentLib from "../contentLib.js";
import type * as curatorAnalytics from "../curatorAnalytics.js";
import type * as datalab from "../datalab.js";
import type * as documentIngestion from "../documentIngestion.js";
import type * as documentIngestionActions from "../documentIngestionActions.js";
import type * as documentParsing from "../documentParsing.js";
import type * as examFindingsValidators from "../examFindingsValidators.js";
import type * as featureAnnouncements from "../featureAnnouncements.js";
import type * as freeResponse from "../freeResponse.js";
import type * as freeResponseValidators from "../freeResponseValidators.js";
import type * as gradeCalculator from "../gradeCalculator.js";
import type * as gradeCalculatorCatalog from "../gradeCalculatorCatalog.js";
import type * as gradeCalculatorFall2026 from "../gradeCalculatorFall2026.js";
import type * as gradeCalculatorTypes from "../gradeCalculatorTypes.js";
import type * as http from "../http.js";
import type * as liveResults from "../liveResults.js";
import type * as migrations_attempts from "../migrations/attempts.js";
import type * as migrations_exemplars from "../migrations/exemplars.js";
import type * as migrations_lookups from "../migrations/lookups.js";
import type * as migrations_modules from "../migrations/modules.js";
import type * as migrations_progressStats from "../migrations/progressStats.js";
import type * as migrations_questions from "../migrations/questions.js";
import type * as migrations_shared from "../migrations/shared.js";
import type * as migrations_users from "../migrations/users.js";
import type * as module from "../module.js";
import type * as moduleActivity from "../moduleActivity.js";
import type * as moduleEmoji from "../moduleEmoji.js";
import type * as moduleStats from "../moduleStats.js";
import type * as ogRateLimit from "../ogRateLimit.js";
import type * as pdfExtraction from "../pdfExtraction.js";
import type * as polar from "../polar.js";
import type * as print_documents from "../print/documents.js";
import type * as print_validators from "../print/validators.js";
import type * as progress from "../progress.js";
import type * as publicQueries from "../publicQueries.js";
import type * as questionAssist_agent from "../questionAssist/agent.js";
import type * as questionAssist_checks from "../questionAssist/checks.js";
import type * as questionAssist_documentSearch from "../questionAssist/documentSearch.js";
import type * as questionAssist_loop from "../questionAssist/loop.js";
import type * as questionAssist_prompt from "../questionAssist/prompt.js";
import type * as questionAssist_runs from "../questionAssist/runs.js";
import type * as questionAssist_validators from "../questionAssist/validators.js";
import type * as questionMedia from "../questionMedia.js";
import type * as questionMediaAccess from "../questionMediaAccess.js";
import type * as questionMediaActions from "../questionMediaActions.js";
import type * as questionMediaSaving from "../questionMediaSaving.js";
import type * as questionMediaUploads from "../questionMediaUploads.js";
import type * as questionNotes from "../questionNotes.js";
import type * as questionStudio_access from "../questionStudio/access.js";
import type * as questionStudio_accounting from "../questionStudio/accounting.js";
import type * as questionStudio_agent_audit from "../questionStudio/agent/audit.js";
import type * as questionStudio_agent_batch from "../questionStudio/agent/batch.js";
import type * as questionStudio_agent_prompts from "../questionStudio/agent/prompts.js";
import type * as questionStudio_agent_schemas from "../questionStudio/agent/schemas.js";
import type * as questionStudio_author from "../questionStudio/author.js";
import type * as questionStudio_authorization from "../questionStudio/authorization.js";
import type * as questionStudio_candidates from "../questionStudio/candidates.js";
import type * as questionStudio_chains from "../questionStudio/chains.js";
import type * as questionStudio_checks from "../questionStudio/checks.js";
import type * as questionStudio_completion from "../questionStudio/completion.js";
import type * as questionStudio_context from "../questionStudio/context.js";
import type * as questionStudio_contrastPlan from "../questionStudio/contrastPlan.js";
import type * as questionStudio_courseCoverage from "../questionStudio/courseCoverage.js";
import type * as questionStudio_coverage from "../questionStudio/coverage.js";
import type * as questionStudio_deadline from "../questionStudio/deadline.js";
import type * as questionStudio_devTools from "../questionStudio/devTools.js";
import type * as questionStudio_draftBatch from "../questionStudio/draftBatch.js";
import type * as questionStudio_duplicates from "../questionStudio/duplicates.js";
import type * as questionStudio_editorial from "../questionStudio/editorial.js";
import type * as questionStudio_evidence from "../questionStudio/evidence.js";
import type * as questionStudio_exemplarBank from "../questionStudio/exemplarBank.js";
import type * as questionStudio_exemplarStats from "../questionStudio/exemplarStats.js";
import type * as questionStudio_exemplarText from "../questionStudio/exemplarText.js";
import type * as questionStudio_exemplarValidators from "../questionStudio/exemplarValidators.js";
import type * as questionStudio_exemplars from "../questionStudio/exemplars.js";
import type * as questionStudio_explanationProof from "../questionStudio/explanationProof.js";
import type * as questionStudio_finalReview from "../questionStudio/finalReview.js";
import type * as questionStudio_gapPlan from "../questionStudio/gapPlan.js";
import type * as questionStudio_generation from "../questionStudio/generation.js";
import type * as questionStudio_grounding from "../questionStudio/grounding.js";
import type * as questionStudio_inventory from "../questionStudio/inventory.js";
import type * as questionStudio_jobRows from "../questionStudio/jobRows.js";
import type * as questionStudio_jobUpdates from "../questionStudio/jobUpdates.js";
import type * as questionStudio_jobs from "../questionStudio/jobs.js";
import type * as questionStudio_lean from "../questionStudio/lean.js";
import type * as questionStudio_mapping from "../questionStudio/mapping.js";
import type * as questionStudio_mappingState from "../questionStudio/mappingState.js";
import type * as questionStudio_neighbors from "../questionStudio/neighbors.js";
import type * as questionStudio_openAI from "../questionStudio/openAI.js";
import type * as questionStudio_pagePlanning from "../questionStudio/pagePlanning.js";
import type * as questionStudio_pageSelection from "../questionStudio/pageSelection.js";
import type * as questionStudio_parallelReview from "../questionStudio/parallelReview.js";
import type * as questionStudio_paths from "../questionStudio/paths.js";
import type * as questionStudio_planning from "../questionStudio/planning.js";
import type * as questionStudio_preflight from "../questionStudio/preflight.js";
import type * as questionStudio_presentation from "../questionStudio/presentation.js";
import type * as questionStudio_production from "../questionStudio/production.js";
import type * as questionStudio_prompts from "../questionStudio/prompts.js";
import type * as questionStudio_provider from "../questionStudio/provider.js";
import type * as questionStudio_quality from "../questionStudio/quality.js";
import type * as questionStudio_questionTypes from "../questionStudio/questionTypes.js";
import type * as questionStudio_reconcile from "../questionStudio/reconcile.js";
import type * as questionStudio_refill from "../questionStudio/refill.js";
import type * as questionStudio_retry from "../questionStudio/retry.js";
import type * as questionStudio_review from "../questionStudio/review.js";
import type * as questionStudio_revisions from "../questionStudio/revisions.js";
import type * as questionStudio_revisit from "../questionStudio/revisit.js";
import type * as questionStudio_runtime from "../questionStudio/runtime.js";
import type * as questionStudio_saving from "../questionStudio/saving.js";
import type * as questionStudio_schemas from "../questionStudio/schemas.js";
import type * as questionStudio_sectionAuthor from "../questionStudio/sectionAuthor.js";
import type * as questionStudio_sectionPlan from "../questionStudio/sectionPlan.js";
import type * as questionStudio_setReview from "../questionStudio/setReview.js";
import type * as questionStudio_shared from "../questionStudio/shared.js";
import type * as questionStudio_solution from "../questionStudio/solution.js";
import type * as questionStudio_sourceRetrieval from "../questionStudio/sourceRetrieval.js";
import type * as questionStudio_studioPolicy from "../questionStudio/studioPolicy.js";
import type * as questionStudio_text from "../questionStudio/text.js";
import type * as questionStudio_tokenBudget from "../questionStudio/tokenBudget.js";
import type * as questionStudio_tokenEstimate from "../questionStudio/tokenEstimate.js";
import type * as questionStudio_topicMaps from "../questionStudio/topicMaps.js";
import type * as questionStudio_validators from "../questionStudio/validators.js";
import type * as questionStudio_version from "../questionStudio/version.js";
import type * as questionStudio_workers from "../questionStudio/workers.js";
import type * as questionStudio_workflow from "../questionStudio/workflow.js";
import type * as questions_bulk from "../questions/bulk.js";
import type * as questions_coverageTables from "../questions/coverageTables.js";
import type * as questions_decisionIndex from "../questions/decisionIndex.js";
import type * as questions_documentLinks from "../questions/documentLinks.js";
import type * as questions_duplicate from "../questions/duplicate.js";
import type * as questions_options from "../questions/options.js";
import type * as questions_order from "../questions/order.js";
import type * as questions_read from "../questions/read.js";
import type * as questions_search from "../questions/search.js";
import type * as questions_shared from "../questions/shared.js";
import type * as questions_sourceTools from "../questions/sourceTools.js";
import type * as questions_write from "../questions/write.js";
import type * as quizDock from "../quizDock.js";
import type * as r2Documents from "../r2Documents.js";
import type * as ragKnowledge_indexing from "../ragKnowledge/indexing.js";
import type * as ragKnowledge_management from "../ragKnowledge/management.js";
import type * as ragKnowledge_previews from "../ragKnowledge/previews.js";
import type * as ragKnowledge_shared from "../ragKnowledge/shared.js";
import type * as ragKnowledgeInternal from "../ragKnowledgeInternal.js";
import type * as school from "../school.js";
import type * as semester from "../semester.js";
import type * as serviceStatus from "../serviceStatus.js";
import type * as stemHighlights from "../stemHighlights.js";
import type * as studyOverview from "../studyOverview.js";
import type * as studyProgress from "../studyProgress.js";
import type * as studyValidators from "../studyValidators.js";
import type * as tags from "../tags.js";
import type * as tests_attempts from "../tests/attempts.js";
import type * as tests_builder from "../tests/builder.js";
import type * as tests_results from "../tests/results.js";
import type * as tests_scoring from "../tests/scoring.js";
import type * as tests_shared from "../tests/shared.js";
import type * as userProgress from "../userProgress.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  aiModels: typeof aiModels;
  aiTelemetry: typeof aiTelemetry;
  authQueries: typeof authQueries;
  badgeEngine: typeof badgeEngine;
  badges: typeof badges;
  class: typeof class_;
  cohort: typeof cohort;
  contentLib: typeof contentLib;
  curatorAnalytics: typeof curatorAnalytics;
  datalab: typeof datalab;
  documentIngestion: typeof documentIngestion;
  documentIngestionActions: typeof documentIngestionActions;
  documentParsing: typeof documentParsing;
  examFindingsValidators: typeof examFindingsValidators;
  featureAnnouncements: typeof featureAnnouncements;
  freeResponse: typeof freeResponse;
  freeResponseValidators: typeof freeResponseValidators;
  gradeCalculator: typeof gradeCalculator;
  gradeCalculatorCatalog: typeof gradeCalculatorCatalog;
  gradeCalculatorFall2026: typeof gradeCalculatorFall2026;
  gradeCalculatorTypes: typeof gradeCalculatorTypes;
  http: typeof http;
  liveResults: typeof liveResults;
  "migrations/attempts": typeof migrations_attempts;
  "migrations/exemplars": typeof migrations_exemplars;
  "migrations/lookups": typeof migrations_lookups;
  "migrations/modules": typeof migrations_modules;
  "migrations/progressStats": typeof migrations_progressStats;
  "migrations/questions": typeof migrations_questions;
  "migrations/shared": typeof migrations_shared;
  "migrations/users": typeof migrations_users;
  module: typeof module;
  moduleActivity: typeof moduleActivity;
  moduleEmoji: typeof moduleEmoji;
  moduleStats: typeof moduleStats;
  ogRateLimit: typeof ogRateLimit;
  pdfExtraction: typeof pdfExtraction;
  polar: typeof polar;
  "print/documents": typeof print_documents;
  "print/validators": typeof print_validators;
  progress: typeof progress;
  publicQueries: typeof publicQueries;
  "questionAssist/agent": typeof questionAssist_agent;
  "questionAssist/checks": typeof questionAssist_checks;
  "questionAssist/documentSearch": typeof questionAssist_documentSearch;
  "questionAssist/loop": typeof questionAssist_loop;
  "questionAssist/prompt": typeof questionAssist_prompt;
  "questionAssist/runs": typeof questionAssist_runs;
  "questionAssist/validators": typeof questionAssist_validators;
  questionMedia: typeof questionMedia;
  questionMediaAccess: typeof questionMediaAccess;
  questionMediaActions: typeof questionMediaActions;
  questionMediaSaving: typeof questionMediaSaving;
  questionMediaUploads: typeof questionMediaUploads;
  questionNotes: typeof questionNotes;
  "questionStudio/access": typeof questionStudio_access;
  "questionStudio/accounting": typeof questionStudio_accounting;
  "questionStudio/agent/audit": typeof questionStudio_agent_audit;
  "questionStudio/agent/batch": typeof questionStudio_agent_batch;
  "questionStudio/agent/prompts": typeof questionStudio_agent_prompts;
  "questionStudio/agent/schemas": typeof questionStudio_agent_schemas;
  "questionStudio/author": typeof questionStudio_author;
  "questionStudio/authorization": typeof questionStudio_authorization;
  "questionStudio/candidates": typeof questionStudio_candidates;
  "questionStudio/chains": typeof questionStudio_chains;
  "questionStudio/checks": typeof questionStudio_checks;
  "questionStudio/completion": typeof questionStudio_completion;
  "questionStudio/context": typeof questionStudio_context;
  "questionStudio/contrastPlan": typeof questionStudio_contrastPlan;
  "questionStudio/courseCoverage": typeof questionStudio_courseCoverage;
  "questionStudio/coverage": typeof questionStudio_coverage;
  "questionStudio/deadline": typeof questionStudio_deadline;
  "questionStudio/devTools": typeof questionStudio_devTools;
  "questionStudio/draftBatch": typeof questionStudio_draftBatch;
  "questionStudio/duplicates": typeof questionStudio_duplicates;
  "questionStudio/editorial": typeof questionStudio_editorial;
  "questionStudio/evidence": typeof questionStudio_evidence;
  "questionStudio/exemplarBank": typeof questionStudio_exemplarBank;
  "questionStudio/exemplarStats": typeof questionStudio_exemplarStats;
  "questionStudio/exemplarText": typeof questionStudio_exemplarText;
  "questionStudio/exemplarValidators": typeof questionStudio_exemplarValidators;
  "questionStudio/exemplars": typeof questionStudio_exemplars;
  "questionStudio/explanationProof": typeof questionStudio_explanationProof;
  "questionStudio/finalReview": typeof questionStudio_finalReview;
  "questionStudio/gapPlan": typeof questionStudio_gapPlan;
  "questionStudio/generation": typeof questionStudio_generation;
  "questionStudio/grounding": typeof questionStudio_grounding;
  "questionStudio/inventory": typeof questionStudio_inventory;
  "questionStudio/jobRows": typeof questionStudio_jobRows;
  "questionStudio/jobUpdates": typeof questionStudio_jobUpdates;
  "questionStudio/jobs": typeof questionStudio_jobs;
  "questionStudio/lean": typeof questionStudio_lean;
  "questionStudio/mapping": typeof questionStudio_mapping;
  "questionStudio/mappingState": typeof questionStudio_mappingState;
  "questionStudio/neighbors": typeof questionStudio_neighbors;
  "questionStudio/openAI": typeof questionStudio_openAI;
  "questionStudio/pagePlanning": typeof questionStudio_pagePlanning;
  "questionStudio/pageSelection": typeof questionStudio_pageSelection;
  "questionStudio/parallelReview": typeof questionStudio_parallelReview;
  "questionStudio/paths": typeof questionStudio_paths;
  "questionStudio/planning": typeof questionStudio_planning;
  "questionStudio/preflight": typeof questionStudio_preflight;
  "questionStudio/presentation": typeof questionStudio_presentation;
  "questionStudio/production": typeof questionStudio_production;
  "questionStudio/prompts": typeof questionStudio_prompts;
  "questionStudio/provider": typeof questionStudio_provider;
  "questionStudio/quality": typeof questionStudio_quality;
  "questionStudio/questionTypes": typeof questionStudio_questionTypes;
  "questionStudio/reconcile": typeof questionStudio_reconcile;
  "questionStudio/refill": typeof questionStudio_refill;
  "questionStudio/retry": typeof questionStudio_retry;
  "questionStudio/review": typeof questionStudio_review;
  "questionStudio/revisions": typeof questionStudio_revisions;
  "questionStudio/revisit": typeof questionStudio_revisit;
  "questionStudio/runtime": typeof questionStudio_runtime;
  "questionStudio/saving": typeof questionStudio_saving;
  "questionStudio/schemas": typeof questionStudio_schemas;
  "questionStudio/sectionAuthor": typeof questionStudio_sectionAuthor;
  "questionStudio/sectionPlan": typeof questionStudio_sectionPlan;
  "questionStudio/setReview": typeof questionStudio_setReview;
  "questionStudio/shared": typeof questionStudio_shared;
  "questionStudio/solution": typeof questionStudio_solution;
  "questionStudio/sourceRetrieval": typeof questionStudio_sourceRetrieval;
  "questionStudio/studioPolicy": typeof questionStudio_studioPolicy;
  "questionStudio/text": typeof questionStudio_text;
  "questionStudio/tokenBudget": typeof questionStudio_tokenBudget;
  "questionStudio/tokenEstimate": typeof questionStudio_tokenEstimate;
  "questionStudio/topicMaps": typeof questionStudio_topicMaps;
  "questionStudio/validators": typeof questionStudio_validators;
  "questionStudio/version": typeof questionStudio_version;
  "questionStudio/workers": typeof questionStudio_workers;
  "questionStudio/workflow": typeof questionStudio_workflow;
  "questions/bulk": typeof questions_bulk;
  "questions/coverageTables": typeof questions_coverageTables;
  "questions/decisionIndex": typeof questions_decisionIndex;
  "questions/documentLinks": typeof questions_documentLinks;
  "questions/duplicate": typeof questions_duplicate;
  "questions/options": typeof questions_options;
  "questions/order": typeof questions_order;
  "questions/read": typeof questions_read;
  "questions/search": typeof questions_search;
  "questions/shared": typeof questions_shared;
  "questions/sourceTools": typeof questions_sourceTools;
  "questions/write": typeof questions_write;
  quizDock: typeof quizDock;
  r2Documents: typeof r2Documents;
  "ragKnowledge/indexing": typeof ragKnowledge_indexing;
  "ragKnowledge/management": typeof ragKnowledge_management;
  "ragKnowledge/previews": typeof ragKnowledge_previews;
  "ragKnowledge/shared": typeof ragKnowledge_shared;
  ragKnowledgeInternal: typeof ragKnowledgeInternal;
  school: typeof school;
  semester: typeof semester;
  serviceStatus: typeof serviceStatus;
  stemHighlights: typeof stemHighlights;
  studyOverview: typeof studyOverview;
  studyProgress: typeof studyProgress;
  studyValidators: typeof studyValidators;
  tags: typeof tags;
  "tests/attempts": typeof tests_attempts;
  "tests/builder": typeof tests_builder;
  "tests/results": typeof tests_results;
  "tests/scoring": typeof tests_scoring;
  "tests/shared": typeof tests_shared;
  userProgress: typeof userProgress;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  workflow: import("@convex-dev/workflow/_generated/component.js").ComponentApi<"workflow">;
  studioWorkflow: import("@convex-dev/workflow/_generated/component.js").ComponentApi<"studioWorkflow">;
  agent: import("@convex-dev/agent/_generated/component.js").ComponentApi<"agent">;
  polar: import("@convex-dev/polar/_generated/component.js").ComponentApi<"polar">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  rag: import("@convex-dev/rag/_generated/component.js").ComponentApi<"rag">;
  r2: import("@convex-dev/r2/_generated/component.js").ComponentApi<"r2">;
};
