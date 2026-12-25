import { Link } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { useTitle } from '../state';

export function NotFoundPage() {
  useTitle('الصفحة غير موجودة | متجر لودا');
  return (
    <div className="container">
      <div className="notfound">
        <span className="code">404</span>
        <h1>الصفحة المطلوبة غير موجودة</h1>
        <p>ربما تغيّر الرابط أو حُذفت الصفحة. يمكنك العودة إلى المتجر أو استعراض التطبيقات.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link to="/" className="btn btn-primary">
            <Icon name="home" size={17} />
            الرئيسية
          </Link>
          <Link to="/apps" className="btn btn-ghost">
            <Icon name="grid" size={17} />
            التطبيقات
          </Link>
        </div>
      </div>
    </div>
  );
}
