'use client';

declare global {
  interface Window {
    __finaraDirtyRoutes?: Set<string>;
    __finaraInFlightMutations?: number;
    __finaraPendingSyncCount?: number;
  }
}

export function beginMutation() {
  if (typeof window === 'undefined') return;
  window.__finaraInFlightMutations = (window.__finaraInFlightMutations || 0) + 1;
}

export function endMutation() {
  if (typeof window === 'undefined') return;
  const next = Math.max(0, (window.__finaraInFlightMutations || 0) - 1);
  window.__finaraInFlightMutations = next;
  if (next === 0) {
    window.dispatchEvent(new Event('finara:mutation-settled'));
  }
}

export function hasInFlightMutations(): boolean {
  if (typeof window === 'undefined') return false;
  return (window.__finaraInFlightMutations || 0) > 0;
}

export function markRoutesDirty(routes: string[], currentPathname?: string) {
  if (typeof window === 'undefined') return;
  if (!window.__finaraDirtyRoutes) {
    window.__finaraDirtyRoutes = new Set<string>();
  }
  for (const route of routes) {
    if (route !== currentPathname) {
      window.__finaraDirtyRoutes.add(route);
    }
  }
}

export function consumeDirtyRoute(pathname: string): boolean {
  if (typeof window === 'undefined' || !window.__finaraDirtyRoutes) return false;
  if (!window.__finaraDirtyRoutes.has(pathname)) return false;
  window.__finaraDirtyRoutes.delete(pathname);
  return true;
}