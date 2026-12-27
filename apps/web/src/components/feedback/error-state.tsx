import { AlertTriangle } from 'lucide-react';

export function ErrorState({ title, message }: { title: string; message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-md border border-danger/30 bg-danger/5 p-4 text-sm"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
      <div>
        <p className="font-semibold text-danger">{title}</p>
        <p className="mt-0.5 text-xs text-foreground/80">{message}</p>
      </div>
    </div>
  );
}
