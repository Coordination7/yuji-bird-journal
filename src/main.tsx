import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { RouterProvider } from './lib/router';
import { STATIC_SITE } from './lib/site';
import './styles/index.css';

const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
const isStudio = !STATIC_SITE && (pathname === '/studio' || pathname.endsWith('/studio'));

// The Studio is a separate, desktop-only workbench: lazy-load it so the public
// site bundle stays lean and GitHub Pages static builds never ship the editor.
const StudioApp = lazy(() => import('./studio/StudioApp'));

const container = document.getElementById('root');
if (!container) throw new Error('Root element not found');

const root = createRoot(container);

if (isStudio) {
  document.documentElement.classList.add('studio-mode');
  document.body.classList.add('studio-mode');
  root.render(
    <Suspense
      fallback={
        <div
          style={{
            minHeight: '100vh',
            display: 'grid',
            placeItems: 'center',
            background: '#183a31',
            color: '#f6f0e2',
            fontFamily: "'Microsoft YaHei', 'PingFang SC', sans-serif",
            fontSize: 14,
            letterSpacing: '0.08em',
          }}
        >
          正在打开羽迹工作台…
        </div>
      }
    >
      <StudioApp />
    </Suspense>,
  );
} else {
  root.render(
    <RouterProvider>
      <App />
    </RouterProvider>,
  );
}
