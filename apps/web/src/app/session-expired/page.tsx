import Link from 'next/link';

export default function SessionExpiredPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <h1 className="text-xl font-semibold text-primary">Session Expired</h1>
      <p className="mt-2 max-w-md text-xs text-muted">
        Your VATS ERP session has expired or was signed out. Please sign in again to continue.
      </p>
      <Link
        href="/login"
        className="mt-5 rounded-md bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-secondary"
      >
        Sign In Again
      </Link>
    </div>
  );
}
