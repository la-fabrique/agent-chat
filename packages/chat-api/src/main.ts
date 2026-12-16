// Chat API: the only one to reach the agents of its catalog, over AG-UI, authenticated the way each agent declares;
// authenticates every request with the person's token, obtained by the web app from Keycloak; keeps the list of
// their conversations and messages, and what each person chose for the chat, in its database; serves each person the links to the company's other apps meant for them.
//
// Composition root: reads the configuration, creates the pool, wires the adapters and starts Fastify.
import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import pg from 'pg';
import { createAgUiClient, createHttpAgentRunner } from './ag-ui-client/index.ts';
import { AgentRegistryCatalog, createAgentCatalog } from './agent-catalog/index.ts';
import { createAppLinks, readAppLinksFile, registerAppLinkRoutes } from './app-links/index.ts';
import {
    createAgentRuns,
    createConversations,
    createPgConversationStore,
    createPgMessageStore,
    migrate,
    registerConversationRoutes
} from './conversations/index.ts';
import {
    type Caller,
    callerOf,
    createIdentity,
    createKeycloakServiceAccount,
    createKeycloakVerifier,
    createOpenBaoAgentTokens,
    registerIdentityRoutes,
    VAULT_SCOPE
} from './identity/index.ts';
import { exitOnSignals, log, logCrashes, logError } from './observability/index.ts';
import { createPgPreferenceStore, createPreferences, registerPreferenceRoutes } from './preferences/index.ts';
import { ChatError, problemOf } from './shared/errors.ts';
import { languageOf } from './shared/language.ts';

logCrashes();

// No default for an address or a token: a forgotten variable stops the start instead of pointing elsewhere.
const env = process.env;
function required(name: string): string {
    const value = env[name];
    if (!value) throw new Error(`${name} missing`);
    return value;
}
const config = {
    port: Number(env.PORT ?? 8400),
    issuer: required('KEYCLOAK_ISSUER'),
    // Audience of the people's tokens.
    audience: env.CHAT_API_AUDIENCE ?? 'chat-api',
    databaseUrl: required('DATABASE_URL'),
    // API of the agent registry: the agents offered and their address, each then reached directly.
    agentRegistryUrl: required('AGENT_REGISTRY_URL'),
    // Scope that gives an exchanged token the registry's audience and the person's groups.
    agentRegistryScope: env.AGENT_REGISTRY_SCOPE ?? 'agent-registry',
    // The chat API's own account at Keycloak: obtains the tokens of the oidc agents and opens the vault.
    clientId: env.CHAT_API_CLIENT_ID ?? 'chat-api',
    clientSecret: required('CHAT_API_CLIENT_SECRET'),
    // Vault of the fixed agent tokens, and the role the chat API signs in with.
    openBaoUrl: required('OPENBAO_URL'),
    openBaoRole: env.OPENBAO_ROLE ?? 'chat-api',
    // The company's links to its other apps, mounted by the deployment; without it, no link.
    appLinksFile: env.APP_LINKS_FILE
};

const appLinks = createAppLinks({ links: await readAppLinksFile(config.appLinksFile) });

const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 5 });
await migrate(pool);
log('db.migrated', { schema: 'chat' });

const serviceAccount = createKeycloakServiceAccount({ issuer: config.issuer, clientId: config.clientId, clientSecret: config.clientSecret });
const identity = createIdentity({
    verifier: createKeycloakVerifier({ issuer: config.issuer, audience: config.audience }),
    serviceAccount,
    vault: createOpenBaoAgentTokens({ url: config.openBaoUrl, role: config.openBaoRole, serviceAccount }),
    registryScope: config.agentRegistryScope,
    vaultScope: VAULT_SCOPE
});
const catalog = createAgentCatalog({ source: new AgentRegistryCatalog(new URL(config.agentRegistryUrl)), registryToken: identity.registryToken });
const store = createPgConversationStore(pool);
const messages = createPgMessageStore(pool);
const clock = { now: () => new Date() };
const ids = { next: randomUUID };
const conversations = createConversations<Caller>({ catalog, store, messages });
const runs = createAgentRuns<Caller>({ agUi: createAgUiClient({ runner: createHttpAgentRunner() }), catalog, store, messages, tokens: identity, clock, ids });

// A message carries its files in base64, a third heavier than the 20 MB they may weigh in all.
const app = Fastify({ logger: false, bodyLimit: 30 * 1024 * 1024 });

const tooLarge = (error: unknown) => typeof error === 'object' && error !== null && 'statusCode' in error && error.statusCode === 413;

app.setErrorHandler((error, req, reply) => {
    const known = error instanceof ChatError;
    if (!known && !tooLarge(error)) logError('http.error', { message: error instanceof Error ? error.message : String(error) });
    const language = languageOf(req.headers['accept-language']);
    const problem = problemOf(known ? error.code : tooLarge(error) ? 'files_too_large' : 'internal_error', language);
    return reply
        .status(problem.status)
        .header('content-type', 'application/problem+json; charset=utf-8')
        .header('content-language', language)
        .header('vary', 'accept-language')
        .send(problem);
});

app.addHook('onResponse', async (req, reply) => {
    // Compose health probes are not logged.
    if (req.url === '/health' && reply.statusCode === 200) return;
    log('http.request', { method: req.method, path: req.url.split('?')[0], status: reply.statusCode, ms: Math.round(reply.elapsedTime) });
});

app.get('/health', async () => {
    await pool.query('SELECT 1');
    return { status: 'ok' };
});

registerIdentityRoutes(app, identity);
registerPreferenceRoutes(app, createPreferences({ store: createPgPreferenceStore(pool) }), req => callerOf(identity, req));
registerAppLinkRoutes(app, appLinks, req => callerOf(identity, req));
registerConversationRoutes(app, conversations, {
    authenticate: req => callerOf(identity, req),
    runs
});

exitOnSignals(() => app.close());
await app.listen({ port: config.port, host: '0.0.0.0' });
log('chat-api.listening', { port: config.port, agentRegistryUrl: config.agentRegistryUrl });
