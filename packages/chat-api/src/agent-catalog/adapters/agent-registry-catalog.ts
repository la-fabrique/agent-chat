// Agents and deployments read from the agent registry API, every page of each, with a token on the person's behalf:
// the registry answers with the agents meant for them only. Only the fields the chat relies on
// are read; anything else in the answer is ignored.
import { ChatError } from '../../shared/errors.ts';
import type { AgentCatalogSource } from '../application/ports.ts';
import { type AgentAuth, type AgentDeployment, type CatalogAgent, type DeclaredAgent, offeredAgents, refOf } from '../domain/catalog.ts';

const AG_UI = 'AGUI';
const AUTH = 'la-fabrique.github.io/auth';
const AUDIENCE = 'la-fabrique.github.io/audience';
const PERSON_AUDIENCE = 'la-fabrique.github.io/person-audience';
const OPENING_MESSAGE = 'la-fabrique.github.io/opening-message';

type Json = Record<string, unknown>;

export class AgentRegistryCatalog implements AgentCatalogSource {
    private readonly registryUrl: URL;

    constructor(registryUrl: URL) {
        this.registryUrl = registryUrl;
    }

    async list(registryToken: string): Promise<CatalogAgent[]> {
        const read = (path: string) => this.readAll(path, registryToken);
        const [agents, deployments] = await Promise.all([read('/v0/agents'), read('/v0/deployments')]);
        return offeredAgents(agents.flatMap(declaredAgentOf), deployments.flatMap(deploymentOf));
    }

    private async readAll(path: string, registryToken: string): Promise<Json[]> {
        const items: Json[] = [];
        let cursor: string | undefined;
        do {
            const url = new URL(path, this.registryUrl);
            if (cursor) url.searchParams.set('cursor', cursor);
            const page = await readPage(url, registryToken);
            items.push(...page.items);
            cursor = page.nextCursor;
        } while (cursor);
        return items;
    }
}

async function readPage(url: URL, registryToken: string): Promise<{ items: Json[]; nextCursor: string | undefined }> {
    const response = await fetch(url, { headers: { authorization: `Bearer ${registryToken}` } }).catch(() => undefined);
    if (!response?.ok) throw new ChatError('catalog_unavailable');
    const body: unknown = await response.json().catch(() => undefined);
    if (!isObject(body)) throw new ChatError('catalog_unavailable');
    const items = body.items ?? [];
    if (!Array.isArray(items)) throw new ChatError('catalog_unavailable');
    return { items: items.filter(isObject), nextCursor: stringOf(body.nextCursor) || undefined };
}

function declaredAgentOf(item: Json): DeclaredAgent[] {
    const metadata = objectOf(item.metadata);
    const spec = objectOf(item.spec);
    const name = stringOf(metadata.name);
    const annotations = objectOf(metadata.annotations);
    const auth = authOf(annotations);
    const personAudience = stringOf(annotations[PERSON_AUDIENCE]).trim();
    const openingMessage = stringOf(annotations[OPENING_MESSAGE]).trim();
    if (!name || !auth) return [];
    const endpoints = arrayOf(objectOf(spec.source).endpoints);
    return [
        {
            ref: refOf(stringOf(metadata.namespace), name, stringOf(metadata.tag)),
            title: stringOf(spec.title),
            description: stringOf(spec.description),
            speaksAgUi: endpoints.some(e => objectOf(e).protocol === AG_UI),
            auth,
            ...(personAudience ? { personAudience } : {}),
            ...(openingMessage ? { openingMessage } : {})
        }
    ];
}

/** The registry refuses an invalid combination; an agent whose mode the chat does not know is not offered. */
function authOf(annotations: Json): AgentAuth | undefined {
    const mode = annotations[AUTH];
    if (mode === undefined) return { mode: 'none' };
    if (mode === 'static') return { mode: 'static' };
    const audience = stringOf(annotations[AUDIENCE]);
    return mode === 'oidc' && audience ? { mode: 'oidc', audience } : undefined;
}

function deploymentOf(item: Json): AgentDeployment[] {
    const metadata = objectOf(item.metadata);
    const target = objectOf(objectOf(item.spec).targetRef);
    const status = objectOf(item.status);
    const name = stringOf(target.name);
    if (target.kind !== 'Agent' || !name) return [];
    const ready = arrayOf(status.conditions).some(c => objectOf(c).type === 'Ready' && objectOf(c).status === 'True');
    const url = arrayOf(objectOf(status.runtime).endpoints)
        .map(objectOf)
        .find(e => e.protocol === AG_UI)?.url;
    return [
        {
            target: refOf(stringOf(target.namespace) || stringOf(metadata.namespace), name, stringOf(target.tag)),
            ready,
            agUiUrl: urlOf(stringOf(url))
        }
    ];
}

function urlOf(value: string): URL | undefined {
    if (!URL.canParse(value)) return undefined;
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : undefined;
}

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const objectOf = (value: unknown): Json => (isObject(value) ? value : {});
const arrayOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const stringOf = (value: unknown): string => (typeof value === 'string' ? value : '');
