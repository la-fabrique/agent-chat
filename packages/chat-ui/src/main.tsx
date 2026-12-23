import 'core-ui/theme.css';
import { ThemeProvider } from 'core-ui/ThemeProvider';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { startI18n } from './shared/model/i18n.ts';

const root = document.getElementById('root');
if (!root) throw new Error('missing #root element');

// Nothing is shown before the texts are read: the first screen is already in the person's language.
await startI18n();
createRoot(root).render(
    <StrictMode>
        <ThemeProvider>
            <App />
        </ThemeProvider>
    </StrictMode>
);
