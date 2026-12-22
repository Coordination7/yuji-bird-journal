import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, Download, RotateCw, X } from 'lucide-react';
import type { BirdSpecies } from '../data/species';
import { triggerShareCardDownload } from '../lib/shareCard';
import type { SightingRecord } from '../lib/types';
import './SharePreviewModal.css';

export type SharePreviewState =
  | { status: 'loading' }
  | { status: 'ready'; blob: Blob; url: string; filename: string }
  | { status: 'error'; message: string };

interface SharePreviewModalProps {
  record: SightingRecord;
  species: BirdSpecies;
  state: SharePreviewState;
  onClose: () => void;
  onRetry: () => void;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function SharePreviewModal({
  record,
  species,
  state,
  onClose,
  onRetry,
}: SharePreviewModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    if (state.status !== 'ready') setDownloaded(false);
  }, [state.status]);

  // Retry unmounts the button that was focused; pull focus back into the dialog.
  useEffect(() => {
    if (state.status !== 'loading') return;
    const timer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (panel && !panel.contains(document.activeElement)) {
        (closeRef.current ?? panel).focus({ preventScroll: true });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [state.status]);

  // Nested dialog: portal above the detail modal, make the detail inert while
  // open, trap Tab/Escape/arrow keys in the capture phase, and restore focus.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const detailModal = document.querySelector('.detail-modal');
    const detailOverlay =
      detailModal instanceof HTMLElement ? detailModal.closest('.overlay') : null;
    let priorAriaHidden: string | null = null;
    let hidDetail = false;
    if (detailOverlay instanceof HTMLElement) {
      priorAriaHidden = detailOverlay.getAttribute('aria-hidden');
      detailOverlay.setAttribute('inert', '');
      detailOverlay.setAttribute('aria-hidden', 'true');
      hidDetail = true;
    }

    const focusTimer = window.setTimeout(() => {
      closeRef.current?.focus({ preventScroll: true });
    }, 20);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      event.preventDefault();
      event.stopPropagation();
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0 && el.getAttribute('aria-hidden') !== 'true',
      );
      if (!focusables.length) {
        panel.focus({ preventScroll: true });
        return;
      }
      const active = document.activeElement;
      const index = focusables.findIndex((el) => el === active);
      const nextIndex =
        index === -1
          ? event.shiftKey
            ? focusables.length - 1
            : 0
          : (index + (event.shiftKey ? -1 : 1) + focusables.length) % focusables.length;
      focusables[nextIndex].focus({ preventScroll: true });
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      if (hidDetail && detailOverlay instanceof HTMLElement) {
        detailOverlay.removeAttribute('inert');
        if (priorAriaHidden === null) detailOverlay.removeAttribute('aria-hidden');
        else detailOverlay.setAttribute('aria-hidden', priorAriaHidden);
      }
      const restore = () => {
        if (previous && previous.isConnected) previous.focus({ preventScroll: true });
      };
      restore();
      // A backdrop click can move focus to <body> after the mousedown handler
      // unmounts this dialog; put it back once the click has fully settled.
      window.setTimeout(() => {
        if (!previous || !previous.isConnected || document.querySelector('.share-preview')) return;
        const active = document.activeElement;
        if (!active || active === document.body || !document.contains(active)) restore();
      }, 0);
    };
  }, []);

  const handleBackdrop = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onCloseRef.current();
  };

  const handleDownload = () => {
    if (state.status !== 'ready') return;
    triggerShareCardDownload(state.blob, state.filename);
    setDownloaded(true);
  };

  return createPortal(
    <div
      className="share-preview"
      onMouseDown={handleBackdrop}
      onClick={handleBackdrop}
      data-state={state.status}
    >
      <div
        ref={panelRef}
        className="share-preview-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-preview-title"
        aria-describedby="share-preview-meta"
        aria-busy={state.status === 'loading'}
        data-escape-local="true"
        data-testid="share-preview-dialog"
        tabIndex={-1}
      >
        <button
          type="button"
          className="share-preview-x"
          onClick={() => onCloseRef.current()}
          aria-label="关闭分享卡片预览"
        >
          <X size={18} aria-hidden="true" />
        </button>

        <div className="share-preview-stage">
          {state.status === 'loading' && (
            <div className="share-preview-loading" role="status" aria-live="polite">
              <div className="share-preview-skeleton" aria-hidden="true" />
              <span className="share-preview-loading-text">正在生成卡片…</span>
            </div>
          )}

          {state.status === 'error' && (
            <div className="share-preview-error" role="alert">
              <span className="share-preview-error-icon" aria-hidden="true">
                <AlertCircle size={22} />
              </span>
              <p className="share-preview-error-title">生成失败</p>
              <p className="share-preview-error-text">{state.message}</p>
              <button type="button" className="share-preview-btn share-preview-btn--primary share-preview-retry" onClick={onRetry}>
                <RotateCw size={15} aria-hidden="true" />
                重试
              </button>
            </div>
          )}

          {state.status === 'ready' && (
            <img
              className="share-preview-image"
              src={state.url}
              alt={`${species.name} 分享卡片预览`}
              width={1200}
              height={1500}
              draggable={false}
            />
          )}
        </div>

        <header className="share-preview-head">
          <span className="share-preview-kicker">羽迹 · 观鸟图鉴</span>
          <h2 id="share-preview-title" className="share-preview-title">
            分享卡片预览
          </h2>
          <p id="share-preview-meta" className="share-preview-meta">
            1200 × 1500 · PNG
          </p>
        </header>

        <footer className="share-preview-foot">
          <div className="share-preview-actions">
            <button
              type="button"
              className="share-preview-btn share-preview-btn--primary share-preview-download"
              onClick={handleDownload}
              disabled={state.status !== 'ready'}
            >
              <Download size={16} aria-hidden="true" />
              下载 PNG
            </button>
            <button
              type="button"
              ref={closeRef}
              className="share-preview-btn share-preview-btn--ghost share-preview-close"
              onClick={() => onCloseRef.current()}
            >
              关闭
            </button>
          </div>
          <p className="share-preview-status" role="status" aria-live="polite">
            {downloaded && state.status === 'ready' ? (
              <>
                <Check size={13} aria-hidden="true" />
                已开始下载
              </>
            ) : null}
          </p>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
