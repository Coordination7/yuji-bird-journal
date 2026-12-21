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
            <span className="footer-kicker">Keep looking up</span>
            <h2>
              下一次相遇，
              <br />
              会在哪一根枝头？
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
                翻阅飞羽图鉴
              </Link>
            )}
            <Link to="/map" className="footer-text-link">
              查看观测足迹
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="footer-grid">
          <div className="footer-brand-col">
            <Brand light />
            <p>
              一本关于飞羽的私人观鸟图鉴。
              <br />
              收藏照片、鸟种与每一次相遇。
            </p>
            <span className="footer-since">FIELD ATLAS · SINCE 2025</span>
          </div>

          <nav className="footer-nav" aria-label="页脚导航">
            <span className="footer-col-title">翻一翻</span>
            <Link to="/">首页</Link>
            <Link to="/atlas">飞羽图鉴</Link>
            <Link to="/map">观测地图</Link>
            <Link to="/about">关于</Link>
          </nav>

          {isAdmin ? (
            <div className="footer-backup">
              <span className="footer-col-title">站主管理 · 数据与备份</span>
              <p>
                上传、编辑与删除仅对管理员开放。可以在这里备份或恢复网站上的全部照片与图鉴资料。
              </p>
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
              <span className="footer-col-title">
                {STATIC_SITE ? '公开浏览 · 只读展示' : '公开浏览 · 站主专属管理'}
              </span>
              <p>
                {STATIC_SITE
                  ? '这里展示站主发布的观鸟照片、鸟种与观测记录。浏览、收藏和分享无需登录；照片由站主在本地整理后同步更新。'
                  : '这里展示站主上传的观鸟照片、鸟种与拍摄参数。浏览、收藏和分享无需登录；上传、编辑与删除仅限站主。'}
              </p>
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
                  当前为纯静态展示模式。连接网站服务器后，站主即可登录并发布照片。
                  <button type="button" className="footer-admin-link" onClick={onOpenAdmin}>
                    了解管理员入口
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
          <span>© 2026 羽迹 YUJI FIELD NOTES</span>
          <span>
            示例照片来自{' '}
            <a href="https://pixabay.com/service/license-summary/" target="_blank" rel="noreferrer">
              Pixabay
            </a>
            ，遵循 Pixabay Content License；示例照片与拍摄参数仅作展示。
          </span>
          <span>循着羽迹，与飞鸟相遇。</span>
        </div>
      </div>
    </footer>
  );
}
