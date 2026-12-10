// Public API of the app-links module: the links to the company's other apps each person sees.

export { readAppLinksFile } from './adapters/app-links-file.ts';
export { registerAppLinkRoutes } from './adapters/http-routes.ts';
export { createAppLinks } from './application/app-links.ts';
