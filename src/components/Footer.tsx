import { useRef } from 'react';
import { ArrowUpRight, BookOpen, Download, Image as ImageIcon, Lock, LogOut, Plus, Upload } from 'lucide-react';
import { Brand } from './Brand';
import { Link } from '../lib/router';
import { STATIC_SITE } from '../lib/site';

interface FooterProps {
  recordCount: number;
  isAdmin: boolean;
  backendAvailable: boolean;
  exporting: boolean;
  onAdd?: () => void;
  onOpenAdmin: () => void;
  onOpenHeroSettings: () => void;
  onLogout: () => void;
  onExport: () => void;
  onImportFile: (file: File) => void;
}

export default function Footer({
  recordCount,
  isAdmin,
  backendAvailable,
  exporting,
  onAdd,
  onOpenAdmin,
  onOpenHeroSettings,
  onLogout,
  onExport,
  onImportFile,
}: FooterProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-cta">
          <div>
            <h2>
              图鉴与足迹<span className="title-dot">.</span>
            </h2>
          </div>
          <div className="footer-cta-actions">
            {isAdmin && onAdd ? (
              <button type="button" className="btn btn-accent btn-lg" onClick={onAdd}>
                <Plus size={18} aria-hidden="true" />
                添加照片
              </button>
            ) : (
              <Link to="/atlas" className="btn btn-accent btn-lg">
                <BookOpen size={18} aria-hidden="true" />
                浏览图鉴
              </Link>
            )}
            <Link to="/map" className="footer-text-link">
              查看足迹
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="footer-grid">
          <div className="footer-brand-col">
            <Brand light />
            <p>一本私人观鸟图鉴。</p>
          </div>

          <nav className="footer-nav" aria-label="页脚导航">
            <span className="footer-col-title">翻一翻</span>
            <Link to="/">首页</Link>
            <Link to="/atlas">飞羽图鉴</Link>
            <Link to="/map">观测足迹</Link>
            <Link to="/about">关于羽迹</Link>
          </nav>

          {isAdmin ? (
            <div className="footer-backup">
              <span className="footer-col-title">站主管理 · 数据与备份</span>
              <div className="footer-backup-actions">
                <button
                  type="button"
                  className="footer-data-btn"
                  onClick={onOpenHeroSettings}
                >
                  <ImageIcon size={16} aria-hidden="true" />
                  首页展示设置
                </button>
                <button
                  type="button"
                  className="footer-data-btn"
                  onClick={onExport}
                  disabled={exporting}
                >
                  <Download size={16} aria-hidden="true" />
                  {exporting ? '正在整理…' : '导出网站图鉴'}
                </button>
                <button
                  type="button"
                  className="footer-data-btn"
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload size={16} aria-hidden="true" />
                  导入备份
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) onImportFile(file);
                    event.target.value = '';
                  }}
                />
              </div>
              <div className="footer-admin-row">
                <span className="footer-backup-count">
                  网站当前公开展示 {recordCount} 张站主照片
                </span>
                <button type="button" className="footer-admin-link" onClick={onLogout}>
                  <LogOut size={13} aria-hidden="true" />
                  退出管理员
                </button>
              </div>
            </div>
          ) : (
            <div className="footer-backup footer-readonly">
              <span className="footer-col-title">{STATIC_SITE ? '只读展示' : '站主管理'}</span>
              {STATIC_SITE ? (
                <div className="footer-backup-actions">
                  <span className="footer-readonly-badge">只读展示 · 本地同步更新</span>
                </div>
              ) : backendAvailable ? (
                <div className="footer-backup-actions">
                  <button type="button" className="footer-data-btn footer-login-btn" onClick={onOpenAdmin}>
                    <Lock size={15} aria-hidden="true" />
                    管理员入口
                  </button>
                </div>
              ) : (
                <p className="footer-offline-note">
                  当前为静态浏览模式。
                  <button type="button" className="footer-admin-link" onClick={onOpenAdmin}>
                    管理员入口
                  </button>
                </p>
              )}
              <span className="footer-backup-count">
                {recordCount > 0
                  ? `网站当前公开展示 ${recordCount} 张站主照片`
                  : '网站当前暂无站主上传的照片'}
              </span>
            </div>
          )}
        </div>

        <div className="footer-bottom">
          <span>© 2026 羽迹</span>
          <span>
            示例照片来自{' '}
            <a href="https://pixabay.com/service/license-summary/" target="_blank" rel="noreferrer">
              Pixabay
            </a>
            ，遵循 Pixabay Content License；示例照片与拍摄参数仅作展示。
          </span>
        </div>
      </div>
    </footer>
  );
}
