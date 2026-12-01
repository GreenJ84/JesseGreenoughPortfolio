'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
const routes = new Set(['/', '/about', '/skills', '/projects', '/education', '/work', '/resumes']);
export default function VisitorTracker() {
  const path = usePathname();
  useEffect(() => {
    if (!path || !routes.has(path) || navigator.doNotTrack === '1') return;
    const day = new Date().toISOString().slice(0, 10);
    let visitor: string | undefined;
    try {
      const stored = localStorage.getItem('portfolio-visit');
      const candidate = stored?.startsWith(`${day}.`) ? stored.slice(11) : '';
      visitor = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidate) ? candidate : crypto.randomUUID();
      localStorage.setItem('portfolio-visit', `${day}.${visitor}`);
    } catch { /* Server cookie remains the fallback when storage is unavailable. */ }
    void fetch('/api/metrics/visit', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', keepalive: true, body: JSON.stringify({ route: path, visitor }) }).catch(() => {});
  }, [path]);
  return null;
}
