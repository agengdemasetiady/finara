'use client';

import React, { useEffect, useState } from 'react';
import { Moon, Sun } from '@phosphor-icons/react';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [dark, setDark] = useState(false);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === 'dark');
  }, []);

  function toggleTheme() {
    const next = !dark;
    const theme = next ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('finara-theme', theme);
    } catch {}

    setAnimating(true);
    setDark(next);
    window.setTimeout(() => setAnimating(false), 300);
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
      className="group inline-flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 cursor-pointer active:scale-[0.97] hover:bg-[var(--bg)]"
      style={{ color: 'var(--ink)' }}
    >
      <span
        className={`inline-flex items-center justify-center shrink-0 transition-transform duration-300 ${
          animating ? 'rotate-180 scale-110' : 'group-hover:rotate-12'
        }`}
        style={{ color: dark ? 'var(--accent-strong)' : 'var(--primary)' }}
      >
        {dark ? <Sun size={20} weight="duotone" /> : <Moon size={20} weight="duotone" />}
      </span>
      {!compact && <span>{dark ? 'Mode terang' : 'Mode gelap'}</span>}
    </button>
  );
}