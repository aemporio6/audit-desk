import { useState, type ReactNode } from 'react';

// v3.44.0 (owner 19-12)
// 1) The MAIN app (own domain) has its own "A" logo in the browser tab and inside the app; the github BACKUP copy keeps the
//    old logo, so the two are never mixed up. Not used as a page background.
// 2) Every marketplace / service name is shown with its own current logo. The logo is the site's own icon, fetched live
//    from that site through Google's public favicon service, so it is always the brand's current one. If it cannot load,
//    a coloured letter badge is shown instead.
export const MAIN_HOST = typeof window !== 'undefined' && !/github\.io$/.test(window.location.hostname);
export const APP_LOGO = MAIN_HOST ? '../icons/audit-a.svg' : '../icons/icon-192.png';

export function setFavicon() {
  try {
    document.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]').forEach(l => l.remove());
    const l = document.createElement('link'); l.rel = 'icon'; l.type = MAIN_HOST ? 'image/svg+xml' : 'image/png'; l.href = MAIN_HOST ? '../icons/audit-a-tab.svg' : APP_LOGO; document.head.appendChild(l);
    const a = document.createElement('link'); a.rel = 'apple-touch-icon'; a.href = MAIN_HOST ? '../icons/icon-a-192.png' : '../icons/icon-192.png'; document.head.appendChild(a);
  } catch { /* keep the default icon */ }
}

// name (lower case, any spelling) → [site, badge colour, short letter]
const BRANDS: [RegExp, string, string, string][] = [
  [/\bebay\b|^bay\s*\d|^bay-\d/i, 'ebay.co.uk', '#0064d2', 'e'],
  [/\bon\s*buy\b|\bobuk\b/i, 'onbuy.com', '#00a1de', 'O'],
  [/\bamazon\b|\bamz\b/i, 'amazon.co.uk', '#ff9900', 'a'],
  [/\btik\s*tok\b/i, 'tiktok.com', '#111111', 'T'],
  [/\bali\s*express\b|\baliexpress\b|\balx\b/i, 'aliexpress.com', '#e62e04', 'A'],
  [/\bwise\b/i, 'wise.com', '#9fe870', 'W'],
  [/\bpay\s*pal\b/i, 'paypal.com', '#003087', 'P'],
  [/\bstripe\b/i, 'stripe.com', '#635bff', 'S'],
  [/\bshopify\b/i, 'shopify.com', '#5e8e3e', 'S'],
  [/\betsy\b/i, 'etsy.com', '#f1641e', 'E'],
  [/\bwalmart\b/i, 'walmart.com', '#0071ce', 'W'],
  [/\btemu\b/i, 'temu.com', '#fb7701', 'T'],
  [/\bfruugo\b/i, 'fruugo.co.uk', '#2c3e50', 'F'],
  [/\bmanomano\b/i, 'manomano.co.uk', '#00b2a9', 'M'],
  [/\bcdiscount\b/i, 'cdiscount.com', '#0055a0', 'C'],
  [/\bgoogle\s*drive\b|\bdrive\b/i, 'drive.google.com', '#1a73e8', 'D'],
  [/\bgmail\b/i, 'mail.google.com', '#ea4335', 'G'],
  [/\bhsbc\b/i, 'hsbc.co.uk', '#db0011', 'H'],
  [/\bbarclays\b/i, 'barclays.co.uk', '#00aeef', 'B'],
  [/\brevolut\b/i, 'revolut.com', '#191c1f', 'R'],
  [/\bpayoneer\b/i, 'payoneer.com', '#ff4800', 'P'],
  [/\broyal\s*mail\b/i, 'royalmail.com', '#da202a', 'R'],
  [/\bevri\b|\bhermes\b/i, 'evri.com', '#007bc4', 'E'],
];
export function brandOf(text?: string | null) { if (!text) return null; const s = String(text); for (const [re, site, color, letter] of BRANDS) if (re.test(s)) return { site, color, letter }; return null; }

const bad = new Set<string>();
export function BrandIcon({ name, size = 18 }: { name?: string | null; size?: number }) {
  const b = brandOf(name); const [err, setErr] = useState(() => !!b && bad.has(b.site));
  if (!b) return null;
  const box = { width: size, height: size, borderRadius: 4, flex: 'none' as const, verticalAlign: 'middle', display: 'inline-block' };
  if (err) return <span aria-hidden="true" style={{ ...box, background: b.color, color: '#fff', fontSize: size * 0.62, fontWeight: 800, lineHeight: size + 'px', textAlign: 'center' }}>{b.letter}</span>;
  return <img src={`https://www.google.com/s2/favicons?domain=${b.site}&sz=${size > 16 ? 64 : 32}`} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer"
    style={{ ...box, objectFit: 'contain', background: '#fff' }} onError={() => { bad.add(b.site); setErr(true); }} />;
}

// a name with its logo in front (used in tables, dropdowns, chips and headings)
export function BrandLabel({ text, size = 18, children }: { text?: string | null; size?: number; children?: ReactNode }) {
  if (!brandOf(text)) return <>{children ?? text}</>;
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}><BrandIcon name={text} size={size} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{children ?? text}</span></span>;
}
