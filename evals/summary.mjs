// Summary tables for a benchmark run, computed only from the stored trials.
// Kept apart from run.mjs so the figures can be recomputed (and tested) without calling a model.

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const median = (xs) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const pct = (a, b) => (b ? `${(((a - b) / b) * 100).toFixed(1)}%` : 'n/a');

// A trial passes when every check that decides it passed.
const allPass = (checks) => checks.every((c) => c.pass || c.informational);
// The neutral figure also leaves out checks marked skill_metric (behaviour only the skill's rules ask for).
const neutralPass = (checks) => checks.every((c) => c.pass || c.skillMetric || c.informational);

function armStats(list) {
  const ok = list.filter((t) => !t.error);
  return {
    n: list.length,
    passRate: list.length ? list.filter((t) => t.passed).length / list.length : 0,
    neutralPassRate: list.length ? list.filter((t) => !t.error && neutralPass(t.checks)).length / list.length : 0,
    outputTokensMedian: median(ok.map((t) => t.outputTokens)),
    inputTokensMedian: median(ok.map((t) => t.inputTokens)),
    costMean: mean(ok.map((t) => t.costUsd)),
    durationMedianMs: median(ok.map((t) => t.durationMs)),
    errors: list.length - ok.length,
  };
}

// Pass rate of every check group named by `metric`, per arm. Errored trials are left out.
function metricStats(trials) {
  const out = {};
  for (const t of trials) {
    if (t.error) continue;
    for (const c of t.checks ?? []) {
      if (!c.metric) continue;
      out[c.metric] ??= { baseline: { pass: 0, total: 0 }, skill: { pass: 0, total: 0 } };
      out[c.metric][t.arm].total += 1;
      if (c.pass) out[c.metric][t.arm].pass += 1;
    }
  }
  return out;
}

function skillLoadStats(trials) {
  const skillArm = trials.filter((t) => t.arm === 'skill' && !t.error);
  return { loaded: skillArm.filter((t) => (t.toolUses ?? []).some((u) => u.name === 'Skill')).length, of: skillArm.length };
}

export function summarize(trials, suite) {
  const byCase = {};
  for (const t of trials) {
    byCase[t.caseId] ??= { baseline: [], skill: [] };
    byCase[t.caseId][t.arm].push(t);
  }
  const rows = Object.entries(byCase).map(([id, arms]) => ({ id, baseline: armStats(arms.baseline), skill: armStats(arms.skill) }));
  const sumOut = (arm) => trials.filter((t) => t.arm === arm && !t.error).reduce((a, t) => a + t.outputTokens, 0);
  const totals = {
    baseline: { outputTokens: sumOut('baseline'), ...armStats(trials.filter((t) => t.arm === 'baseline')) },
    skill: { outputTokens: sumOut('skill'), ...armStats(trials.filter((t) => t.arm === 'skill')) },
    benchmarkCostUsd: trials.reduce((a, t) => a + (t.costUsd ?? 0) + (t.judgeCostUsd ?? 0), 0),
  };
  return { skill: suite.skill, rows, totals, metrics: metricStats(trials), skillLoaded: skillLoadStats(trials) };
}

// Runs stored before the judge model was recorded used the runner's default.
const DEFAULT_JUDGE_MODEL = 'haiku';
const judgeLabel = (meta) => (meta.judgeModel ? `\`${meta.judgeModel}\`` : `\`${DEFAULT_JUDGE_MODEL}\`, the runner default: this run did not record it`);

export function toMarkdown(summary, meta) {
  const lines = [
    `# Benchmark run: ${summary.skill}`,
    '',
    `- Date: ${meta.date}`,
    `- Model: \`${meta.model}\` (judge: ${judgeLabel(meta)})`,
    `- Mode: \`${meta.mode}\`, repetitions per arm: ${meta.reps}`,
    `- Runner: ${meta.runnerVersion}`,
    `- Pack agents installed in the skill arm: ${meta.agentsInstalled ? 'yes' : 'no'}`,
    ...(meta.claudeMdLine ? [`- CLAUDE.md in the skill arm, one line: "${meta.claudeMdLine}"`] : []),
    `- Claude Code: \`${meta.claudeVersion}\``,
    `- Models reported by the CLI: ${meta.models?.length ? meta.models.map((m) => `\`${m}\``).join(', ') : 'n/a'}`,
    ...(summary.totals.benchmarkCostUsd > 0 ? [`- Total benchmark spend: ${summary.totals.benchmarkCostUsd.toFixed(4)}`] : []),
  ];
  if (meta.resummarizedWith) {
    lines.push('- Summary recomputed from the stored check results (`--resummarize`) with the current `cases.json`; no trial was run again.');
  }
  lines.push(
    '',
    '| Case | Pass (baseline) | Pass (skill) | Pass without skill-defined checks (baseline -> skill) | Median output tokens (baseline -> skill) | Change | Errors |',
    '|---|---|---|---|---|---|---|',
  );
  for (const r of summary.rows) {
    lines.push(`| ${r.id} | ${(r.baseline.passRate * 100).toFixed(0)}% | ${(r.skill.passRate * 100).toFixed(0)}% | ${(r.baseline.neutralPassRate * 100).toFixed(0)}% -> ${(r.skill.neutralPassRate * 100).toFixed(0)}% | ${r.baseline.outputTokensMedian} -> ${r.skill.outputTokensMedian} | ${pct(r.skill.outputTokensMedian, r.baseline.outputTokensMedian)} | ${r.baseline.errors + r.skill.errors} |`);
  }
  const metricNames = Object.keys(summary.metrics ?? {}).sort();
  if (metricNames.length) {
    lines.push('', '| Metric (checks passed) | Baseline | Skill |', '|---|---|---|');
    const cell = (m) => `${m.pass}/${m.total} (${m.total ? ((m.pass / m.total) * 100).toFixed(1) : '0.0'}%)`;
    for (const name of metricNames) lines.push(`| ${name} | ${cell(summary.metrics[name].baseline)} | ${cell(summary.metrics[name].skill)} |`);
  }
  if (summary.skillLoaded && summary.skillLoaded.of) lines.push('', `Skill tool called in ${summary.skillLoaded.loaded} of ${summary.skillLoaded.of} skill-arm trials.`);
  const t = summary.totals;
  lines.push('', `**Overall:** pass rate ${(t.baseline.passRate * 100).toFixed(1)}% -> ${(t.skill.passRate * 100).toFixed(1)}%, without skill-defined checks ${(t.baseline.neutralPassRate * 100).toFixed(1)}% -> ${(t.skill.neutralPassRate * 100).toFixed(1)}%, total output tokens ${t.baseline.outputTokens} -> ${t.skill.outputTokens} (${pct(t.skill.outputTokens, t.baseline.outputTokens)}).`);
  return lines.join('\n') + '\n';
}

// ---------- recomputing a stored run ----------
// The checks a case defines for one arm, in the order the runner stored them.
const checksForArm = (testCase, arm) => testCase.checks.filter((c) => !c.arms || c.arms.includes(arm));

// One stored trial with its check classification (skill-defined, informational, metric group) taken
// from the current cases. The verdicts themselves (`pass`, `detail`) are never touched.
function reclassifyTrial(trial, casesById) {
  if (trial.error && !(trial.checks ?? []).length) return trial;
  const testCase = casesById.get(trial.caseId);
  if (!testCase) throw new Error(`Stored trial refers to case "${trial.caseId}", which is not in the cases file`);
  const defined = checksForArm(testCase, trial.arm);
  const lined = defined.length === trial.checks.length && defined.every((c, i) => c.type === trial.checks[i].type);
  if (!lined) {
    throw new Error(`Case "${trial.caseId}" (${trial.arm}) defines ${defined.length} checks but the stored trial has ${trial.checks.length}, or their types differ: this result was not produced by these cases`);
  }
  const checks = trial.checks.map((stored, i) => ({
    ...stored,
    skillMetric: Boolean(defined[i].skill_metric),
    informational: Boolean(defined[i].informational),
    metric: defined[i].metric ?? null,
  }));
  return { ...trial, checks, passed: !trial.error && allPass(checks) };
}

// A new result object with the summary recomputed from the stored per-check verdicts.
export function resummarize(stored, suite, runnerVersion) {
  const casesById = new Map(suite.cases.map((c) => [c.id, c]));
  const trials = stored.trials.map((t) => reclassifyTrial(t, casesById));
  const meta = { ...stored.meta, resummarizedWith: runnerVersion };
  return { meta, summary: summarize(trials, suite), trials };
}

// A CLI error can carry an account notice (which limit was reached, when it resets, the account's
// time zone). The result keeps the fact that the trial errored on a usage limit, not the notice.
const ACCOUNT_NOTICE = /You(?:'|\u2019)ve hit your [^"\n]{0,80}?limit[^"\n]*/g;
export function scrubAccountNotices(text) {
  return text.replace(ACCOUNT_NOTICE, 'usage limit reached');
}

// A model can write a home folder in its answer as an example. Result files keep `~` instead, so
// no file in the repository names a user folder, real or invented. The patterns are meant for
// decoded text: inside JSON source a path after "\n" would hide behind the escape.
const WINDOWS_HOME = /(?<![A-Za-z])[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s"'`<>|:*?]+/g;
const FILE_URL_BEFORE_HOME = /file:\/\/(?:localhost)?(?=\/(?:Users|home)\/)/g;
const UNIX_HOME = /(?<![\w.\/~-])\/(?:Users|home)\/[^\/\s"'`\\<>|)]+/g;
export function scrubHomePaths(text) {
  return text.replace(WINDOWS_HOME, '~').replace(FILE_URL_BEFORE_HOME, '').replace(UNIX_HOME, '~');
}

/** A copy of `value` with every string inside it scrubbed, at any depth. Nothing is changed in place. */
export function scrubHomeValues(value) {
  if (typeof value === 'string') return scrubHomePaths(value);
  if (Array.isArray(value)) return value.map(scrubHomeValues);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, scrubHomeValues(inner)]));
}

// True for a trial error caused by the account's usage limit, before or after the notice is scrubbed.
export function isUsageLimitError(error) {
  return typeof error === 'string' && /hit your [^"\n]{0,80}?limit|usage limit reached/i.test(error);
}
