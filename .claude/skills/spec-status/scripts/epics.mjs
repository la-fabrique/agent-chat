import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const STATUSES = ['todo', 'in progress', 'done'];

// Limited to what spec sheets need ("key: value" and "[a, b]" lists), to avoid a YAML dependency.
function parseFrontmatter(text) {
    const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) return undefined;
    const data = {};
    for (const line of match[1].split('\n')) {
        const entry = line.replace(/\s+#.*$/, '').match(/^([\w-]+):\s*(.*)$/);
        if (!entry) continue;
        const value = entry[2].trim();
        data[entry[1]] = value.startsWith('[')
            ? value
                  .slice(1, -1)
                  .split(',')
                  .map(item => item.trim())
                  .filter(Boolean)
            : value;
    }
    return data;
}

function bullets(text, title) {
    const section = text.split(/^## /m).find(part => part.trim().toLowerCase().startsWith(title));
    if (!section) return [];
    return section
        .split('\n')
        .filter(line => /^\s*-\s+/.test(line))
        .map(line => line.replace(/^\s*-\s+/, '').trim())
        .filter(line => line && line !== '...' && line !== '…');
}

// Comparable between the spec sheet and the Rule: lines (no final period, no extra spaces).
export const ruleLabel = text =>
    text
        .replace(/\s+/g, ' ')
        .replace(/[.\s]+$/, '')
        .trim();

export function readEpics(epicsDir) {
    if (!existsSync(epicsDir)) return [];
    return readdirSync(epicsDir, { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(entry => {
            const dir = join(epicsDir, entry.name);
            const specFile = `_${entry.name}.spec.md`;
            const specPath = join(dir, specFile);
            const features = readdirSync(dir)
                .filter(file => file.endsWith('.feature'))
                .sort();
            // Only the features are played: editing the sheet (its status) does not make the results stale.
            const lastChange = Math.max(0, ...features.map(f => mtime(join(dir, f))));
            if (!existsSync(specPath)) return { slug: entry.name, specFile, features, lastChange };
            const text = readFileSync(specPath, 'utf8');
            return {
                slug: entry.name,
                specFile,
                features,
                lastChange,
                meta: parseFrontmatter(text),
                rules: bullets(text, 'business rules'),
                questions: bullets(text, 'open questions')
            };
        });
}

const mtime = path => (existsSync(path) ? statSync(path).mtimeMs : 0);

// Decision files are titled "# 000n.".
export function readAdrNumbers(architectureDir) {
    const dir = join(architectureDir, 'decisions');
    if (!existsSync(dir)) return new Set();
    return new Set(
        readdirSync(dir)
            .filter(file => file.endsWith('.md'))
            .map(file => readFileSync(join(dir, file), 'utf8').match(/^#\s+(\d+)\./m)?.[1])
            .filter(Boolean)
            .map(Number)
    );
}

export function readPackages(root) {
    const path = join(root, 'packages/archetypes.json');
    return existsSync(path) ? new Set(Object.keys(JSON.parse(readFileSync(path, 'utf8')))) : new Set();
}

// design/roadmap.md format: "## Product", then its milestones "### Xn. Title" in order, each with the milestones
// of other products it requires ("Requires:"), the hypotheses cited (Hn) and the bullets after "Epics:".
export function readRoadmap(path) {
    const roadmap = new Map();
    if (!existsSync(path)) return roadmap;
    for (const productSection of readFileSync(path, 'utf8').split(/^## /m).slice(1)) {
        const product = productSection.split('\n', 1)[0].trim();
        for (const section of productSection.split(/^### /m).slice(1)) {
            const heading = section.match(/^([A-Z]\d+)\.\s+(.*)/);
            if (!heading) continue;
            const list = section.split(/^Epics\s*:\s*$/m)[1] ?? '';
            const epics = list
                .split('\n')
                .filter(line => /^\s*-\s+/.test(line))
                .map(line => line.replace(/^\s*-\s+/, '').trim());
            const paragraph = name => section.match(new RegExp(`^${name}\\s*:([\\s\\S]*?)(?:\\n\\s*\\n|$)`, 'm'))?.[1] ?? '';
            const hypotheses = [...new Set(paragraph('Hypotheses to resolve').match(/\bH\d+\b/g) ?? [])];
            const requires = [...new Set(paragraph('Requires').match(/\b[A-Z]\d+\b/g) ?? [])];
            roadmap.set(heading[1], { id: heading[1], title: heading[2].trim(), product, order: roadmap.size, epics, hypotheses, requires });
        }
    }
    return roadmap;
}
