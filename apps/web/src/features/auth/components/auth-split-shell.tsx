import type { ReactNode } from 'react';

import { publicEnv } from '@/config/public-env';

export function AuthSplitShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface lg:flex-row">
      {/* Left Panel (55% Desktop): Industrial Engineering Graphic & Deep Navy Overlay */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-primary px-6 py-6 text-white lg:w-[55%] lg:px-14 lg:py-12">
        {/* Subtle CSS structural engineering grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 600 400"
          className="pointer-events-none absolute -bottom-12 -right-12 hidden h-96 w-auto opacity-10 lg:block"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M40 360 L40 120 L300 40 L560 120 L560 360" />
          <path d="M40 120 L560 120 M170 80 L170 360 M300 40 L300 360 M430 80 L430 360" />
          <path d="M40 240 L560 240 M40 120 L170 240 M170 120 L300 240 M300 120 L430 240 M430 120 L560 240" />
        </svg>

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded border border-white/25 bg-secondary text-sm font-bold tracking-wider text-white">
            VE
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight text-white">VATS ERP</p>
            <p className="text-xs text-white/75">VATS Group — Industrial Operations</p>
          </div>
        </div>

        <div className="relative z-10 my-8 hidden max-w-lg space-y-4 lg:my-0 lg:block">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
            Engineering. Manufacturing. Execution.
          </p>
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-white">
            One connected workspace for your people, projects and operations.
          </h2>
          <p className="text-sm leading-relaxed text-white/80">
            Steel Fabrication, Pre-Engineered Buildings, Sandwich Panels, LGSF Manufacturing, and
            Project Execution across all VATS Group plants and branches.
          </p>
        </div>

        <div className="relative z-10 hidden items-center justify-between border-t border-white/15 pt-4 text-xs text-white/70 lg:flex">
          <span>VATS Group Enterprise Resource Planning</span>
          <span>v{publicEnv.appVersion}</span>
        </div>
      </aside>

      {/* Right Panel (45% Desktop): Centered Form */}
      <main className="flex flex-1 flex-col items-center justify-center bg-surface px-5 py-10 sm:px-8 lg:w-[45%]">
        <div className="w-full max-w-[420px]">{children}</div>
        <footer className="mt-10 text-center text-xs text-muted lg:hidden">
          VATS Group — Enterprise Resource Planning v{publicEnv.appVersion}
        </footer>
      </main>
    </div>
  );
}
