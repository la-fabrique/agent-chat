const base = require('./base.cjs');

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
    ...base,
    forbidden: [
        ...base.forbidden,
        {
            name: 'shared-does-not-depend-on-features',
            severity: 'error',
            comment: "src/shared/ ne connaît ni les features ni src/app/ : si un élément de shared en a besoin, c'est qu'il appartient à une feature.",
            from: { path: '^src/shared/' },
            to: { path: '^src/(features|app)/' }
        },
        {
            name: 'features-do-not-depend-on-app',
            severity: 'error',
            comment: 'Une feature ne dépend pas de src/app/ : ce dont elle a besoin (session, mise en page) va dans src/shared/.',
            from: { path: '^src/features/' },
            to: { path: '^src/app/' }
        },
        {
            name: 'feature-public-api',
            severity: 'error',
            comment:
                "Une feature n'importe pas les fichiers internes d'une autre feature. Composer les features dans src/app/, ou descendre l'élément commun dans src/shared/.",
            from: { path: '^src/features/([^/]+)/' },
            to: { path: '^src/features/', pathNot: ['^src/features/$1/', '^src/features/[^/]+/index\\.tsx?$'] }
        },
        {
            name: 'shared-ui-is-presentational',
            severity: 'error',
            comment: "src/shared/ui/ affiche ce qu'on lui passe en props : pas d'appel à l'API ni d'accès à la session.",
            from: { path: '^src/shared/ui/' },
            to: { path: '^src/shared/(api|model/session)' }
        }
    ],
    options: base.options
};
