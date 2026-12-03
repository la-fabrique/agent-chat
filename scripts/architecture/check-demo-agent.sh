#!/usr/bin/env bash
# Validates the demo agent's configuration with Docker Agent itself, in the image compose.demo.yml pins, for each
# flavor. The keys are fake: a dry run loads the agent without calling the LLM, but refuses a missing key.
set -euo pipefail
cd "$(dirname "$0")/../.."

image=$(sed -n 's/^ *image: \(docker\/docker-agent:.*\)$/\1/p' compose.demo.yml)
for flavor in anthropic openai; do
    docker run --rm -v "$PWD/packages/demo-agent/agent.yaml:/config/agent.yaml:ro" \
        -e TELEMETRY_ENABLED=false -e DEMO_AGENT_MODEL=check -e ANTHROPIC_API_KEY=check \
        -e DEMO_AGENT_BASE_URL=http://localhost/v1 -e DEMO_AGENT_API_KEY=check \
        "$image" run --dry-run --flavor "$flavor" /config/agent.yaml >/dev/null
done
