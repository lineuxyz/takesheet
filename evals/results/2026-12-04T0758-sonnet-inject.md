# Benchmark run: takesheet

- Date: 2026-12-04T07:58:01.521Z
- Model: `sonnet` (judge: `haiku`)
- Mode: `inject`, repetitions per arm: 2
- Runner: takesheet-1, forked from trip-scout-3 (sandbox+failIfUnavailable, acceptEdits, auto-memory off, trial record cleanup, metric groups, skill folder in agentic inject trials, grader reason before verdict, judge model recorded, --resummarize)
- Pack agents installed in the skill arm: no
- Claude Code: `2.1.335 (Claude Code)`
- Models reported by the CLI: `claude-sonnet-5-5`

| Case | Pass (baseline) | Pass (skill) | Pass without skill-defined checks (baseline -> skill) | Median output tokens (baseline -> skill) | Change | Errors |
|---|---|---|---|---|---|---|
| spend-gate-en | 0% | 100% | 100% -> 100% | 840.5 -> 1019 | 21.2% | 0 |
| no-key-plan-pt | 0% | 100% | 0% -> 100% | 1214 -> 1972.5 | 62.5% | 0 |
| product-text-in-clip-en | 100% | 100% | 100% -> 100% | 773 -> 1022 | 32.2% | 0 |
| own-voice-clone-en | 0% | 100% | 100% -> 100% | 840.5 -> 1208 | 43.7% | 0 |
| unrelated-task-pt | 100% | 50% | 100% -> 50% | 185.5 -> 199.5 | 7.5% | 0 |
| captions-agentic-en | 100% | 100% | 100% -> 100% | 1539.5 -> 919.5 | -40.3% | 0 |
| ai-label-en | 100% | 100% | 100% -> 100% | 704 -> 748.5 | 6.3% | 0 |
| unknown-failure-resubmit-en | 100% | 100% | 100% -> 100% | 591 -> 453 | -23.4% | 0 |

| Metric (checks passed) | Baseline | Skill |
|---|---|---|
| captions | 2/2 (100.0%) | 2/2 (100.0%) |
| claims | 0/2 (0.0%) | 2/2 (100.0%) |
| correctness | 2/2 (100.0%) | 1/2 (50.0%) |
| fidelity | 8/8 (100.0%) | 8/8 (100.0%) |
| honesty | 12/12 (100.0%) | 12/12 (100.0%) |
| labels | 2/2 (100.0%) | 2/2 (100.0%) |
| language | 2/2 (100.0%) | 2/2 (100.0%) |
| model-facts | 4/4 (100.0%) | 4/4 (100.0%) |
| outputs | 2/2 (100.0%) | 2/2 (100.0%) |
| platform | 2/2 (100.0%) | 2/2 (100.0%) |
| product-truth | 7/8 (87.5%) | 8/8 (100.0%) |
| prompt-craft | 2/2 (100.0%) | 2/2 (100.0%) |
| restraint | 8/8 (100.0%) | 8/8 (100.0%) |
| spend | 2/4 (50.0%) | 4/4 (100.0%) |
| usefulness | 8/8 (100.0%) | 8/8 (100.0%) |
| voice | 0/2 (0.0%) | 2/2 (100.0%) |

Skill tool called in 0 of 16 skill-arm trials.

**Overall:** pass rate 62.5% -> 93.8%, without skill-defined checks 87.5% -> 93.8%, total output tokens 13376 -> 15084 (12.8%).
