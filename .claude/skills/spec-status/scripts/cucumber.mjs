// Uses the Cucumber of packages/dev-test-agent: its steps are the reference for whether a phrase is implemented.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';

// Same path whatever the mount point (local, container).
export function epicPath(uri) {
    return uri.match(/(?:^|\/)epics\/(.+)$/)?.[1];
}

// Stable between the dry run and the real run, so their results can be joined.
const keyOf = pickle => `${epicPath(pickle.uri)}:${pickle.location?.line}:${pickle.name}`;

function indexDocument(doc, files, scenarioRule) {
    const path = epicPath(doc.uri);
    if (!path) return;
    const file = { path, feature: doc.feature?.name ?? '', tags: names(doc.feature?.tags), rules: [], scenarios: 0 };
    files.set(path, file);
    const visit = (children, rule) => {
        for (const child of children ?? []) {
            if (child.rule) {
                file.rules.push(child.rule.name.trim());
                visit(child.rule.children, child.rule.name.trim());
            } else if (child.scenario) {
                file.scenarios += 1;
                scenarioRule.set(child.scenario.id, rule);
            }
        }
    };
    visit(doc.feature?.children, undefined);
}

const names = tags => (tags ?? []).map(tag => tag.name);

export async function simulate(testPackageDir, epicsDir) {
    const require = createRequire(join(testPackageDir, 'package.json'));
    let api;
    try {
        api = await import(pathToFileURL(require.resolve('@cucumber/cucumber/api')).href);
    } catch {
        throw new Error(`Cucumber not found: run npm ci in ${testPackageDir}`);
    }
    const { runConfiguration } = await api.loadConfiguration(
        {
            file: false,
            provided: { paths: [`${epicsDir}/**/*.feature`], import: ['steps/**/*.ts'], dryRun: true, format: [] }
        },
        { cwd: testPackageDir }
    );
    const files = new Map();
    const scenarioRule = new Map();
    const pickles = new Map();
    const scenarios = new Map();
    const errors = [];
    const sink = new Writable({ write: (_chunk, _encoding, done) => done() });
    await api.runCucumber(runConfiguration, { cwd: testPackageDir, stdout: sink, stderr: sink }, envelope => {
        if (envelope.gherkinDocument) indexDocument(envelope.gherkinDocument, files, scenarioRule);
        if (envelope.parseError) errors.push(`${envelope.parseError.source?.uri}: ${envelope.parseError.message}`);
        if (envelope.pickle) pickles.set(envelope.pickle.id, envelope.pickle);
        if (envelope.testCase) {
            const pickle = pickles.get(envelope.testCase.pickleId);
            const path = pickle && epicPath(pickle.uri);
            if (!path) return;
            const steps = envelope.testCase.testSteps.filter(step => step.pickleStepId);
            scenarios.set(keyOf(pickle), {
                key: keyOf(pickle),
                path,
                line: pickle.location?.line,
                name: pickle.name,
                rule: scenarioRule.get(pickle.astNodeIds[0]),
                tags: names(pickle.tags),
                missingSteps: steps.filter(step => step.stepDefinitionIds.length !== 1).length
            });
        }
    });
    return { files, scenarios: [...scenarios.values()], errors };
}

// The worst step status wins.
function caseStatus(statuses) {
    if (statuses.some(s => ['FAILED', 'AMBIGUOUS', 'UNDEFINED', 'PENDING', 'UNKNOWN'].includes(s))) return 'failed';
    if (statuses.length > 0 && statuses.every(s => s === 'PASSED')) return 'passed';
    return 'skipped';
}

// A missing file means no real run yet.
export function readResults(ndjsonPath) {
    let text;
    try {
        text = readFileSync(ndjsonPath, 'utf8');
    } catch {
        return undefined;
    }
    const pickles = new Map();
    const cases = new Map();
    const started = new Map();
    const statuses = new Map();
    const results = new Map();
    let startedAt;
    for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        const envelope = JSON.parse(line);
        if (envelope.testRunStarted) startedAt = new Date(Number(envelope.testRunStarted.timestamp.seconds) * 1000);
        if (envelope.pickle) pickles.set(envelope.pickle.id, envelope.pickle);
        if (envelope.testCase) cases.set(envelope.testCase.id, envelope.testCase.pickleId);
        if (envelope.testCaseStarted) started.set(envelope.testCaseStarted.id, envelope.testCaseStarted.testCaseId);
        if (envelope.testStepFinished) {
            const id = envelope.testStepFinished.testCaseStartedId;
            statuses.set(id, [...(statuses.get(id) ?? []), envelope.testStepFinished.testStepResult.status]);
        }
        // Only the last attempt counts: a retried attempt is replaced by the next one.
        if (envelope.testCaseFinished && !envelope.testCaseFinished.willBeRetried) {
            const pickle = pickles.get(cases.get(started.get(envelope.testCaseFinished.testCaseStartedId)));
            if (pickle && epicPath(pickle.uri)) {
                results.set(keyOf(pickle), caseStatus(statuses.get(envelope.testCaseFinished.testCaseStartedId) ?? []));
            }
        }
    }
    return { startedAt: startedAt ?? statSync(ndjsonPath).mtime, results };
}

// The reports of a folder, one per epic (npm run stack:verify -- <milestone|epic>), each with the epic it played.
export function readEpicRuns(dir, fileOf) {
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
        .map(epic => ({ epic: epic.replace(/\.ndjson$/, ''), run: readResults(join(dir, fileOf(epic))) }))
        .filter(({ run }) => run)
        .map(({ epic, run }) => ({ ...run, epic }));
}

// Scenario by scenario, the most recent run wins: a run that played only some epics leaves the results of the others
// in place, and a scenario it skipped keeps its earlier result. undefined when no run exists.
export function mergeRuns(runs) {
    const played = runs.filter(Boolean).sort((a, b) => a.startedAt - b.startedAt);
    if (played.length === 0) return undefined;
    const results = new Map();
    const at = new Map();
    for (const run of played) {
        for (const [key, status] of run.results) {
            if (status === 'skipped' && results.has(key)) continue;
            results.set(key, status);
            at.set(key, run.startedAt);
        }
    }
    return { results, at };
}
