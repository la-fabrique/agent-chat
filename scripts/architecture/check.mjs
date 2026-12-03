#!/usr/bin/env node
// Usage:
//   node scripts/architecture/check.mjs [package…]       given packages, or all
//   node scripts/architecture/check.mjs --changed        packages changed since the last commit
//   node scripts/architecture/check.mjs --only=dependencies <package>
//                                                        some steps only (post-edit hook)
//   node scripts/architecture/check.mjs --update-baseline [package…]
//                                                        rewrites the baselines (reserved to the human)
// The baselines (architecture-baseline.json, .dependency-cruiser-known-violations.json) freeze existing debt:
// it may shrink, never grow.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const bin = name => join(root, 'node_modules/.bin', name);

const SIZE_LIMITS = { ts: 300, tsx: 250, go: 300, test: 500 };
const TEST_FILE = /(^|\/)(test|e2e|steps)\/|\.test\.tsx?$|\.spec\.tsx?$|_test\.go$/;

const ARCHETYPES = {
    'domain-service': {
        lang: 'ts',
        depcruise: 'domain-service',
        dirs: ['src', 'test'],
        unitTests: true,
        layout: /^src\/(main\.ts|shared\/.+|[^/]+\/(domain|application|adapters)\/.+|[^/]+\/index\.ts)$/,
        layoutHint: 'src/<module>/(domain|application|adapters)/, src/<module>/index.ts, src/shared/ ou src/main.ts'
    },
    'web-app': {
        lang: 'ts',
        depcruise: 'web-app',
        dirs: ['src', 'e2e'],
        layout: /^src\/(main\.tsx|app\/.+|features\/[^/]+\/(ui|model)\/.+|features\/[^/]+\/index\.tsx?|shared\/(api|ui|model)\/.+)$/,
        layoutHint: 'src/app/, src/features/<feature>/(ui|model)/, src/features/<feature>/index.ts, src/shared/(api|ui|model)/ ou src/main.tsx'
    },
    'go-service': {
        lang: 'go',
        layoutFiles: /\.go$/,
        layout: /^(cmd\/[^/]+\/main\.go|internal\/[^/]+\/[^/]+\.go)$/,
        layoutHint: 'cmd/<package>/main.go ou internal/<extension>/'
    },
    'test-double': { lang: 'ts', depcruise: 'node-package', dirs: ['src'] },
    'acceptance-tests': {
        lang: 'ts',
        depcruise: 'node-package',
        dirs: ['steps', 'cli'],
        patterns: [
            {
                name: 'fetch-in-steps',
                files: /^steps\/.+\.steps\.ts$/,
                regex: /\bfetch\(/g,
                hint: 'un fichier de steps appelle un client de steps/clients/ (ou world.ts), jamais fetch directement'
            }
        ]
    },
    config: { lang: 'config' },
    'static-site': { lang: 'config' }
};

const archetypes = JSON.parse(readFileSync(join(root, 'packages/archetypes.json'), 'utf8'));

const sourceFiles = (dir, extensions) => {
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { recursive: true, withFileTypes: false })
        .map(f => join(dir, String(f)))
        .filter(f => !/(^|\/)(node_modules|dist|reports|test-results)(\/|$)/.test(f))
        .filter(f => extensions.some(e => f.endsWith(e)) && statSync(f).isFile());
};

const run = (command, args, cwd = root) => {
    const r = spawnSync(command, args, { cwd, encoding: 'utf8' });
    if (r.error) return { ok: false, output: `${command} : ${r.error.message}` };
    return { ok: r.status === 0, output: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() };
};

// Irrelevant dependency-cruiser warning: TypeScript is parsed by swc.
const withoutTscWarning = output => output.replace(/‼ missing-tsc-transpiler:[\s\S]*?stable\.\n?/, '').trim();

const measure = (pkg, spec) => {
    const dir = join(root, 'packages', pkg);
    const extensions = ['.ts', '.tsx', '.mjs', '.go'];
    const files = sourceFiles(dir, extensions).map(f => relative(dir, f));
    const oversized = {};
    const legacy = [];
    const patterns = {};
    for (const file of files) {
        const lines = readFileSync(join(dir, file), 'utf8').split('\n').length;
        const name = file.split('/').at(-1) ?? file;
        const limit = SIZE_LIMITS[name] ?? (TEST_FILE.test(file) ? SIZE_LIMITS.test : (SIZE_LIMITS[file.split('.').at(-1) ?? ''] ?? SIZE_LIMITS.ts));
        if (lines > limit) oversized[file] = lines;
        if (spec.layout && (spec.layoutFiles ?? /^src\//).test(file) && !spec.layout.test(file)) legacy.push(file);
        for (const p of spec.patterns ?? []) {
            if (!p.files.test(file)) continue;
            const count = (readFileSync(join(dir, file), 'utf8').match(p.regex) ?? []).length;
            if (count) patterns[p.name] = { ...patterns[p.name], [file]: count };
        }
    }
    return { oversized, legacy: legacy.sort(), patterns };
};

const baselinePath = pkg => join(root, 'packages', pkg, 'architecture-baseline.json');
const readBaseline = pkg => (existsSync(baselinePath(pkg)) ? JSON.parse(readFileSync(baselinePath(pkg), 'utf8')) : {});

const ratchet = (pkg, spec) => {
    const m = measure(pkg, spec);
    const b = readBaseline(pkg);
    const errors = [];
    for (const [file, lines] of Object.entries(m.oversized)) {
        const allowed = b.oversizedFiles?.[file];
        if (allowed === undefined) errors.push(`${file} : ${lines} lignes, au-delà de la limite. Découper le fichier par responsabilité.`);
        else if (lines > allowed) errors.push(`${file} : ${lines} lignes, plus que les ${allowed} déjà tolérées. Extraire du code au lieu d'en ajouter.`);
    }
    for (const file of m.legacy) {
        if (!b.legacyFiles?.includes(file)) errors.push(`${file} : hors de l'organisation de l'archétype. Placer le fichier dans ${spec.layoutHint}.`);
    }
    for (const p of spec.patterns ?? []) {
        for (const [file, count] of Object.entries(m.patterns[p.name] ?? {})) {
            const allowed = b.patterns?.[p.name]?.[file] ?? 0;
            if (count > allowed) errors.push(`${file} : ${p.name} (${count}, ${allowed} toléré) ; ${p.hint}.`);
        }
    }
    return errors;
};

const steps = (pkg, spec) => {
    const dir = join(root, 'packages', pkg);
    const list = [];
    if (spec.lang === 'ts') {
        // tsc fails (TS18003) on a package with no TypeScript file yet: nothing to check.
        const hasTypeScript = sourceFiles(dir, ['.ts', '.tsx']).length > 0;
        list.push(['types', 'types (tsc)', () => (hasTypeScript ? run(bin('tsc'), ['-p', dir]) : { ok: true, output: '' })]);
        list.push(['lint', 'lint et format (biome)', () => run(bin('biome'), ['check', '--diagnostic-level=error', `packages/${pkg}`])]);
        const config = join(root, 'scripts/architecture/depcruise', `${spec.depcruise}.cjs`);
        const dirs = spec.dirs.filter(d => existsSync(join(dir, d)));
        const known = existsSync(join(dir, '.dependency-cruiser-known-violations.json')) ? ['--ignore-known'] : [];
        list.push([
            'dependencies',
            'dépendances (dependency-cruiser)',
            () => {
                const r = run(bin('depcruise'), [...dirs, '--config', config, '--output-type', 'err', ...known], dir);
                return { ok: r.ok, output: withoutTscWarning(r.output) };
            }
        ]);
        if (spec.unitTests) list.push(['tests', 'tests unitaires (node --test)', () => run('node', ['--test'], dir)]);
    }
    if (spec.lang === 'go') {
        list.push([
            'format',
            'format (gofmt)',
            () => {
                const r = run('gofmt', ['-l', '.'], dir);
                if (!r.ok) return r;
                return { ok: r.output === '', output: r.output && `Fichiers à formater (gofmt -w) :\n${r.output}` };
            }
        ]);
        list.push(['vet', 'analyse (go vet)', () => run('go', ['vet', './...'], dir)]);
        list.push(['tests', 'tests unitaires (go test)', () => run('go', ['test', './...'], dir)]);
    }
    if (spec.lang === 'config') {
        list.push([
            'json',
            'JSON valide',
            () => {
                const invalid = sourceFiles(dir, ['.json']).flatMap(f => {
                    try {
                        JSON.parse(readFileSync(f, 'utf8'));
                        return [];
                    } catch (e) {
                        return [`${relative(root, f)} : ${e instanceof Error ? e.message : String(e)}`];
                    }
                });
                return { ok: invalid.length === 0, output: invalid.join('\n') };
            }
        ]);
        const specific = join(root, 'scripts/architecture', `check-${pkg}.sh`);
        if (existsSync(specific)) list.push(['specific', `vérification propre (${relative(root, specific)})`, () => run(specific, [])]);
    }
    if (spec.lang !== 'config') {
        list.push([
            'baseline',
            'listes de référence (taille, organisation, motifs)',
            () => {
                const errors = ratchet(pkg, spec);
                return { ok: errors.length === 0, output: errors.join('\n') };
            }
        ]);
    }
    return list;
};

const updateBaseline = (pkg, spec) => {
    const dir = join(root, 'packages', pkg);
    if (spec.lang === 'config') return;
    const m = measure(pkg, spec);
    const baseline = {};
    if (Object.keys(m.oversized).length) baseline.oversizedFiles = m.oversized;
    if (m.legacy.length) baseline.legacyFiles = m.legacy;
    if (Object.keys(m.patterns).length) baseline.patterns = m.patterns;
    if (Object.keys(baseline).length) writeFileSync(baselinePath(pkg), `${JSON.stringify(baseline, null, 4)}\n`);
    else rmSync(baselinePath(pkg), { force: true });
    if (spec.lang === 'ts') {
        const known = join(dir, '.dependency-cruiser-known-violations.json');
        const config = join(root, 'scripts/architecture/depcruise', `${spec.depcruise}.cjs`);
        const dirs = spec.dirs.filter(d => existsSync(join(dir, d)));
        const r = spawnSync(bin('depcruise'), [...dirs, '--config', config, '--output-type', 'baseline'], { cwd: dir, encoding: 'utf8' });
        if (JSON.parse(r.stdout).length) writeFileSync(known, r.stdout);
        else rmSync(known, { force: true });
    }
    console.log(`${pkg} : listes de référence réécrites`);
};

/** All packages when shared tooling has changed: it affects every package. */
const changedPackages = () => {
    const status = run('git', ['status', '--porcelain', '--untracked-files=all']).output;
    const paths = status
        .split('\n')
        .filter(Boolean)
        .map(l => l.slice(3).split(' -> ').at(-1) ?? '');
    if (paths.some(p => /^(scripts\/architecture\/|biome\.json$|tsconfig\.node\.json$|package(-lock)?\.json$|packages\/archetypes\.json$)/.test(p)))
        return Object.keys(archetypes);
    return [...new Set(paths.map(p => /^packages\/([^/]+)\//.exec(p)?.[1]).filter(p => p && archetypes[p]))];
};

const declarationErrors = () => {
    const dirs = readdirSync(join(root, 'packages'), { withFileTypes: true })
        .filter(d => d.isDirectory())
        .map(d => d.name);
    return [
        ...dirs.filter(d => !archetypes[d]).map(d => `packages/${d} : archétype non déclaré dans packages/archetypes.json.`),
        ...Object.entries(archetypes)
            .filter(([, a]) => !ARCHETYPES[a])
            .map(([p, a]) => `packages/${p} : archétype inconnu « ${a} » (${Object.keys(ARCHETYPES).join(', ')}).`),
        ...Object.keys(archetypes)
            .filter(p => !dirs.includes(p))
            .map(p => `packages/archetypes.json : ${p} n'existe plus.`),
        ...Object.keys(ARCHETYPES)
            .filter(a => !existsSync(join(root, '.claude/rules', `${a}.md`)))
            .map(a => `.claude/rules/${a}.md : règles de l'archétype ${a} manquantes.`),
        // Claude Code only loads an archetype's rules for the paths listed in their header.
        ...Object.entries(archetypes)
            .filter(([, a]) => existsSync(join(root, '.claude/rules', `${a}.md`)))
            .filter(([p, a]) => !readFileSync(join(root, '.claude/rules', `${a}.md`), 'utf8').includes(`"packages/${p}/**"`))
            .map(([p, a]) => `.claude/rules/${a}.md : ajouter "packages/${p}/**" aux paths de l'en-tête.`),
        ...worktreeSymlinkErrors(dirs)
    ];
};

/** A worktree only gets the node_modules listed in worktree.symlinkDirectories. */
const worktreeSymlinkErrors = dirs => {
    const settings = '.claude/settings.json';
    const listed = JSON.parse(readFileSync(join(root, settings), 'utf8')).worktree?.symlinkDirectories ?? [];
    const expected = ['node_modules', ...dirs.filter(d => existsSync(join(root, 'packages', d, 'package.json'))).map(d => `packages/${d}/node_modules`)];
    return [
        ...expected.filter(e => !listed.includes(e)).map(e => `${settings} : ajouter "${e}" à worktree.symlinkDirectories.`),
        ...listed.filter(l => !expected.includes(l)).map(l => `${settings} : retirer "${l}" de worktree.symlinkDirectories.`)
    ];
};

const args = process.argv.slice(2);
const named = args.filter(a => !a.startsWith('--'));
const unknown = named.filter(p => !archetypes[p]);
if (unknown.length) {
    console.error(`Paquet inconnu : ${unknown.join(', ')}`);
    process.exit(2);
}
const packages = named.length ? named : args.includes('--changed') ? changedPackages() : Object.keys(archetypes);

if (args.includes('--update-baseline')) {
    for (const pkg of packages) updateBaseline(pkg, ARCHETYPES[archetypes[pkg]]);
    process.exit(0);
}

// --only=<step>[,<step>…]: types, lint, dependencies, tests, json, specific, baseline.
const only = args
    .find(a => a.startsWith('--only='))
    ?.slice('--only='.length)
    .split(',');

let failed = false;
const declaration = only ? [] : declarationErrors();
if (declaration.length) {
    failed = true;
    console.error(`✗ déclaration des archétypes\n${declaration.map(l => `    ${l}`).join('\n')}`);
}
for (const pkg of packages) {
    const archetype = archetypes[pkg];
    console.log(`==> ${pkg} (${archetype})`);
    for (const [id, label, check] of steps(pkg, ARCHETYPES[archetype])) {
        if (only && !only.includes(id)) continue;
        const r = check();
        if (r.ok) {
            console.log(`  ✓ ${label}${r.output && id === 'specific' ? `\n${r.output.replace(/^/gm, '    ')}` : ''}`);
        } else {
            failed = true;
            console.error(`  ✗ ${label}\n${r.output.replace(/^/gm, '    ')}`);
        }
    }
}
if (failed) {
    console.error(`\nRègles des archétypes : .claude/rules/. Les listes de référence ne se modifient pas pour faire passer une vérification.`);
    process.exit(1);
}
