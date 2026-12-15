import React from 'react';
import { hydrateRoot, createRoot } from 'react-dom/client';
import { App, preloadPage } from './App.js';

const container = document.getElementById('root')!;

if (container.dataset.clearifySsr) {
  // Hydrate once the page's own module is loaded, so the first render matches
  // the pre-rendered markup; a failed load still hydrates (and loads again).
  preloadPage(window.location.pathname)
    .catch(() => undefined)
    .then(() => hydrateRoot(container, <App />));
} else {
  createRoot(container).render(<App />);
}
