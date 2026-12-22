import { ArrowLeft, Feather } from 'lucide-react';
import { Link } from '../lib/router';

export default function NotFoundPage() {
  return (
    <div className="subpage not-found-page">
      <div className="container not-found-inner">
        <span className="not-found-code">404</span>
        <Feather size={42} strokeWidth={1.2} aria-hidden="true" />
        <h1>页面未找到</h1>
        <p>链接可能已经失效，或者这只鸟还没有被记录。</p>
        <div className="not-found-actions">
          <Link className="btn btn-dark btn-lg" to="/">
            <ArrowLeft size={16} aria-hidden="true" />
            回到首页
          </Link>
          <Link className="btn btn-outline btn-lg" to="/atlas">
            浏览图鉴
          </Link>
        </div>
      </div>
    </div>
  );
}
