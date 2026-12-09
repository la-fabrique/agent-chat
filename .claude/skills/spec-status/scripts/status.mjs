#!/usr/bin/env node
// Progress is computed from the Cucumber scenarios, never typed by hand, so it cannot claim more than the evidence.
// Usage: node .claude/skills/spec-status/scripts/status.mjs [epic…]   exit code 1 on a consistency error (warnings do not block)
// A scenario is done when it passes through the API and, if tagged @e2e, in the browser too; a @ui-only scenario, about
// what only the browser does, passes in the browser alone.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkEpic, checkMilestoneOrder, pendingReason } from './checks.mjs';
import { mergeRuns, readEpicRuns, readResults, simulate } from './cucumber.mjs';
import { readAdrNumbers, readEpics, readPackages, readRoadmap } from './epics.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const epicsDir = join(root, 'design/epics');
const testPackageDir = join(root, 'packages/dev-test-agent');
const outputPath = join(root, 'design/status.md');
const roadmapPath = join(root, 'design/roadmap.md');

const args = process.argv.slice(2);
const only = args.filter(arg => !arg.startsWith('--'));

const ICONS = { passed: '✅', failed: '❌', ready: '⚪', todo: '⏳', incomplete: '⚠️' };
const UI_ICONS = { passed: '✅', failed: '❌', absent: '⏳' };
// Next to the tables that use them: a sentence for the summary, a table for the icons of the details.
const DONE_RULE =
    'A scenario is done when it passes through the API and, if it is `@e2e`, in the browser; a `@ui-only` scenario, in the browser alone.';
const ICON_LEGEND = [
    '| Icon | API | Browser 🌐 (`@e2e` scenarios) |',
    '|---|---|---|',
    '| ✅ | passes | passes |',
    '| ❌ | fails | fails |',
    '| ⚪ | implemented, not run yet | — |',
    '| ⏳ | to do (`@todo`) | no browser evidence |',
    '| ⚠️ | steps without a step definition, without `@todo` | — |'
];
const WEB_APPS = Object.entries(JSON.parse(readFileSync(join(root, 'packages/archetypes.json'), 'utf8')))
    .filter(([, archetype]) => archetype === 'web-app')
    .map(([pkg]) => pkg);

// The real result wins; without it, the dry run tells. A @ui-only scenario has nothing to prove through the API: the
// browser's result stands for both.
function stateOf(scenario, results, uiState) {
    if (scenario.tags.includes('@todo')) return 'todo';
    if (scenario.tags.includes('@ui-only')) return uiState === 'passed' || uiState === 'failed' ? uiState : 'ready';
    if (scenario.missingSteps > 0) return 'incomplete';
    const result = results?.results.get(scenario.key);
    return result === 'passed' || result === 'failed' ? result : 'ready';
}

// undefined when the scenario needs no browser evidence.
function uiStateOf(scenario, uiResults) {
    if (!scenario.tags.includes('@e2e') || scenario.tags.includes('@todo')) return undefined;
    const result = uiResults.get(scenario.key);
    return result === 'passed' || result === 'failed' ? result : 'absent';
}

function count(scenarios) {
    const counts = { passed: 0, failed: 0, ready: 0, todo: 0, incomplete: 0, done: 0, e2e: 0, e2ePassed: 0 };
    for (const scenario of scenarios) {
        counts[scenario.state] += 1;
        if (scenario.uiState) counts.e2e += 1;
        if (scenario.uiState === 'passed') counts.e2ePassed += 1;
        if (scenario.state === 'passed' && (!scenario.uiState || scenario.uiState === 'passed')) counts.done += 1;
    }
    return counts;
}

const ratio = (counts, total) => `${counts.done}/${total}`;
const browser = counts => (counts.e2e ? `${counts.e2ePassed}/${counts.e2e}` : '—');
const visibleTags = tags =>
    tags
        .filter(tag => tag !== '@todo')
        .map(tag => `\`${tag}\``)
        .join(' ');

function renderEpic(epic, scenarios, files, check) {
    const counts = count(scenarios);
    const meta = epic.meta ?? {};
    // The heading carries the counts, so its generated anchor would change at each run.
    const lines = [
        `<a id="${epic.slug}"></a>`,
        '',
        `### ${meta.name ?? epic.slug} — ${ratio(counts, scenarios.length)}`,
        '',
        `Folder \`design/epics/${epic.slug}/\` · milestone ${meta.milestone ?? '?'} · status ${meta.status ?? '?'} · priority ${meta.priority ?? '?'} · ADR ${(meta.adr ?? []).join(', ') || '—'}`,
        '',
        '| Feature | Done | ✅ | ❌ | ⚪ | ⏳ | ⚠️ | 🌐 |',
        '|---|---|---|---|---|---|---|---|'
    ];
    for (const path of epic.features) {
        const own = scenarios.filter(s => s.path === `${epic.slug}/${path}`);
        const c = count(own);
        const name = files.get(`${epic.slug}/${path}`)?.feature || path;
        lines.push(
            `| ${name} (\`${path}\`) | ${ratio(c, own.length)} | ${c.passed} | ${c.failed} | ${c.ready} | ${c.todo} | ${c.incomplete} | ${browser(c)} |`
        );
    }
    for (const path of epic.features) {
        const own = scenarios.filter(s => s.path === `${epic.slug}/${path}`);
        lines.push('', `#### ${files.get(`${epic.slug}/${path}`)?.feature || path}`, '');
        if (own.length === 0) lines.push('_No scenario._');
        let rule;
        for (const scenario of own) {
            if (scenario.rule !== rule) {
                rule = scenario.rule;
                if (rule) lines.push('', `**Rule: ${rule}**`, '');
            }
            const ui = scenario.uiState ? ` · 🌐${UI_ICONS[scenario.uiState]}` : '';
            lines.push(`- ${ICONS[scenario.state]}${ui} ${scenario.name} ${visibleTags(scenario.tags)}`.trimEnd());
        }
    }
    if (epic.questions?.length) lines.push('', '#### Open questions', '', ...epic.questions.map(q => `- ${q}`));
    if (check.errors.length || check.warnings.length) {
        lines.push('', '#### Alerts', '', ...check.errors.map(e => `- ⛔ ${e}`), ...check.warnings.map(w => `- ⚠️ ${w}`));
    }
    return { lines, counts, total: scenarios.length };
}

const allEpics = readEpics(epicsDir);
const epics = allEpics.filter(epic => only.length === 0 || only.includes(epic.slug));
const roadmap = readRoadmap(roadmapPath);
const refs = {
    adrs: readAdrNumbers(join(root, 'design/architecture')),
    packages: readPackages(root),
    roadmap
};
const { files, scenarios, errors: parseErrors } = await simulate(testPackageDir, epicsDir);
// Counted runs: the full run, the @slow run, and the runs that play whole epics to close a spec run
// (npm run stack:verify -- <milestone|epic>). Targeted runs (reports/partial) play only a part: never counted.
const reportsDir = join(testPackageDir, 'reports');
const fullResults = readResults(join(reportsDir, 'cucumber.ndjson'));
const slowResults = readResults(join(reportsDir, 'slow/cucumber.ndjson'));
const epicResults = readEpicRuns(join(reportsDir, 'epics'), epic => join(epic, 'cucumber.ndjson'));
const results = mergeRuns([fullResults, slowResults, ...epicResults]);
// Within a web-app, the most recent run wins; across web-apps, a failure wins over a pass, a pass over a skip: each
// web-app only plays the scenarios it has steps for.
const uiResults = new Map();
const uiAt = new Map();
const uiEpicRuns = [];
for (const app of WEB_APPS) {
    const reports = join(root, 'packages', app, 'playwright-report');
    const appEpicRuns = readEpicRuns(join(reports, 'epics'), epic => epic);
    uiEpicRuns.push(...appEpicRuns);
    const merged = mergeRuns([readResults(join(reports, 'epics.ndjson')), ...appEpicRuns]);
    for (const [key, status] of merged?.results ?? []) {
        const previous = uiResults.get(key);
        if (previous === 'failed' || (status === 'skipped' && previous)) continue;
        uiResults.set(key, status);
        uiAt.set(key, merged.at.get(key));
    }
}
for (const scenario of scenarios) {
    scenario.uiState = uiStateOf(scenario, uiResults);
    scenario.state = stateOf(scenario, results, scenario.uiState);
}

// The latest run of each epic played whole, API and browser together.
const lastEpicRuns = new Map();
for (const run of [...epicResults, ...uiEpicRuns]) {
    if (run.startedAt > (lastEpicRuns.get(run.epic) ?? 0)) lastEpicRuns.set(run.epic, run.startedAt);
}
const runInfo = results
    ? [
          fullResults && `Last real run: ${fullResults.startedAt.toLocaleString('en-GB')}.`,
          lastEpicRuns.size > 0 &&
              `Epics played whole (\`npm run stack:verify -- <milestone|epic>\`): ${[...lastEpicRuns].map(([epic, at]) => `${epic} ${at.toLocaleString('en-GB')}`).join(', ')}.`,
          slowResults
              ? `\`@slow\` scenarios: ${slowResults.startedAt.toLocaleString('en-GB')}.`
              : '`@slow` scenarios never run on their own: they turn ⚪ (`npm run spec:pull` brings those of the last CI run).'
      ]
          .filter(Boolean)
          .join(' ')
    : 'No real run: implemented scenarios stay ⚪ (`npm run stack:verify -- <milestone|epic>`, or `npm run spec:pull` for the reports of the last CI run).';
// The oldest of the latest results of an epic's scenarios: the epic is fresh only if all were played after its change.
function lastRunOf(own) {
    const times = own.flatMap(s => [results?.at.get(s.key), uiAt.get(s.key)]).filter(Boolean);
    return times.length ? new Date(Math.min(...times)) : undefined;
}
const summary = [];
const details = [];
// A repository without epics may still have a roadmap without milestones.
if (roadmap.size === 0 && epics.length > 0) parseErrors.push('design/roadmap.md missing or without a milestone "### Xn. Title" under a "## Product"');
let errorCount = parseErrors.length;
// An earlier milestone is judged on its evidence, not on declared statuses.
const remaining = epic => {
    const own = scenarios.filter(s => s.path.startsWith(`${epic.slug}/`));
    return own.length - count(own).done;
};
for (const epic of epics) {
    const own = scenarios.filter(s => s.path.startsWith(`${epic.slug}/`));
    const ownResults = results && { results: results.results, startedAt: lastRunOf(own) };
    const check = checkEpic(epic, { files, scenarios: own, results: ownResults, refs });
    check.warnings.push(...checkMilestoneOrder(epic, { allEpics, roadmap, remaining, targeted: only.length > 0 }));
    errorCount += check.errors.length;
    const rendered = renderEpic(epic, own, files, check);
    details.push('', ...rendered.lines);
    const c = rendered.counts;
    summary.push({ epic, c, total: rendered.total, check });
}
const milestoneOrder = epic => roadmap.get(epic.meta?.milestone ?? '')?.order ?? 99;
summary.sort((a, b) => milestoneOrder(a.epic) - milestoneOrder(b.epic) || Number(a.epic.meta?.priority ?? 99) - Number(b.epic.meta?.priority ?? 99));

// e.g. "▓▓▓▓▓▓░░░░ 5/8": one bar is read faster than eight counters.
const progress = (c, total) => {
    if (total === 0) return '—';
    const filled = Math.round((c.done / total) * 10);
    return `${'▓'.repeat(filled)}${'░'.repeat(10 - filled)} ${c.done}/${total}`;
};
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
// Only what blocks, in words, so a row never needs the legend.
function leftToDo(epic, c, check) {
    const left = [
        c.failed && plural(c.failed, 'failing scenario', 'failing scenarios'),
        c.incomplete && plural(c.incomplete, 'scenario without steps', 'scenarios without steps'),
        c.todo && plural(c.todo, 'scenario to implement', 'scenarios to implement'),
        c.ready && plural(c.ready, 'scenario to run', 'scenarios to run'),
        c.e2e - c.e2ePassed && plural(c.e2e - c.e2ePassed, 'browser evidence', 'browser evidence'),
        epic.questions?.length && plural(epic.questions.length, 'open question', 'open questions'),
        check.errors.length + check.warnings.length && plural(check.errors.length + check.warnings.length, 'alert', 'alerts')
    ].filter(Boolean);
    if (left.length === 0 && epic.meta?.status !== 'done') left.push('sheet to set to `done`');
    return left.length ? left.join(' · ') : '✅ ready';
}

// A milestone is reached when all its epics are written, "done", and all their scenarios pass.
function milestoneState(milestone) {
    const own = milestone.epics.map(name => allEpics.find(epic => epic.meta?.name === name));
    const done = milestone.epics.filter(name => !pendingReason(name, allEpics, remaining)).length;
    if (done === own.length) return 'reached';
    return own.some(epic => epic?.meta?.status === 'in progress' || epic?.meta?.status === 'done') ? 'in progress' : 'todo';
}

const epicRow = ({ epic, c, total, check }, label = epic.meta?.name ?? epic.slug) => `| [${label}](#${epic.slug}) | ${progress(c, total)} | ${leftToDo(epic, c, check)} |`;
const tableHead = ['| Epic | Progress | Left to do |', '|---|---|---|'];
// Epics planned by the roadmap without a sheet stay visible, "sheet to write".
const written = new Set(allEpics.map(epic => epic.meta?.name));
const table = [];
let product;
for (const milestone of roadmap.values()) {
    const rows = summary.filter(({ epic }) => epic.meta?.milestone === milestone.id).map(row => epicRow(row));
    if (!only.length) rows.push(...milestone.epics.filter(name => !written.has(name)).map(name => `| ${name} | — | sheet to write |`));
    if (rows.length === 0) continue;
    if (milestone.product !== product) table.push(`### ${(product = milestone.product)}`, '');
    table.push(`#### ${milestone.id} · ${milestone.title} — ${milestoneState(milestone)}`, '');
    const notes = [
        milestone.requires.length && `Requires: ${milestone.requires.map(id => `${id} (${roadmap.has(id) ? milestoneState(roadmap.get(id)) : 'missing'})`).join(', ')}.`,
        milestone.hypotheses.length && `Hypotheses to resolve: ${milestone.hypotheses.join(', ')}.`
    ].filter(Boolean);
    if (notes.length) table.push(notes.join(' '), '');
    table.push(...tableHead, ...rows, '');
}
const orphans = summary.filter(({ epic }) => !roadmap.has(epic.meta?.milestone ?? ''));
if (orphans.length) table.push('### Outside the roadmap', '', ...tableHead, ...orphans.map(row => epicRow(row, `${row.epic.meta?.name ?? row.epic.slug} (${row.epic.meta?.milestone ?? 'no milestone'})`)), '');

const parseLines = parseErrors.map(e => `- ⛔ ${e}`);
const document = [
    '# Epic progress',
    '',
    '> Generated by `npm run spec:status`: do not edit by hand.',
    '',
    runInfo,
    '',
    '## Milestones',
    '',
    DONE_RULE,
    '',
    ...table,
    ...(parseLines.length ? ['## Read errors', '', ...parseLines, ''] : []),
    '## Detail by epic',
    '',
    ...ICON_LEGEND,
    ...details,
    ''
].join('\n');
if (only.length === 0) writeFileSync(outputPath, document);

console.log(runInfo);
console.log(table.join('\n'));
for (const line of parseLines) console.log(line);
for (const { epic, check } of summary) {
    for (const e of check.errors) console.log(`⛔ ${epic.slug}: ${e}`);
    for (const w of check.warnings) console.log(`⚠️  ${epic.slug}: ${w}`);
}
if (only.length === 0) console.log(`Detail: ${relative(process.cwd(), outputPath)}`);
if (errorCount > 0) process.exit(1);
