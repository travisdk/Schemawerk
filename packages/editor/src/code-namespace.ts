// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/** Et C#-namespace ud fra et filnavn (uden endelse) eller en titel: `order-sys.swerk` → `OrderSys`. */
export function suggestNamespace(name: string | null): string {
  const words = (name ?? '')
    .replace(/\.[^./\\]*$/, '')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const joined = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
  return /^[0-9]/.test(joined) ? `_${joined}` : joined;
}
