#!/usr/bin/env node
// The file is read on every request: rerunning `npm run spec:html` and reloading the page is enough.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const page = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages/dev-test-agent/reports/specs.html');
const port = Number(process.env.PORT ?? 8070);

createServer(async (req, res) => {
    if (req.url !== '/' && req.url !== '/index.html') {
        res.writeHead(404).end();
        return;
    }
    try {
        const html = await readFile(page);
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
    } catch {
        res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end('specs.html absent : lancer npm run spec:html\n');
    }
})
    // Local only: the page must not be exposed on the network.
    .listen(port, '127.0.0.1', () => console.log(`Specs : http://localhost:${port}`));
