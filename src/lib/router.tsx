import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';

interface NavigateOptions {
  replace?: boolean;
  scroll?: boolean;
}

interface RouterValue {
  pathname: string;
  search: string;
  navigate: (to: string, options?: NavigateOptions) => void;
}

const RouterContext = createContext<RouterValue | null>(null);

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.replace(/\/+$/, '') || '/';
}

// `/` for local/VPS builds, `/yuji-bird-journal` for a GitHub Pages project site.
export const BASE_PATH = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

export function withBasePath(path: string): string {
  if (/^(?:[a-z]+:)?\/\//i.test(path) || /^(?:mailto:|tel:|#)/i.test(path)) return path;
  if (!BASE_PATH) return path.startsWith('/') ? path : `/${path}`;
  if (path === '/') return `${BASE_PATH}/`;
  return path.startsWith('/') ? `${BASE_PATH}${path}` : `${BASE_PATH}/${path}`;
}

export function absoluteSiteUrl(path: string): string {
  return `${window.location.origin}${withBasePath(path)}`;
}

function stripBasePath(pathname: string): string {
  if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))) {
    return normalizePath(pathname.slice(BASE_PATH.length) || '/');
  }
  return normalizePath(pathname);
}

function readLocation(): { pathname: string; search: string } {
  return { pathname: stripBasePath(window.location.pathname), search: window.location.search };
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState(readLocation);

  useEffect(() => {
    const onPopState = () => setLocation(readLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options: NavigateOptions = {}) => {
    const targetPath = withBasePath(to);
    let url: URL;
    try {
      url = new URL(targetPath, window.location.origin);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) {
      window.location.href = to;
      return;
    }
    const target = `${url.pathname}${url.search}${url.hash}`;
    if (options.replace) window.history.replaceState(null, '', target);
    else window.history.pushState(null, '', target);
    setLocation(readLocation());
    if (options.scroll !== false && !url.hash) window.scrollTo(0, 0);
  }, []);

  const value = useMemo<RouterValue>(
    () => ({ pathname: location.pathname, search: location.search, navigate }),
    [location, navigate],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const value = useContext(RouterContext);
  if (!value) throw new Error('useRouter must be used inside RouterProvider');
  return value;
}

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
}

export function Link({ to, onClick, ...rest }: LinkProps) {
  const { navigate } = useRouter();
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      /^(?:https?:|mailto:|tel:)/i.test(to)
    ) {
      return;
    }
    event.preventDefault();
    navigate(to);
  };
  return <a href={withBasePath(to)} {...rest} onClick={handleClick} />;
}
