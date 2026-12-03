/* Ping the public storefront to drop its cached product/catalog data after
   an admin write. product-eccom's product saves already do this; filter-master
   writes (classification options, filter definitions) need the same ping or
   wovenessence.in keeps serving the previous option lists. */
export function triggerStorefrontRevalidation() {
  const target = process.env.STOREFRONT_URL || process.env.ECOMMERCE_URL || 'https://wovenessence.in';
  try {
    fetch(`${String(target).replace(/\/+$/, '')}/api/v1/products/revalidate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
    }).catch(() => {});
  } catch {}
}
