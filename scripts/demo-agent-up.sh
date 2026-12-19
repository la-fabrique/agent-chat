#!/usr/bin/env bash
# Starts the chat with the two demo agents, then does what an administrator would: stores each agent's fixed token in
# the vault and declares the agents in the registry. Running it again is harmless.
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE=(docker compose -f compose.yml -f compose.dev.yml -f compose.demo.yml)
# Each agent as the registry names it, with its Compose service.
declare -A SERVICES=([demo]=demo-agent [demo-payroll]=demo-agent-payroll)
VAULT_ADMIN_TOKEN=dev-agent-tokens-admin
# Only a holder of the resource-editor role declares agents: the development realm's agent-publisher service account.
PUBLISHER_SECRET=agent-publisher-dev-secret

"${COMPOSE[@]}" up -d --build --wait chat-ui chat-api
# Recreated every time: Compose does not see a change in its mounted configuration, and it keeps no data worth keeping.
"${COMPOSE[@]}" up -d --force-recreate --wait "${SERVICES[@]}"

for agent in "${!SERVICES[@]}"; do
    token=$("${COMPOSE[@]}" config --format json "${SERVICES[$agent]}" | sed -n 's/.*"--auth-token=\([^"]*\)".*/\1/p')
    : "${token:?no --auth-token for ${SERVICES[$agent]} in compose.demo.yml}"
    curl --fail-with-body --silent --show-error --output /dev/null \
        -H "x-vault-token: $VAULT_ADMIN_TOKEN" -H 'content-type: application/json' \
        --data "{\"token\": \"$token\"}" \
        "http://localhost:8200/v1/agent-tokens/$agent"
done

publisher_token=$(curl --fail-with-body --silent --show-error \
    -d grant_type=client_credentials -d client_id=agent-publisher -d "client_secret=$PUBLISHER_SECRET" -d scope=agent-registry \
    http://keycloak.chat.local:8180/realms/agents/protocol/openid-connect/token | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
: "${publisher_token:?no token for the agent-publisher service account}"

result=$(curl --fail-with-body --silent --show-error \
    -H "authorization: Bearer $publisher_token" -H 'content-type: application/yaml' --data-binary @packages/demo-agent/registry.yaml \
    http://localhost:12121/v0/apply)
if grep -q '"status":"failed"' <<<"$result"; then
    echo "The registry refused the demo agents: $result" >&2
    exit 1
fi

echo "Chat with the demo agents: http://localhost:5175"
