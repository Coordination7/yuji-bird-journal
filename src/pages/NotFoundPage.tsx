import { ArrowLeft, Feather } from 'lucide-react';
import { Link } from '../lib/router';

export default function NotFoundPage() {
  return (
    <div className="subpage not-found-page">
      <div className="container not-found-inner">
        <span className="not-found-code">404</span>
        <Feather size={42} strokeWidth={1.2} aria-hidden="true" />
        <h1>这一页，暂时没有飞羽的踪迹</h1>
        <p>页面可能已经移动，或者这个鸟种还没有被收录进图鉴。</p>
        <div className="not-found-actions">
          <Link className="btn btn-dark btn-lg" to="/">
            <ArrowLeft size={16} aria-hidden="true" />
            回到首页
          </Link>
          <Link className="btn btn-outline btn-lg" to="/atlas">
            翻开飞羽图鉴
          </Link>
        </div>
      </div>
    </div>
  );
}
