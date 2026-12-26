// // // 'use client';
// // // import Link from 'next/link';
// // // import { usePathname } from 'next/navigation';
// // // import { useEffect, useState } from 'react';
// // // import { NAV } from '@/config/nav';
// // // import Icon from './Icon';
// // // import { useScope } from './ScopeContext';

// // // export default function Sidebar({ collapsed }) {
// // //   const pathname = usePathname();
// // //   const { user } = useScope();
// // //   const [open, setOpen] = useState(null);

// // //   /* keep the parent of the current route expanded, like the original */
// // //   useEffect(() => {
// // //     const idx = NAV.findIndex(
// // //       (n) => n.children && n.children.some((c) => pathname === c.href || pathname.startsWith(c.href + '/'))
// // //     );
// // //     if (idx >= 0) setOpen(idx);
// // //   }, [pathname]);

// // //   return (
// // //     <aside
// // //       className={
// // //         'fixed inset-y-0 left-0 z-30 flex flex-col bg-sidebar text-sidebar-text ' +
// // //         (collapsed ? 'w-0 overflow-hidden' : 'w-sidebar')
// // //       }
// // //     >
// // //       <div className="flex items-center gap-3.5 px-5 py-[22px]">
// // //         <span className="relative h-[34px] w-[34px] rounded-full bg-[#6d7789]">
// // //           <span className="absolute -bottom-px -right-px h-2.5 w-2.5 rounded-full border-2 border-sidebar bg-[#2ecc71]" />
// // //         </span>
// // //         <span className="text-[17px] font-bold text-white">{user?.name || 'Loading...'}</span>
// // //       </div>

// // //       <nav className="sb-nav flex-1 overflow-y-auto pb-8">
// // //         {NAV.map((item, i) => {
// // //           const hasKids = Array.isArray(item.children);
// // //           const isOpen = open === i;
// // //           const isActive = item.href
// // //             ? pathname === item.href
// // //             : (item.children || []).some((c) => pathname === c.href);

// // //           if (!hasKids) {
// // //             return (
// // //               <Link
// // //                 key={item.label}
// // //                 href={item.href}
// // //                 className={'sb-item ' + (isActive ? 'sb-item-active' : '')}
// // //               >
// // //                 <Icon name={item.icon} size={20} />
// // //                 <span className="flex-1">{item.label}</span>
// // //                 <Icon name="chevR" size={13} />
// // //               </Link>
// // //             );
// // //           }

// // //           return (
// // //             <div key={item.label}>
// // //               <button
// // //                 type="button"
// // //                 onClick={() => setOpen(isOpen ? null : i)}
// // //                 className={'sb-item ' + (isOpen || isActive ? 'sb-item-active' : '')}
// // //               >
// // //                 <Icon name={item.icon} size={20} />
// // //                 <span className="flex-1">{item.label}</span>
// // //                 <Icon name={isOpen ? 'chevL' : 'chevR'} size={13} />
// // //               </button>

// // //               {isOpen && item.children.length > 0 && (
// // //                 <div className="pb-2 pt-0.5">
// // //                   {item.children.map((c) => (
// // //                     <Link
// // //                       key={c.href}
// // //                       href={c.href}
// // //                       className={
// // //                         'sb-sub-link ' +
// // //                         (pathname === c.href || pathname.startsWith(c.href + '/') ? 'sb-sub-link-active' : '')
// // //                       }
// // //                     >
// // //                       {c.label}
// // //                     </Link>
// // //                   ))}
// // //                 </div>
// // //               )}
// // //             </div>
// // //           );
// // //         })}
// // //       </nav>
// // //     </aside>
// // //   );
// // // }






// // 'use client';

// // import Link from 'next/link';
// // import { usePathname } from 'next/navigation';
// // import { useEffect, useState } from 'react';
// // import { NAV } from '@/config/nav';
// // import { LuChevronRight, LuChevronDown } from 'react-icons/lu';
// // import { useScope } from './ScopeContext';

// // export default function Sidebar({ collapsed }) {
// //   const pathname = usePathname();
// //   const { user } = useScope();
// //   const [open, setOpen] = useState(null);

// //   /* Keep the parent of the current route expanded */
// //   useEffect(() => {
// //     const idx = NAV.findIndex(
// //       (n) =>
// //         n.children &&
// //         n.children.some(
// //           (c) =>
// //             pathname === c.href ||
// //             pathname.startsWith(c.href + '/')
// //         )
// //     );

// //     if (idx >= 0) {
// //       setOpen(idx);
// //     }
// //   }, [pathname]);

// //   return (
// //     <aside
// //       className={
// //         'fixed inset-y-0 left-0 z-30 flex flex-col bg-sidebar text-sidebar-text ' +
// //         (collapsed
// //           ? 'w-0 overflow-hidden'
// //           : 'w-sidebar')
// //       }
// //     >
// //       {/* User Header */}
// //       <div className="flex items-center gap-3.5 px-5 py-[22px]">
// //         <span className="relative h-[34px] w-[34px] rounded-full bg-[#6d7789]">
// //           <span className="absolute -bottom-px -right-px h-2.5 w-2.5 rounded-full border-2 border-sidebar bg-[#2ecc71]" />
// //         </span>

// //         <span className="text-[17px] font-bold text-white">
// //           {user?.name || 'Loading...'}
// //         </span>
// //       </div>

// //       {/* Navigation */}
// //       <nav className="sb-nav flex-1 overflow-y-auto pb-8">
// //         {NAV.map((item, i) => {
// //           const hasKids = Array.isArray(item.children);
// //           const isOpen = open === i;

// //           const isActive = item.href
// //             ? pathname === item.href ||
// //               pathname.startsWith(item.href + '/')
// //             : (item.children || []).some(
// //                 (c) =>
// //                   pathname === c.href ||
// //                   pathname.startsWith(c.href + '/')
// //               );

// //           /* Main icon */
// //           const ItemIcon = item.icon;

// //           /* =========================
// //              SINGLE MENU ITEM
// //              ========================= */
// //           if (!hasKids) {
// //             return (
// //               <Link
// //                 key={item.label}
// //                 href={item.href}
// //                 className={
// //                   'sb-item ' +
// //                   (isActive ? 'sb-item-active' : '')
// //                 }
// //               >
// //                 {ItemIcon && (
// //                   <ItemIcon
// //                     size={20}
// //                     strokeWidth={1.8}
// //                   />
// //                 )}

// //                 <span className="flex-1">
// //                   {item.label}
// //                 </span>

// //                 <LuChevronRight
// //                   size={15}
// //                   strokeWidth={1.8}
// //                 />
// //               </Link>
// //             );
// //           }

// //           /* =========================
// //              MENU WITH CHILDREN
// //              ========================= */
// //           return (
// //             <div key={item.label}>
// //               <button
// //                 type="button"
// //                 onClick={() =>
// //                   setOpen(isOpen ? null : i)
// //                 }
// //                 className={
// //                   'sb-item ' +
// //                   (isOpen || isActive
// //                     ? 'sb-item-active'
// //                     : '')
// //                 }
// //               >
// //                 {ItemIcon && (
// //                   <ItemIcon
// //                     size={20}
// //                     strokeWidth={1.8}
// //                   />
// //                 )}

// //                 <span className="flex-1">
// //                   {item.label}
// //                 </span>

// //                 {isOpen ? (
// //                   <LuChevronDown
// //                     size={15}
// //                     strokeWidth={1.8}
// //                   />
// //                 ) : (
// //                   <LuChevronRight
// //                     size={15}
// //                     strokeWidth={1.8}
// //                   />
// //                 )}
// //               </button>

// //               {/* =========================
// //                   SUB MODULES
// //                  ========================= */}
// //               {isOpen && item.children.length > 0 && (
// //                 <div className="pb-2 pt-0.5">
// //                   {item.children.map((c) => {
// //                     const ChildIcon = c.icon;

// //                     const childActive =
// //                       pathname === c.href ||
// //                       pathname.startsWith(c.href + '/');

// //                     return (
// //                       <Link
// //                         key={c.href}
// //                         href={c.href}
// //                         className={
// //                           'sb-sub-link ' +
// //                           (childActive
// //                             ? 'sb-sub-link-active'
// //                             : '')
// //                         }
// //                       >
// //                         {ChildIcon && (
// //                           <ChildIcon
// //                             size={16}
// //                             strokeWidth={1.7}
// //                           />
// //                         )}

// //                         <span>{c.label}</span>
// //                       </Link>
// //                     );
// //                   })}
// //                 </div>
// //               )}
// //             </div>
// //           );
// //         })}
// //       </nav>
// //     </aside>
// //   );
// // }













// 'use client';

// import Link from 'next/link';
// import { usePathname, useRouter } from 'next/navigation';
// import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
// import { NAV } from '@/config/nav';
// import { LuChevronRight, LuChevronDown, LuChevronLeft, LuX, LuSearch } from 'react-icons/lu';
// import { useScope } from './ScopeContext';
// import { useToast } from './ToastContext';
// import {
//   isPurchaseModulePath,
//   isRestrictedPurchaseLocationName,
//   PURCHASE_BRANCH_DENIED_MESSAGE,
// } from '@/lib/purchaseBranchRestriction';
// import BrandMark from './BrandMark';
// import FrequentlyPagesNav from './FrequentlyPagesNav';
// import { filterNavItems } from '@/lib/navRegistry';
// import { resolveFilterIconComponent } from '@/lib/ecommerceFilterIcons';
// import { searchNav } from '@/lib/navSearch';

// /* Logout is pinned to the foot of the rail rather than left as the last row
//    of a list you have to scroll to reach. Split by href so the entry stays
//    declared in one place - config/nav.js - and this file does not carry a
//    second copy of its label or icon. */
// const NAV_MAIN = NAV.filter((n) => n.href !== '/logout');
// const NAV_LOGOUT = NAV.find((n) => n.href === '/logout');

// /* The frequent-pages section sits immediately under Dashboard, which is the
//    first row of the rail. Finding it by href rather than assuming index 0 keeps
//    the insertion correct if the menu is ever reordered. */
// const FREQUENT_AFTER = NAV_MAIN.findIndex((n) => n.href === '/admin');

// function containsHref(items, href) {
//   return Boolean(href) && (items || []).some(
//     (item) => item.href === href || containsHref(item.children, href)
//   );
// }

// function labelForHref(items, href) {
//   for (const item of items || []) {
//     if (item.href === href) return item.label;
//     const nestedLabel = labelForHref(item.children, href);
//     if (nestedLabel) return nestedLabel;
//   }
//   return '';
// }

// export default function Sidebar({ collapsed, onToggle, mobileOpen, onCloseMobile }) {
//   const pathname = usePathname();
//   const { user, userReady, perms, permsReady, can, canNavbar, business, location, locations } = useScope();
//   const { showToast } = useToast();
//   const activeLocationLabel = useMemo(
//     () => (locations || []).find((o) => String(o.value) === String(location))?.label || '',
//     [locations, location]
//   );
//   const purchaseBranchBlocked = isRestrictedPurchaseLocationName(activeLocationLabel);
//   const guardPurchaseClick = useCallback((event, href, afterAllowed) => {
//     if (purchaseBranchBlocked && isPurchaseModulePath(href)) {
//       event?.preventDefault();
//       event?.stopPropagation();
//       showToast(PURCHASE_BRANCH_DENIED_MESSAGE, 'error', 4500);
//       return true;
//     }
//     afterAllowed?.();
//     return false;
//   }, [purchaseBranchBlocked, showToast]);
//   const isSuperAdmin = user?.role === 'Super Admin';
//   const isAdminUser = isSuperAdmin || user?.role === 'Admin';
//   const navReady = userReady && (isSuperAdmin || permsReady);
//   const [open, setOpen] = useState(null);
//   const [openNested, setOpenNested] = useState(null);
//   const [customFilters, setCustomFilters] = useState([]);
//   const [activeFilterSlugs, setActiveFilterSlugs] = useState(null);
//   const [search, setSearch] = useState('');
//   const router = useRouter();

//   useEffect(() => {
//     if (!navReady || !business) {
//       setCustomFilters([]);
//       setActiveFilterSlugs(null);
//       return undefined;
//     }
//     let cancelled = false;
//     const loadFilters = () => {
//       fetch('/api/v1/admin/ecommerce-filters?business=' + encodeURIComponent(business), { cache: 'no-store' })
//         .then((r) => (r.ok ? r.json() : {}))
//         .then((d) => {
//           if (cancelled) return;
//           const list = Array.isArray(d.filters) ? d.filters : [];
//           setActiveFilterSlugs(new Set(list.filter((f) => f && f.isActive !== false && f.slug).map((f) => String(f.slug).toLowerCase())));
//           setCustomFilters(list.filter((f) => f && !f.isBuiltIn && f.isActive !== false && f.slug));
//         })
//         .catch(() => { if (!cancelled) { setCustomFilters([]); setActiveFilterSlugs(null); } });
//     };
//     loadFilters();
//     const onUpdated = () => loadFilters();
//     window.addEventListener('ecommerce-filters-updated', onUpdated);
//     /* Product Type create/update/delete changes the database-driven
//        E-Commerce menu. Re-read it immediately instead of leaving the old
//        entry in the rail until the next full page load. */
//     window.addEventListener('ecommerce-product-types-updated', onUpdated);
//     return () => {
//       cancelled = true;
//       window.removeEventListener('ecommerce-filters-updated', onUpdated);
//       window.removeEventListener('ecommerce-product-types-updated', onUpdated);
//     };
//   }, [navReady, business]);

//   const BUILT_IN_FILTER_HREFS = useMemo(() => new Set([
//     '/admin/ecommerce/by-weave',
//     '/admin/ecommerce/by-fabric',
//     '/admin/ecommerce/by-craft',
//     '/admin/ecommerce/by-occasion',
//     '/admin/ecommerce/by-colour',
//   ]), []);

//   const runtimeNavMain = useMemo(() => {
//     if (!customFilters.length && !activeFilterSlugs) return NAV_MAIN;
//     return NAV_MAIN.map((section) => {
//       if (section.label !== 'E-commerce' || !Array.isArray(section.children)) return section;
//       const dynamicEntries = customFilters.map((f) => ({
//         label: f.name || f.label,
//         href: '/admin/ecommerce/filters/' + f.slug,
//         icon: resolveFilterIconComponent(f.icon, f.key),
//         permissionHref: '/admin/ecommerce/product-type',
//       }));
//       const children = section.children.filter((c) => {
//         if (!activeFilterSlugs || !BUILT_IN_FILTER_HREFS.has(c.href)) return true;
//         const slug = String(c.href || '').split('/').pop()?.toLowerCase() || '';
//         return activeFilterSlugs.has(slug);
//       });
//       const byColourIdx = children.findIndex((c) => c.href === '/admin/ecommerce/by-colour');
//       if (byColourIdx >= 0) {
//         children.splice(byColourIdx + 1, 0, ...dynamicEntries);
//       } else {
//         const ptIdx = children.findIndex((c) => c.href === '/admin/ecommerce/product-type');
//         if (ptIdx >= 0) children.splice(ptIdx + 1, 0, ...dynamicEntries);
//         else children.push(...dynamicEntries);
//       }
//       return { ...section, children };
//     });
//   }, [customFilters, activeFilterSlugs, BUILT_IN_FILTER_HREFS]);

//   const interStoreMenuMode = perms?.capabilities?.interStoreMenuMode;

//   const visibleNav = useMemo(
//     () => (navReady ? filterNavItems(runtimeNavMain, { can, canNavbar, user, isAdminUser, interStoreMenuMode }) : []),
//     [navReady, runtimeNavMain, can, canNavbar, perms, user, isAdminUser, interStoreMenuMode]
//   );
//   const dashboardIdx = useMemo(
//     () => visibleNav.findIndex((n) => n.href === '/admin'),
//     [visibleNav]
//   );

//   /* Global menu search: runs against the SAME permission-filtered tree the
//      rail renders, so a result can never point somewhere the role cannot
//      open. Matches label, route and every ancestor name; one row per href. */
//   const searching = search.trim().length > 0;
//   const searchResults = useMemo(
//     () => (searching ? searchNav(visibleNav, search) : []),
//     [searching, search, visibleNav]
//   );
//   const goResult = (href) => {
//     if (purchaseBranchBlocked && isPurchaseModulePath(href)) {
//       showToast(PURCHASE_BRANCH_DENIED_MESSAGE, 'error', 4500);
//       return;
//     }
//     setSearch('');
//     router.push(href);
//     onCloseMobile?.();
//   };

//   /* Which row's flyout is showing on the mini rail, and where to put it:
//      { i, top, left, pad }. Null when nothing is hovered. */
//   const [flyout, setFlyout] = useState(null);
//   const railRef = useRef(null);
//   const hideTimer = useRef(null);

//   /* THE LONGEST href THAT THE CURRENT PATH MATCHES, not every href it
//      happens to begin with. Dashboard is /admin, which prefixes every screen
//      in the application - matching on startsWith lit it up on all of them, so
//      the rail claimed you were on the dashboard while you were anywhere else.
//      Taking the longest match means the most specific entry wins, and exactly
//      one entry is ever active. */
//   const activeHref = useMemo(() => {
//     let best = '';
//     const consider = (href) => {
//       if (!href) return;
//       if (pathname !== href && !pathname.startsWith(href + '/')) return;
//       if (href.length > best.length) best = href;
//     };

//     const visit = (items) => (items || []).forEach((item) => {
//       consider(item.href);
//       visit(item.children);
//     });
//     runtimeNavMain.forEach((n) => {
//       consider(n.href);
//       visit(n.children);
//     });

//     return best;
//   }, [pathname, runtimeNavMain]);

//   /* Keep the parent of the current route expanded. Declared after
//      activeHref, which it reads. */
//   useEffect(() => {
//     const parent = visibleNav.find((n) => containsHref(n.children, activeHref));

//     if (parent) {
//       setOpen(parent.label);
//       const nested = parent.children?.find((child) => containsHref(child.children, activeHref));
//       setOpenNested(nested?.label || null);
//     }
//   }, [activeHref, visibleNav]);

//   /* The browser tab is named after the screen ("Suppliers", "Add Suppliers",
//      "Edit Suppliers") so tabs opened from the menu can be told apart
//      (30-10-2026). Screens outside the menu keep the site title. */
//   useEffect(() => {
//     const label = labelForHref(runtimeNavMain, activeHref);
//     if (!label) return undefined;
//     const rest = pathname.slice(activeHref.length);
//     const title = rest === '/add' ? 'Add ' + label
//       : /^\/[a-f0-9]{24}$/i.test(rest) ? 'Edit ' + label
//       : label;
//     const full = title + ' | Woven Essence';
//     document.title = full;
//     /* Next.js writes the page's own title after a client-side move; put ours back */
//     const t = setTimeout(() => { document.title = full; }, 50);
//     return () => clearTimeout(t);
//   }, [activeHref, pathname, runtimeNavMain]);

//   /* Nothing to fly out of once the labels are back. */
//   useEffect(() => {
//     if (!collapsed) setFlyout(null);
//   }, [collapsed]);

//   const isMini = () =>
//     collapsed &&
//     typeof window !== 'undefined' &&
//     window.matchMedia('(min-width: 1024px)').matches;

//   /* The panel is measured off the hovered row and the rail's own right edge,
//      both in viewport coordinates. It has to be position:fixed, because the
//      nav scrolls and a scroll container clips anything absolute that leaves
//      it. The rail itself is transformed, which makes it the containing block
//      for a fixed child - but it is pinned at inset-y-0 left-0, so its origin
//      is the viewport's and the two coordinate systems coincide.

//      `rows` is only used to estimate the height, so a group near the foot of
//      the rail opens far enough up to stay on screen, rather than running off
//      the bottom and scrolling inside a sliver. */
//   const showFlyout = useCallback(
//     (key, el, rows) => {
//       if (!isMini() || !railRef.current) return;
//       clearTimeout(hideTimer.current);

//       const r = el.getBoundingClientRect();
//       const railRight = railRef.current.getBoundingClientRect().right;
//       const vh = window.innerHeight;
//       const est = Math.min(rows * 36 + 16, vh - 24);
//       const top = Math.max(12, Math.min(r.top, vh - 12 - est));

//       /* The row stops at the nav's inner padding, not at the rail's edge, so
//          the panel starts at the ROW's right edge and pads itself out past the
//          rail. Anchoring it to the rail instead left a dead strip between the
//          two that belonged to neither, and crossing it closed the panel. */
//       setFlyout({
//         key,
//         top,
//         left: r.right,
//         pad: railRight - r.right + 10,
//         /* where the arrow has to sit to still point at the row, once the
//            panel has been nudged up to stay on screen */
//         arrow: r.top + r.height / 2 - top - 6,
//       });
//     },
//     [collapsed]
//   );

//   /* Closing is deferred so a pointer that clips a corner on its way over
//      does not dismiss the panel; entering either half cancels it. */
//   const hideFlyout = useCallback(() => {
//     clearTimeout(hideTimer.current);
//     setFlyout(null);
//   }, []);

//   const scheduleHide = useCallback(() => {
//     clearTimeout(hideTimer.current);
//     hideTimer.current = setTimeout(() => setFlyout(null), 180);
//   }, []);

//   const keepFlyout = useCallback(() => clearTimeout(hideTimer.current), []);

//   useEffect(() => () => clearTimeout(hideTimer.current), []);

//   /* Collapsed, the rail is icons only and the sub-lists are hidden, so a
//      group header has nothing to show inline - clicking one opens the rail
//      first. Hovering it gets the flyout instead.

//      The mini rail is a desktop state only: below lg the panel is a full width
//      drawer, where the labels are on show and none of this applies. */
//   const openGroup = (key, isOpen) => {
//     if (isMini()) {
//       hideFlyout();
//       onToggle?.();
//       setOpen(key);
//       return;
//     }
//     setOpen(isOpen ? null : key);
//   };

//   return (
//     <aside
//       ref={railRef}
//       className={
//         'sb-shell fixed inset-y-0 left-0 z-40 flex w-sidebar flex-col lg:translate-x-0 ' +
//         (collapsed ? 'sb-collapsed lg:w-sidebarmini ' : 'lg:w-sidebar ') +
//         (mobileOpen ? 'translate-x-0' : '-translate-x-full')
//       }
//     >
//       {/* Rides the rail's own edge, so it stays reachable at either width
//           and turns around to say which way the next click goes. */}
//       {onToggle && (
//         <button
//           type="button"
//           onClick={onToggle}
//           aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
//           aria-expanded={!collapsed}
//           className="sb-collapse hidden lg:grid"
//         >
//           <LuChevronLeft size={15} strokeWidth={2.4} className="sb-collapse-ico" />
//         </button>
//       )}

//       {/* ------------------------------------------------------- brand --- */}
//       <div className="sb-brand">
//         <span className="sb-logo">
//           <BrandMark />
//         </span>

//         <span className="sb-label min-w-0 flex-1">
//           <span className="sb-brand-name">RETAIL ERP</span>
//         </span>

//         {/* The drawer's own dismiss. Tapping the backdrop does the same, but
//             a visible control is what makes that discoverable. */}
//         {onCloseMobile && (
//           <button
//             type="button"
//             onClick={onCloseMobile}
//             aria-label="Close menu"
//             className="sb-close lg:hidden"
//           >
//             <LuX size={17} strokeWidth={2.2} />
//           </button>
//         )}
//       </div>

//       {/* ---------------------------------------------------- search --- */}
//       {!collapsed && (
//         <div className="sb-search">
//           <LuSearch size={15} className="sb-search-ico" />
//           <input
//             type="text"
//             value={search}
//             onChange={(e) => setSearch(e.target.value)}
//             onKeyDown={(e) => { if (e.key === 'Escape') setSearch(''); }}
//             placeholder="Search menus and pages..."
//             aria-label="Search menus and pages"
//             className="sb-search-input"
//           />
//           {searching && (
//             <button
//               type="button"
//               onClick={() => setSearch('')}
//               aria-label="Clear search"
//               className="sb-search-clear"
//             >
//               <LuX size={13} strokeWidth={2.4} />
//             </button>
//           )}
//         </div>
//       )}

//       {/* --------------------------------------------------------- nav --- */}
//       <nav className="sb-nav flex-1 overflow-y-auto" onScroll={hideFlyout}>
//         {searching && (
//           <div className="px-2 pb-4 pt-1">
//             {searchResults.length === 0 && (
//               <div className="px-3 py-2.5 text-[12.5px] text-white/45">
//                 No matching menus found
//               </div>
//             )}
//             {searchResults.map((r) => (
//               <button
//                 key={r.href}
//                 type="button"
//                 onClick={() => goResult(r.href)}
//                 className="sb-item sb-search-result w-full text-left"
//               >
//                 <span className="min-w-0 flex-1">
//                   {r.path.length > 1 && (
//                     <span className="block truncate text-[11px] text-white/40">
//                       {r.path.slice(0, -1).join(' › ')}
//                     </span>
//                   )}
//                   <span className="block truncate">{r.label}</span>
//                 </span>
//               </button>
//             ))}
//           </div>
//         )}
//         {!searching && !navReady && (
//           <div className="space-y-2.5 px-4 py-3" aria-label="Loading menu">
//             {[0, 1, 2, 3, 4, 5].map((idx) => (
//               <div key={idx} className="h-7 animate-pulse rounded bg-white/10" />
//             ))}
//           </div>
//         )}

//         {!searching && navReady && dashboardIdx < 0 && (
//           <FrequentlyPagesNav collapsed={collapsed} onExpandRail={onToggle} />
//         )}

//         {!searching && visibleNav.map((item, i) => {
//           const children = item.children || [];
//           const hasKids = Array.isArray(item.children) && children.length > 0;
//           if (!hasKids && !item.href) return null;

//           const isOpen = open === item.label;
//           const isFly = flyout?.key === item.label;

//           const isActive = item.href
//             ? item.href === activeHref
//             : containsHref(children, activeHref);

//           const ItemIcon = item.icon;

//           /* Immediately under Dashboard when Dashboard is visible. */
//           const frequent = dashboardIdx >= 0 && i === dashboardIdx + 1 ? (
//             <FrequentlyPagesNav collapsed={collapsed} onExpandRail={onToggle} />
//           ) : null;

//           /* ---------------------------------------- single menu item --- */
//           if (!hasKids) {
//             return (
//               <Fragment key={item.label}>
//                 {frequent}
//                 <div
//                   className="sb-group"
//                   onMouseEnter={(e) => showFlyout(item.label, e.currentTarget, 1)}
//                   onMouseLeave={scheduleHide}
//                 >
//                 <Link
//                   href={item.href}
//                   target="_blank"
//                   rel="noopener noreferrer"
//                   className={'sb-item ' + (isActive ? 'sb-item-active' : '')}
//                 >
//                   <span className="sb-item-ico">
//                     {ItemIcon && <ItemIcon size={18} strokeWidth={1.9} />}
//                   </span>

//                   <span className="sb-label flex-1 truncate uppercase">{item.label}</span>

//                   <LuChevronRight size={14} strokeWidth={2} className="sb-chev" />
//                 </Link>

//                 {/* Just the name - there is no sub-list to show. */}
//                 {isFly && (
//                   <div
//                     className="sb-fly"
//                     style={{
//                       top: flyout.top,
//                       left: flyout.left,
//                       '--sb-fly-pad': flyout.pad + 'px',
//                       '--sb-fly-arrow': flyout.arrow + 'px',
//                     }}
//                     onMouseEnter={keepFlyout}
//                     onMouseLeave={scheduleHide}
//                   >
//                     <div className="sb-fly-card sb-fly-tip">{item.label}</div>
//                   </div>
//                 )}
//                 </div>
//                 {dashboardIdx === visibleNav.length - 1 && i === dashboardIdx && (
//                   <FrequentlyPagesNav collapsed={collapsed} onExpandRail={onToggle} />
//                 )}
//               </Fragment>
//             );
//           }

//           /* --------------------------------------- menu with children --- */
//           return (
//             <Fragment key={item.label}>
//               {frequent}
//               <div
//                 className="sb-group"
//                 onMouseEnter={(e) => showFlyout(item.label, e.currentTarget, children.length)}
//                 onMouseLeave={scheduleHide}
//               >
//               <button
//                 type="button"
//                 onClick={() => openGroup(item.label, isOpen)}
//                 className={
//                   'sb-item ' +
//                   (isActive ? 'sb-item-current' : '') +
//                   (isOpen || isFly ? ' sb-item-open' : '')
//                 }
//               >
//                 <span className="sb-item-ico">
//                   {ItemIcon && <ItemIcon size={18} strokeWidth={1.9} />}
//                 </span>

//                 <span className="sb-label flex-1 truncate uppercase">{item.label}</span>

//                 {isOpen ? (
//                   <LuChevronDown size={14} strokeWidth={2} className="sb-chev" />
//                 ) : (
//                   <LuChevronRight size={14} strokeWidth={2} className="sb-chev" />
//                 )}
//               </button>

//               {/* -------------------------------------- sub modules --- */}
//               {/* Always mounted, so the open and close can be animated: a
//                   list that is added to the page on click has no height to
//                   grow from. .sb-sub-wrap animates grid-template-rows from
//                   0fr to 1fr, which eases to the list's own height without
//                   anyone having to measure it.

//                   Closed, it is zero-height and clipped - but still in the
//                   document, so the links are taken out of the tab order and
//                   hidden from readers rather than left as invisible stops. */}
//               {children.length > 0 && (
//                 <div
//                   className={'sb-sub-wrap ' + (isOpen ? 'sb-sub-open' : '')}
//                   aria-hidden={!isOpen}
//                 >
//                   <div className="sb-sub-clip">
//                     <div className="sb-sub">
//                       {children.map((c) => {
//                         const ChildIcon = c.icon;

//                         const childActive = c.href === activeHref;

//                         if (c.children?.length) {
//                           const nestedOpen = openNested === c.label;
//                           return (
//                             <div key={c.label}>
//                               <button
//                                 type="button"
//                                 aria-expanded={nestedOpen}
//                                 onClick={() => setOpenNested(nestedOpen ? null : c.label)}
//                                 tabIndex={isOpen ? undefined : -1}
//                                 className="sb-sub-link flex w-full items-center gap-2 text-left"
//                               >
//                                 {ChildIcon && <ChildIcon size={15} strokeWidth={1.8} />}
//                                 <span className="min-w-0 flex-1 truncate">{c.label}</span>
//                                 {nestedOpen ? <LuChevronDown size={13} /> : <LuChevronRight size={13} />}
//                               </button>
//                               {nestedOpen && (
//                                 <div className="ml-3 border-l border-white/10 pl-2">
//                                   {c.children.map((nested) => {
//                                     const NestedIcon = nested.icon;
//                                     const nestedActive = nested.href === activeHref;
//                                     return (
//                                       <Link
//                                         key={nested.href}
//                                         href={nested.href}
//                                         target="_blank"
//                                         rel="noopener noreferrer"
//                                         tabIndex={isOpen ? undefined : -1}
//                                         onClick={(event) => guardPurchaseClick(event, nested.href)}
//                                         className={'sb-sub-link ' + (nestedActive ? 'sb-sub-link-active' : '')}
//                                       >
//                                         {NestedIcon && <NestedIcon size={14} strokeWidth={1.8} />}
//                                         <span className="truncate">{nested.label}</span>
//                                       </Link>
//                                     );
//                                   })}
//                                 </div>
//                               )}
//                             </div>
//                           );
//                         }

//                         return (
//                           <Link
//                             key={c.href}
//                             href={c.href}
//                             target="_blank"
//                             rel="noopener noreferrer"
//                             tabIndex={isOpen ? undefined : -1}
//                             onClick={(event) => guardPurchaseClick(event, c.href)}
//                             className={
//                               'sb-sub-link ' +
//                               (childActive ? 'sb-sub-link-active' : '')
//                             }
//                           >
//                             {ChildIcon && <ChildIcon size={15} strokeWidth={1.8} />}
//                             <span className="truncate">{c.label}</span>
//                           </Link>
//                         );
//                       })}
//                     </div>
//                   </div>
//                 </div>
//               )}

//               {/* ----------------------------- the same list, flown out --- */}
//               {isFly && (
//                 <div
//                     className="sb-fly"
//                     style={{
//                       top: flyout.top,
//                       left: flyout.left,
//                       '--sb-fly-pad': flyout.pad + 'px',
//                       '--sb-fly-arrow': flyout.arrow + 'px',
//                     }}
//                     onMouseEnter={keepFlyout}
//                     onMouseLeave={scheduleHide}
//                   >
//                   <div
//                     className="sb-fly-card sb-fly-list"
//                     style={{ maxHeight: 'calc(100vh - ' + flyout.top + 'px - 16px)' }}
//                   >
//                     {children.map((c) => {
//                       const ChildIcon = c.icon;

//                       const childActive = c.href === activeHref;

//                       if (c.children?.length) {
//                         return (
//                           <div key={c.label} className="border-b border-slate-100 py-1 last:border-0">
//                             <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
//                               {c.label}
//                             </div>
//                             {c.children.map((nested) => {
//                               const NestedIcon = nested.icon;
//                               const nestedActive = nested.href === activeHref;
//                               return (
//                                 <Link
//                                   key={nested.href}
//                                   href={nested.href}
//                                   target="_blank"
//                                   rel="noopener noreferrer"
//                                   onClick={(event) => guardPurchaseClick(event, nested.href, hideFlyout)}
//                                   className={'sb-fly-link ' + (nestedActive ? 'sb-fly-link-active' : '')}
//                                 >
//                                   {NestedIcon && <NestedIcon size={16} strokeWidth={1.8} />}
//                                   <span className="truncate">{nested.label}</span>
//                                 </Link>
//                               );
//                             })}
//                           </div>
//                         );
//                       }

//                       return (
//                         <Link
//                           key={c.href}
//                           href={c.href}
//                           target="_blank"
//                           rel="noopener noreferrer"
//                           onClick={(event) => guardPurchaseClick(event, c.href, hideFlyout)}
//                           className={
//                             'sb-fly-link ' +
//                             (childActive ? 'sb-fly-link-active' : '')
//                           }
//                         >
//                           {ChildIcon && <ChildIcon size={16} strokeWidth={1.8} />}
//                           <span className="truncate">{c.label}</span>
//                         </Link>
//                       );
//                     })}
//                   </div>
//                 </div>
//               )}
//               </div>
//             </Fragment>
//           );
//         })}
//       </nav>

//       {/* Outside the scroll area, so it stays put however long the menu is. */}
//       {NAV_LOGOUT && (
//         <div className="sb-foot">
//           <Link
//             href={NAV_LOGOUT.href}
//             title={NAV_LOGOUT.label}
//             className={
//               'sb-item sb-logout ' +
//               (NAV_LOGOUT.href === activeHref ? 'sb-item-active' : '')
//             }
//           >
//             <span className="sb-item-ico">
//               {NAV_LOGOUT.icon && <NAV_LOGOUT.icon size={18} strokeWidth={1.9} />}
//             </span>

//             <span className="sb-label flex-1 truncate">{NAV_LOGOUT.label}</span>
//           </Link>
//         </div>
//       )}
//     </aside>
//   );
// }









'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NAV } from '@/config/nav';
import { LuChevronRight, LuChevronDown, LuChevronLeft, LuX, LuSearch } from 'react-icons/lu';
import { useScope } from './ScopeContext';
import { useToast } from './ToastContext';
import {
  isPurchaseModulePath,
  isRestrictedPurchaseLocationName,
  PURCHASE_BRANCH_DENIED_MESSAGE,
} from '@/lib/purchaseBranchRestriction';
import BrandMark from './BrandMark';
import FrequentlyPagesNav from './FrequentlyPagesNav';
import { filterNavItems } from '@/lib/navRegistry';
import { resolveFilterIconComponent } from '@/lib/ecommerceFilterIcons';
import { searchNav } from '@/lib/navSearch';

/* Logout is pinned to the foot of the rail rather than left as the last row
   of a list you have to scroll to reach. Split by href so the entry stays
   declared in one place - config/nav.js - and this file does not carry a
   second copy of its label or icon. */
const NAV_MAIN = NAV.filter((n) => n.href !== '/logout');
const NAV_LOGOUT = NAV.find((n) => n.href === '/logout');

/* The frequent-pages section sits immediately under Dashboard, which is the
   first row of the rail. Finding it by href rather than assuming index 0 keeps
   the insertion correct if the menu is ever reordered. */
const FREQUENT_AFTER = NAV_MAIN.findIndex((n) => n.href === '/admin');

function containsHref(items, href) {
  return Boolean(href) && (items || []).some(
    (item) => item.href === href || containsHref(item.children, href)
  );
}

function labelForHref(items, href) {
  for (const item of items || []) {
    if (item.href === href) return item.label;
    const nestedLabel = labelForHref(item.children, href);
    if (nestedLabel) return nestedLabel;
  }
  return '';
}

export default function Sidebar({ collapsed, onToggle, mobileOpen, onCloseMobile }) {
  const pathname = usePathname();
  const { user, userReady, perms, permsReady, can, canNavbar, business, location, locations } = useScope();
  const { showToast } = useToast();
  const activeLocationLabel = useMemo(
    () => (locations || []).find((o) => String(o.value) === String(location))?.label || '',
    [locations, location]
  );
  const purchaseBranchBlocked = isRestrictedPurchaseLocationName(activeLocationLabel);
  const guardPurchaseClick = useCallback((event, href, afterAllowed) => {
    if (purchaseBranchBlocked && isPurchaseModulePath(href)) {
      event?.preventDefault();
      event?.stopPropagation();
      showToast(PURCHASE_BRANCH_DENIED_MESSAGE, 'error', 4500);
      return true;
    }
    afterAllowed?.();
    return false;
  }, [purchaseBranchBlocked, showToast]);
  const isSuperAdmin = user?.role === 'Super Admin';
  const isAdminUser = isSuperAdmin || user?.role === 'Admin';
  const navReady = userReady && (isSuperAdmin || permsReady);
  const [open, setOpen] = useState(null);
  const [openNested, setOpenNested] = useState(null);
  const [customFilters, setCustomFilters] = useState([]);
  const [activeFilterSlugs, setActiveFilterSlugs] = useState(null);
  const [search, setSearch] = useState('');
  const router = useRouter();

  useEffect(() => {
    if (!navReady || !business) {
      setCustomFilters([]);
      setActiveFilterSlugs(null);
      return undefined;
    }
    let cancelled = false;
    const loadFilters = () => {
      fetch('/api/v1/admin/ecommerce-filters?business=' + encodeURIComponent(business), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : {}))
        .then((d) => {
          if (cancelled) return;
          const list = Array.isArray(d.filters) ? d.filters : [];
          setActiveFilterSlugs(new Set(list.filter((f) => f && f.isActive !== false && f.slug).map((f) => String(f.slug).toLowerCase())));
          setCustomFilters(list.filter((f) => f && !f.isBuiltIn && f.isActive !== false && f.slug));
        })
        .catch(() => { if (!cancelled) { setCustomFilters([]); setActiveFilterSlugs(null); } });
    };
    loadFilters();
    const onUpdated = () => loadFilters();
    window.addEventListener('ecommerce-filters-updated', onUpdated);
    /* Product Type create/update/delete changes the database-driven
       E-Commerce menu. Re-read it immediately instead of leaving the old
       entry in the rail until the next full page load. */
    window.addEventListener('ecommerce-product-types-updated', onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('ecommerce-filters-updated', onUpdated);
      window.removeEventListener('ecommerce-product-types-updated', onUpdated);
    };
  }, [navReady, business]);

  const BUILT_IN_FILTER_HREFS = useMemo(() => new Set([
    '/admin/ecommerce/by-weave',
    '/admin/ecommerce/by-fabric',
    '/admin/ecommerce/by-craft',
    '/admin/ecommerce/by-occasion',
    '/admin/ecommerce/by-colour',
  ]), []);

  const runtimeNavMain = useMemo(() => {
    if (!customFilters.length && !activeFilterSlugs) return NAV_MAIN;
    return NAV_MAIN.map((section) => {
      if (section.label !== 'E-commerce' || !Array.isArray(section.children)) return section;
      const dynamicEntries = customFilters.map((f) => ({
        label: f.name || f.label,
        href: '/admin/ecommerce/filters/' + f.slug,
        icon: resolveFilterIconComponent(f.icon, f.key),
        permissionHref: '/admin/ecommerce/product-type',
      }));
      const children = section.children.filter((c) => {
        if (!activeFilterSlugs || !BUILT_IN_FILTER_HREFS.has(c.href)) return true;
        const slug = String(c.href || '').split('/').pop()?.toLowerCase() || '';
        return activeFilterSlugs.has(slug);
      });
      const byColourIdx = children.findIndex((c) => c.href === '/admin/ecommerce/by-colour');
      if (byColourIdx >= 0) {
        children.splice(byColourIdx + 1, 0, ...dynamicEntries);
      } else {
        const ptIdx = children.findIndex((c) => c.href === '/admin/ecommerce/product-type');
        if (ptIdx >= 0) children.splice(ptIdx + 1, 0, ...dynamicEntries);
        else children.push(...dynamicEntries);
      }
      return { ...section, children };
    });
  }, [customFilters, activeFilterSlugs, BUILT_IN_FILTER_HREFS]);

  const interStoreMenuMode = perms?.capabilities?.interStoreMenuMode;

  const visibleNav = useMemo(
    () => (navReady ? filterNavItems(runtimeNavMain, { can, canNavbar, user, isAdminUser, interStoreMenuMode })
      /* hideInSidebar (22-12-2026): entries that stay in NAV for permissions
         but are reached another way, e.g. Ecom Register (a tab on Barcode Scan User). */
      .map((n) => (Array.isArray(n.children) && n.children.some((c) => c.hideInSidebar)
        ? { ...n, children: n.children.filter((c) => !c.hideInSidebar) }
        : n)) : []),
    [navReady, runtimeNavMain, can, canNavbar, perms, user, isAdminUser, interStoreMenuMode]
  );
  const dashboardIdx = useMemo(
    () => visibleNav.findIndex((n) => n.href === '/admin'),
    [visibleNav]
  );

  /* Global menu search: runs against the SAME permission-filtered tree the
     rail renders, so a result can never point somewhere the role cannot
     open. Matches label, route and every ancestor name; one row per href. */
  const searching = search.trim().length > 0;
  const searchResults = useMemo(
    () => (searching ? searchNav(visibleNav, search) : []),
    [searching, search, visibleNav]
  );
  const goResult = (href) => {
    if (purchaseBranchBlocked && isPurchaseModulePath(href)) {
      showToast(PURCHASE_BRANCH_DENIED_MESSAGE, 'error', 4500);
      return;
    }
    setSearch('');
    router.push(href);
    onCloseMobile?.();
  };

  /* Which row's flyout is showing on the mini rail, and where to put it:
     { i, top, left, pad }. Null when nothing is hovered. */
  const [flyout, setFlyout] = useState(null);
  const railRef = useRef(null);
  const hideTimer = useRef(null);

  /* THE LONGEST href THAT THE CURRENT PATH MATCHES, not every href it
     happens to begin with. Dashboard is /admin, which prefixes every screen
     in the application - matching on startsWith lit it up on all of them, so
     the rail claimed you were on the dashboard while you were anywhere else.
     Taking the longest match means the most specific entry wins, and exactly
     one entry is ever active. */
  const activeHref = useMemo(() => {
    let best = '';
    const consider = (href) => {
      if (!href) return;
      if (pathname !== href && !pathname.startsWith(href + '/')) return;
      if (href.length > best.length) best = href;
    };

    const visit = (items) => (items || []).forEach((item) => {
      consider(item.href);
      visit(item.children);
    });
    runtimeNavMain.forEach((n) => {
      consider(n.href);
      visit(n.children);
    });

    return best;
  }, [pathname, runtimeNavMain]);

  /* Keep the parent of the current route expanded. Declared after
     activeHref, which it reads. */
  useEffect(() => {
    const parent = visibleNav.find((n) => containsHref(n.children, activeHref));

    if (parent) {
      setOpen(parent.label);
      const nested = parent.children?.find((child) => containsHref(child.children, activeHref));
      setOpenNested(nested?.label || null);
    }
  }, [activeHref, visibleNav]);

  /* The browser tab is named after the screen ("Suppliers", "Add Suppliers",
     "Edit Suppliers") so tabs opened from the menu can be told apart
     (30-10-2026). Screens outside the menu keep the site title. */
  useEffect(() => {
    const label = labelForHref(runtimeNavMain, activeHref);
    if (!label) return undefined;
    const rest = pathname.slice(activeHref.length);
    const title = rest === '/add' ? 'Add ' + label
      : /^\/[a-f0-9]{24}$/i.test(rest) ? 'Edit ' + label
      : label;
    const full = title + ' | Woven Essence';
    document.title = full;
    /* Next.js writes the page's own title after a client-side move; put ours back */
    const t = setTimeout(() => { document.title = full; }, 50);
    return () => clearTimeout(t);
  }, [activeHref, pathname, runtimeNavMain]);

  /* Nothing to fly out of once the labels are back. */
  useEffect(() => {
    if (!collapsed) setFlyout(null);
  }, [collapsed]);

  const isMini = () =>
    collapsed &&
    typeof window !== 'undefined' &&
    window.matchMedia('(min-width: 1024px)').matches;

  /* The panel is measured off the hovered row and the rail's own right edge,
     both in viewport coordinates. It has to be position:fixed, because the
     nav scrolls and a scroll container clips anything absolute that leaves
     it. The rail itself is transformed, which makes it the containing block
     for a fixed child - but it is pinned at inset-y-0 left-0, so its origin
     is the viewport's and the two coordinate systems coincide.

     `rows` is only used to estimate the height, so a group near the foot of
     the rail opens far enough up to stay on screen, rather than running off
     the bottom and scrolling inside a sliver. */
  const showFlyout = useCallback(
    (key, el, rows) => {
      if (!isMini() || !railRef.current) return;
      clearTimeout(hideTimer.current);

      const r = el.getBoundingClientRect();
      const railRight = railRef.current.getBoundingClientRect().right;
      const vh = window.innerHeight;
      const est = Math.min(rows * 36 + 16, vh - 24);
      const top = Math.max(12, Math.min(r.top, vh - 12 - est));

      /* The row stops at the nav's inner padding, not at the rail's edge, so
         the panel starts at the ROW's right edge and pads itself out past the
         rail. Anchoring it to the rail instead left a dead strip between the
         two that belonged to neither, and crossing it closed the panel. */
      setFlyout({
        key,
        top,
        left: r.right,
        pad: railRight - r.right + 10,
        /* where the arrow has to sit to still point at the row, once the
           panel has been nudged up to stay on screen */
        arrow: r.top + r.height / 2 - top - 6,
      });
    },
    [collapsed]
  );

  /* Closing is deferred so a pointer that clips a corner on its way over
     does not dismiss the panel; entering either half cancels it. */
  const hideFlyout = useCallback(() => {
    clearTimeout(hideTimer.current);
    setFlyout(null);
  }, []);

  const scheduleHide = useCallback(() => {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setFlyout(null), 180);
  }, []);

  const keepFlyout = useCallback(() => clearTimeout(hideTimer.current), []);

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  /* Collapsed, the rail is icons only and the sub-lists are hidden, so a
     group header has nothing to show inline - clicking one opens the rail
     first. Hovering it gets the flyout instead.

     The mini rail is a desktop state only: below lg the panel is a full width
     drawer, where the labels are on show and none of this applies. */
  const openGroup = (key, isOpen) => {
    if (isMini()) {
      hideFlyout();
      onToggle?.();
      setOpen(key);
      return;
    }
    setOpen(isOpen ? null : key);
  };

  return (
    <aside
      ref={railRef}
      className={
        'sb-shell fixed inset-y-0 left-0 z-40 flex w-sidebar flex-col lg:translate-x-0 ' +
        (collapsed ? 'sb-collapsed lg:w-sidebarmini ' : 'lg:w-sidebar ') +
        (mobileOpen ? 'translate-x-0' : '-translate-x-full')
      }
    >
      {/* Rides the rail's own edge, so it stays reachable at either width
          and turns around to say which way the next click goes. */}
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
          aria-expanded={!collapsed}
          className="sb-collapse hidden lg:grid"
        >
          <LuChevronLeft size={15} strokeWidth={2.4} className="sb-collapse-ico" />
        </button>
      )}

      {/* ------------------------------------------------------- brand --- */}
      <div className="sb-brand">
        <span className="sb-logo">
          <BrandMark />
        </span>

        <span className="sb-label min-w-0 flex-1">
          <span className="sb-brand-name">RETAIL ERP</span>
        </span>

        {/* The drawer's own dismiss. Tapping the backdrop does the same, but
            a visible control is what makes that discoverable. */}
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close menu"
            className="sb-close lg:hidden"
          >
            <LuX size={17} strokeWidth={2.2} />
          </button>
        )}
      </div>

      {/* ---------------------------------------------------- search --- */}
      {!collapsed && (
        <div className="sb-search">
          <LuSearch size={15} className="sb-search-ico" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setSearch(''); }}
            placeholder="Search menus and pages..."
            aria-label="Search menus and pages"
            className="sb-search-input"
          />
          {searching && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="sb-search-clear"
            >
              <LuX size={13} strokeWidth={2.4} />
            </button>
          )}
        </div>
      )}

      {/* --------------------------------------------------------- nav --- */}
      <nav className="sb-nav flex-1 overflow-y-auto" onScroll={hideFlyout}>
        {searching && (
          <div className="px-2 pb-4 pt-1">
            {searchResults.length === 0 && (
              <div className="px-3 py-2.5 text-[12.5px] text-white/45">
                No matching menus found
              </div>
            )}
            {searchResults.map((r) => (
              <button
                key={r.href}
                type="button"
                onClick={() => goResult(r.href)}
                className="sb-item sb-search-result w-full text-left"
              >
                <span className="min-w-0 flex-1">
                  {r.path.length > 1 && (
                    <span className="block truncate text-[11px] text-white/40">
                      {r.path.slice(0, -1).join(' › ')}
                    </span>
                  )}
                  <span className="block truncate">{r.label}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {!searching && !navReady && (
          <div className="space-y-2.5 px-4 py-3" aria-label="Loading menu">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="h-7 animate-pulse rounded bg-white/10" />
            ))}
          </div>
        )}

        {!searching && navReady && dashboardIdx < 0 && (
          <FrequentlyPagesNav collapsed={collapsed} onExpandRail={onToggle} />
        )}

        {!searching && visibleNav.map((item, i) => {
          const children = item.children || [];
          const hasKids = Array.isArray(item.children) && children.length > 0;
          if (!hasKids && !item.href) return null;

          const isOpen = open === item.label;
          const isFly = flyout?.key === item.label;

          const isActive = item.href
            ? item.href === activeHref
            : containsHref(children, activeHref);

          const ItemIcon = item.icon;

          /* Immediately under Dashboard when Dashboard is visible. */
          const frequent = dashboardIdx >= 0 && i === dashboardIdx + 1 ? (
            <FrequentlyPagesNav collapsed={collapsed} onExpandRail={onToggle} />
          ) : null;

          /* ---------------------------------------- single menu item --- */
          if (!hasKids) {
            return (
              <Fragment key={item.label}>
                {frequent}
                <div
                  className="sb-group"
                  onMouseEnter={(e) => showFlyout(item.label, e.currentTarget, 1)}
                  onMouseLeave={scheduleHide}
                >
                <Link
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={'sb-item ' + (isActive ? 'sb-item-active' : '')}
                >
                  <span className="sb-item-ico">
                    {ItemIcon && <ItemIcon size={18} strokeWidth={1.9} />}
                  </span>

                  <span className="sb-label flex-1 truncate uppercase">{item.label}</span>

                  <LuChevronRight size={14} strokeWidth={2} className="sb-chev" />
                </Link>

                {/* Just the name - there is no sub-list to show. */}
                {isFly && (
                  <div
                    className="sb-fly"
                    style={{
                      top: flyout.top,
                      left: flyout.left,
                      '--sb-fly-pad': flyout.pad + 'px',
                      '--sb-fly-arrow': flyout.arrow + 'px',
                    }}
                    onMouseEnter={keepFlyout}
                    onMouseLeave={scheduleHide}
                  >
                    <div className="sb-fly-card sb-fly-tip">{item.label}</div>
                  </div>
                )}
                </div>
                {dashboardIdx === visibleNav.length - 1 && i === dashboardIdx && (
                  <FrequentlyPagesNav collapsed={collapsed} onExpandRail={onToggle} />
                )}
              </Fragment>
            );
          }

          /* --------------------------------------- menu with children --- */
          return (
            <Fragment key={item.label}>
              {frequent}
              <div
                className="sb-group"
                onMouseEnter={(e) => showFlyout(item.label, e.currentTarget, children.length)}
                onMouseLeave={scheduleHide}
              >
              <button
                type="button"
                onClick={() => openGroup(item.label, isOpen)}
                className={
                  'sb-item ' +
                  (isActive ? 'sb-item-current' : '') +
                  (isOpen || isFly ? ' sb-item-open' : '')
                }
              >
                <span className="sb-item-ico">
                  {ItemIcon && <ItemIcon size={18} strokeWidth={1.9} />}
                </span>

                <span className="sb-label flex-1 truncate uppercase">{item.label}</span>

                {isOpen ? (
                  <LuChevronDown size={14} strokeWidth={2} className="sb-chev" />
                ) : (
                  <LuChevronRight size={14} strokeWidth={2} className="sb-chev" />
                )}
              </button>

              {/* -------------------------------------- sub modules --- */}
              {/* Always mounted, so the open and close can be animated: a
                  list that is added to the page on click has no height to
                  grow from. .sb-sub-wrap animates grid-template-rows from
                  0fr to 1fr, which eases to the list's own height without
                  anyone having to measure it.

                  Closed, it is zero-height and clipped - but still in the
                  document, so the links are taken out of the tab order and
                  hidden from readers rather than left as invisible stops. */}
              {children.length > 0 && (
                <div
                  className={'sb-sub-wrap ' + (isOpen ? 'sb-sub-open' : '')}
                  aria-hidden={!isOpen}
                >
                  <div className="sb-sub-clip">
                    <div className="sb-sub">
                      {children.map((c) => {
                        const ChildIcon = c.icon;

                        const childActive = c.href === activeHref;

                        if (c.children?.length) {
                          const nestedOpen = openNested === c.label;
                          return (
                            <div key={c.label}>
                              <button
                                type="button"
                                aria-expanded={nestedOpen}
                                onClick={() => setOpenNested(nestedOpen ? null : c.label)}
                                tabIndex={isOpen ? undefined : -1}
                                className="sb-sub-link flex w-full items-center gap-2 text-left"
                              >
                                {ChildIcon && <ChildIcon size={15} strokeWidth={1.8} />}
                                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                                {nestedOpen ? <LuChevronDown size={13} /> : <LuChevronRight size={13} />}
                              </button>
                              {nestedOpen && (
                                <div className="ml-3 border-l border-white/10 pl-2">
                                  {c.children.map((nested) => {
                                    const NestedIcon = nested.icon;
                                    const nestedActive = nested.href === activeHref;
                                    return (
                                      <Link
                                        key={nested.href}
                                        href={nested.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        tabIndex={isOpen ? undefined : -1}
                                        onClick={(event) => guardPurchaseClick(event, nested.href)}
                                        className={'sb-sub-link ' + (nestedActive ? 'sb-sub-link-active' : '')}
                                      >
                                        {NestedIcon && <NestedIcon size={14} strokeWidth={1.8} />}
                                        <span className="truncate">{nested.label}</span>
                                      </Link>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        }

                        return (
                          <Link
                            key={c.href}
                            href={c.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            tabIndex={isOpen ? undefined : -1}
                            onClick={(event) => guardPurchaseClick(event, c.href)}
                            className={
                              'sb-sub-link ' +
                              (c.tone === 'red' ? 'sb-sub-link-red ' : '') +
                              (childActive ? 'sb-sub-link-active' : '')
                            }
                          >
                            {ChildIcon && <ChildIcon size={15} strokeWidth={1.8} />}
                            <span className="truncate">{c.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ----------------------------- the same list, flown out --- */}
              {isFly && (
                <div
                    className="sb-fly"
                    style={{
                      top: flyout.top,
                      left: flyout.left,
                      '--sb-fly-pad': flyout.pad + 'px',
                      '--sb-fly-arrow': flyout.arrow + 'px',
                    }}
                    onMouseEnter={keepFlyout}
                    onMouseLeave={scheduleHide}
                  >
                  <div
                    className="sb-fly-card sb-fly-list"
                    style={{ maxHeight: 'calc(100vh - ' + flyout.top + 'px - 16px)' }}
                  >
                    {children.map((c) => {
                      const ChildIcon = c.icon;

                      const childActive = c.href === activeHref;

                      if (c.children?.length) {
                        return (
                          <div key={c.label} className="border-b border-slate-100 py-1 last:border-0">
                            <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                              {c.label}
                            </div>
                            {c.children.map((nested) => {
                              const NestedIcon = nested.icon;
                              const nestedActive = nested.href === activeHref;
                              return (
                                <Link
                                  key={nested.href}
                                  href={nested.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(event) => guardPurchaseClick(event, nested.href, hideFlyout)}
                                  className={'sb-fly-link ' + (nestedActive ? 'sb-fly-link-active' : '')}
                                >
                                  {NestedIcon && <NestedIcon size={16} strokeWidth={1.8} />}
                                  <span className="truncate">{nested.label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        );
                      }

                      return (
                        <Link
                          key={c.href}
                          href={c.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(event) => guardPurchaseClick(event, c.href, hideFlyout)}
                          className={
                            'sb-fly-link ' +
                            (c.tone === 'red' ? 'sb-fly-link-red ' : '') +
                            (childActive ? 'sb-fly-link-active' : '')
                          }
                        >
                          {ChildIcon && <ChildIcon size={16} strokeWidth={1.8} />}
                          <span className="truncate">{c.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
              </div>
            </Fragment>
          );
        })}
      </nav>

      {/* Outside the scroll area, so it stays put however long the menu is. */}
      {NAV_LOGOUT && (
        <div className="sb-foot">
          <Link
            href={NAV_LOGOUT.href}
            title={NAV_LOGOUT.label}
            className={
              'sb-item sb-logout ' +
              (NAV_LOGOUT.href === activeHref ? 'sb-item-active' : '')
            }
          >
            <span className="sb-item-ico">
              {NAV_LOGOUT.icon && <NAV_LOGOUT.icon size={18} strokeWidth={1.9} />}
            </span>

            <span className="sb-label flex-1 truncate">{NAV_LOGOUT.label}</span>
          </Link>
        </div>
      )}
    </aside>
  );
}
