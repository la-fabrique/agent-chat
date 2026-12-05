#!/usr/bin/env node
// Usage: node scripts/architecture/check-overview.mjs
// Keeps design/architecture/overview.md in step with the decisions and the C4 model: what it cannot see (whether a
// principle still says what its decision says) stays with the author, through .claude/rules/c4-docs.md.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const architecture = join(root, 'design/architecture');
const overview = readFileSync(join(architecture, 'overview.md'), 'utf8');

const statusOf = file => /^status:\s*(\S+)/m.exec(readFileSync(join(architecture, 'decisions', file), 'utf8'))?.[1];
const decisions = readdirSync(join(architecture, 'decisions'))
    .filter(file => /^\d{4}-.+\.md$/.test(file))
    .map(file => ({ file, status: statusOf(file) }));

const workspace = JSON.parse(readFileSync(join(architecture, 'workspace.json'), 'utf8'));
const viewKeys = [workspace, ...(workspace.include ?? []).map(path => JSON.parse(readFileSync(join(architecture, path), 'utf8')))]
    .flatMap(part => part.views ?? [])
    .map(view => view.key);

const links = [...overview.matchAll(/\]\(([^)#\s]*)(#[^)\s]*)?\)/g)].map(([, path, anchor]) => ({ path, anchor }));
const linkedDecisions = new Set(links.filter(link => link.path.startsWith('decisions/')).map(link => link.path.slice(10)));
const linkedViews = new Set(links.filter(link => link.path === 'workspace.html' && link.anchor).map(link => link.anchor.slice(1)));

const problems = [
    ...decisions
        .filter(({ file, status }) => status === 'accepted' && !linkedDecisions.has(file))
        .map(({ file }) => `accepted decision not linked (a principle, a risk or an open point): decisions/${file}`),
    ...decisions
        .filter(({ file, status }) => status === 'superseded' && linkedDecisions.has(file))
        .map(({ file }) => `superseded decision still linked, link the one that replaces it: decisions/${file}`),
    ...[...linkedViews].filter(key => !viewKeys.includes(key)).map(key => `link to a view that does not exist: workspace.html#${key}`),
    ...links
        .filter(link => link.path && !/^[a-z]+:/.test(link.path) && !existsSync(join(architecture, link.path)))
        .map(link => `link to a missing file: ${link.path}`),
    ...[...overview.matchAll(/```[^\n]*\n([\s\S]*?)```/g)]
        .filter(([, body]) => /[─│┌└├▶◀]/.test(body))
        .map(() => 'diagram drawn in text: model it as a view of workspace.json (skill c4-design) and link it')
];

if (problems.length > 0) {
    console.error(`design/architecture/overview.md out of date:\n${problems.map(problem => `  - ${problem}`).join('\n')}`);
    process.exit(1);
}
console.log('design/architecture/overview.md: up to date');
