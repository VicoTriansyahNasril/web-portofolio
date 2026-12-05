/** Crash screen for the error boundary: plain markup so it costs nothing. */
export default function ErrorFallback({
  error,
  resetErrorBoundary,
}: {
  error: Error;
  resetErrorBoundary: () => void;
}) {
  return (
    <div className="err-fallback" role="alert">
      <h2>Ada yang tidak beres</h2>
      <p>{error.message}</p>
      <button type="button" onClick={resetErrorBoundary}>
        Coba lagi
      </button>
    </div>
  );
}
