import React from 'react';

export default function AppSegmentLoading() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true" aria-label="Memuat halaman">
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-xl" style={{ backgroundColor: 'var(--border)' }} />
        <div className="h-4 w-72 max-w-full rounded-lg" style={{ backgroundColor: 'var(--border)' }} />
      </div>

      <div className="fn-card p-5 flex items-center justify-between gap-4">
        <div className="space-y-2 flex-1">
          <div className="h-3.5 w-32 rounded" style={{ backgroundColor: 'var(--border)' }} />
          <div className="h-7 w-44 rounded-xl" style={{ backgroundColor: 'var(--border)' }} />
        </div>
        <div className="h-10 w-32 rounded-full shrink-0" style={{ backgroundColor: 'var(--primary-soft)' }} />
      </div>

      <div className="fn-card p-5 space-y-3.5">
        <div className="h-14 rounded-2xl" style={{ backgroundColor: 'var(--bg)' }} />
        <div className="h-14 rounded-2xl" style={{ backgroundColor: 'var(--bg)' }} />
        <div className="h-14 rounded-2xl" style={{ backgroundColor: 'var(--bg)' }} />
      </div>
    </div>
  );
}