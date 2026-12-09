const sources = {
    // In the stack, the epics are mounted next to the runner (compose.test.yml); on the host, they are in design/.
    paths: [`${process.env.EPICS_DIR ?? '../../design/epics'}/**/*.feature`],
    import: ['steps/**/*.ts']
};
// @todo scenarios are written but not implemented yet; @ui-only scenarios are about what only the browser does, proven
// by the web app's browser proofs. reports/rerun.txt feeds npm run stack:verify:failed.
const run = {
    ...sources,
    tags: 'not @todo and not @ui-only',
    formatOptions: { snippetInterface: 'async-await' }
};
// @slow scenarios wait for time to pass (expiry, window, absence of notice): they are kept out of the full run.
const withoutSlow = `${run.tags} and not @slow`;
const reports = dir => ['pretty', `html:${dir}/cucumber.html`, `junit:${dir}/cucumber.xml`, `message:${dir}/cucumber.ndjson`, 'rerun:reports/rerun.txt'];

// Its message report (ndjson) feeds the epics progress (npm run spec:status).
export default { ...run, tags: withoutSlow, format: reports('reports') };

// Separate reports, merged by spec:status with those of the full run.
export const slow = { ...run, tags: `${run.tags} and @slow`, format: reports('reports/slow') };

// A targeted run plays only a part (a scenario, a tag, the failures): spec:status never counts its reports.
export const partial = { ...run, paths: [], format: reports('reports/partial') };

// One epic played whole, @slow included, to close a spec run: spec:status counts its reports next to the full run.
export const epic = { ...run, paths: [], format: reports(`reports/epics/${process.env.EPIC ?? 'unnamed'}`) };

// Dry run without the stack (npm run spec:html): must not overwrite the reports of the real run.
export const specs = {
    ...sources,
    dryRun: true,
    format: ['html:reports/specs.html', 'summary']
};
