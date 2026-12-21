import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  LogOut,
  ServerOff,
  ShieldCheck,
  X,
} from 'lucide-react';
import ModalShell from './ModalShell';

interface AdminLoginModalProps {
  admin: boolean;
  backendAvailable: boolean;
  onClose: () => void;
  onLogin: (password: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

export default function AdminLoginModal({
  admin,
  backendAvailable,
  onClose,
  onLogin,
  onLogout,
}: AdminLoginModalProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!password) {
      setError('请输入管理员密码');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onLogin(password);
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请稍后再试');
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onLogout();
    } catch (err) {
      setError(err instanceof Error ? err.message : '退出失败，请稍后再试');
      setBusy(false);
    }
  };

  return (
    <ModalShell onClose={onClose} labelledBy="admin-modal-title" className="admin-modal">
      <div className="admin-modal-inner">
        <button
          type="button"
          className="detail-close admin-close"
          aria-label="关闭管理员窗口"
          onClick={onClose}
          data-autofocus
        >
          <X size={20} />
        </button>

        <span className="admin-kicker">Owner access</span>
        <span className="admin-icon" aria-hidden="true">
          {!backendAvailable ? <ServerOff size={25} /> : admin ? <ShieldCheck size={25} /> : <Lock size={25} />}
        </span>

        <h2 id="admin-modal-title">
          {!backendAvailable ? '管理员功能需要网站服务器' : admin ? '管理员已登录' : '站主入口'}
        </h2>

        {!backendAvailable ? (
          <>
            <p className="admin-desc">
               当前打开的是纯静态展示版本，访客可以正常浏览所有公开照片，但不能登录发布内容。
            </p>
            <div className="admin-note">
              <strong>启用发布功能</strong>
              <p>
                请在项目目录运行 <code>pnpm start</code>（或使用 Docker / Node 服务器部署），
                 然后用管理员密码登录，即可上传、编辑和管理公开照片。
              </p>
            </div>
            <button type="button" className="btn btn-dark admin-submit" onClick={onClose}>
              知道了
            </button>
          </>
        ) : admin ? (
          <>
            <p className="admin-desc">
               你现在可以上传照片、编辑或删除站主照片，也可以备份与恢复整站内容。
              访客只能浏览、收藏与生成分享卡片。
            </p>
            <div className="admin-note admin-note--ok">
              <ShieldCheck size={17} aria-hidden="true" />
              <p>管理员登录通过 HttpOnly Cookie 保持 7 天；退出后，本设备上的管理入口会立即锁定。</p>
            </div>
            <div className="admin-actions">
              <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
                返回网站
              </button>
              <button type="button" className="btn btn-danger" onClick={handleLogout} disabled={busy}>
                {busy ? (
                  <LoaderCircle size={16} className="spin" aria-hidden="true" />
                ) : (
                  <LogOut size={16} aria-hidden="true" />
                )}
                {busy ? '正在退出…' : '退出管理员登录'}
              </button>
            </div>
          </>
        ) : (
          <form className="admin-form" onSubmit={handleSubmit} noValidate>
            <p className="admin-desc">
              访客可以自由浏览、收藏与分享；上传照片、修改图鉴和删除内容仅对站主开放。
              请输入管理员密码继续。
            </p>
            <div className="form-field">
              <label htmlFor="admin-password">管理员密码</label>
              <div className="admin-password-wrap">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (error) setError('');
                  }}
                  placeholder="请输入管理员密码"
                  autoComplete="current-password"
                  autoFocus
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'admin-password-error' : undefined}
                />
                <button
                  type="button"
                  className="admin-password-toggle"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            {error && (
              <p className="admin-error" id="admin-password-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-dark btn-lg admin-submit" disabled={busy}>
              {busy ? (
                <LoaderCircle size={17} className="spin" aria-hidden="true" />
              ) : (
                <Lock size={16} aria-hidden="true" />
              )}
              {busy ? '正在验证…' : '登录管理员'}
            </button>
            <p className="admin-footnote">
              登录后可在页脚「站主管理」中上传、编辑、删除以及导出 / 导入整站备份。
            </p>
          </form>
        )}
      </div>
    </ModalShell>
  );
}
