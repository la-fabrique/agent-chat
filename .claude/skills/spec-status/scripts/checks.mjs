// Error: breaks the real run or a reference, or claims "done" without evidence. Warning: a gap to handle, not blocking.
import { ruleLabel, STATUSES } from './epics.mjs';

const tagNumbers = (tags, prefix) =>
    tags
        .map(tag => tag.match(new RegExp(`^@${prefix}-(\\d+)$`))?.[1])
        .filter(Boolean)
        .map(Number);

export function checkEpic(epic, { files, scenarios, results, refs }) {
    const errors = [];
    const warnings = [];
    if (!epic.meta) {
        errors.push(epic.rules ? `${epic.specFile}: front matter missing` : `${epic.specFile} missing`);
    } else {
        if (!epic.meta.name) errors.push(`${epic.specFile}: "name" missing`);
        if (!STATUSES.includes(epic.meta.status)) errors.push(`${epic.specFile}: status "${epic.meta.status ?? ''}" not in ${STATUSES.join(', ')}`);
        if (!/^\d+$/.test(epic.meta.priority ?? '')) errors.push(`${epic.specFile}: "priority" must be an integer`);
        const milestone = refs.roadmap.get(epic.meta.milestone ?? '');
        if (!epic.meta.milestone) errors.push(`${epic.specFile}: "milestone" missing`);
        else if (!milestone) errors.push(`${epic.specFile}: milestone "${epic.meta.milestone}" not in design/roadmap.md`);
        else if (!milestone.epics.includes(epic.meta.name ?? ''))
            warnings.push(`${epic.specFile}: "${epic.meta.name}" not among the epics of milestone ${milestone.id} in design/roadmap.md`);
        for (const adr of epic.meta.adr ?? []) {
            if (!refs.adrs.has(Number(String(adr).replace(/\D/g, '')))) errors.push(`${epic.specFile}: unknown ADR ${adr}`);
        }
        for (const pkg of epic.meta.packages ?? []) {
            if (!refs.packages.has(pkg)) warnings.push(`${epic.specFile}: unknown package "${pkg}"`);
        }
    }

    // Each business rule of the spec sheet is a Rule: of a .feature, and the other way round.
    const featureRules = new Map();
    for (const path of epic.features) {
        for (const rule of files.get(`${epic.slug}/${path}`)?.rules ?? []) featureRules.set(ruleLabel(rule), path);
    }
    const specRules = new Set((epic.rules ?? []).map(ruleLabel));
    for (const rule of specRules) {
        if (!featureRules.has(rule)) warnings.push(`rule without a Rule: in the features: "${rule}"`);
    }
    for (const [rule, path] of featureRules) {
        if (!specRules.has(rule)) warnings.push(`${path}: Rule: missing from the business rules of the sheet: "${rule}"`);
    }

    for (const path of epic.features) {
        const file = files.get(`${epic.slug}/${path}`);
        if (!file?.scenarios) warnings.push(`${path}: no scenario`);
    }

    for (const scenario of scenarios) {
        const at = `${scenario.path}:${scenario.line}`;
        const todo = scenario.tags.includes('@todo');
        const uiOnly = scenario.tags.includes('@ui-only');
        if (uiOnly && !scenario.tags.includes('@e2e')) errors.push(`${at} "${scenario.name}": @ui-only without @e2e has no proof at all`);
        // A @ui-only scenario has its steps in the browser proofs only.
        if (!todo && !uiOnly && scenario.missingSteps > 0)
            errors.push(`${at} "${scenario.name}": ${scenario.missingSteps} step(s) without a step definition; add @todo or write the steps`);
        if (todo && scenario.missingSteps === 0) warnings.push(`${at} "${scenario.name}": all steps have a step definition; remove @todo?`);
        for (const n of tagNumbers(scenario.tags, 'ADR')) if (!refs.adrs.has(n)) errors.push(`${at}: unknown @ADR-${n}`);
        if (results?.results.get(scenario.key) === 'failed') warnings.push(`${at} "${scenario.name}": fails in the last run`);
        if (scenario.uiState === 'failed') warnings.push(`${at} "${scenario.name}": fails in the browser`);
        if (scenario.uiState === 'absent')
            warnings.push(`${at} "${scenario.name}": @e2e without browser evidence (steps in e2e/steps/, then npm run stack:verify -- ${epic.slug})`);
    }

    const done = scenarios.length > 0 && scenarios.every(s => s.state === 'passed' && (!s.uiState || s.uiState === 'passed'));
    if (epic.meta?.status === 'done' && !done) errors.push('status "done" while some scenarios do not pass');
    if (results?.startedAt && epic.lastChange > results.startedAt.getTime())
        warnings.push(`features changed after the last run of the epic: results to refresh (npm run stack:verify -- ${epic.slug})`);
    return { errors, warnings };
}

// The declared status is not enough: an epic is done only when its sheet is written, "done", and all its scenarios
// are done.
export function pendingReason(name, allEpics, remaining) {
    const epic = allEpics.find(other => other.meta?.name === name);
    if (!epic) return 'to write';
    if (epic.meta?.status !== 'done') return epic.meta?.status ?? 'no status';
    const left = remaining(epic);
    return left > 0 ? `done, but ${left} scenario(s) do not pass` : undefined;
}

// Targeting an epic (argument of spec:status) is enough to warn: the alert must come before writing or coding,
// not once the epic has started. Milestones are ordered within a product; across products, only "Requires" counts.
export function checkMilestoneOrder(epic, { allEpics, roadmap, remaining, targeted }) {
    const milestone = roadmap.get(epic.meta?.milestone ?? '');
    if (!milestone) return [];
    if (!targeted && !['in progress', 'done'].includes(epic.meta?.status ?? '')) return [];
    const unknown = milestone.requires.filter(id => !roadmap.has(id));
    const pending = [...roadmap.values()]
        .filter(earlier => (earlier.product === milestone.product && earlier.order < milestone.order) || milestone.requires.includes(earlier.id))
        .flatMap(earlier =>
            earlier.epics.flatMap(name => {
                const reason = pendingReason(name, allEpics, remaining);
                return reason ? [`${earlier.id} "${name}" (${reason})`] : [];
            })
        );
    return [
        ...(unknown.length ? [`milestone ${milestone.id}: requires ${unknown.join(', ')}, not in design/roadmap.md`] : []),
        ...(pending.length ? [`milestone ${milestone.id} started before the milestones that precede it or that it requires are done: ${pending.join(', ')}`] : [])
    ];
}
