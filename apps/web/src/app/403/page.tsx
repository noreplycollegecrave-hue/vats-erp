import Link from 'next/link';

export default function ForbiddenPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <h1 className="text-xl font-semibold text-danger">403 — Access Denied</h1>
      <p className="mt-2 max-w-md text-xs text-muted">
        You do not have permission to access this resource in the active company scope.
      </p>
      <Link
        href="/dashboard"
        className="mt-5 rounded-md bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-secondary"
      >
        Return to Dashboard
      </Link>
    </div>
  );
}
