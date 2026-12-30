import './strict-zod';
import '@fontsource-variable/figtree';
import '@fontsource/atkinson-hyperlegible-mono/400.css';
import './styles/base.css';
import './styles/app.css';
import './styles/demo.css';
import './styles/lab.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './app';

const root = document.getElementById('root');
if (!root) throw new Error('index.html must contain a #root element.');

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
