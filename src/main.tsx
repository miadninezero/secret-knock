import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary';
import { App } from './App';
import './index.css';

// Chat apps cache link previews per URL. Give links copied from the address bar a versioned
// URL (preserving ?box / ?for and the hash) so they resolve to a fresh preview.
try {
  const shareUrl = new URL(window.location.href);
  if (!shareUrl.searchParams.has('v')) {
    shareUrl.searchParams.set('v', '2');
    window.history.replaceState(window.history.state, '', shareUrl.toString());
  }
} catch {
  // If URL rewriting is unavailable, the page still works on the current URL.
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>
  );
}
