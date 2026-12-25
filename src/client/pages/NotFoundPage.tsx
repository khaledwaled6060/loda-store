import { Link } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { useTitle } from '../state';

export function NotFoundPage() {
  useTitle('Page Not Found | Loda Store');
  return (
    <div className="container">
      <div className="notfound">
        <span className="code">404</span>
        <h1>Page not found</h1>
        <p>The link may have changed or the page may have been removed. You can return to the store or browse apps.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link to="/" className="btn btn-primary">
            <Icon name="home" size={17} />
            Home
          </Link>
          <Link to="/apps" className="btn btn-ghost">
            <Icon name="grid" size={17} />
            Apps
          </Link>
        </div>
      </div>
    </div>
  );
}
