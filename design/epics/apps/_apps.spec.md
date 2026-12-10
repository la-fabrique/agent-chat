---
name: Reach other apps
status: todo
milestone: C6
priority: 1
adr: [16]
packages: [chat-api, chat-ui]
---

# Reach other apps

## Goal

Marie works with other apps of the company besides the chat: the intranet, the HR portal. At the bottom of the menu
she finds links to the ones that concern her, and opens them without searching for their address. The company decides
which links each person sees, from the groups the person belongs to.

## Out of scope

- Managing the links from a screen: the company writes them in the chat's settings.
- Passing anything from the chat to the app opened (conversation, agent, person).
- Showing the logo of the app opened: the chat shows one of its own icons.

## Business rules

- A link meant for some groups is shown only to their members
- A link meant for no group in particular is shown to everyone
- A link meant for an empty list of groups is refused
- A link is shown in the person's language
- Without any link for the person, the menu shows no other apps
- A link opens in a new tab or in the chat's tab, as the company set it

## Open questions

None for now.
