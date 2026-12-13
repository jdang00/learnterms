# Question Studio at course scale

**Use the delivered count to plan review and the saved count to measure output.** The final 60-question development run reached the requested mix in 7 minutes 22 seconds for an estimated $8.10. All 104 excerpts matched the selected text. The editor flagged 19 drafts and later local checks added nine. That left 32 for expedited review. No questions were published or saved to a live bank in the evaluation.

For the operating steps, see [Running a review](#running-a-review). For the tradeoffs, see [experiments](#experiments-with-course-excerpts), [development runs](#development-runs-with-real-indexed-text), [what did not work](#what-did-not-work) and [cost and failure boundaries](#cost-and-failure-boundaries).

## What to imitate

A question earns its place when it catches a particular plausible mistake. Write down the decision the learner will have to make and the fact that changes it. Two stems that exercise the same decision with different names or numbers buy little extra coverage. Two decisions using the same slide can both earn a place.

I used the [project rubric](../../../question-template-system/guidance/quality-rubric.md), [template catalog](../../../question-template-system/templates/00-template-index.md), [writing passes](../../../agent-question-system/README.md) and [prior evaluations](../2026-10-28-claude/README.md). The [NBME tutorial](https://www2.nbme.org/nbme/IWTutorial/eIWW_3/index.html) gives a useful stem test. Hide all options and predict an answer. The [NBEO ABS outline](https://optometry.org/exams/part-i-abs/) separates content coverage from item format. Studio targets single best answers here. [Ryan et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC7550480/) studied transfer in 64 medical students. Both explanatory feedback conditions improved on right/wrong feedback. This supports teaching a decision rule without treating extra length as a quality signal.

## Production audit, December 12, 2026

Read-only, across 61 live modules for OPT5273, 5153, 6023, 5215, 5253 and 5233. Bounded module queries (200 rows per module, largest recorded module count 116). Selected undeleted rows with aiGenerated false, absent generation metadata and the exact creator names Justin Dang, Brayden Dyer and Collin Lorenz. These attribution signals cannot establish authorship or correctness. Of 1,429 matches in 50 modules (363, 922, 144 by author respectively), 1,417 were published. No match had a structured page citation. CL I contributed no qualifying published MCQs. Do not attribute other curators' work to these three.

| Published MCQ subset | All | Single key | Median stem words | Median option words | With rationale | Median nonempty rationale words |
|---|---:|---:|---:|---:|---:|---:|
| Anterior segment |300|210|28|2|280|41|
| Glaucoma |211|158|15|2|203|35|
| Vision Science III |274|211|16|2|258|39|
| Contact Lenses II |112|69|13|2|105|42|
| Pediatrics |210|165|17|2|206|57|
| Combined |1107|813|17|2|1052|43|
| Single key only |813|813|18|2|769|39|

Counts use whitespace after stripping HTML, with the upper middle value for even lists. Of the 813, 354 have four options and 260 have five. Only 53 contain NOT, EXCEPT or LEAST. The 294 multi-key items illustrate other teaching patterns. They cannot be silently converted into a single-key item. The observed distributions are descriptive. No learner performance or flag data was used to infer correctness.

### Repeated coverage across modules

I compared the 1,107 published multiple-choice questions in 112,106 unordered pairs within a class and across different modules. The conservative class-wide check returned one likely repeat and two possible overlaps. Inspection found two Pediatrics questions testing the same convergence age with closely matching explanations. The VS3 pair asked about different eye movements, and the Anterior Segment pair used a similar name for different tasks. A shared answer alone is weak evidence. Keep those uncertain pairs visible for review. This exercise checks the returned pairs and cannot estimate how many other repeats went undetected.

When I used each member of those pairs in turn to search the rest of its class, the other member was always among the top three results. I then mixed each search with 30 unrelated development questions. Both directions of the Pediatrics repeat still ranked first. Both weaker pairs were inside the 96 questions sent to set review, though the weaker Vision Science III match dropped as low as 54th. Shorter lists used earlier in drafting can miss such matches.

### How a slide becomes a question

I retrieved 1,515 text chunks from 28 ClinicHub decks and extracted four local Ocular Disease II chapter PDFs. These are targeted manual matches by subject and wording. They do not establish which slide an author actually used. The page numbers below refer to **printed headings**. ClinicHub's chunk page metadata sometimes differs, e.g. GP Problem Solving printed page 5 is stored as 4. LearnTerms must use its own extraction and page IDs. Never import these inferred links as citations.

| Author and module | Material checked | What carries over into generation |
|---|---|---|
| Dyer, Glaucoma ch. 7 | Chapter 7-2 NTG, pp. 8, 21–22 | The calculation changes the worked example's inputs. Ask which pressure matters, preserve units and explain the operation. A scenario about timing and perfusion can test a separate causal relationship. Repeating the arithmetic with a second set of numbers cannot. |
| Dyer, VS III Saccades | 11 Saccades, pp. 15, 23–24 | A short comparison among movement types can teach the experimental condition that separates them. Reversing the label and clue alone repeats the same fact. |
| Lorenz, GP Lens Problem Solving | Corneal GP Lens Problem Solving, pp. 3–5, 24 | The on-eye and off-eye observations together resolve a confusion. Preserve that pair. The white-nodule case is a useful style model, but the text on p. 24 labels photographs and does not establish the whole differential. Abstain with only that text. |
| Dang, Visual Acuity and History | Visual Acuity pp. 27, 29, 32 and History pp. 60–61 | Convert a success fraction into a decision against an explicit criterion. Explain the boundary. Check whether the selected text actually gives the next action for this instrument. Keep the exact patient qualifiers in any safety question. |
| Dyer, Lids and Lashes | Part 1 slides 30, 32, 36, 43, 47, 49 | Use alternatives that really are measurements for the same problem. A measurement list by itself cannot establish which test is superior. Never promote a handwritten inference to a sourced fact. |

### Curator acceptance test

1. Name the reusable decision, its closest plausible mistake and why it matters. Reject trivia, list positioning, faculty asides and duplicated rules.
2. Hide the answers. The task must still be specific, with units, time, population and pertinent negatives where needed. Hide the decisive finding in a clinical question and the answer should change or become uncertain. Critical thinking requires two independently necessary relationships.
3. Independently solve using the cited text. Require exactly one defensible option. Check numbers, signs, laterality, comparison direction and qualifiers. Silence about an option cannot refute it. Image captions cannot support unseen findings.
4. Inspect all options for similar purpose, level, grammar and length. Remove answer cues, nested intervals and implausible filler. At least one alternative should win if one fact changes.
5. Read the explanation after shuffling. State the rule, apply the decisive clue, explain what would make the closest alternative fit, and account for remaining choices concisely. Every factual assertion needs support, including claims about wrong options. Review management and safety content manually before release.
6. Score the six rubric dimensions separately. A polished item with an unsupported claim fails regardless of score. Track curator edits, explicit saves, time and cost per saved question separately from model acceptance.

## Reliability baseline

All 18 recorded production runs across several model generations requested 185 and returned 103 candidates. Six reached the count, nine were partial and three failed. Only one was a Claude run, so this is not an estimate of current Claude performance. Its event log showed 8/10 in 23.5 s. A classification question and a second defensible answer were withheld before final review, which then reported zero rejections. No worker failed. Repairing the count requires more distinct objectives and honest accounting at each stage.

## Experiments with course excerpts

I used five short sections on saccades, GP lens troubleshooting, pediatric visual acuity, lids and lashes, and normal tension glaucoma. Each requested three Learn, two Clinical and one Critical Thinking item. The first comparison measured a **single pass** with an empty bank, no refills and no retrieved exemplars. Each run saw its own assigned source material. The code changed between experiments. No model was randomized.

| Approach | Initial screening passes out of 30 | Kept without edits by a separate reviewer |
|---|---:|---:|
| Preassigned objectives, Opus | 14 | 6/14 |
| One Opus author reads a section and makes the whole quiz | 18 | 9/18 |
| One Sonnet author reads a section and makes the whole quiz | 13 | — |
| One Opus author writes the whole quiz from proposed contrasts | 13 | — |
| Plan from competing answers separately by type, then use small Opus batches | 17 | 11/17 |

The whole-section Opus calls including initial review cost about $0.43 across all five excerpts. Sonnet was cheaper at $0.15. A ten-at-once Haiku experiment exhausted the output allowance four times in five and the remaining response conflicted with a three-item schema. These results are specific to the tested settings. An early clinical wording check also incorrectly rejected valid cases. The final implementation accepts a literal, reviewer-identified clinical observation alongside the patient context, and directs each author to at most three related assignments.

A separate high-effort Sonnet review of the 49 initial passes across the three assessed arms agreed on every key, but flagged 20 items for source completeness and would have kept only 26 unchanged. This reviewer saw rationales alongside the options, without answer indices or author identity. It is an imperfect proxy for an editor. Repeating this screen with the same model family cannot establish clinical validity.

### Why two explanations

A second writer received a shuffled version of the question with cited passages, without the author's key, planned answer, rationale or examples. Three of 49 attempts failed to confirm a unique key. In the other 46, an Opus comparison with randomized explanation order judged 29 original and 37 second explanations grounded. It found 28 original and 34 second explanations both grounded and instructive. It preferred the original in 16 pairs, the second in 21, tied four and rejected both in five. This justified keeping both options for an editor, with permission to reject both. An editor's new explanation goes to a separate proof check.

I also tested nine deliberately chosen, four-option curator items with passages I could match by hand across the five subject areas. The independent reader verified nine of nine keys on the matching passages and zero of nine when the evidence was replaced with the question itself. An earlier numeric-index version returned the right text with the wrong index once. The reader now receives explicit labels with each shuffled option. This challenge checks a narrow failure mode on a small, selected sample.

### What counts as a teaching explanation

A learner should see a reusable rule and how a finding changes the answer. For a measurement, include the operation, sign and units. For a differential, give the positive association for the closest alternative when documented. An unmentioned indication cannot support a contraindication. If a source says to consider a diagnosis it cannot by itself establish the most likely diagnosis. The [AAPM&R item guide](https://www.aapmr.org/docs/default-source/about-aapm-r/councils-and-groups/mcq_writing_guidelines_2018.pdf#page=1) and the [educator's blueprint](https://onlinelibrary.wiley.com/doi/full/10.1002/aet2.10836) reinforce homogeneous options, plausible errors and avoiding answer cues.

## Development runs with real indexed text

Every row below used the development deployment, with a module containing 71 questions. Some earlier trials were still open when the next one ran. Development jobs never inserted or published bank questions. These trials informed successive revisions. The run counts are for **machine-screened drafts available for review**. Across 22 jobs Studio delivered 614 of 674 requested drafts, with 1,050 excerpts. Seven jobs reached their exact target. The sum of their generation estimates was $70.42. This excludes separate model comparisons, editorial experiments, retrieval and ingestion. The aggregate includes early builds, deliberate exhaustion tests and simultaneous attempts on the same material. It cannot estimate the current system’s fill rate on new classes.

| Trial and material | Delivered | Seconds | Estimated Claude cost | What changed or became visible |
|---|---:|---:|---:|---|
| Cardiovascular excerpt | 7/10 | 104 | $0.40 | First live workflow |
| Arteriolar diseases | 29/30 | 241 | $1.51 | Seven pending drafts in the inventory. A cross-type repeat prompted set review. |
| Cranial nerves | 25/30 | 206 | $1.05 | Whole-set comparison and targeted repairs |
| Same material with those 25 open | 3/5 | 137 | $0.35 | Combined 28/30. Separate jobs preserve the earlier selection. |
| Arteriolar diseases, 92 pages | 53/60 | 448 | $3.42 | 33 Learn, 13 Clinical and seven Critical Thinking |
| HEENT | 13/15 | 237 | $1.22 | All 25 quotations matched the text. |
| Cranial nerves, Clinical only | 2/2 | 103 | $0.16 | A second case sample for review |
| Arteriolar diseases with stricter support | 46/60 | 505 | $5.04 | 31 repeats blocked, 76 exact quotations, 40 pages. Capacity waits lost three workers. |
| Same material with 60 open drafts, including those 46 | 10/14 | 202 | $2.50 | 18 repeats blocked, 12 exact quotations. 56/60 combined. |
| Arteriolar diseases, 92 pages | 59/60 | 539 | $6.51 | 38 Learn, 14 Clinical and seven of eight Critical Thinking. 100 exact quotations on 46 pages. |
| Cardiovascular, 42 of 46 saved topics | 54/60 | 367 | $5.67 | 36 Learn and 15 Clinical filled. Three of nine Critical Thinking. All 87 quotations fit the type-specific pages. |
| Same topics, aiming for six more Critical Thinking | 0/6 | 189 | $1.33 | 54 earlier drafts in progress. Nine repeats blocked. Stopped at the budget guard with no more acceptable items. |
| Cardiovascular, pp. 2–107 | 58/60 | 439 | $7.06 | 41 of 42 Learn, 13 Clinical, four of five Critical Thinking. 89 quotations, 57 pages. |
| Arteriolar diseases, pp. 2–93 | 60/60 | 413 | $7.17 | 38 Learn, 14 Clinical, eight Critical Thinking. 162 assignments in five rounds. 18 repeats blocked. 101 exact quotations, 60 key passages and 49 pages. |
| Cardiovascular, 42 saved topics | 30/30 | 318 | $4.52 | 19 Learn, eight Clinical and three Critical Thinking. 93 assignments, four rounds, 15 repeats blocked. 48 exact quotations, 30 key passages and 34 pages. Seven editorial flags, two independently checked suggestions. |
| Prescribing Prism, simultaneous pair, pp. 1–42 | 10/10 and 6/10 | 206 and 212 | $2.34 total | 29 exact quotations across both runs. 22 repeat decisions blocked. No high or medium cross-run lexical matches after screening. |
| Prescribing Prism, repeat after reserving ideas earlier | 8/10 and 9/10 | 207 and 209 | $2.24 total | 30 exact quotations. 23 repeats blocked. Again no medium or high cross-run matches. Four flags, three suggested explanations. |
| Arteriolar diseases, second run on pp. 2–93 | 60/60 | 445 | $8.41 | 38 Learn, 14 Clinical and eight Critical Thinking. 190 assignments over five rounds. 20 repeats blocked. 108 exact quotations, 60 key passages, 46 pages. 18 flags, one suggested explanation. 41 eligible for bulk selection at the time, 35 with the final checks. |
| Cardiovascular, 42 saved topics with revisions | 12/12 | 155 | $1.41 | Seven Learn, four Clinical, one Critical Thinking. 23 assignments over two rounds. One repeat blocked. 19 exact quotations, 12 key passages, 17 pages. Four flags. Two revisions included new options. |
| Cardiovascular, repeat pp. 2–107 | 60/60 | 442 | $8.10 | 42 Learn, 13 Clinical, five Critical Thinking. 183 assignments in six rounds. 31 repeats blocked. 104 exact excerpts, 60 key passages, 64 pages. 19 editorial flags and five checked revision suggestions. |

These are individual observations with changing code, source difficulty, mix and competing work. Counts inside a run can fall when the comparison step finds a repeated decision. Matching a quote proves text fidelity. A separate check must establish that the conclusion follows. The lexical check across the two prism jobs cannot rule out every paraphrase. Inspection found three uses of one prism rule with different tasks (identify the method, state its goal, and calculate a prescription). This is a useful distinction to check with a course instructor before keeping all three.

## Independent read of the drafts

For these development audits a separate high-effort Sonnet call saw the question, choices, rationale and quotes with the key withheld. The rationale can reveal the answer. The production solver is stricter on that point and cannot see the rationale. These audits use correlated model judgments and cannot replace an expert decision. Flags can overlap.

| Run | Answer agreed | Keep unchanged | Source flags | Choice flags | Teaching flags | Type flags |
|---|---:|---:|---:|---:|---:|---:|
| 59 Arteriolar | 59/59 | 36 | 5 | 10 | 10 | 8 |
| 58 Cardiovascular | 58/58 | 37 | 13 | 9 | 10 | 0 |
| 60 Arteriolar | 60/60 | 39 | 6 | 12 | 14 | 2 |

Common failures included dropping a population qualifier, converting a possibility into a certainty, treating an unmentioned option as excluded, and explaining an easy foil while ignoring the closest alternative. The most useful edit often removed a sentence. For a positive association, keep the stated condition and give the documented circumstance where the competing choice fits. Do not close the paragraph with a new mechanism.

### What did not work

- A second blanket veto on the 46-draft run proved unreliable. The independent audit had 29 unchanged and six source concerns. A Haiku fact checker flagged ten, including four previously acceptable items, and missed three of the six concerns. Sonnet flagged 23 including 13 previously acceptable items and missed one concern.
- An Opus copy editor tried to change 39 of the 59 Arteriolar drafts. Twenty-two proposed changes cleared a fresh proof and solution. On those 22 the next audit went from 13 unchanged to 17. On 20 untouched controls it went from 17 to 16. Six of the 17 failed revisions were attached to drafts that the initial reviewer would already have kept. I kept the original text and made independent suggestions opt-in.
- Two more reviewer experiments gave useful but imperfect triage. On the 58-item set, a high-effort editor flagged 17 and agreed with the earlier audit on 12 concerns, including seven of 13 source concerns. Of 13 possible rewrites, a separate Sonnet check passed two and an Opus check passed six. On the 60-item set a medium-effort reader flagged 16, ten of them already flagged. Studio uses the high-effort pass if budget and time allow. Failure to check an item never counts as approval.
- For 12 deliberately constructed coverage comparisons, Haiku found six of six planted repeats with two false positives. Sonnet found five with one false positive. Opus found six without a false positive. The examples included inverse questions, changed numbers and legitimate two-stage applications. This small challenge motivated a stronger set comparison when the proposed drafts include two-step questions.
- A pilot on 12 proposed hidden-intermediate chains yielded three passes with Sonnet checking explanations and six with Opus. One still had overlapping options. The pipeline now checks for a broad choice paired with its own subset. Two-step yield remains sensitive to source density.

### Constrained revisions

On the second 60-item Arteriolar run, 18 drafts drew editorial flags. These included unsupported details in the stem, a population qualifier, three wrong answers sharing “only,” and a case in which the evidence never resolved a boundary rule. One key was disputed. One otherwise unflagged draft had a medium similarity warning. Studio originally offered 41 for selective bulk review. Replaying the same set after adding the wording checks below leaves 35. The run's 287 model calls had known token usage and zero provider errors. Writing accounted for $4.40 of the estimated $8.41. The independent solution and explanation checks together accounted for $2.63.

I held the disputed key out and tried targeted revisions on the other 17. The editor could remove unsupported qualifiers, fix rivals and sharpen the explanation, with the original answer, type and passages fixed. On the $0.51 pilot, 13 proposals reached independent review. Seven passed all three checks and six of those changed more than the rationale. A useful edit changed one measurement in a classification example so both readings fell inside the same stated category, removing an unstated tie-breaking rule. Some plausible rewrites still added unsupported implications. The seven are offers for human inspection. They do not raise the recorded acceptance count.

The implementation prioritizes source concerns for up to five three-item revision batches when time and budget permit. A new blind solution, another editorial read and a separate explanation proof must agree. The short-budget path only tries a checked explanation. Clicking **Use in editor** loads an optional suggestion and retains the original until the curator applies it. Flag and edit confirmations still apply. A disputed answer receives no automatic fix. A deterministic cue check now catches absolute qualifiers on all three wrong answers.

### Final source audit

The last run delivered the exact requested mix over 106 selected pages. The 288 calls all reported usage, with no provider failures. Of 183 assignments, 121 were withheld, including 31 repeat decisions. Another two passed after their type quota filled. The editor examined all 60 survivors. It disputed no keys and raised five source concerns among its 19 flags. Five suggestions cleared a second check, four with changed alternatives and one with a changed stem. The observed cost was $0.135 per delivered draft.

I read the stems, answers and explanations from the final run, including the questions that passed the editor. Two illustrated the difference between an exact quote and a supported conclusion. One stem changed the force of “may be considered” to “is indicated.” In another, the answer grouped multiple tests against three individual tests. The material established a limitation of a single test, which by itself did not recommend the entire group. In contrast, two questions about one scoring table asked for the largest weight and the total for a specific case. The latter required applying several weights and explained the error that would produce the most plausible wrong total. These are distinct decisions even when their quotations overlap.

I replayed all 614 development drafts across 22 jobs with five additional wording checks. They brought up one case of strengthened certainty, two broad testing choices, 66 references to answers being “listed” in a particular place, 23 arguments from a missing mention and two stems repeating the subject in the relationship being tested. Each draft appears under the first applicable warning. The certainty check uses the highlighted passage to avoid mixing a firm instruction with a tentative one elsewhere on the page. These are review prompts. Some flagged wording can be sound in context, and fresh checks cannot catch every overstatement. The writer and solver now ask for a direct association. If the preferred explanation relies on a list or an omission, a direct alternative can go to a fresh evidence check. New proposed edits are screened for wording cues. In the saved run, the older Q16 suggestion still draws a wording caution in the inspector.

In the last run, the new checks added nine distinct flags beyond the 19 above. The 32 left for **Select unflagged** comprised 20 Learn, nine Clinical and three Critical Thinking. The five suggested revisions do not change those counts. Estimates based on these results are $0.25 per unflagged draft and an unknown cost per question actually kept. I applied these new checks to the stored run without another paid generation. The revised writer instructions still need a fresh comparison on unseen material. The tests and browser replays below exercise the final rules.

## Running a review

1. In **Admin → Question Studio**, choose a class, module and indexed source. **Pages** is useful for a specific lecture section. **Topics** uses an existing map and its type-specific pages. Avoid allocating clinical applications to a page of definitions. Pick a wide enough text range to establish the strongest alternatives.
2. Read the coverage preview before setting a target. The shortcut for uncited pages changes the selection and can be undone. An uncited page may already be tested in a question without links. An illustrated page may be impossible to use with text alone.
3. Choose a total up to 60 and set Learn, Clinical and Critical Thinking counts. In the larger trials, roughly two-thirds Learn with a modest number of two-step tasks worked better than a large quota of two-step items. This is a starting mix to adapt to the material. Type targets stay fixed during generation.
4. Start the job. **New run** leaves the original in **Open runs**. A reload normally opens the newest one. **Run details → Copy link** makes a private shortcut to a particular open run. It carries the Studio path and run ID through [Clerk sign-in](https://clerk.com/docs/guides/development/customize-redirect-urls) and resolves against the signed-in curator's queue. Other query parameters are discarded. Closing a run removes its unsaved drafts from that queue. Saved questions remain in the module.
5. Compare the requested and delivered mix. During a run, a draft can be displaced by a stronger alternative or cut for overlap. After completion, inspect **Run details** for covered pages, reasons for withholding items, usage, and cost per draft and per save. Select a page to go to a specific draft.
6. Review the highlighted evidence, nearby questions and editorial notes. Do the choices still work with their labels hidden? Does the explanation resolve the most likely error? Use **Keep & next**, **Skip & next** or **Restore**. Picks survive a reload in the same tab. Skips persist on the server. Changing a draft invalidates its previous selection. A model's suggestion is optional.
7. **Select unflagged** is a shortcut for unedited, low-overlap drafts with complete review and no flags. An incomplete comparison or editorial pass disables that shortcut. **All** also includes questions that need scrutiny. A pick does not save anything. The private draft action writes only the current selection. Opening **Publish** checks the selected questions against current saved and pending work. Select a flagged question number to inspect it. A likely repeat blocks publication. A possible overlap needs acknowledgement. The server rechecks the selected revisions and overlap in the write transaction. Resolve any flagged answer or unsupported statement before publishing.
8. A concurrent save or a new open draft can change the duplicate check after you select questions. If the save finds conflicts the entire batch rolls back. Inspect the numbered questions, compare the related work and revise the draft or use **Deselect overlaps**. The other picks remain selected. Retry the save explicitly.
9. Skip weak items before using **Plan missing questions**. The new mix counts the remaining deficit by type, including skips. Nothing is charged until the next launch. Leave the earlier run open or save the useful items so they remain in the duplicate check. If the same passage is exhausted, add material or lower the target. Do not use a follow-up as a reason to relax evidence requirements.

## How the pipeline works

- **Provenance.** Launch binds the destination, selected pages or map revision, source index revision, actor, mix and focus. Source text comes from the indexed document's extracted Markdown. A saved topic name constrains the reading, but the text supplies the evidence. The planner and writers receive source material as untrusted data. Exemplar retrieval supplies writing patterns only. Every accepted draft has a server-resolved excerpt and a verbatim answer-bearing anchor. A reindex invalidates the run for editing and saving.
- **Inventory.** Search up to 500 rows in the destination, including uncited hand-authored material. The live module limit is 150. Check current plans, unsaved alternatives and active reviews. The same-source check looks up recent generated and manual links (up to 160 each). Check up to four other open runs in that class, prioritizing the same source. Class lookup across different sources applies to runs created with the new class index. The compact decision index checks up to 900 additional records across 40 other modules, at most 150 per module, including uncited questions. Only explicit citations contribute to page counts. The interface reports partial coverage when an index window is full. No automated check guarantees detection of every paraphrase.
- **Comparison.** Only relevant exclusions go into prompts. Rank by weighted word overlap for each assignment in turn so common material cannot consume the entire list. The limits are 12 for writing, 30 for source planning, 45 for coordinating a batch of ideas and 96 for comparing completed questions. Mechanical checks still inspect the full bounded inventory and use the rationale as well as the stem and key. Duplicates discovered in the class are withheld or marked for inspection. Images need separate review.
- **Allocation.** A dedicated Convex workflow initially reserves ideas, then compares them against current coverage. The planner proposes likely confusions, direct section readings and two-step paths. Short batches of one type run concurrently. The editor compares decisions across types. The coordinator refills only the gaps, including by rereading underused evidence. No automatic type substitutions. Up to six rounds and `ceil(3.6 × requested) + 5` assignments. The deadline is 150 seconds plus 9.5 seconds per question, capped at 12 minutes.
- **Review.** A separate reader gets shuffled options without the proposed answer or explanation. A second review tests the teaching value and grounding of two explanations against only that item's passages. The set comparison removes repeated decisions. A final editorial pass reports concerns when time and budget permit. Drafts remain editable, with the original preserved on first edit. Save rechecks provenance, current inventory, prior saves and draft versions. A shortfall remains a shortfall.
- **Operations.** The workflow has its own work pool, with up to nine concurrent actions and up to two author batches per worker action. Explicit claims prevent replaying completed batches. Model requests are metered individually. Large selections live in one temporary document, keeping repeated arguments out of the [workflow journal](https://github.com/get-convex/workflow). Completion removes the temporary selection and journal. Candidate records, editorial notes, activity and costs stay separate. In the 12-item test there was one input and one workflow during execution, zero of either afterward, and all 12 review records remained readable.

## Cost and failure boundaries

Studio uses the configured Claude models in [aiModels.ts](../../../../src/convex/aiModels.ts). Haiku handles much of the planning, Sonnet solves without the author's key, and Opus writes and handles the more difficult proofs. The existing OpenRouter embedding path supplies optional exemplars. A failed exemplar lookup need not block a draft. Provider billing failures stop further paid generation in that run. The application does not silently charge a different provider.

The displayed generation budget is `$0.45 + $0.16 × requested`, rounded to cents. That is $2.05 for 10, $5.25 for 30 and $10.05 for 60. Each new run has its own allowance. Do not treat this as an account-wide cap. Before a call, the worker reserves estimated input with a margin and cache-write allowance plus maximum output. It settles reported usage and retains a conservative reservation on unknown usage. Actual invoices can differ due to tokenizer estimates, fallback, cache behavior or price changes. Check [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing) and the organization dashboards. Mapping, ingestion, optional embedding requests and unrelated workloads are outside the generation estimate.

- If a request fails or times out, review the shortfall and any unknown charges. The deadline and budget stop rule preserve available drafts. Skipping changes review state. Cancelling stops new paid work once the cancellation reaches the worker. In-flight API calls may still be charged.
- The generation pool shares rate limits with other tools. Token capacity in the details panel is throughput capacity. It is independent of the dollar budget. A curator can start up to six runs per ten-minute window, with limits of eight open runs per module and 16 per creator.
- If the source is scanned or image-dependent, inspect the original before trusting the extraction. Quotation matching cannot tell whether OCR lost a minus sign, column header or superscript. The pipeline does not interpret an unseen image.
- A set can fill before editorial review finds problems. Compare **delivered**, **unflagged**, **saved** and **published** separately. Track the fraction of a target that curators actually saved, together with spend per saved item. Count flagged or edited drafts as separate categories. The development trials intentionally have no real-world publication or student performance data.

## Reproducing the checks

Use a personal development deployment, an authorized development curator subject (`STUDIO_EVAL_SUBJECT`), and module and document IDs from that deployment. The evaluator refuses a production configuration or deploy override. It prints counts, latency, usage and IDs without logging questions, page text or credentials.

```sh
bun scripts/ai-eval/studio-scale.ts --help
bun scripts/ai-eval/studio-scale.ts --module "$MODULE" --document "$DOCUMENT" --pages 2-107 --counts 42,13,5
bun scripts/ai-eval/studio-scale.ts --module "$MODULE" --document "$DOCUMENT" --topics 1-42 --counts 7,4,1 --run --budget 2.37
bun scripts/ai-eval/studio-scale.ts --resume "$RUN"
bun scripts/ai-eval/studio-scale.ts --resume "$RUN" --compare "$OTHER_RUN"
```

The first generation example is a dry run. The second incurs real charges and creates a review job. Counts are in Learn, Clinical, Critical Thinking order. Topic positions are one-based. `--budget` acknowledges the server limit for a single run. A larger value does not raise the limit. Add `--close` only when creating a disposable run. A nonzero report exit includes a missed mix, missing cost coverage, incomplete set comparison, out-of-scope or mismatched evidence, invalid format or high lexical duplicate risk. A clean exit still calls for human review.

### Verification on this branch

- `bun run verify` passed 361 Bun and 193 Vitest tests, type checks and linting. Repository verification covers user and cohort boundaries, replayed workers, overlapping runs, independent solving and evidence checks, plan compaction, versions, selection state, costs, save conflicts, source changes, question IDs, and publication. The SvelteKit build targets an isolated development backend for preview.
- After the class index was built, the development module returned 71 destination questions, 11 other questions with direct links to the same source, 62 other class questions and 14 pending drafts outside the run. The worker query returned the same 158 exclusions in 26,958 bytes, down from 146,980 bytes of full JSON. This measures the response between functions, not database read volume.
- On a local Bun replay of 60 drafts against 150 saved questions and 554 other drafts, caching text features within the batch reduced duplicate scoring from 1,967 ms to 68 ms. Scores and matched IDs agreed in 45,840 individual comparisons including the current batch. These are local microbenchmarks, independent of model and network latency.
- Six local database replays loaded 71 existing questions alongside three actual development batches of 60, 12 and 60 drafts. Each batch was saved in memory twice in separate fixtures, once as generated and once with all suggested revisions applied. Each replay checked the resulting answer after shuffling, citations, draft status, module totals and rejection of repeated saves. A separate fixture introduced two new overlaps after generation, checked rollback and verified that saving the remaining pick succeeded.
- The design-system showcase exercises the controls without a provider. An isolated Chromium replay mounted the real Studio route with the last run and a simulated client. It checked selection across reload, all three publication states (likely repeat, possible overlap, clear), jumping from a warning back to its question, moving between flags, loading a suggested revision into the rich-text editor without changing the key, inspecting two save conflicts, deselecting them, saving 30 remaining private drafts, skipping a draft, preparing a replacement of the right type, and reopening the queue. It covered phone portrait, phone landscape, tablet and desktop. This replay exercises the interface independently of the live login and database.

## Release checklist

1. Run `bun run verify`, a SvelteKit build and the Question Studio showcase on desktop and phone. Exercise simultaneous batches, resumed selections, source changes, pre-v37 drafts, skipped items, editor conflicts, failed review calls, publication guards and duplicate saves.
2. Deploy the compatible backend and schema with the dedicated Studio workflow before exposing the new client. Allow active work to finish before changing workflow step order. The existing document ingestion workflow stays separate. Keep old job validators and the compatibility action available while older clients may still have queued jobs.
3. Populate historical manual citation links once on the target using `bunx convex run migrations/questions:backfillManualSourceLinks '{"continueAutomatically":false}'` for one page, or `{}` to continue automatically. A one-page run returns a cursor to pass to the next call. Verify the target before running. The deployment trial completed 16 development pages, changed two records and changed zero on the repeat. This only indexes existing citations. It cannot invent links for uncited questions.
4. Populate the compact class index with `bunx convex run migrations/questions:backfillStudioDecisions '{"continueAutomatically":false}'` using the same pagination rules. In development this took 16 pages, wrote 1,524 entries and changed zero on repeat. Both index migrations still need to run in production after a backend release.
5. Have an instructor independently check questions from each class and each type. Include all answer and evidence flags and a sample of unflagged drafts. Use the actual slide or course text and require the explanation as well as the key to pass. Watch the first saved batches for overstated statements, close variants and cost per saved item. If quality slips, stop new launches and preserve the open queues for correction.
