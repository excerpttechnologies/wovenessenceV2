'use client';
import Icon from './Icon';
import { useImageWithFallback } from '@/lib/useImageFallback';

/* Product thumbnail with a real fallback.

   The till was rendering <img src={row.image}> directly. A staff photo that
   has been deleted, or a path that never resolved, then renders as the
   browser's broken-image placeholder - which is a different SIZE from the
   image it replaces, so one missing photo pushes the whole row out of
   alignment and the operator loses their place in the list.

   This keeps the box the same size whatever happens: no image, a broken
   image and a loading image all occupy exactly the declared square. The
   fallback shows the item's initials, which is more use at a counter than a
   generic icon - it tells the operator which line they are looking at.

   With R2 delivery enabled, useImageWithFallback tries the primary URL, falls
   back once to a local `/images/...` or `/august_8A_images/...` asset if one
   exists, and caches known-broken URLs to avoid repeat failing requests. */

export function FallbackImg({ src, secondarySrc = '', alt = '', ...props }) {
  const img = useImageWithFallback(src, secondarySrc);
  if (img.failed) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={img.src} alt={alt} onError={img.onError} onLoad={img.onLoad} {...props} />;
}

export default function ProductImage({ src, alt = '', size = 40, width, onOpen, className = '', fit = 'cover' }) {
  const img = useImageWithFallback(src);

  const box = { width: width || size, height: size, minWidth: width || size };
  const initials = String(alt || '')
    .split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

  const inner = !img.failed ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={img.src}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={'block h-full w-full rounded ' + (fit === 'contain' ? 'object-contain' : 'object-cover')}
      onError={img.onError}
      onLoad={img.onLoad}
    />
  ) : (
    <span
      className="flex h-full w-full items-center justify-center rounded bg-[#eef1f7] font-semibold text-inkmuted"
      style={{ fontSize: Math.max(10, Math.round(size / 3.2)) }}
      title={src ? 'Image could not be loaded' : 'No image'}
    >
      {size >= 34 ? initials : <Icon name="eye" size={Math.round(size / 2.4)} />}
    </span>
  );

  if (!onOpen) {
    return <span className={'block shrink-0 overflow-hidden rounded ' + className} style={box}>{inner}</span>;
  }

  return (
    <button
      type="button"
      title={!img.failed ? 'Tap to enlarge' : 'No image'}
      aria-label={!img.failed ? 'Enlarge image of ' + alt : 'No image for ' + alt}
      disabled={img.failed}
      className={'block shrink-0 overflow-hidden rounded ' + (!img.failed ? 'cursor-zoom-in ring-offset-1 hover:ring-2 hover:ring-brand ' : 'cursor-default ') + className}
      style={box}
      onClick={(e) => { e.stopPropagation(); onOpen(img.src); }}
    >
      {inner}
    </button>
  );
}
