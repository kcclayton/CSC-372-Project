import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Alert from '../components/Alert';
import { useAuth } from '../context/AuthContext';

const COPY = {
  login: {
    title: 'Log in',
    submit: 'Log in',
    switchText: 'New here?',
    switchLink: '/register',
    switchLabel: 'Create an account',
  },
  register: {
    title: 'Create an account',
    submit: 'Create account',
    switchText: 'Already have an account?',
    switchLink: '/login',
    switchLabel: 'Log in',
  },
};

export default function AuthPage({ mode }) {
  const isLogin = mode === 'login';
  const copy = COPY[mode];
  const { login, register, status } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === 'authenticated') {
    return <Navigate to={location.state?.from || '/'} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isLogin) {
        await login(username, password);
      } else {
        await register(username, password);
      }
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err);
      setSubmitting(false);
    }
  }

  const usernameError = error?.details?.username;
  const passwordError = error?.details?.password;

  return (
    <div className="auth-layout">
      <main id="main" className="auth-card" tabIndex={-1}>
        <h1>{copy.title}</h1>
        <p className="muted">Track near-Earth asteroid close approaches from NASA's data.</p>

        <Alert kind="error">{error && error.message}</Alert>

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              required
              minLength={3}
              maxLength={40}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              aria-invalid={Boolean(usernameError)}
              aria-describedby={usernameError ? 'username-hint username-error' : 'username-hint'}
            />
            <p id="username-hint" className="hint">
              3–40 letters, numbers or underscores.
            </p>
            {usernameError && (
              <p id="username-error" className="field-error">
                Username {usernameError}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(passwordError)}
              aria-describedby={passwordError ? 'password-hint password-error' : 'password-hint'}
            />
            <p id="password-hint" className="hint">
              {isLogin ? 'Enter the password you set when you registered.' : 'At least 8 characters.'}
            </p>
            {passwordError && (
              <p id="password-error" className="field-error">
                Password {passwordError}
              </p>
            )}
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Please wait…' : copy.submit}
          </button>
        </form>

        <p className="switch-auth">
          {copy.switchText} <Link to={copy.switchLink}>{copy.switchLabel}</Link>
        </p>
      </main>
    </div>
  );
}
