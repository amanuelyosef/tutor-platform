import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { getFirebaseAnalytics } from './lib/firebase';

// Lazily attempt analytics only where supported; never throws in offline/prototype mode.
void getFirebaseAnalytics();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
