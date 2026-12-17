# Secrets vault of the development stack: holds the fixed tokens of the agents that require one, at
# agent-tokens/<agent>. The chat API reads them with the token of its service account, issued by the identity provider.
# Docs: https://openbao.org/docs/configuration/ (v2.7.3).

ui = false
api_addr = "http://openbao:8200"

listener "tcp" {
  address     = "0.0.0.0:8200"
  tls_disable = true
}

# Connection string in BAO_PG_CONNECTION_URL, set by Compose.
storage "postgresql" {}

# Auto-unseal with a key given by Compose: required by self-initialization, and no one unseals by hand.
seal "static" {
  current_key_id = "dev-1"
  current_key    = "env://BAO_STATIC_SEAL_KEY"
}

# Runs once, on an empty storage; the root token is revoked afterwards.
# Docs: https://openbao.org/docs/configuration/self-init/
initialize "agent-tokens" {
  request "mount-agent-tokens" {
    operation = "update"
    path      = "sys/mounts/agent-tokens"
    data = {
      type    = "kv"
      options = { version = "1" }
    }
  }
}

initialize "chat-api" {
  request "enable-jwt" {
    operation = "update"
    path      = "sys/auth/jwt"
    data      = { type = "jwt" }
  }
  # Same issuer URL as the browser and the chat API.
  request "trust-identity-provider" {
    operation = "update"
    path      = "auth/jwt/config"
    data = {
      oidc_discovery_url = "http://keycloak.chat.local:8180/realms/agents"
      bound_issuer       = "http://keycloak.chat.local:8180/realms/agents"
    }
  }
  request "read-agent-tokens" {
    operation = "update"
    path      = "sys/policies/acl/chat-api"
    data = {
      policy = "path \"agent-tokens/*\" { capabilities = [\"read\"] }"
    }
  }
  # Only the chat API's service account: a person's token, issued for the chat API, has neither this audience
  # nor this authorized party.
  request "chat-api-role" {
    operation = "update"
    path      = "auth/jwt/role/chat-api"
    data = {
      role_type       = "jwt"
      user_claim      = "azp"
      bound_audiences = ["openbao"]
      bound_claims    = { azp = "chat-api" }
      token_policies  = ["chat-api"]
      token_ttl       = "5m"
    }
  }
}

# The administrator who stores the agents' fixed tokens: a known token, for the test scenarios and the demo agent.
initialize "agent-tokens-admin" {
  request "manage-agent-tokens" {
    operation = "update"
    path      = "sys/policies/acl/agent-tokens-admin"
    data = {
      policy = "path \"agent-tokens/*\" { capabilities = [\"create\", \"update\", \"read\", \"delete\"] }"
    }
  }
  request "admin-token" {
    operation = "update"
    path      = "auth/token/create"
    data = {
      id        = "dev-agent-tokens-admin"
      policies  = ["agent-tokens-admin"]
      ttl       = "768h"
      # A child of the root token would be revoked with it at the end of the initialization.
      no_parent = true
    }
  }
}
