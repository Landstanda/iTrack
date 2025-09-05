import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

/**
 * Startup hardening for blank-screen debugging:
 * - Pre-populate #root with visible loading text
 * - Wrap React mount in try/catch and surface errors to the debug overlay
 *   (injected in index.html as window.__showOverlay)
 */
(function start() {
  const rootEl = document.getElementById('root');
  if (!rootEl) {
    // If root is missing, surface this loudly
    const msg = 'Blink Speech: #root element not found in DOM';
    // eslint-disable-next-line no-alert
    alert(msg);
    console.error(msg);
    (window as any).__showOverlay?.(msg);
    return;
  }

  // Visible loading placeholder so we know DOM is actually being painted
  rootEl.innerHTML = `
    <div style="
      font-family: system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Cantarell, Noto Sans, Arial;
      padding: 16px; color: #111; background:#fff; border-bottom:1px solid #eee;
    ">
      Loading Blink Speech UI...
    </div>
  `;

  try {
    // Give the dev overlay (if any) a moment to attach listeners
    setTimeout(() => {
      createRoot(rootEl).render(<App />);
      console.log('[Blink-Speech] React mounted');
    }, 0);
  } catch (err: any) {
    const detail = err?.stack || String(err);
    console.error('[Blink-Speech] React mount failed:', detail);
    (window as any).__showOverlay?.('React mount failed:\n' + detail);
    rootEl.innerHTML = `
      <pre style="white-space:pre-wrap; font-size:12px; color:#b00020; padding:12px;">
React mount failed:
${detail}
      </pre>
    `;
  }
})();
