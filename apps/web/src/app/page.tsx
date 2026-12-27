'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { useAuth } from '@/features/auth/hooks/use-auth';

export default function HomePage() {
  const router = useRouter();
  const { me, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;
    if (me?.authenticated) {
      router.replace('/dashboard');
    } else if (me?.authenticationLevel === 'partial_company_select') {
      router.replace('/select-company');
    } else {
      router.replace('/login');
    }
  }, [isLoading, me, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted">
      Loading VATS ERP...
    </div>
  );
}
