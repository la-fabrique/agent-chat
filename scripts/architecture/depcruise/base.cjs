// dependency-cruiser runs from the package folder: paths are relative to it.
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
    forbidden: [
        {
            name: 'no-circular',
            severity: 'error',
            comment: 'Dépendance circulaire : extraire la partie commune dans un module que les deux importent, ou inverser la dépendance par un port.',
            from: {},
            to: { circular: true }
        },
        {
            name: 'no-unresolvable',
            severity: 'error',
            comment: 'Import introuvable : chemin faux, extension .ts/.tsx manquante, ou dépendance absente du package.json du package.',
            from: {},
            to: { couldNotResolve: true }
        },
        {
            name: 'no-cross-package',
            severity: 'error',
            comment:
                "Chaque package est déployé seul : il n'importe jamais le code d'un autre package. Partager un contrat passe par un artefact généré (OpenAPI), pas par un import.",
            from: { pathNot: '^e2e/' },
            to: { path: '^\\.\\./' }
        },
        {
            // A test package is never deployed: the end-to-end tests of a web app and the acceptance tests drive the
            // same test doubles and agent registry, so they share one client per external system instead of copies.
            name: 'no-cross-package',
            severity: 'error',
            comment:
                "Les tests end-to-end d'une web-app n'importent d'un autre package que les clients des tests d'acceptation (dev-test-agent/steps/clients/).",
            from: { path: '^e2e/' },
            to: { path: '^\\.\\./', pathNot: '^\\.\\./dev-test-agent/steps/clients/[^/]+\\.ts$' }
        },
        {
            name: 'no-production-to-test',
            severity: 'error',
            comment: "Le code de production n'importe pas le code de test : déplacer l'élément partagé dans src/.",
            from: { path: '^src/' },
            to: { path: '^(test|e2e)/' }
        }
    ],
    options: {
        doNotFollow: { path: 'node_modules' },
        tsPreCompilationDeps: true,
        enhancedResolveOptions: {
            extensions: ['.ts', '.tsx', '.js', '.mjs'],
            exportsFields: ['exports'],
            conditionNames: ['import', 'browser', 'node', 'default']
        }
    }
};
