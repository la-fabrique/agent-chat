// The deployment's settings, served next to the page: one build of the web app serves any company.
export type DeploymentConfig = { oidcAuthority: string; oidcClientId: string };

export async function readConfig(): Promise<DeploymentConfig> {
    const response = await fetch('/config.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`/config.json: HTTP ${response.status}`);
    return response.json();
}
