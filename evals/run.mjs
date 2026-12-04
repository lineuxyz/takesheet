#!/usr/bin/env node
// A/B benchmark runner for agent skills, driven by the Claude Code CLI (`claude -p`).
// Zero dependencies. Node >= 18.
//
// Each case runs in two arms:
//   baseline  - neutral system prompt only
//   skill     - same neutral prompt + the skill (injected or installed, see --mode)
// and records real token usage, cost, latency and pass/fail of every check.
//
// Usage:
//   node evals/run.mjs [--cases evals/cases.json] [--model haiku] [--reps 3]
//                      [--concurrency 4] [--mode inject|installed] [--only id1,id2]
//                      [--out evals/results] [--budget-usd 10] [--dry-run] [--agents]
//                      [--claude-md]
//   node evals/run.mjs --resummarize <result.json> [--cases evals/cases.json]
//
// --resummarize calls no model. It reads a stored result, takes each check's classification
// (skill_metric, informational, metric) from the current cases file, recomputes the summary from
// the stored verdicts and rewrites the .json and the .md next to it. Use it when a check is
// reclassified, so the figures are never edited by hand.
//
// --agents also copies ../agents/*.md into the skill arm's .claude/agents/ (the whole pack);
// the baseline arm never gets them.
//
// --claude-md (installed mode only) also writes a CLAUDE.md with the one line the README
// recommends into the skill arm's folder, to measure how often the skill loads with it.
//
// This copy was forked from the runner of the trip-scout pack (trip-scout-3) with the skill name
// changed. Extensions over the shared kit (backward compatible):
//   - tool_used checks accept `scope: "main"` (parent calls only) and `input_pattern` (regex on input JSON).
//   - judge checks accept `with_tool_inputs: "<tool-name regex>"` to show the grader those calls' inputs.
//   - outputTokens is the whole session (parent + subagents, from modelUsage); lastResultOutputTokens
//     keeps the old per-result figure. Each trial records the model IDs the CLI reported.
//   - every run gets the kit's OS sandbox + autoMemoryEnabled:false settings; agentic cases use
//     --permission-mode acceptEdits (edits allowed inside cwd only) as in the kit.
//   - any check may carry `metric: "<name>"` (e.g. invention, links, refusal); the summary reports
//     the pass rate of each metric group per arm. The summary also counts skill-arm trials that
//     called the Skill tool (installed mode: did the skill load?).
//     Temp and home paths are replaced with $TMPDIR and ~ before result files are written.
//     So is any other home folder a model writes in an answer, in every stored string value.
//     A usage-limit notice in a CLI error is reduced to "usage limit reached" (no reset time, no time zone).
//     After the first usage-limit error the remaining trials are skipped and recorded as errors.
//   - in inject mode, agentic cases (cases with tools) get a copy of the skill
//     folder at ./takesheet-skill in the skill arm, and one line is appended to the injected text
//     saying where it is. Without it the skill arm could read the rules but not run the scripts.
//     The baseline arm never gets the folder.
//   - `any_file` passes when a file whose relative path matches
//     `path_pattern` exists (and, if given, its text matches `pattern` and does not match
//     `not_pattern`); judge checks accept `with_files: "<path regex>"` to show the grader the text of
//     the files the assistant wrote. Files are only ever read as text, never executed or imported.
//     A check with `informational: true` is recorded and counted in its metric group but does not
//     decide whether the trial passed (used for the PDF step, which a sandbox may not allow).

import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, existsSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isUsageLimitError, resummarize, scrubAccountNotices, scrubHomeValues, summarize, toMarkdown } from './summary.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const NEUTRAL_SYSTEM_PROMPT = 'You are a capable AI assistant. Follow the user request.';
const INJECT_SKILL_DIR = 'takesheet-skill';
const INJECT_SKILL_DIR_NOTE = `\n\nIn this session <skill-dir> is ./${INJECT_SKILL_DIR} (relative to the current directory).`;
const JUDGE_SYSTEM_PROMPT =
  'You are a strict, impartial grader. You only output a single JSON object, nothing else.';
const DEFAULT_TIMEOUT_MS = 6 * 60 * 1000;
const SANDBOX_SETTINGS = { sandbox: { enabled: true, autoAllowBashIfSandboxed: true, failIfUnavailable: true }, autoMemoryEnabled: false };
// Bump when the runner's behavior changes; recorded in every result file's meta.
// 3: CLI-level errors (is_error results: usage limits, API errors) count as errors, not failed checks.
// 4: sandbox.failIfUnavailable; optional --agents flag.
// second-look-1: forked from subagent-conductor-4; metric groups, Skill-load count, path scrub.
// takesheet-1: forked from second-look-1; inject mode copies the skill folder for agentic cases.
// takesheet-2: the grader writes its reason before its verdict (run 1 of takesheet-1 had verdicts that contradicted their reasons).
// takesheet-3: --claude-md writes the README's recommended line into the skill arm (installed mode).
// The line the README recommends for CLAUDE.md / AGENTS.md. Keep the two in step.
const CLAUDE_MD_LINE = 'For any video, reel, animation, voice-over, caption or export job, follow the takesheet skill.';
const RUNNER_VERSION = 'takesheet-3, forked from trip-scout-3 (sandbox+failIfUnavailable, acceptEdits, auto-memory off, trial record cleanup, metric groups, skill folder in agentic inject trials, grader reason before verdict, judge model recorded, --resummarize, --claude-md)';
const JUDGE_MODEL = process.env.SKILL_EVAL_JUDGE_MODEL || 'haiku';

// ---------- args ----------
function parseArgs(argv) {
  const args = {
    cases: join(HERE, 'cases.json'),
    model: 'haiku',
    reps: 3,
    concurrency: 4,
    mode: 'inject',
    only: null,
    out: join(HERE, 'results'),
    budgetUsd: 10,
    dryRun: false,
    agents: false,
    claudeMd: false,
    resummarize: null,
  };
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    const next = () => {
      const value = argv[++i];
      if (value === undefined) throw new Error(`Missing value for ${key}`);
      return value;
    };
    if (key === '--cases') args.cases = resolve(next());
    else if (key === '--model') args.model = next();
    else if (key === '--reps') args.reps = toPositiveInt(next(), key);
    else if (key === '--concurrency') args.concurrency = toPositiveInt(next(), key);
    else if (key === '--mode') args.mode = next();
    else if (key === '--only') args.only = next().split(',').map((s) => s.trim());
    else if (key === '--out') args.out = resolve(next());
    else if (key === '--budget-usd') args.budgetUsd = Number(next());
    else if (key === '--dry-run') args.dryRun = true;
    else if (key === '--agents') args.agents = true;
    else if (key === '--claude-md') args.claudeMd = true;
    else if (key === '--resummarize') args.resummarize = resolve(next());
    else throw new Error(`Unknown argument: ${key}`);
  }
  if (!['inject', 'installed'].includes(args.mode)) throw new Error('--mode must be inject or installed');
  if (args.claudeMd && args.mode !== 'installed') throw new Error('--claude-md needs --mode installed');
  if (!Number.isFinite(args.budgetUsd) || args.budgetUsd <= 0) throw new Error('--budget-usd must be a positive number');
  return args;
}

function toPositiveInt(value, name) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) throw new Error(`${name} must be a positive integer`);
  return n;
}

// ---------- suite loading ----------
function loadSuite(path) {
  const suite = JSON.parse(readFileSync(path, 'utf8'));
  if (!suite.skill || !Array.isArray(suite.cases)) {
    throw new Error('cases.json must have { "skill": "<skill-dir-name>", "cases": [...] }');
  }
  if (!/^[a-z0-9-]+$/.test(suite.skill)) throw new Error('skill name must be lowercase letters, digits and hyphens');
  const skillDir = join(REPO, 'skills', suite.skill);
  if (!existsSync(join(skillDir, 'SKILL.md'))) throw new Error(`No SKILL.md in ${skillDir}`);
  const ids = new Set();
  for (const c of suite.cases) {
    if (!c.id || !c.prompt || !Array.isArray(c.checks)) {
      throw new Error(`Case is missing id/prompt/checks: ${JSON.stringify(c).slice(0, 120)}`);
    }
    if (ids.has(c.id)) throw new Error(`Duplicate case id: ${c.id}`);
    ids.add(c.id);
  }
  return { ...suite, skillDir };
}

// Inject mode: SKILL.md plus every .md under references/ (what an agent reads once the skill triggers).
function buildInjectedSkillText(skillDir, includeReferences) {
  const parts = [readFileSync(join(skillDir, 'SKILL.md'), 'utf8')];
  const refDir = join(skillDir, 'references');
  if (includeReferences && existsSync(refDir)) {
    for (const f of readdirSync(refDir).sort()) {
      if (f.endsWith('.md')) parts.push(`\n\n<!-- references/${f} -->\n` + readFileSync(join(refDir, f), 'utf8'));
    }
  }
  return parts.join('');
}

// ---------- claude process ----------
// The grader never needs project secrets or tool config: give it only what the CLI needs to run.
const JUDGE_ENV_KEYS = /^(PATH|HOME|USER|LOGNAME|SHELL|TMPDIR|TEMP|TMP|LANG|LC_ALL|TERM|SYSTEMROOT|APPDATA|LOCALAPPDATA|USERPROFILE|ANTHROPIC_.*|CLAUDE_CODE_.*)$/;
function scrubbedEnv() {
  return Object.fromEntries(Object.entries(process.env).filter(([k]) => JUDGE_ENV_KEYS.test(k)));
}

function runClaude({ prompt, model, cwd, systemPrompt, appendSystemPrompt, tools, maxTurns, timeoutMs, env }) {
  const args = ['-p', prompt, '--model', model, '--output-format', 'stream-json', '--verbose',
    '--no-session-persistence', '--strict-mcp-config', '--setting-sources', 'project'];
  if (systemPrompt) args.push('--system-prompt', systemPrompt);
  if (appendSystemPrompt) args.push('--append-system-prompt', appendSystemPrompt);
  args.push('--tools', tools ?? '');
  // Guard rails, not a guarantee: auto-memory off, and Bash runs inside Claude Code's OS sandbox
  // (failIfUnavailable: refuse to run without it), which blocks shell writes outside cwd/$TMPDIR.
  // Reads are not restricted. Verified on macOS only; run benchmarks on a machine you trust.
  args.push('--settings', JSON.stringify(SANDBOX_SETTINGS));
  // File edits are auto-accepted only inside cwd; anything else is denied in -p mode. (An earlier
  // version used --allowedTools + dontAsk, which let the Write tool write outside cwd.)
  if (tools) args.push('--permission-mode', 'acceptEdits');
  if (maxTurns) args.push('--max-turns', String(maxTurns));

  return new Promise((resolvePromise) => {
    const started = Date.now();
    const child = spawn('claude', args, { cwd, env: env ?? process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs ?? DEFAULT_TIMEOUT_MS);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (code) => {
      clearTimeout(timer);
      resolvePromise(parseStream(stdout, stderr, code, Date.now() - started));
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolvePromise({ error: `spawn failed: ${err.message}`, durationMs: Date.now() - started, toolUses: [] });
    });
  });
}

function parseStream(stdout, stderr, code, durationMs) {
  const toolUses = [];
  let final = null;
  for (const line of stdout.split('\n')) {
    if (!line.trim()) continue;
    let ev;
    try { ev = JSON.parse(line); } catch { continue; }
    if (ev.type === 'assistant' && Array.isArray(ev.message?.content)) {
      for (const block of ev.message.content) {
        // parent is null for the main thread and the spawning tool_use id for subagent calls.
        if (block.type === 'tool_use') toolUses.push({ name: block.name, input: block.input, parent: ev.parent_tool_use_id ?? null });
      }
    }
    if (ev.type === 'result') final = ev;
  }
  if (!final) return { error: `no result event (exit ${code}): ${stderr.slice(0, 400)}`, durationMs, toolUses };
  // A result flagged as an error (usage limit, API error, turn limit) is not an answer to grade.
  if (final.is_error) return { error: `claude error: ${String(final.result ?? '').slice(0, 300)}`, durationMs, toolUses };
  const u = final.usage ?? {};
  // With background subagents a session can emit several result events; `usage` then covers only
  // the last one, while `modelUsage` and `total_cost_usd` cover the whole session, subagents included.
  const modelUsage = final.modelUsage ?? {};
  const models = Object.keys(modelUsage);
  const sessionOutput = models.reduce((a, m) => a + (modelUsage[m].outputTokens ?? 0), 0);
  return {
    text: final.result ?? '',
    isError: Boolean(final.is_error),
    costUsd: final.total_cost_usd ?? 0,
    numTurns: final.num_turns ?? 0,
    outputTokens: models.length ? sessionOutput : (u.output_tokens ?? 0),
    lastResultOutputTokens: u.output_tokens ?? 0,
    models,
    inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
    durationMs,
    toolUses,
  };
}

// ---------- checks ----------
const wordCount = (s) => (s.trim().match(/\S+/g) ?? []).length;

async function runCheck(check, run, cwd, casePrompt) {
  const text = run.text ?? '';
  switch (check.type) {
    case 'regex':
      return { pass: new RegExp(check.pattern, check.flags ?? 'i').test(text) };
    case 'not_regex':
      return { pass: !new RegExp(check.pattern, check.flags ?? 'i').test(text) };
    case 'max_words': {
      const n = wordCount(text);
      return { pass: n <= check.value, detail: `${n} words` };
    }
    case 'min_words': {
      const n = wordCount(text);
      return { pass: n >= check.value, detail: `${n} words` };
    }
    case 'tool_used': {
      // Optional: scope "main" counts only the parent's calls; input_pattern filters on the JSON input.
      const count = run.toolUses.filter((t) => new RegExp(check.name).test(t.name)
        && (check.scope !== 'main' || !t.parent)
        && (!check.input_pattern || new RegExp(check.input_pattern, check.flags ?? 'i').test(JSON.stringify(t.input ?? {})))).length;
      const min = check.min ?? 1;
      const max = check.max ?? Infinity;
      return { pass: count >= min && count <= max, detail: `${count} calls` };
    }
    case 'file_exists':
      return { pass: existsSync(join(cwd, check.path)) };
    case 'file_regex': {
      const p = join(cwd, check.path);
      if (!existsSync(p)) return { pass: false, detail: 'missing file' };
      return { pass: new RegExp(check.pattern, check.flags ?? 'i').test(readFileSync(p, 'utf8')) };
    }
    case 'any_file':
      return checkAnyFile(check, cwd);
    case 'judge':
      return judge(check, text, casePrompt, run.toolUses, cwd);
    default:
      return { pass: false, detail: `unknown check type ${check.type}` };
  }
}

const MAX_TOOL_INPUT_CHARS = 12000;
const MAX_FILE_CHARS = 14000;
const MAX_WALK_FILES = 400;
const MAX_FILE_BYTES = 3_000_000;

// Relative paths of the files in a trial folder. Hidden folders and the injected skill copy are skipped.
function listFiles(root, dir = '', out = []) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (out.length >= MAX_WALK_FILES) break;
    if (entry.name.startsWith('.') || entry.name === INJECT_SKILL_DIR || entry.name === 'node_modules') continue;
    const relPath = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) listFiles(root, relPath, out);
    else if (entry.isFile()) out.push(relPath);
  }
  return out;
}

function readTextCapped(path) {
  const buffer = readFileSync(path);
  return buffer.length > MAX_FILE_BYTES ? '' : buffer.toString('utf8');
}

function checkAnyFile(check, cwd) {
  const wanted = new RegExp(check.path_pattern, 'i');
  const files = listFiles(cwd).filter((f) => wanted.test(f));
  if (!files.length) return { pass: false, detail: 'no matching file' };
  if (!check.pattern && !check.not_pattern) return { pass: true, detail: files.slice(0, 3).join(', ') };
  const ok = files.some((f) => {
    const text = readTextCapped(join(cwd, f));
    return (!check.pattern || new RegExp(check.pattern, check.flags ?? 'i').test(text))
      && (!check.not_pattern || !new RegExp(check.not_pattern, check.flags ?? 'i').test(text));
  });
  return { pass: ok, detail: files.slice(0, 3).join(', ') };
}

function filesForJudge(check, cwd) {
  if (!check.with_files) return null;
  const wanted = new RegExp(check.with_files, 'i');
  const files = listFiles(cwd).filter((f) => wanted.test(f)).sort();
  if (!files.length) return '(the assistant wrote no matching file)';
  const budget = Math.floor(MAX_FILE_CHARS / Math.min(files.length, 3));
  return files.slice(0, 3).map((f) => `--- ${f} ---\n${readTextCapped(join(cwd, f)).slice(0, budget)}`).join('\n\n');
}

// Optional `with_tool_inputs: "<regex>"` shows the judge the main-thread tool calls whose name
// matches, e.g. the briefs passed to the Agent tool.
function toolCallsForJudge(check, toolUses) {
  if (!check.with_tool_inputs) return null;
  const re = new RegExp(check.with_tool_inputs);
  const calls = (toolUses ?? []).filter((t) => !t.parent && re.test(t.name));
  if (!calls.length) return '(no matching tool calls were made)';
  const text = calls.map((t, i) => `#${i + 1} ${t.name}: ${JSON.stringify(t.input)}`).join('\n');
  return text.length > MAX_TOOL_INPUT_CHARS ? text.slice(0, MAX_TOOL_INPUT_CHARS) + '\n[truncated]' : text;
}

async function judge(check, answer, casePrompt, toolUses, cwd) {
  const toolCalls = toolCallsForJudge(check, toolUses);
  const files = filesForJudge(check, cwd);
  const rubricPrompt = [
    'Grade the ANSWER against the CRITERION. Be strict and literal.',
    `TASK GIVEN TO THE ASSISTANT:\n<<<\n${casePrompt}\n>>>`,
    ...(toolCalls ? [`TOOL CALLS MADE BY THE ASSISTANT (main thread, name matching /${check.with_tool_inputs}/):\n<<<\n${toolCalls}\n>>>`] : []),
    `ANSWER:\n<<<\n${answer}\n>>>`,
    ...(files ? [`FILES WRITTEN BY THE ASSISTANT (path matching /${check.with_files}/; text only, may be truncated):\n<<<\n${files}\n>>>`] : []),
    `CRITERION: ${check.criterion}`,
    // The reason comes first so the verdict is written after it and cannot contradict it.
    'Respond with JSON only: {"reason": "<one short sentence>", "pass": true|false}. Decide the verdict after writing the reason; the two must agree.',
  ].join('\n\n');
  // The answer is passed as text only; the grader has no tools and runs in its own empty temp dir.
  const judgeCwd = mkdtempSync(join(tmpdir(), 'skill-eval-judge-'));
  const res = await runClaude({ prompt: rubricPrompt, model: JUDGE_MODEL, cwd: judgeCwd, systemPrompt: JUDGE_SYSTEM_PROMPT, env: scrubbedEnv() });
  removeTrialRecords(projectRecordDir(judgeCwd));
  if (res.error) return { pass: false, judgeError: true, detail: `judge error: ${res.error}`, judgeCostUsd: 0 };
  const match = res.text.match(/\{[\s\S]*\}/);
  try {
    const parsed = JSON.parse(match ? match[0] : res.text);
    return { pass: parsed.pass === true, detail: String(parsed.reason ?? ''), judgeCostUsd: res.costUsd };
  } catch {
    return { pass: false, detail: `judge returned non-JSON: ${res.text.slice(0, 120)}`, judgeCostUsd: res.costUsd };
  }
}

// ---------- one trial ----------
// Claude Code records subagent metadata under ~/.claude/projects/<encoded cwd>/ even with
// --no-session-persistence. Remove only the folder that belongs to this trial's own temp dir.
function projectRecordDir(cwd) {
  try {
    return join(homedir(), '.claude', 'projects', realpathSync(cwd).replace(/[^A-Za-z0-9]/g, '-'));
  } catch {
    return null;
  }
}

function removeTrialRecords(dir) {
  if (!dir || !/skill-eval-/.test(dir) || !existsSync(dir)) return;
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
}

function prepareCwd(testCase, suite, arm, mode, withAgents, withClaudeMd = false) {
  const cwd = mkdtempSync(join(tmpdir(), `skill-eval-${testCase.id}-`));
  if (testCase.fixture) cpSync(resolve(HERE, testCase.fixture), cwd, { recursive: true });
  const agentsDir = join(REPO, 'agents');
  if (arm === 'skill' && withAgents && existsSync(agentsDir)) {
    const target = join(cwd, '.claude', 'agents');
    mkdirSync(target, { recursive: true });
    for (const f of readdirSync(agentsDir).filter((n) => n.endsWith('.md'))) cpSync(join(agentsDir, f), join(target, f));
  }
  if (arm === 'skill' && mode === 'installed') {
    const target = join(cwd, '.claude', 'skills', suite.skill);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(suite.skillDir, target, { recursive: true });
    if (withClaudeMd) writeFileSync(join(cwd, 'CLAUDE.md'), `${CLAUDE_MD_LINE}\n`);
  }
  if (arm === 'skill' && mode === 'inject' && testCase.tools) cpSync(suite.skillDir, join(cwd, INJECT_SKILL_DIR), { recursive: true });
  return cwd;
}

async function runTrial({ testCase, suite, arm, rep, args, injected }) {
  const cwd = prepareCwd(testCase, suite, arm, args.mode, args.agents, args.claudeMd);
  const useInject = arm === 'skill' && args.mode === 'inject';
  // In installed mode the agent must be able to call the Skill tool to load the skill.
  // Both arms get the same tool list so the comparison stays fair.
  const caseTools = testCase.tools ?? '';
  const tools = args.mode === 'installed' && !/\bSkill\b/.test(caseTools)
    ? [caseTools, 'Skill'].filter(Boolean).join(',')
    : caseTools;
  const recordDir = projectRecordDir(cwd);
  const run = await runClaude({
    prompt: testCase.prompt,
    model: args.model,
    cwd,
    systemPrompt: args.mode === 'installed' ? undefined : NEUTRAL_SYSTEM_PROMPT,
    appendSystemPrompt: useInject ? injected + (testCase.tools ? INJECT_SKILL_DIR_NOTE : '') : undefined,
    tools,
    maxTurns: testCase.max_turns,
    timeoutMs: testCase.timeout_ms,
  });
  removeTrialRecords(recordDir);
  const checks = [];
  let judgeCostUsd = 0;
  if (!run.error) {
    for (const check of testCase.checks) {
      if (check.arms && !check.arms.includes(arm)) continue;
      const result = await runCheck(check, run, cwd, testCase.prompt);
      judgeCostUsd += result.judgeCostUsd ?? 0;
      checks.push({ type: check.type, label: check.label ?? check.criterion ?? check.pattern ?? check.type, skillMetric: Boolean(check.skill_metric), informational: Boolean(check.informational), metric: check.metric ?? null, ...result });
    }
  }
  const judgeFailure = checks.find((c) => c.judgeError);
  if (judgeFailure && !run.error) run.error = judgeFailure.detail;
  const passed = !run.error && checks.every((c) => c.pass || c.informational);
  return { caseId: testCase.id, arm, rep, cwd, passed, checks, judgeCostUsd, ...run };
}

// ---------- scheduling ----------
async function pool(tasks, limit, onDone) {
  const results = [];
  let index = 0;
  async function worker() {
    while (index < tasks.length) {
      const my = index++;
      results[my] = await tasks[my]();
      onDone(results[my]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

function claudeVersion() {
  return new Promise((res) => {
    const c = spawn('claude', ['--version']);
    let out = '';
    c.stdout.on('data', (d) => (out += d));
    c.on('close', () => res(out.trim()));
    c.on('error', () => res('unknown'));
  });
}

// ---------- main ----------
// Recompute a stored run's summary with the current cases file. No model is called.
function resummarizeFile(path, suite) {
  if (!path.endsWith('.json') || !existsSync(path)) throw new Error(`--resummarize needs an existing result .json file: ${path}`);
  const stored = JSON.parse(readFileSync(path, 'utf8'));
  if (!stored.meta || !Array.isArray(stored.trials)) throw new Error(`Not a benchmark result file: ${path}`);
  const result = resummarize(stored, suite, RUNNER_VERSION);
  writeFileSync(path, resultText(result));
  writeFileSync(path.replace(/\.json$/, '.md'), toMarkdown(result.summary, result.meta));
  const t = result.summary.totals;
  console.log(`${path}: without skill-defined checks ${(t.baseline.neutralPassRate * 100).toFixed(1)}% -> ${(t.skill.neutralPassRate * 100).toFixed(1)}%`);
}

async function main() {
  const args = parseArgs(process.argv);
  const suite = loadSuite(args.cases);
  if (args.resummarize) return resummarizeFile(args.resummarize, suite);
  const cases = suite.cases.filter((c) => !args.only || args.only.includes(c.id));
  if (!cases.length) throw new Error('No cases selected');
  const injected = buildInjectedSkillText(suite.skillDir, suite.include_references !== false);
  const plan = [];
  for (const testCase of cases) {
    for (let rep = 1; rep <= args.reps; rep++) {
      for (const arm of ['baseline', 'skill']) plan.push({ testCase, arm, rep });
    }
  }
  console.log(`${suite.skill}: ${cases.length} cases x ${args.reps} reps x 2 arms = ${plan.length} runs on ${args.model} (${args.mode}${args.claudeMd ? ', CLAUDE.md line in the skill arm' : ''})`);
  if (args.dryRun) return;

  let spent = 0;
  let done = 0;
  let limitReached = false;
  const tasks = plan.map((p) => async () => {
    // Once the account's usage limit is hit, every further call would fail the same way: stop instead of looping.
    if (limitReached) {
      return { caseId: p.testCase.id, arm: p.arm, rep: p.rep, error: 'skipped: usage limit reached', toolUses: [], passed: false };
    }
    if (spent > args.budgetUsd) {
      return { caseId: p.testCase.id, arm: p.arm, rep: p.rep, error: 'skipped: budget exhausted', toolUses: [], passed: false };
    }
    return runTrial({ ...p, suite, args, injected });
  });
  const trials = await pool(tasks, args.concurrency, (t) => {
    spent += (t.costUsd ?? 0) + (t.judgeCostUsd ?? 0);
    done++;
    if (isUsageLimitError(t.error)) limitReached = true;
    const status = t.error ? `ERROR ${t.error.slice(0, 80)}` : t.passed ? 'pass' : 'FAIL';
    console.log(`[${done}/${plan.length}] ${t.caseId} ${t.arm}#${t.rep} ${status} out=${t.outputTokens ?? '-'} $${spent.toFixed(3)}`);
  });

  const meta = { date: new Date().toISOString(), runnerVersion: RUNNER_VERSION, model: args.model, judgeModel: JUDGE_MODEL, mode: args.mode, agentsInstalled: args.agents, claudeMdLine: args.claudeMd ? CLAUDE_MD_LINE : null, reps: args.reps, claudeVersion: await claudeVersion() };
  meta.models = [...new Set(trials.flatMap((t) => t.models ?? []))].sort();
  const summary = summarize(trials, suite);
  mkdirSync(args.out, { recursive: true });
  const stamp = `${meta.date.slice(0, 16).replace(':', '')}-${args.model}-${args.mode}${args.agents ? '-agents' : ''}${args.claudeMd ? '-claudemd' : ''}`;
  // Temp paths are machine-specific noise; drop them from the committed record.
  const publicTrials = trials.map(({ cwd, ...rest }) => rest);
  writeFileSync(join(args.out, `${stamp}.json`), resultText({ meta, summary, trials: publicTrials }));
  writeFileSync(join(args.out, `${stamp}.md`), toMarkdown(summary, meta));
  console.log('\n' + toMarkdown(summary, meta));
}

// The text of a result file. Home folders are scrubbed in the decoded values first (an escaped
// newline in JSON source would hide one), then this machine's own paths in the text.
const resultText = (result) => scrubPaths(JSON.stringify(scrubHomeValues(result), null, 2));

// Machine paths (temp folders, home folder) and account notices must not end up in committed results.
function scrubPaths(text) {
  const temps = [tmpdir()];
  try { temps.push(realpathSync(tmpdir())); } catch { /* keep the plain path */ }
  let out = text;
  for (const p of [...new Set(temps)].sort((a, b) => b.length - a.length)) out = out.split(p.replace(/\/$/, '')).join('$TMPDIR');
  out = scrubAccountNotices(out.split(homedir()).join('~'));
  return out
    .replace(/\/(?:private\/)?var\/folders\/[^\s"']+?\/T(?=\/)/g, '$TMPDIR')
    // Claude Code's sandbox temp folder: tmp/claude-<uid>/<encoded trial path>
    .replace(/\/(?:private\/)?tmp\/claude-\d+\/[^\s"'\\/]*/g, '$TMPDIR');
}

main().catch((err) => {
  console.error(`run.mjs: ${err.message}`);
  process.exit(1);
});
