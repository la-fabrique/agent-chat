# Confirm an agent's action

> The agent asks Marie before it acts; she answers with one click and the agent goes on. The question and her
> answer stay in the conversation.

## Prerequisites

Requires an Anthropic key in `ANTHROPIC_API_KEY` (environment or `.env`); the first run builds the Docker Agent
image: a few minutes.

## Steps

### 1. Start the chat with the demo agent

```bash
npm run demo-agent:up # ends with "Chat with the demo agent: http://localhost:5175"
```

**Result**: http://localhost:5175 shows the Keycloak sign-in page.

### 2. Sign in as Marie

On the Keycloak page: Username,  `marie` and Password `marie`  \
**Result**: the chat opens a new conversation, with **Demo assistant** among the agents offered.

### 3. Ask the agent for an action

In the new conversation, choose **Demo assistant** as the agent, then send:

```
Book me leave from December 12 to December 16.
```

**Result**: below the agent's message, its question and two choices, **Confirm** and **Cancel**. The wording comes
from the LLM and may vary, for example:

> I'm about to book leave from December 12 to December 16. Shall I go ahead?

### 4. Answer with one click

Click **Confirm**.

**Result**: the choices give way to the answer, `Your answer: Confirm`, and the agent goes on with a new reply
that takes the answer into account.

### 5. Find the question and the answer later

Sidebar: **New conversation**, then reopen the leave conversation under **My conversations**.  
**Result**: Marie's message, the agent's question with `Your answer: Confirm` and no choices left, then the
agent's reply.
