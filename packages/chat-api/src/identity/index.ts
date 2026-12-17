// Public API of the identity module: authentication of people and tokens presented to agents.

export { callerOf, registerIdentityRoutes } from './adapters/http-routes.ts';
export { createOidcDiscovery } from './adapters/oidc-discovery.ts';
export { createOidcServiceAccount } from './adapters/oidc-service-account.ts';
export { createOidcTokenVerifier } from './adapters/oidc-token-verifier.ts';
export { createOpenBaoAgentTokens, VAULT_SCOPE } from './adapters/openbao-agent-tokens.ts';
export { createIdentity, type Identity } from './application/identity.ts';
export type { Caller, Person } from './domain/caller.ts';
