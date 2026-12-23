// In development, /api is relayed to the chat API (prefix kept), as nginx does in the image. The page signs in with
// the identity provider directly.
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { themeScriptPlugin } from 'core-ui/vite';
import { defineConfig } from 'vite';

const chatApi = { target: process.env.CHAT_API_URL ?? 'http://localhost:8400' };
const api = { '/api': chatApi };

export default defineConfig({
    plugins: [react(), tailwindcss(), themeScriptPlugin()],
    // A single copy of React in the bundle, even when core-ui is linked locally (npm link).
    resolve: { dedupe: ['react', 'react-dom'] },
    // Same origin as the image (http://localhost:5175): the only sign-in return the "chat-ui" client of the development identity provider accepts.
    server: { port: 5175, strictPort: true, proxy: api },
    preview: { port: 5175, strictPort: true, proxy: api }
});
