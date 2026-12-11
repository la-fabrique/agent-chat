// Changes a person's groups in Keycloak, and reads the identifier tokens give a person, as the company's administrator
// would, through Keycloak's admin API.

export class KeycloakAdmin {
    private readonly server: string;
    private readonly realm: string;
    private readonly credentials: { username: string; password: string };

    /** `issuer`: the realm's issuer, whose server also serves the admin API. */
    constructor(issuer: string, credentials: { username: string; password: string }) {
        const [server, realm] = issuer.split('/realms/');
        if (!server || !realm) throw new Error(`not a Keycloak realm issuer: ${issuer}`);
        this.server = server;
        this.realm = realm;
        this.credentials = credentials;
    }

    async removeFromGroup(username: string, group: string): Promise<void> {
        await this.groupMembership('DELETE', username, group);
    }

    async addToGroup(username: string, group: string): Promise<void> {
        await this.groupMembership('PUT', username, group);
    }

    /** The subject of the person's tokens. */
    async userId(username: string): Promise<string> {
        const [user] = await this.read<{ id: string }[]>(`users?username=${encodeURIComponent(username)}&exact=true`);
        if (!user) throw new Error(`no user ${username} in ${this.realm}`);
        return user.id;
    }

    private async groupMembership(method: 'PUT' | 'DELETE', username: string, group: string): Promise<void> {
        const userId = await this.userId(username);
        const found = (await this.read<{ id: string; name: string }[]>(`groups?search=${encodeURIComponent(group)}&exact=true`)).find(g => g.name === group);
        if (!found) throw new Error(`no group ${group} in ${this.realm}`);
        const response = await fetch(this.adminUrl(`users/${userId}/groups/${found.id}`), { method, headers: await this.headers() });
        if (!response.ok) throw new Error(`${method} of ${username} in ${group} refused (${response.status})`);
    }

    private async read<T>(path: string): Promise<T> {
        const response = await fetch(this.adminUrl(path), { headers: await this.headers() });
        if (!response.ok) throw new Error(`admin read ${path} refused (${response.status})`);
        return (await response.json()) as T;
    }

    private adminUrl(path: string): string {
        return `${this.server}/admin/realms/${this.realm}/${path}`;
    }

    private async headers(): Promise<Record<string, string>> {
        const response = await fetch(`${this.server}/realms/master/protocol/openid-connect/token`, {
            method: 'POST',
            body: new URLSearchParams({ grant_type: 'password', client_id: 'admin-cli', ...this.credentials })
        });
        const body = (await response.json()) as { access_token?: string };
        if (!body.access_token) throw new Error(`no admin token (status ${response.status})`);
        return { authorization: `Bearer ${body.access_token}` };
    }
}
