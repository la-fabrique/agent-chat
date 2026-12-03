<div align="center">

<img src="assets/hero.png" alt="Agent Chat: one chat for every agent in your company. Any agent that speaks AG-UI joins, without code written for it." width="100%">

# Agent Chat

**One chat for every AI agent in your company: open source, self-hosted, built on AG-UI.**

People sign in with their company account, pick an agent and chat with it. Any agent that speaks
[AG-UI](https://docs.ag-ui.com/) joins, without a line of code written for it.

[![GitHub stars](https://img.shields.io/github/stars/la-fabrique/agent-chat?style=for-the-badge&logo=github&color=f5c36e)](https://github.com/la-fabrique/agent-chat/stargazers)
[![Status: in development](https://img.shields.io/badge/status-in%20development-3c9b96?style=for-the-badge)](#roadmap)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-2d3c4b?style=for-the-badge)](LICENSE)
[![Website](https://img.shields.io/badge/website-agent--chat-f5c36e?style=for-the-badge)](https://la-fabrique.github.io/agent-chat/)

**[🌐 Website](https://la-fabrique.github.io/agent-chat/)** · [How it works](#how-it-works) · [Bring your agent](#bring-your-agent) ·
[Features](#features) · [Architecture](#architecture) · [Quickstart](#quickstart) · [Roadmap](#roadmap)

</div>

> [!WARNING]
> **In development.** The first milestone, where a person chats with the company's agents, is being built. APIs
> and screens will change. Running agents in-house? [Tell us about them](https://github.com/la-fabrique/agent-chat/issues/new).

## Why Agent Chat?

Agents multiply, and chat windows multiply with them:

- **One app per agent.** Each team ships its agent with its own chat window, or none at all. People switch between apps.
- **Conversations get lost.** History lives in whichever window was used, if it lives anywhere.
- **Nobody sees what exists.** There is no list of the agents the company offers. The best ones stay known by a few.

Agent Chat is the one place where people find the company's agents and talk to them. The agents live elsewhere:
their teams build them, run them and answer for them.

## How it works

1. **A team declares its agent.** The HR team runs a "Leave" agent on its own servers and declares its AG-UI
   address in the agent registry.
2. **Marie picks it.** Marie signs in with her company account. "Leave" shows up in the list of agents, with its
   title and description.
3. **She chats, and comes back.** The reply streams in as it is written. Tomorrow, Marie reopens the conversation
   and goes on.

## Bring your agent

The chat writes no code for your agent. It needs three things, all standard:

- **An AG-UI endpoint.** Serve the [AG-UI protocol](https://docs.ag-ui.com/) over HTTP, with the framework of your choice.
- **A declaration in the agent registry**, built on [agentregistry](https://github.com/agentregistry-dev/agentregistry):
  an `Agent` with its title, description and AG-UI endpoint, and a `Deployment` that gives its address.
- **An auth mode.** No token, a fixed bearer token (kept in [OpenBao](https://openbao.org/)), or an OpenID Connect
  token for agents behind a gateway. A wrong declaration is refused when the agent is declared, not when someone
  chats with it.

```yaml
# The agent: who it is, where it speaks AG-UI
apiVersion: ar.dev/v1alpha1
kind: Agent
metadata:
  name: leave
  tag: v1
  annotations:
    ai-build.dev/auth: static   # or oidc, or omit
spec:
  title: Leave
  description: Your days of leave, from the HR policy
  source:
    protocol: AGUI
    endpoints:
      - protocol: AGUI
        port: 8080
        path: /ag-ui
---
# Where it runs: your servers, not ours
apiVersion: ar.dev/v1alpha1
kind: Deployment
metadata:
  name: leave
spec:
  targetRef: { kind: Agent, name: leave, tag: v1 }
  runtimeRef: { kind: Runtime, name: external }  # a Runtime of type External
  runtimeConfig:
    host: leave.hr.internal  # → http://leave.hr.internal:8080/ag-ui
```

The chat keeps the history and sends the whole conversation on every run: your agent can stay stateless.

## Features

| | Feature | |
|---|---|---|
| 🔐 | **Their own account** | Sign-in through OpenID Connect. Each person sees only their own conversations. |
| 🧭 | **The agents on offer** | Only the agents declared and deployed in the registry are listed, with their title and description. |
| ⚡ | **Streamed replies** | The reply appears as the agent writes it. Stop it at any time: what was written stays. |
| 🔁 | **Replies that survive the network** | The agent's run is detached from the browser. A dropped connection resumes the reply when the person comes back. |
| 🗂️ | **Conversations kept** | Reopen, rename, archive. A conversation is titled by its first message; the latest comes first. |
| 🌍 | **English and French** | The chat follows the browser language. |

## Architecture

<img src="assets/architecture.svg" alt="Inside your infrastructure: the chat UI and the chat API, the agent registry, the identity provider and a secrets vault. The chat API reaches each agent, run by its own team, over AG-UI and streams its reply to the browser." width="100%">

Every piece is an open standard or an open-source product you can run yourself:

- **AG-UI to agents.** One agent per conversation, reached at the address the registry gives; events streamed back over SSE.
- **OpenID Connect for people.** [Keycloak](https://www.keycloak.org/) in development; the chat API checks the person's token on every request.
- **A registry, not a config file.** [agentregistry](https://github.com/agentregistry-dev/agentregistry), extended through its Go extension points: an external runtime and an admission hook.
- **Secrets in a vault.** Fixed agent tokens live in [OpenBao](https://openbao.org/), read at call time, so the chat API stores no agent secret.

The C4 model, the architecture decisions with the options we turned down, and the risks we accepted are in the
repository: [architecture overview](design/architecture/overview.md). Behaviour is specified first, as Gherkin
scenarios run against the real stack.

### What Agent Chat is, and is not

Agent Chat is the place where people find the company's agents and talk to them, a client of open standards, and
the keeper of conversations. It is not an agent builder or an agent host, not a control plane for agents (usage
limits and audits are elsewhere), and not a multi-agent orchestrator: one agent per conversation. It calls no LLM
itself: each agent uses the model its owner chose.

## Quickstart

Requirements: Docker with the Compose plugin, Node.js, and `keycloak.memeo.local` pointing to `127.0.0.1` in `/etc/hosts`.

```bash
git clone https://github.com/la-fabrique/agent-chat.git
cd agent-chat
export ANTHROPIC_API_KEY=…   # the demo agent's LLM
npm run demo-agent:up        # the chat on http://localhost:5175, with a demo agent
```

Sign in as `marie` / `marie` (a demo account) and pick the "Demo" agent: a real assistant on your LLM, built with
[Docker Agent](https://docs.docker.com/ai/docker-agent/). Another LLM compatible with the OpenAI API works too. Developer guide: [docs/development.md](docs/development.md).

## Roadmap

| Milestone | Status |
|---|---|
| Design: vision, architecture, decisions and acceptance scenarios | ✅ done |
| Milestone 1 · Marie chats with the company's agents: sign in, choose an agent, streamed replies, stop and resume, conversations kept, renamed, archived | 🚧 in progress |
| Next: shaped with early adopters | 💭 open |

Progress is computed from the acceptance scenarios, not written by hand: [live status](design/status.md).

## Early adopters

We are looking for a few teams that already run, or plan to run, several AI agents inside their company, and want
one chat for all of them. 👉 **[Tell us about your agents](https://github.com/la-fabrique/agent-chat/issues/new)**:
your framework, your constraints. You shape what comes after the first milestone.

If you want one chat for all your agents, **[give us a star](https://github.com/la-fabrique/agent-chat/stargazers)**.

## FAQ

<details>
<summary><b>Can I use it today?</b></summary>

Not yet in production. The first milestone is being built; progress is public and computed from the acceptance
scenarios.
</details>

<details>
<summary><b>Which agents can join?</b></summary>

Any agent that serves the AG-UI protocol over HTTP, whatever framework or language it is built with, declared in
the agent registry. No code is written in the chat for a given agent.
</details>

<details>
<summary><b>Which LLM does the chat use?</b></summary>

None. The chat does not call an LLM: each agent uses the model its owner chose.
</details>

<details>
<summary><b>Does the agent know who is writing?</b></summary>

Not in the first release. The chat authenticates itself to the agent (no token, a fixed token, or an OpenID
Connect token); the person's identity is not passed on to the agent.
</details>

<details>
<summary><b>Can several agents work together in one conversation?</b></summary>

No. A conversation talks with the one agent chosen when it starts. Teams of agents belong inside the agent
itself, behind its AG-UI endpoint.
</details>

## License

[Apache License 2.0](LICENSE).
