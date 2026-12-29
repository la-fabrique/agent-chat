---
name: Chat with an agent
status: done
milestone: C1
priority: 1
adr: [2, 3, 4, 24, 26, 27, 29]
packages: [chat-api, chat-ui]
---

# Chat with an agent

## Goal

Marie, a business user, chats from one place with the agents the company offers, each run elsewhere by its
owner. She asks one or several agents in the same conversation, each replying in its own name as it writes, and
finds her conversations again from one session to the next.

## Out of scope

- Building or publishing agents, agents that ask each other or pick who answers: out of the vision.
- Adding an agent to a conversation under way: epic "Add an agent to a conversation".
- Several people in one conversation: milestone C11.
- An agent asking Marie a question mid-reply, an agent asking her to sign in elsewhere, files produced by an
  agent: not in V1.
- The agent's tool calls and reasoning: ignored in V1, only the reply text is shown.
- Agents that do not stream their reply.
- Resuming a reply cut between the chat and the agent: the reply ends in error.

## Business rules

- The chat offers the agents declared and deployed in the agent registry
- An agent is shown by its title and description
- A conversation starts with the agents Marie writes to
- An agent no longer offered cannot be written to
- An agent replies only when the message names it
- Marie names an agent only by typing @ in the message box
- The list opened by typing @ offers the agents of the conversation when Marie talks with several
- The list opened by typing @ leaves out the agents the message already names
- The name of the agent chosen stays in the message
- The name of an agent the message goes to stands out in the colour of that agent
- Erasing a letter of an agent's name erases the whole name
- A click on the name of an agent in the message box shows who it is, and lets Marie remove it
- The next message starts with the agents the last one named
- The full name of an agent typed after @ names it, chosen in the list or not
- Among several agents, a message that names none is not sent
- The only agent of a conversation replies without being named
- Each agent named writes its own reply, under its own name
- Marie can write to an agent while another one replies
- An agent still writing its reply cannot be named
- An agent that declares an opening message speaks first
- The opening message is never shown to Marie
- A conversation is listed once Marie writes in it
- The reply appears as the agent writes it
- A web address in a reply opens in a new tab
- The agent receives the whole conversation with every message
- The chat authenticates to each agent the way the agent declares
- An agent error is shown in the conversation
- Marie can stop a reply while it is written
- A stopped reply keeps what the agent had already written
- Marie can ask the agent for a new reply to her last message
- A new reply replaces the previous one
- A reply cut by Marie's connection goes on when she comes back
- Each person sees only their own conversations
- The most recent conversation comes first
- A conversation is titled by the start of its first message
- Marie goes on with a conversation where she left it
- Marie can rename her conversation
- An archived conversation leaves the list without being deleted
- The chat follows the light or dark setting of Marie's browser until she chooses a theme
- The theme Marie chooses wins over her browser's setting
- The theme Marie chooses is kept in her browser
- Marie is sent back to sign in once her session has ended

## Open questions

None for now.
