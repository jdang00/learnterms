# Question Studio v38

**Budget by the number of questions a curator saves.** Two 60-question development runs on the same lecture selections and mixes as v37 cost an estimated $2.35 together. The matching Claude runs cost $16.52. The new runs delivered both mixes and used 86% less model spend. No benchmark questions were saved to the live bank. We don't yet know the cost per human-approved question.

These measurements are from December 13, 2026. The comparison covers the generation workflow, including discarded attempts, duplicate checks, refills and editorial review. Separate model experiments, independent grading, OCR, document storage and human time are excluded from unit prices. See [how to reproduce the comparison](#reproducing-the-comparison) and [release checks](#release-checks).

## What a draft has to earn

The [v37 study](../2026-12-scale/README.md#production-audit-december-12-2026) matched 1,429 records attributed to Justin Dang, Brayden Dyer and Collin Lorenz and compared examples with course material. The [quality rubric](../../../question-template-system/guidance/quality-rubric.md), [template catalog](../../../question-template-system/templates/00-template-index.md) and [writing passes](../../../agent-question-system/README.md) remain the standard. Attribution supplies examples of writing style. Only the selected pages can establish a claim.

- Identify a decision worth remembering and a reasonable wrong answer. A measurement can change a choice. A renamed patient or a different number in the same calculation adds little coverage.
- Hide the choices. The stem should still ask a focused question. Preserve units, population, timing and the strength of the statement. Include plausible parallel alternatives that separate people who know the material from those who can spot a verbal cue.
- **Learn** tests a relationship directly. **Clinical** needs an observation whose removal changes the decision. **Critical thinking** needs two necessary links. For example, infer a hidden intermediate and then use a separate rule to predict the result.
- The explanation should apply the rule, then teach what distinguishes a close alternative or how a calculation could go wrong. Check the last clause as closely as the answer. An absent mention cannot rule out a rival. A heading can qualify all the bullets below it.
- Verify the actual page before relying on a diagram, handwritten annotation, medication, management rule or ambiguous cutoff. An exact quotation can still be a poor source for the proposed inference.

## Same lectures and requested mixes

The first comparison uses the second pair of v38 development runs, after refining the writer. Both versions used the same destination, source revision, page selection and type counts for each lecture. The inventory grew between runs, so this is a comparison of operating results. The [matched offline test](#cheaper-writing-strategies) controls the earlier bank. The final five-item editor and earlier image-only stop were added after this pair. Historical review decisions are left intact.

| Development run                                | Learn / Clinical / Critical | Delivered |  Time | Calls | Assignments | Quotes / cited pages | Unflagged | Grader would keep | Model cost |
| ---------------------------------------------- | --------------------------- | --------: | ----: | ----: | ----------: | -------------------: | --------: | ----------------: | ---------: |
| Arteriolar disease, pp. 2–93, v37              | 38 / 14 / 8                 |        60 | 445 s |   287 |         190 |             108 / 46 |        35 |                31 |     $8.415 |
| Same reading, v38                              | 38 / 14 / 8                 |        60 | 180 s |    84 |          90 |              77 / 46 |        47 |                56 |     $1.042 |
| Cardiovascular and hematologic, pp. 2–107, v37 | 42 / 13 / 5                 |        60 | 442 s |   288 |         183 |             104 / 64 |        32 |                28 |     $8.102 |
| Same reading, v38                              | 42 / 13 / 5                 |        60 | 242 s |   113 |         105 |              83 / 57 |        39 |                50 |     $1.311 |

| Across both lectures                             |         v37 |         v38 |
| ------------------------------------------------ | ----------: | ----------: |
| Generated / requested                            |   120 / 120 |   120 / 120 |
| Total time, separate runs                        |       887 s |       422 s |
| Total calls                                      |         575 |         197 |
| Per delivered draft                              |      13.76¢ |       1.96¢ |
| Per unflagged draft                              |      24.65¢ |       2.74¢ |
| Per draft the grader recommended unchanged       |      28.00¢ |       2.22¢ |
| Unchanged recommendations among unflagged drafts |     42 / 67 |     78 / 86 |
| Median words in stem / option / rationale        | 22 / 3 / 38 | 17 / 3 / 30 |

At that delivery rate, 1,000 drafts would cost about $19.61 versus $137.64. This is a linear projection for similar large batches. Small jobs have higher overhead per draft. Unflagged means the additional checks found no specific reason to slow down. A curator still has to decide whether to use each question.

The 212 old and 160 new excerpts all matched a substring of the indexed page, in scope, with an answer highlight inside a citation on each question. The second v38 lecture covered seven fewer distinct pages than v37. Figure-only slides and multiple decisions on one page make page count a limited proxy for learning coverage.

The v38 runs saw 144 saved questions in class context, including 71 in the destination module. They started with 74 and 134 other drafts respectively. The set checks recorded one blocked repeat per run versus 20 and 31 in v37. A separate Astra comparison of each new question against its six nearest earlier candidates found no identical decisions and 22 partial overlaps. A nearest-neighbor sample can miss paraphrases. The underlying index and prompt windows are bounded.

## Reading the quality result

The evaluator was GPT-6.3 Astra at medium effort. It received mixed groups of five, the proposed key, shuffled choices and only the cited excerpts. It did not see version, author, editor outcome or cost. The independent solver in the product sees neither key nor explanation. Both evaluator and generators are from OpenAI, and their mistakes can be correlated.

The [audit](../../../../scripts/ai-eval/studio-audit.ts) scores support, type fit, distractors, teaching, precision and value from zero to two. An unchanged recommendation requires an explicit keep with no failure, at least 10/12, no zero and full marks for support, precision and type. For each lecture, 20 controls were mixed in. The grader withheld all 16 planted defects in each set, including switched keys, removed evidence, fabricated numbers and vacuous explanations. It recommended only two of four intact controls each time. Treat these as stringent model estimates. Neither scores nor citation matches establish human acceptance, clinical truth or student performance.

Of the eight concerns among 86 unflagged v38 drafts, two involved equivalent descriptions or overlapping urgency, two were recall dressed as clinical application, one gave the key away by length, one relied on an unpaired annotation and two had low teaching value. The final editorial experiment below targeted these failure modes. Record future curator saves, edits, skips and reasons by type and course, including a random review of unflagged work.

## Cheaper writing strategies

The small pilot used the same five selections on normal-tension glaucoma, saccades, lids and lashes, pediatric acuity and GP lenses. Each asked for three Learn, two Clinical and one Critical thinking question. Across 11 configurations 329 of 330 assignments produced a draft. In this screening test a Sol medium grader saw shuffled drafts without the configuration. It favored Sol medium in whole sections, 25/30. Luna at low and medium effort scored 8 and 10. Terra with no, low or medium effort scored 14, 14 and 16. A Luna plan before Terra medium reached 17. Splitting Terra medium into two groups of three reached 21. Sol low reached 19/29 or 21/30 split. A Luna plan before Sol medium scored 24. A same-family grader is one reason these results informed a shortlist rather than the final decision.

A separate Astra comparison asked the writer to commit to the answer and the nearest rival before writing the stem. That helped Sol low reach 22/30 from 15/29. Sol medium scored 23/30 with that structure and 25/30 with the regular section approach. This motivated a test of whole-run cost.

For review, a blind Terra low solver agreed on all 63 preliminary positive cases in a set of 87, versus 59 for Luna low. Separate teaching checks had different weaknesses. Sol low kept 52 of the 63 positives and let 14 of the 24 weaker items through. Terra medium kept 56 and let 11 through, but took about four times as long. The final editor and exact source checks are still needed.

Using the same cardiovascular reading and a snapshot of 144 saved and 14 pending questions, a first-wave trial delivered 58/60 at $0.74 with Sol medium, 45/60 at $0.48 with Sol low and 41/60 at $0.60 with a split, preplanned route. The grader recommended 49, 39 and 29 respectively. We then ran the full offline planning, replenishment and review loop on the same bank.

| Full offline replay                                 | Assignments | Rounds | Calls |  Time | Delivered | Grader keep |   Cost |
| --------------------------------------------------- | ----------: | -----: | ----: | ----: | --------: | ----------: | -----: |
| Sol medium, common reading                          |          92 |      2 |    88 | 152 s |        60 |          56 | $1.069 |
| Sol low, answer and rival first, wider initial pass |         138 |      5 |   146 | 181 s |        60 |          55 | $1.206 |

The cheaper writer needed more paid attempts to recover the requested mix. These simulations used a local deterministic coordinator, no competing writes, the production authoring and checking functions, and real model responses. They measure route choices, not deployed latency. The first pair of full Convex pilots also delivered 120/120 for $2.29. Their separate Astra read recommended 101/120 unchanged.

### Out-of-sample course readings

A separate offline exercise used different readings from the five course areas. It asked for 12 Learn, six Clinical and two Critical thinking items per reading. The inventory was empty. This checks transfer to other readings, while the Convex tests exercise existing and pending coverage.

| Reading                                             | Delivered | Unflagged | Grader keep | Model cost |
| --------------------------------------------------- | --------: | --------: | ----------: | ---------: |
| Glaucoma, primary open-angle glaucoma               |        20 |        19 |          16 |     $0.364 |
| Vision Science III, vergence                        |        20 |        16 |          19 |     $0.329 |
| Anterior segment, conjunctiva, sclera and episclera |        20 |        15 |          17 |     $0.354 |
| Pediatrics, cycloplegic refraction                  |        20 |        13 |          20 |     $0.431 |
| Contact lenses, GP design and fitting               |        20 |        12 |          16 |     $0.379 |

All 173 passages and the highlights matched the inputs. Astra recommended 88/100 unchanged, including 70/75 unflagged. The grader withheld all 16 corrupted controls and kept three of the four intact controls. Inferred mechanisms, missing qualifiers, question type and cues remained concerns. These counts precede the last editor revision.

### Selecting the editor

Eight follow-up variants replayed the same 340 generated questions and 20 controls. The study varied model, effort, key visibility, the response format, checking the riskiest clause against a passage and a separate facts-only reader. Decisions below include current mechanical warnings. The cost column is the **editor only** over all 360 inputs, before optional suggestion checks. The same 340 questions helped refine the prompt, so these are development results.

| Variant                                               | Unflagged of 340 | Disagreed with grader among unflagged | Ambiguous or unsupported misses | Editor cost |
| ----------------------------------------------------- | ---------------: | ------------------------------------: | ------------------------------: | ----------: |
| Earlier run-time editors                              |              252 |                                    23 |                               5 |      varies |
| Critical reading, Terra low                           |              248 |                                    21 |                               7 |      $0.409 |
| Critical reading, Sol low                             |              203 |                                    12 |                               5 |      $0.815 |
| Name the deciding fact, Sol low                       |              245 |                                    15 |                               5 |      $0.676 |
| **Name the deciding fact, Sol medium**                |          **252** |                                **16** |                           **2** |  **$1.009** |
| Also require a quote for the riskiest phrase, Sol low |              202 |                                     9 |                               2 |      $0.863 |

The selected reader preserved the unflagged count, missed fewer substantive concerns and caught both equivalent-answer problems identified in the 120-question comparison. It processes five questions at once and records a single most important issue for each. A missing or duplicate evaluation prevents a complete pass. A separate facts-only reader combined with this reader would leave 200 unflagged and one ambiguity or source miss, with more false alarms and an extra paid call per group. All the editors can miss unsupported premises. Curators should inspect the highlighted text and surrounding passage.

## What changed under the same setup

| Step                  | v37                                                             | v38                                                                                                                                                                                                    |
| --------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Planning              | Claude planning, comparisons and reasoning paths before writing | Start with text-weighted readings. Use Luna low for specific gaps and competing assignments when needed.                                                                                               |
| Writing               | Claude Opus on shorter groups of a single type                  | Sol medium writes up to five decisions together. Mix types only on identical allowed readings. Each assignment retains its own page and citation bounds.                                               |
| Checking              | Staged solver, source and explanation checks                    | Terra low solves shuffled choices without the key or rationale while Sol low tests teaching, type and evidence. One supported choice must match the key, with a literal highlight.                     |
| Recovery              | Larger initial allocations and more single-type attempts        | Aim initially for 1.3× Learn, 1.5× Clinical and 2× Critical thinking, limited by actual text. Recalculate from the yield of each type. Revisit underused pages for shortfalls, never substitute types. |
| Across the set        | Claude decision comparison and a four-item editorial pass       | Terra low compares the set against its closest earlier decisions. Sol medium independently examines groups of five. A replacement explanation needs a fresh verification against the same evidence.    |
| 60-question allowance | $10.05                                                          | $2.87                                                                                                                                                                                                  |

The [Convex workflow](../../../../src/convex/questionStudio/workflow.ts) journals work away from document ingestion. Existing v37 jobs keep their route. Each new job records the generation version. The [server policy](../../../../src/convex/questionStudio/studioPolicy.ts) chooses the provider and effort, irrespective of text from the user or slides. API model IDs live in [aiModels.ts](../../../../src/convex/aiModels.ts). No automatic escalation, model-directed tool use or paid fallback to Claude occurs in the v38 generation path.

The [inventory](../../../../src/convex/questionStudio/inventory.ts) includes saved questions, private drafts, pending alternatives and ongoing reservations. The [course index](../../../../src/convex/questionStudio/courseCoverage.ts) covers uncited questions too. Checks are scoped to the destination and its class. Only known citations count toward page coverage. Ranking limits the comparison prompt to 96 earlier decisions. Mechanical checks, the pre-publication preview and the final write recheck the bounded inventory. A matching answer alone is insufficient for a hard block. See [the limits](../2026-12-scale/README.md#how-the-pipeline-works). No detection rate for the entire course bank is claimed.

Generation stops at six rounds, `ceil(3.6 × requested) + 5` assignments, `min(720, 150 + 9.5 × requested)` seconds or the spend allowance, whichever limits the job. The allowance is `$0.29 + $0.043 × requested`, rounded to cents. The launch quote pins the expected version and allowance. Input estimates include the schema and a margin. The backend reserves space for cache writes and maximum output before each request and settles using reported usage, including failed parses. Unknown outcomes retain a reservation and appear as partial costs. The limit is an application estimate, not an organization-wide billing cap. See [standard model rates](https://developers.openai.com/api/docs/pricing), [prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching) and [structured responses](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat).

## Concurrent runs and release tests

The older [production history](../2026-12-scale/README.md) returned 103 of 185 requested questions across 18 jobs. Only one of those jobs used Claude. The paired Claude and OpenAI runs above give a more useful comparison.

- Two overlapping selections in the same reading, one by page and one by topic, started with 194 drafts already open. Each delivered 6 Learn, 3 Clinical and 1 Critical thinking question in two rounds. Together they cost $0.591, used 68 calls, withheld four repeats and returned 42 verified passages. Neither final set had a high-risk match to the other. The independent nearest-six audit flagged six partial overlaps.
- A five-question request restricted to a slide with a heading and an image placeholder initially cost $0.006 and stopped empty after 15 seconds. With the text check moved earlier, the same request stopped in about two seconds with no model calls. These are intentional shortfalls. Read the image and add text before attempting questions about it.
- On two different decks, both runs originally planned around the other run's assignments, even when the readings had no pages in common. Now only overlapping pages of the same document trigger this extra planning. Class and module comparisons still apply across documents.

### Two full batches launched together

These runs used the final five-item editor and the original two mixes. Each started with 144 saved questions and 194 earlier drafts in scope. They started 0.6 seconds apart and finished within 294 seconds. The timing includes retries, checks and the wait for the slower batch.

| Reading                        | Delivered | Attempts | Rounds | Calls | Repeats withheld | Excerpts / pages | Unflagged at delivery | Grader keep |   Cost |
| ------------------------------ | --------: | -------: | -----: | ----: | ---------------: | ---------------: | --------------------: | ----------: | -----: |
| Arteriolar disease             |        60 |      127 |      3 |   117 |               13 |         102 / 59 |                    39 |          49 | $1.418 |
| Cardiovascular and hematologic |        60 |      153 |      2 |   191 |               20 |          94 / 60 |                    37 |          48 | $1.785 |

All 196 excerpts matched. At $3.20 for 120 drafts the projected cost was $26.69 per thousand. Astra recommended 97/120 unchanged, including 67/76 unflagged, and caught all 16 defective controls while keeping three of four intact controls. Nine unflagged questions still raised concerns, including unsupported contrasts, cues and ambiguity. More crowded banks cost more and can yield weaker questions. Stop when the marginal teaching value falls.

The nearest-six audit found 34 partial overlaps and one likely repeated decision across the two readings. The two stems used different conditions to ask about the same complication. The comparison now flags a normalized common answer with two distinctive terms shared by both stems and their explanations. A replay over 122,200 candidate pairs found six additional possible matches involving five drafts, including the missed one. This is an advisory and the replay includes the case used to develop it.

A separate shortcut check caught two questions in 600 drafts where combining the most frequent terms across all options identified the key. Counts above describe the warnings at delivery. Current warnings can increase when the checks improve or another curator opens a run. On reopening, Studio refreshes possible matches, preserves old flags, and withholds bulk selection while the check is incomplete. Publication checks again against the current inventory and the other selected drafts in the same transaction.

### Two different course readings

A further pair started with 314 other drafts and requested 10 Learn, 6 Clinical and 4 Critical thinking questions each. Both began with six writing sections. Prism reached 20/20 in 187 seconds for $0.508 and cranial nerves reached 20/20 in 86 seconds for $0.385. There were 76 citations and 69 calls. Astra recommended 15/20 and 20/20, respectively, and caught all 16 seeded errors while keeping two intact controls.

Three calculations depended on translating a table code to a named clinical finding without quoting the definition. Correct arithmetic alone does not support that translation. The writer and readers now require evidence for the translation. A mechanical warning also identifies a named ocular deviation when the cited notation lacks that direction. On replay it surfaced those three concerns and one other item the grader accepted. Unflagged counts changed from 32 to 28 of 40, with 27 of the 28 recommended unchanged. That is an in-sample check.

### Avoiding one-time cache writes

Across the first 2,926 billable requests, usage showed 6,674,335 cache-write tokens and just 8,967 cache-read tokens. Most prompts changed on every call. Three live reader trials and a small request on each model confirmed that an explicit cache boundary after the shared developer instructions works with strict JSON responses. Subsequent requests use [explicit 30-minute caching](https://developers.openai.com/api/docs/guides/prompt-caching) so the changing passages, drafts and proposed answers are beyond the boundary. The estimate still reserves for an unexpected write. No savings depend on a cache hit.

With 314 other drafts, we launched another 20-question prism job and a third open 60-question arteriolar job. The 262 calls reported 641,783 inputs and zero cache writes. Both reached the attempt limit with shortfalls. Prism delivered 18/20 in 284 seconds for $0.676, and arteriolar disease delivered 51/60 in 337 seconds for $1.821. All 108 excerpts matched. Astra recommended 56/69 unchanged, including 39/42 unflagged. It identified all 16 planted errors and accepted two intact controls. The runs included additional safeguards for measurement notation and involved fresh stochastic outputs, so we cannot isolate the cache effect from the total job cost.

The previous recovery logic specifically favored uncited pages. Worker reports showed wasted assignments on article titles, credits, photographs, course logistics and unanswered prompts. A dense, previously cited page may still have an important unused relationship. [The revised planner](../../../../src/convex/questionStudio/refill.ts) discounts word pairs already present in earlier questions and ranks sections using text, citations, current assignments and earlier attempts. It recombines adjacent readings on a shortfall. It keeps each question within its permitted pages. Ranking only selects where to read. The original passage still has to support every question.

### Repeat after changing the recovery pass

Both requests kept the same source versions, count mix, model policy, explicit cache boundary and cost limits. We closed the two preceding test runs, which had no edits or saved items, to restore the earlier 314 open drafts. These are single repeats with fresh model outputs. The differences include sampling variation.

| Selection                    | Earlier count | Revised count | Earlier cost | Revised cost | Earlier time | Revised time | Revised attempts | Revised calls |
| ---------------------------- | ------------: | ------------: | -----------: | -----------: | -----------: | -----------: | ---------------: | ------------: |
| Prism, pp. 2–42              |         18/20 |         20/20 |       $0.676 |       $0.500 |        284 s |        194 s |               47 |            48 |
| Arteriolar disease, pp. 2–93 |         51/60 |         57/60 |       $1.821 |       $2.086 |        337 s |        441 s |              195 |           192 |
| Both                         |         69/80 |         77/80 |       $2.497 |       $2.586 |              |              |              242 |           240 |

The revised job pair covered eight more slots for about nine cents more in total. The cost per returned draft fell from 3.62¢ to 3.36¢. Prism finished two rounds in, and the much more crowded arteriolar set used all six rounds. It delivered 38 Learn, 11 Clinical and 8 Critical thinking. It withheld 50 repeats. The automated stop left the three missing Clinical questions visible to the curator. Across the two runs, all 119 cited excerpts matched, every draft received a final read, 49 were unflagged at delivery, and 571,907 input tokens incurred zero cache writes.

The grader recommended 65 of 77 unchanged, including 45 of 49 unflagged. It caught all 16 seeded defects and recommended three of four intact controls. The prism set had one unsupported conclusion. On arteriolar disease, it recommended 36/38 Learn, 6/11 Clinical and 8/8 Critical thinking. **Review Clinical separately.** The combined result hides weaknesses in this type, including an unnecessary case and a clue that gave away the answer.

We then used **Plan missing questions** in a signed-in browser. This requested three Clinical questions in a separate run with the same pages, leaving the 57 in place. Of five attempts, the workflow withheld three repeats and one other item. It returned one question for $0.108 in 58 seconds. A fresh source read verified its citation. Astra accepted it but marked a partial overlap with a more involved decision. The combined yield reached 58/60 for $2.19. The next plan offered the remaining two. The client disabled launch while the module had eight open runs. Repeating a narrow request indefinitely is a poor use of budget.

Across the revised 77, nearest-six checks found 23 partial overlaps and one likely repeat. The latter compared the same change in opposite directions. It was already flagged for a wording cue. [The additional comparison](../../../../src/convex/questionStudio/duplicates.ts) now surfaces the earlier draft beside it. This requires a shared cited page of the same document, three shared stem terms and four pairs of substantive words in the explanations after removing phrases from each stem. Replaying 211,497 pairs found 18 additional review candidates, including that pair and the partial match in the follow-up. This is an in-sample warning check. It can miss paraphrases or surface related but distinct decisions. It cannot by itself reject a question.

Two other misses involved bare numeric choices and a rationale that imported measurements without showing the case. The writer now specifies the unit and introduces examples explicitly. [Local warnings](../../../../src/convex/questionStudio/checks.ts) caught both in replay. They do not verify the mathematics or infer a missing source. These checks and the additional comparisons came after the counts above.

### Final test on a different reading

We ran the finished workflow on cranial nerves, pages 2–75, with 314 other drafts in the development module and class inventory. The lecture had been used in a smaller trial, whose drafts were closed before this run. This test gives an end-to-end cost after the last changes, with no matching Claude control.

| Requested                                   | Delivered |  Time | Calls | Attempts | Withheld repeats | Verified excerpts | Cited pages | Estimated cost |
| ------------------------------------------- | --------: | ----: | ----: | -------: | ---------------: | ----------------: | ----------: | -------------: |
| 25 Learn, 15 Clinical, 10 Critical thinking |     50/50 | 162 s |    79 |       91 |                5 |             84/84 |          45 |         $0.942 |

After the first round there were 42 drafts. The second filled the remaining eight. The editor examined all 50. The reread verified all 50 highlights and 84 quotations in the selected original pages. There were no internal high-risk matches, and a separate comparison with the six nearest earlier items per question identified ten partial overlaps and no identical decision.

The grader recommended 45/50 unchanged (23/25 Learn, 13/15 Clinical and 9/10 Critical thinking). It withheld all 16 seeded defects and accepted two of four intact controls. Of 34 unflagged drafts, 31 received unchanged recommendations. Three of the five concerns overall involved reasoning depth, including a clinical stem where the observation restated the task. The other two involved explanation quality. A curator should still check whether every observation is necessary and each explanation follows from its excerpts.

The cost per draft was 1.88¢ and the estimate per unchanged recommendation was 2.09¢. The interface reported 2.8¢ per selection after selecting the 34 unflagged drafts. This divides the sunk cost of generation by the current selection. Saving those drafts would incur no additional generation fee.

### Experiment spend

The local ledger counted **3,604 requests** across pilots, failed attempts, development generation, independent grading, policy selection and duplicate audits. It recorded 8,489,452 input and 2,462,198 output tokens. The conservative standard-rate estimate was **$48.89** for the entire v38 experiment. It includes 6,674,335 cache-write tokens priced at a premium and 8,967 cache-read tokens. Posted project charges were lower during testing. Provider posting and credit adjustments can lag, so use the project dashboard for billing. There were no Claude generation calls in this experiment.

The final 50-question job was 79 of those calls, with 193,998 input tokens and zero cache writes. Neither the additional grader nor the six-neighbor research audit runs by default in Studio.

## Reproducing the comparison

Use a personal development deployment. Set `STUDIO_EVAL_SUBJECT` to an authorized development curator's Clerk subject. Set the shell variables for the module, source and job IDs from that same deployment. Source pages and topic positions begin at one. The three counts are Learn, Clinical and Critical thinking in order.

```sh
bun scripts/ai-eval/studio-scale.ts --module "$MODULE" --document "$DOCUMENT" --pages 2-107 --counts 42,13,5
bun scripts/ai-eval/studio-scale.ts --module "$MODULE" --document "$DOCUMENT" --pages 2-107 --counts 42,13,5 --run --budget 2.87
bun scripts/ai-eval/studio-scale.ts --resume "$JOB" --compare "$OTHER"
bun scripts/ai-eval/studio-compare.ts --before "$BEFORE" --after "$AFTER"
```

The first command prints the estimate. Only the second command starts paid generation. Replace `--pages` with `--topics` for a saved topic map. The third verifies a completed job against its versioned source and checks for collisions with another ready job in the module. A shortfall, incomplete review, unsupported provenance, high duplicate risk, missing usage or budget overrun causes a failing exit. The last command compares unedited batches with the same source revision, scope, destination, focus and mix. To add blinded model grading, supply `OPENAI_API_KEY` locally and append `--run --budget 2` to the comparison. The grading allowance is separate from the run cost. A budget stop yields no partial quality score. The CLI omits the private controls used for calibration.

Before a comparison, record saved and pending counts and the code revision. Pending drafts are real exclusions. Launches on the same document can change one another's coverage. Preserve the original runs for review and use fixed inventory snapshots when isolating changes to the writer. Keep extracted passages, student or curator details, full question text, raw API responses and credentials out of version control.

## Release checks

- Development uses a separate Studio workflow. Browser checks covered launch, reload, deep links, selection persistence, a shortfall, source highlights, raw text, the comparison with another open run, and a cancelled publication preview. The preview blocked the flagged selection until acknowledgment. The six showcase phases cover desktop and phone layouts. Convex tests exercise saving, concurrent edits, retries, access boundaries, old versions and incomplete reads.
- The development and production configurations both list `OPENAI_API_KEY`. A name check cannot establish project funding, permissions or model access. Retain the Anthropic key for earlier workflows. Check provider balances separately from local estimates. A Studio limit applies to a single generation run. Other AI actions, external evaluations and parallel runs have their own costs.
- Follow the [v37 release checklist](../2026-12-scale/README.md#release-checklist) when promoting the branch. Deploy the compatible backend before the UI. Allow active jobs to drain before changing workflow order. Old jobs retain their version and provider. An old client sending a stale quote cannot start a job at a different quoted price. Keep the backward-compatible schema while v38 jobs exist.
- The historical manual citation and class decision indexes were populated in development. Production still needs the two paged backfills after the compatible backend is released. Check the target and cursor, reconcile count and cost on a small real selection, and compare sampled items with the instructor's actual pages. Review every substantive flag and a random sample from every question type before using the drafts with learners. Watch cost per saved question, missing counts by type, explanations needing edits, overlap decisions and rejections. Open drafts are private. No automatic publication is part of this workflow.
