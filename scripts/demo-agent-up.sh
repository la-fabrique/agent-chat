#!/usr/bin/env bash
# Starts the chat with the demo agent, then does what an administrator would: stores the agent's fixed token in the
# vault and declares the agent in the registry. Running it again is harmless.
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE=(docker compose -f compose.yml -f compose.dev.yml -f compose.demo.yml)
DEMO_AGENT_TOKEN=$(sed -n 's/^ *- --auth-token=\(.*\)$/\1/p' compose.demo.yml)
: "${DEMO_AGENT_TOKEN:?no --auth-token in compose.demo.yml}"
VAULT_ADMIN_TOKEN=dev-agent-tokens-admin

"${COMPOSE[@]}" up -d --build --wait chat-ui chat-api
# Recreated every time: Compose does not see a change in its mounted configuration, and it keeps no data worth keeping.
"${COMPOSE[@]}" up -d --force-recreate --wait demo-agent

curl --fail-with-body --silent --show-error --output /dev/null \
    -H "x-vault-token: $VAULT_ADMIN_TOKEN" -H 'content-type: application/json' \
    --data "{\"token\": \"$DEMO_AGENT_TOKEN\"}" \
    http://localhost:8200/v1/agent-tokens/demo

result=$(curl --fail-with-body --silent --show-error \
    -H 'content-type: application/yaml' --data-binary @packages/demo-agent/registry.yaml \
    http://localhost:12121/v0/apply)
if grep -q '"status":"failed"' <<<"$result"; then
    echo "The registry refused the demo agent: $result" >&2
    exit 1
fi

echo "Chat with the demo agent: http://localhost:5175"
