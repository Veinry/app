import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './App';
import './styles/index.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root not found');
}

const tree = (
  <StrictMode>
    <App />
  </StrictMode>
);

const hasSsrMarkup =
  container.firstElementChild !== null && container.innerHTML !== '<!--app-html-->';

if (hasSsrMarkup) {
  hydrateRoot(container, tree);
} else {
  createRoot(container).render(tree);
}
