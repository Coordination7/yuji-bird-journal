import { cx } from '../lib/format';
import { Link } from '../lib/router';

export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={cx('brand-mark', className)}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="14" fill="currentColor" />
      <path
        d="M8.4 35.7C13.4 21.6 23.4 11.4 39.7 8.3C37.2 24.1 27.9 36.2 12.8 39.5L8.4 35.7Z"
        fill="var(--paper-light, #f8f4eb)"
      />
      <path
        d="M13.7 35.7C19.3 26.2 26.5 18.4 35.2 12.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M19 27.4C22.3 26.8 25.4 27.5 28.5 29.7M23.8 21.1C27.1 20.5 29.8 21.2 32.4 22.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="37" cy="37" r="3.1" fill="var(--accent, #d86543)" />
    </svg>
  );
}

export function Brand({ light = false, onClick }: { light?: boolean; onClick?: () => void }) {
  return (
    <Link
      to="/"
      className={cx('brand', light && 'brand--light')}
      aria-label="羽迹 · 观鸟图鉴，回到首页"
      onClick={onClick}
    >
      <LogoMark size={40} />
      <span className="brand-text">
        <span className="brand-cn">羽迹</span>
        <span className="brand-en">FIELD ATLAS</span>
      </span>
    </Link>
  );
}
