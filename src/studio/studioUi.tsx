import type { ReactNode } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  LoaderCircle,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { SyncPhase } from './studioApi';
import type { StudioToast, StudioToastKind } from './types';

/* ---- Shared labels -------------------------------------------------------- */

export const GITHUB_SOURCE_LABEL: Record<string, string> = {
  oauth: 'GitHub 授权（OAuth）',
  file: '本地授权文件',
  env: '环境变量凭据',
  dev: '本机开发凭据',
  none: '未连接',
};

export const SYNC_PHASE_LABEL: Record<SyncPhase, string> = {
  idle: '尚未同步',
  preparing: '准备中',
  uploading: '上传中',
  committing: '提交中',
  workflow: '等待 Actions',
  verifying: '验证部署',
  success: '同步成功',
  up_to_date: '已是最新',
  error: '同步失败',
};

export type Tone = 'neutral' | 'pine' | 'accent' | 'gold' | 'danger' | 'muted';

export function syncPhaseTone(phase: SyncPhase): Tone {
  if (phase === 'success' || phase === 'up_to_date') return 'pine';
  if (phase === 'error') return 'danger';
  if (phase === 'idle') return 'muted';
  return 'accent';
}

/* ---- Layout helpers ------------------------------------------------------- */

export function PageIntro({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="studio-page-intro">
      <div className="studio-page-intro-text">
        <span className="st-eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="studio-page-intro-actions">{actions}</div> : null}
    </header>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  dot = false,
  title,
}: {
  children: ReactNode;
  tone?: Tone;
  dot?: boolean;
  title?: string;
}) {
  return (
    <span className={`st-badge st-badge--${tone}`} title={title}>
      {dot ? <i className="st-badge-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
  compact = false,
}: {
  icon?: LucideIcon;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`st-empty${compact ? ' st-empty--compact' : ''}`}>
      {Icon ? (
        <span className="st-empty-icon" aria-hidden="true">
          <Icon size={22} strokeWidth={1.6} />
        </span>
      ) : null}
      <strong>{title}</strong>
      {text ? <p>{text}</p> : null}
      {action ? <div className="st-empty-action">{action}</div> : null}
    </div>
  );
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
  className,
  optional = false,
}: {
  label: ReactNode;
  hint?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
  optional?: boolean;
}) {
  return (
    <div className={`st-field${className ? ` ${className}` : ''}`}>
      <label className="st-field-label" htmlFor={htmlFor}>
        <span>{label}</span>
        {optional ? <em>选填</em> : null}
      </label>
      {children}
      {hint ? <p className="st-field-hint">{hint}</p> : null}
    </div>
  );
}

export function Spinner({ size = 15 }: { size?: number }) {
  return <LoaderCircle size={size} className="spin" aria-hidden="true" />;
}

export function MoveButtons({
  onUp,
  onDown,
  upDisabled = false,
  downDisabled = false,
  label,
}: {
  onUp: () => void;
  onDown: () => void;
  upDisabled?: boolean;
  downDisabled?: boolean;
  label: string;
}) {
  return (
    <span className="st-move">
      <button
        type="button"
        className="st-icon-btn"
        onClick={onUp}
        disabled={upDisabled}
        title="上移"
        aria-label={`上移：${label}`}
      >
        <ChevronUp size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="st-icon-btn"
        onClick={onDown}
        disabled={downDisabled}
        title="下移"
        aria-label={`下移：${label}`}
      >
        <ChevronDown size={16} aria-hidden="true" />
      </button>
    </span>
  );
}

/* ---- Toasts --------------------------------------------------------------- */

const TOAST_ICON: Record<StudioToastKind, LucideIcon> = {
  success: CheckCircle2,
  info: Info,
  error: AlertCircle,
};

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: StudioToast[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div className="studio-toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => {
        const Icon = TOAST_ICON[toast.kind];
        return (
          <div
            key={toast.id}
            className={`studio-toast studio-toast--${toast.kind}`}
            role={toast.kind === 'error' ? 'alert' : 'status'}
          >
            <Icon size={17} aria-hidden="true" />
            <span className="studio-toast-text">{toast.message}</span>
            <button
              type="button"
              className="studio-toast-close"
              aria-label="关闭提示"
              onClick={() => onDismiss(toast.id)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* ---- Clipboard ------------------------------------------------------------ */

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Format a byte count for log lines / hints (kept tiny on purpose). */
export function shortSha(sha: string | null | undefined): string {
  if (!sha) return '';
  return sha.length > 8 ? sha.slice(0, 8) : sha;
}
