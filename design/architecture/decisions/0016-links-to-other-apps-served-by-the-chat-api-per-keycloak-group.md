---
status: accepted
date: 2026-12-10
elements: [chatUi, chatApi, identityProvider]
supersedes: null
superseded-by: null
---
# 0016. Links to other apps served by the Chat API per Keycloak group

## Context

The menu of the Chat UI shows, at its bottom, links to the company's other apps (intranet, HR portal). Not everyone
sees the same links: a person sees the ones meant for the groups they belong to. Each link has a translatable label,
an address and a way to open (new tab or the chat's tab), so the list is made of objects. core-ui's `AppShell` already
shows such links (`otherApps`) at the bottom of the sidebar. Today the Chat UI reads only flat values from
`/config.json`, which nginx fills from environment variables when the container starts; the Chat API is configured by
environment variables only.

## Options considered

1. **In the Chat UI's `/config.json`, filled by nginx.** + No server code. − Flat values only: a list of objects fits
   in one hard-to-read variable, and a quote in a label breaks nginx's configuration; read before sign-in, so the same
   for everyone.
2. **In a file mounted in the Chat API, filtered by the `groups` claim of the person's token.** + Plain JSON, kept
   and reviewed in the company's deployment; group membership stays in Keycloak. − A change needs a restart of the
   Chat API.
3. **In the Chat database, with an admin screen.** + Changed without restart. − An admin screen and its rights to
   build, for a need no one has expressed.
4. **Same as 2, with the list of people per link in the file.** − Duplicates Keycloak's group membership, to update
   at every arrival and departure.

For the icon: a Lucide icon name (+ matches the rest of the menu, follows the theme) or an image address (+ the app's
real logo, − a request to another server, uneven sizes and contrasts). The Lucide name is kept.

## Decision

Option 2. The Chat API reads, at startup, a JSON file mounted by the deployment (a volume in Compose, a ConfigMap in
Kubernetes); without the file, there is no link. Each link has:

- `label`: `{ key, fallback }`. The Chat UI shows the translation of `key` in the company's texts, else `fallback`,
  else `key`. The company's texts are files of their own, mounted beside the Chat UI's: looked up first, they also
  override any text of the chat with the same key, and a new version of the chat never overwrites them.
- `url`.
- `icon`: an optional Lucide icon name, `link` by default, shown with `DynamicIcon` (`lucide-react/dynamic`).
- `newTab`: `true` opens a new tab; by default the link opens in the chat's tab.
- `groups`: optional Keycloak group names. Without it, everyone sees the link; an empty list is refused and the Chat
  API does not start, naming the link.

`GET /api/me/app-links` returns the signed-in person's links: those without `groups`, and those sharing a group with
the `groups` claim of their token. Keycloak 26.8.1 adds this claim with its native *Group Membership* mapper
([Server Administration Guide, "Mapping claims and assertions"](https://www.keycloak.org/docs/latest/server_admin/#_protocol-mappers)),
set on the Chat UI's client next to its Chat API audience, without the full path (`hr`, not `/hr`). The Chat UI passes the
links to `AppShell`'s `otherApps`; without a link, the section is not shown.

## Consequences

- The company changes the links by editing a file and restarting the Chat API; the images do not change.
- A person's links follow their Keycloak groups, read from the token: a group change shows at their next sign-in.
- The Chat API reads its first file setting, next to its environment variables.
- The model shows that the Chat API serves the person's links to the Chat UI and reads the groups from the token.
