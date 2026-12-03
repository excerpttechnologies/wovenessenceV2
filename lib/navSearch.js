/* Flatten the permission-filtered sidebar tree into navigable leaves,
   keeping each entry's parent trail so results can show the full path
   (Reports > Stock Reports > Barcode Report). Parents without an href
   contribute their label to the trail but are not results themselves. */
export function flattenNav(items, trail = []) {
  const out = [];
  for (const item of items || []) {
    if (!item) continue;
    const path = [...trail, item.label].filter(Boolean);
    if (item.href) {
      out.push({ href: item.href, label: item.label, path, icon: item.icon });
    }
    if (Array.isArray(item.children) && item.children.length) {
      out.push(...flattenNav(item.children, path));
    }
  }
  return out;
}

/* Case-insensitive partial match against the label, the route and every
   ancestor label - so "barcode", "reports" or a parent name all find the
   page. One entry per href: aliases that share a route collapse. */
export function searchNav(items, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const seen = new Set();
  return flattenNav(items)
    .filter((entry) => {
      if (seen.has(entry.href)) return false;
      seen.add(entry.href);
      const hay = `${entry.label} ${entry.href} ${entry.path.join(' ')}`.toLowerCase();
      return q.split(/\s+/).every((token) => hay.includes(token));
    });
}
