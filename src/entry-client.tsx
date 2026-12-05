import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './App';
import { createPlatformBridge } from './platform/detect';
import './styles/index.css';

async function bootstrap() {
  const container = document.getElementById('root');
  if (!container) {
    throw new Error('Root element #root not found');
  }

  const bridge = createPlatformBridge();
  if (bridge.hydrate) {
    await bridge.hydrate();
  }

  const tree = (
    <StrictMode>
      <App bridge={bridge} />
    </StrictMode>
  );

  const hasSsrMarkup =
    container.firstElementChild !== null && container.innerHTML !== '<!--app-html-->';

  if (hasSsrMarkup) {
    hydrateRoot(container, tree);
  } else {
    createRoot(container).render(tree);
  }
}

void bootstrap();
