// Chat browser proofs against http://localhost:5175 ("chat" image or development server), with the stack started
// (Keycloak, chat API, agent registry, dev-agent-mock).
//   epics project: @e2e scenarios of the chat's epics (design/epics/chat, design/epics/agents, design/epics/confirm, design/epics/actions, design/epics/speak,
//                  design/epics/files, design/epics/apps, design/epics/access, design/epics/reasoning) played in the browser
//                  by playwright-bdd, with the steps of e2e/steps/. Their message report (ndjson) feeds
//                  npm run spec:status when it plays whole epics.
import { defineConfig, devices } from '@playwright/test';
import { cucumberReporter, defineBddConfig } from 'playwright-bdd';

const epicsTestDir = defineBddConfig({
    featuresRoot: '../../design',
    features: [
        '../../design/epics/chat/*.feature',
        '../../design/epics/agents/*.feature',
        '../../design/epics/confirm/*.feature',
        '../../design/epics/actions/*.feature',
        '../../design/epics/speak/*.feature',
        '../../design/epics/files/*.feature',
        '../../design/epics/apps/*.feature',
        '../../design/epics/access/*.feature',
        '../../design/epics/reasoning/*.feature',
        '../../design/epics/search/*.feature'
    ],
    steps: 'e2e/steps/**/*.ts',
    tags: '@e2e and not @todo',
    outputDir: '.features-gen'
    // No missingSteps: 'skip-scenario': every scenario of the epic must have its browser steps.
});

export default defineConfig({
    timeout: 120_000,
    expect: { timeout: 15_000 },
    // A scenario deploys its own agents, but the sign-in of a person is shared: one scenario at a time.
    fullyParallel: false,
    workers: 1,
    // A run filtered by hand (--grep, a file) plays only a part: its report goes aside, so spec:status keeps the
    // evidence of the others. Only the runs that play whole epics (npm run stack:verify, CI) name a counted report.
    reporter: [['list'], cucumberReporter('message', { outputFile: process.env.E2E_REPORT ?? 'playwright-report/partial/epics.ndjson' })],
    projects: [{ name: 'epics', testDir: epicsTestDir }],
    use: {
        baseURL: 'http://localhost:5175',
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 900 },
        headless: true,
        locale: 'en-US',
        trace: 'retain-on-failure'
    },
    webServer: {
        // Reuses the chat already served (container), otherwise starts the development server.
        command: 'npm run dev',
        url: 'http://localhost:5175',
        reuseExistingServer: true,
        timeout: 60_000
    }
});
