# Developer guide

AI Chat: a signed-in person chats with the company's AI agents, listed in [Agent Registry](https://github.com/la-fabrique/agent-registry/). Scope: `design/vision.md`.

| Folder | Content |
|---|---|
| `design/` | vision, roadmap, epics (`epics/<epic>/`: epic sheet and Cucumber scenarios, in English) |
| `design/architecture/` | C4 model (`workspace.json`, diagrams `workspace.html`, plugin `c4-architecture`), ADRs (`decisions/`) |
| `docs/demo/` | demo walkthroughs |
| `packages/` | one folder per package, archetype in `packages/archetypes.json` |
| `scripts/` | architecture checks, specs |

## Packages

| Package | Role |
|---|---|
| `chat-api`, `chat-ui` | the chat with the agents listed in Agent Registry, several of them in one conversation (one AG-UI run per agent a message names); `/?agent=<name>` preselects the agent of a new conversation |
| `iam-keycloak` | Keycloak realm and theme, development only; its `leave-api` client scope is the audience an agent of the scenarios asks for to learn who writes |
| `vault-openbao` | OpenBao configuration (agent tokens), development only |
| `demo-agent` | Docker Agent configuration of the two demo agents and their declaration in the registry, demos only |
| `dev-agent-mock` | AG-UI agent mock, driven by the test scenarios; it keeps the person's token each run brings |
| `dev-test-agent` | API scenarios of the epics (Cucumber) |
| `landing` | public website (static HTML, published on GitHub Pages) |

## Commands

| Command | Effect |
|---|---|
| `npm run chat:up` | the chat on http://localhost:5175, with Keycloak, OpenBao, the chat database and Agent Registry (http://localhost:12121) |
| `npm run demo-agent:up` | `chat:up`, plus the two demo agents ("Demo" and "Demo Payroll", to try a conversation with several agents): real agents on your LLM, each given its token in OpenBao and declared in Agent Registry. Anthropic by default (`ANTHROPIC_API_KEY`, in the environment or in `.env`; model `DEMO_AGENT_MODEL`, default `claude-haiku-5-5`); any endpoint compatible with OpenAI Chat Completions with `DEMO_AGENT_LLM=openai`, `DEMO_AGENT_BASE_URL`, `DEMO_AGENT_API_KEY` and `DEMO_AGENT_MODEL`. The first run builds the Docker Agent image from la-fabrique/docker-agent at a pinned commit (AG-UI frontend tools, which the agent's questions need): a few minutes |
| `npm run stack:down` | stops the stack (the demo agents too, as orphans) |
| `npm run stack:verify -- <milestone\|epic>` | closes a spec run: `check`, then epic by epic every API scenario (`@slow` included) and every browser proof; counted by `spec:status`, one report per epic |
| `npm run stack:verify -- <epic> --name "<scenario>"` | targeted run during work (cucumber-js options), like `stack:verify:failed`: not counted by `spec:status` |
| `npm run ci:check` / `npm run ci:stack` | the two CI jobs: `check` without the stack; every API scenario (`@slow` included) and every browser proof on one stack |
| `npm run chat-ui:e2e [-- --grep "<scenario>"]` | browser proofs (`@e2e` scenarios, Playwright), on the whole development stack (`docker compose -f compose.yml -f compose.dev.yml up -d --wait`: `chat:up` leaves out the agent mock); not counted by `spec:status`. A headless browser has no microphone: speech recognition is a double (`packages/chat-ui/e2e/speech-double.ts`), and `@ui-only` scenarios are played only there |
| `npm run landing:serve` | preview the public website on http://localhost:8090 |
| `npm run spec:pull [-- <branch>]` | brings the test reports of the last CI run (`main` by default) |
| `npm run spec:status` | progress of the epics (`design/status.md`), from the CI reports and the epics played whole; the most recent result of each scenario wins |

## Compose files

Four files, loaded on top of each other, so that nothing simulated or test-only ships with the product:

| File | Contents | Loaded by |
| --- | --- | --- |
| `compose.yml` | The product's services only; the company's systems are reached at addresses from the environment | everything |
| `compose.dev.yml` | Stand-ins for the company's systems (Agent Registry, Keycloak, OpenBao, chat database), the agent mock, the links to other apps (`packages/chat-api/app-links.dev.json`: the intranet for everyone, the HR portal for the `hr` group, which Marie is in and Jean and Paul are not; agents are declared with the `agent-publisher` service account, secret `agent-publisher-dev-secret`) and their names (`packages/chat-ui/company-locales.dev/`), their wiring, ports on localhost | `chat:up`, tests |
| `compose.test.yml` | Scenario runner (`test-agent`) | `stack:verify` |
| `compose.demo.yml` | The two demo agents (Docker Agent built from la-fabrique/docker-agent with AG-UI frontend tools); tests never use it | `demo-agent:up` |

## Worktrees

Claude Code worktrees live in `.claude/worktrees/<name>/`; `npm run worktree:merge -- <name>` merges one into `main` and deletes it.

- **Dependencies**: each `node_modules` links to the main copy's (`worktree.symlinkDirectories` in `.claude/settings.json`). When a worktree changes a lockfile, `stack:verify` replaces the link with a local install, leaving the main copy's untouched.
- **One stack at a time**: host ports are fixed (Keycloak and the browser proofs only accept http://localhost:5175). `stack:verify` refuses to start while a stack from another worktree runs, and prints the `docker compose -p <project> down` to run.
- **Reports**: test reports are not versioned and go away with the worktree. After a merge, `spec:status` on `main` counts them again through `npm run spec:pull -- <branch>` (CI of the pull request) or a new `stack:verify`.
- **Local settings**: `.worktreeinclude` copies `.claude/settings.local.json` into each new worktree.

## Images and releases

| Workflow | Trigger | Publishes |
| --- | --- | --- |
| `ci.yml` (job `publish`) | push to `main` changing `packages/chat-api` or `packages/chat-ui`, once `check` and `scenarios` pass | both images, `:sha-<commit>` and `:main` |
| `release.yml` | `vX.Y.Z` tag | both images, `:X.Y.Z`, `:X.Y`, `:latest`, and the GitHub release |

Both call `publish-images.yml`. Images, their variables and what a company provides: [deployment.md](deployment.md).
