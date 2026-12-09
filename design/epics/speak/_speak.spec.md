---
name: Speak to an agent
status: todo
milestone: C4
priority: 1
adr: [13]
packages: [chat-api, chat-ui]
---

# Speak to an agent

## Goal

Marie, a business user, speaks to an agent instead of typing: her words appear in the message box as she
speaks, in her language, French included. She dictates with the microphone button and can choose to send as
soon as she stops. The agent receives an ordinary written message.

## Out of scope

- Agents that reply out loud, live voice calls: not in this epic.
- Voice commands to drive the chat (open a conversation, choose an agent).
- Keeping Marie's recordings: only the text she sends stays in the conversation.
- Dictating while holding a key: a later improvement, once the microphone button is in use.

## Business rules

- Marie can dictate her message instead of typing it
- Her words appear in the message box as she speaks
- Marie reads and corrects the dictated text before sending it
- Marie can choose to send her message as soon as she stops dictating
- Marie's choice to send as soon as she stops follows her account
- Dictation follows the language of Marie's browser
- The agent receives a dictated message as a written message
- Marie always sees when the chat listens to her microphone
- Marie's voice is recognised on her computer and never leaves it
- The chat offers dictation only where Marie's browser can recognise speech on her computer

## Open questions

None for now.
