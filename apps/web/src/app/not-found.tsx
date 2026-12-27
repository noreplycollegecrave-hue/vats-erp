import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <h1 className="text-lg font-semibold text-primary">Page Not Found</h1>
      <p className="mt-2 text-xs text-muted">The requested route does not exist in VATS ERP.</p>
      <Link
        href="/"
        className="mt-4 rounded-md bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-secondary"
      >
        Return to System Status
      </Link>
    </div>
  );
}
