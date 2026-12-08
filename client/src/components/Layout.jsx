import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand">
            NEO Close-Approach Tracker
          </Link>

          <nav aria-label="Main">
            <ul className="nav-list">
              <li>
                <NavLink to="/" end>
                  Approaches
                </NavLink>
              </li>
              <li>
                <NavLink to="/watchlist">My watchlist</NavLink>
              </li>
            </ul>
          </nav>

          <div className="user-area">
            <span>
              Signed in as <strong>{user?.username}</strong>
            </span>
            <button type="button" className="btn btn-secondary" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </div>
      </header>

      <main id="main" className="container" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container">
          <p>
            Close-approach data from the NASA JPL Small-Body Database (SSD/CNEOS) Close-Approach Data
            API. Times are approximate UTC.
          </p>
        </div>
      </footer>
    </>
  );
}
