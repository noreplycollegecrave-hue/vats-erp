const BLOCKED_RETURN_PATHS = new Set([
  '/login',
  '/forgot-password',
  '/reset-password',
  '/activate-account',
  '/session-expired',
  '/403',
]);

export function sanitizeReturnUrl(raw: string | null | undefined): string {
  if (!raw) return '/dashboard';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/dashboard';
  }
  const pathOnly = trimmed.split('?')[0] ?? '';
  if (BLOCKED_RETURN_PATHS.has(pathOnly)) {
    return '/dashboard';
  }
  return trimmed;
}

export function formatIstTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Not available';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
