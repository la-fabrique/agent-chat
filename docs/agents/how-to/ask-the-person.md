# Ask the person before acting

Your agent asks "Book leave from December 12 to 16?" and Marie answers with one click. The question and her answer
stay in the conversation. Tool definition: [ask_person](../reference/agent-contract.md#ask_person).

![Run 1: the agent calls ask_person and ends the run, Marie sees two buttons. Run 2: Marie clicks Confirm, the agent gets a tool message with "Confirm", books the leave and replies](../../../assets/ask-the-person.svg)

1. **Tell your model when to ask.** Agent Chat offers `ask_person` in every run; your model decides when to call it.
   In the instruction, for example:

   ```
   Before booking leave, ask the person to confirm with the ask_person tool, offering "Confirm" and "Cancel".
   ```

2. **Let the call go to the person.** `ask_person` is a frontend tool: your agent streams the call
   (`TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_END`) and ends the run without running it. AG-UI frameworks that
   support frontend tools do this for any tool received in `tools`. Docker Agent does it from the build in the
   [tutorial](../tutorial.md#2-get-docker-agent); the released one refuses them ([![Docker Agent docs: AG-UI server](https://img.shields.io/badge/Docker_Agent-AG--UI_server-f5c36e?logo=docker&logoColor=white&labelColor=2d3c4b)](https://docker.github.io/docker-agent/features/ag-ui/)).

3. **Read the answer in the next run.** It starts with no new message from the person: the last message is the
   `tool` result of your call, its `content` one of the choices. If the person writes a message instead, the result
   is `The person did not answer this question and wrote a new message instead.`, followed by their message.

A question shows only with a non-empty `question` and at least two distinct, non-empty `choices`. Otherwise the
person sees nothing and the run ends.
