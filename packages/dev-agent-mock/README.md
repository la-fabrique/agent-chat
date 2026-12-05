# dev-agent-mock

AG-UI agent mock, for tests and development only. It plays several agents at once, each at its own address
with its own behaviour, described in [`src/scenarios.ts`](src/scenarios.ts).

| Route | Purpose |
|---|---|
| `POST /agents/<id>/ag-ui` | AG-UI run: the only route the chat calls, as it would call a real agent |
| `PUT /agents/<id>` | mock only: `{ "scenario": "reply" \| "slow" \| "fail" \| "cut" \| "ask" \| "ask-then-write", "token"?: "…", "question"?: { "question": "…", "choices": ["…"] } }`; with a token, a run without `Authorization: Bearer <token>` is refused; `ask` calls the offered tool `ask_person` with `question`, and a run that brings its result gets the rest of the reply; `ask-then-write` writes on slowly after its question and fails once it has the answer |
| `GET /agents/<id>/runs` | mock only: the runs received (thread, run, messages, tools) and how each ended (`finished`, `stopped`, `failed`, `cut`) |
| `GET /health` | mock only |
