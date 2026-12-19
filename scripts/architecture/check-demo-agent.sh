#!/usr/bin/env bash
# Validates the demo agents' configuration with Docker Agent itself, in the image compose.demo.yml builds, for each
# agent and each flavor. The keys are fake: a dry run loads the agent without calling the LLM, but refuses a missing key.
set -euo pipefail
cd "$(dirname "$0")/../.."

image=$(sed -n 's/^ *image: \(.*docker-agent:.*\)$/\1/p' compose.demo.yml)
: "${image:?no Docker Agent image in compose.demo.yml}"
# The image is built from source, not pulled: built once, then reused.
docker image inspect "$image" >/dev/null 2>&1 ||
    docker compose -f compose.yml -f compose.dev.yml -f compose.demo.yml build --quiet demo-agent >/dev/null
for agent in root payroll; do
    for flavor in anthropic openai; do
        docker run --rm -v "$PWD/packages/demo-agent/agent.yaml:/config/agent.yaml:ro" \
            -e TELEMETRY_ENABLED=false -e DEMO_AGENT_MODEL=check -e ANTHROPIC_API_KEY=check \
            -e DEMO_AGENT_BASE_URL=http://localhost/v1 -e DEMO_AGENT_API_KEY=check \
            "$image" run --dry-run --agent "$agent" --flavor "$flavor" /config/agent.yaml >/dev/null
    done
done
