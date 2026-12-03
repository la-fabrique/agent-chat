const base = require('./base.cjs');

// Node modules without I/O, so allowed in the domain and the shared core.
const PURE_CORE = '^(node:)?(crypto|assert|assert/strict|util|buffer)$';
// Infrastructure libraries and Node modules that spawn processes or do I/O: adapters and composition root only.
const INFRA = [
    '^node_modules/(pg|better-sqlite3|fastify|@fastify/[^/]+|undici|jose|openid-client|openai|@modelcontextprotocol/[^/]+|yaml|@opentelemetry/[^/]+|@ag-ui/[^/]+)/',
    '^(node:)?(child_process|fs|fs/promises|http|https|net|os)$'
];

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
    ...base,
    forbidden: [
        ...base.forbidden,
        {
            name: 'domain-is-pure',
            severity: 'error',
            comment:
                "Le domaine n'importe que son propre domaine et src/shared/ : aucune bibliothèque, aucune entrée-sortie. Besoin d'une donnée extérieure : la passer en paramètre depuis le cas d'usage.",
            from: { path: '^src/([^/]+)/domain/' },
            to: { pathNot: ['^src/$1/domain/', '^src/shared/', PURE_CORE] }
        },
        {
            name: 'application-uses-ports',
            severity: 'error',
            comment:
                "Un cas d'usage ne connaît pas les adapters ni les bibliothèques d'infrastructure : déclarer une interface dans src/<module>/application/ports.ts, l'implémenter dans src/<module>/adapters/, la câbler dans src/main.ts.",
            from: { path: '^src/([^/]+)/application/' },
            to: { pathNot: ['^src/$1/(application|domain)/', '^src/shared/', '^src/[^/]+/index\\.ts$', PURE_CORE] }
        },
        {
            name: 'shared-is-pure',
            severity: 'error',
            comment: "src/shared/ est le noyau partagé pur : il n'importe aucun module métier ni aucune bibliothèque.",
            from: { path: '^src/shared/' },
            to: { pathNot: ['^src/shared/', PURE_CORE] }
        },
        {
            name: 'module-public-api',
            severity: 'error',
            comment:
                "Un module n'utilise un autre module que par son src/<module>/index.ts. Exporter l'élément voulu depuis cet index, ou le descendre dans src/shared/ s'il est vraiment commun.",
            from: { path: '^src/([^/]+)/' },
            to: { path: '^src/[^/]+/', pathNot: ['^src/$1/', '^src/shared/', '^src/[^/]+/index\\.ts$'] }
        },
        {
            name: 'infrastructure-in-adapters',
            severity: 'error',
            comment:
                "Les bibliothèques d'infrastructure (base, HTTP, OIDC, client LLM, MCP, YAML, OpenTelemetry) et les modules Node d'entrée-sortie (child_process, fs, http…) ne s'utilisent que dans src/<module>/adapters/ (ou src/main.ts pour le câblage). Ailleurs : passer par un port.",
            from: { path: '^src/', pathNot: ['^src/[^/]+/adapters/', '^src/main\\.ts$'] },
            to: { path: INFRA }
        },
        {
            name: 'configuration-in-main',
            severity: 'error',
            comment:
                "Seule la racine de composition (src/main.ts) lit la configuration : un module reçoit ses paramètres à la construction de ses adapters, il n'importe pas src/config.ts.",
            from: { path: '^src/', pathNot: '^src/main\\.ts$' },
            to: { path: '^src/config\\.ts$' }
        }
    ]
};
