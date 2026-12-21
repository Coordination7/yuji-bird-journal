import { useEffect, useState } from 'react';
import { BookOpen, Menu, Plus, X } from 'lucide-react';
import { Link, useRouter } from '../lib/router';
import { Brand } from './Brand';
import { cx } from '../lib/format';

const NAV = [
  { to: '/', label: '首页', note: 'Home' },
  { to: '/atlas', label: '图鉴', note: 'Atlas' },
  { to: '/map', label: '足迹', note: 'Map' },
  { to: '/about', label: '关于', note: 'About' },
];

interface HeaderProps {
  progress: number;
  isAdmin: boolean;
  onAdd: () => void;
}

export default function Header({ progress, isAdmin, onAdd }: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useRouter();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 920) setMenuOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isActive = (to: string) => {
    if (to === '/') return pathname === '/' || pathname === '/admin';
    if (to === '/atlas') return pathname === '/atlas' || pathname.startsWith('/species');
    return pathname === to;
  };

  return (
    <header className={cx('site-header', scrolled && 'is-scrolled', menuOpen && 'menu-open')}>
      <div className="header-inner container">
        <Brand onClick={() => setMenuOpen(false)} />

        <nav className="desktop-nav" aria-label="主导航">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cx('nav-link', isActive(item.to) && 'is-active')}
              aria-current={isActive(item.to) ? 'page' : undefined}
            >
              <span>{item.label}</span>
              <small>{item.note}</small>
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          {isAdmin ? (
            <button
              type="button"
              className="btn btn-dark btn-sm header-add"
              onClick={() => {
                setMenuOpen(false);
                onAdd();
              }}
            >
              <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
              添加照片
            </button>
          ) : (
            <Link className="btn btn-dark btn-sm header-add" to="/atlas" onClick={() => setMenuOpen(false)}>
              <BookOpen size={15} aria-hidden="true" />
              翻开图鉴
            </Link>
          )}
          <button
            type="button"
            className="menu-toggle"
            aria-label={menuOpen ? '关闭菜单' : '打开菜单'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      <div id="mobile-nav" className={cx('mobile-nav', menuOpen && 'is-open')} hidden={!menuOpen}>
        <nav className="container mobile-nav-inner" aria-label="移动端导航">
          {NAV.map((item, index) => (
            <Link key={item.to} to={item.to} onClick={() => setMenuOpen(false)}>
              <span className="mobile-nav-index">0{index + 1}</span>
              <span className="mobile-nav-label">{item.label}</span>
              <small>{item.note}</small>
            </Link>
          ))}
          {isAdmin ? (
            <button
              type="button"
              className="btn btn-accent mobile-nav-add"
              onClick={() => {
                setMenuOpen(false);
                onAdd();
              }}
            >
              <Plus size={18} aria-hidden="true" />
              添加照片
            </button>
          ) : (
            <Link className="btn btn-accent mobile-nav-add" to="/atlas" onClick={() => setMenuOpen(false)}>
              <BookOpen size={18} aria-hidden="true" />
              翻开飞羽图鉴
            </Link>
          )}
        </nav>
      </div>

      <div className="scroll-progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${Math.min(1, Math.max(0, progress))})` }} />
      </div>
    </header>
  );
}
