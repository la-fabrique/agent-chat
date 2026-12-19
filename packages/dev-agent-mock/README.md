# dev-agent-mock

AG-UI agent mock, for tests and development only. It plays several agents at once, each at its own address
with its own behaviour, described in [`src/scenarios.ts`](src/scenarios.ts).

| Route | Purpose |
|---|---|
| `POST /agents/<id>/ag-ui` | AG-UI run: the only route the chat calls, as it would call a real agent |
| `PUT /agents/<id>` | mock only: `{ "scenario": "reply" \| "days-left" \| "slow" \| "fail" \| "cut" \| "ask" \| "ask-then-write" \| "act" \| "act-slowly" \| "act-no-result" \| "act-in-message" \| "act-fail" \| "act-three" \| "act-write-act" \| "act-then-ask" \| "act-twice-slowly" \| "link" \| "unsafe-link", "token"?: "…", "question"?: { "question": "…", "choices": ["…"] } }`; with a token, a run without `Authorization: Bearer <token>` is refused; `ask` calls the offered tool `ask_person` with `question`, and a run that brings its result gets the rest of the reply; `ask-then-write` writes on slowly after its question and fails once it has the answer; the `act` scenarios run the agent's own tools (`read_leave_balance`, `read_team_calendar`, `read_leave_policy`, inputs and results in `src/scenarios.ts`) with `TOOL_CALL_*` events, their call ids numbered afresh on every run: `act` one then its reply, `act-slowly` one whose result comes after about five seconds, `act-no-result` one that never sends its result, `act-in-message` one in the middle of a message that goes on after it, `act-fail` one that fails before its result, `act-three` three in a row, `act-write-act` two with text between them, `act-then-ask` one then the question, `act-twice-slowly` two slow ones in a row; `days-left` replies with the leave balance; `link` writes a bare web address split over two pieces, `unsafe-link` a Markdown link to a `javascript:` address |
| `GET /agents/<id>/runs` | mock only: the runs received (thread, run, messages, tools, and the `X-Forwarded-Access-Token` header as `personToken`) and how each ended (`finished`, `stopped`, `failed`, `cut`) |
| `GET /health` | mock only |
