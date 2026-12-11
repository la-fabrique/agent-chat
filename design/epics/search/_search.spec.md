---
name: Search conversations
status: done
milestone: C9
priority: 1
adr: [3]
packages: [chat-api, chat-ui]
---

# Search conversations

## Goal

Marie finds a conversation without scrolling her whole list. She types a word above the list of her conversations; the
list keeps only those that mention it, in their title or in what she and the agent wrote, and she opens the one she
was looking for.

## Out of scope

- Archived conversations: Marie brings one back to her list to find it by search.
- Searching other people's conversations, or the files attached to a message.
- What the agent did and what it was told but Marie never sees: its actions, its opening message.
- Close words, typos, a word in another form ("payslips" for "payslip"): the chat finds the text as typed.

## Business rules

- A conversation is found by a word of its title or of its messages
- Each person searches only their own conversations
- Archived conversations are not searched
- The agent's opening message is not searched

## Open questions

None for now.
