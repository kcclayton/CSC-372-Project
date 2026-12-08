import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="auth-layout">
      <main id="main" className="auth-card" tabIndex={-1}>
        <h1>Page not found</h1>
        <p>
          <Link to="/">Go to the approaches page</Link>
        </p>
      </main>
    </div>
  );
}
