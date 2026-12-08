/**
 * Announces messages to assistive tech. Errors use role="alert" (interrupts),
 * success uses role="status" (polite).
 */
export default function Alert({ kind = 'error', children }) {
  if (!children) return null;
  const isError = kind === 'error';
  return (
    <div
      className={`alert alert-${kind}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
    >
      {children}
    </div>
  );
}
