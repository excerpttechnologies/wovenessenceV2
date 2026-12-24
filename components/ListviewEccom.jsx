// // // // // // "use client";
// // // // // // import { useCallback, useEffect, useState } from "react";
// // // // // // import { useRouter } from "next/navigation";
// // // // // // import Icon from "./Icon";
// // // // // // import Toolbar from "./Toolbar";
// // // // // // import ModalForm from "./ModalForm";
// // // // // // import FilterPanel from "./FilterPanel";
// // // // // // import { useScope } from "./ScopeContext";
// // // // // // import { fmt, toCsv, toXlsHtml, download, printTable } from "@/lib/format";

// // // // // // /* ==========================================================================
// // // // // //    Generic list card.

// // // // // //    The page passes its own cfg - columns, endpoint, base path. There is no
// // // // // //    registry lookup here any more; `cfg.endpoint` points at that resource's
// // // // // //    own REST route (/api/business, /api/ledger, ...).

// // // // // //    ========================================================================== */

// // // // // // /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
// // // // // //    GRC Print here; other lists fall back to a single Edit entry. */
// // // // // // function ActionMenu({ items, open, onToggle, onGo }) {
// // // // // //   return (
// // // // // //     <span
// // // // // //       className="relative inline-block"
// // // // // //       onClick={(e) => e.stopPropagation()}
// // // // // //     >
// // // // // //       <button
// // // // // //         type="button"
// // // // // //         className="h-[26px] cursor-pointer rounded border-0 bg-brand px-2.5 text-xs text-white"
// // // // // //         onClick={onToggle}
// // // // // //       >
// // // // // //         Action &#9662;
// // // // // //       </button>

// // // // // //       {open && (
// // // // // //         <span className="absolute left-0 top-[28px] z-30 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop">
// // // // // //           {items.map((m, i) => (
// // // // // //             <button
// // // // // //               key={m.label}
// // // // // //               type="button"
// // // // // //               onClick={() => onGo(m.href)}
// // // // // //               className={
// // // // // //                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
// // // // // //                 (i > 0 ? "border-t border-line" : "")
// // // // // //               }
// // // // // //             >
// // // // // //               <Icon name={m.icon} size={14} />
// // // // // //               {m.label}
// // // // // //             </button>
// // // // // //           ))}
// // // // // //         </span>
// // // // // //       )}
// // // // // //     </span>
// // // // // //   );
// // // // // // }

// // // // // // export default function ListView({ cfg, slug }) {
// // // // // //   const router = useRouter();
// // // // // //   const { business, location, finYear } = useScope();
// // // // // //   const [state, setState] = useState({
// // // // // //     rows: [],
// // // // // //     labels: {},
// // // // // //     page: 1,
// // // // // //     pages: 1,
// // // // // //     total: 0,
// // // // // //   });
// // // // // //   const [search, setSearch] = useState("");
// // // // // //   const [hidden, setHidden] = useState([]);
// // // // // //   const [loading, setLoading] = useState(true);
// // // // // //   const [page, setPage] = useState(1);
// // // // // //   const [modal, setModal] = useState(false);
// // // // // //   const [filters, setFilters] = useState({});
// // // // // //   const [menuFor, setMenuFor] = useState(null);

// // // // // //   /* close the open Action menu on any outside click */
// // // // // //   useEffect(() => {
// // // // // //     if (!menuFor) return;
// // // // // //     const close = () => setMenuFor(null);
// // // // // //     document.addEventListener("click", close);
// // // // // //     return () => document.removeEventListener("click", close);
// // // // // //   }, [menuFor]);

// // // // // //   const columns = cfg.columns || [];
// // // // // //   const actionPos = cfg.actionPosition || "right";
// // // // // //   const actionVariant = cfg.actionVariant || "icons";

// // // // // //   const slugPath = cfg.slugPath || slug;
// // // // // //   const base = (cfg.basePath || "/admin/setting/") + slugPath;

// // // // // //   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;

// // // // // //   const load = useCallback(async () => {
// // // // // //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// // // // // //       setLoading(false);
// // // // // //       return;
// // // // // //     }
// // // // // //     setLoading(true);

// // // // // //     const qs = new URLSearchParams({
// // // // // //       page: String(page),
// // // // // //       search,
// // // // // //       business: business || "",
// // // // // //       location: location || "",
// // // // // //       finYear: finYear || "",
// // // // // //     });
// // // // // //     Object.entries(filters).forEach(([k, v]) => {
// // // // // //       if (v) qs.set(k, v);
// // // // // //     });

// // // // // //     const url = cfg.endpoint + "?" + qs;

// // // // // //     try {
// // // // // //       const r = await fetch(url);
// // // // // //       const d = await r.json();
// // // // // //       setState({
// // // // // //         rows: d.rows || [],
// // // // // //         labels: d.labels || {},
// // // // // //         page: d.page || 1,
// // // // // //         pages: d.pages || 1,
// // // // // //         total: d.total || 0,
// // // // // //       });
// // // // // //     } finally {
// // // // // //       setLoading(false);
// // // // // //     }
// // // // // //   }, [
// // // // // //     cfg.endpoint,
// // // // // //     slugPath,
// // // // // //     page,
// // // // // //     search,
// // // // // //     business,
// // // // // //     location,
// // // // // //     finYear,
// // // // // //     filters,
// // // // // //     cfg.searchOnly,
// // // // // //   ]);

// // // // // //   useEffect(() => {
// // // // // //     load();
// // // // // //   }, [load]);
// // // // // //   useEffect(() => {
// // // // // //     setPage(1);
// // // // // //   }, [slugPath, search, business, location, finYear]);

// // // // // //   const visible = columns.filter((c) => !hidden.includes(c.t));

// // // // // //   const cellValue = (row, col) => {
// // // // // //     const raw = row[col.k];
// // // // // //     if (col.f === "pill") {
// // // // // //       const v = String(raw || "");
// // // // // //       if (!v) return "";
// // // // // //       return (
// // // // // //         <span
// // // // // //           className={
// // // // // //             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
// // // // // //           }
// // // // // //         >
// // // // // //           {v}
// // // // // //         </span>
// // // // // //       );
// // // // // //     }
// // // // // //     if (col.f === "dash") return raw ? String(raw) : "\u2014";
// // // // // //     return fmt(col.f, raw, state.labels);
// // // // // //   };

// // // // // //   const exportRows = () =>
// // // // // //     state.rows.map((r) =>
// // // // // //       visible.map((c) => {
// // // // // //         if (c.f === "pill") return String(r[c.k] || "");
// // // // // //         if (c.f === "dash") return r[c.k] ? String(r[c.k]) : "";
// // // // // //         return fmt(c.f, r[c.k], state.labels);
// // // // // //       }),
// // // // // //     );
// // // // // //   const exportHeaders = () => visible.map((c) => c.t);
// // // // // //   const fileBase = String(slugPath).replace(/\//g, "-");

// // // // // //   async function remove(id) {
// // // // // //     if (!window.confirm("Delete this record?")) return;
// // // // // //     await fetch(cfg.endpoint + "/" + id, { method: "DELETE" });
// // // // // //     load();
// // // // // //   }

// // // // // //   return (
// // // // // //     <>
// // // // // //       {cfg.aboveCardButton && (
// // // // // //         <button type="button" className="btn btn-primary mb-3">
// // // // // //           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
// // // // // //         </button>
// // // // // //       )}

// // // // // //       {cfg.filters && (
// // // // // //         <FilterPanel
// // // // // //           filters={cfg.filters}
// // // // // //           onSearch={(f) => {
// // // // // //             setPage(1);
// // // // // //             setFilters(f);
// // // // // //           }}
// // // // // //         />
// // // // // //       )}

// // // // // //       {modal && (
// // // // // //         <ModalForm
// // // // // //           cfg={cfg}
// // // // // //           slug={slugPath}
// // // // // //           onClose={() => setModal(false)}
// // // // // //           onSaved={() => {
// // // // // //             setModal(false);
// // // // // //             load();
// // // // // //           }}
// // // // // //         />
// // // // // //       )}

// // // // // //       <div className="card">
// // // // // //         <div className="card-head">
// // // // // //           <span className="card-title">{cfg.title}</span>
// // // // // //           <span className="flex-1" />
// // // // // //           {cfg.extraAction && (
// // // // // //             <button
// // // // // //               type="button"
// // // // // //               className="btn btn-primary"
// // // // // //               onClick={() => router.push(cfg.extraAction.href)}
// // // // // //             >
// // // // // //               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
// // // // // //               {cfg.extraAction.label}
// // // // // //             </button>
// // // // // //           )}
// // // // // //           {cfg.showRefresh !== false && (
// // // // // //             <button type="button" className="btn btn-ghost" onClick={load}>
// // // // // //               <Icon name="refresh" size={14} /> Refresh
// // // // // //             </button>
// // // // // //           )}
// // // // // //         </div>

// // // // // //         <div className="card-body">
// // // // // //           <Toolbar
// // // // // //             columns={columns}
// // // // // //             hidden={hidden}
// // // // // //             onToggleColumn={(t) =>
// // // // // //               setHidden((h) =>
// // // // // //                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
// // // // // //               )
// // // // // //             }
// // // // // //             search={search}
// // // // // //             onSearch={setSearch}
// // // // // //             onAdd={() => {
// // // // // //               if (cfg.formMode === "modal") return setModal(true);
// // // // // //               if (cfg.addHref) return router.push(cfg.addHref);
// // // // // //               return router.push(base + "/add");
// // // // // //             }}
// // // // // //             showAdd={cfg.showAdd !== false}
// // // // // //             showCsv={cfg.showCsv !== false}
// // // // // //             onExportCsv={() =>
// // // // // //               download(
// // // // // //                 fileBase + ".csv",
// // // // // //                 toCsv(exportHeaders(), exportRows()),
// // // // // //                 "text/csv",
// // // // // //               )
// // // // // //             }
// // // // // //             onExportExcel={() =>
// // // // // //               download(
// // // // // //                 fileBase + ".xls",
// // // // // //                 toXlsHtml(cfg.title, exportHeaders(), exportRows()),
// // // // // //                 "application/vnd.ms-excel",
// // // // // //               )
// // // // // //             }
// // // // // //             onExportPdf={() =>
// // // // // //               printTable(cfg.title, exportHeaders(), exportRows())
// // // // // //             }
// // // // // //           />

// // // // // //           <div className="mt-3 overflow-x-auto">
// // // // // //             <table className="dt">
// // // // // //               <thead>
// // // // // //                 <tr>
// // // // // //                   {actionPos === "left" && <th>Action</th>}
// // // // // //                   {visible.map((c, i) => (
// // // // // //                     <th key={c.t + i}>{c.t}</th>
// // // // // //                   ))}
// // // // // //                   {actionPos === "right" && <th>Action</th>}
// // // // // //                 </tr>
// // // // // //               </thead>
// // // // // //               <tbody>
// // // // // //                 {loading && (
// // // // // //                   <tr>
// // // // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // // // //                       <span className="spin" />
// // // // // //                     </td>
// // // // // //                   </tr>
// // // // // //                 )}
// // // // // //                 {!loading && !searched && (
// // // // // //                   <tr>
// // // // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // // // //                       Use the filter above to search.
// // // // // //                     </td>
// // // // // //                   </tr>
// // // // // //                 )}
// // // // // //                 {!loading && searched && state.rows.length === 0 && (
// // // // // //                   <tr>
// // // // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // // // //                       No Data..
// // // // // //                     </td>
// // // // // //                   </tr>
// // // // // //                 )}
// // // // // //                 {!loading &&
// // // // // //                   state.rows.map((row) => {
// // // // // //                     const actions = (
// // // // // //                       <td>
// // // // // //                         {actionVariant === "dropdown" ? (
// // // // // //                           <ActionMenu
// // // // // //                             items={(
// // // // // //                               cfg.actionMenu || [
// // // // // //                                 {
// // // // // //                                   label: "Edit",
// // // // // //                                   icon: "pencil",
// // // // // //                                   to: (r) => base + "/" + r._id,
// // // // // //                                 },
// // // // // //                               ]
// // // // // //                             ).map((m) => ({ ...m, href: m.to(row) }))}
// // // // // //                             open={menuFor === row._id}
// // // // // //                             onToggle={() =>
// // // // // //                               setMenuFor((m) =>
// // // // // //                                 m === row._id ? null : row._id,
// // // // // //                               )
// // // // // //                             }
// // // // // //                             onGo={(href) => {
// // // // // //                               setMenuFor(null);
// // // // // //                               router.push(href);
// // // // // //                             }}
// // // // // //                           />
// // // // // //                         ) : (
// // // // // //                           <span className="inline-flex items-center gap-1.5">
// // // // // //                             {(
// // // // // //                               cfg.actionIcons || ["view", "edit", "delete"]
// // // // // //                             ).map((a) => {
// // // // // //                               if (a === "view")
// // // // // //                                 return (
// // // // // //                                   <button
// // // // // //                                     key={a}
// // // // // //                                     className="act-btn bg-[#2b7fd4]"
// // // // // //                                     title="View"
// // // // // //                                     onClick={() =>
// // // // // //                                       router.push(base + "/" + row._id)
// // // // // //                                     }
// // // // // //                                   >
// // // // // //                                     <Icon name="eye" size={12} />
// // // // // //                                   </button>
// // // // // //                                 );
// // // // // //                               if (a === "edit")
// // // // // //                                 return (
// // // // // //                                   <button
// // // // // //                                     key={a}
// // // // // //                                     className="act-btn bg-warnyellow"
// // // // // //                                     title="Edit"
// // // // // //                                     onClick={() =>
// // // // // //                                       router.push(base + "/" + row._id)
// // // // // //                                     }
// // // // // //                                   >
// // // // // //                                     <Icon name="pencil" size={12} />
// // // // // //                                   </button>
// // // // // //                                 );
// // // // // //                               if (a === "print")
// // // // // //                                 return (
// // // // // //                                   <button
// // // // // //                                     key={a}
// // // // // //                                     className="act-btn bg-[#2b7fd4]"
// // // // // //                                     title="Print"
// // // // // //                                     onClick={() => window.print()}
// // // // // //                                   >
// // // // // //                                     <Icon name="file" size={12} />
// // // // // //                                   </button>
// // // // // //                                 );
// // // // // //                               return (
// // // // // //                                 <button
// // // // // //                                   key={a}
// // // // // //                                   className="act-btn bg-danger"
// // // // // //                                   title="Delete"
// // // // // //                                   onClick={() => remove(row._id)}
// // // // // //                                 >
// // // // // //                                   <Icon name="trash" size={12} />
// // // // // //                                 </button>
// // // // // //                               );
// // // // // //                             })}
// // // // // //                             {cfg.actionExtraButton && (
// // // // // //                               <button
// // // // // //                                 className="btn h-6 px-2 text-[11px]"
// // // // // //                                 onClick={() => window.print()}
// // // // // //                               >
// // // // // //                                 <Icon name="file" size={11} />{" "}
// // // // // //                                 {cfg.actionExtraButton}
// // // // // //                               </button>
// // // // // //                             )}
// // // // // //                           </span>
// // // // // //                         )}
// // // // // //                       </td>
// // // // // //                     );
// // // // // //                     return (
// // // // // //                       <tr key={row._id}>
// // // // // //                         {actionPos === "left" && actions}
// // // // // //                         {visible.map((c, i) => (
// // // // // //                           <td key={c.t + i}>{cellValue(row, c)}</td>
// // // // // //                         ))}
// // // // // //                         {actionPos === "right" && actions}
// // // // // //                       </tr>
// // // // // //                     );
// // // // // //                   })}
// // // // // //               </tbody>
// // // // // //             </table>
// // // // // //           </div>

// // // // // //           <div className="flex items-center pt-3 text-[13px] text-cell">
// // // // // //             <span>
// // // // // //               Page <b className="text-brand-link">{state.page}</b> of{" "}
// // // // // //               {state.pages}
// // // // // //             </span>
// // // // // //             <span className="flex-1" />
// // // // // //             <span className="flex gap-2">
// // // // // //               <button
// // // // // //                 className="btn"
// // // // // //                 disabled={state.page <= 1}
// // // // // //                 onClick={() => setPage((p) => p - 1)}
// // // // // //               >
// // // // // //                 Previous
// // // // // //               </button>
// // // // // //               <button
// // // // // //                 className="btn"
// // // // // //                 disabled={state.page >= state.pages}
// // // // // //                 onClick={() => setPage((p) => p + 1)}
// // // // // //               >
// // // // // //                 Next
// // // // // //               </button>
// // // // // //             </span>
// // // // // //           </div>
// // // // // //         </div>
// // // // // //       </div>
// // // // // //     </>
// // // // // //   );
// // // // // // }







// // // // // "use client";
// // // // // import { useCallback, useEffect, useState } from "react";
// // // // // import { useRouter } from "next/navigation";
// // // // // import Icon from "./Icon";
// // // // // import Toolbar from "./Toolbar";
// // // // // import ModalForm from "./ModalForm";
// // // // // import FilterPanel from "./FilterPanel";
// // // // // import { useScope } from "./ScopeContext";
// // // // // import { fmt, toCsv, toXlsHtml, download, printTable } from "@/lib/format";

// // // // // /* ==========================================================================
// // // // //    Generic list card.

// // // // //    The page passes its own cfg - columns, endpoint, base path. There is no
// // // // //    registry lookup here any more; `cfg.endpoint` points at that resource's
// // // // //    own REST route (/api/business, /api/ledger, ...).

// // // // //    ========================================================================== */

// // // // // /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
// // // // //    GRC Print here; other lists fall back to a single Edit entry. */
// // // // // function ActionMenu({ items, open, onToggle, onGo }) {
// // // // //   return (
// // // // //     <span
// // // // //       className="relative inline-block"
// // // // //       onClick={(e) => e.stopPropagation()}
// // // // //     >
// // // // //       <button
// // // // //         type="button"
// // // // //         className="h-[26px] cursor-pointer rounded border-0 bg-brand px-2.5 text-xs text-white"
// // // // //         onClick={onToggle}
// // // // //       >
// // // // //         Action &#9662;
// // // // //       </button>

// // // // //       {open && (
// // // // //         <span className="absolute left-0 top-[28px] z-30 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop">
// // // // //           {items.map((m, i) => (
// // // // //             <button
// // // // //               key={m.label}
// // // // //               type="button"
// // // // //               onClick={() => onGo(m.href)}
// // // // //               className={
// // // // //                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
// // // // //                 (i > 0 ? "border-t border-line" : "")
// // // // //               }
// // // // //             >
// // // // //               <Icon name={m.icon} size={14} />
// // // // //               {m.label}
// // // // //             </button>
// // // // //           ))}
// // // // //         </span>
// // // // //       )}
// // // // //     </span>
// // // // //   );
// // // // // }

// // // // // export default function ListView({ cfg, slug }) {
// // // // //   const router = useRouter();
// // // // //   const { business, location, finYear } = useScope();
// // // // //   const [state, setState] = useState({
// // // // //     rows: [],
// // // // //     labels: {},
// // // // //     page: 1,
// // // // //     pages: 1,
// // // // //     total: 0,
// // // // //   });
// // // // //   const [search, setSearch] = useState("");
// // // // //   const [hidden, setHidden] = useState([]);
// // // // //   const [loading, setLoading] = useState(true);
// // // // //   const [page, setPage] = useState(1);
// // // // //   const [modal, setModal] = useState(false);
// // // // //   const [filters, setFilters] = useState({});
// // // // //   const [menuFor, setMenuFor] = useState(null);

// // // // //   /* close the open Action menu on any outside click */
// // // // //   useEffect(() => {
// // // // //     if (!menuFor) return;
// // // // //     const close = () => setMenuFor(null);
// // // // //     document.addEventListener("click", close);
// // // // //     return () => document.removeEventListener("click", close);
// // // // //   }, [menuFor]);

// // // // //   const columns = cfg.columns || [];
// // // // //   const actionPos = cfg.actionPosition || "right";
// // // // //   const actionVariant = cfg.actionVariant || "icons";

// // // // //   const slugPath = cfg.slugPath || slug;
// // // // //   const base = (cfg.basePath || "/admin/setting/") + slugPath;

// // // // //   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;

// // // // //   const load = useCallback(async () => {
// // // // //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// // // // //       setLoading(false);
// // // // //       return;
// // // // //     }
// // // // //     setLoading(true);

// // // // //     const qs = new URLSearchParams({
// // // // //       page: String(page),
// // // // //       search,
// // // // //       business: business || "",
// // // // //       location: location || "",
// // // // //       finYear: finYear || "",
// // // // //     });
// // // // //     Object.entries(filters).forEach(([k, v]) => {
// // // // //       if (v) qs.set(k, v);
// // // // //     });

// // // // //     const url = cfg.endpoint + "?" + qs;

// // // // //     try {
// // // // //       const r = await fetch(url);
// // // // //       const d = await r.json();
// // // // //       setState({
// // // // //         rows: d.rows || [],
// // // // //         labels: d.labels || {},
// // // // //         page: d.page || 1,
// // // // //         pages: d.pages || 1,
// // // // //         total: d.total || 0,
// // // // //       });
// // // // //     } finally {
// // // // //       setLoading(false);
// // // // //     }
// // // // //   }, [
// // // // //     cfg.endpoint,
// // // // //     slugPath,
// // // // //     page,
// // // // //     search,
// // // // //     business,
// // // // //     location,
// // // // //     finYear,
// // // // //     filters,
// // // // //     cfg.searchOnly,
// // // // //   ]);

// // // // //   useEffect(() => {
// // // // //     load();
// // // // //   }, [load]);
// // // // //   useEffect(() => {
// // // // //     setPage(1);
// // // // //   }, [slugPath, search, business, location, finYear]);

// // // // //   const visible = columns.filter((c) => !hidden.includes(c.t));

// // // // //   const cellValue = (row, col) => {
// // // // //     const raw = row[col.k];
// // // // //     let content;

// // // // //     if (col.f === "pill") {
// // // // //       const v = String(raw || "");
// // // // //       content = v ? (
// // // // //         <span
// // // // //           className={
// // // // //             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
// // // // //           }
// // // // //         >
// // // // //           {v}
// // // // //         </span>
// // // // //       ) : (
// // // // //         ""
// // // // //       );
// // // // //     } else if (col.f === "dash") {
// // // // //       content = raw ? String(raw) : "\u2014";
// // // // //     } else {
// // // // //       content = fmt(col.f, raw, state.labels);
// // // // //     }

// // // // //     /* Optional inline label after the value - `badge` is a function on the
// // // // //        column that receives the whole row, so it can key off any field, not
// // // // //        just this column's. Business Masters uses it to mark the main branch.
// // // // //        Returns null for rows that shouldn't carry one. */
// // // // //     const badge = col.badge ? col.badge(row) : null;
// // // // //     if (!badge) return content;

// // // // //     return (
// // // // //       <span className="inline-flex flex-wrap items-center gap-2">
// // // // //         {content}
// // // // //         <span
// // // // //           className={
// // // // //             "pill " + (badge.tone === "green" ? "pill-green" : "pill-grey")
// // // // //           }
// // // // //         >
// // // // //           {badge.label}
// // // // //         </span>
// // // // //       </span>
// // // // //     );
// // // // //   };

// // // // //   const exportRows = () =>
// // // // //     state.rows.map((r) =>
// // // // //       visible.map((c) => {
// // // // //         if (c.f === "pill") return String(r[c.k] || "");
// // // // //         if (c.f === "dash") return r[c.k] ? String(r[c.k]) : "";
// // // // //         return fmt(c.f, r[c.k], state.labels);
// // // // //       }),
// // // // //     );
// // // // //   const exportHeaders = () => visible.map((c) => c.t);
// // // // //   const fileBase = String(slugPath).replace(/\//g, "-");

// // // // //   async function remove(id) {
// // // // //     if (!window.confirm("Delete this record?")) return;
// // // // //     const r = await fetch(cfg.endpoint + "/" + id, { method: "DELETE" });
// // // // //     /* A refused delete used to look identical to a successful one - the row
// // // // //        simply stayed. Business Masters now returns 409 for the main branch. */
// // // // //     if (!r.ok) {
// // // // //       const d = await r.json().catch(() => ({}));
// // // // //       window.alert(d.error || "Could not delete this record.");
// // // // //       return;
// // // // //     }
// // // // //     load();
// // // // //   }

// // // // //   return (
// // // // //     <>
// // // // //       {cfg.aboveCardButton && (
// // // // //         <button type="button" className="btn btn-primary mb-3">
// // // // //           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
// // // // //         </button>
// // // // //       )}

// // // // //       {cfg.filters && (
// // // // //         <FilterPanel
// // // // //           filters={cfg.filters}
// // // // //           onSearch={(f) => {
// // // // //             setPage(1);
// // // // //             setFilters(f);
// // // // //           }}
// // // // //         />
// // // // //       )}

// // // // //       {modal && (
// // // // //         <ModalForm
// // // // //           cfg={cfg}
// // // // //           slug={slugPath}
// // // // //           onClose={() => setModal(false)}
// // // // //           onSaved={() => {
// // // // //             setModal(false);
// // // // //             load();
// // // // //           }}
// // // // //         />
// // // // //       )}

// // // // //       <div className="card">
// // // // //         <div className="card-head">
// // // // //           <span className="card-title">{cfg.title}</span>
// // // // //           <span className="flex-1" />
// // // // //           {cfg.extraAction && (
// // // // //             <button
// // // // //               type="button"
// // // // //               className="btn btn-primary"
// // // // //               onClick={() => router.push(cfg.extraAction.href)}
// // // // //             >
// // // // //               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
// // // // //               {cfg.extraAction.label}
// // // // //             </button>
// // // // //           )}
// // // // //           {cfg.showRefresh !== false && (
// // // // //             <button type="button" className="btn btn-ghost" onClick={load}>
// // // // //               <Icon name="refresh" size={14} /> Refresh
// // // // //             </button>
// // // // //           )}
// // // // //         </div>

// // // // //         <div className="card-body">
// // // // //           <Toolbar
// // // // //             columns={columns}
// // // // //             hidden={hidden}
// // // // //             onToggleColumn={(t) =>
// // // // //               setHidden((h) =>
// // // // //                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
// // // // //               )
// // // // //             }
// // // // //             search={search}
// // // // //             onSearch={setSearch}
// // // // //             onAdd={() => {
// // // // //               if (cfg.formMode === "modal") return setModal(true);
// // // // //               if (cfg.addHref) return router.push(cfg.addHref);
// // // // //               return router.push(base + "/add");
// // // // //             }}
// // // // //             showAdd={cfg.showAdd !== false}
// // // // //             showCsv={cfg.showCsv !== false}
// // // // //             onExportCsv={() =>
// // // // //               download(
// // // // //                 fileBase + ".csv",
// // // // //                 toCsv(exportHeaders(), exportRows()),
// // // // //                 "text/csv",
// // // // //               )
// // // // //             }
// // // // //             onExportExcel={() =>
// // // // //               download(
// // // // //                 fileBase + ".xls",
// // // // //                 toXlsHtml(cfg.title, exportHeaders(), exportRows()),
// // // // //                 "application/vnd.ms-excel",
// // // // //               )
// // // // //             }
// // // // //             onExportPdf={() =>
// // // // //               printTable(cfg.title, exportHeaders(), exportRows())
// // // // //             }
// // // // //           />

// // // // //           <div className="mt-3 overflow-x-auto">
// // // // //             <table className="dt">
// // // // //               <thead>
// // // // //                 <tr>
// // // // //                   {actionPos === "left" && <th>Action</th>}
// // // // //                   {visible.map((c, i) => (
// // // // //                     <th key={c.t + i}>{c.t}</th>
// // // // //                   ))}
// // // // //                   {actionPos === "right" && <th>Action</th>}
// // // // //                 </tr>
// // // // //               </thead>
// // // // //               <tbody>
// // // // //                 {loading && (
// // // // //                   <tr>
// // // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // // //                       <span className="spin" />
// // // // //                     </td>
// // // // //                   </tr>
// // // // //                 )}
// // // // //                 {!loading && !searched && (
// // // // //                   <tr>
// // // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // // //                       Use the filter above to search.
// // // // //                     </td>
// // // // //                   </tr>
// // // // //                 )}
// // // // //                 {!loading && searched && state.rows.length === 0 && (
// // // // //                   <tr>
// // // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // // //                       No Data..
// // // // //                     </td>
// // // // //                   </tr>
// // // // //                 )}
// // // // //                 {!loading &&
// // // // //                   state.rows.map((row) => {
// // // // //                     const actions = (
// // // // //                       <td>
// // // // //                         {actionVariant === "dropdown" ? (
// // // // //                           <ActionMenu
// // // // //                             items={(
// // // // //                               cfg.actionMenu || [
// // // // //                                 {
// // // // //                                   label: "Edit",
// // // // //                                   icon: "pencil",
// // // // //                                   to: (r) => base + "/" + r._id,
// // // // //                                 },
// // // // //                               ]
// // // // //                             ).map((m) => ({ ...m, href: m.to(row) }))}
// // // // //                             open={menuFor === row._id}
// // // // //                             onToggle={() =>
// // // // //                               setMenuFor((m) =>
// // // // //                                 m === row._id ? null : row._id,
// // // // //                               )
// // // // //                             }
// // // // //                             onGo={(href) => {
// // // // //                               setMenuFor(null);
// // // // //                               router.push(href);
// // // // //                             }}
// // // // //                           />
// // // // //                         ) : (
// // // // //                           <span className="inline-flex items-center gap-1.5">
// // // // //                             {(
// // // // //                               cfg.actionIcons || ["view", "edit", "delete"]
// // // // //                             ).map((a) => {
// // // // //                               if (a === "view")
// // // // //                                 return (
// // // // //                                   <button
// // // // //                                     key={a}
// // // // //                                     className="act-btn bg-[#2b7fd4]"
// // // // //                                     title="View"
// // // // //                                     onClick={() =>
// // // // //                                       router.push(base + "/" + row._id)
// // // // //                                     }
// // // // //                                   >
// // // // //                                     <Icon name="eye" size={12} />
// // // // //                                   </button>
// // // // //                                 );
// // // // //                               if (a === "edit")
// // // // //                                 return (
// // // // //                                   <button
// // // // //                                     key={a}
// // // // //                                     className="act-btn bg-warnyellow"
// // // // //                                     title="Edit"
// // // // //                                     onClick={() =>
// // // // //                                       router.push(base + "/" + row._id)
// // // // //                                     }
// // // // //                                   >
// // // // //                                     <Icon name="pencil" size={12} />
// // // // //                                   </button>
// // // // //                                 );
// // // // //                               if (a === "print")
// // // // //                                 return (
// // // // //                                   <button
// // // // //                                     key={a}
// // // // //                                     className="act-btn bg-[#2b7fd4]"
// // // // //                                     title="Print"
// // // // //                                     onClick={() => window.print()}
// // // // //                                   >
// // // // //                                     <Icon name="file" size={12} />
// // // // //                                   </button>
// // // // //                                 );
// // // // //                               return (
// // // // //                                 <button
// // // // //                                   key={a}
// // // // //                                   className="act-btn bg-danger"
// // // // //                                   title="Delete"
// // // // //                                   onClick={() => remove(row._id)}
// // // // //                                 >
// // // // //                                   <Icon name="trash" size={12} />
// // // // //                                 </button>
// // // // //                               );
// // // // //                             })}
// // // // //                             {cfg.actionExtraButton && (
// // // // //                               <button
// // // // //                                 className="btn h-6 px-2 text-[11px]"
// // // // //                                 onClick={() => window.print()}
// // // // //                               >
// // // // //                                 <Icon name="file" size={11} />{" "}
// // // // //                                 {cfg.actionExtraButton}
// // // // //                               </button>
// // // // //                             )}
// // // // //                           </span>
// // // // //                         )}
// // // // //                       </td>
// // // // //                     );
// // // // //                     return (
// // // // //                       <tr key={row._id}>
// // // // //                         {actionPos === "left" && actions}
// // // // //                         {visible.map((c, i) => (
// // // // //                           <td key={c.t + i}>{cellValue(row, c)}</td>
// // // // //                         ))}
// // // // //                         {actionPos === "right" && actions}
// // // // //                       </tr>
// // // // //                     );
// // // // //                   })}
// // // // //               </tbody>
// // // // //             </table>
// // // // //           </div>

// // // // //           <div className="flex items-center pt-3 text-[13px] text-cell">
// // // // //             <span>
// // // // //               Page <b className="text-brand-link">{state.page}</b> of{" "}
// // // // //               {state.pages}
// // // // //             </span>
// // // // //             <span className="flex-1" />
// // // // //             <span className="flex gap-2">
// // // // //               <button
// // // // //                 className="btn"
// // // // //                 disabled={state.page <= 1}
// // // // //                 onClick={() => setPage((p) => p - 1)}
// // // // //               >
// // // // //                 Previous
// // // // //               </button>
// // // // //               <button
// // // // //                 className="btn"
// // // // //                 disabled={state.page >= state.pages}
// // // // //                 onClick={() => setPage((p) => p + 1)}
// // // // //               >
// // // // //                 Next
// // // // //               </button>
// // // // //             </span>
// // // // //           </div>
// // // // //         </div>
// // // // //       </div>
// // // // //     </>
// // // // //   );
// // // // // }










// // // // "use client";
// // // // import { useCallback, useEffect, useState } from "react";
// // // // import { useRouter } from "next/navigation";
// // // // import Icon from "./Icon";
// // // // import Toolbar from "./Toolbar";
// // // // import ModalForm from "./ModalForm";
// // // // import FilterPanel from "./FilterPanel";
// // // // import { useScope } from "./ScopeContext";
// // // // import { fmt, toCsv, toXlsHtml, download, printTable } from "@/lib/format";

// // // // /* ==========================================================================
// // // //    Generic list card.

// // // //    The page passes its own cfg - columns, endpoint, base path. There is no
// // // //    registry lookup here any more; `cfg.endpoint` points at that resource's
// // // //    own REST route (/api/business, /api/ledger, ...).

// // // //    ========================================================================== */

// // // // /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
// // // //    GRC Print here; other lists fall back to a single Edit entry. */
// // // // function ActionMenu({ items, open, onToggle, onGo }) {
// // // //   return (
// // // //     <span
// // // //       className="relative inline-block"
// // // //       onClick={(e) => e.stopPropagation()}
// // // //     >
// // // //       <button
// // // //         type="button"
// // // //         className="h-[26px] cursor-pointer rounded border-0 bg-brand px-2.5 text-xs text-white"
// // // //         onClick={onToggle}
// // // //       >
// // // //         Action &#9662;
// // // //       </button>

// // // //       {open && (
// // // //         <span className="absolute left-0 top-[28px] z-30 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop">
// // // //           {items.map((m, i) => (
// // // //             <button
// // // //               key={m.label}
// // // //               type="button"
// // // //               onClick={() => onGo(m.href)}
// // // //               className={
// // // //                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
// // // //                 (i > 0 ? "border-t border-line" : "")
// // // //               }
// // // //             >
// // // //               <Icon name={m.icon} size={14} />
// // // //               {m.label}
// // // //             </button>
// // // //           ))}
// // // //         </span>
// // // //       )}
// // // //     </span>
// // // //   );
// // // // }

// // // // export default function ListView({ cfg, slug }) {
// // // //   const router = useRouter();
// // // //   const { business, location, finYear } = useScope();
// // // //   const [state, setState] = useState({
// // // //     rows: [],
// // // //     labels: {},
// // // //     page: 1,
// // // //     pages: 1,
// // // //     total: 0,
// // // //   });
// // // //   const [search, setSearch] = useState("");
// // // //   const [hidden, setHidden] = useState([]);
// // // //   const [loading, setLoading] = useState(true);
// // // //   const [page, setPage] = useState(1);
// // // //   const [modal, setModal] = useState(false);
// // // //   const [filters, setFilters] = useState({});
// // // //   const [menuFor, setMenuFor] = useState(null);

// // // //   /* close the open Action menu on any outside click */
// // // //   useEffect(() => {
// // // //     if (!menuFor) return;
// // // //     const close = () => setMenuFor(null);
// // // //     document.addEventListener("click", close);
// // // //     return () => document.removeEventListener("click", close);
// // // //   }, [menuFor]);

// // // //   const columns = cfg.columns || [];
// // // //   const actionPos = cfg.actionPosition || "right";
// // // //   const actionVariant = cfg.actionVariant || "icons";

// // // //   const slugPath = cfg.slugPath || slug;
// // // //   const base = (cfg.basePath || "/admin/setting/") + slugPath;

// // // //   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;

// // // //   const load = useCallback(async () => {
// // // //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// // // //       setLoading(false);
// // // //       return;
// // // //     }
// // // //     setLoading(true);

// // // //     const qs = new URLSearchParams({
// // // //       page: String(page),
// // // //       search,
// // // //       business: business || "",
// // // //       location: location || "",
// // // //       finYear: finYear || "",
// // // //     });
// // // //     Object.entries(filters).forEach(([k, v]) => {
// // // //       if (v) qs.set(k, v);
// // // //     });

// // // //     const url = cfg.endpoint + "?" + qs;

// // // //     try {
// // // //       const r = await fetch(url);
// // // //       const d = await r.json();
// // // //       setState({
// // // //         rows: d.rows || [],
// // // //         labels: d.labels || {},
// // // //         page: d.page || 1,
// // // //         pages: d.pages || 1,
// // // //         total: d.total || 0,
// // // //       });
// // // //     } finally {
// // // //       setLoading(false);
// // // //     }
// // // //   }, [
// // // //     cfg.endpoint,
// // // //     slugPath,
// // // //     page,
// // // //     search,
// // // //     business,
// // // //     location,
// // // //     finYear,
// // // //     filters,
// // // //     cfg.searchOnly,
// // // //   ]);

// // // //   useEffect(() => {
// // // //     load();
// // // //   }, [load]);
// // // //   useEffect(() => {
// // // //     setPage(1);
// // // //   }, [slugPath, search, business, location, finYear]);

// // // //   const visible = columns.filter((c) => !hidden.includes(c.t));

// // // //   const cellValue = (row, col) => {
// // // //     /* col.value lets a column derive its text from the whole row rather than
// // // //        one key - e.g. showing a boolean status as Active / Inactive */
// // // //     const raw = col.value ? col.value(row) : row[col.k];
// // // //     let content;

// // // //     if (col.f === "pill") {
// // // //       const v = String(raw || "");
// // // //       content = v ? (
// // // //         <span
// // // //           className={
// // // //             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
// // // //           }
// // // //         >
// // // //           {v}
// // // //         </span>
// // // //       ) : (
// // // //         ""
// // // //       );
// // // //     } else if (col.f === "badges") {
// // // //       /* an array rendered as pills - Freight Mode on the Transporter list.
// // // //          col.tone(value) picks the colour; default grey. */
// // // //       const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
// // // //       content = list.length ? (
// // // //         <span className="inline-flex flex-wrap gap-1">
// // // //           {list.map((v) => (
// // // //             <span key={v} className={"pill pill-" + (col.tone ? col.tone(v) : "blue")}>
// // // //               {v}
// // // //             </span>
// // // //           ))}
// // // //         </span>
// // // //       ) : (
// // // //         ""
// // // //       );
// // // //     } else if (col.f === "dash") {
// // // //       content = raw ? String(raw) : "\u2014";
// // // //     } else {
// // // //       content = fmt(col.f, raw, state.labels);
// // // //     }

// // // //     /* Optional inline label after the value - `badge` is a function on the
// // // //        column that receives the whole row, so it can key off any field, not
// // // //        just this column's. Business Masters uses it to mark the main branch.
// // // //        Returns null for rows that shouldn't carry one. */
// // // //     const badge = col.badge ? col.badge(row) : null;
// // // //     if (!badge) return content;

// // // //     return (
// // // //       <span className="inline-flex flex-wrap items-center gap-2">
// // // //         {content}
// // // //         <span
// // // //           className={
// // // //             "pill " + (badge.tone === "green" ? "pill-green" : "pill-grey")
// // // //           }
// // // //         >
// // // //           {badge.label}
// // // //         </span>
// // // //       </span>
// // // //     );
// // // //   };

// // // //   const exportRows = () =>
// // // //     state.rows.map((r) =>
// // // //       visible.map((c) => {
// // // //         const v = c.value ? c.value(r) : r[c.k];
// // // //         if (c.f === "pill") return String(v || "");
// // // //         if (c.f === "dash") return v ? String(v) : "";
// // // //         if (c.f === "badges") return Array.isArray(v) ? v.join(", ") : String(v ?? "");
// // // //         return fmt(c.f, v, state.labels);
// // // //       }),
// // // //     );
// // // //   const exportHeaders = () => visible.map((c) => c.t);
// // // //   const fileBase = String(slugPath).replace(/\//g, "-");

// // // //   async function remove(id) {
// // // //     if (!window.confirm("Delete this record?")) return;
// // // //     const r = await fetch(cfg.endpoint + "/" + id, { method: "DELETE" });
// // // //     /* A refused delete used to look identical to a successful one - the row
// // // //        simply stayed. Business Masters now returns 409 for the main branch. */
// // // //     if (!r.ok) {
// // // //       const d = await r.json().catch(() => ({}));
// // // //       window.alert(d.error || "Could not delete this record.");
// // // //       return;
// // // //     }
// // // //     load();
// // // //   }

// // // //   return (
// // // //     <>
// // // //       {cfg.aboveCardButton && (
// // // //         <button type="button" className="btn btn-primary mb-3">
// // // //           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
// // // //         </button>
// // // //       )}

// // // //       {cfg.filters && (
// // // //         <FilterPanel
// // // //           filters={cfg.filters}
// // // //           onSearch={(f) => {
// // // //             setPage(1);
// // // //             setFilters(f);
// // // //           }}
// // // //         />
// // // //       )}

// // // //       {modal && (
// // // //         <ModalForm
// // // //           cfg={cfg}
// // // //           slug={slugPath}
// // // //           onClose={() => setModal(false)}
// // // //           onSaved={() => {
// // // //             setModal(false);
// // // //             load();
// // // //           }}
// // // //         />
// // // //       )}

// // // //       <div className="card">
// // // //         <div className="card-head">
// // // //           <span className="card-title">{cfg.title}</span>
// // // //           <span className="flex-1" />
// // // //           {cfg.extraAction && (
// // // //             <button
// // // //               type="button"
// // // //               className="btn btn-primary"
// // // //               onClick={() => router.push(cfg.extraAction.href)}
// // // //             >
// // // //               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
// // // //               {cfg.extraAction.label}
// // // //             </button>
// // // //           )}
// // // //           {cfg.showRefresh !== false && (
// // // //             <button type="button" className="btn btn-ghost" onClick={load}>
// // // //               <Icon name="refresh" size={14} /> Refresh
// // // //             </button>
// // // //           )}
// // // //         </div>

// // // //         <div className="card-body">
// // // //           <Toolbar
// // // //             columns={columns}
// // // //             hidden={hidden}
// // // //             onToggleColumn={(t) =>
// // // //               setHidden((h) =>
// // // //                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
// // // //               )
// // // //             }
// // // //             search={search}
// // // //             onSearch={setSearch}
// // // //             onAdd={() => {
// // // //               if (cfg.formMode === "modal") return setModal(true);
// // // //               if (cfg.addHref) return router.push(cfg.addHref);
// // // //               return router.push(base + "/add");
// // // //             }}
// // // //             showAdd={cfg.showAdd !== false}
// // // //             showCsv={cfg.showCsv !== false}
// // // //             onExportCsv={() =>
// // // //               download(
// // // //                 fileBase + ".csv",
// // // //                 toCsv(exportHeaders(), exportRows()),
// // // //                 "text/csv",
// // // //               )
// // // //             }
// // // //             onExportExcel={() =>
// // // //               download(
// // // //                 fileBase + ".xls",
// // // //                 toXlsHtml(cfg.title, exportHeaders(), exportRows()),
// // // //                 "application/vnd.ms-excel",
// // // //               )
// // // //             }
// // // //             onExportPdf={() =>
// // // //               printTable(cfg.title, exportHeaders(), exportRows())
// // // //             }
// // // //           />

// // // //           <div className="mt-3 overflow-x-auto">
// // // //             <table className="dt">
// // // //               <thead>
// // // //                 <tr>
// // // //                   {actionPos === "left" && <th>Action</th>}
// // // //                   {visible.map((c, i) => (
// // // //                     <th key={c.t + i}>{c.t}</th>
// // // //                   ))}
// // // //                   {actionPos === "right" && <th>Action</th>}
// // // //                 </tr>
// // // //               </thead>
// // // //               <tbody>
// // // //                 {loading && (
// // // //                   <tr>
// // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // //                       <span className="spin" />
// // // //                     </td>
// // // //                   </tr>
// // // //                 )}
// // // //                 {!loading && !searched && (
// // // //                   <tr>
// // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // //                       Use the filter above to search.
// // // //                     </td>
// // // //                   </tr>
// // // //                 )}
// // // //                 {!loading && searched && state.rows.length === 0 && (
// // // //                   <tr>
// // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // //                       No Data..
// // // //                     </td>
// // // //                   </tr>
// // // //                 )}
// // // //                 {!loading &&
// // // //                   state.rows.map((row) => {
// // // //                     const actions = (
// // // //                       <td>
// // // //                         {actionVariant === "dropdown" ? (
// // // //                           <ActionMenu
// // // //                             items={(
// // // //                               cfg.actionMenu || [
// // // //                                 {
// // // //                                   label: "Edit",
// // // //                                   icon: "pencil",
// // // //                                   to: (r) => base + "/" + r._id,
// // // //                                 },
// // // //                               ]
// // // //                             ).map((m) => ({ ...m, href: m.to(row) }))}
// // // //                             open={menuFor === row._id}
// // // //                             onToggle={() =>
// // // //                               setMenuFor((m) =>
// // // //                                 m === row._id ? null : row._id,
// // // //                               )
// // // //                             }
// // // //                             onGo={(href) => {
// // // //                               setMenuFor(null);
// // // //                               router.push(href);
// // // //                             }}
// // // //                           />
// // // //                         ) : (
// // // //                           <span className="inline-flex items-center gap-1.5">
// // // //                             {(
// // // //                               /* actionIcons may be a plain array, or a
// // // //                                  function of the row when a particular record
// // // //                                  shouldn't be offered every action - Business
// // // //                                  Masters drops "delete" on the main branch, so
// // // //                                  the button isn't shown for something the API
// // // //                                  would refuse anyway. */
// // // //                               typeof cfg.actionIcons === "function"
// // // //                                 ? cfg.actionIcons(row) || []
// // // //                                 : cfg.actionIcons || ["view", "edit", "delete"]
// // // //                             ).map((a) => {
// // // //                               if (a === "view")
// // // //                                 return (
// // // //                                   <button
// // // //                                     key={a}
// // // //                                     className="act-btn bg-[#2b7fd4]"
// // // //                                     title="View"
// // // //                                     onClick={() =>
// // // //                                       router.push(base + "/" + row._id)
// // // //                                     }
// // // //                                   >
// // // //                                     <Icon name="eye" size={12} />
// // // //                                   </button>
// // // //                                 );
// // // //                               if (a === "edit")
// // // //                                 return (
// // // //                                   <button
// // // //                                     key={a}
// // // //                                     className="act-btn bg-warnyellow"
// // // //                                     title="Edit"
// // // //                                     onClick={() =>
// // // //                                       router.push(base + "/" + row._id)
// // // //                                     }
// // // //                                   >
// // // //                                     <Icon name="pencil" size={12} />
// // // //                                   </button>
// // // //                                 );
// // // //                               if (a === "print")
// // // //                                 return (
// // // //                                   <button
// // // //                                     key={a}
// // // //                                     className="act-btn bg-[#2b7fd4]"
// // // //                                     title="Print"
// // // //                                     onClick={() => window.print()}
// // // //                                   >
// // // //                                     <Icon name="file" size={12} />
// // // //                                   </button>
// // // //                                 );
// // // //                               return (
// // // //                                 <button
// // // //                                   key={a}
// // // //                                   className="act-btn bg-danger"
// // // //                                   title="Delete"
// // // //                                   onClick={() => remove(row._id)}
// // // //                                 >
// // // //                                   <Icon name="trash" size={12} />
// // // //                                 </button>
// // // //                               );
// // // //                             })}
// // // //                             {cfg.actionExtraButton && (
// // // //                               <button
// // // //                                 className="btn h-6 px-2 text-[11px]"
// // // //                                 onClick={() => window.print()}
// // // //                               >
// // // //                                 <Icon name="file" size={11} />{" "}
// // // //                                 {cfg.actionExtraButton}
// // // //                               </button>
// // // //                             )}
// // // //                           </span>
// // // //                         )}
// // // //                       </td>
// // // //                     );
// // // //                     return (
// // // //                       <tr key={row._id}>
// // // //                         {actionPos === "left" && actions}
// // // //                         {visible.map((c, i) => (
// // // //                           <td key={c.t + i}>{cellValue(row, c)}</td>
// // // //                         ))}
// // // //                         {actionPos === "right" && actions}
// // // //                       </tr>
// // // //                     );
// // // //                   })}
// // // //               </tbody>
// // // //             </table>
// // // //           </div>

// // // //           <div className="flex items-center pt-3 text-[13px] text-cell">
// // // //             <span>
// // // //               Page <b className="text-brand-link">{state.page}</b> of{" "}
// // // //               {state.pages}
// // // //             </span>
// // // //             <span className="flex-1" />
// // // //             <span className="flex gap-2">
// // // //               <button
// // // //                 className="btn"
// // // //                 disabled={state.page <= 1}
// // // //                 onClick={() => setPage((p) => p - 1)}
// // // //               >
// // // //                 Previous
// // // //               </button>
// // // //               <button
// // // //                 className="btn"
// // // //                 disabled={state.page >= state.pages}
// // // //                 onClick={() => setPage((p) => p + 1)}
// // // //               >
// // // //                 Next
// // // //               </button>
// // // //             </span>
// // // //           </div>
// // // //         </div>
// // // //       </div>
// // // //     </>
// // // //   );
// // // // }




















 
// // // "use client";
// // // import { useCallback, useEffect, useRef, useState } from "react";
// // // import { useRouter } from "next/navigation";
// // // import Icon from "./Icon";
// // // import Toolbar from "./Toolbar";
// // // import ModalForm from "./ModalForm";
// // // import FilterPanel, { filterDefaults } from "./FilterPanel";
// // // import { useScope } from "./ScopeContext";
// // // import { fmt, toCsv, toXlsHtml, download, printTable } from "@/lib/format";
 
// // // /* ==========================================================================
// // //    Generic list card.
 
// // //    The page passes its own cfg - columns, endpoint, base path. There is no
// // //    registry lookup here any more; `cfg.endpoint` points at that resource's
// // //    own REST route (/api/business, /api/ledger, ...).
 
// // //    ========================================================================== */
 
// // // /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
// // //    GRC Print here; other lists fall back to a single Edit entry.
 
// // //    The menu is positioned FIXED, anchored to the button, rather than absolute
// // //    inside the row. The table sits in a `.overflow-x-auto` wrapper, and that
// // //    clips absolutely-positioned children - so on any list wide enough to
// // //    scroll, the Action column ends up at the edge and its menu was being cut
// // //    off entirely. Fixed positioning escapes the clip; the rect is measured on
// // //    open, and the menu flips to the left of the button when it would otherwise
// // //    run off the right of the window. */
// // // function ActionMenu({ items, open, onToggle, onGo, onAction, emptyReason = '' }) {
// // //   /* Every entry can be filtered out by permissions, and a menu with nothing
// // //      in it opened as a thin empty strip under the button - which reads as a
// // //      broken dropdown rather than "you may not do anything here". Disable the
// // //      button instead and say why on hover. */
// // //   const empty = !items || items.length === 0;
// // //   const btnRef = useRef(null);
// // //   const [pos, setPos] = useState(null);
 
// // //   useEffect(() => {
// // //     if (!open || !btnRef.current) { setPos(null); return; }
// // //     const r = btnRef.current.getBoundingClientRect();
// // //     const WIDTH = 190;
// // //     setPos({
// // //       top: r.bottom + 2,
// // //       left: Math.min(r.left, window.innerWidth - WIDTH - 12),
// // //     });
// // //   }, [open]);
 
// // //   return (
// // //     <span
// // //       className="relative inline-block"
// // //       onClick={(e) => e.stopPropagation()}
// // //     >
// // //       <button
// // //         ref={btnRef}
// // //         type="button"
// // //         className={"h-[26px] rounded border-0 bg-brand px-2.5 text-xs text-white "
// // //           + (empty ? "cursor-not-allowed opacity-50" : "cursor-pointer")}
// // //         onClick={empty ? undefined : onToggle}
// // //         disabled={empty}
// // //         title={empty ? emptyReason : undefined}
// // //       >
// // //         Action &#9662;
// // //       </button>
 
// // //       {open && pos && !empty && (
// // //         <span
// // //           className="fixed z-50 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop"
// // //           style={{ top: pos.top, left: pos.left }}
// // //         >
// // //           {items.map((m, i) => (
// // //             <button
// // //               key={m.label}
// // //               type="button"
// // //               onClick={() => {
// // //                 if (m.action) {
// // //                   onAction(m.action, m);
// // //                 } else {
// // //                   onGo(m.href);
// // //                 }
// // //               }}
// // //               className={
// // //                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
// // //                 (i > 0 ? "border-t border-line" : "")
// // //               }
// // //             >
// // //               <Icon name={m.icon} size={14} />
// // //               {m.label}
// // //             </button>
// // //           ))}
// // //         </span>
// // //       )}
// // //     </span>
// // //   );
// // // }
 
// // // /* `reloadKey` lets the screen hosting the list ask it to re-fetch - bump the
// // //    number after something outside the list (a popup) changed its rows. The
// // //    filters, page and search are kept. */
// // // export default function ListView({ cfg, slug, reloadKey = 0 }) {
// // //   const router = useRouter();
// // //   const { business, location, finYear, businessReady, locationReady, can } = useScope();

// // //   /* Which screen this list IS, for permission purposes. basePath + slugPath
// // //      is already the sidebar href the permission matrix is keyed by
// // //      ('/admin/contact/' + 'customer'), so nothing has to be declared twice;
// // //      cfg.screen overrides it for a list that lives somewhere else.

// // //      HIDING ONLY. The routes check every request for themselves - see
// // //      lib/screenPermission.js. can() answers true whenever it does not
// // //      positively know otherwise, so an ungoverned role, or a screen nobody has
// // //      wired, keeps every control exactly as it was. */
// // //   const screenKey = cfg.screen || ((cfg.basePath || '') + (cfg.slugPath || ''));
// // //   const mayCreate = can(screenKey, 'create');
// // //   const mayUpdate = can(screenKey, 'update');
// // //   const mayDelete = can(screenKey, 'delete');
// // //   const [state, setState] = useState({
// // //     rows: [],
// // //     labels: {},
// // //     page: 1,
// // //     pages: 1,
// // //     total: 0,
// // //   });
// // //   const [search, setSearch] = useState("");
// // //   const [hidden, setHidden] = useState([]);
// // //   const [loading, setLoading] = useState(true);
// // //   const [error, setError] = useState(null);
// // //   const [page, setPage] = useState(1);
// // //   const [modal, setModal] = useState(false);
// // //   /* seeded from the filter specs' `def` values, so a screen whose dates
// // //      default to today loads today's rows and cards straight away - the same
// // //      values FilterPanel opens its boxes with */
// // //   const [filters, setFilters] = useState(() => filterDefaults(cfg.filters));
// // //   const [menuFor, setMenuFor] = useState(null);
// // //   const [viewRow, setViewRow] = useState(null);

// // //   // Default items per page - matches API default
// // //   const PER_PAGE = 10;
 
// // //   /* close the open Action menu on any outside click */
// // //   useEffect(() => {
// // //     if (!menuFor) return;
// // //     const close = () => setMenuFor(null);
// // //     document.addEventListener("click", close);
// // //     return () => document.removeEventListener("click", close);
// // //   }, [menuFor]);
 
// // //   const columns = cfg.columns || [];
// // //   const actionPos = cfg.actionPosition || "right";
// // //   const actionVariant = cfg.actionVariant || "icons";

// // //   /* Colour for an action button, taken from the icon the cfg already names -
// // //      so a list says what an action IS and gets the colour that goes with it,
// // //      rather than declaring the same thing twice. `tone` on the entry overrides
// // //      it for anything unusual. */
// // //   const ACTION_TONE = {
// // //     eye: "bg-[#2b7fd4] text-white",
// // //     ledger: "bg-okgreen text-white",
// // //     printer: "bg-[#495464] text-white",
// // //     file: "bg-[#495464] text-white",
// // //     pencil: "bg-warnyellow text-ink",
// // //     trash: "bg-danger text-white",
// // //     share: "bg-[#2b7fd4] text-white",
// // //     upload: "bg-[#6b7280] text-white",
// // //   };

// // //   /* The row's action entries, already filtered by permission and with their
// // //      hrefs resolved. Shared by the dropdown and the buttons variant so the two
// // //      can never offer different things.

// // //      An entry is dropped when the role may not do it. `action: 'delete'` says
// // //      so by itself; anything else declares `need` in the cfg, because a link's
// // //      label is not something to guess a permission from. */
// // //   const rowActions = (row) => (
// // //     cfg.actionMenu || [
// // //       { label: "Edit", icon: "pencil", to: (r) => base + "/" + r._id, need: "update" },
// // //     ]
// // //   )
// // //     .filter((m) => {
// // //       if (m.action === 'delete') return mayDelete;
// // //       if (m.need === 'update') return mayUpdate;
// // //       if (m.need === 'create') return mayCreate;
// // //       if (m.need === 'delete') return mayDelete;
// // //       return true;
// // //     })
// // //     .map((m) => ({ ...m, href: m.to ? m.to(row) : undefined, rowId: row._id, row }));
 
// // //   const slugPath = cfg.slugPath || slug;
// // //   const base = (cfg.basePath || "/admin/setting/") + slugPath;
 
// // //   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;
 
// // //   /* ------------------------------------------------------------------
// // //      Scope gate.

// // //      Every business-scoped screen declares `scope: ["business", ...]` in its
// // //      cfg, and SingleFormView / MappingView have always honoured it - ListView
// // //      never did. The selectors are empty on the first render and only fill in
// // //      once /api/options answers, so the list fired immediately with
// // //      `business=&location=`. The API reads an empty business as "no business
// // //      filter" and replies with every tenant's rows; a moment later the properly
// // //      scoped request came back and replaced them. That is what made the Agents
// // //      table paint rows and then drop to "No Data.." about a second later - the
// // //      first response was never this business's data to begin with.

// // //      So: wait until the selectors have actually resolved. The request carries
// // //      business AND location whatever a screen declares in cfg.scope, and the
// // //      provider fills location in a beat after business, so both have to be
// // //      settled or the list simply fires twice - the second one being the flash
// // //      all over again on any endpoint that filters by location. finYear is
// // //      synchronous (it starts on FIN_YEARS[0]) and needs no gate.
// // //      ------------------------------------------------------------------ */
// // //   const needs = cfg.scope || [];
// // //   const scoped = needs.includes("business") || needs.includes("location");
// // //   const scopePending = scoped && (!businessReady || !locationReady);
// // //   /* Resolved, but this deployment has no business at all - querying now would
// // //      be the unscoped query all over again, so don't. */
// // //   const noBusiness = needs.includes("business") && !scopePending && !business && !cfg.allowAllBusinesses;

// // //   /* Only the newest request may write state. Two are still legitimately in
// // //      flight at once (typing in Search, paging), and without this the slower of
// // //      the two can land last and overwrite the newer answer. */
// // //   const reqRef = useRef(0);

// // //   const load = useCallback(async () => {
// // //     /* Hold the spinner - deliberately NOT an empty table, which would read as
// // //        "no records" for as long as the scope takes to arrive. */
// // //     if (scopePending) return;
// // //     if (noBusiness) {
// // //       reqRef.current += 1;
// // //       setError(null);
// // //       setState({ rows: [], labels: {}, page: 1, pages: 1, total: 0, summary: null });
// // //       setLoading(false);
// // //       return;
// // //     }
// // //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// // //       setLoading(false);
// // //       return;
// // //     }
// // //     setLoading(true);
// // //     const seq = ++reqRef.current;

// // //     const qs = new URLSearchParams({
// // //       page: String(page),
// // //       search,
// // //       business: business || "",
// // //       location: location || "",
// // //       finYear: finYear || "",
// // //     });
// // //     Object.entries(filters).forEach(([k, v]) => {
// // //       if (v) qs.set(k, v);
// // //     });
 
// // //     /* cfg.fixedQuery pins query parameters the SCREEN owns rather than the
// // //        operator - the Incoming Transfers list is the same endpoint as Stock
// // //        Transfers with box=in. Applied after the filters so a screen's own
// // //        scope cannot be cleared by a filter of the same name. */
// // //     Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
// // //       if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
// // //     });
 
// // //     const url = cfg.endpoint + "?" + qs;
 
// // //     try {
// // //       const r = await fetch(url, { cache: "no-store" });
// // //       const d = await r.json().catch(() => ({}));

// // //       /* A newer request has already been sent - this answer is stale and must
// // //          not be allowed to write over it. */
// // //       if (seq !== reqRef.current) return;

// // //       /* 401 / 403 / 500 is not "no records". Emptying the table on a failed
// // //          request is what turns a session or server problem into a silent,
// // //          wrong-looking empty list, so keep what is on screen and say so. */
// // //       if (!r.ok) {
// // //         setError(d.error || `Could not load ${cfg.title || "records"} (${r.status}).`);
// // //         return;
// // //       }
// // //       setError(null);
// // //       setState({
// // //         rows: d.rows || [],
// // //         labels: d.labels || {},
// // //         page: d.page || 1,
// // //         pages: d.pages || 1,
// // //         total: d.total || 0,
// // //         /* figures for cfg.summaryCards, computed server-side over the whole
// // //            filtered set - see the endpoint. Absent on endpoints that do not
// // //            send one, which is why the cards render only when both exist. */
// // //         summary: d.summary || null,
// // //       });
// // //     } catch (e) {
// // //       if (seq === reqRef.current) setError("Network error - could not reach the server.");
// // //     } finally {
// // //       if (seq === reqRef.current) setLoading(false);
// // //     }
// // //   }, [
// // //     cfg.endpoint,
// // //     cfg.title,
// // //     slugPath,
// // //     page,
// // //     search,
// // //     business,
// // //     location,
// // //     finYear,
// // //     filters,
// // //     cfg.searchOnly,
// // //     cfg.fixedQuery,
// // //     scopePending,
// // //     noBusiness,
// // //   ]);
 
// // //   useEffect(() => {
// // //     load();
// // //   }, [load]);
// // //   /* skipped on mount - the effect above already loads once */
// // //   useEffect(() => {
// // //     if (reloadKey) load();
// // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // //   }, [reloadKey]);
// // //   useEffect(() => {
// // //     setPage(1);
// // //   }, [slugPath, search, business, location, finYear]);
 
// // //   const visible = columns.filter((c) => !hidden.includes(c.t));
 
// // //   const cellValue = (row, col) => {
// // //     /* col.value lets a column derive its text from the whole row rather than
// // //        one key - e.g. showing a boolean status as Active / Inactive */
// // //     const raw = col.value ? col.value(row) : row[col.k];
// // //     let content;
 
// // //     /* col.render draws the cell itself, from the whole row. For a cell that
// // //        is more than a formatted value - the POS list stacks the amount over
// // //        the method it was paid by - where a format string has nowhere to put
// // //        the second line.

// // //        Checked FIRST, so a column can keep its `f` for the exports below while
// // //        the screen shows something richer: exportRows does not call this, and a
// // //        downloaded sheet stays plain text. Only a column that asks for one is
// // //        affected; every other list is untouched. */
// // //     if (col.render) {
// // //       content = col.render(row);
// // //     } else if (col.f === "pill") {
// // //       const v = String(raw || "");
// // //       content = v ? (
// // //         <span
// // //           className={
// // //             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
// // //           }
// // //         >
// // //           {v}
// // //         </span>
// // //       ) : (
// // //         ""
// // //       );
// // //     } else if (col.f === "badges") {
// // //       /* an array rendered as pills - Freight Mode on the Transporter list.
// // //          col.tone(value) picks the colour; default grey. */
// // //       const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
// // //       content = list.length ? (
// // //         <span className="inline-flex flex-wrap gap-1">
// // //           {list.map((v) => (
// // //             <span key={v} className={"pill pill-" + (col.tone ? col.tone(v) : "blue")}>
// // //               {v}
// // //             </span>
// // //           ))}
// // //         </span>
// // //       ) : (
// // //         ""
// // //       );

      
// // //     } else if (col.f === "dash") {
// // //       } else if (col.f === "image") {
// // //       content = raw ? (
// // //         <img
// // //           src={raw}
// // //           alt=""
// // //           className="h-10 w-10 rounded object-cover border border-line"
// // //           onError={(e) => { e.currentTarget.style.display = "none"; }}
// // //         />
// // //       ) : (
// // //         <span className="text-cell">—</span>
// // //       );
// // //     } else {
      
// // //       content = fmt(col.f, raw, state.labels);
// // //     }
  
    

    
 
// // //     /* Optional inline label after the value - `badge` is a function on the
// // //        column that receives the whole row, so it can key off any field, not
// // //        just this column's. Business Masters uses it to mark the main branch.
// // //        Returns null for rows that shouldn't carry one. */
// // //     const badge = col.badge ? col.badge(row) : null;
// // //     if (!badge) return content;
 
// // //     return (
// // //       <span className="inline-flex flex-wrap items-center gap-2">
// // //         {content}
// // //         {badge.tone === "verified" ? (
// // //           <svg
// // //             width="18"
// // //             height="18"
// // //             viewBox="0 0 100 100"
// // //             title="Verified"
// // //             style={{ display: "inline-block", flexShrink: 0, verticalAlign: "middle" }}
// // //           >
// // //             <path
// // //               fill="#42A5F5"
// // //               d="M50 2 L62 12 L78 5 L84 21 L99 25 L92 40 L99 55 L84 63 L85 80 L68 79 L60 95 L50 87 L35 95 L28 80 L12 81 L13 64 L2 55 L9 40 L2 25 L18 20 L23 5 L39 12 Z"
// // //             />
// // //             <path
// // //               d="M27 50 L42 65 L73 32"
// // //               fill="none"
// // //               stroke="#FFFFFF"
// // //               strokeWidth="11"
// // //               strokeLinecap="square"
// // //               strokeLinejoin="miter"
// // //             />
// // //           </svg>
// // //         ) : (
// // //           <span
// // //             className={
// // //               "pill " + (badge.tone === "green" ? "pill-green" : "pill-grey")
// // //             }
// // //           >
// // //             {badge.label}
// // //           </span>
// // //         )}
// // //       </span>
// // //     );
// // //   };
 
// // //   /* Takes the rows rather than reading state.rows, so the same formatting
// // //      serves the page on screen and the whole filtered set fetched below.
// // //      `labels` comes with the rows for the same reason: a `ref` column on page
// // //      seven cannot be resolved from the labels page one happened to bring. */
// // //   const exportRowsFrom = (rows, labels) =>
// // //     rows.map((r) =>
// // //       visible.map((c) => {
// // //         const v = c.value ? c.value(r) : r[c.k];
// // //         if (c.f === "pill") return String(v || "");
// // //         if (c.f === "dash") return v ? String(v) : "";
// // //         if (c.f === "image") return v ? String(v) : "";
// // //         if (c.f === "badges") return Array.isArray(v) ? v.join(", ") : String(v ?? "");
// // //         return fmt(c.f, v, labels);
// // //       }),
// // //     );
// // //   const exportHeaders = () => visible.map((c) => c.t);

// // //   /* Which columns Excel may keep as real numbers, so a sheet of amounts can
// // //      still be summed. Only `amount` qualifies: everything else this app writes
// // //      - a date, an invoice number with its leading zeros, a phone number - is
// // //      corrupted by Excel's guessing. See toXlsHtml in lib/format.js. */
// // //   const exportNumericCols = () => visible
// // //     .map((c, idx) => (c.f === "amount" || c.f === "wholeAmount" ? idx : -1))
// // //     .filter((idx) => idx >= 0);
// // //   const fileBase = String(slugPath).replace(/\//g, "-");

// // //   /* ------------------------------------------------------------------
// // //      EXPORTS COVER EVERYTHING THE FILTER MATCHES, not the ten rows on
// // //      screen. Downloading a CSV from page 1 of 4 and getting a quarter of the
// // //      data is the kind of thing nobody notices until the figures are wrong.

// // //      The rows are re-fetched rather than accumulated as the operator pages,
// // //      because pages already seen may be stale and pages never visited were
// // //      never held at all. Every part of the current query is reused - scope,
// // //      search, the filter card, the screen's own fixedQuery - so what lands in
// // //      the file is exactly what the table is showing, only all of it.
// // //      ------------------------------------------------------------------ */
// // //   const EXPORT_PAGE = 500;     // rows per request while collecting
// // //   const EXPORT_MAX = 50000;    // refuse to build a file bigger than this
// // //   const [exporting, setExporting] = useState(false);

// // //   async function fetchAllRows() {
// // //     /* THE SCOPE GATE APPLIES HERE TOO. An unscoped request is answered with
// // //        every tenant's rows - the whole reason load() waits - and an export is
// // //        the last place that should happen, because it writes them to a file. */
// // //     if (scopePending || noBusiness) return { rows: [], labels: {}, truncated: false };
// // //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// // //       return { rows: [], labels: {}, truncated: false };
// // //     }

// // //     let rows = [];
// // //     let labels = {};
// // //     let pageNo = 1;
// // //     let pages = 1;

// // //     do {
// // //       const qs = new URLSearchParams({
// // //         page: String(pageNo),
// // //         perPage: String(EXPORT_PAGE),
// // //         search,
// // //         business: business || "",
// // //         location: location || "",
// // //         finYear: finYear || "",
// // //       });
// // //       Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
// // //       Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
// // //         if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
// // //       });

// // //       const r = await fetch(cfg.endpoint + "?" + qs, { cache: "no-store" });
// // //       const d = await r.json().catch(() => ({}));
// // //       if (!r.ok) throw new Error(d.error || `the server answered ${r.status}`);

// // //       rows = rows.concat(d.rows || []);
// // //       labels = { ...labels, ...(d.labels || {}) };
// // //       /* Followed from the ANSWER, not assumed: an endpoint that caps perPage
// // //          lower than we asked reports its own page count, and this still walks
// // //          all of it. */
// // //       pages = Number(d.pages) || 1;
// // //       pageNo += 1;
// // //     } while (pageNo <= pages && rows.length < EXPORT_MAX);

// // //     return { rows, labels, truncated: pageNo <= pages };
// // //   }

// // //   async function runExport(kind) {
// // //     /* One at a time. A second click while the first is still collecting
// // //        would fetch the whole set twice and hand back two files. */
// // //     if (exporting) return;
// // //     setExporting(true);
// // //     try {
// // //       const { rows, labels, truncated } = await fetchAllRows();
// // //       const headers = exportHeaders();
// // //       const body = exportRowsFrom(rows, labels);

// // //       if (kind === "csv") {
// // //         download(fileBase + ".csv", toCsv(headers, body, exportNumericCols()), "text/csv");
// // //       } else if (kind === "excel") {
// // //         download(fileBase + ".xls", toXlsHtml(cfg.title, headers, body, exportNumericCols()), "application/vnd.ms-excel");
// // //       } else {
// // //         printTable(cfg.title, headers, body);
// // //       }

// // //       /* Said out loud rather than silently short - a truncated export that
// // //          looks complete is the problem this whole change is fixing. */
// // //       setError(truncated
// // //         ? `Exported the first ${body.length} rows. Narrow the filter to take the rest.`
// // //         : null);
// // //     } catch (e) {
// // //       setError(`Could not build the export - ${e.message || "the server did not answer."}`);
// // //     } finally {
// // //       setExporting(false);
// // //     }
// // //   }
 
// // //   async function remove(id) {
// // //     if (!window.confirm("Delete this record?")) return;
// // //     const r = await fetch(cfg.endpoint + "/" + id, { method: "DELETE" });
// // //     /* A refused delete used to look identical to a successful one - the row
// // //        simply stayed. Business Masters now returns 409 for the main branch. */
// // //     if (!r.ok) {
// // //       const d = await r.json().catch(() => ({}));
// // //       window.alert(d.error || "Could not delete this record.");
// // //       return;
// // //     }
// // //     load();
// // //   }
 
// // //   return (
// // //     <>
// // //       {/* Summary boxes. Driven by cfg.summaryCards - [{ k, label, f }] - and
// // //           filled from the endpoint's `summary`, so the numbers cover every
// // //           matching row rather than the page on screen. */}
// // //       {cfg.summaryCards && state.summary && (
// // //         <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
// // //           {cfg.summaryCards.map((c) => (
// // //             <div key={c.k} className="card flex items-center gap-4 px-4 py-3">
// // //               <div className="min-w-0 flex-1">
// // //                 <div className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">
// // //                   {c.label}
// // //                 </div>
// // //                 {/* the figure wears the card's own colour, matching its icon */}
// // //                 <div
// // //                   className={'mt-1 text-[20px] font-bold' + (c.color ? '' : ' text-brand')}
// // //                   style={c.color ? { color: c.color } : undefined}
// // //                 >
// // //                   {c.f === "amount"
// // //                     ? Number(state.summary[c.k] || 0).toFixed(2)
// // //                     : c.f === "wholeAmount"
// // //                     ? Math.trunc(Number(state.summary[c.k] || 0))
// // //                     : (state.summary[c.k] ?? 0)}
// // //                 </div>
// // //                 {/* optional breakdown under the figure - cfg.summaryCards
// // //                     `breakdown` names a summary key holding [{ label, amount }] */}
// // //                 {c.breakdown && c.breakdownSide !== 'right' && Array.isArray(state.summary[c.breakdown]) && (
// // //                   <div className="mt-1.5 space-y-0.5 border-t border-line pt-1.5 text-[12px]">
// // //                     {state.summary[c.breakdown].map((b) => (
// // //                       <div key={b.label} className="flex justify-between gap-3">
// // //                         <span className="text-inkmuted">{b.label}</span>
// // //                         <span className="font-semibold text-ink">
// // //                           {c.f === "wholeAmount"
// // //                           ? Math.trunc(Number(b.amount || 0))
// // //                           : c.f === "qty"
// // //                           ? Math.round(Number(b.amount || 0) * 100) / 100
// // //                           : Number(b.amount || 0).toFixed(2)}
// // //                         </span>
// // //                       </div>
// // //                     ))}
// // //                   </div>
// // //                 )}
// // //               </div>
// // //               {/* `breakdownSide: 'right'` puts the breakdown BESIDE the
// // //                   figure, each amount right after its label */}
// // //               {c.breakdown && c.breakdownSide === 'right' && Array.isArray(state.summary[c.breakdown]) && (
// // //                 <div className="grid grid-cols-[auto_auto] items-baseline gap-x-2 gap-y-0.5 border-l border-line pl-4 text-[12px]">
// // //                   {state.summary[c.breakdown].map((b) => (
// // //                     <div key={b.label} className="contents">
// // //                       <span className="text-inkmuted">{b.label}</span>
// // //                       <span className="font-semibold text-ink">
// // //                         {c.f === "wholeAmount"
// // //                           ? Math.trunc(Number(b.amount || 0))
// // //                           : c.f === "qty"
// // //                           ? Math.round(Number(b.amount || 0) * 100) / 100
// // //                           : Number(b.amount || 0).toFixed(2)}
// // //                       </span>
// // //                     </div>
// // //                   ))}
// // //                 </div>
// // //               )}
// // //               {/* the card's mark, far right, in the figure's colour on a
// // //                   tint of it */}
// // //               {c.icon && (
// // //                 <span
// // //                   className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
// // //                   style={{ backgroundColor: (c.color || '#2563a9') + '1a', color: c.color || '#2563a9' }}
// // //                 >
// // //                   <Icon name={c.icon} size={20} stroke={2} />
// // //                 </span>
// // //               )}
// // //             </div>
// // //           ))}
// // //         </div>
// // //       )}

// // //       {cfg.aboveCardButton && (
// // //         <button type="button" className="btn btn-primary mb-3">
// // //           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
// // //         </button>
// // //       )}
 
// // //       {cfg.filters && (
// // //         <FilterPanel
// // //           filters={cfg.filters}
// // //           onSearch={(f) => {
// // //             setPage(1);
// // //             setFilters(f);
// // //           }}
// // //         />
// // //       )}
 
// // //       {/* A SECOND LIST ABOVE THIS ONE, for a screen that wants the same
// // //           endpoint split into two sections - the Inter Company Delivery
// // //           Challan screen shows what the receiver has not approved yet above
// // //           what they have.

// // //           It sits HERE, below the summary boxes and the filter card, so the
// // //           screen keeps its familiar top: the boxes and the filter belong to
// // //           the whole screen, and a section slotted in above them would push
// // //           them into the middle of the page.

// // //           A plain node, rendered only when a screen passes one, so the other
// // //           55 lists that use this component are untouched. */}
// // //       {cfg.beforeTable || null}

// // //       {modal && (
// // //         <ModalForm
// // //           cfg={cfg}
// // //           slug={slugPath}
// // //           onClose={() => setModal(false)}
// // //           onSaved={() => {
// // //             setModal(false);
// // //             load();
// // //           }}
// // //         />
// // //       )}
 
// // //       <div className="card">
// // //         <div className="card-head">
// // //           <span className="card-title">{cfg.title}</span>
// // //           <span className="flex-1" />
// // //           {cfg.extraAction && (
// // //             <button
// // //               type="button"
// // //               className="btn btn-primary"
// // //               onClick={() => router.push(cfg.extraAction.href)}
// // //             >
// // //               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
// // //               {cfg.extraAction.label}
// // //             </button>
// // //           )}
// // //           {cfg.showRefresh !== false && (
// // //             <button type="button" className="btn btn-ghost" onClick={load}>
// // //               <Icon name="refresh" size={14} /> Refresh
// // //             </button>
// // //           )}
// // //         </div>
 
// // //         <div className="card-body">
// // //           <Toolbar
// // //             columns={columns}
// // //             hidden={hidden}
// // //             onToggleColumn={(t) =>
// // //               setHidden((h) =>
// // //                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
// // //               )
// // //             }
// // //             search={search}
// // //             onSearch={setSearch}
// // //             onAdd={() => {
// // //               if (cfg.formMode === "modal") return setModal(true);
// // //               /* Carry the top bar's scope onto the add screen.

// // //                  A full-screen screen like the POS till is outside this layout
// // //                  and has its own Business / Location pickers, which it seeds
// // //                  from the query string. Without this it opened on its OWN
// // //                  defaults, so ADD from a list showing one branch could land the
// // //                  operator on another - and the first scan would be billed
// // //                  against the wrong one.

// // //                  Only what the list itself declares is passed on, so a screen
// // //                  that is not scoped is left alone. */
// // //               if (cfg.addHref) {
// // //                 const needs = cfg.scope || [];
// // //                 const carry = new URLSearchParams();
// // //                 if (needs.includes("business") && business) carry.set("business", business);
// // //                 if (needs.includes("location") && location) carry.set("location", location);
// // //                 if (needs.includes("finYear") && finYear) carry.set("finYear", finYear);
// // //                 const qs = carry.toString();
// // //                 const url = cfg.addHref + (qs ? (cfg.addHref.includes("?") ? "&" : "?") + qs : "");
// // //                 /* cfg.addNewTab opens the add screen in a new browser tab and
// // //                    leaves the list where it is - POS opens the till this way */
// // //                 if (cfg.addNewTab) { window.open(url, "_blank", "noopener"); return undefined; }
// // //                 return router.push(url);
// // //               }
// // //               return router.push(base + "/add");
// // //             }}
// // //             showAdd={cfg.showAdd !== false}
// // //             addDisabled={!mayCreate}
// // //             addDisabledReason="You do not have Create permission for this screen."
// // //             showCsv={cfg.showCsv !== false}
// // //             exporting={exporting}
// // //             onExportCsv={() => runExport("csv")}
// // //             onExportExcel={() => runExport("excel")}
// // //             onExportPdf={() => runExport("pdf")}
// // //           />
 
// // //           {exporting && (
// // //             <div className="mt-2 text-[12.5px] text-inkmuted">
// // //               Collecting every row the filter matches for the download...
// // //             </div>
// // //           )}

// // //           <div className="mt-3 overflow-x-auto">
// // //             <table className="dt">
// // //               <thead>
// // //                 <tr>
// // //                   {actionPos === "left" && <th>Action</th>}
// // //                   {cfg.serialNumber && <th>#</th>}
// // //                   {visible.map((c, i) => (
// // //                     <th key={c.t + i}>{c.t}</th>
// // //                   ))}
// // //                   {actionPos === "right" && <th>Action</th>}
// // //                 </tr>
// // //               </thead>
// // //               <tbody>
// // //                 {(loading || scopePending) && (
// // //                   <tr>
// // //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// // //                       <span className="spin" />
// // //                     </td>
// // //                   </tr>
// // //                 )}
// // //                 {!loading && !scopePending && error && (
// // //                   <tr>
// // //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty text-danger">
// // //                       {error}{" "}
// // //                       <button type="button" className="underline" onClick={load}>
// // //                         Retry
// // //                       </button>
// // //                     </td>
// // //                   </tr>
// // //                 )}
// // //                 {!loading && !scopePending && !error && noBusiness && (
// // //                   <tr>
// // //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// // //                       Select a business to view this list.
// // //                     </td>
// // //                   </tr>
// // //                 )}
// // //                 {!loading && !scopePending && !error && !noBusiness && !searched && (
// // //                   <tr>
// // //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// // //                       Use the filter above to search.
// // //                     </td>
// // //                   </tr>
// // //                 )}
// // //                 {!loading && !scopePending && !error && !noBusiness && searched && state.rows.length === 0 && (
// // //                   <tr>
// // //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// // //                       No Data..
// // //                     </td>
// // //                   </tr>
// // //                 )}
// // //                 {/* rows are kept on screen through an error - a failed refresh
// // //                     should not wipe the list the operator was looking at */}
// // //                 {!loading && !scopePending &&
// // //                   state.rows.map((row, rowIndex) => {
// // //                     const actions = (
// // //                       <td>
// // //                         {actionVariant === "dropdown" ? (
// // //                           <ActionMenu
// // //                             items={rowActions(row)}
// // //                             emptyReason="You do not have permission for any action on this screen."
// // //                             open={menuFor === row._id}
// // //                             onToggle={() =>
// // //                               setMenuFor((m) =>
// // //                                 m === row._id ? null : row._id,
// // //                               )
// // //                             }
// // //                             onGo={(href) => {
// // //                               setMenuFor(null);
// // //                               router.push(href);
// // //                             }}
// // //                             onAction={(action, item) => {
// // //                               setMenuFor(null);
// // //                               if (action === 'delete') {
// // //                                 remove(item.rowId);
// // //                               }
// // //                             }}
// // //                           />
// // //                         ) : actionVariant === "buttons" ? (
// // //                           /* The same entries the dropdown would list, laid out
// // //                              in a row. Used where the actions go to different
// // //                              places - POS has view, payments and print - which
// // //                              the icons variant below cannot express, because it
// // //                              builds every destination as base + /:id. */
// // //                           <span className="inline-flex flex-nowrap items-center gap-1 whitespace-nowrap">
// // //                             {rowActions(row).length === 0 ? (
// // //                               <span className="text-[11px] text-inkmuted">No actions</span>
// // //                             ) : rowActions(row).map((m) => (
// // //                               <button
// // //                                 key={m.label}
// // //                                 type="button"
// // //                                 /* flex-nowrap above and whitespace-nowrap here
// // //                                    keep the set on ONE line - they were wrapping
// // //                                    onto a second row and pushing every other
// // //                                    column narrow enough to wrap in turn. */
// // //                                 /* ICON ONLY. The label moves to title and
// // //                                    aria-label, so the button still says what it
// // //                                    is to a tooltip and to a screen reader while
// // //                                    the column gives its width back to the data.
// // //                                    Square and 32px tall - big enough to hit
// // //                                    accurately at a counter. */
// // //                                 className={'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded '
// // //                                   + (m.tone
// // //                                     || (m.action === 'delete' ? ACTION_TONE.trash : '')
// // //                                     || ACTION_TONE[m.icon]
// // //                                     || 'bg-brand text-white')}
// // //                                 title={m.label}
// // //                                 aria-label={m.label}
// // //                                 onClick={() => {
// // //                                   if (m.action === 'delete') { remove(m.rowId); return; }
// // //                                   /* `onClick` lets a screen handle the action
// // //                                      itself - POS opens View in a popup */
// // //                                   if (m.onClick) { m.onClick(m.row); return; }
// // //                                   if (m.href) router.push(m.href);
// // //                                 }}
// // //                               >
// // //                                 <Icon name={m.icon || 'eye'} size={15} />
// // //                               </button>
// // //                             ))}
// // //                           </span>
// // //                         ) : (
// // //                           <span className="inline-flex items-center gap-1.5">
// // //                             {(
// // //                               /* actionIcons may be a plain array, or a
// // //                                  function of the row when a particular record
// // //                                  shouldn't be offered every action - Business
// // //                                  Masters drops "delete" on the main branch, so
// // //                                  the button isn't shown for something the API
// // //                                  would refuse anyway. */
// // //                               typeof cfg.actionIcons === "function"
// // //                                 ? cfg.actionIcons(row) || []
// // //                                 : cfg.actionIcons || ["view", "edit", "delete"]
// // //                             ).map((a) => {
// // //                               if (a === "view")
// // //                                 return (
// // //                                   <button
// // //                                     key={a}
// // //                                     className="act-btn bg-[#2b7fd4]"
// // //                                     title="View"
// // //                                     onClick={() => (cfg.viewModal || cfg.viewModalRender) ? setViewRow(row) : router.push(base + "/" + row._id)}
// // //                                   >
// // //                                     <Icon name="eye" size={12} />
// // //                                   </button>
// // //                                 );
// // //                               if (a === "edit")
// // //                                 return (
// // //                                   <button
// // //                                     key={a}
// // //                                     className="act-btn bg-warnyellow"
// // //                                     title="Edit"
// // //                                     onClick={() =>
// // //                                       router.push(base + "/" + row._id)
// // //                                     }
// // //                                   >
// // //                                     <Icon name="pencil" size={12} />
// // //                                   </button>
// // //                                 );
// // //                               if (a === "print")
// // //                                 return (
// // //                                   <button
// // //                                     key={a}
// // //                                     className="act-btn bg-[#2b7fd4]"
// // //                                     title="Print"
// // //                                     /* window.print() here prints the LIST,
// // //                                        which globals.css blanks at print time
// // //                                        (only .print-doc is visible). A screen
// // //                                        that has a real print page names it in
// // //                                        cfg.printHref; the old behaviour stays
// // //                                        for any list that does not. */
// // //                                     onClick={() => (cfg.printHref
// // //                                       ? router.push(cfg.printHref(row))
// // //                                       : window.print())}
// // //                                   >
// // //                                     <Icon name="file" size={12} />
// // //                                   </button>
// // //                                 );
// // //                               return (
// // //                                 <button
// // //                                   key={a}
// // //                                   className="act-btn bg-danger"
// // //                                   title="Delete"
// // //                                   onClick={() => remove(row._id)}
// // //                                 >
// // //                                   <Icon name="trash" size={12} />
// // //                                 </button>
// // //                               );
// // //                             })}
// // //                             {cfg.actionExtraButton && (
// // //                               <button
// // //                                 className="btn h-6 px-2 text-[11px]"
// // //                                 onClick={() => window.print()}
// // //                               >
// // //                                 <Icon name="file" size={11} />{" "}
// // //                                 {cfg.actionExtraButton}
// // //                               </button>
// // //                             )}
// // //                           </span>
// // //                         )}
// // //                       </td>
// // //                     );
// // //                     return (
// // //                       <tr key={row._id}>
// // //                         {actionPos === "left" && actions}
// // //                         {cfg.serialNumber && <td>{(page - 1) * PER_PAGE + rowIndex + 1}</td>}
// // //                         {visible.map((c, i) => (
// // //                           <td key={c.t + i}>{cellValue(row, c)}</td>
// // //                         ))}
// // //                         {actionPos === "right" && actions}
// // //                       </tr>
// // //                     );
// // //                   })}
// // //               </tbody>
// // //             </table>
// // //           </div>
 
// // //           <div className="flex items-center pt-3 text-[13px] text-cell">
// // //             <span>
// // //               Page <b className="text-brand-link">{state.page}</b> of{" "}
// // //               {state.pages}
// // //             </span>
// // //             <span className="flex-1" />
// // //             <span className="flex gap-2">
// // //               {/* arrows rather than "Previous" / "Next" text; the words stay
// // //                   as the tooltip and the screen-reader label */}
// // //               <button
// // //                 className="btn !px-2.5"
// // //                 title="Previous"
// // //                 aria-label="Previous page"
// // //                 disabled={state.page <= 1}
// // //                 onClick={() => setPage((p) => p - 1)}
// // //               >
// // //                 <Icon name="chevL" size={16} />
// // //               </button>
// // //               <button
// // //                 className="btn !px-2.5"
// // //                 title="Next"
// // //                 aria-label="Next page"
// // //                 disabled={state.page >= state.pages}
// // //                 onClick={() => setPage((p) => p + 1)}
// // //               >
// // //                 <Icon name="chevR" size={16} />
// // //               </button>
// // //             </span>
// // //           </div>
// // //         </div>
// // //       </div>
// // //       {/* A SCREEN'S OWN VIEW POPUP. cfg.viewModal above is the Goods Received
// // //           Return preview and is written around that document's own fields -
// // //           vendor, GRT number - so it cannot show anything else. Rather than
// // //           teach it a second shape, a screen can hand over a renderer and draw
// // //           the panel itself; Stock Adjustments does.

// // //           Only the backdrop is shared. Clicking it closes, and a click inside
// // //           is stopped so the panel does not close under the operator's own
// // //           hands. Lists that set neither keep routing to their [id] page. */}
// // //       {viewRow && cfg.viewModalRender && (
// // //         <div
// // //           className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
// // //           onMouseDown={() => setViewRow(null)}
// // //         >
// // //           <div className="my-4 w-full max-w-6xl" onMouseDown={(e) => e.stopPropagation()}>
// // //             {cfg.viewModalRender(viewRow, state.labels, () => setViewRow(null))}
// // //           </div>
// // //         </div>
// // //       )}

// // //       {viewRow && cfg.viewModal && (
// // //         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={() => setViewRow(null)}>
// // //           <div className="max-h-[90vh] w-full max-w-6xl overflow-auto rounded-lg bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
// // //             <div className="flex items-center border-b border-line px-5 py-3"><span className="card-title">Preview {cfg.title}</span><span className="flex-1" /><button type="button" className="btn btn-primary mr-2" onClick={() => window.print()}>Download / Print</button><button type="button" className="btn" onClick={() => setViewRow(null)}>Close</button></div>
// // //             <div className="grid grid-cols-1 gap-2 border-b border-line p-5 text-sm md:grid-cols-4"><div><b>Vendor:</b> {state.labels[String(viewRow.supplierId)] || viewRow.supplierName || '-'}</div><div><b>GRT No:</b> {viewRow.grtNo || '-'}</div><div><b>GRT Date:</b> {fmt('date', viewRow.grtDate)}</div><div><b>Total Qty:</b> {viewRow.qty || 0}</div>{['oldStock', 'vendorGstNo', 'grcNumber', 'vendorDocNo', 'vendorDocDate', 'purchaseGroupId', 'occasion', 'purchaseTermId', 'agentId', 'logisticId'].map((key) => <div key={key}><b>{key}:</b> {key.endsWith('Date') ? fmt('date', viewRow[key]) : key.endsWith('Id') ? (state.labels[String(viewRow[key])] || viewRow[key] || '-') : (viewRow[key] || '-')}</div>)}</div>
// // //             <div className="overflow-x-auto p-5"><table className="dt min-w-[1450px]"><thead><tr><th>SL.No</th><th>Barcode</th><th>Item Code</th><th>Item Name</th><th>HSN</th><th>Pur Rate</th><th>Final NET</th><th>Retail Price</th><th>Qty</th><th>GST %</th><th>Before GST</th><th>IGST Amount</th><th>CGST Amount</th><th>SGST Amount</th><th>Net Amount</th></tr></thead><tbody>{(() => { const items = Array.isArray(viewRow.items) ? viewRow.items : []; const totals = { qty: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0, net: 0 }; const rows = items.map((item, index) => { const qty = Number(item.qty) || 0; const finalNet = Number(item.finalNet || item.purRate) || 0; const taxable = finalNet * qty; const gstAmount = taxable * ((Number(item.gst) || 0) / 100); const amounts = { qty, taxable, igst: 0, cgst: gstAmount / 2, sgst: gstAmount / 2, net: taxable + gstAmount }; Object.keys(totals).forEach((key) => { totals[key] += amounts[key]; }); return <tr key={item._id || index}><td>{index + 1}</td><td>{item.barcodeGenerated || item.barcodeNo || '-'}</td><td>{item.itemCode || '-'}</td><td>{item.supplierDescription || item.itemName || item.printDescription || '-'}</td><td>{item.hsn || '-'}</td><td>{item.purRate || '-'}</td><td>{item.finalNet || '-'}</td><td>{item.retailPrice || item.offerPrice || '-'}</td><td>{qty.toFixed(2)}</td><td>{item.gst || 0}%</td><td>{taxable.toFixed(2)}</td><td>{amounts.igst.toFixed(2)}</td><td>{amounts.cgst.toFixed(2)}</td><td>{amounts.sgst.toFixed(2)}</td><td>{amounts.net.toFixed(2)}</td></tr>; }); if (!items.length) return <tr><td colSpan={15} className="dt-empty">No items selected.</td></tr>; return <>{rows}<tr className="font-semibold"><td colSpan={8}>Total</td><td>{totals.qty.toFixed(2)}</td><td>-</td><td>{totals.taxable.toFixed(2)}</td><td>{totals.igst.toFixed(2)}</td><td>{totals.cgst.toFixed(2)}</td><td>{totals.sgst.toFixed(2)}</td><td>{totals.net.toFixed(2)}</td></tr></>; })()}</tbody></table></div>
// // //           </div>
// // //         </div>
// // //       )}
// // //     </>
// // //   );
// // // }




































// // //////////////////









// // "use client";
// // import { useCallback, useEffect, useRef, useState } from "react";
// // import { useRouter } from "next/navigation";
// // import Icon from "./Icon";
// // import Toolbar from "./Toolbar";
// // import ModalForm from "./ModalForm";
// // import FilterPanel, { filterDefaults } from "./FilterPanel";
// // import { useScope } from "./ScopeContext";
// // import NumberedPager, { SortHeader } from "./NumberedPager";
// // import Modal from "./Modal";
// // import ConfirmDialog from "./ConfirmDialog";
// // import { fmt, toCsv, toXlsHtml, download, printTable } from "@/lib/format";
 
// // /* ==========================================================================
// //    Generic list card.
 
// //    The page passes its own cfg - columns, endpoint, base path. There is no
// //    registry lookup here any more; `cfg.endpoint` points at that resource's
// //    own REST route (/api/business, /api/ledger, ...).
 
// //    ========================================================================== */
 
// // /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
// //    GRC Print here; other lists fall back to a single Edit entry.
 
// //    The menu is positioned FIXED, anchored to the button, rather than absolute
// //    inside the row. The table sits in a `.overflow-x-auto` wrapper, and that
// //    clips absolutely-positioned children - so on any list wide enough to
// //    scroll, the Action column ends up at the edge and its menu was being cut
// //    off entirely. Fixed positioning escapes the clip; the rect is measured on
// //    open, and the menu flips to the left of the button when it would otherwise
// //    run off the right of the window. */
// // function ActionMenu({ items, open, onToggle, onGo, onAction, emptyReason = '' }) {
// //   /* Every entry can be filtered out by permissions, and a menu with nothing
// //      in it opened as a thin empty strip under the button - which reads as a
// //      broken dropdown rather than "you may not do anything here". Disable the
// //      button instead and say why on hover. */
// //   const empty = !items || items.length === 0;
// //   const btnRef = useRef(null);
// //   const [pos, setPos] = useState(null);
 
// //   useEffect(() => {
// //     if (!open || !btnRef.current) { setPos(null); return; }
// //     const r = btnRef.current.getBoundingClientRect();
// //     const WIDTH = 190;
// //     setPos({
// //       top: r.bottom + 2,
// //       left: Math.min(r.left, window.innerWidth - WIDTH - 12),
// //     });
// //   }, [open]);
 
// //   return (
// //     <span
// //       className="relative inline-block"
// //       onClick={(e) => e.stopPropagation()}
// //     >
// //       <button
// //         ref={btnRef}
// //         type="button"
// //         className={"h-[26px] rounded border-0 bg-brand px-2.5 text-xs text-white "
// //           + (empty ? "cursor-not-allowed opacity-50" : "cursor-pointer")}
// //         onClick={empty ? undefined : onToggle}
// //         disabled={empty}
// //         title={empty ? emptyReason : undefined}
// //       >
// //         Action &#9662;
// //       </button>
 
// //       {open && pos && !empty && (
// //         <span
// //           className="fixed z-50 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop"
// //           style={{ top: pos.top, left: pos.left }}
// //         >
// //           {items.map((m, i) => (
// //             <button
// //               key={m.label}
// //               type="button"
// //               onClick={() => {
// //                 if (m.action) {
// //                   onAction(m.action, m);
// //                 } else {
// //                   onGo(m.href);
// //                 }
// //               }}
// //               className={
// //                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
// //                 (i > 0 ? "border-t border-line" : "")
// //               }
// //             >
// //               <Icon name={m.icon} size={14} />
// //               {m.label}
// //             </button>
// //           ))}
// //         </span>
// //       )}
// //     </span>
// //   );
// // }
 
// // /* `reloadKey` lets the screen hosting the list ask it to re-fetch - bump the
// //    number after something outside the list (a popup) changed its rows. The
// //    filters, page and search are kept. */
// // export default function ListView({ cfg, slug, reloadKey = 0 }) {
// //   const router = useRouter();
// //   const { business, location, finYear, businessReady, locationReady, can } = useScope();

// //   /* Which screen this list IS, for permission purposes. basePath + slugPath
// //      is already the sidebar href the permission matrix is keyed by
// //      ('/admin/contact/' + 'customer'), so nothing has to be declared twice;
// //      cfg.screen overrides it for a list that lives somewhere else.

// //      HIDING ONLY. The routes check every request for themselves - see
// //      lib/screenPermission.js. can() answers true whenever it does not
// //      positively know otherwise, so an ungoverned role, or a screen nobody has
// //      wired, keeps every control exactly as it was. */
// //   const screenKey = cfg.screen || ((cfg.basePath || '') + (cfg.slugPath || ''));
// //   const mayCreate = can(screenKey, 'create');
// //   const mayUpdate = can(screenKey, 'update');
// //   const mayDelete = can(screenKey, 'delete');
// //   const [state, setState] = useState({
// //     rows: [],
// //     labels: {},
// //     page: 1,
// //     pages: 1,
// //     total: 0,
// //   });
// //   const [search, setSearch] = useState("");
// //   const [hidden, setHidden] = useState([]);
// //   const [loading, setLoading] = useState(true);
// //   const [error, setError] = useState(null);
// //   const [page, setPage] = useState(1);
// //   /* cfg.pager === "numbered" (17-10-2026): a Rows-per-page select and a
// //      numbered pager; cfg.sortable lists the column keys whose header sorts
// //      the list on the server (true = every column; a column may name its own
// //      sort key with `sortKey`). Both opt-in - a screen without them sends and
// //      renders exactly what it always did. perPage stays null until the
// //      operator picks one, so the endpoint's own default page size is kept. */
// //   const numberedPager = cfg.pager === "numbered";
// //   const [perPage, setPerPage] = useState(null);
// //   const [sort, setSort] = useState({ key: null, dir: null });
// //   const [modal, setModal] = useState(false);
// //   const [editRow, setEditRow] = useState(null);
// //   /* seeded from the filter specs' `def` values, so a screen whose dates
// //      default to today loads today's rows and cards straight away - the same
// //      values FilterPanel opens its boxes with */
// //   const [filters, setFilters] = useState(() => filterDefaults(cfg.filters));
// //   const [menuFor, setMenuFor] = useState(null);
// //   const [viewRow, setViewRow] = useState(null);
// //   /* The row whose full record is on show, for the screens that have no
// //      viewModal of their own. */
// //   const [detailRow, setDetailRow] = useState(null);
// //   /* The pending delete: the row itself, so the dialog can name what is
// //      about to go, plus the in-flight and failed states - the request is
// //      fired from the dialog and the dialog is where it reports back. */
// //   const [pendingDelete, setPendingDelete] = useState(null);
// //   const [deleting, setDeleting] = useState(false);
// //   const [deleteError, setDeleteError] = useState("");

// //   // Default items per page - matches API default
// //   const PER_PAGE = 10;
 
// //   /* close the open Action menu on any outside click */
// //   useEffect(() => {
// //     if (!menuFor) return;
// //     const close = () => setMenuFor(null);
// //     document.addEventListener("click", close);
// //     return () => document.removeEventListener("click", close);
// //   }, [menuFor]);
 
// //   const columns = cfg.columns || [];
// //   const actionPos = cfg.actionPosition || "right";
// //   const actionVariant = cfg.actionVariant || "icons";

// //   /* Colour for an action button, taken from the icon the cfg already names -
// //      so a list says what an action IS and gets the colour that goes with it,
// //      rather than declaring the same thing twice. `tone` on the entry overrides
// //      it for anything unusual. */
// //   const ACTION_TONE = {
// //     eye: "bg-[#2b7fd4] text-white",
// //     ledger: "bg-okgreen text-white",
// //     printer: "bg-[#495464] text-white",
// //     file: "bg-[#495464] text-white",
// //     pencil: "bg-warnyellow text-ink",
// //     trash: "bg-danger text-white",
// //     share: "bg-[#2b7fd4] text-white",
// //     upload: "bg-[#6b7280] text-white",
// //   };

// //   /* The row's action entries, already filtered by permission and with their
// //      hrefs resolved. Shared by the dropdown and the buttons variant so the two
// //      can never offer different things.

// //      An entry is dropped when the role may not do it. `action: 'delete'` says
// //      so by itself; anything else declares `need` in the cfg, because a link's
// //      label is not something to guess a permission from. */
// //   const rowActions = (row) => (
// //     cfg.actionMenu || [
// //       { label: "Edit", icon: "pencil", to: (r) => base + "/" + r._id, need: "update" },
// //     ]
// //   )
// //     .filter((m) => {
// //       if (m.action === 'delete') return mayDelete;
// //       if (m.need === 'update') return mayUpdate;
// //       if (m.need === 'create') return mayCreate;
// //       if (m.need === 'delete') return mayDelete;
// //       return true;
// //     })
// //     .map((m) => ({ ...m, href: m.to ? m.to(row) : undefined, rowId: row._id, row }));
 
// //   const slugPath = cfg.slugPath || slug;
// //   const base = (cfg.basePath || "/admin/setting/") + slugPath;
 
// //   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;
 
// //   /* ------------------------------------------------------------------
// //      Scope gate.

// //      Every business-scoped screen declares `scope: ["business", ...]` in its
// //      cfg, and SingleFormView / MappingView have always honoured it - ListView
// //      never did. The selectors are empty on the first render and only fill in
// //      once /api/options answers, so the list fired immediately with
// //      `business=&location=`. The API reads an empty business as "no business
// //      filter" and replies with every tenant's rows; a moment later the properly
// //      scoped request came back and replaced them. That is what made the Agents
// //      table paint rows and then drop to "No Data.." about a second later - the
// //      first response was never this business's data to begin with.

// //      So: wait until the selectors have actually resolved. The request carries
// //      business AND location whatever a screen declares in cfg.scope, and the
// //      provider fills location in a beat after business, so both have to be
// //      settled or the list simply fires twice - the second one being the flash
// //      all over again on any endpoint that filters by location. finYear is
// //      synchronous (it starts on FIN_YEARS[0]) and needs no gate.
// //      ------------------------------------------------------------------ */
// //   const needs = cfg.scope || [];
// //   const scoped = needs.includes("business") || needs.includes("location");
// //   const scopePending = scoped && (!businessReady || !locationReady);
// //   /* Resolved, but this deployment has no business at all - querying now would
// //      be the unscoped query all over again, so don't. */
// //   const noBusiness = needs.includes("business") && !scopePending && !business && !cfg.allowAllBusinesses;

// //   /* Only the newest request may write state. Two are still legitimately in
// //      flight at once (typing in Search, paging), and without this the slower of
// //      the two can land last and overwrite the newer answer. */
// //   const reqRef = useRef(0);

// //   const load = useCallback(async () => {
// //     /* Hold the spinner - deliberately NOT an empty table, which would read as
// //        "no records" for as long as the scope takes to arrive. */
// //     if (scopePending) return;
// //     if (noBusiness) {
// //       reqRef.current += 1;
// //       setError(null);
// //       setState({ rows: [], labels: {}, page: 1, pages: 1, total: 0, summary: null });
// //       setLoading(false);
// //       return;
// //     }
// //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// //       setLoading(false);
// //       return;
// //     }
// //     setLoading(true);
// //     const seq = ++reqRef.current;

// //     const qs = new URLSearchParams({
// //       page: String(page),
// //       search,
// //       business: business || "",
// //       location: location || "",
// //       finYear: finYear || "",
// //     });
// //     Object.entries(filters).forEach(([k, v]) => {
// //       if (v) qs.set(k, v);
// //     });
// //     if (numberedPager && perPage) qs.set("perPage", String(perPage));
// //     if (sort.key && sort.dir) {
// //       qs.set("sortBy", sort.key);
// //       qs.set("sortDir", sort.dir);
// //     }
 
// //     /* cfg.fixedQuery pins query parameters the SCREEN owns rather than the
// //        operator - the Incoming Transfers list is the same endpoint as Stock
// //        Transfers with box=in. Applied after the filters so a screen's own
// //        scope cannot be cleared by a filter of the same name. */
// //     Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
// //       if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
// //     });
 
// //     const url = cfg.endpoint + "?" + qs;
 
// //     try {
// //       const r = await fetch(url, { cache: "no-store" });
// //       const d = await r.json().catch(() => ({}));

// //       /* A newer request has already been sent - this answer is stale and must
// //          not be allowed to write over it. */
// //       if (seq !== reqRef.current) return;

// //       /* 401 / 403 / 500 is not "no records". Emptying the table on a failed
// //          request is what turns a session or server problem into a silent,
// //          wrong-looking empty list, so keep what is on screen and say so. */
// //       if (!r.ok) {
// //         setError(d.error || `Could not load ${cfg.title || "records"} (${r.status}).`);
// //         return;
// //       }
// //       setError(null);
// //       setState({
// //         rows: d.rows || [],
// //         labels: d.labels || {},
// //         page: d.page || 1,
// //         pages: d.pages || 1,
// //         total: d.total || 0,
// //         /* figures for cfg.summaryCards, computed server-side over the whole
// //            filtered set - see the endpoint. Absent on endpoints that do not
// //            send one, which is why the cards render only when both exist. */
// //         summary: d.summary || null,
// //         perPage: Number(d.perPage) || null,
// //       });
// //     } catch (e) {
// //       if (seq === reqRef.current) setError("Network error - could not reach the server.");
// //     } finally {
// //       if (seq === reqRef.current) setLoading(false);
// //     }
// //   }, [
// //     cfg.endpoint,
// //     cfg.title,
// //     slugPath,
// //     page,
// //     search,
// //     business,
// //     location,
// //     finYear,
// //     filters,
// //     cfg.searchOnly,
// //     cfg.fixedQuery,
// //     scopePending,
// //     noBusiness,
// //     numberedPager,
// //     perPage,
// //     sort,
// //   ]);
 
// //   useEffect(() => {
// //     load();
// //   }, [load]);
// //   /* skipped on mount - the effect above already loads once */
// //   useEffect(() => {
// //     if (reloadKey) load();
// //     // eslint-disable-next-line react-hooks/exhaustive-deps
// //   }, [reloadKey]);
// //   useEffect(() => {
// //     setPage(1);
// //   }, [slugPath, search, business, location, finYear]);
 
// //   const visible = columns.filter((c) => !hidden.includes(c.t));

// //   /* A human name for a row, for the delete confirmation. The first column
// //      is what the table leads with, so it is what the operator recognises.
// //      Only plain text is used - a column that renders JSX has nothing that
// //      would read sensibly in a sentence. */
// //   const rowLabel = (row) => {
// //     const col = columns[0];
// //     const raw = col ? (col.value ? col.value(row) : row[col.k]) : null;
// //     const text = raw ?? row.name ?? row.title ?? row.code ?? "";
// //     return typeof text === "string" || typeof text === "number" ? String(text) : "";
// //   };

// //   /* A camelCase key as a heading - "vendorDocNo" -> "Vendor Doc No" - for
// //      the record fields that no column declares a label for. */
// //   const humanKey = (k) =>
// //     String(k)
// //       .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
// //       .replace(/[_-]+/g, " ")
// //       .replace(/^./, (c) => c.toUpperCase())
// //       .trim();

// //   /* A value no column formats. Objects and arrays are summarised rather
// //      than dumped - a preview is for reading, and an embedded line table
// //      printed as JSON is not readable. An id that the list already resolved
// //      shows its name instead. */
// //   const rawValue = (v) => {
// //     if (v === null || v === undefined || v === "") return null;
// //     if (typeof v === "boolean") return v ? "Yes" : "No";
// //     if (Array.isArray(v)) return v.length ? v.length + " item" + (v.length === 1 ? "" : "s") : null;
// //     if (typeof v === "object") return null;
// //     const s = String(v);
// //     if (/^[0-9a-f]{24}$/i.test(s)) return state.labels[s] || s;
// //     if (/^d{4}-d{2}-d{2}T/.test(s)) return fmt("date", s);
// //     return s;
// //   };

// //   /* Fields on the record that no column covers. Mongo bookkeeping is left
// //      out; everything the operator could act on is kept. */
// //   const SKIP_KEYS = new Set(["_id", "__v", "id"]);
// //   const extraFields = (row) => {
// //     const covered = new Set((columns || []).map((c) => c.k).filter(Boolean));
// //     return Object.keys(row || {})
// //       .filter((k) => !covered.has(k) && !SKIP_KEYS.has(k))
// //       .map((k) => [k, rawValue(row[k])])
// //       .filter(([, v]) => v !== null);
// //   };
 
// //   const cellValue = (row, col) => {
// //     /* col.value lets a column derive its text from the whole row rather than
// //        one key - e.g. showing a boolean status as Active / Inactive */
// //     const raw = col.value ? col.value(row) : row[col.k];
// //     let content;
 
// //     /* col.render draws the cell itself, from the whole row. For a cell that
// //        is more than a formatted value - the POS list stacks the amount over
// //        the method it was paid by - where a format string has nowhere to put
// //        the second line.

// //        Checked FIRST, so a column can keep its `f` for the exports below while
// //        the screen shows something richer: exportRows does not call this, and a
// //        downloaded sheet stays plain text. Only a column that asks for one is
// //        affected; every other list is untouched. */
// //     if (col.render) {
// //       content = col.render(row);
// //     } else if (col.f === "activeText" || col.f === "yesno") {
// //       /* A status column reads as a state, not as a word in a cell. Only the
// //          SCREEN changes: exportRows calls fmt directly, so the same column
// //          still goes into a CSV or a sheet as plain text.

// //          The off state is grey rather than red - an inactive record is a
// //          setting someone chose, not a fault to flag. */
// //       const v = fmt(col.f, raw);
// //       const on = /^(active|yes|true)$/i.test(String(v).trim());
// //       content = v ? (
// //         <span className={"pill " + (on ? "pill-green" : "pill-grey")}>{v}</span>
// //       ) : (
// //         ""
// //       );
// //     } else if (col.f === "pill") {
// //       const v = String(raw || "");
// //       content = v ? (
// //         <span
// //           className={
// //             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
// //           }
// //         >
// //           {v}
// //         </span>
// //       ) : (
// //         ""
// //       );
// //     } else if (col.f === "badges") {
// //       /* an array rendered as pills - Freight Mode on the Transporter list.
// //          col.tone(value) picks the colour; default grey. */
// //       const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
// //       content = list.length ? (
// //         <span className="inline-flex flex-wrap gap-1">
// //           {list.map((v) => (
// //             <span key={v} className={"pill pill-" + (col.tone ? col.tone(v) : "blue")}>
// //               {v}
// //             </span>
// //           ))}
// //         </span>
// //       ) : (
// //         ""
// //       );

      
// //     } else if (col.f === "dash") {
// //       } else if (col.f === "image") {
// //       content = raw ? (
// //         <img
// //           src={raw}
// //           alt=""
// //           className="h-10 w-10 rounded object-cover border border-line"
// //           onError={(e) => { e.currentTarget.style.display = "none"; }}
// //         />
// //       ) : (
// //         <span className="text-cell">—</span>
// //       );
// //     } else {
      
// //       content = fmt(col.f, raw, state.labels);
// //     }
  
    

    
 
// //     /* Optional inline label after the value - `badge` is a function on the
// //        column that receives the whole row, so it can key off any field, not
// //        just this column's. Business Masters uses it to mark the main branch.
// //        Returns null for rows that shouldn't carry one. */
// //     const badge = col.badge ? col.badge(row) : null;
// //     if (!badge) return content;
 
// //     return (
// //       <span className="inline-flex flex-wrap items-center gap-2">
// //         {content}
// //         {badge.tone === "verified" ? (
// //           <svg
// //             width="18"
// //             height="18"
// //             viewBox="0 0 100 100"
// //             title="Verified"
// //             style={{ display: "inline-block", flexShrink: 0, verticalAlign: "middle" }}
// //           >
// //             <path
// //               fill="#42A5F5"
// //               d="M50 2 L62 12 L78 5 L84 21 L99 25 L92 40 L99 55 L84 63 L85 80 L68 79 L60 95 L50 87 L35 95 L28 80 L12 81 L13 64 L2 55 L9 40 L2 25 L18 20 L23 5 L39 12 Z"
// //             />
// //             <path
// //               d="M27 50 L42 65 L73 32"
// //               fill="none"
// //               stroke="#FFFFFF"
// //               strokeWidth="11"
// //               strokeLinecap="square"
// //               strokeLinejoin="miter"
// //             />
// //           </svg>
// //         ) : (
// //           <span
// //             className={
// //               "pill " + (badge.tone === "green" ? "pill-green" : "pill-grey")
// //             }
// //           >
// //             {badge.label}
// //           </span>
// //         )}
// //       </span>
// //     );
// //   };
 
// //   /* Takes the rows rather than reading state.rows, so the same formatting
// //      serves the page on screen and the whole filtered set fetched below.
// //      `labels` comes with the rows for the same reason: a `ref` column on page
// //      seven cannot be resolved from the labels page one happened to bring. */
// //   const exportRowsFrom = (rows, labels) =>
// //     rows.map((r) =>
// //       visible.map((c) => {
// //         const v = c.value ? c.value(r) : r[c.k];
// //         if (c.f === "pill") return String(v || "");
// //         if (c.f === "dash") return v ? String(v) : "";
// //         if (c.f === "image") return v ? String(v) : "";
// //         if (c.f === "badges") return Array.isArray(v) ? v.join(", ") : String(v ?? "");
// //         return fmt(c.f, v, labels);
// //       }),
// //     );
// //   const exportHeaders = () => visible.map((c) => c.t);

// //   /* Which columns Excel may keep as real numbers, so a sheet of amounts can
// //      still be summed. Only `amount` qualifies: everything else this app writes
// //      - a date, an invoice number with its leading zeros, a phone number - is
// //      corrupted by Excel's guessing. See toXlsHtml in lib/format.js. */
// //   const exportNumericCols = () => visible
// //     .map((c, idx) => (c.f === "amount" || c.f === "wholeAmount" ? idx : -1))
// //     .filter((idx) => idx >= 0);
// //   const fileBase = String(slugPath).replace(/\//g, "-");

// //   /* ------------------------------------------------------------------
// //      EXPORTS COVER EVERYTHING THE FILTER MATCHES, not the ten rows on
// //      screen. Downloading a CSV from page 1 of 4 and getting a quarter of the
// //      data is the kind of thing nobody notices until the figures are wrong.

// //      The rows are re-fetched rather than accumulated as the operator pages,
// //      because pages already seen may be stale and pages never visited were
// //      never held at all. Every part of the current query is reused - scope,
// //      search, the filter card, the screen's own fixedQuery - so what lands in
// //      the file is exactly what the table is showing, only all of it.
// //      ------------------------------------------------------------------ */
// //   const EXPORT_PAGE = 500;     // rows per request while collecting
// //   const EXPORT_MAX = 50000;    // refuse to build a file bigger than this
// //   const [exporting, setExporting] = useState(false);

// //   async function fetchAllRows() {
// //     /* THE SCOPE GATE APPLIES HERE TOO. An unscoped request is answered with
// //        every tenant's rows - the whole reason load() waits - and an export is
// //        the last place that should happen, because it writes them to a file. */
// //     if (scopePending || noBusiness) return { rows: [], labels: {}, truncated: false };
// //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// //       return { rows: [], labels: {}, truncated: false };
// //     }

// //     let rows = [];
// //     let labels = {};
// //     let pageNo = 1;
// //     let pages = 1;

// //     do {
// //       const qs = new URLSearchParams({
// //         page: String(pageNo),
// //         perPage: String(EXPORT_PAGE),
// //         search,
// //         business: business || "",
// //         location: location || "",
// //         finYear: finYear || "",
// //       });
// //       Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
// //       /* a sorted list exports in the order it is shown */
// //       if (sort.key && sort.dir) {
// //         qs.set("sortBy", sort.key);
// //         qs.set("sortDir", sort.dir);
// //       }
// //       Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
// //         if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
// //       });

// //       const r = await fetch(cfg.endpoint + "?" + qs, { cache: "no-store" });
// //       const d = await r.json().catch(() => ({}));
// //       if (!r.ok) throw new Error(d.error || `the server answered ${r.status}`);

// //       rows = rows.concat(d.rows || []);
// //       labels = { ...labels, ...(d.labels || {}) };
// //       /* Followed from the ANSWER, not assumed: an endpoint that caps perPage
// //          lower than we asked reports its own page count, and this still walks
// //          all of it. */
// //       pages = Number(d.pages) || 1;
// //       pageNo += 1;
// //     } while (pageNo <= pages && rows.length < EXPORT_MAX);

// //     return { rows, labels, truncated: pageNo <= pages };
// //   }

// //   async function runExport(kind) {
// //     /* One at a time. A second click while the first is still collecting
// //        would fetch the whole set twice and hand back two files. */
// //     if (exporting) return;
// //     setExporting(true);
// //     try {
// //       const { rows, labels, truncated } = await fetchAllRows();
// //       const headers = exportHeaders();
// //       const body = exportRowsFrom(rows, labels);

// //       if (kind === "csv") {
// //         download(fileBase + ".csv", toCsv(headers, body, exportNumericCols()), "text/csv");
// //       } else if (kind === "excel") {
// //         download(fileBase + ".xls", toXlsHtml(cfg.title, headers, body, exportNumericCols()), "application/vnd.ms-excel");
// //       } else {
// //         printTable(cfg.title, headers, body);
// //       }

// //       /* Said out loud rather than silently short - a truncated export that
// //          looks complete is the problem this whole change is fixing. */
// //       setError(truncated
// //         ? `Exported the first ${body.length} rows. Narrow the filter to take the rest.`
// //         : null);
// //     } catch (e) {
// //       setError(`Could not build the export - ${e.message || "the server did not answer."}`);
// //     } finally {
// //       setExporting(false);
// //     }
// //   }
 
// //   /* Opens the confirmation. The delete itself is confirmDelete, below. */
// //   function remove(idOrRow) {
// //     const row =
// //       idOrRow && typeof idOrRow === "object"
// //         ? idOrRow
// //         : (state.rows || []).find((r) => String(r._id) === String(idOrRow)) || { _id: idOrRow };
// //     setDeleteError("");
// //     setPendingDelete(row);
// //   }

// //   async function confirmDelete() {
// //     if (!pendingDelete) return;
// //     setDeleting(true);
// //     setDeleteError("");
// //     try {
// //       const r = await fetch(cfg.endpoint + "/" + pendingDelete._id, { method: "DELETE" });
// //       /* A refused delete used to look identical to a successful one - the
// //          row simply stayed. Business Masters returns 409 for the main
// //          branch. The reason now lands in the dialog, which stays up to
// //          carry it rather than handing it to a second native alert. */
// //       if (!r.ok) {
// //         const d = await r.json().catch(() => ({}));
// //         setDeleteError(d.error || "Could not delete this record.");
// //         return;
// //       }
// //       setPendingDelete(null);
// //       load();
// //     } catch (e) {
// //       setDeleteError(e.message || "Could not reach the server.");
// //     } finally {
// //       setDeleting(false);
// //     }
// //   }
 
// //   return (
// //     <>
// //       {/* Summary boxes. Driven by cfg.summaryCards - [{ k, label, f }] - and
// //           filled from the endpoint's `summary`, so the numbers cover every
// //           matching row rather than the page on screen. */}
// //       {cfg.summaryCards && state.summary && (
// //         <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
// //           {cfg.summaryCards.map((c) => (
// //             <div key={c.k} className="card flex items-center gap-4 px-4 py-3">
// //               <div className="min-w-0 flex-1">
// //                 <div className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">
// //                   {c.label}
// //                 </div>
// //                 {/* the figure wears the card's own colour, matching its icon */}
// //                 <div
// //                   className={'mt-1 text-[20px] font-bold' + (c.color ? '' : ' text-brand')}
// //                   style={c.color ? { color: c.color } : undefined}
// //                 >
// //                   {c.f === "amount"
// //                     ? Number(state.summary[c.k] || 0).toFixed(2)
// //                     : c.f === "wholeAmount"
// //                     ? Math.trunc(Number(state.summary[c.k] || 0))
// //                     : (state.summary[c.k] ?? 0)}
// //                 </div>
// //                 {/* optional breakdown under the figure - cfg.summaryCards
// //                     `breakdown` names a summary key holding [{ label, amount }] */}
// //                 {c.breakdown && c.breakdownSide !== 'right' && Array.isArray(state.summary[c.breakdown]) && (
// //                   <div className="mt-1.5 space-y-0.5 border-t border-line pt-1.5 text-[12px]">
// //                     {state.summary[c.breakdown].map((b) => (
// //                       <div key={b.label} className="flex justify-between gap-3">
// //                         <span className="text-inkmuted">{b.label}</span>
// //                         <span className="font-semibold text-ink">
// //                           {c.f === "wholeAmount"
// //                           ? Math.trunc(Number(b.amount || 0))
// //                           : c.f === "qty"
// //                           ? Math.round(Number(b.amount || 0) * 100) / 100
// //                           : Number(b.amount || 0).toFixed(2)}
// //                         </span>
// //                       </div>
// //                     ))}
// //                   </div>
// //                 )}
// //               </div>
// //               {/* `breakdownSide: 'right'` puts the breakdown BESIDE the
// //                   figure, each amount right after its label */}
// //               {c.breakdown && c.breakdownSide === 'right' && Array.isArray(state.summary[c.breakdown]) && (
// //                 <div className="grid grid-cols-[auto_auto] items-baseline gap-x-2 gap-y-0.5 border-l border-line pl-4 text-[12px]">
// //                   {state.summary[c.breakdown].map((b) => (
// //                     <div key={b.label} className="contents">
// //                       <span className="text-inkmuted">{b.label}</span>
// //                       <span className="font-semibold text-ink">
// //                         {c.f === "wholeAmount"
// //                           ? Math.trunc(Number(b.amount || 0))
// //                           : c.f === "qty"
// //                           ? Math.round(Number(b.amount || 0) * 100) / 100
// //                           : Number(b.amount || 0).toFixed(2)}
// //                       </span>
// //                     </div>
// //                   ))}
// //                 </div>
// //               )}
// //               {/* the card's mark, far right, in the figure's colour on a
// //                   tint of it */}
// //               {c.icon && (
// //                 <span
// //                   className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
// //                   style={{ backgroundColor: (c.color || '#2563a9') + '1a', color: c.color || '#2563a9' }}
// //                 >
// //                   <Icon name={c.icon} size={20} stroke={2} />
// //                 </span>
// //               )}
// //             </div>
// //           ))}
// //         </div>
// //       )}

// //       {cfg.aboveCardButton && (
// //         <button type="button" className="btn btn-primary mb-3">
// //           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
// //         </button>
// //       )}
 
// //       {cfg.filters && (
// //         <FilterPanel
// //           filters={cfg.filters}
// //           onSearch={(f) => {
// //             setPage(1);
// //             setFilters(f);
// //           }}
// //         />
// //       )}
 
// //       {/* A SECOND LIST ABOVE THIS ONE, for a screen that wants the same
// //           endpoint split into two sections - the Inter Company Delivery
// //           Challan screen shows what the receiver has not approved yet above
// //           what they have.

// //           It sits HERE, below the summary boxes and the filter card, so the
// //           screen keeps its familiar top: the boxes and the filter belong to
// //           the whole screen, and a section slotted in above them would push
// //           them into the middle of the page.

// //           A plain node, rendered only when a screen passes one, so the other
// //           55 lists that use this component are untouched. */}
// //       {cfg.beforeTable || null}

// //       {modal && (
// //         <ModalForm
// //           cfg={cfg}
// //           slug={slugPath}
// //           onClose={() => setModal(false)}
// //           onSaved={() => {
// //             setModal(false);
// //             load();
// //           }}
// //         />
// //       )}

// //       {editRow && cfg.formMode === "modal" && (
// //         <ModalForm
// //           cfg={cfg}
// //           slug={slugPath}
// //           recordId={editRow._id}
// //           onClose={() => setEditRow(null)}
// //           onSaved={() => {
// //             setEditRow(null);
// //             load();
// //           }}
// //         />
// //       )}
 
// //       <div className="card">
// //         <div className="card-head">
// //           <span className="card-title">{cfg.title}</span>
// //           <span className="flex-1" />
// //           {cfg.extraAction && (
// //             <button
// //               type="button"
// //               className="btn btn-primary"
// //               onClick={() => router.push(cfg.extraAction.href)}
// //             >
// //               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
// //               {cfg.extraAction.label}
// //             </button>
// //           )}
// //           {cfg.showRefresh !== false && (
// //             <button type="button" className="btn btn-ghost" onClick={load}>
// //               <Icon name="refresh" size={14} /> Refresh
// //             </button>
// //           )}
// //         </div>
 
// //         <div className="card-body">
// //           <Toolbar
// //             columns={columns}
// //             hidden={hidden}
// //             onToggleColumn={(t) =>
// //               setHidden((h) =>
// //                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
// //               )
// //             }
// //             search={search}
// //             onSearch={setSearch}
// //             onAdd={() => {
// //               if (cfg.formMode === "modal") return setModal(true);
// //               /* Carry the top bar's scope onto the add screen.

// //                  A full-screen screen like the POS till is outside this layout
// //                  and has its own Business / Location pickers, which it seeds
// //                  from the query string. Without this it opened on its OWN
// //                  defaults, so ADD from a list showing one branch could land the
// //                  operator on another - and the first scan would be billed
// //                  against the wrong one.

// //                  Only what the list itself declares is passed on, so a screen
// //                  that is not scoped is left alone. */
// //               if (cfg.addHref) {
// //                 const needs = cfg.scope || [];
// //                 const carry = new URLSearchParams();
// //                 if (needs.includes("business") && business) carry.set("business", business);
// //                 if (needs.includes("location") && location) carry.set("location", location);
// //                 if (needs.includes("finYear") && finYear) carry.set("finYear", finYear);
// //                 const qs = carry.toString();
// //                 const url = cfg.addHref + (qs ? (cfg.addHref.includes("?") ? "&" : "?") + qs : "");
// //                 /* cfg.addNewTab opens the add screen in a new browser tab and
// //                    leaves the list where it is - POS opens the till this way */
// //                 if (cfg.addNewTab) { window.open(url, "_blank", "noopener"); return undefined; }
// //                 return router.push(url);
// //               }
// //               return router.push(base + "/add");
// //             }}
// //             showAdd={cfg.showAdd !== false}
// //             addDisabled={!mayCreate}
// //             addDisabledReason="You do not have Create permission for this screen."
// //             showCsv={cfg.showCsv !== false}
// //             exporting={exporting}
// //             onExportCsv={() => runExport("csv")}
// //             onExportExcel={() => runExport("excel")}
// //             onExportPdf={() => runExport("pdf")}
// //           />
 
// //           {exporting && (
// //             <div className="mt-2 text-[12.5px] text-inkmuted">
// //               Collecting every row the filter matches for the download...
// //             </div>
// //           )}

// //           <div className="mt-3 overflow-x-auto">
// //             <table className="dt">
// //               <thead>
// //                 <tr>
// //                   {actionPos === "left" && <th>Action</th>}
// //                   {cfg.serialNumber && <th>#</th>}
// //                   {visible.map((c, i) => (
// //                     c.k && (cfg.sortable === true || (cfg.sortable || []).includes(c.k)) ? (
// //                       <SortHeader
// //                         key={c.t + i}
// //                         label={c.t}
// //                         sortKey={c.sortKey || c.k}
// //                         sort={sort}
// //                         style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
// //                         onSort={(next) => { setSort(next); setPage(1); }}
// //                       />
// //                     ) : (
// //                       <th
// //                         key={c.t + i}
// //                         style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
// //                       >{c.t}</th>
// //                     )
// //                   ))}
// //                   {actionPos === "right" && <th>Action</th>}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {(loading || scopePending) && (
// //                   <tr>
// //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// //                       <span className="spin" />
// //                     </td>
// //                   </tr>
// //                 )}
// //                 {!loading && !scopePending && error && (
// //                   <tr>
// //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty text-danger">
// //                       {error}{" "}
// //                       <button type="button" className="underline" onClick={load}>
// //                         Retry
// //                       </button>
// //                     </td>
// //                   </tr>
// //                 )}
// //                 {!loading && !scopePending && !error && noBusiness && (
// //                   <tr>
// //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// //                       Select a business to view this list.
// //                     </td>
// //                   </tr>
// //                 )}
// //                 {!loading && !scopePending && !error && !noBusiness && !searched && (
// //                   <tr>
// //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// //                       Use the filter above to search.
// //                     </td>
// //                   </tr>
// //                 )}
// //                 {!loading && !scopePending && !error && !noBusiness && searched && state.rows.length === 0 && (
// //                   <tr>
// //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// //                       No Data..
// //                     </td>
// //                   </tr>
// //                 )}
// //                 {/* rows are kept on screen through an error - a failed refresh
// //                     should not wipe the list the operator was looking at */}
// //                 {!loading && !scopePending &&
// //                   state.rows.map((row, rowIndex) => {
// //                     const actions = (
// //                       <td>
// //                         {actionVariant === "dropdown" ? (
// //                           <ActionMenu
// //                             items={rowActions(row)}
// //                             emptyReason="You do not have permission for any action on this screen."
// //                             open={menuFor === row._id}
// //                             onToggle={() =>
// //                               setMenuFor((m) =>
// //                                 m === row._id ? null : row._id,
// //                               )
// //                             }
// //                             onGo={(href) => {
// //                               setMenuFor(null);
// //                               router.push(href);
// //                             }}
// //                             onAction={(action, item) => {
// //                               setMenuFor(null);
// //                               if (action === 'delete') {
// //                                 remove(item.rowId);
// //                               }
// //                             }}
// //                           />
// //                         ) : actionVariant === "buttons" ? (
// //                           /* The same entries the dropdown would list, laid out
// //                              in a row. Used where the actions go to different
// //                              places - POS has view, payments and print - which
// //                              the icons variant below cannot express, because it
// //                              builds every destination as base + /:id. */
// //                           <span className="inline-flex flex-nowrap items-center gap-1 whitespace-nowrap">
// //                             {rowActions(row).length === 0 ? (
// //                               <span className="text-[11px] text-inkmuted">No actions</span>
// //                             ) : rowActions(row).map((m) => (
// //                               <button
// //                                 key={m.label}
// //                                 type="button"
// //                                 /* flex-nowrap above and whitespace-nowrap here
// //                                    keep the set on ONE line - they were wrapping
// //                                    onto a second row and pushing every other
// //                                    column narrow enough to wrap in turn. */
// //                                 /* ICON ONLY. The label moves to title and
// //                                    aria-label, so the button still says what it
// //                                    is to a tooltip and to a screen reader while
// //                                    the column gives its width back to the data.
// //                                    Square and 32px tall - big enough to hit
// //                                    accurately at a counter. */
// //                                 className={'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded '
// //                                   + (m.tone
// //                                     || (m.action === 'delete' ? ACTION_TONE.trash : '')
// //                                     || ACTION_TONE[m.icon]
// //                                     || 'bg-brand text-white')}
// //                                 title={m.label}
// //                                 aria-label={m.label}
// //                                 onClick={() => {
// //                                   if (m.action === 'delete') { remove(m.rowId); return; }
// //                                   /* `onClick` lets a screen handle the action
// //                                      itself - POS opens View in a popup */
// //                                   if (m.onClick) { m.onClick(m.row); return; }
// //                                   if (m.href) router.push(m.href);
// //                                 }}
// //                               >
// //                                 <Icon name={m.icon || 'eye'} size={15} />
// //                               </button>
// //                             ))}
// //                           </span>
// //                         ) : (
// //                           <span className="inline-flex items-center gap-1.5">
// //                             {(
// //                               /* actionIcons may be a plain array, or a
// //                                  function of the row when a particular record
// //                                  shouldn't be offered every action - Business
// //                                  Masters drops "delete" on the main branch, so
// //                                  the button isn't shown for something the API
// //                                  would refuse anyway. */
// //                               typeof cfg.actionIcons === "function"
// //                                 ? cfg.actionIcons(row) || []
// //                                 : cfg.actionIcons || ["view", "edit", "delete"]
// //                             ).map((a) => {
// //                               if (a === "view")
// //                                 return (
// //                                   <button
// //                                     key={a}
// //                                     className="act-btn act-blue"
// //                                     title="View"
// //                                     onClick={() => (cfg.viewModal || cfg.viewModalRender) ? setViewRow(row) : setDetailRow(row)}
// //                                   >
// //                                     <Icon name="eye" size={12} />
// //                                   </button>
// //                                 );
// //                               if (a === "edit")
// //                                 return (
// //                                   <button
// //                                     key={a}
// //                                     className="act-btn act-amber"
// //                                     title="Edit"
// //                                     onClick={() => {
// //                                       if (cfg.formMode === "modal") {
// //                                         setEditRow(row);
// //                                       } else {
// //                                         router.push(base + "/" + row._id);
// //                                       }
// //                                     }}
// //                                   >
// //                                     <Icon name="pencil" size={12} />
// //                                   </button>
// //                                 );
// //                               if (a === "print")
// //                                 return (
// //                                   <button
// //                                     key={a}
// //                                     className="act-btn act-blue"
// //                                     title="Print"
// //                                     /* window.print() here prints the LIST,
// //                                        which globals.css blanks at print time
// //                                        (only .print-doc is visible). A screen
// //                                        that has a real print page names it in
// //                                        cfg.printHref; the old behaviour stays
// //                                        for any list that does not. */
// //                                     onClick={() => (cfg.printHref
// //                                       ? router.push(cfg.printHref(row))
// //                                       : window.print())}
// //                                   >
// //                                     <Icon name="file" size={12} />
// //                                   </button>
// //                                 );
// //                               return (
// //                                 <button
// //                                   key={a}
// //                                   className="act-btn act-red"
// //                                   title="Delete"
// //                                   onClick={() => remove(row._id)}
// //                                 >
// //                                   <Icon name="trash" size={12} />
// //                                 </button>
// //                               );
// //                             })}
// //                             {cfg.actionExtraButton && (
// //                               <button
// //                                 className="btn h-6 px-2 text-[11px]"
// //                                 onClick={() => window.print()}
// //                               >
// //                                 <Icon name="file" size={11} />{" "}
// //                                 {cfg.actionExtraButton}
// //                               </button>
// //                             )}
// //                           </span>
// //                         )}
// //                       </td>
// //                     );
// //                     return (
// //                       <tr key={row._id}>
// //                         {actionPos === "left" && actions}
// //                         {cfg.serialNumber && <td>{(page - 1) * (numberedPager ? (perPage || state.perPage || PER_PAGE) : PER_PAGE) + rowIndex + 1}</td>}
// //                         {visible.map((c, i) => (
// //                           <td
// //                             key={c.t + i}
// //                             style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
// //                           >{cellValue(row, c)}</td>
// //                         ))}
// //                         {actionPos === "right" && actions}
// //                       </tr>
// //                     );
// //                   })}
// //               </tbody>
// //             </table>
// //           </div>
 
// //           {numberedPager ? (
// //             <NumberedPager
// //               page={state.page}
// //               pages={state.pages}
// //               total={state.total}
// //               shown={state.rows.length}
// //               perPage={perPage || state.perPage || PER_PAGE}
// //               onPage={setPage}
// //               onPerPage={(n) => { setPerPage(n); setPage(1); }}
// //             />
// //           ) : (
// //           <div className="flex items-center pt-3 text-[13px] text-cell">
// //             <span>
// //               Page <b className="text-brand-link">{state.page}</b> of{" "}
// //               {state.pages}
// //             </span>
// //             <span className="flex-1" />
// //             <span className="flex gap-2">
// //               {/* arrows rather than "Previous" / "Next" text; the words stay
// //                   as the tooltip and the screen-reader label */}
// //               <button
// //                 className="btn !px-2.5"
// //                 title="Previous"
// //                 aria-label="Previous page"
// //                 disabled={state.page <= 1}
// //                 onClick={() => setPage((p) => p - 1)}
// //               >
// //                 <Icon name="chevL" size={16} />
// //               </button>
// //               <button
// //                 className="btn !px-2.5"
// //                 title="Next"
// //                 aria-label="Next page"
// //                 disabled={state.page >= state.pages}
// //                 onClick={() => setPage((p) => p + 1)}
// //               >
// //                 <Icon name="chevR" size={16} />
// //               </button>
// //             </span>
// //           </div>
// //           )}
// //         </div>
// //       </div>
// //       {/* A SCREEN'S OWN VIEW POPUP. cfg.viewModal above is the Goods Received
// //           Return preview and is written around that document's own fields -
// //           vendor, GRT number - so it cannot show anything else. Rather than
// //           teach it a second shape, a screen can hand over a renderer and draw
// //           the panel itself; Stock Adjustments does.

// //           Only the backdrop is shared. Clicking it closes, and a click inside
// //           is stopped so the panel does not close under the operator's own
// //           hands. Lists that set neither keep routing to their [id] page. */}
// //       {viewRow && cfg.viewModalRender && (
// //         <div
// //           className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
// //           onMouseDown={() => setViewRow(null)}
// //         >
// //           <div className="my-4 w-full max-w-6xl" onMouseDown={(e) => e.stopPropagation()}>
// //             {cfg.viewModalRender(viewRow, state.labels, () => setViewRow(null))}
// //           </div>
// //         </div>
// //       )}

// //       {viewRow && cfg.viewModal && (
// //         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={() => setViewRow(null)}>
// //           <div className="max-h-[90vh] w-full max-w-6xl overflow-auto rounded-lg bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
// //             <div className="flex items-center border-b border-line px-5 py-3"><span className="card-title">Preview {cfg.title}</span><span className="flex-1" /><button type="button" className="btn btn-primary mr-2" onClick={() => window.print()}>Download / Print</button><button type="button" className="btn" onClick={() => setViewRow(null)}>Close</button></div>
// //             <div className="grid grid-cols-1 gap-2 border-b border-line p-5 text-sm md:grid-cols-4"><div><b>Vendor:</b> {state.labels[String(viewRow.supplierId)] || viewRow.supplierName || '-'}</div><div><b>GRT No:</b> {viewRow.grtNo || '-'}</div><div><b>GRT Date:</b> {fmt('date', viewRow.grtDate)}</div><div><b>Total Qty:</b> {viewRow.qty || 0}</div>{['oldStock', 'vendorGstNo', 'grcNumber', 'vendorDocNo', 'vendorDocDate', 'purchaseGroupId', 'occasion', 'purchaseTermId', 'agentId', 'logisticId'].map((key) => <div key={key}><b>{key}:</b> {key.endsWith('Date') ? fmt('date', viewRow[key]) : key.endsWith('Id') ? (state.labels[String(viewRow[key])] || viewRow[key] || '-') : (viewRow[key] || '-')}</div>)}</div>
// //             <div className="overflow-x-auto p-5"><table className="dt min-w-[1450px]"><thead><tr><th>SL.No</th><th>Barcode</th><th>Item Code</th><th>Item Name</th><th>HSN</th><th>Pur Rate</th><th>Final NET</th><th>Retail Price</th><th>Qty</th><th>GST %</th><th>Before GST</th><th>IGST Amount</th><th>CGST Amount</th><th>SGST Amount</th><th>Net Amount</th></tr></thead><tbody>{(() => { const items = Array.isArray(viewRow.items) ? viewRow.items : []; const totals = { qty: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0, net: 0 }; const rows = items.map((item, index) => { const qty = Number(item.qty) || 0; const finalNet = Number(item.finalNet || item.purRate) || 0; const taxable = finalNet * qty; const gstAmount = taxable * ((Number(item.gst) || 0) / 100); const amounts = { qty, taxable, igst: 0, cgst: gstAmount / 2, sgst: gstAmount / 2, net: taxable + gstAmount }; Object.keys(totals).forEach((key) => { totals[key] += amounts[key]; }); return <tr key={item._id || index}><td>{index + 1}</td><td>{item.barcodeGenerated || item.barcodeNo || '-'}</td><td>{item.itemCode || '-'}</td><td>{item.supplierDescription || item.itemName || item.printDescription || '-'}</td><td>{item.hsn || '-'}</td><td>{item.purRate || '-'}</td><td>{item.finalNet || '-'}</td><td>{item.retailPrice || item.offerPrice || '-'}</td><td>{qty.toFixed(2)}</td><td>{item.gst || 0}%</td><td>{taxable.toFixed(2)}</td><td>{amounts.igst.toFixed(2)}</td><td>{amounts.cgst.toFixed(2)}</td><td>{amounts.sgst.toFixed(2)}</td><td>{amounts.net.toFixed(2)}</td></tr>; }); if (!items.length) return <tr><td colSpan={15} className="dt-empty">No items selected.</td></tr>; return <>{rows}<tr className="font-semibold"><td colSpan={8}>Total</td><td>{totals.qty.toFixed(2)}</td><td>-</td><td>{totals.taxable.toFixed(2)}</td><td>{totals.igst.toFixed(2)}</td><td>{totals.cgst.toFixed(2)}</td><td>{totals.sgst.toFixed(2)}</td><td>{totals.net.toFixed(2)}</td></tr></>; })()}</tbody></table></div>
// //           </div>
// //         </div>
// //       )}

// //       {/* ------------------------------------------- record preview --- */}
// //       {/* Every column the screen defines, hidden ones included: the dialog
// //           is where you go to see what the table is not showing. cellValue is
// //           the table's own renderer, so a pill, a date or a resolved
// //           reference reads here exactly as it does in the row. */}
// //       <Modal
// //         open={Boolean(detailRow)}
// //         size="lg"
// //         title={(cfg.title || "Record") + " details"}
// //         onClose={() => setDetailRow(null)}
// //         footer={
// //           <button type="button" className="btn btn-primary" onClick={() => setDetailRow(null)}>
// //             Close
// //           </button>
// //         }
// //       >
// //         {detailRow && (
// //           <>
// //             {/* The columns first, in the screen's own order and through its
// //                 own renderer, so a pill, a date or a resolved reference reads
// //                 here exactly as it does in the row. */}
// //             <dl className="rec-grid">
// //               {columns.map((c, i) => (
// //                 <div key={c.t + i} className="rec-row">
// //                   <dt className="rec-k">{c.t}</dt>
// //                   <dd className="rec-v">
// //                     {cellValue(detailRow, c) || <span className="rec-empty">&mdash;</span>}
// //                   </dd>
// //                 </div>
// //               ))}
// //             </dl>

// //             {/* Then everything else the record carries. The table shows what
// //                 a list needs; this is where the rest of the record lives. */}
// //             {extraFields(detailRow).length > 0 && (
// //               <>
// //                 <p className="rec-more">Other details</p>
// //                 <dl className="rec-grid">
// //                   {extraFields(detailRow).map(([k, v]) => (
// //                     <div key={k} className="rec-row">
// //                       <dt className="rec-k">{humanKey(k)}</dt>
// //                       <dd className="rec-v">{v}</dd>
// //                     </div>
// //                   ))}
// //                 </dl>
// //               </>
// //             )}
// //           </>
// //         )}
// //       </Modal>

// //       {/* ------------------------------------------ delete, confirmed --- */}
// //       <ConfirmDialog
// //         open={Boolean(pendingDelete)}
// //         recordName={pendingDelete ? rowLabel(pendingDelete) : ""}
// //         busy={deleting}
// //         error={deleteError}
// //         onCancel={() => { setPendingDelete(null); setDeleteError(""); }}
// //         onConfirm={confirmDelete}
// //       />

// //     </>
// //   );
// // }












// "use client";
// import { useCallback, useEffect, useRef, useState } from "react";
// import { useRouter } from "next/navigation";
// import Icon from "./Icon";
// import Toolbar from "./Toolbar";
// import ModalForm from "./ModalForm";
// import FilterPanel, { filterDefaults } from "./FilterPanel";
// import EccomProductFilterCard from "./EccomProductFilterCard";
// import ProductImage from "./ProductImage";
// import { useScope } from "./ScopeContext";
// import NumberedPager, { SortHeader } from "./NumberedPager";
// import Modal from "./Modal";
// import ConfirmDialog from "./ConfirmDialog";
// import { fmt, toCsv, toXlsHtml, download, printTable, exportFullData, formatFileSize } from "@/lib/format";
// import { isListEndpointAllowed } from "@/lib/export/registry";
 
// /* ==========================================================================
//    Generic list card.
 
//    The page passes its own cfg - columns, endpoint, base path. There is no
//    registry lookup here any more; `cfg.endpoint` points at that resource's
//    own REST route (/api/business, /api/ledger, ...).
 
//    ========================================================================== */
 
// /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
//    GRC Print here; other lists fall back to a single Edit entry.
 
//    The menu is positioned FIXED, anchored to the button, rather than absolute
//    inside the row. The table sits in a `.overflow-x-auto` wrapper, and that
//    clips absolutely-positioned children - so on any list wide enough to
//    scroll, the Action column ends up at the edge and its menu was being cut
//    off entirely. Fixed positioning escapes the clip; the rect is measured on
//    open, and the menu flips to the left of the button when it would otherwise
//    run off the right of the window. */
// function ActionMenu({ items, open, onToggle, onGo, onAction, emptyReason = '' }) {
//   /* Every entry can be filtered out by permissions, and a menu with nothing
//      in it opened as a thin empty strip under the button - which reads as a
//      broken dropdown rather than "you may not do anything here". Disable the
//      button instead and say why on hover. */
//   const empty = !items || items.length === 0;
//   const btnRef = useRef(null);
//   const [pos, setPos] = useState(null);
 
//   useEffect(() => {
//     if (!open || !btnRef.current) { setPos(null); return; }
//     const r = btnRef.current.getBoundingClientRect();
//     const WIDTH = 190;
//     setPos({
//       top: r.bottom + 2,
//       left: Math.min(r.left, window.innerWidth - WIDTH - 12),
//     });
//   }, [open]);
 
//   return (
//     <span
//       className="relative inline-block"
//       onClick={(e) => e.stopPropagation()}
//     >
//       <button
//         ref={btnRef}
//         type="button"
//         className={"h-[26px] rounded border-0 bg-brand px-2.5 text-xs text-white "
//           + (empty ? "cursor-not-allowed opacity-50" : "cursor-pointer")}
//         onClick={empty ? undefined : onToggle}
//         disabled={empty}
//         title={empty ? emptyReason : undefined}
//       >
//         Action &#9662;
//       </button>
 
//       {open && pos && !empty && (
//         <span
//           className="fixed z-50 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop"
//           style={{ top: pos.top, left: pos.left }}
//         >
//           {items.map((m, i) => (
//             <button
//               key={m.label}
//               type="button"
//               onClick={() => {
//                 if (m.action) {
//                   onAction(m.action, m);
//                 } else if (m.onClick) {
//                   /* a screen can handle an entry itself, e.g. open View in a popup */
//                   onAction('click', m);
//                 } else {
//                   onGo(m.href);
//                 }
//               }}
//               className={
//                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
//                 (i > 0 ? "border-t border-line" : "")
//               }
//             >
//               <Icon name={m.icon} size={14} />
//               {m.label}
//             </button>
//           ))}
//         </span>
//       )}
//     </span>
//   );
// }
 
// /* `reloadKey` lets the screen hosting the list ask it to re-fetch - bump the
//    number after something outside the list (a popup) changed its rows. The
//    filters, page and search are kept. */
// export default function ListView({ cfg, slug, reloadKey = 0 }) {
//   const router = useRouter();
//   const { business, location, finYear, businessReady, locationReady, can } = useScope();

//   /* Which screen this list IS, for permission purposes. basePath + slugPath
//      is already the sidebar href the permission matrix is keyed by
//      ('/admin/contact/' + 'customer'), so nothing has to be declared twice;
//      cfg.screen overrides it for a list that lives somewhere else.

//      HIDING ONLY. The routes check every request for themselves - see
//      lib/screenPermission.js. can() answers true whenever it does not
//      positively know otherwise, so an ungoverned role, or a screen nobody has
//      wired, keeps every control exactly as it was. */
//   const screenKey = cfg.screen || ((cfg.basePath || '') + (cfg.slugPath || ''));
//   const mayCreate = can(screenKey, 'create');
//   const mayUpdate = can(screenKey, 'update');
//   const mayDelete = can(screenKey, 'delete');
//   const [state, setState] = useState({
//     rows: [],
//     labels: {},
//     page: 1,
//     pages: 1,
//     total: 0,
//   });
//   const [search, setSearch] = useState("");
//   const [hidden, setHidden] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState(null);
//   const [page, setPage] = useState(1);
//   /* cfg.pager === "numbered" (17-10-2026): a Rows-per-page select and a
//      numbered pager; cfg.sortable lists the column keys whose header sorts
//      the list on the server (true = every column; a column may name its own
//      sort key with `sortKey`). Both opt-in - a screen without them sends and
//      renders exactly what it always did. perPage stays null until the
//      operator picks one, so the endpoint's own default page size is kept. */
//   const numberedPager = cfg.pager === "numbered";
//   const [perPage, setPerPage] = useState(null);
//   const [sort, setSort] = useState({ key: null, dir: null });
//   const [modal, setModal] = useState(false);
//   const [editRow, setEditRow] = useState(null);
//   /* seeded from the filter specs' `def` values, so a screen whose dates
//      default to today loads today's rows and cards straight away - the same
//      values FilterPanel opens its boxes with */
//   const [filters, setFilters] = useState(() => filterDefaults(cfg.filters));
//   const [menuFor, setMenuFor] = useState(null);
//   const [viewRow, setViewRow] = useState(null);
//   /* The row whose full record is on show, for the screens that have no
//      viewModal of their own. */
//   const [detailRow, setDetailRow] = useState(null);
//   /* set when the quick view was opened from a View entry that also has a full page */
//   const [detailHref, setDetailHref] = useState(null);
//   /* The pending delete: the row itself, so the dialog can name what is
//      about to go, plus the in-flight and failed states - the request is
//      fired from the dialog and the dialog is where it reports back. */
//   const [pendingDelete, setPendingDelete] = useState(null);
//   const [deleting, setDeleting] = useState(false);
//   const [deleteError, setDeleteError] = useState("");

//   // Default items per page - matches API default
//   const PER_PAGE = 10;
 
//   /* close the open Action menu on any outside click */
//   useEffect(() => {
//     if (!menuFor) return;
//     const close = () => setMenuFor(null);
//     document.addEventListener("click", close);
//     return () => document.removeEventListener("click", close);
//   }, [menuFor]);
 
//   const columns = cfg.columns || [];
//   /* every table shows its Action column on the LEFT (user, 30-10-2026);
//      cfg.actionPosition is no longer read */
//   const actionPos = "left";
//   const actionVariant = cfg.actionVariant || "icons";
//   const verticalActions = cfg.actionLayout === "vertical";

//   /* Colour for an action button, taken from the icon the cfg already names -
//      so a list says what an action IS and gets the colour that goes with it,
//      rather than declaring the same thing twice. `tone` on the entry overrides
//      it for anything unusual. */
//   const ACTION_TONE = {
//     eye: "act-blue",
//     ledger: "act-green",
//     printer: "act-violet",
//     file: "act-violet",
//     barcode: "act-teal",
//     pencil: "act-amber",
//     trash: "act-red",
//     share: "act-blue",
//     upload: "act-teal",
//   };

//   /* The row's action entries, already filtered by permission and with their
//      hrefs resolved. Shared by the dropdown and the buttons variant so the two
//      can never offer different things.

//      An entry is dropped when the role may not do it. `action: 'delete'` says
//      so by itself; anything else declares `need` in the cfg, because a link's
//      label is not something to guess a permission from. */
//   const rowActions = (row) => (
//     cfg.actionMenu || [
//       { label: "Edit", icon: "pencil", to: (r) => base + "/" + r._id, need: "update" },
//     ]
//   )
//     .filter((m) => {
//       if (m.action === 'delete') return mayDelete;
//       if (m.need === 'update') return mayUpdate;
//       if (m.need === 'create') return mayCreate;
//       if (m.need === 'delete') return mayDelete;
//       return true;
//     })
//     .map((m) => ({ ...m, href: m.to ? m.to(row) : undefined, rowId: row._id, row }));
 
//   const slugPath = cfg.slugPath || slug;
//   const base = (cfg.basePath || "/admin/setting/") + slugPath;
 
//   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;
 
//   /* ------------------------------------------------------------------
//      Scope gate.

//      Every business-scoped screen declares `scope: ["business", ...]` in its
//      cfg, and SingleFormView / MappingView have always honoured it - ListView
//      never did. The selectors are empty on the first render and only fill in
//      once /api/options answers, so the list fired immediately with
//      `business=&location=`. The API reads an empty business as "no business
//      filter" and replies with every tenant's rows; a moment later the properly
//      scoped request came back and replaced them. That is what made the Agents
//      table paint rows and then drop to "No Data.." about a second later - the
//      first response was never this business's data to begin with.

//      So: wait until the selectors have actually resolved. The request carries
//      business AND location whatever a screen declares in cfg.scope, and the
//      provider fills location in a beat after business, so both have to be
//      settled or the list simply fires twice - the second one being the flash
//      all over again on any endpoint that filters by location. finYear is
//      synchronous (it starts on FIN_YEARS[0]) and needs no gate.
//      ------------------------------------------------------------------ */
//   const needs = cfg.scope || [];
//   const scoped = needs.includes("business") || needs.includes("location");
//   const scopePending = scoped && (!businessReady || !locationReady);
//   /* Resolved, but this deployment has no business at all - querying now would
//      be the unscoped query all over again, so don't. */
//   const noBusiness = needs.includes("business") && !scopePending && !business && !cfg.allowAllBusinesses;

//   /* Only the newest request may write state. Two are still legitimately in
//      flight at once (typing in Search, paging), and without this the slower of
//      the two can land last and overwrite the newer answer. */
//   const reqRef = useRef(0);
//   /* The URL of the request currently on the wire. A second identical request
//      - Enter and the Search button pressed in the same moment, or a filter
//      applied twice - is not sent again: the answer already on its way covers
//      it. Cleared when that request settles. */
//   const inFlightUrlRef = useRef({ url: '', seq: 0 });

//   const load = useCallback(async () => {
//     /* Hold the spinner - deliberately NOT an empty table, which would read as
//        "no records" for as long as the scope takes to arrive. */
//     if (scopePending) return;
//     if (noBusiness) {
//       reqRef.current += 1;
//       setError(null);
//       setState({ rows: [], labels: {}, page: 1, pages: 1, total: 0, summary: null });
//       setLoading(false);
//       return;
//     }
//     if (cfg.searchOnly && Object.keys(filters).length === 0) {
//       setLoading(false);
//       return;
//     }

//     const activeBusiness = filters.companyFilter !== undefined
//       ? String(filters.companyFilter || "")
//       : (business || "");
//     const qs = new URLSearchParams({
//       page: String(page),
//       search,
//       business: activeBusiness,
//       location: location || "",
//       finYear: finYear || "",
//     });
//     Object.entries(filters).forEach(([k, v]) => {
//       if (v !== undefined && v !== null) {
//         if (typeof v === 'string') {
//           if (v || k === 'locationFilter' || k === 'companyFilter') qs.set(k, v);
//         } else if (Array.isArray(v)) {
//           if (v.length) qs.set(k, v.join(','));
//         } else {
//           qs.set(k, String(v));
//         }
//       }
//     });
//     if (numberedPager && perPage) qs.set("perPage", String(perPage));
//     if (sort.key && sort.dir) {
//       qs.set("sortBy", sort.key);
//       qs.set("sortDir", sort.dir);
//     }
 
//     /* cfg.fixedQuery pins query parameters the SCREEN owns rather than the
//        operator - the Incoming Transfers list is the same endpoint as Stock
//        Transfers with box=in. Applied after the filters so a screen's own
//        scope cannot be cleared by a filter of the same name. */
//     Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
//       if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
//     });
 
//     const url = cfg.endpoint + "?" + qs;

//     /* the same request is already on the wire - its answer serves this one too */
//     if (inFlightUrlRef.current.url === url) return;

//     setLoading(true);
//     const seq = ++reqRef.current;
//     /* remember which request owns the wire (the URL alone is not enough: an
//        older request for the same URL must not clear a newer one's slot) */
//     inFlightUrlRef.current = { url, seq };

//     try {
//       const r = await fetch(url, { cache: "no-store" });
//       const d = await r.json().catch(() => ({}));

//       /* A newer request has already been sent - this answer is stale and must
//          not be allowed to write over it. */
//       if (seq !== reqRef.current) return;

//       /* 401 / 403 / 500 is not "no records". Emptying the table on a failed
//          request is what turns a session or server problem into a silent,
//          wrong-looking empty list, so keep what is on screen and say so. */
//       if (!r.ok) {
//         setError(d.error || `Could not load ${cfg.title || "records"} (${r.status}).`);
//         return;
//       }
//       setError(null);
//       setState({
//         rows: d.rows || [],
//         labels: d.labels || {},
//         page: d.page || 1,
//         pages: d.pages || 1,
//         total: d.total || 0,
//         /* figures for cfg.summaryCards, computed server-side over the whole
//            filtered set - see the endpoint. Absent on endpoints that do not
//            send one, which is why the cards render only when both exist. */
//         summary: d.summary || null,
//         perPage: Number(d.perPage) || null,
//       });
//       cfg.onListResult?.({ query: qs.toString(), total: Number(d.total) || 0 });
//     } catch (e) {
//       if (seq === reqRef.current) setError("Network error - could not reach the server.");
//     } finally {
//       /* release the wire even when a newer request superseded it: only the
//          request that owns the slot may clear it */
//       if (inFlightUrlRef.current.seq === seq) inFlightUrlRef.current = { url: '', seq: 0 };
//       if (seq === reqRef.current) setLoading(false);
//     }
//   }, [
//     cfg.endpoint,
//     cfg.title,
//     cfg.onListResult,
//     slugPath,
//     page,
//     search,
//     business,
//     location,
//     finYear,
//     filters,
//     cfg.searchOnly,
//     cfg.fixedQuery,
//     scopePending,
//     noBusiness,
//     numberedPager,
//     perPage,
//     sort,
//   ]);
 
//   useEffect(() => {
//     load();
//   }, [load]);
//   const selectionContextKey = JSON.stringify({
//     business,
//     location,
//     finYear,
//     search,
//     filters,
//     fixedQuery: cfg.fixedQuery || {},
//   });
//   useEffect(() => {
//     cfg.onSelectionContextChange?.(selectionContextKey);
//   }, [cfg.onSelectionContextChange, selectionContextKey]);
//   /* skipped on mount - the effect above already loads once */
//   useEffect(() => {
//     if (reloadKey) load();
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [reloadKey]);
//   useEffect(() => {
//     setPage(1);
//   }, [slugPath, search, business, location, finYear]);
 
//   const visible = columns.filter((c) => !hidden.includes(c.t));

//   /* A human name for a row, for the delete confirmation. The first column
//      is what the table leads with, so it is what the operator recognises.
//      Only plain text is used - a column that renders JSX has nothing that
//      would read sensibly in a sentence. */
//   const rowLabel = (row) => {
//     const col = columns[0];
//     const raw = col ? (col.value ? col.value(row) : row[col.k]) : null;
//     const text = raw ?? row.name ?? row.title ?? row.code ?? "";
//     return typeof text === "string" || typeof text === "number" ? String(text) : "";
//   };

//   /* A camelCase key as a heading - "vendorDocNo" -> "Vendor Doc No" - for
//      the record fields that no column declares a label for. */
//   const humanKey = (k) =>
//     String(k)
//       .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
//       .replace(/[_-]+/g, " ")
//       .replace(/^./, (c) => c.toUpperCase())
//       .trim();

//   /* A value no column formats. Objects and arrays are summarised rather
//      than dumped - a preview is for reading, and an embedded line table
//      printed as JSON is not readable. An id that the list already resolved
//      shows its name instead. */
//   const rawValue = (v) => {
//     if (v === null || v === undefined || v === "") return null;
//     if (typeof v === "boolean") return v ? "Yes" : "No";
//     if (Array.isArray(v)) return v.length ? v.length + " item" + (v.length === 1 ? "" : "s") : null;
//     if (typeof v === "object") return null;
//     const s = String(v);
//     if (/^[0-9a-f]{24}$/i.test(s)) return state.labels[s] || s;
//     if (/^d{4}-d{2}-d{2}T/.test(s)) return fmt("date", s);
//     return s;
//   };

//   /* Fields on the record that no column covers. Mongo bookkeeping is left
//      out; everything the operator could act on is kept. */
//   const SKIP_KEYS = new Set(["_id", "__v", "id"]);
//   const extraFields = (row) => {
//     const covered = new Set((columns || []).map((c) => c.k).filter(Boolean));
//     return Object.keys(row || {})
//       .filter((k) => !covered.has(k) && !SKIP_KEYS.has(k))
//       .map((k) => [k, rawValue(row[k])])
//       .filter(([, v]) => v !== null);
//   };
 
//   const cellValue = (row, col) => {
//     /* col.value lets a column derive its text from the whole row rather than
//        one key - e.g. showing a boolean status as Active / Inactive */
//     const raw = col.value ? col.value(row) : row[col.k];
//     let content;
 
//     /* col.render draws the cell itself, from the whole row. For a cell that
//        is more than a formatted value - the POS list stacks the amount over
//        the method it was paid by - where a format string has nowhere to put
//        the second line.

//        Checked FIRST, so a column can keep its `f` for the exports below while
//        the screen shows something richer: exportRows does not call this, and a
//        downloaded sheet stays plain text. Only a column that asks for one is
//        affected; every other list is untouched. */
//     if (col.render) {
//       content = col.render(row);
//     } else if (col.f === "activeText" || col.f === "yesno") {
//       /* A status column reads as a state, not as a word in a cell. Only the
//          SCREEN changes: exportRows calls fmt directly, so the same column
//          still goes into a CSV or a sheet as plain text.

//          The off state is grey rather than red - an inactive record is a
//          setting someone chose, not a fault to flag. */
//       const v = fmt(col.f, raw);
//       const on = /^(active|yes|true)$/i.test(String(v).trim());
//       content = v ? (
//         <span className={"pill " + (on ? "pill-green" : "pill-grey")}>{v}</span>
//       ) : (
//         ""
//       );
//     } else if (col.f === "pill") {
//       const v = String(raw || "");
//       content = v ? (
//         <span
//           className={
//             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
//           }
//         >
//           {v}
//         </span>
//       ) : (
//         ""
//       );
//     } else if (col.f === "badges") {
//       /* an array rendered as pills - Freight Mode on the Transporter list.
//          col.tone(value) picks the colour; default grey. */
//       const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
//       content = list.length ? (
//         <span className="inline-flex flex-wrap gap-1">
//           {list.map((v) => (
//             <span key={v} className={"pill pill-" + (col.tone ? col.tone(v) : "blue")}>
//               {v}
//             </span>
//           ))}
//         </span>
//       ) : (
//         ""
//       );

      
//     } else if (col.f === "dash") {
//     } else if (col.f === "image") {
//       /* ProductImage keeps a fixed 40px box whatever happens: no photo, a photo
//          still loading and a broken photo all occupy exactly the same square.
//          The old inline <img> hid itself on error, which left an empty cell and
//          pushed the row out of alignment, and showed the browser's broken-image
//          icon while a missing file was being fetched. It also takes the
//          placeholder (the item's initials) from the row, so a product with no
//          image is still identifiable rather than just blank. */
//       content = (
//         <ProductImage
//           src={raw ? String(raw) : ""}
//           alt={String(row.displayName || row.barcode || row.itemLabel || row.name || "")}
//           size={40}
//         />
//       );
//     } else {
      
//       content = fmt(col.f, raw, state.labels);
//     }
  
    

    
 
//     /* Optional inline label after the value - `badge` is a function on the
//        column that receives the whole row, so it can key off any field, not
//        just this column's. Business Masters uses it to mark the main branch.
//        Returns null for rows that shouldn't carry one. */
//     const badge = col.badge ? col.badge(row) : null;
//     if (!badge) return content;
 
//     return (
//       <span className="inline-flex flex-wrap items-center gap-2">
//         {content}
//         {badge.tone === "verified" ? (
//           <svg
//             width="18"
//             height="18"
//             viewBox="0 0 100 100"
//             title="Verified"
//             style={{ display: "inline-block", flexShrink: 0, verticalAlign: "middle" }}
//           >
//             <path
//               fill="#42A5F5"
//               d="M50 2 L62 12 L78 5 L84 21 L99 25 L92 40 L99 55 L84 63 L85 80 L68 79 L60 95 L50 87 L35 95 L28 80 L12 81 L13 64 L2 55 L9 40 L2 25 L18 20 L23 5 L39 12 Z"
//             />
//             <path
//               d="M27 50 L42 65 L73 32"
//               fill="none"
//               stroke="#FFFFFF"
//               strokeWidth="11"
//               strokeLinecap="square"
//               strokeLinejoin="miter"
//             />
//           </svg>
//         ) : (
//           <span
//             className={
//               "pill " + (badge.tone === "green" ? "pill-green" : "pill-grey")
//             }
//           >
//             {badge.label}
//           </span>
//         )}
//       </span>
//     );
//   };
 
//   /* Takes the rows rather than reading state.rows, so the same formatting
//      serves the page on screen and the whole filtered set fetched below.
//      `labels` comes with the rows for the same reason: a `ref` column on page
//      seven cannot be resolved from the labels page one happened to bring. */
//   const exportRowsFrom = (rows, labels) =>
//     rows.map((r) =>
//       visible.map((c) => {
//         const v = c.value ? c.value(r) : r[c.k];
//         if (c.f === "pill") return String(v || "");
//         if (c.f === "dash") return v ? String(v) : "";
//         if (c.f === "image") return v ? String(v) : "";
//         if (c.f === "badges") return Array.isArray(v) ? v.join(", ") : String(v ?? "");
//         return fmt(c.f, v, labels);
//       }),
//     );
//   const exportHeaders = () => visible.map((c) => c.t);

//   /* Which columns Excel may keep as real numbers, so a sheet of amounts can
//      still be summed. Only `amount` qualifies: everything else this app writes
//      - a date, an invoice number with its leading zeros, a phone number - is
//      corrupted by Excel's guessing. See toXlsHtml in lib/format.js. */
//   const exportNumericCols = () => visible
//     .map((c, idx) => (c.f === "amount" || c.f === "wholeAmount" ? idx : -1))
//     .filter((idx) => idx >= 0);
//   const fileBase = String(slugPath).replace(/\//g, "-");

//   /* ------------------------------------------------------------------
//      EXPORTS COVER EVERYTHING THE FILTER MATCHES, not the ten rows on
//      screen. Downloading a CSV from page 1 of 4 and getting a quarter of the
//      data is the kind of thing nobody notices until the figures are wrong.

//      The rows are re-fetched rather than accumulated as the operator pages,
//      because pages already seen may be stale and pages never visited were
//      never held at all. Every part of the current query is reused - scope,
//      search, the filter card, the screen's own fixedQuery - so what lands in
//      the file is exactly what the table is showing, only all of it.
//      ------------------------------------------------------------------ */
//   const EXPORT_PAGE = 500;     // rows per request while collecting
//   const EXPORT_MAX = 50000;    // refuse to build a file bigger than this
//   const [exporting, setExporting] = useState(false);
//   const [exportMessage, setExportMessage] = useState(null);

//   async function fetchAllRows() {
//     /* THE SCOPE GATE APPLIES HERE TOO. An unscoped request is answered with
//        every tenant's rows - the whole reason load() waits - and an export is
//        the last place that should happen, because it writes them to a file. */
//     if (scopePending || noBusiness) return { rows: [], labels: {}, truncated: false };
//     if (cfg.searchOnly && Object.keys(filters).length === 0) {
//       return { rows: [], labels: {}, truncated: false };
//     }

//     let rows = [];
//     let labels = {};
//     let pageNo = 1;
//     let pages = 1;

//     do {
//       const qs = new URLSearchParams({
//         page: String(pageNo),
//         perPage: String(EXPORT_PAGE),
//         search,
//         business: filters.companyFilter !== undefined
//           ? String(filters.companyFilter || "")
//           : (business || ""),
//         location: location || "",
//         finYear: finYear || "",
//       });
//       Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
//       /* a sorted list exports in the order it is shown */
//       if (sort.key && sort.dir) {
//         qs.set("sortBy", sort.key);
//         qs.set("sortDir", sort.dir);
//       }
//       Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
//         if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
//       });

//       const r = await fetch(cfg.endpoint + "?" + qs, { cache: "no-store" });
//       const d = await r.json().catch(() => ({}));
//       if (!r.ok) throw new Error(d.error || `the server answered ${r.status}`);

//       rows = rows.concat(d.rows || []);
//       labels = { ...labels, ...(d.labels || {}) };
//       /* Followed from the ANSWER, not assumed: an endpoint that caps perPage
//          lower than we asked reports its own page count, and this still walks
//          all of it. */
//       pages = Number(d.pages) || 1;
//       pageNo += 1;
//     } while (pageNo <= pages && rows.length < EXPORT_MAX);

//     return { rows, labels, truncated: pageNo <= pages };
//   }

//   async function runExport(kind) {
//     /* One at a time. A second click while the first is still collecting
//        would fetch the whole set twice and hand back two files. */
//     if (exporting) return;
//     setExporting(true);
//     try {
//       const { rows, labels, truncated } = await fetchAllRows();
//       const headers = exportHeaders();
//       const body = exportRowsFrom(rows, labels);

//       if (kind === "csv") {
//         download(fileBase + ".csv", toCsv(headers, body, exportNumericCols()), "text/csv");
//       } else if (kind === "excel") {
//         download(fileBase + ".xls", toXlsHtml(cfg.title, headers, body, exportNumericCols()), "application/vnd.ms-excel");
//       } else {
//         printTable(cfg.title, headers, body);
//       }

//       /* Said out loud rather than silently short - a truncated export that
//          looks complete is the problem this whole change is fixing. */
//       setError(truncated
//         ? `Exported the first ${body.length} rows. Narrow the filter to take the rest.`
//         : null);
//     } catch (e) {
//       setError(`Could not build the export - ${e.message || "the server did not answer."}`);
//     } finally {
//       setExporting(false);
//     }
//   }

//   /* Full-database export. Same query as above, but the server walks the
//      endpoint page by page and writes every MongoDB field, not the table's
//      columns. "All accessible" drops search and the filter card. */
//   function fullExportParams(mode) {
//     const params = {};
//     if (business) params.business = business;
//     if (location) params.location = location;
//     if (finYear) params.finYear = finYear;
//     if (mode !== "all") {
//       if (search) params.search = search;
//       Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
//     }
//     if (sort.key && sort.dir) {
//       params.sortBy = sort.key;
//       params.sortDir = sort.dir;
//     }
//     Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
//       if (v !== undefined && v !== null && v !== "") params[k] = String(v);
//     });
//     return params;
//   }

//   async function runFullExport(mode) {
//     if (exporting) return;
//     if (scopePending || noBusiness) {
//       setExportMessage({ tone: "err", text: "Select a business before exporting." });
//       return;
//     }
//     setExporting(true);
//     setExportMessage(null);
//     try {
//       const result = await exportFullData({
//         endpoint: cfg.fullExport?.endpoint || cfg.endpoint,
//         params: fullExportParams(mode),
//         title: cfg.fullExport?.title || cfg.title,
//         fileBase: cfg.fullExport?.fileBase || slugPath,
//       });
//       const size = formatFileSize(result.bytes);
//       setExportMessage({
//         tone: result.truncated ? "warn" : "ok",
//         text: `${result.filename}${size ? ` (${size})` : ""} - ${result.rows.toLocaleString("en-IN")} record${result.rows === 1 ? "" : "s"}.`
//           + (result.truncated ? " The server capped the export; narrow the filter to take the rest." : ""),
//       });
//     } catch (e) {
//       setExportMessage({ tone: "err", text: `Could not build the full export - ${e.message || "the server did not answer."}` });
//     } finally {
//       setExporting(false);
//     }
//   }
  
//   /* Opens the confirmation. The delete itself is confirmDelete, below. */
//   function remove(idOrRow) {
//     const row =
//       idOrRow && typeof idOrRow === "object"
//         ? idOrRow
//         : (state.rows || []).find((r) => String(r._id) === String(idOrRow)) || { _id: idOrRow };
//     setDeleteError("");
//     setPendingDelete(row);
//   }

//   async function confirmDelete() {
//     if (!pendingDelete) return;
//     setDeleting(true);
//     setDeleteError("");
//     try {
//       const r = await fetch(cfg.endpoint + "/" + pendingDelete._id, { method: "DELETE" });
//       /* A refused delete used to look identical to a successful one - the
//          row simply stayed. Business Masters returns 409 for the main
//          branch. The reason now lands in the dialog, which stays up to
//          carry it rather than handing it to a second native alert. */
//       if (!r.ok) {
//         const d = await r.json().catch(() => ({}));
//         setDeleteError(d.error || "Could not delete this record.");
//         return;
//       }
//       setPendingDelete(null);
//       load();
//     } catch (e) {
//       setDeleteError(e.message || "Could not reach the server.");
//     } finally {
//       setDeleting(false);
//     }
//   }
 
//   return (
//     <>
//       {/* Summary boxes. Driven by cfg.summaryCards - [{ k, label, f }] - and
//           filled from the endpoint's `summary`, so the numbers cover every
//           matching row rather than the page on screen. */}
//       {cfg.summaryCards && state.summary && (
//         <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
//           {cfg.summaryCards.map((c) => (
//             <div key={c.k} className="card flex items-center gap-4 px-4 py-3">
//               <div className="min-w-0 flex-1">
//                 <div className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">
//                   {c.label}
//                 </div>
//                 {/* the figure wears the card's own colour, matching its icon */}
//                 <div
//                   className={'mt-1 text-[20px] font-bold' + (c.color ? '' : ' text-brand')}
//                   style={c.color ? { color: c.color } : undefined}
//                 >
//                   {c.f === "amount"
//                     ? Number(state.summary[c.k] || 0).toFixed(2)
//                     : c.f === "wholeAmount"
//                     ? Math.trunc(Number(state.summary[c.k] || 0))
//                     : (state.summary[c.k] ?? 0)}
//                 </div>
//                 {/* optional breakdown under the figure - cfg.summaryCards
//                     `breakdown` names a summary key holding [{ label, amount }] */}
//                 {c.breakdown && c.breakdownSide !== 'right' && Array.isArray(state.summary[c.breakdown]) && (
//                   <div className="mt-1.5 space-y-0.5 border-t border-line pt-1.5 text-[12px]">
//                     {state.summary[c.breakdown].map((b) => (
//                       <div key={b.label} className="flex justify-between gap-3">
//                         <span className="text-inkmuted">{b.label}</span>
//                         <span className="font-semibold text-ink">
//                           {c.f === "wholeAmount"
//                           ? Math.trunc(Number(b.amount || 0))
//                           : c.f === "qty"
//                           ? Math.round(Number(b.amount || 0) * 100) / 100
//                           : Number(b.amount || 0).toFixed(2)}
//                         </span>
//                       </div>
//                     ))}
//                   </div>
//                 )}
//               </div>
//               {/* `breakdownSide: 'right'` puts the breakdown BESIDE the
//                   figure, each amount right after its label */}
//               {c.breakdown && c.breakdownSide === 'right' && Array.isArray(state.summary[c.breakdown]) && (
//                 <div className="grid grid-cols-[auto_auto] items-baseline gap-x-2 gap-y-0.5 border-l border-line pl-4 text-[12px]">
//                   {state.summary[c.breakdown].map((b) => (
//                     <div key={b.label} className="contents">
//                       <span className="text-inkmuted">{b.label}</span>
//                       <span className="font-semibold text-ink">
//                         {c.f === "wholeAmount"
//                           ? Math.trunc(Number(b.amount || 0))
//                           : c.f === "qty"
//                           ? Math.round(Number(b.amount || 0) * 100) / 100
//                           : Number(b.amount || 0).toFixed(2)}
//                       </span>
//                     </div>
//                   ))}
//                 </div>
//               )}
//               {/* the card's mark, far right, in the figure's colour on a
//                   tint of it */}
//               {c.icon && (
//                 <span
//                   className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
//                   style={{ backgroundColor: (c.color || '#2563a9') + '1a', color: c.color || '#2563a9' }}
//                 >
//                   <Icon name={c.icon} size={20} stroke={2} />
//                 </span>
//               )}
//             </div>
//           ))}
//         </div>
//       )}

//       {cfg.aboveCardButton && (
//         <button type="button" className="btn btn-primary mb-3">
//           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
//         </button>
//       )}
 
//       {cfg.filters && (cfg.filterGroups ? (
//         /* a screen that declares filterGroups gets the Master Stock Report's
//            grouped, collapsible card instead of the plain one. Both call the
//            same setFilters, so the request, paging and exports are unchanged. */
//         <EccomProductFilterCard
//           filters={cfg.filters}
//           groups={cfg.filterGroups}
//           headerDates={cfg.headerDates}
//           loading={loading}
//           onSearch={(f) => {
//             setPage(1);
//             setFilters(f);
//           }}
//         />
//       ) : (
//         <FilterPanel
//           filters={cfg.filters}
//           onSearch={(f) => {
//             setPage(1);
//             setFilters(f);
//           }}
//         />
//       ))}
 
//       {/* A SECOND LIST ABOVE THIS ONE, for a screen that wants the same
//           endpoint split into two sections - the Inter Company Delivery
//           Challan screen shows what the receiver has not approved yet above
//           what they have.

//           It sits HERE, below the summary boxes and the filter card, so the
//           screen keeps its familiar top: the boxes and the filter belong to
//           the whole screen, and a section slotted in above them would push
//           them into the middle of the page.

//           A plain node, rendered only when a screen passes one, so the other
//           55 lists that use this component are untouched. */}
//       {cfg.beforeTable || null}

//       {modal && (
//         <ModalForm
//           cfg={cfg}
//           slug={slugPath}
//           onClose={() => setModal(false)}
//           onSaved={() => {
//             setModal(false);
//             load();
//           }}
//         />
//       )}

//       {editRow && cfg.formMode === "modal" && (
//         <ModalForm
//           cfg={cfg}
//           slug={slugPath}
//           recordId={editRow._id}
//           onClose={() => setEditRow(null)}
//           onSaved={() => {
//             setEditRow(null);
//             load();
//           }}
//         />
//       )}
 
//       <div className="card">
//         <div className="card-head">
//           <span className="card-title">{cfg.title}</span>
//           <span className="flex-1" />
//           {cfg.extraAction && (
//             <button
//               type="button"
//               className="btn btn-primary"
//               onClick={() => router.push(cfg.extraAction.href)}
//             >
//               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
//               {cfg.extraAction.label}
//             </button>
//           )}
//           {cfg.showRefresh !== false && (
//             <button type="button" className="btn btn-ghost" onClick={load}>
//               <Icon name="refresh" size={14} /> Refresh
//             </button>
//           )}
//         </div>
 
//         <div className="card-body">
//           <Toolbar
//             columns={columns}
//             hidden={hidden}
//             onToggleColumn={(t) =>
//               setHidden((h) =>
//                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
//               )
//             }
//             search={search}
//             onSearch={setSearch}
//             onAdd={() => {
//               if (cfg.formMode === "modal") return setModal(true);
//               /* Carry the top bar's scope onto the add screen.

//                  A full-screen screen like the POS till is outside this layout
//                  and has its own Business / Location pickers, which it seeds
//                  from the query string. Without this it opened on its OWN
//                  defaults, so ADD from a list showing one branch could land the
//                  operator on another - and the first scan would be billed
//                  against the wrong one.

//                  Only what the list itself declares is passed on, so a screen
//                  that is not scoped is left alone. */
//               if (cfg.addHref) {
//                 const needs = cfg.scope || [];
//                 const carry = new URLSearchParams();
//                 if (needs.includes("business") && business) carry.set("business", business);
//                 if (needs.includes("location") && location) carry.set("location", location);
//                 if (needs.includes("finYear") && finYear) carry.set("finYear", finYear);
//                 const qs = carry.toString();
//                 const url = cfg.addHref + (qs ? (cfg.addHref.includes("?") ? "&" : "?") + qs : "");
//                 /* cfg.addNewTab opens the add screen in a new browser tab and
//                    leaves the list where it is - POS opens the till this way */
//                 if (cfg.addNewTab) { window.open(url, "_blank", "noopener"); return undefined; }
//                 window.open(url, "_blank", "noopener");
//                 return undefined;
//               }
//               /* Add opens in a new browser tab (30-10-2026) */
//               window.open(base + "/add", "_blank", "noopener");
//               return undefined;
//             }}
//             showAdd={cfg.showAdd !== false}
//             addDisabled={!mayCreate}
//             addDisabledReason="You do not have Create permission for this screen."
//             showCsv={cfg.showCsv !== false}
//             exporting={exporting}
//             onExportCsv={() => runExport("csv")}
//             onExportExcel={() => runExport("excel")}
//             onExportPdf={() => runExport("pdf")}
//             onExportFull={isListEndpointAllowed(cfg.fullExport?.endpoint || cfg.endpoint) ? runFullExport : null}
//             exportingLabel={`Building the full ${cfg.title} export...`}
//           />
 
//           {exporting && (
//             <div className="mt-2 text-[12.5px] text-inkmuted">
//               Collecting every row the filter matches for the download...
//             </div>
//           )}
//           {exportMessage && (
//             <div className={'mt-2 text-[12.5px] ' + (exportMessage.tone === 'err' ? 'text-danger' : exportMessage.tone === 'warn' ? 'text-[#9a6700]' : 'text-okgreen')}>
//               {exportMessage.text}
//             </div>
//           )}

//           <div className="mt-3 overflow-x-auto">
//             <table className={"dt" + (cfg.nowrapHead ? " dt-nowrap-head" : "") + (cfg.compact ? " dt-compact" : "") + (cfg.tableClass ? " " + cfg.tableClass : "")}>
//               <thead>
//                 <tr>
//                   {actionPos === "left" && (
//                     <th className={(verticalActions || cfg.compact) ? "w-[1%] whitespace-nowrap !px-1.5 text-center" : undefined}>Action</th>
//                   )}
//                   {cfg.serialNumber && <th>#</th>}
//                   {visible.map((c, i) => (
//                     c.k && (cfg.sortable === true || (cfg.sortable || []).includes(c.k)) ? (
//                       <SortHeader
//                         key={c.t + i}
//                         label={c.t}
//                         sortKey={c.sortKey || c.k}
//                         sort={sort}
//                         className={c.thClass}
//                         style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
//                         onSort={(next) => { setSort(next); setPage(1); }}
//                       />
//                     ) : (
//                       <th
//                         key={c.t + i}
//                         className={c.thClass}
//                         style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
//                       >{c.t}</th>
//                     )
//                   ))}
//                   {actionPos === "right" && (
//                     <th className={(verticalActions || cfg.compact) ? "w-[1%] whitespace-nowrap !px-1.5 text-center" : undefined}>Action</th>
//                   )}
//                 </tr>
//               </thead>
//               <tbody>
//                 {(loading || scopePending) && (
//                   <tr>
//                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
//                       <span className="spin" />
//                     </td>
//                   </tr>
//                 )}
//                 {!loading && !scopePending && error && (
//                   <tr>
//                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty text-danger">
//                       {error}{" "}
//                       <button type="button" className="underline" onClick={load}>
//                         Retry
//                       </button>
//                     </td>
//                   </tr>
//                 )}
//                 {!loading && !scopePending && !error && noBusiness && (
//                   <tr>
//                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
//                       Select a business to view this list.
//                     </td>
//                   </tr>
//                 )}
//                 {!loading && !scopePending && !error && !noBusiness && !searched && (
//                   <tr>
//                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
//                       Use the filter above to search.
//                     </td>
//                   </tr>
//                 )}
//                 {!loading && !scopePending && !error && !noBusiness && searched && state.rows.length === 0 && (
//                   <tr>
//                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
//                       {cfg.emptyText || "No Data.."}
//                     </td>
//                   </tr>
//                 )}
//                 {/* rows are kept on screen through an error - a failed refresh
//                     should not wipe the list the operator was looking at */}
//                 {!loading && !scopePending &&
//                   state.rows.map((row, rowIndex) => {
//                     const actions = (
//                       <td className={(verticalActions || cfg.compact) ? "w-[1%] whitespace-nowrap !px-1.5 !py-1 align-middle" : undefined}>
//                         {actionVariant === "dropdown" ? (
//                           <ActionMenu
//                             items={rowActions(row)}
//                             emptyReason="You do not have permission for any action on this screen."
//                             open={menuFor === row._id}
//                             onToggle={() =>
//                               setMenuFor((m) =>
//                                 m === row._id ? null : row._id,
//                               )
//                             }
//                             onGo={(href) => {
//                               setMenuFor(null);
//                               router.push(href);
//                             }}
//                             onAction={(action, item) => {
//                               setMenuFor(null);
//                               if (action === 'delete') {
//                                 remove(item.rowId);
//                               }
//                               if (action === 'click') item.onClick(item.row);
//                             }}
//                           />
//                         ) : actionVariant === "buttons" ? (
//                           /* The same entries the dropdown would list, laid out
//                              either horizontally or in a compact vertical stack.
//                              Vertical is opt-in (cfg.actionLayout = "vertical"):
//                              one button per line, each as wide as the widest
//                              label, so the column stays narrow and nothing
//                              overlaps or wraps. */
//                           <span className={verticalActions
//                             ? "inline-flex w-max flex-col items-stretch gap-[3px]"
//                             : ("inline-flex flex-nowrap items-center whitespace-nowrap " + (cfg.compact ? "gap-1" : "gap-1.5"))
//                           }>
//                             {rowActions(row).length === 0 ? (
//                               <span className="text-[11px] text-inkmuted">No actions</span>
//                             ) : rowActions(row).map((m, mIdx) => {
//                               const actLabel = typeof m.label === 'function' ? m.label(row) : m.label;
//                               const actTooltip = typeof m.tooltip === 'function' ? m.tooltip(row) : (m.tooltip || actLabel);
//                               const actIcon = typeof m.icon === 'function' ? m.icon(row) : m.icon;
//                               const actTone = typeof m.tone === 'function' ? m.tone(row) : m.tone;
//                               const toneCls = actTone
//                                 || (m.action === 'delete' ? ACTION_TONE.trash : '')
//                                 || ACTION_TONE[actIcon]
//                                 || 'act-blue';
//                               return (
//                               <button
//                                 key={actLabel || mIdx}
//                                 type="button"
//                                 className={verticalActions
//                                   ? ('eccom-act-btn ' + toneCls)
//                                   : ('act-btn shrink-0 ' + toneCls)
//                                 }
//                                 title={actTooltip}
//                                 aria-label={actTooltip}
//                                 onClick={() => {
//                                   if (m.action === 'delete') { remove(m.rowId); return; }
//                                   if (m.onClick) { m.onClick(m.row); return; }
//                                   if (actIcon === "eye" && m.href) { setDetailHref(m.href); setDetailRow(m.row); return; }
//                                   if (m.href) {
//                                     if (actIcon === "pencil") { window.open(m.href, "_blank", "noopener"); return; }
//                                     router.push(m.href);
//                                   }
//                                 }}
//                               >
//                                 <Icon name={actIcon || 'eye'} size={verticalActions ? 10 : (cfg.compact ? 13 : 15)} />
//                                 {verticalActions && !cfg.actionIconOnly && <span>{actLabel}</span>}
//                               </button>
//                               );
//                             })}
//                           </span>
//                         ) : (
//                           <span className="inline-flex items-center gap-1.5">
//                             {(
//                               /* actionIcons may be a plain array, or a
//                                  function of the row when a particular record
//                                  shouldn't be offered every action - Business
//                                  Masters drops "delete" on the main branch, so
//                                  the button isn't shown for something the API
//                                  would refuse anyway. */
//                               typeof cfg.actionIcons === "function"
//                                 ? cfg.actionIcons(row) || []
//                                 : cfg.actionIcons || ["view", "edit", "delete"]
//                             ).filter((a) => (a === "edit" ? mayUpdate : a === "delete" ? mayDelete : true)).map((a) => {
//                               if (a === "view")
//                                 return (
//                                   <button
//                                     key={a}
//                                     className="act-btn act-blue"
//                                     title="View"
//                                     onClick={() => (cfg.viewModal || cfg.viewModalRender) ? setViewRow(row) : setDetailRow(row)}
//                                   >
//                                     <Icon name="eye" size={12} />
//                                   </button>
//                                 );
//                               if (a === "edit")
//                                 return (
//                                   <button
//                                     key={a}
//                                     className="act-btn act-amber"
//                                     title="Edit"
//                                     onClick={() => {
//                                       if (cfg.formMode === "modal") {
//                                         setEditRow(row);
//                                       } else {
//                                         /* Edit opens in a new browser tab (30-10-2026) */
//                                         window.open(base + "/" + row._id, "_blank", "noopener");
//                                       }
//                                     }}
//                                   >
//                                     <Icon name="pencil" size={12} />
//                                   </button>
//                                 );
//                               if (a === "print")
//                                 return (
//                                   <button
//                                     key={a}
//                                     className="act-btn act-blue"
//                                     title="Print"
//                                     /* window.print() here prints the LIST,
//                                        which globals.css blanks at print time
//                                        (only .print-doc is visible). A screen
//                                        that has a real print page names it in
//                                        cfg.printHref; the old behaviour stays
//                                        for any list that does not. */
//                                     onClick={() => (cfg.printHref
//                                       ? router.push(cfg.printHref(row))
//                                       : window.print())}
//                                   >
//                                     <Icon name="file" size={12} />
//                                   </button>
//                                 );
//                               return (
//                                 <button
//                                   key={a}
//                                   className="act-btn act-red"
//                                   title="Delete"
//                                   onClick={() => remove(row._id)}
//                                 >
//                                   <Icon name="trash" size={12} />
//                                 </button>
//                               );
//                             })}
//                             {cfg.actionExtraButton && (
//                               <button
//                                 className="btn h-6 px-2 text-[11px]"
//                                 onClick={() => window.print()}
//                               >
//                                 <Icon name="file" size={11} />{" "}
//                                 {cfg.actionExtraButton}
//                               </button>
//                             )}
//                           </span>
//                         )}
//                       </td>
//                     );
//                     return (
//                       <tr key={row._id}>
//                         {actionPos === "left" && actions}
//                         {cfg.serialNumber && <td>{(page - 1) * (numberedPager ? (perPage || state.perPage || PER_PAGE) : PER_PAGE) + rowIndex + 1}</td>}
//                         {visible.map((c, i) => (
//                           <td
//                             key={c.t + i}
//                             className={c.tdClass}
//                             style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
//                           >{cellValue(row, c)}</td>
//                         ))}
//                         {actionPos === "right" && actions}
//                       </tr>
//                     );
//                   })}
//               </tbody>
//             </table>
//           </div>
 
//           {numberedPager ? (
//             <NumberedPager
//               page={state.page}
//               pages={state.pages}
//               total={state.total}
//               shown={state.rows.length}
//               perPage={perPage || state.perPage || PER_PAGE}
//               onPage={setPage}
//               onPerPage={(n) => { setPerPage(n); setPage(1); }}
//             />
//           ) : (
//           <div className="flex items-center pt-3 text-[13px] text-cell">
//             <span>
//               Page <b className="text-brand-link">{state.page}</b> of{" "}
//               {state.pages}
//             </span>
//             <span className="flex-1" />
//             <span className="flex gap-2">
//               {/* arrows rather than "Previous" / "Next" text; the words stay
//                   as the tooltip and the screen-reader label */}
//               <button
//                 className="btn !px-2.5"
//                 title="Previous"
//                 aria-label="Previous page"
//                 disabled={state.page <= 1}
//                 onClick={() => setPage((p) => p - 1)}
//               >
//                 <Icon name="chevL" size={16} />
//               </button>
//               <button
//                 className="btn !px-2.5"
//                 title="Next"
//                 aria-label="Next page"
//                 disabled={state.page >= state.pages}
//                 onClick={() => setPage((p) => p + 1)}
//               >
//                 <Icon name="chevR" size={16} />
//               </button>
//             </span>
//           </div>
//           )}
//         </div>
//       </div>
//       {/* A SCREEN'S OWN VIEW POPUP. cfg.viewModal above is the Goods Received
//           Return preview and is written around that document's own fields -
//           vendor, GRT number - so it cannot show anything else. Rather than
//           teach it a second shape, a screen can hand over a renderer and draw
//           the panel itself; Stock Adjustments does.

//           Only the backdrop is shared. Clicking it closes, and a click inside
//           is stopped so the panel does not close under the operator's own
//           hands. Lists that set neither keep routing to their [id] page. */}
//       {viewRow && cfg.viewModalRender && (
//         <div
//           className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
//           onMouseDown={() => setViewRow(null)}
//         >
//           <div className="my-4 w-full max-w-6xl" onMouseDown={(e) => e.stopPropagation()}>
//             {cfg.viewModalRender(viewRow, state.labels, () => setViewRow(null))}
//           </div>
//         </div>
//       )}

//       {viewRow && cfg.viewModal && (
//         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={() => setViewRow(null)}>
//           <div className="max-h-[90vh] w-full max-w-6xl overflow-auto rounded-lg bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
//             <div className="flex items-center border-b border-line px-5 py-3"><span className="card-title">Preview {cfg.title}</span><span className="flex-1" /><button type="button" className="btn btn-primary mr-2" onClick={() => window.print()}>Download / Print</button><button type="button" className="btn" onClick={() => setViewRow(null)}>Close</button></div>
//             <div className="grid grid-cols-1 gap-2 border-b border-line p-5 text-sm md:grid-cols-4"><div><b>Vendor:</b> {state.labels[String(viewRow.supplierId)] || viewRow.supplierName || '-'}</div><div><b>GRT No:</b> {viewRow.grtNo || '-'}</div><div><b>GRT Date:</b> {fmt('date', viewRow.grtDate)}</div><div><b>Total Qty:</b> {viewRow.qty || 0}</div>{['oldStock', 'vendorGstNo', 'grcNumber', 'vendorDocNo', 'vendorDocDate', 'purchaseGroupId', 'occasion', 'purchaseTermId', 'agentId', 'logisticId'].map((key) => <div key={key}><b>{key}:</b> {key.endsWith('Date') ? fmt('date', viewRow[key]) : key.endsWith('Id') ? (state.labels[String(viewRow[key])] || viewRow[key] || '-') : (viewRow[key] || '-')}</div>)}</div>
//             <div className="overflow-x-auto p-5"><table className="dt min-w-[1450px]"><thead><tr><th>SL.No</th><th>Barcode</th><th>Item Code</th><th>Item Name</th><th>HSN</th><th>Pur Rate</th><th>Final NET</th><th>Retail Price</th><th>Qty</th><th>GST %</th><th>Before GST</th><th>IGST Amount</th><th>CGST Amount</th><th>SGST Amount</th><th>Net Amount</th></tr></thead><tbody>{(() => { const items = Array.isArray(viewRow.items) ? viewRow.items : []; const totals = { qty: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0, net: 0 }; const rows = items.map((item, index) => { const qty = Number(item.qty) || 0; const finalNet = Number(item.finalNet || item.purRate) || 0; const taxable = finalNet * qty; const gstAmount = taxable * ((Number(item.gst) || 0) / 100); const amounts = { qty, taxable, igst: 0, cgst: gstAmount / 2, sgst: gstAmount / 2, net: taxable + gstAmount }; Object.keys(totals).forEach((key) => { totals[key] += amounts[key]; }); return <tr key={item._id || index}><td>{index + 1}</td><td>{item.barcodeGenerated || item.barcodeNo || '-'}</td><td>{item.itemCode || '-'}</td><td>{item.supplierDescription || item.itemName || item.printDescription || '-'}</td><td>{item.hsn || '-'}</td><td>{item.purRate || '-'}</td><td>{item.finalNet || '-'}</td><td>{item.retailPrice || item.offerPrice || '-'}</td><td>{qty.toFixed(2)}</td><td>{item.gst || 0}%</td><td>{taxable.toFixed(2)}</td><td>{amounts.igst.toFixed(2)}</td><td>{amounts.cgst.toFixed(2)}</td><td>{amounts.sgst.toFixed(2)}</td><td>{amounts.net.toFixed(2)}</td></tr>; }); if (!items.length) return <tr><td colSpan={15} className="dt-empty">No items selected.</td></tr>; return <>{rows}<tr className="font-semibold"><td colSpan={8}>Total</td><td>{totals.qty.toFixed(2)}</td><td>-</td><td>{totals.taxable.toFixed(2)}</td><td>{totals.igst.toFixed(2)}</td><td>{totals.cgst.toFixed(2)}</td><td>{totals.sgst.toFixed(2)}</td><td>{totals.net.toFixed(2)}</td></tr></>; })()}</tbody></table></div>
//           </div>
//         </div>
//       )}

//       {/* ------------------------------------------- record preview --- */}
//       {/* Every column the screen defines, hidden ones included: the dialog
//           is where you go to see what the table is not showing. cellValue is
//           the table's own renderer, so a pill, a date or a resolved
//           reference reads here exactly as it does in the row. */}
//       <Modal
//         open={Boolean(detailRow)}
//         size="lg"
//         title={(cfg.title || "Record") + " details"}
//         onClose={() => { setDetailRow(null); setDetailHref(null); }}
//         footer={
//           <>
//             {detailHref && (
//               <button type="button" className="btn" onClick={() => { const h = detailHref; setDetailRow(null); setDetailHref(null); router.push(h); }}>
//                 Open full page
//               </button>
//             )}
//             <button type="button" className="btn btn-primary" onClick={() => { setDetailRow(null); setDetailHref(null); }}>
//               Close
//             </button>
//           </>
//         }
//       >
//         {detailRow && (
//           <>
//             {/* The columns first, in the screen's own order and through its
//                 own renderer, so a pill, a date or a resolved reference reads
//                 here exactly as it does in the row. */}
//             <dl className="rec-grid">
//               {columns.map((c, i) => (
//                 <div key={c.t + i} className="rec-row">
//                   <dt className="rec-k">{c.t}</dt>
//                   <dd className="rec-v">
//                     {cellValue(detailRow, c) || <span className="rec-empty">&mdash;</span>}
//                   </dd>
//                 </div>
//               ))}
//             </dl>

//             {/* Then everything else the record carries. The table shows what
//                 a list needs; this is where the rest of the record lives. */}
//             {extraFields(detailRow).length > 0 && (
//               <>
//                 <p className="rec-more">Other details</p>
//                 <dl className="rec-grid">
//                   {extraFields(detailRow).map(([k, v]) => (
//                     <div key={k} className="rec-row">
//                       <dt className="rec-k">{humanKey(k)}</dt>
//                       <dd className="rec-v">{v}</dd>
//                     </div>
//                   ))}
//                 </dl>
//               </>
//             )}
//           </>
//         )}
//       </Modal>

//       {/* ------------------------------------------ delete, confirmed --- */}
//       <ConfirmDialog
//         open={Boolean(pendingDelete)}
//         recordName={pendingDelete ? rowLabel(pendingDelete) : ""}
//         busy={deleting}
//         error={deleteError}
//         onCancel={() => { setPendingDelete(null); setDeleteError(""); }}
//         onConfirm={confirmDelete}
//       />

//     </>
//   );
// }










// // // // // "use client";
// // // // // import { useCallback, useEffect, useState } from "react";
// // // // // import { useRouter } from "next/navigation";
// // // // // import Icon from "./Icon";
// // // // // import Toolbar from "./Toolbar";
// // // // // import ModalForm from "./ModalForm";
// // // // // import FilterPanel from "./FilterPanel";
// // // // // import { useScope } from "./ScopeContext";
// // // // // import { fmt, toCsv, toXlsHtml, download, printTable } from "@/lib/format";

// // // // // /* ==========================================================================
// // // // //    Generic list card.

// // // // //    The page passes its own cfg - columns, endpoint, base path. There is no
// // // // //    registry lookup here any more; `cfg.endpoint` points at that resource's
// // // // //    own REST route (/api/business, /api/ledger, ...).

// // // // //    ========================================================================== */

// // // // // /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
// // // // //    GRC Print here; other lists fall back to a single Edit entry. */
// // // // // function ActionMenu({ items, open, onToggle, onGo }) {
// // // // //   return (
// // // // //     <span
// // // // //       className="relative inline-block"
// // // // //       onClick={(e) => e.stopPropagation()}
// // // // //     >
// // // // //       <button
// // // // //         type="button"
// // // // //         className="h-[26px] cursor-pointer rounded border-0 bg-brand px-2.5 text-xs text-white"
// // // // //         onClick={onToggle}
// // // // //       >
// // // // //         Action &#9662;
// // // // //       </button>

// // // // //       {open && (
// // // // //         <span className="absolute left-0 top-[28px] z-30 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop">
// // // // //           {items.map((m, i) => (
// // // // //             <button
// // // // //               key={m.label}
// // // // //               type="button"
// // // // //               onClick={() => onGo(m.href)}
// // // // //               className={
// // // // //                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
// // // // //                 (i > 0 ? "border-t border-line" : "")
// // // // //               }
// // // // //             >
// // // // //               <Icon name={m.icon} size={14} />
// // // // //               {m.label}
// // // // //             </button>
// // // // //           ))}
// // // // //         </span>
// // // // //       )}
// // // // //     </span>
// // // // //   );
// // // // // }

// // // // // export default function ListView({ cfg, slug }) {
// // // // //   const router = useRouter();
// // // // //   const { business, location, finYear } = useScope();
// // // // //   const [state, setState] = useState({
// // // // //     rows: [],
// // // // //     labels: {},
// // // // //     page: 1,
// // // // //     pages: 1,
// // // // //     total: 0,
// // // // //   });
// // // // //   const [search, setSearch] = useState("");
// // // // //   const [hidden, setHidden] = useState([]);
// // // // //   const [loading, setLoading] = useState(true);
// // // // //   const [page, setPage] = useState(1);
// // // // //   const [modal, setModal] = useState(false);
// // // // //   const [filters, setFilters] = useState({});
// // // // //   const [menuFor, setMenuFor] = useState(null);

// // // // //   /* close the open Action menu on any outside click */
// // // // //   useEffect(() => {
// // // // //     if (!menuFor) return;
// // // // //     const close = () => setMenuFor(null);
// // // // //     document.addEventListener("click", close);
// // // // //     return () => document.removeEventListener("click", close);
// // // // //   }, [menuFor]);

// // // // //   const columns = cfg.columns || [];
// // // // //   const actionPos = cfg.actionPosition || "right";
// // // // //   const actionVariant = cfg.actionVariant || "icons";

// // // // //   const slugPath = cfg.slugPath || slug;
// // // // //   const base = (cfg.basePath || "/admin/setting/") + slugPath;

// // // // //   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;

// // // // //   const load = useCallback(async () => {
// // // // //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// // // // //       setLoading(false);
// // // // //       return;
// // // // //     }
// // // // //     setLoading(true);

// // // // //     const qs = new URLSearchParams({
// // // // //       page: String(page),
// // // // //       search,
// // // // //       business: business || "",
// // // // //       location: location || "",
// // // // //       finYear: finYear || "",
// // // // //     });
// // // // //     Object.entries(filters).forEach(([k, v]) => {
// // // // //       if (v) qs.set(k, v);
// // // // //     });

// // // // //     const url = cfg.endpoint + "?" + qs;

// // // // //     try {
// // // // //       const r = await fetch(url);
// // // // //       const d = await r.json();
// // // // //       setState({
// // // // //         rows: d.rows || [],
// // // // //         labels: d.labels || {},
// // // // //         page: d.page || 1,
// // // // //         pages: d.pages || 1,
// // // // //         total: d.total || 0,
// // // // //       });
// // // // //     } finally {
// // // // //       setLoading(false);
// // // // //     }
// // // // //   }, [
// // // // //     cfg.endpoint,
// // // // //     slugPath,
// // // // //     page,
// // // // //     search,
// // // // //     business,
// // // // //     location,
// // // // //     finYear,
// // // // //     filters,
// // // // //     cfg.searchOnly,
// // // // //   ]);

// // // // //   useEffect(() => {
// // // // //     load();
// // // // //   }, [load]);
// // // // //   useEffect(() => {
// // // // //     setPage(1);
// // // // //   }, [slugPath, search, business, location, finYear]);

// // // // //   const visible = columns.filter((c) => !hidden.includes(c.t));

// // // // //   const cellValue = (row, col) => {
// // // // //     const raw = row[col.k];
// // // // //     if (col.f === "pill") {
// // // // //       const v = String(raw || "");
// // // // //       if (!v) return "";
// // // // //       return (
// // // // //         <span
// // // // //           className={
// // // // //             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
// // // // //           }
// // // // //         >
// // // // //           {v}
// // // // //         </span>
// // // // //       );
// // // // //     }
// // // // //     if (col.f === "dash") return raw ? String(raw) : "\u2014";
// // // // //     return fmt(col.f, raw, state.labels);
// // // // //   };

// // // // //   const exportRows = () =>
// // // // //     state.rows.map((r) =>
// // // // //       visible.map((c) => {
// // // // //         if (c.f === "pill") return String(r[c.k] || "");
// // // // //         if (c.f === "dash") return r[c.k] ? String(r[c.k]) : "";
// // // // //         return fmt(c.f, r[c.k], state.labels);
// // // // //       }),
// // // // //     );
// // // // //   const exportHeaders = () => visible.map((c) => c.t);
// // // // //   const fileBase = String(slugPath).replace(/\//g, "-");

// // // // //   async function remove(id) {
// // // // //     if (!window.confirm("Delete this record?")) return;
// // // // //     await fetch(cfg.endpoint + "/" + id, { method: "DELETE" });
// // // // //     load();
// // // // //   }

// // // // //   return (
// // // // //     <>
// // // // //       {cfg.aboveCardButton && (
// // // // //         <button type="button" className="btn btn-primary mb-3">
// // // // //           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
// // // // //         </button>
// // // // //       )}

// // // // //       {cfg.filters && (
// // // // //         <FilterPanel
// // // // //           filters={cfg.filters}
// // // // //           onSearch={(f) => {
// // // // //             setPage(1);
// // // // //             setFilters(f);
// // // // //           }}
// // // // //         />
// // // // //       )}

// // // // //       {modal && (
// // // // //         <ModalForm
// // // // //           cfg={cfg}
// // // // //           slug={slugPath}
// // // // //           onClose={() => setModal(false)}
// // // // //           onSaved={() => {
// // // // //             setModal(false);
// // // // //             load();
// // // // //           }}
// // // // //         />
// // // // //       )}

// // // // //       <div className="card">
// // // // //         <div className="card-head">
// // // // //           <span className="card-title">{cfg.title}</span>
// // // // //           <span className="flex-1" />
// // // // //           {cfg.extraAction && (
// // // // //             <button
// // // // //               type="button"
// // // // //               className="btn btn-primary"
// // // // //               onClick={() => router.push(cfg.extraAction.href)}
// // // // //             >
// // // // //               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
// // // // //               {cfg.extraAction.label}
// // // // //             </button>
// // // // //           )}
// // // // //           {cfg.showRefresh !== false && (
// // // // //             <button type="button" className="btn btn-ghost" onClick={load}>
// // // // //               <Icon name="refresh" size={14} /> Refresh
// // // // //             </button>
// // // // //           )}
// // // // //         </div>

// // // // //         <div className="card-body">
// // // // //           <Toolbar
// // // // //             columns={columns}
// // // // //             hidden={hidden}
// // // // //             onToggleColumn={(t) =>
// // // // //               setHidden((h) =>
// // // // //                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
// // // // //               )
// // // // //             }
// // // // //             search={search}
// // // // //             onSearch={setSearch}
// // // // //             onAdd={() => {
// // // // //               if (cfg.formMode === "modal") return setModal(true);
// // // // //               if (cfg.addHref) return router.push(cfg.addHref);
// // // // //               return router.push(base + "/add");
// // // // //             }}
// // // // //             showAdd={cfg.showAdd !== false}
// // // // //             showCsv={cfg.showCsv !== false}
// // // // //             onExportCsv={() =>
// // // // //               download(
// // // // //                 fileBase + ".csv",
// // // // //                 toCsv(exportHeaders(), exportRows()),
// // // // //                 "text/csv",
// // // // //               )
// // // // //             }
// // // // //             onExportExcel={() =>
// // // // //               download(
// // // // //                 fileBase + ".xls",
// // // // //                 toXlsHtml(cfg.title, exportHeaders(), exportRows()),
// // // // //                 "application/vnd.ms-excel",
// // // // //               )
// // // // //             }
// // // // //             onExportPdf={() =>
// // // // //               printTable(cfg.title, exportHeaders(), exportRows())
// // // // //             }
// // // // //           />

// // // // //           <div className="mt-3 overflow-x-auto">
// // // // //             <table className="dt">
// // // // //               <thead>
// // // // //                 <tr>
// // // // //                   {actionPos === "left" && <th>Action</th>}
// // // // //                   {visible.map((c, i) => (
// // // // //                     <th key={c.t + i}>{c.t}</th>
// // // // //                   ))}
// // // // //                   {actionPos === "right" && <th>Action</th>}
// // // // //                 </tr>
// // // // //               </thead>
// // // // //               <tbody>
// // // // //                 {loading && (
// // // // //                   <tr>
// // // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // // //                       <span className="spin" />
// // // // //                     </td>
// // // // //                   </tr>
// // // // //                 )}
// // // // //                 {!loading && !searched && (
// // // // //                   <tr>
// // // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // // //                       Use the filter above to search.
// // // // //                     </td>
// // // // //                   </tr>
// // // // //                 )}
// // // // //                 {!loading && searched && state.rows.length === 0 && (
// // // // //                   <tr>
// // // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // // //                       No Data..
// // // // //                     </td>
// // // // //                   </tr>
// // // // //                 )}
// // // // //                 {!loading &&
// // // // //                   state.rows.map((row) => {
// // // // //                     const actions = (
// // // // //                       <td>
// // // // //                         {actionVariant === "dropdown" ? (
// // // // //                           <ActionMenu
// // // // //                             items={(
// // // // //                               cfg.actionMenu || [
// // // // //                                 {
// // // // //                                   label: "Edit",
// // // // //                                   icon: "pencil",
// // // // //                                   to: (r) => base + "/" + r._id,
// // // // //                                 },
// // // // //                               ]
// // // // //                             ).map((m) => ({ ...m, href: m.to(row) }))}
// // // // //                             open={menuFor === row._id}
// // // // //                             onToggle={() =>
// // // // //                               setMenuFor((m) =>
// // // // //                                 m === row._id ? null : row._id,
// // // // //                               )
// // // // //                             }
// // // // //                             onGo={(href) => {
// // // // //                               setMenuFor(null);
// // // // //                               router.push(href);
// // // // //                             }}
// // // // //                           />
// // // // //                         ) : (
// // // // //                           <span className="inline-flex items-center gap-1.5">
// // // // //                             {(
// // // // //                               cfg.actionIcons || ["view", "edit", "delete"]
// // // // //                             ).map((a) => {
// // // // //                               if (a === "view")
// // // // //                                 return (
// // // // //                                   <button
// // // // //                                     key={a}
// // // // //                                     className="act-btn bg-[#2b7fd4]"
// // // // //                                     title="View"
// // // // //                                     onClick={() =>
// // // // //                                       router.push(base + "/" + row._id)
// // // // //                                     }
// // // // //                                   >
// // // // //                                     <Icon name="eye" size={12} />
// // // // //                                   </button>
// // // // //                                 );
// // // // //                               if (a === "edit")
// // // // //                                 return (
// // // // //                                   <button
// // // // //                                     key={a}
// // // // //                                     className="act-btn bg-warnyellow"
// // // // //                                     title="Edit"
// // // // //                                     onClick={() =>
// // // // //                                       router.push(base + "/" + row._id)
// // // // //                                     }
// // // // //                                   >
// // // // //                                     <Icon name="pencil" size={12} />
// // // // //                                   </button>
// // // // //                                 );
// // // // //                               if (a === "print")
// // // // //                                 return (
// // // // //                                   <button
// // // // //                                     key={a}
// // // // //                                     className="act-btn bg-[#2b7fd4]"
// // // // //                                     title="Print"
// // // // //                                     onClick={() => window.print()}
// // // // //                                   >
// // // // //                                     <Icon name="file" size={12} />
// // // // //                                   </button>
// // // // //                                 );
// // // // //                               return (
// // // // //                                 <button
// // // // //                                   key={a}
// // // // //                                   className="act-btn bg-danger"
// // // // //                                   title="Delete"
// // // // //                                   onClick={() => remove(row._id)}
// // // // //                                 >
// // // // //                                   <Icon name="trash" size={12} />
// // // // //                                 </button>
// // // // //                               );
// // // // //                             })}
// // // // //                             {cfg.actionExtraButton && (
// // // // //                               <button
// // // // //                                 className="btn h-6 px-2 text-[11px]"
// // // // //                                 onClick={() => window.print()}
// // // // //                               >
// // // // //                                 <Icon name="file" size={11} />{" "}
// // // // //                                 {cfg.actionExtraButton}
// // // // //                               </button>
// // // // //                             )}
// // // // //                           </span>
// // // // //                         )}
// // // // //                       </td>
// // // // //                     );
// // // // //                     return (
// // // // //                       <tr key={row._id}>
// // // // //                         {actionPos === "left" && actions}
// // // // //                         {visible.map((c, i) => (
// // // // //                           <td key={c.t + i}>{cellValue(row, c)}</td>
// // // // //                         ))}
// // // // //                         {actionPos === "right" && actions}
// // // // //                       </tr>
// // // // //                     );
// // // // //                   })}
// // // // //               </tbody>
// // // // //             </table>
// // // // //           </div>

// // // // //           <div className="flex items-center pt-3 text-[13px] text-cell">
// // // // //             <span>
// // // // //               Page <b className="text-brand-link">{state.page}</b> of{" "}
// // // // //               {state.pages}
// // // // //             </span>
// // // // //             <span className="flex-1" />
// // // // //             <span className="flex gap-2">
// // // // //               <button
// // // // //                 className="btn"
// // // // //                 disabled={state.page <= 1}
// // // // //                 onClick={() => setPage((p) => p - 1)}
// // // // //               >
// // // // //                 Previous
// // // // //               </button>
// // // // //               <button
// // // // //                 className="btn"
// // // // //                 disabled={state.page >= state.pages}
// // // // //                 onClick={() => setPage((p) => p + 1)}
// // // // //               >
// // // // //                 Next
// // // // //               </button>
// // // // //             </span>
// // // // //           </div>
// // // // //         </div>
// // // // //       </div>
// // // // //     </>
// // // // //   );
// // // // // }







// // // // "use client";
// // // // import { useCallback, useEffect, useState } from "react";
// // // // import { useRouter } from "next/navigation";
// // // // import Icon from "./Icon";
// // // // import Toolbar from "./Toolbar";
// // // // import ModalForm from "./ModalForm";
// // // // import FilterPanel from "./FilterPanel";
// // // // import { useScope } from "./ScopeContext";
// // // // import { fmt, toCsv, toXlsHtml, download, printTable } from "@/lib/format";

// // // // /* ==========================================================================
// // // //    Generic list card.

// // // //    The page passes its own cfg - columns, endpoint, base path. There is no
// // // //    registry lookup here any more; `cfg.endpoint` points at that resource's
// // // //    own REST route (/api/business, /api/ledger, ...).

// // // //    ========================================================================== */

// // // // /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
// // // //    GRC Print here; other lists fall back to a single Edit entry. */
// // // // function ActionMenu({ items, open, onToggle, onGo }) {
// // // //   return (
// // // //     <span
// // // //       className="relative inline-block"
// // // //       onClick={(e) => e.stopPropagation()}
// // // //     >
// // // //       <button
// // // //         type="button"
// // // //         className="h-[26px] cursor-pointer rounded border-0 bg-brand px-2.5 text-xs text-white"
// // // //         onClick={onToggle}
// // // //       >
// // // //         Action &#9662;
// // // //       </button>

// // // //       {open && (
// // // //         <span className="absolute left-0 top-[28px] z-30 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop">
// // // //           {items.map((m, i) => (
// // // //             <button
// // // //               key={m.label}
// // // //               type="button"
// // // //               onClick={() => onGo(m.href)}
// // // //               className={
// // // //                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
// // // //                 (i > 0 ? "border-t border-line" : "")
// // // //               }
// // // //             >
// // // //               <Icon name={m.icon} size={14} />
// // // //               {m.label}
// // // //             </button>
// // // //           ))}
// // // //         </span>
// // // //       )}
// // // //     </span>
// // // //   );
// // // // }

// // // // export default function ListView({ cfg, slug }) {
// // // //   const router = useRouter();
// // // //   const { business, location, finYear } = useScope();
// // // //   const [state, setState] = useState({
// // // //     rows: [],
// // // //     labels: {},
// // // //     page: 1,
// // // //     pages: 1,
// // // //     total: 0,
// // // //   });
// // // //   const [search, setSearch] = useState("");
// // // //   const [hidden, setHidden] = useState([]);
// // // //   const [loading, setLoading] = useState(true);
// // // //   const [page, setPage] = useState(1);
// // // //   const [modal, setModal] = useState(false);
// // // //   const [filters, setFilters] = useState({});
// // // //   const [menuFor, setMenuFor] = useState(null);

// // // //   /* close the open Action menu on any outside click */
// // // //   useEffect(() => {
// // // //     if (!menuFor) return;
// // // //     const close = () => setMenuFor(null);
// // // //     document.addEventListener("click", close);
// // // //     return () => document.removeEventListener("click", close);
// // // //   }, [menuFor]);

// // // //   const columns = cfg.columns || [];
// // // //   const actionPos = cfg.actionPosition || "right";
// // // //   const actionVariant = cfg.actionVariant || "icons";

// // // //   const slugPath = cfg.slugPath || slug;
// // // //   const base = (cfg.basePath || "/admin/setting/") + slugPath;

// // // //   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;

// // // //   const load = useCallback(async () => {
// // // //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// // // //       setLoading(false);
// // // //       return;
// // // //     }
// // // //     setLoading(true);

// // // //     const qs = new URLSearchParams({
// // // //       page: String(page),
// // // //       search,
// // // //       business: business || "",
// // // //       location: location || "",
// // // //       finYear: finYear || "",
// // // //     });
// // // //     Object.entries(filters).forEach(([k, v]) => {
// // // //       if (v) qs.set(k, v);
// // // //     });

// // // //     const url = cfg.endpoint + "?" + qs;

// // // //     try {
// // // //       const r = await fetch(url);
// // // //       const d = await r.json();
// // // //       setState({
// // // //         rows: d.rows || [],
// // // //         labels: d.labels || {},
// // // //         page: d.page || 1,
// // // //         pages: d.pages || 1,
// // // //         total: d.total || 0,
// // // //       });
// // // //     } finally {
// // // //       setLoading(false);
// // // //     }
// // // //   }, [
// // // //     cfg.endpoint,
// // // //     slugPath,
// // // //     page,
// // // //     search,
// // // //     business,
// // // //     location,
// // // //     finYear,
// // // //     filters,
// // // //     cfg.searchOnly,
// // // //   ]);

// // // //   useEffect(() => {
// // // //     load();
// // // //   }, [load]);
// // // //   useEffect(() => {
// // // //     setPage(1);
// // // //   }, [slugPath, search, business, location, finYear]);

// // // //   const visible = columns.filter((c) => !hidden.includes(c.t));

// // // //   const cellValue = (row, col) => {
// // // //     const raw = row[col.k];
// // // //     let content;

// // // //     if (col.f === "pill") {
// // // //       const v = String(raw || "");
// // // //       content = v ? (
// // // //         <span
// // // //           className={
// // // //             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
// // // //           }
// // // //         >
// // // //           {v}
// // // //         </span>
// // // //       ) : (
// // // //         ""
// // // //       );
// // // //     } else if (col.f === "dash") {
// // // //       content = raw ? String(raw) : "\u2014";
// // // //     } else {
// // // //       content = fmt(col.f, raw, state.labels);
// // // //     }

// // // //     /* Optional inline label after the value - `badge` is a function on the
// // // //        column that receives the whole row, so it can key off any field, not
// // // //        just this column's. Business Masters uses it to mark the main branch.
// // // //        Returns null for rows that shouldn't carry one. */
// // // //     const badge = col.badge ? col.badge(row) : null;
// // // //     if (!badge) return content;

// // // //     return (
// // // //       <span className="inline-flex flex-wrap items-center gap-2">
// // // //         {content}
// // // //         <span
// // // //           className={
// // // //             "pill " + (badge.tone === "green" ? "pill-green" : "pill-grey")
// // // //           }
// // // //         >
// // // //           {badge.label}
// // // //         </span>
// // // //       </span>
// // // //     );
// // // //   };

// // // //   const exportRows = () =>
// // // //     state.rows.map((r) =>
// // // //       visible.map((c) => {
// // // //         if (c.f === "pill") return String(r[c.k] || "");
// // // //         if (c.f === "dash") return r[c.k] ? String(r[c.k]) : "";
// // // //         return fmt(c.f, r[c.k], state.labels);
// // // //       }),
// // // //     );
// // // //   const exportHeaders = () => visible.map((c) => c.t);
// // // //   const fileBase = String(slugPath).replace(/\//g, "-");

// // // //   async function remove(id) {
// // // //     if (!window.confirm("Delete this record?")) return;
// // // //     const r = await fetch(cfg.endpoint + "/" + id, { method: "DELETE" });
// // // //     /* A refused delete used to look identical to a successful one - the row
// // // //        simply stayed. Business Masters now returns 409 for the main branch. */
// // // //     if (!r.ok) {
// // // //       const d = await r.json().catch(() => ({}));
// // // //       window.alert(d.error || "Could not delete this record.");
// // // //       return;
// // // //     }
// // // //     load();
// // // //   }

// // // //   return (
// // // //     <>
// // // //       {cfg.aboveCardButton && (
// // // //         <button type="button" className="btn btn-primary mb-3">
// // // //           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
// // // //         </button>
// // // //       )}

// // // //       {cfg.filters && (
// // // //         <FilterPanel
// // // //           filters={cfg.filters}
// // // //           onSearch={(f) => {
// // // //             setPage(1);
// // // //             setFilters(f);
// // // //           }}
// // // //         />
// // // //       )}

// // // //       {modal && (
// // // //         <ModalForm
// // // //           cfg={cfg}
// // // //           slug={slugPath}
// // // //           onClose={() => setModal(false)}
// // // //           onSaved={() => {
// // // //             setModal(false);
// // // //             load();
// // // //           }}
// // // //         />
// // // //       )}

// // // //       <div className="card">
// // // //         <div className="card-head">
// // // //           <span className="card-title">{cfg.title}</span>
// // // //           <span className="flex-1" />
// // // //           {cfg.extraAction && (
// // // //             <button
// // // //               type="button"
// // // //               className="btn btn-primary"
// // // //               onClick={() => router.push(cfg.extraAction.href)}
// // // //             >
// // // //               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
// // // //               {cfg.extraAction.label}
// // // //             </button>
// // // //           )}
// // // //           {cfg.showRefresh !== false && (
// // // //             <button type="button" className="btn btn-ghost" onClick={load}>
// // // //               <Icon name="refresh" size={14} /> Refresh
// // // //             </button>
// // // //           )}
// // // //         </div>

// // // //         <div className="card-body">
// // // //           <Toolbar
// // // //             columns={columns}
// // // //             hidden={hidden}
// // // //             onToggleColumn={(t) =>
// // // //               setHidden((h) =>
// // // //                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
// // // //               )
// // // //             }
// // // //             search={search}
// // // //             onSearch={setSearch}
// // // //             onAdd={() => {
// // // //               if (cfg.formMode === "modal") return setModal(true);
// // // //               if (cfg.addHref) return router.push(cfg.addHref);
// // // //               return router.push(base + "/add");
// // // //             }}
// // // //             showAdd={cfg.showAdd !== false}
// // // //             showCsv={cfg.showCsv !== false}
// // // //             onExportCsv={() =>
// // // //               download(
// // // //                 fileBase + ".csv",
// // // //                 toCsv(exportHeaders(), exportRows()),
// // // //                 "text/csv",
// // // //               )
// // // //             }
// // // //             onExportExcel={() =>
// // // //               download(
// // // //                 fileBase + ".xls",
// // // //                 toXlsHtml(cfg.title, exportHeaders(), exportRows()),
// // // //                 "application/vnd.ms-excel",
// // // //               )
// // // //             }
// // // //             onExportPdf={() =>
// // // //               printTable(cfg.title, exportHeaders(), exportRows())
// // // //             }
// // // //           />

// // // //           <div className="mt-3 overflow-x-auto">
// // // //             <table className="dt">
// // // //               <thead>
// // // //                 <tr>
// // // //                   {actionPos === "left" && <th>Action</th>}
// // // //                   {visible.map((c, i) => (
// // // //                     <th key={c.t + i}>{c.t}</th>
// // // //                   ))}
// // // //                   {actionPos === "right" && <th>Action</th>}
// // // //                 </tr>
// // // //               </thead>
// // // //               <tbody>
// // // //                 {loading && (
// // // //                   <tr>
// // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // //                       <span className="spin" />
// // // //                     </td>
// // // //                   </tr>
// // // //                 )}
// // // //                 {!loading && !searched && (
// // // //                   <tr>
// // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // //                       Use the filter above to search.
// // // //                     </td>
// // // //                   </tr>
// // // //                 )}
// // // //                 {!loading && searched && state.rows.length === 0 && (
// // // //                   <tr>
// // // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // // //                       No Data..
// // // //                     </td>
// // // //                   </tr>
// // // //                 )}
// // // //                 {!loading &&
// // // //                   state.rows.map((row) => {
// // // //                     const actions = (
// // // //                       <td>
// // // //                         {actionVariant === "dropdown" ? (
// // // //                           <ActionMenu
// // // //                             items={(
// // // //                               cfg.actionMenu || [
// // // //                                 {
// // // //                                   label: "Edit",
// // // //                                   icon: "pencil",
// // // //                                   to: (r) => base + "/" + r._id,
// // // //                                 },
// // // //                               ]
// // // //                             ).map((m) => ({ ...m, href: m.to(row) }))}
// // // //                             open={menuFor === row._id}
// // // //                             onToggle={() =>
// // // //                               setMenuFor((m) =>
// // // //                                 m === row._id ? null : row._id,
// // // //                               )
// // // //                             }
// // // //                             onGo={(href) => {
// // // //                               setMenuFor(null);
// // // //                               router.push(href);
// // // //                             }}
// // // //                           />
// // // //                         ) : (
// // // //                           <span className="inline-flex items-center gap-1.5">
// // // //                             {(
// // // //                               cfg.actionIcons || ["view", "edit", "delete"]
// // // //                             ).map((a) => {
// // // //                               if (a === "view")
// // // //                                 return (
// // // //                                   <button
// // // //                                     key={a}
// // // //                                     className="act-btn bg-[#2b7fd4]"
// // // //                                     title="View"
// // // //                                     onClick={() =>
// // // //                                       router.push(base + "/" + row._id)
// // // //                                     }
// // // //                                   >
// // // //                                     <Icon name="eye" size={12} />
// // // //                                   </button>
// // // //                                 );
// // // //                               if (a === "edit")
// // // //                                 return (
// // // //                                   <button
// // // //                                     key={a}
// // // //                                     className="act-btn bg-warnyellow"
// // // //                                     title="Edit"
// // // //                                     onClick={() =>
// // // //                                       router.push(base + "/" + row._id)
// // // //                                     }
// // // //                                   >
// // // //                                     <Icon name="pencil" size={12} />
// // // //                                   </button>
// // // //                                 );
// // // //                               if (a === "print")
// // // //                                 return (
// // // //                                   <button
// // // //                                     key={a}
// // // //                                     className="act-btn bg-[#2b7fd4]"
// // // //                                     title="Print"
// // // //                                     onClick={() => window.print()}
// // // //                                   >
// // // //                                     <Icon name="file" size={12} />
// // // //                                   </button>
// // // //                                 );
// // // //                               return (
// // // //                                 <button
// // // //                                   key={a}
// // // //                                   className="act-btn bg-danger"
// // // //                                   title="Delete"
// // // //                                   onClick={() => remove(row._id)}
// // // //                                 >
// // // //                                   <Icon name="trash" size={12} />
// // // //                                 </button>
// // // //                               );
// // // //                             })}
// // // //                             {cfg.actionExtraButton && (
// // // //                               <button
// // // //                                 className="btn h-6 px-2 text-[11px]"
// // // //                                 onClick={() => window.print()}
// // // //                               >
// // // //                                 <Icon name="file" size={11} />{" "}
// // // //                                 {cfg.actionExtraButton}
// // // //                               </button>
// // // //                             )}
// // // //                           </span>
// // // //                         )}
// // // //                       </td>
// // // //                     );
// // // //                     return (
// // // //                       <tr key={row._id}>
// // // //                         {actionPos === "left" && actions}
// // // //                         {visible.map((c, i) => (
// // // //                           <td key={c.t + i}>{cellValue(row, c)}</td>
// // // //                         ))}
// // // //                         {actionPos === "right" && actions}
// // // //                       </tr>
// // // //                     );
// // // //                   })}
// // // //               </tbody>
// // // //             </table>
// // // //           </div>

// // // //           <div className="flex items-center pt-3 text-[13px] text-cell">
// // // //             <span>
// // // //               Page <b className="text-brand-link">{state.page}</b> of{" "}
// // // //               {state.pages}
// // // //             </span>
// // // //             <span className="flex-1" />
// // // //             <span className="flex gap-2">
// // // //               <button
// // // //                 className="btn"
// // // //                 disabled={state.page <= 1}
// // // //                 onClick={() => setPage((p) => p - 1)}
// // // //               >
// // // //                 Previous
// // // //               </button>
// // // //               <button
// // // //                 className="btn"
// // // //                 disabled={state.page >= state.pages}
// // // //                 onClick={() => setPage((p) => p + 1)}
// // // //               >
// // // //                 Next
// // // //               </button>
// // // //             </span>
// // // //           </div>
// // // //         </div>
// // // //       </div>
// // // //     </>
// // // //   );
// // // // }










// // // "use client";
// // // import { useCallback, useEffect, useState } from "react";
// // // import { useRouter } from "next/navigation";
// // // import Icon from "./Icon";
// // // import Toolbar from "./Toolbar";
// // // import ModalForm from "./ModalForm";
// // // import FilterPanel from "./FilterPanel";
// // // import { useScope } from "./ScopeContext";
// // // import { fmt, toCsv, toXlsHtml, download, printTable } from "@/lib/format";

// // // /* ==========================================================================
// // //    Generic list card.

// // //    The page passes its own cfg - columns, endpoint, base path. There is no
// // //    registry lookup here any more; `cfg.endpoint` points at that resource's
// // //    own REST route (/api/business, /api/ledger, ...).

// // //    ========================================================================== */

// // // /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
// // //    GRC Print here; other lists fall back to a single Edit entry. */
// // // function ActionMenu({ items, open, onToggle, onGo }) {
// // //   return (
// // //     <span
// // //       className="relative inline-block"
// // //       onClick={(e) => e.stopPropagation()}
// // //     >
// // //       <button
// // //         type="button"
// // //         className="h-[26px] cursor-pointer rounded border-0 bg-brand px-2.5 text-xs text-white"
// // //         onClick={onToggle}
// // //       >
// // //         Action &#9662;
// // //       </button>

// // //       {open && (
// // //         <span className="absolute left-0 top-[28px] z-30 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop">
// // //           {items.map((m, i) => (
// // //             <button
// // //               key={m.label}
// // //               type="button"
// // //               onClick={() => onGo(m.href)}
// // //               className={
// // //                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
// // //                 (i > 0 ? "border-t border-line" : "")
// // //               }
// // //             >
// // //               <Icon name={m.icon} size={14} />
// // //               {m.label}
// // //             </button>
// // //           ))}
// // //         </span>
// // //       )}
// // //     </span>
// // //   );
// // // }

// // // export default function ListView({ cfg, slug }) {
// // //   const router = useRouter();
// // //   const { business, location, finYear } = useScope();
// // //   const [state, setState] = useState({
// // //     rows: [],
// // //     labels: {},
// // //     page: 1,
// // //     pages: 1,
// // //     total: 0,
// // //   });
// // //   const [search, setSearch] = useState("");
// // //   const [hidden, setHidden] = useState([]);
// // //   const [loading, setLoading] = useState(true);
// // //   const [page, setPage] = useState(1);
// // //   const [modal, setModal] = useState(false);
// // //   const [filters, setFilters] = useState({});
// // //   const [menuFor, setMenuFor] = useState(null);

// // //   /* close the open Action menu on any outside click */
// // //   useEffect(() => {
// // //     if (!menuFor) return;
// // //     const close = () => setMenuFor(null);
// // //     document.addEventListener("click", close);
// // //     return () => document.removeEventListener("click", close);
// // //   }, [menuFor]);

// // //   const columns = cfg.columns || [];
// // //   const actionPos = cfg.actionPosition || "right";
// // //   const actionVariant = cfg.actionVariant || "icons";

// // //   const slugPath = cfg.slugPath || slug;
// // //   const base = (cfg.basePath || "/admin/setting/") + slugPath;

// // //   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;

// // //   const load = useCallback(async () => {
// // //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// // //       setLoading(false);
// // //       return;
// // //     }
// // //     setLoading(true);

// // //     const qs = new URLSearchParams({
// // //       page: String(page),
// // //       search,
// // //       business: business || "",
// // //       location: location || "",
// // //       finYear: finYear || "",
// // //     });
// // //     Object.entries(filters).forEach(([k, v]) => {
// // //       if (v) qs.set(k, v);
// // //     });

// // //     const url = cfg.endpoint + "?" + qs;

// // //     try {
// // //       const r = await fetch(url);
// // //       const d = await r.json();
// // //       setState({
// // //         rows: d.rows || [],
// // //         labels: d.labels || {},
// // //         page: d.page || 1,
// // //         pages: d.pages || 1,
// // //         total: d.total || 0,
// // //       });
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   }, [
// // //     cfg.endpoint,
// // //     slugPath,
// // //     page,
// // //     search,
// // //     business,
// // //     location,
// // //     finYear,
// // //     filters,
// // //     cfg.searchOnly,
// // //   ]);

// // //   useEffect(() => {
// // //     load();
// // //   }, [load]);
// // //   useEffect(() => {
// // //     setPage(1);
// // //   }, [slugPath, search, business, location, finYear]);

// // //   const visible = columns.filter((c) => !hidden.includes(c.t));

// // //   const cellValue = (row, col) => {
// // //     /* col.value lets a column derive its text from the whole row rather than
// // //        one key - e.g. showing a boolean status as Active / Inactive */
// // //     const raw = col.value ? col.value(row) : row[col.k];
// // //     let content;

// // //     if (col.f === "pill") {
// // //       const v = String(raw || "");
// // //       content = v ? (
// // //         <span
// // //           className={
// // //             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
// // //           }
// // //         >
// // //           {v}
// // //         </span>
// // //       ) : (
// // //         ""
// // //       );
// // //     } else if (col.f === "badges") {
// // //       /* an array rendered as pills - Freight Mode on the Transporter list.
// // //          col.tone(value) picks the colour; default grey. */
// // //       const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
// // //       content = list.length ? (
// // //         <span className="inline-flex flex-wrap gap-1">
// // //           {list.map((v) => (
// // //             <span key={v} className={"pill pill-" + (col.tone ? col.tone(v) : "blue")}>
// // //               {v}
// // //             </span>
// // //           ))}
// // //         </span>
// // //       ) : (
// // //         ""
// // //       );
// // //     } else if (col.f === "dash") {
// // //       content = raw ? String(raw) : "\u2014";
// // //     } else {
// // //       content = fmt(col.f, raw, state.labels);
// // //     }

// // //     /* Optional inline label after the value - `badge` is a function on the
// // //        column that receives the whole row, so it can key off any field, not
// // //        just this column's. Business Masters uses it to mark the main branch.
// // //        Returns null for rows that shouldn't carry one. */
// // //     const badge = col.badge ? col.badge(row) : null;
// // //     if (!badge) return content;

// // //     return (
// // //       <span className="inline-flex flex-wrap items-center gap-2">
// // //         {content}
// // //         <span
// // //           className={
// // //             "pill " + (badge.tone === "green" ? "pill-green" : "pill-grey")
// // //           }
// // //         >
// // //           {badge.label}
// // //         </span>
// // //       </span>
// // //     );
// // //   };

// // //   const exportRows = () =>
// // //     state.rows.map((r) =>
// // //       visible.map((c) => {
// // //         const v = c.value ? c.value(r) : r[c.k];
// // //         if (c.f === "pill") return String(v || "");
// // //         if (c.f === "dash") return v ? String(v) : "";
// // //         if (c.f === "badges") return Array.isArray(v) ? v.join(", ") : String(v ?? "");
// // //         return fmt(c.f, v, state.labels);
// // //       }),
// // //     );
// // //   const exportHeaders = () => visible.map((c) => c.t);
// // //   const fileBase = String(slugPath).replace(/\//g, "-");

// // //   async function remove(id) {
// // //     if (!window.confirm("Delete this record?")) return;
// // //     const r = await fetch(cfg.endpoint + "/" + id, { method: "DELETE" });
// // //     /* A refused delete used to look identical to a successful one - the row
// // //        simply stayed. Business Masters now returns 409 for the main branch. */
// // //     if (!r.ok) {
// // //       const d = await r.json().catch(() => ({}));
// // //       window.alert(d.error || "Could not delete this record.");
// // //       return;
// // //     }
// // //     load();
// // //   }

// // //   return (
// // //     <>
// // //       {cfg.aboveCardButton && (
// // //         <button type="button" className="btn btn-primary mb-3">
// // //           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
// // //         </button>
// // //       )}

// // //       {cfg.filters && (
// // //         <FilterPanel
// // //           filters={cfg.filters}
// // //           onSearch={(f) => {
// // //             setPage(1);
// // //             setFilters(f);
// // //           }}
// // //         />
// // //       )}

// // //       {modal && (
// // //         <ModalForm
// // //           cfg={cfg}
// // //           slug={slugPath}
// // //           onClose={() => setModal(false)}
// // //           onSaved={() => {
// // //             setModal(false);
// // //             load();
// // //           }}
// // //         />
// // //       )}

// // //       <div className="card">
// // //         <div className="card-head">
// // //           <span className="card-title">{cfg.title}</span>
// // //           <span className="flex-1" />
// // //           {cfg.extraAction && (
// // //             <button
// // //               type="button"
// // //               className="btn btn-primary"
// // //               onClick={() => router.push(cfg.extraAction.href)}
// // //             >
// // //               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
// // //               {cfg.extraAction.label}
// // //             </button>
// // //           )}
// // //           {cfg.showRefresh !== false && (
// // //             <button type="button" className="btn btn-ghost" onClick={load}>
// // //               <Icon name="refresh" size={14} /> Refresh
// // //             </button>
// // //           )}
// // //         </div>

// // //         <div className="card-body">
// // //           <Toolbar
// // //             columns={columns}
// // //             hidden={hidden}
// // //             onToggleColumn={(t) =>
// // //               setHidden((h) =>
// // //                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
// // //               )
// // //             }
// // //             search={search}
// // //             onSearch={setSearch}
// // //             onAdd={() => {
// // //               if (cfg.formMode === "modal") return setModal(true);
// // //               if (cfg.addHref) return router.push(cfg.addHref);
// // //               return router.push(base + "/add");
// // //             }}
// // //             showAdd={cfg.showAdd !== false}
// // //             showCsv={cfg.showCsv !== false}
// // //             onExportCsv={() =>
// // //               download(
// // //                 fileBase + ".csv",
// // //                 toCsv(exportHeaders(), exportRows()),
// // //                 "text/csv",
// // //               )
// // //             }
// // //             onExportExcel={() =>
// // //               download(
// // //                 fileBase + ".xls",
// // //                 toXlsHtml(cfg.title, exportHeaders(), exportRows()),
// // //                 "application/vnd.ms-excel",
// // //               )
// // //             }
// // //             onExportPdf={() =>
// // //               printTable(cfg.title, exportHeaders(), exportRows())
// // //             }
// // //           />

// // //           <div className="mt-3 overflow-x-auto">
// // //             <table className="dt">
// // //               <thead>
// // //                 <tr>
// // //                   {actionPos === "left" && <th>Action</th>}
// // //                   {visible.map((c, i) => (
// // //                     <th key={c.t + i}>{c.t}</th>
// // //                   ))}
// // //                   {actionPos === "right" && <th>Action</th>}
// // //                 </tr>
// // //               </thead>
// // //               <tbody>
// // //                 {loading && (
// // //                   <tr>
// // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // //                       <span className="spin" />
// // //                     </td>
// // //                   </tr>
// // //                 )}
// // //                 {!loading && !searched && (
// // //                   <tr>
// // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // //                       Use the filter above to search.
// // //                     </td>
// // //                   </tr>
// // //                 )}
// // //                 {!loading && searched && state.rows.length === 0 && (
// // //                   <tr>
// // //                     <td colSpan={visible.length + 1} className="dt-empty">
// // //                       No Data..
// // //                     </td>
// // //                   </tr>
// // //                 )}
// // //                 {!loading &&
// // //                   state.rows.map((row) => {
// // //                     const actions = (
// // //                       <td>
// // //                         {actionVariant === "dropdown" ? (
// // //                           <ActionMenu
// // //                             items={(
// // //                               cfg.actionMenu || [
// // //                                 {
// // //                                   label: "Edit",
// // //                                   icon: "pencil",
// // //                                   to: (r) => base + "/" + r._id,
// // //                                 },
// // //                               ]
// // //                             ).map((m) => ({ ...m, href: m.to(row) }))}
// // //                             open={menuFor === row._id}
// // //                             onToggle={() =>
// // //                               setMenuFor((m) =>
// // //                                 m === row._id ? null : row._id,
// // //                               )
// // //                             }
// // //                             onGo={(href) => {
// // //                               setMenuFor(null);
// // //                               router.push(href);
// // //                             }}
// // //                           />
// // //                         ) : (
// // //                           <span className="inline-flex items-center gap-1.5">
// // //                             {(
// // //                               /* actionIcons may be a plain array, or a
// // //                                  function of the row when a particular record
// // //                                  shouldn't be offered every action - Business
// // //                                  Masters drops "delete" on the main branch, so
// // //                                  the button isn't shown for something the API
// // //                                  would refuse anyway. */
// // //                               typeof cfg.actionIcons === "function"
// // //                                 ? cfg.actionIcons(row) || []
// // //                                 : cfg.actionIcons || ["view", "edit", "delete"]
// // //                             ).map((a) => {
// // //                               if (a === "view")
// // //                                 return (
// // //                                   <button
// // //                                     key={a}
// // //                                     className="act-btn bg-[#2b7fd4]"
// // //                                     title="View"
// // //                                     onClick={() =>
// // //                                       router.push(base + "/" + row._id)
// // //                                     }
// // //                                   >
// // //                                     <Icon name="eye" size={12} />
// // //                                   </button>
// // //                                 );
// // //                               if (a === "edit")
// // //                                 return (
// // //                                   <button
// // //                                     key={a}
// // //                                     className="act-btn bg-warnyellow"
// // //                                     title="Edit"
// // //                                     onClick={() =>
// // //                                       router.push(base + "/" + row._id)
// // //                                     }
// // //                                   >
// // //                                     <Icon name="pencil" size={12} />
// // //                                   </button>
// // //                                 );
// // //                               if (a === "print")
// // //                                 return (
// // //                                   <button
// // //                                     key={a}
// // //                                     className="act-btn bg-[#2b7fd4]"
// // //                                     title="Print"
// // //                                     onClick={() => window.print()}
// // //                                   >
// // //                                     <Icon name="file" size={12} />
// // //                                   </button>
// // //                                 );
// // //                               return (
// // //                                 <button
// // //                                   key={a}
// // //                                   className="act-btn bg-danger"
// // //                                   title="Delete"
// // //                                   onClick={() => remove(row._id)}
// // //                                 >
// // //                                   <Icon name="trash" size={12} />
// // //                                 </button>
// // //                               );
// // //                             })}
// // //                             {cfg.actionExtraButton && (
// // //                               <button
// // //                                 className="btn h-6 px-2 text-[11px]"
// // //                                 onClick={() => window.print()}
// // //                               >
// // //                                 <Icon name="file" size={11} />{" "}
// // //                                 {cfg.actionExtraButton}
// // //                               </button>
// // //                             )}
// // //                           </span>
// // //                         )}
// // //                       </td>
// // //                     );
// // //                     return (
// // //                       <tr key={row._id}>
// // //                         {actionPos === "left" && actions}
// // //                         {visible.map((c, i) => (
// // //                           <td key={c.t + i}>{cellValue(row, c)}</td>
// // //                         ))}
// // //                         {actionPos === "right" && actions}
// // //                       </tr>
// // //                     );
// // //                   })}
// // //               </tbody>
// // //             </table>
// // //           </div>

// // //           <div className="flex items-center pt-3 text-[13px] text-cell">
// // //             <span>
// // //               Page <b className="text-brand-link">{state.page}</b> of{" "}
// // //               {state.pages}
// // //             </span>
// // //             <span className="flex-1" />
// // //             <span className="flex gap-2">
// // //               <button
// // //                 className="btn"
// // //                 disabled={state.page <= 1}
// // //                 onClick={() => setPage((p) => p - 1)}
// // //               >
// // //                 Previous
// // //               </button>
// // //               <button
// // //                 className="btn"
// // //                 disabled={state.page >= state.pages}
// // //                 onClick={() => setPage((p) => p + 1)}
// // //               >
// // //                 Next
// // //               </button>
// // //             </span>
// // //           </div>
// // //         </div>
// // //       </div>
// // //     </>
// // //   );
// // // }




















 
// // "use client";
// // import { useCallback, useEffect, useRef, useState } from "react";
// // import { useRouter } from "next/navigation";
// // import Icon from "./Icon";
// // import Toolbar from "./Toolbar";
// // import ModalForm from "./ModalForm";
// // import FilterPanel, { filterDefaults } from "./FilterPanel";
// // import { useScope } from "./ScopeContext";
// // import { fmt, toCsv, toXlsHtml, download, printTable } from "@/lib/format";
 
// // /* ==========================================================================
// //    Generic list card.
 
// //    The page passes its own cfg - columns, endpoint, base path. There is no
// //    registry lookup here any more; `cfg.endpoint` points at that resource's
// //    own REST route (/api/business, /api/ledger, ...).
 
// //    ========================================================================== */
 
// // /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
// //    GRC Print here; other lists fall back to a single Edit entry.
 
// //    The menu is positioned FIXED, anchored to the button, rather than absolute
// //    inside the row. The table sits in a `.overflow-x-auto` wrapper, and that
// //    clips absolutely-positioned children - so on any list wide enough to
// //    scroll, the Action column ends up at the edge and its menu was being cut
// //    off entirely. Fixed positioning escapes the clip; the rect is measured on
// //    open, and the menu flips to the left of the button when it would otherwise
// //    run off the right of the window. */
// // function ActionMenu({ items, open, onToggle, onGo, onAction, emptyReason = '' }) {
// //   /* Every entry can be filtered out by permissions, and a menu with nothing
// //      in it opened as a thin empty strip under the button - which reads as a
// //      broken dropdown rather than "you may not do anything here". Disable the
// //      button instead and say why on hover. */
// //   const empty = !items || items.length === 0;
// //   const btnRef = useRef(null);
// //   const [pos, setPos] = useState(null);
 
// //   useEffect(() => {
// //     if (!open || !btnRef.current) { setPos(null); return; }
// //     const r = btnRef.current.getBoundingClientRect();
// //     const WIDTH = 190;
// //     setPos({
// //       top: r.bottom + 2,
// //       left: Math.min(r.left, window.innerWidth - WIDTH - 12),
// //     });
// //   }, [open]);
 
// //   return (
// //     <span
// //       className="relative inline-block"
// //       onClick={(e) => e.stopPropagation()}
// //     >
// //       <button
// //         ref={btnRef}
// //         type="button"
// //         className={"h-[26px] rounded border-0 bg-brand px-2.5 text-xs text-white "
// //           + (empty ? "cursor-not-allowed opacity-50" : "cursor-pointer")}
// //         onClick={empty ? undefined : onToggle}
// //         disabled={empty}
// //         title={empty ? emptyReason : undefined}
// //       >
// //         Action &#9662;
// //       </button>
 
// //       {open && pos && !empty && (
// //         <span
// //           className="fixed z-50 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop"
// //           style={{ top: pos.top, left: pos.left }}
// //         >
// //           {items.map((m, i) => (
// //             <button
// //               key={m.label}
// //               type="button"
// //               onClick={() => {
// //                 if (m.action) {
// //                   onAction(m.action, m);
// //                 } else {
// //                   onGo(m.href);
// //                 }
// //               }}
// //               className={
// //                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
// //                 (i > 0 ? "border-t border-line" : "")
// //               }
// //             >
// //               <Icon name={m.icon} size={14} />
// //               {m.label}
// //             </button>
// //           ))}
// //         </span>
// //       )}
// //     </span>
// //   );
// // }
 
// // /* `reloadKey` lets the screen hosting the list ask it to re-fetch - bump the
// //    number after something outside the list (a popup) changed its rows. The
// //    filters, page and search are kept. */
// // export default function ListView({ cfg, slug, reloadKey = 0 }) {
// //   const router = useRouter();
// //   const { business, location, finYear, businessReady, locationReady, can } = useScope();

// //   /* Which screen this list IS, for permission purposes. basePath + slugPath
// //      is already the sidebar href the permission matrix is keyed by
// //      ('/admin/contact/' + 'customer'), so nothing has to be declared twice;
// //      cfg.screen overrides it for a list that lives somewhere else.

// //      HIDING ONLY. The routes check every request for themselves - see
// //      lib/screenPermission.js. can() answers true whenever it does not
// //      positively know otherwise, so an ungoverned role, or a screen nobody has
// //      wired, keeps every control exactly as it was. */
// //   const screenKey = cfg.screen || ((cfg.basePath || '') + (cfg.slugPath || ''));
// //   const mayCreate = can(screenKey, 'create');
// //   const mayUpdate = can(screenKey, 'update');
// //   const mayDelete = can(screenKey, 'delete');
// //   const [state, setState] = useState({
// //     rows: [],
// //     labels: {},
// //     page: 1,
// //     pages: 1,
// //     total: 0,
// //   });
// //   const [search, setSearch] = useState("");
// //   const [hidden, setHidden] = useState([]);
// //   const [loading, setLoading] = useState(true);
// //   const [error, setError] = useState(null);
// //   const [page, setPage] = useState(1);
// //   const [modal, setModal] = useState(false);
// //   /* seeded from the filter specs' `def` values, so a screen whose dates
// //      default to today loads today's rows and cards straight away - the same
// //      values FilterPanel opens its boxes with */
// //   const [filters, setFilters] = useState(() => filterDefaults(cfg.filters));
// //   const [menuFor, setMenuFor] = useState(null);
// //   const [viewRow, setViewRow] = useState(null);

// //   // Default items per page - matches API default
// //   const PER_PAGE = 10;
 
// //   /* close the open Action menu on any outside click */
// //   useEffect(() => {
// //     if (!menuFor) return;
// //     const close = () => setMenuFor(null);
// //     document.addEventListener("click", close);
// //     return () => document.removeEventListener("click", close);
// //   }, [menuFor]);
 
// //   const columns = cfg.columns || [];
// //   const actionPos = cfg.actionPosition || "right";
// //   const actionVariant = cfg.actionVariant || "icons";

// //   /* Colour for an action button, taken from the icon the cfg already names -
// //      so a list says what an action IS and gets the colour that goes with it,
// //      rather than declaring the same thing twice. `tone` on the entry overrides
// //      it for anything unusual. */
// //   const ACTION_TONE = {
// //     eye: "bg-[#2b7fd4] text-white",
// //     ledger: "bg-okgreen text-white",
// //     printer: "bg-[#495464] text-white",
// //     file: "bg-[#495464] text-white",
// //     pencil: "bg-warnyellow text-ink",
// //     trash: "bg-danger text-white",
// //     share: "bg-[#2b7fd4] text-white",
// //     upload: "bg-[#6b7280] text-white",
// //   };

// //   /* The row's action entries, already filtered by permission and with their
// //      hrefs resolved. Shared by the dropdown and the buttons variant so the two
// //      can never offer different things.

// //      An entry is dropped when the role may not do it. `action: 'delete'` says
// //      so by itself; anything else declares `need` in the cfg, because a link's
// //      label is not something to guess a permission from. */
// //   const rowActions = (row) => (
// //     cfg.actionMenu || [
// //       { label: "Edit", icon: "pencil", to: (r) => base + "/" + r._id, need: "update" },
// //     ]
// //   )
// //     .filter((m) => {
// //       if (m.action === 'delete') return mayDelete;
// //       if (m.need === 'update') return mayUpdate;
// //       if (m.need === 'create') return mayCreate;
// //       if (m.need === 'delete') return mayDelete;
// //       return true;
// //     })
// //     .map((m) => ({ ...m, href: m.to ? m.to(row) : undefined, rowId: row._id, row }));
 
// //   const slugPath = cfg.slugPath || slug;
// //   const base = (cfg.basePath || "/admin/setting/") + slugPath;
 
// //   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;
 
// //   /* ------------------------------------------------------------------
// //      Scope gate.

// //      Every business-scoped screen declares `scope: ["business", ...]` in its
// //      cfg, and SingleFormView / MappingView have always honoured it - ListView
// //      never did. The selectors are empty on the first render and only fill in
// //      once /api/options answers, so the list fired immediately with
// //      `business=&location=`. The API reads an empty business as "no business
// //      filter" and replies with every tenant's rows; a moment later the properly
// //      scoped request came back and replaced them. That is what made the Agents
// //      table paint rows and then drop to "No Data.." about a second later - the
// //      first response was never this business's data to begin with.

// //      So: wait until the selectors have actually resolved. The request carries
// //      business AND location whatever a screen declares in cfg.scope, and the
// //      provider fills location in a beat after business, so both have to be
// //      settled or the list simply fires twice - the second one being the flash
// //      all over again on any endpoint that filters by location. finYear is
// //      synchronous (it starts on FIN_YEARS[0]) and needs no gate.
// //      ------------------------------------------------------------------ */
// //   const needs = cfg.scope || [];
// //   const scoped = needs.includes("business") || needs.includes("location");
// //   const scopePending = scoped && (!businessReady || !locationReady);
// //   /* Resolved, but this deployment has no business at all - querying now would
// //      be the unscoped query all over again, so don't. */
// //   const noBusiness = needs.includes("business") && !scopePending && !business && !cfg.allowAllBusinesses;

// //   /* Only the newest request may write state. Two are still legitimately in
// //      flight at once (typing in Search, paging), and without this the slower of
// //      the two can land last and overwrite the newer answer. */
// //   const reqRef = useRef(0);

// //   const load = useCallback(async () => {
// //     /* Hold the spinner - deliberately NOT an empty table, which would read as
// //        "no records" for as long as the scope takes to arrive. */
// //     if (scopePending) return;
// //     if (noBusiness) {
// //       reqRef.current += 1;
// //       setError(null);
// //       setState({ rows: [], labels: {}, page: 1, pages: 1, total: 0, summary: null });
// //       setLoading(false);
// //       return;
// //     }
// //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// //       setLoading(false);
// //       return;
// //     }
// //     setLoading(true);
// //     const seq = ++reqRef.current;

// //     const qs = new URLSearchParams({
// //       page: String(page),
// //       search,
// //       business: business || "",
// //       location: location || "",
// //       finYear: finYear || "",
// //     });
// //     Object.entries(filters).forEach(([k, v]) => {
// //       if (v) qs.set(k, v);
// //     });
 
// //     /* cfg.fixedQuery pins query parameters the SCREEN owns rather than the
// //        operator - the Incoming Transfers list is the same endpoint as Stock
// //        Transfers with box=in. Applied after the filters so a screen's own
// //        scope cannot be cleared by a filter of the same name. */
// //     Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
// //       if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
// //     });
 
// //     const url = cfg.endpoint + "?" + qs;
 
// //     try {
// //       const r = await fetch(url, { cache: "no-store" });
// //       const d = await r.json().catch(() => ({}));

// //       /* A newer request has already been sent - this answer is stale and must
// //          not be allowed to write over it. */
// //       if (seq !== reqRef.current) return;

// //       /* 401 / 403 / 500 is not "no records". Emptying the table on a failed
// //          request is what turns a session or server problem into a silent,
// //          wrong-looking empty list, so keep what is on screen and say so. */
// //       if (!r.ok) {
// //         setError(d.error || `Could not load ${cfg.title || "records"} (${r.status}).`);
// //         return;
// //       }
// //       setError(null);
// //       setState({
// //         rows: d.rows || [],
// //         labels: d.labels || {},
// //         page: d.page || 1,
// //         pages: d.pages || 1,
// //         total: d.total || 0,
// //         /* figures for cfg.summaryCards, computed server-side over the whole
// //            filtered set - see the endpoint. Absent on endpoints that do not
// //            send one, which is why the cards render only when both exist. */
// //         summary: d.summary || null,
// //       });
// //     } catch (e) {
// //       if (seq === reqRef.current) setError("Network error - could not reach the server.");
// //     } finally {
// //       if (seq === reqRef.current) setLoading(false);
// //     }
// //   }, [
// //     cfg.endpoint,
// //     cfg.title,
// //     slugPath,
// //     page,
// //     search,
// //     business,
// //     location,
// //     finYear,
// //     filters,
// //     cfg.searchOnly,
// //     cfg.fixedQuery,
// //     scopePending,
// //     noBusiness,
// //   ]);
 
// //   useEffect(() => {
// //     load();
// //   }, [load]);
// //   /* skipped on mount - the effect above already loads once */
// //   useEffect(() => {
// //     if (reloadKey) load();
// //     // eslint-disable-next-line react-hooks/exhaustive-deps
// //   }, [reloadKey]);
// //   useEffect(() => {
// //     setPage(1);
// //   }, [slugPath, search, business, location, finYear]);
 
// //   const visible = columns.filter((c) => !hidden.includes(c.t));
 
// //   const cellValue = (row, col) => {
// //     /* col.value lets a column derive its text from the whole row rather than
// //        one key - e.g. showing a boolean status as Active / Inactive */
// //     const raw = col.value ? col.value(row) : row[col.k];
// //     let content;
 
// //     /* col.render draws the cell itself, from the whole row. For a cell that
// //        is more than a formatted value - the POS list stacks the amount over
// //        the method it was paid by - where a format string has nowhere to put
// //        the second line.

// //        Checked FIRST, so a column can keep its `f` for the exports below while
// //        the screen shows something richer: exportRows does not call this, and a
// //        downloaded sheet stays plain text. Only a column that asks for one is
// //        affected; every other list is untouched. */
// //     if (col.render) {
// //       content = col.render(row);
// //     } else if (col.f === "pill") {
// //       const v = String(raw || "");
// //       content = v ? (
// //         <span
// //           className={
// //             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
// //           }
// //         >
// //           {v}
// //         </span>
// //       ) : (
// //         ""
// //       );
// //     } else if (col.f === "badges") {
// //       /* an array rendered as pills - Freight Mode on the Transporter list.
// //          col.tone(value) picks the colour; default grey. */
// //       const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
// //       content = list.length ? (
// //         <span className="inline-flex flex-wrap gap-1">
// //           {list.map((v) => (
// //             <span key={v} className={"pill pill-" + (col.tone ? col.tone(v) : "blue")}>
// //               {v}
// //             </span>
// //           ))}
// //         </span>
// //       ) : (
// //         ""
// //       );

      
// //     } else if (col.f === "dash") {
// //       } else if (col.f === "image") {
// //       content = raw ? (
// //         <img
// //           src={raw}
// //           alt=""
// //           className="h-10 w-10 rounded object-cover border border-line"
// //           onError={(e) => { e.currentTarget.style.display = "none"; }}
// //         />
// //       ) : (
// //         <span className="text-cell">—</span>
// //       );
// //     } else {
      
// //       content = fmt(col.f, raw, state.labels);
// //     }
  
    

    
 
// //     /* Optional inline label after the value - `badge` is a function on the
// //        column that receives the whole row, so it can key off any field, not
// //        just this column's. Business Masters uses it to mark the main branch.
// //        Returns null for rows that shouldn't carry one. */
// //     const badge = col.badge ? col.badge(row) : null;
// //     if (!badge) return content;
 
// //     return (
// //       <span className="inline-flex flex-wrap items-center gap-2">
// //         {content}
// //         {badge.tone === "verified" ? (
// //           <svg
// //             width="18"
// //             height="18"
// //             viewBox="0 0 100 100"
// //             title="Verified"
// //             style={{ display: "inline-block", flexShrink: 0, verticalAlign: "middle" }}
// //           >
// //             <path
// //               fill="#42A5F5"
// //               d="M50 2 L62 12 L78 5 L84 21 L99 25 L92 40 L99 55 L84 63 L85 80 L68 79 L60 95 L50 87 L35 95 L28 80 L12 81 L13 64 L2 55 L9 40 L2 25 L18 20 L23 5 L39 12 Z"
// //             />
// //             <path
// //               d="M27 50 L42 65 L73 32"
// //               fill="none"
// //               stroke="#FFFFFF"
// //               strokeWidth="11"
// //               strokeLinecap="square"
// //               strokeLinejoin="miter"
// //             />
// //           </svg>
// //         ) : (
// //           <span
// //             className={
// //               "pill " + (badge.tone === "green" ? "pill-green" : "pill-grey")
// //             }
// //           >
// //             {badge.label}
// //           </span>
// //         )}
// //       </span>
// //     );
// //   };
 
// //   /* Takes the rows rather than reading state.rows, so the same formatting
// //      serves the page on screen and the whole filtered set fetched below.
// //      `labels` comes with the rows for the same reason: a `ref` column on page
// //      seven cannot be resolved from the labels page one happened to bring. */
// //   const exportRowsFrom = (rows, labels) =>
// //     rows.map((r) =>
// //       visible.map((c) => {
// //         const v = c.value ? c.value(r) : r[c.k];
// //         if (c.f === "pill") return String(v || "");
// //         if (c.f === "dash") return v ? String(v) : "";
// //         if (c.f === "image") return v ? String(v) : "";
// //         if (c.f === "badges") return Array.isArray(v) ? v.join(", ") : String(v ?? "");
// //         return fmt(c.f, v, labels);
// //       }),
// //     );
// //   const exportHeaders = () => visible.map((c) => c.t);

// //   /* Which columns Excel may keep as real numbers, so a sheet of amounts can
// //      still be summed. Only `amount` qualifies: everything else this app writes
// //      - a date, an invoice number with its leading zeros, a phone number - is
// //      corrupted by Excel's guessing. See toXlsHtml in lib/format.js. */
// //   const exportNumericCols = () => visible
// //     .map((c, idx) => (c.f === "amount" || c.f === "wholeAmount" ? idx : -1))
// //     .filter((idx) => idx >= 0);
// //   const fileBase = String(slugPath).replace(/\//g, "-");

// //   /* ------------------------------------------------------------------
// //      EXPORTS COVER EVERYTHING THE FILTER MATCHES, not the ten rows on
// //      screen. Downloading a CSV from page 1 of 4 and getting a quarter of the
// //      data is the kind of thing nobody notices until the figures are wrong.

// //      The rows are re-fetched rather than accumulated as the operator pages,
// //      because pages already seen may be stale and pages never visited were
// //      never held at all. Every part of the current query is reused - scope,
// //      search, the filter card, the screen's own fixedQuery - so what lands in
// //      the file is exactly what the table is showing, only all of it.
// //      ------------------------------------------------------------------ */
// //   const EXPORT_PAGE = 500;     // rows per request while collecting
// //   const EXPORT_MAX = 50000;    // refuse to build a file bigger than this
// //   const [exporting, setExporting] = useState(false);

// //   async function fetchAllRows() {
// //     /* THE SCOPE GATE APPLIES HERE TOO. An unscoped request is answered with
// //        every tenant's rows - the whole reason load() waits - and an export is
// //        the last place that should happen, because it writes them to a file. */
// //     if (scopePending || noBusiness) return { rows: [], labels: {}, truncated: false };
// //     if (cfg.searchOnly && Object.keys(filters).length === 0) {
// //       return { rows: [], labels: {}, truncated: false };
// //     }

// //     let rows = [];
// //     let labels = {};
// //     let pageNo = 1;
// //     let pages = 1;

// //     do {
// //       const qs = new URLSearchParams({
// //         page: String(pageNo),
// //         perPage: String(EXPORT_PAGE),
// //         search,
// //         business: business || "",
// //         location: location || "",
// //         finYear: finYear || "",
// //       });
// //       Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
// //       Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
// //         if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
// //       });

// //       const r = await fetch(cfg.endpoint + "?" + qs, { cache: "no-store" });
// //       const d = await r.json().catch(() => ({}));
// //       if (!r.ok) throw new Error(d.error || `the server answered ${r.status}`);

// //       rows = rows.concat(d.rows || []);
// //       labels = { ...labels, ...(d.labels || {}) };
// //       /* Followed from the ANSWER, not assumed: an endpoint that caps perPage
// //          lower than we asked reports its own page count, and this still walks
// //          all of it. */
// //       pages = Number(d.pages) || 1;
// //       pageNo += 1;
// //     } while (pageNo <= pages && rows.length < EXPORT_MAX);

// //     return { rows, labels, truncated: pageNo <= pages };
// //   }

// //   async function runExport(kind) {
// //     /* One at a time. A second click while the first is still collecting
// //        would fetch the whole set twice and hand back two files. */
// //     if (exporting) return;
// //     setExporting(true);
// //     try {
// //       const { rows, labels, truncated } = await fetchAllRows();
// //       const headers = exportHeaders();
// //       const body = exportRowsFrom(rows, labels);

// //       if (kind === "csv") {
// //         download(fileBase + ".csv", toCsv(headers, body, exportNumericCols()), "text/csv");
// //       } else if (kind === "excel") {
// //         download(fileBase + ".xls", toXlsHtml(cfg.title, headers, body, exportNumericCols()), "application/vnd.ms-excel");
// //       } else {
// //         printTable(cfg.title, headers, body);
// //       }

// //       /* Said out loud rather than silently short - a truncated export that
// //          looks complete is the problem this whole change is fixing. */
// //       setError(truncated
// //         ? `Exported the first ${body.length} rows. Narrow the filter to take the rest.`
// //         : null);
// //     } catch (e) {
// //       setError(`Could not build the export - ${e.message || "the server did not answer."}`);
// //     } finally {
// //       setExporting(false);
// //     }
// //   }
 
// //   async function remove(id) {
// //     if (!window.confirm("Delete this record?")) return;
// //     const r = await fetch(cfg.endpoint + "/" + id, { method: "DELETE" });
// //     /* A refused delete used to look identical to a successful one - the row
// //        simply stayed. Business Masters now returns 409 for the main branch. */
// //     if (!r.ok) {
// //       const d = await r.json().catch(() => ({}));
// //       window.alert(d.error || "Could not delete this record.");
// //       return;
// //     }
// //     load();
// //   }
 
// //   return (
// //     <>
// //       {/* Summary boxes. Driven by cfg.summaryCards - [{ k, label, f }] - and
// //           filled from the endpoint's `summary`, so the numbers cover every
// //           matching row rather than the page on screen. */}
// //       {cfg.summaryCards && state.summary && (
// //         <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
// //           {cfg.summaryCards.map((c) => (
// //             <div key={c.k} className="card flex items-center gap-4 px-4 py-3">
// //               <div className="min-w-0 flex-1">
// //                 <div className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">
// //                   {c.label}
// //                 </div>
// //                 {/* the figure wears the card's own colour, matching its icon */}
// //                 <div
// //                   className={'mt-1 text-[20px] font-bold' + (c.color ? '' : ' text-brand')}
// //                   style={c.color ? { color: c.color } : undefined}
// //                 >
// //                   {c.f === "amount"
// //                     ? Number(state.summary[c.k] || 0).toFixed(2)
// //                     : c.f === "wholeAmount"
// //                     ? Math.trunc(Number(state.summary[c.k] || 0))
// //                     : (state.summary[c.k] ?? 0)}
// //                 </div>
// //                 {/* optional breakdown under the figure - cfg.summaryCards
// //                     `breakdown` names a summary key holding [{ label, amount }] */}
// //                 {c.breakdown && c.breakdownSide !== 'right' && Array.isArray(state.summary[c.breakdown]) && (
// //                   <div className="mt-1.5 space-y-0.5 border-t border-line pt-1.5 text-[12px]">
// //                     {state.summary[c.breakdown].map((b) => (
// //                       <div key={b.label} className="flex justify-between gap-3">
// //                         <span className="text-inkmuted">{b.label}</span>
// //                         <span className="font-semibold text-ink">
// //                           {c.f === "wholeAmount"
// //                           ? Math.trunc(Number(b.amount || 0))
// //                           : c.f === "qty"
// //                           ? Math.round(Number(b.amount || 0) * 100) / 100
// //                           : Number(b.amount || 0).toFixed(2)}
// //                         </span>
// //                       </div>
// //                     ))}
// //                   </div>
// //                 )}
// //               </div>
// //               {/* `breakdownSide: 'right'` puts the breakdown BESIDE the
// //                   figure, each amount right after its label */}
// //               {c.breakdown && c.breakdownSide === 'right' && Array.isArray(state.summary[c.breakdown]) && (
// //                 <div className="grid grid-cols-[auto_auto] items-baseline gap-x-2 gap-y-0.5 border-l border-line pl-4 text-[12px]">
// //                   {state.summary[c.breakdown].map((b) => (
// //                     <div key={b.label} className="contents">
// //                       <span className="text-inkmuted">{b.label}</span>
// //                       <span className="font-semibold text-ink">
// //                         {c.f === "wholeAmount"
// //                           ? Math.trunc(Number(b.amount || 0))
// //                           : c.f === "qty"
// //                           ? Math.round(Number(b.amount || 0) * 100) / 100
// //                           : Number(b.amount || 0).toFixed(2)}
// //                       </span>
// //                     </div>
// //                   ))}
// //                 </div>
// //               )}
// //               {/* the card's mark, far right, in the figure's colour on a
// //                   tint of it */}
// //               {c.icon && (
// //                 <span
// //                   className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
// //                   style={{ backgroundColor: (c.color || '#2563a9') + '1a', color: c.color || '#2563a9' }}
// //                 >
// //                   <Icon name={c.icon} size={20} stroke={2} />
// //                 </span>
// //               )}
// //             </div>
// //           ))}
// //         </div>
// //       )}

// //       {cfg.aboveCardButton && (
// //         <button type="button" className="btn btn-primary mb-3">
// //           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
// //         </button>
// //       )}
 
// //       {cfg.filters && (
// //         <FilterPanel
// //           filters={cfg.filters}
// //           onSearch={(f) => {
// //             setPage(1);
// //             setFilters(f);
// //           }}
// //         />
// //       )}
 
// //       {/* A SECOND LIST ABOVE THIS ONE, for a screen that wants the same
// //           endpoint split into two sections - the Inter Company Delivery
// //           Challan screen shows what the receiver has not approved yet above
// //           what they have.

// //           It sits HERE, below the summary boxes and the filter card, so the
// //           screen keeps its familiar top: the boxes and the filter belong to
// //           the whole screen, and a section slotted in above them would push
// //           them into the middle of the page.

// //           A plain node, rendered only when a screen passes one, so the other
// //           55 lists that use this component are untouched. */}
// //       {cfg.beforeTable || null}

// //       {modal && (
// //         <ModalForm
// //           cfg={cfg}
// //           slug={slugPath}
// //           onClose={() => setModal(false)}
// //           onSaved={() => {
// //             setModal(false);
// //             load();
// //           }}
// //         />
// //       )}
 
// //       <div className="card">
// //         <div className="card-head">
// //           <span className="card-title">{cfg.title}</span>
// //           <span className="flex-1" />
// //           {cfg.extraAction && (
// //             <button
// //               type="button"
// //               className="btn btn-primary"
// //               onClick={() => router.push(cfg.extraAction.href)}
// //             >
// //               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
// //               {cfg.extraAction.label}
// //             </button>
// //           )}
// //           {cfg.showRefresh !== false && (
// //             <button type="button" className="btn btn-ghost" onClick={load}>
// //               <Icon name="refresh" size={14} /> Refresh
// //             </button>
// //           )}
// //         </div>
 
// //         <div className="card-body">
// //           <Toolbar
// //             columns={columns}
// //             hidden={hidden}
// //             onToggleColumn={(t) =>
// //               setHidden((h) =>
// //                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
// //               )
// //             }
// //             search={search}
// //             onSearch={setSearch}
// //             onAdd={() => {
// //               if (cfg.formMode === "modal") return setModal(true);
// //               /* Carry the top bar's scope onto the add screen.

// //                  A full-screen screen like the POS till is outside this layout
// //                  and has its own Business / Location pickers, which it seeds
// //                  from the query string. Without this it opened on its OWN
// //                  defaults, so ADD from a list showing one branch could land the
// //                  operator on another - and the first scan would be billed
// //                  against the wrong one.

// //                  Only what the list itself declares is passed on, so a screen
// //                  that is not scoped is left alone. */
// //               if (cfg.addHref) {
// //                 const needs = cfg.scope || [];
// //                 const carry = new URLSearchParams();
// //                 if (needs.includes("business") && business) carry.set("business", business);
// //                 if (needs.includes("location") && location) carry.set("location", location);
// //                 if (needs.includes("finYear") && finYear) carry.set("finYear", finYear);
// //                 const qs = carry.toString();
// //                 const url = cfg.addHref + (qs ? (cfg.addHref.includes("?") ? "&" : "?") + qs : "");
// //                 /* cfg.addNewTab opens the add screen in a new browser tab and
// //                    leaves the list where it is - POS opens the till this way */
// //                 if (cfg.addNewTab) { window.open(url, "_blank", "noopener"); return undefined; }
// //                 return router.push(url);
// //               }
// //               return router.push(base + "/add");
// //             }}
// //             showAdd={cfg.showAdd !== false}
// //             addDisabled={!mayCreate}
// //             addDisabledReason="You do not have Create permission for this screen."
// //             showCsv={cfg.showCsv !== false}
// //             exporting={exporting}
// //             onExportCsv={() => runExport("csv")}
// //             onExportExcel={() => runExport("excel")}
// //             onExportPdf={() => runExport("pdf")}
// //           />
 
// //           {exporting && (
// //             <div className="mt-2 text-[12.5px] text-inkmuted">
// //               Collecting every row the filter matches for the download...
// //             </div>
// //           )}

// //           <div className="mt-3 overflow-x-auto">
// //             <table className="dt">
// //               <thead>
// //                 <tr>
// //                   {actionPos === "left" && <th>Action</th>}
// //                   {cfg.serialNumber && <th>#</th>}
// //                   {visible.map((c, i) => (
// //                     <th key={c.t + i}>{c.t}</th>
// //                   ))}
// //                   {actionPos === "right" && <th>Action</th>}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {(loading || scopePending) && (
// //                   <tr>
// //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// //                       <span className="spin" />
// //                     </td>
// //                   </tr>
// //                 )}
// //                 {!loading && !scopePending && error && (
// //                   <tr>
// //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty text-danger">
// //                       {error}{" "}
// //                       <button type="button" className="underline" onClick={load}>
// //                         Retry
// //                       </button>
// //                     </td>
// //                   </tr>
// //                 )}
// //                 {!loading && !scopePending && !error && noBusiness && (
// //                   <tr>
// //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// //                       Select a business to view this list.
// //                     </td>
// //                   </tr>
// //                 )}
// //                 {!loading && !scopePending && !error && !noBusiness && !searched && (
// //                   <tr>
// //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// //                       Use the filter above to search.
// //                     </td>
// //                   </tr>
// //                 )}
// //                 {!loading && !scopePending && !error && !noBusiness && searched && state.rows.length === 0 && (
// //                   <tr>
// //                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
// //                       No Data..
// //                     </td>
// //                   </tr>
// //                 )}
// //                 {/* rows are kept on screen through an error - a failed refresh
// //                     should not wipe the list the operator was looking at */}
// //                 {!loading && !scopePending &&
// //                   state.rows.map((row, rowIndex) => {
// //                     const actions = (
// //                       <td>
// //                         {actionVariant === "dropdown" ? (
// //                           <ActionMenu
// //                             items={rowActions(row)}
// //                             emptyReason="You do not have permission for any action on this screen."
// //                             open={menuFor === row._id}
// //                             onToggle={() =>
// //                               setMenuFor((m) =>
// //                                 m === row._id ? null : row._id,
// //                               )
// //                             }
// //                             onGo={(href) => {
// //                               setMenuFor(null);
// //                               router.push(href);
// //                             }}
// //                             onAction={(action, item) => {
// //                               setMenuFor(null);
// //                               if (action === 'delete') {
// //                                 remove(item.rowId);
// //                               }
// //                             }}
// //                           />
// //                         ) : actionVariant === "buttons" ? (
// //                           /* The same entries the dropdown would list, laid out
// //                              in a row. Used where the actions go to different
// //                              places - POS has view, payments and print - which
// //                              the icons variant below cannot express, because it
// //                              builds every destination as base + /:id. */
// //                           <span className="inline-flex flex-nowrap items-center gap-1 whitespace-nowrap">
// //                             {rowActions(row).length === 0 ? (
// //                               <span className="text-[11px] text-inkmuted">No actions</span>
// //                             ) : rowActions(row).map((m) => (
// //                               <button
// //                                 key={m.label}
// //                                 type="button"
// //                                 /* flex-nowrap above and whitespace-nowrap here
// //                                    keep the set on ONE line - they were wrapping
// //                                    onto a second row and pushing every other
// //                                    column narrow enough to wrap in turn. */
// //                                 /* ICON ONLY. The label moves to title and
// //                                    aria-label, so the button still says what it
// //                                    is to a tooltip and to a screen reader while
// //                                    the column gives its width back to the data.
// //                                    Square and 32px tall - big enough to hit
// //                                    accurately at a counter. */
// //                                 className={'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded '
// //                                   + (m.tone
// //                                     || (m.action === 'delete' ? ACTION_TONE.trash : '')
// //                                     || ACTION_TONE[m.icon]
// //                                     || 'bg-brand text-white')}
// //                                 title={m.label}
// //                                 aria-label={m.label}
// //                                 onClick={() => {
// //                                   if (m.action === 'delete') { remove(m.rowId); return; }
// //                                   /* `onClick` lets a screen handle the action
// //                                      itself - POS opens View in a popup */
// //                                   if (m.onClick) { m.onClick(m.row); return; }
// //                                   if (m.href) router.push(m.href);
// //                                 }}
// //                               >
// //                                 <Icon name={m.icon || 'eye'} size={15} />
// //                               </button>
// //                             ))}
// //                           </span>
// //                         ) : (
// //                           <span className="inline-flex items-center gap-1.5">
// //                             {(
// //                               /* actionIcons may be a plain array, or a
// //                                  function of the row when a particular record
// //                                  shouldn't be offered every action - Business
// //                                  Masters drops "delete" on the main branch, so
// //                                  the button isn't shown for something the API
// //                                  would refuse anyway. */
// //                               typeof cfg.actionIcons === "function"
// //                                 ? cfg.actionIcons(row) || []
// //                                 : cfg.actionIcons || ["view", "edit", "delete"]
// //                             ).map((a) => {
// //                               if (a === "view")
// //                                 return (
// //                                   <button
// //                                     key={a}
// //                                     className="act-btn bg-[#2b7fd4]"
// //                                     title="View"
// //                                     onClick={() => (cfg.viewModal || cfg.viewModalRender) ? setViewRow(row) : router.push(base + "/" + row._id)}
// //                                   >
// //                                     <Icon name="eye" size={12} />
// //                                   </button>
// //                                 );
// //                               if (a === "edit")
// //                                 return (
// //                                   <button
// //                                     key={a}
// //                                     className="act-btn bg-warnyellow"
// //                                     title="Edit"
// //                                     onClick={() =>
// //                                       router.push(base + "/" + row._id)
// //                                     }
// //                                   >
// //                                     <Icon name="pencil" size={12} />
// //                                   </button>
// //                                 );
// //                               if (a === "print")
// //                                 return (
// //                                   <button
// //                                     key={a}
// //                                     className="act-btn bg-[#2b7fd4]"
// //                                     title="Print"
// //                                     /* window.print() here prints the LIST,
// //                                        which globals.css blanks at print time
// //                                        (only .print-doc is visible). A screen
// //                                        that has a real print page names it in
// //                                        cfg.printHref; the old behaviour stays
// //                                        for any list that does not. */
// //                                     onClick={() => (cfg.printHref
// //                                       ? router.push(cfg.printHref(row))
// //                                       : window.print())}
// //                                   >
// //                                     <Icon name="file" size={12} />
// //                                   </button>
// //                                 );
// //                               return (
// //                                 <button
// //                                   key={a}
// //                                   className="act-btn bg-danger"
// //                                   title="Delete"
// //                                   onClick={() => remove(row._id)}
// //                                 >
// //                                   <Icon name="trash" size={12} />
// //                                 </button>
// //                               );
// //                             })}
// //                             {cfg.actionExtraButton && (
// //                               <button
// //                                 className="btn h-6 px-2 text-[11px]"
// //                                 onClick={() => window.print()}
// //                               >
// //                                 <Icon name="file" size={11} />{" "}
// //                                 {cfg.actionExtraButton}
// //                               </button>
// //                             )}
// //                           </span>
// //                         )}
// //                       </td>
// //                     );
// //                     return (
// //                       <tr key={row._id}>
// //                         {actionPos === "left" && actions}
// //                         {cfg.serialNumber && <td>{(page - 1) * PER_PAGE + rowIndex + 1}</td>}
// //                         {visible.map((c, i) => (
// //                           <td key={c.t + i}>{cellValue(row, c)}</td>
// //                         ))}
// //                         {actionPos === "right" && actions}
// //                       </tr>
// //                     );
// //                   })}
// //               </tbody>
// //             </table>
// //           </div>
 
// //           <div className="flex items-center pt-3 text-[13px] text-cell">
// //             <span>
// //               Page <b className="text-brand-link">{state.page}</b> of{" "}
// //               {state.pages}
// //             </span>
// //             <span className="flex-1" />
// //             <span className="flex gap-2">
// //               {/* arrows rather than "Previous" / "Next" text; the words stay
// //                   as the tooltip and the screen-reader label */}
// //               <button
// //                 className="btn !px-2.5"
// //                 title="Previous"
// //                 aria-label="Previous page"
// //                 disabled={state.page <= 1}
// //                 onClick={() => setPage((p) => p - 1)}
// //               >
// //                 <Icon name="chevL" size={16} />
// //               </button>
// //               <button
// //                 className="btn !px-2.5"
// //                 title="Next"
// //                 aria-label="Next page"
// //                 disabled={state.page >= state.pages}
// //                 onClick={() => setPage((p) => p + 1)}
// //               >
// //                 <Icon name="chevR" size={16} />
// //               </button>
// //             </span>
// //           </div>
// //         </div>
// //       </div>
// //       {/* A SCREEN'S OWN VIEW POPUP. cfg.viewModal above is the Goods Received
// //           Return preview and is written around that document's own fields -
// //           vendor, GRT number - so it cannot show anything else. Rather than
// //           teach it a second shape, a screen can hand over a renderer and draw
// //           the panel itself; Stock Adjustments does.

// //           Only the backdrop is shared. Clicking it closes, and a click inside
// //           is stopped so the panel does not close under the operator's own
// //           hands. Lists that set neither keep routing to their [id] page. */}
// //       {viewRow && cfg.viewModalRender && (
// //         <div
// //           className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
// //           onMouseDown={() => setViewRow(null)}
// //         >
// //           <div className="my-4 w-full max-w-6xl" onMouseDown={(e) => e.stopPropagation()}>
// //             {cfg.viewModalRender(viewRow, state.labels, () => setViewRow(null))}
// //           </div>
// //         </div>
// //       )}

// //       {viewRow && cfg.viewModal && (
// //         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={() => setViewRow(null)}>
// //           <div className="max-h-[90vh] w-full max-w-6xl overflow-auto rounded-lg bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
// //             <div className="flex items-center border-b border-line px-5 py-3"><span className="card-title">Preview {cfg.title}</span><span className="flex-1" /><button type="button" className="btn btn-primary mr-2" onClick={() => window.print()}>Download / Print</button><button type="button" className="btn" onClick={() => setViewRow(null)}>Close</button></div>
// //             <div className="grid grid-cols-1 gap-2 border-b border-line p-5 text-sm md:grid-cols-4"><div><b>Vendor:</b> {state.labels[String(viewRow.supplierId)] || viewRow.supplierName || '-'}</div><div><b>GRT No:</b> {viewRow.grtNo || '-'}</div><div><b>GRT Date:</b> {fmt('date', viewRow.grtDate)}</div><div><b>Total Qty:</b> {viewRow.qty || 0}</div>{['oldStock', 'vendorGstNo', 'grcNumber', 'vendorDocNo', 'vendorDocDate', 'purchaseGroupId', 'occasion', 'purchaseTermId', 'agentId', 'logisticId'].map((key) => <div key={key}><b>{key}:</b> {key.endsWith('Date') ? fmt('date', viewRow[key]) : key.endsWith('Id') ? (state.labels[String(viewRow[key])] || viewRow[key] || '-') : (viewRow[key] || '-')}</div>)}</div>
// //             <div className="overflow-x-auto p-5"><table className="dt min-w-[1450px]"><thead><tr><th>SL.No</th><th>Barcode</th><th>Item Code</th><th>Item Name</th><th>HSN</th><th>Pur Rate</th><th>Final NET</th><th>Retail Price</th><th>Qty</th><th>GST %</th><th>Before GST</th><th>IGST Amount</th><th>CGST Amount</th><th>SGST Amount</th><th>Net Amount</th></tr></thead><tbody>{(() => { const items = Array.isArray(viewRow.items) ? viewRow.items : []; const totals = { qty: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0, net: 0 }; const rows = items.map((item, index) => { const qty = Number(item.qty) || 0; const finalNet = Number(item.finalNet || item.purRate) || 0; const taxable = finalNet * qty; const gstAmount = taxable * ((Number(item.gst) || 0) / 100); const amounts = { qty, taxable, igst: 0, cgst: gstAmount / 2, sgst: gstAmount / 2, net: taxable + gstAmount }; Object.keys(totals).forEach((key) => { totals[key] += amounts[key]; }); return <tr key={item._id || index}><td>{index + 1}</td><td>{item.barcodeGenerated || item.barcodeNo || '-'}</td><td>{item.itemCode || '-'}</td><td>{item.supplierDescription || item.itemName || item.printDescription || '-'}</td><td>{item.hsn || '-'}</td><td>{item.purRate || '-'}</td><td>{item.finalNet || '-'}</td><td>{item.retailPrice || item.offerPrice || '-'}</td><td>{qty.toFixed(2)}</td><td>{item.gst || 0}%</td><td>{taxable.toFixed(2)}</td><td>{amounts.igst.toFixed(2)}</td><td>{amounts.cgst.toFixed(2)}</td><td>{amounts.sgst.toFixed(2)}</td><td>{amounts.net.toFixed(2)}</td></tr>; }); if (!items.length) return <tr><td colSpan={15} className="dt-empty">No items selected.</td></tr>; return <>{rows}<tr className="font-semibold"><td colSpan={8}>Total</td><td>{totals.qty.toFixed(2)}</td><td>-</td><td>{totals.taxable.toFixed(2)}</td><td>{totals.igst.toFixed(2)}</td><td>{totals.cgst.toFixed(2)}</td><td>{totals.sgst.toFixed(2)}</td><td>{totals.net.toFixed(2)}</td></tr></>; })()}</tbody></table></div>
// //           </div>
// //         </div>
// //       )}
// //     </>
// //   );
// // }




































// //////////////////









// "use client";
// import { useCallback, useEffect, useRef, useState } from "react";
// import { useRouter } from "next/navigation";
// import Icon from "./Icon";
// import Toolbar from "./Toolbar";
// import ModalForm from "./ModalForm";
// import FilterPanel, { filterDefaults } from "./FilterPanel";
// import { useScope } from "./ScopeContext";
// import NumberedPager, { SortHeader } from "./NumberedPager";
// import Modal from "./Modal";
// import ConfirmDialog from "./ConfirmDialog";
// import { fmt, toCsv, toXlsHtml, download, printTable } from "@/lib/format";
 
// /* ==========================================================================
//    Generic list card.
 
//    The page passes its own cfg - columns, endpoint, base path. There is no
//    registry lookup here any more; `cfg.endpoint` points at that resource's
//    own REST route (/api/business, /api/ledger, ...).
 
//    ========================================================================== */
 
// /* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
//    GRC Print here; other lists fall back to a single Edit entry.
 
//    The menu is positioned FIXED, anchored to the button, rather than absolute
//    inside the row. The table sits in a `.overflow-x-auto` wrapper, and that
//    clips absolutely-positioned children - so on any list wide enough to
//    scroll, the Action column ends up at the edge and its menu was being cut
//    off entirely. Fixed positioning escapes the clip; the rect is measured on
//    open, and the menu flips to the left of the button when it would otherwise
//    run off the right of the window. */
// function ActionMenu({ items, open, onToggle, onGo, onAction, emptyReason = '' }) {
//   /* Every entry can be filtered out by permissions, and a menu with nothing
//      in it opened as a thin empty strip under the button - which reads as a
//      broken dropdown rather than "you may not do anything here". Disable the
//      button instead and say why on hover. */
//   const empty = !items || items.length === 0;
//   const btnRef = useRef(null);
//   const [pos, setPos] = useState(null);
 
//   useEffect(() => {
//     if (!open || !btnRef.current) { setPos(null); return; }
//     const r = btnRef.current.getBoundingClientRect();
//     const WIDTH = 190;
//     setPos({
//       top: r.bottom + 2,
//       left: Math.min(r.left, window.innerWidth - WIDTH - 12),
//     });
//   }, [open]);
 
//   return (
//     <span
//       className="relative inline-block"
//       onClick={(e) => e.stopPropagation()}
//     >
//       <button
//         ref={btnRef}
//         type="button"
//         className={"h-[26px] rounded border-0 bg-brand px-2.5 text-xs text-white "
//           + (empty ? "cursor-not-allowed opacity-50" : "cursor-pointer")}
//         onClick={empty ? undefined : onToggle}
//         disabled={empty}
//         title={empty ? emptyReason : undefined}
//       >
//         Action &#9662;
//       </button>
 
//       {open && pos && !empty && (
//         <span
//           className="fixed z-50 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop"
//           style={{ top: pos.top, left: pos.left }}
//         >
//           {items.map((m, i) => (
//             <button
//               key={m.label}
//               type="button"
//               onClick={() => {
//                 if (m.action) {
//                   onAction(m.action, m);
//                 } else {
//                   onGo(m.href);
//                 }
//               }}
//               className={
//                 "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
//                 (i > 0 ? "border-t border-line" : "")
//               }
//             >
//               <Icon name={m.icon} size={14} />
//               {m.label}
//             </button>
//           ))}
//         </span>
//       )}
//     </span>
//   );
// }
 
// /* `reloadKey` lets the screen hosting the list ask it to re-fetch - bump the
//    number after something outside the list (a popup) changed its rows. The
//    filters, page and search are kept. */
// export default function ListView({ cfg, slug, reloadKey = 0 }) {
//   const router = useRouter();
//   const { business, location, finYear, businessReady, locationReady, can } = useScope();

//   /* Which screen this list IS, for permission purposes. basePath + slugPath
//      is already the sidebar href the permission matrix is keyed by
//      ('/admin/contact/' + 'customer'), so nothing has to be declared twice;
//      cfg.screen overrides it for a list that lives somewhere else.

//      HIDING ONLY. The routes check every request for themselves - see
//      lib/screenPermission.js. can() answers true whenever it does not
//      positively know otherwise, so an ungoverned role, or a screen nobody has
//      wired, keeps every control exactly as it was. */
//   const screenKey = cfg.screen || ((cfg.basePath || '') + (cfg.slugPath || ''));
//   const mayCreate = can(screenKey, 'create');
//   const mayUpdate = can(screenKey, 'update');
//   const mayDelete = can(screenKey, 'delete');
//   const [state, setState] = useState({
//     rows: [],
//     labels: {},
//     page: 1,
//     pages: 1,
//     total: 0,
//   });
//   const [search, setSearch] = useState("");
//   const [hidden, setHidden] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState(null);
//   const [page, setPage] = useState(1);
//   /* cfg.pager === "numbered" (17-10-2026): a Rows-per-page select and a
//      numbered pager; cfg.sortable lists the column keys whose header sorts
//      the list on the server (true = every column; a column may name its own
//      sort key with `sortKey`). Both opt-in - a screen without them sends and
//      renders exactly what it always did. perPage stays null until the
//      operator picks one, so the endpoint's own default page size is kept. */
//   const numberedPager = cfg.pager === "numbered";
//   const [perPage, setPerPage] = useState(null);
//   const [sort, setSort] = useState({ key: null, dir: null });
//   const [modal, setModal] = useState(false);
//   const [editRow, setEditRow] = useState(null);
//   /* seeded from the filter specs' `def` values, so a screen whose dates
//      default to today loads today's rows and cards straight away - the same
//      values FilterPanel opens its boxes with */
//   const [filters, setFilters] = useState(() => filterDefaults(cfg.filters));
//   const [menuFor, setMenuFor] = useState(null);
//   const [viewRow, setViewRow] = useState(null);
//   /* The row whose full record is on show, for the screens that have no
//      viewModal of their own. */
//   const [detailRow, setDetailRow] = useState(null);
//   /* The pending delete: the row itself, so the dialog can name what is
//      about to go, plus the in-flight and failed states - the request is
//      fired from the dialog and the dialog is where it reports back. */
//   const [pendingDelete, setPendingDelete] = useState(null);
//   const [deleting, setDeleting] = useState(false);
//   const [deleteError, setDeleteError] = useState("");

//   // Default items per page - matches API default
//   const PER_PAGE = 10;
 
//   /* close the open Action menu on any outside click */
//   useEffect(() => {
//     if (!menuFor) return;
//     const close = () => setMenuFor(null);
//     document.addEventListener("click", close);
//     return () => document.removeEventListener("click", close);
//   }, [menuFor]);
 
//   const columns = cfg.columns || [];
//   const actionPos = cfg.actionPosition || "right";
//   const actionVariant = cfg.actionVariant || "icons";

//   /* Colour for an action button, taken from the icon the cfg already names -
//      so a list says what an action IS and gets the colour that goes with it,
//      rather than declaring the same thing twice. `tone` on the entry overrides
//      it for anything unusual. */
//   const ACTION_TONE = {
//     eye: "bg-[#2b7fd4] text-white",
//     ledger: "bg-okgreen text-white",
//     printer: "bg-[#495464] text-white",
//     file: "bg-[#495464] text-white",
//     pencil: "bg-warnyellow text-ink",
//     trash: "bg-danger text-white",
//     share: "bg-[#2b7fd4] text-white",
//     upload: "bg-[#6b7280] text-white",
//   };

//   /* The row's action entries, already filtered by permission and with their
//      hrefs resolved. Shared by the dropdown and the buttons variant so the two
//      can never offer different things.

//      An entry is dropped when the role may not do it. `action: 'delete'` says
//      so by itself; anything else declares `need` in the cfg, because a link's
//      label is not something to guess a permission from. */
//   const rowActions = (row) => (
//     cfg.actionMenu || [
//       { label: "Edit", icon: "pencil", to: (r) => base + "/" + r._id, need: "update" },
//     ]
//   )
//     .filter((m) => {
//       if (m.action === 'delete') return mayDelete;
//       if (m.need === 'update') return mayUpdate;
//       if (m.need === 'create') return mayCreate;
//       if (m.need === 'delete') return mayDelete;
//       return true;
//     })
//     .map((m) => ({ ...m, href: m.to ? m.to(row) : undefined, rowId: row._id, row }));
 
//   const slugPath = cfg.slugPath || slug;
//   const base = (cfg.basePath || "/admin/setting/") + slugPath;
 
//   const searched = !cfg.searchOnly || Object.keys(filters).length > 0;
 
//   /* ------------------------------------------------------------------
//      Scope gate.

//      Every business-scoped screen declares `scope: ["business", ...]` in its
//      cfg, and SingleFormView / MappingView have always honoured it - ListView
//      never did. The selectors are empty on the first render and only fill in
//      once /api/options answers, so the list fired immediately with
//      `business=&location=`. The API reads an empty business as "no business
//      filter" and replies with every tenant's rows; a moment later the properly
//      scoped request came back and replaced them. That is what made the Agents
//      table paint rows and then drop to "No Data.." about a second later - the
//      first response was never this business's data to begin with.

//      So: wait until the selectors have actually resolved. The request carries
//      business AND location whatever a screen declares in cfg.scope, and the
//      provider fills location in a beat after business, so both have to be
//      settled or the list simply fires twice - the second one being the flash
//      all over again on any endpoint that filters by location. finYear is
//      synchronous (it starts on FIN_YEARS[0]) and needs no gate.
//      ------------------------------------------------------------------ */
//   const needs = cfg.scope || [];
//   const scoped = needs.includes("business") || needs.includes("location");
//   const scopePending = scoped && (!businessReady || !locationReady);
//   /* Resolved, but this deployment has no business at all - querying now would
//      be the unscoped query all over again, so don't. */
//   const noBusiness = needs.includes("business") && !scopePending && !business && !cfg.allowAllBusinesses;

//   /* Only the newest request may write state. Two are still legitimately in
//      flight at once (typing in Search, paging), and without this the slower of
//      the two can land last and overwrite the newer answer. */
//   const reqRef = useRef(0);

//   const load = useCallback(async () => {
//     /* Hold the spinner - deliberately NOT an empty table, which would read as
//        "no records" for as long as the scope takes to arrive. */
//     if (scopePending) return;
//     if (noBusiness) {
//       reqRef.current += 1;
//       setError(null);
//       setState({ rows: [], labels: {}, page: 1, pages: 1, total: 0, summary: null });
//       setLoading(false);
//       return;
//     }
//     if (cfg.searchOnly && Object.keys(filters).length === 0) {
//       setLoading(false);
//       return;
//     }
//     setLoading(true);
//     const seq = ++reqRef.current;

//     const qs = new URLSearchParams({
//       page: String(page),
//       search,
//       business: business || "",
//       location: location || "",
//       finYear: finYear || "",
//     });
//     Object.entries(filters).forEach(([k, v]) => {
//       if (v) qs.set(k, v);
//     });
//     if (numberedPager && perPage) qs.set("perPage", String(perPage));
//     if (sort.key && sort.dir) {
//       qs.set("sortBy", sort.key);
//       qs.set("sortDir", sort.dir);
//     }
 
//     /* cfg.fixedQuery pins query parameters the SCREEN owns rather than the
//        operator - the Incoming Transfers list is the same endpoint as Stock
//        Transfers with box=in. Applied after the filters so a screen's own
//        scope cannot be cleared by a filter of the same name. */
//     Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
//       if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
//     });
 
//     const url = cfg.endpoint + "?" + qs;
 
//     try {
//       const r = await fetch(url, { cache: "no-store" });
//       const d = await r.json().catch(() => ({}));

//       /* A newer request has already been sent - this answer is stale and must
//          not be allowed to write over it. */
//       if (seq !== reqRef.current) return;

//       /* 401 / 403 / 500 is not "no records". Emptying the table on a failed
//          request is what turns a session or server problem into a silent,
//          wrong-looking empty list, so keep what is on screen and say so. */
//       if (!r.ok) {
//         setError(d.error || `Could not load ${cfg.title || "records"} (${r.status}).`);
//         return;
//       }
//       setError(null);
//       setState({
//         rows: d.rows || [],
//         labels: d.labels || {},
//         page: d.page || 1,
//         pages: d.pages || 1,
//         total: d.total || 0,
//         /* figures for cfg.summaryCards, computed server-side over the whole
//            filtered set - see the endpoint. Absent on endpoints that do not
//            send one, which is why the cards render only when both exist. */
//         summary: d.summary || null,
//         perPage: Number(d.perPage) || null,
//       });
//     } catch (e) {
//       if (seq === reqRef.current) setError("Network error - could not reach the server.");
//     } finally {
//       if (seq === reqRef.current) setLoading(false);
//     }
//   }, [
//     cfg.endpoint,
//     cfg.title,
//     slugPath,
//     page,
//     search,
//     business,
//     location,
//     finYear,
//     filters,
//     cfg.searchOnly,
//     cfg.fixedQuery,
//     scopePending,
//     noBusiness,
//     numberedPager,
//     perPage,
//     sort,
//   ]);
 
//   useEffect(() => {
//     load();
//   }, [load]);
//   /* skipped on mount - the effect above already loads once */
//   useEffect(() => {
//     if (reloadKey) load();
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [reloadKey]);
//   useEffect(() => {
//     setPage(1);
//   }, [slugPath, search, business, location, finYear]);
 
//   const visible = columns.filter((c) => !hidden.includes(c.t));

//   /* A human name for a row, for the delete confirmation. The first column
//      is what the table leads with, so it is what the operator recognises.
//      Only plain text is used - a column that renders JSX has nothing that
//      would read sensibly in a sentence. */
//   const rowLabel = (row) => {
//     const col = columns[0];
//     const raw = col ? (col.value ? col.value(row) : row[col.k]) : null;
//     const text = raw ?? row.name ?? row.title ?? row.code ?? "";
//     return typeof text === "string" || typeof text === "number" ? String(text) : "";
//   };

//   /* A camelCase key as a heading - "vendorDocNo" -> "Vendor Doc No" - for
//      the record fields that no column declares a label for. */
//   const humanKey = (k) =>
//     String(k)
//       .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
//       .replace(/[_-]+/g, " ")
//       .replace(/^./, (c) => c.toUpperCase())
//       .trim();

//   /* A value no column formats. Objects and arrays are summarised rather
//      than dumped - a preview is for reading, and an embedded line table
//      printed as JSON is not readable. An id that the list already resolved
//      shows its name instead. */
//   const rawValue = (v) => {
//     if (v === null || v === undefined || v === "") return null;
//     if (typeof v === "boolean") return v ? "Yes" : "No";
//     if (Array.isArray(v)) return v.length ? v.length + " item" + (v.length === 1 ? "" : "s") : null;
//     if (typeof v === "object") return null;
//     const s = String(v);
//     if (/^[0-9a-f]{24}$/i.test(s)) return state.labels[s] || s;
//     if (/^d{4}-d{2}-d{2}T/.test(s)) return fmt("date", s);
//     return s;
//   };

//   /* Fields on the record that no column covers. Mongo bookkeeping is left
//      out; everything the operator could act on is kept. */
//   const SKIP_KEYS = new Set(["_id", "__v", "id"]);
//   const extraFields = (row) => {
//     const covered = new Set((columns || []).map((c) => c.k).filter(Boolean));
//     return Object.keys(row || {})
//       .filter((k) => !covered.has(k) && !SKIP_KEYS.has(k))
//       .map((k) => [k, rawValue(row[k])])
//       .filter(([, v]) => v !== null);
//   };
 
//   const cellValue = (row, col) => {
//     /* col.value lets a column derive its text from the whole row rather than
//        one key - e.g. showing a boolean status as Active / Inactive */
//     const raw = col.value ? col.value(row) : row[col.k];
//     let content;
 
//     /* col.render draws the cell itself, from the whole row. For a cell that
//        is more than a formatted value - the POS list stacks the amount over
//        the method it was paid by - where a format string has nowhere to put
//        the second line.

//        Checked FIRST, so a column can keep its `f` for the exports below while
//        the screen shows something richer: exportRows does not call this, and a
//        downloaded sheet stays plain text. Only a column that asks for one is
//        affected; every other list is untouched. */
//     if (col.render) {
//       content = col.render(row);
//     } else if (col.f === "activeText" || col.f === "yesno") {
//       /* A status column reads as a state, not as a word in a cell. Only the
//          SCREEN changes: exportRows calls fmt directly, so the same column
//          still goes into a CSV or a sheet as plain text.

//          The off state is grey rather than red - an inactive record is a
//          setting someone chose, not a fault to flag. */
//       const v = fmt(col.f, raw);
//       const on = /^(active|yes|true)$/i.test(String(v).trim());
//       content = v ? (
//         <span className={"pill " + (on ? "pill-green" : "pill-grey")}>{v}</span>
//       ) : (
//         ""
//       );
//     } else if (col.f === "pill") {
//       const v = String(raw || "");
//       content = v ? (
//         <span
//           className={
//             "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
//           }
//         >
//           {v}
//         </span>
//       ) : (
//         ""
//       );
//     } else if (col.f === "badges") {
//       /* an array rendered as pills - Freight Mode on the Transporter list.
//          col.tone(value) picks the colour; default grey. */
//       const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
//       content = list.length ? (
//         <span className="inline-flex flex-wrap gap-1">
//           {list.map((v) => (
//             <span key={v} className={"pill pill-" + (col.tone ? col.tone(v) : "blue")}>
//               {v}
//             </span>
//           ))}
//         </span>
//       ) : (
//         ""
//       );

      
//     } else if (col.f === "dash") {
//       } else if (col.f === "image") {
//       content = raw ? (
//         <img
//           src={raw}
//           alt=""
//           className="h-10 w-10 rounded object-cover border border-line"
//           onError={(e) => { e.currentTarget.style.display = "none"; }}
//         />
//       ) : (
//         <span className="text-cell">—</span>
//       );
//     } else {
      
//       content = fmt(col.f, raw, state.labels);
//     }
  
    

    
 
//     /* Optional inline label after the value - `badge` is a function on the
//        column that receives the whole row, so it can key off any field, not
//        just this column's. Business Masters uses it to mark the main branch.
//        Returns null for rows that shouldn't carry one. */
//     const badge = col.badge ? col.badge(row) : null;
//     if (!badge) return content;
 
//     return (
//       <span className="inline-flex flex-wrap items-center gap-2">
//         {content}
//         {badge.tone === "verified" ? (
//           <svg
//             width="18"
//             height="18"
//             viewBox="0 0 100 100"
//             title="Verified"
//             style={{ display: "inline-block", flexShrink: 0, verticalAlign: "middle" }}
//           >
//             <path
//               fill="#42A5F5"
//               d="M50 2 L62 12 L78 5 L84 21 L99 25 L92 40 L99 55 L84 63 L85 80 L68 79 L60 95 L50 87 L35 95 L28 80 L12 81 L13 64 L2 55 L9 40 L2 25 L18 20 L23 5 L39 12 Z"
//             />
//             <path
//               d="M27 50 L42 65 L73 32"
//               fill="none"
//               stroke="#FFFFFF"
//               strokeWidth="11"
//               strokeLinecap="square"
//               strokeLinejoin="miter"
//             />
//           </svg>
//         ) : (
//           <span
//             className={
//               "pill " + (badge.tone === "green" ? "pill-green" : "pill-grey")
//             }
//           >
//             {badge.label}
//           </span>
//         )}
//       </span>
//     );
//   };
 
//   /* Takes the rows rather than reading state.rows, so the same formatting
//      serves the page on screen and the whole filtered set fetched below.
//      `labels` comes with the rows for the same reason: a `ref` column on page
//      seven cannot be resolved from the labels page one happened to bring. */
//   const exportRowsFrom = (rows, labels) =>
//     rows.map((r) =>
//       visible.map((c) => {
//         const v = c.value ? c.value(r) : r[c.k];
//         if (c.f === "pill") return String(v || "");
//         if (c.f === "dash") return v ? String(v) : "";
//         if (c.f === "image") return v ? String(v) : "";
//         if (c.f === "badges") return Array.isArray(v) ? v.join(", ") : String(v ?? "");
//         return fmt(c.f, v, labels);
//       }),
//     );
//   const exportHeaders = () => visible.map((c) => c.t);

//   /* Which columns Excel may keep as real numbers, so a sheet of amounts can
//      still be summed. Only `amount` qualifies: everything else this app writes
//      - a date, an invoice number with its leading zeros, a phone number - is
//      corrupted by Excel's guessing. See toXlsHtml in lib/format.js. */
//   const exportNumericCols = () => visible
//     .map((c, idx) => (c.f === "amount" || c.f === "wholeAmount" ? idx : -1))
//     .filter((idx) => idx >= 0);
//   const fileBase = String(slugPath).replace(/\//g, "-");

//   /* ------------------------------------------------------------------
//      EXPORTS COVER EVERYTHING THE FILTER MATCHES, not the ten rows on
//      screen. Downloading a CSV from page 1 of 4 and getting a quarter of the
//      data is the kind of thing nobody notices until the figures are wrong.

//      The rows are re-fetched rather than accumulated as the operator pages,
//      because pages already seen may be stale and pages never visited were
//      never held at all. Every part of the current query is reused - scope,
//      search, the filter card, the screen's own fixedQuery - so what lands in
//      the file is exactly what the table is showing, only all of it.
//      ------------------------------------------------------------------ */
//   const EXPORT_PAGE = 500;     // rows per request while collecting
//   const EXPORT_MAX = 50000;    // refuse to build a file bigger than this
//   const [exporting, setExporting] = useState(false);

//   async function fetchAllRows() {
//     /* THE SCOPE GATE APPLIES HERE TOO. An unscoped request is answered with
//        every tenant's rows - the whole reason load() waits - and an export is
//        the last place that should happen, because it writes them to a file. */
//     if (scopePending || noBusiness) return { rows: [], labels: {}, truncated: false };
//     if (cfg.searchOnly && Object.keys(filters).length === 0) {
//       return { rows: [], labels: {}, truncated: false };
//     }

//     let rows = [];
//     let labels = {};
//     let pageNo = 1;
//     let pages = 1;

//     do {
//       const qs = new URLSearchParams({
//         page: String(pageNo),
//         perPage: String(EXPORT_PAGE),
//         search,
//         business: business || "",
//         location: location || "",
//         finYear: finYear || "",
//       });
//       Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
//       /* a sorted list exports in the order it is shown */
//       if (sort.key && sort.dir) {
//         qs.set("sortBy", sort.key);
//         qs.set("sortDir", sort.dir);
//       }
//       Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
//         if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
//       });

//       const r = await fetch(cfg.endpoint + "?" + qs, { cache: "no-store" });
//       const d = await r.json().catch(() => ({}));
//       if (!r.ok) throw new Error(d.error || `the server answered ${r.status}`);

//       rows = rows.concat(d.rows || []);
//       labels = { ...labels, ...(d.labels || {}) };
//       /* Followed from the ANSWER, not assumed: an endpoint that caps perPage
//          lower than we asked reports its own page count, and this still walks
//          all of it. */
//       pages = Number(d.pages) || 1;
//       pageNo += 1;
//     } while (pageNo <= pages && rows.length < EXPORT_MAX);

//     return { rows, labels, truncated: pageNo <= pages };
//   }

//   async function runExport(kind) {
//     /* One at a time. A second click while the first is still collecting
//        would fetch the whole set twice and hand back two files. */
//     if (exporting) return;
//     setExporting(true);
//     try {
//       const { rows, labels, truncated } = await fetchAllRows();
//       const headers = exportHeaders();
//       const body = exportRowsFrom(rows, labels);

//       if (kind === "csv") {
//         download(fileBase + ".csv", toCsv(headers, body, exportNumericCols()), "text/csv");
//       } else if (kind === "excel") {
//         download(fileBase + ".xls", toXlsHtml(cfg.title, headers, body, exportNumericCols()), "application/vnd.ms-excel");
//       } else {
//         printTable(cfg.title, headers, body);
//       }

//       /* Said out loud rather than silently short - a truncated export that
//          looks complete is the problem this whole change is fixing. */
//       setError(truncated
//         ? `Exported the first ${body.length} rows. Narrow the filter to take the rest.`
//         : null);
//     } catch (e) {
//       setError(`Could not build the export - ${e.message || "the server did not answer."}`);
//     } finally {
//       setExporting(false);
//     }
//   }
 
//   /* Opens the confirmation. The delete itself is confirmDelete, below. */
//   function remove(idOrRow) {
//     const row =
//       idOrRow && typeof idOrRow === "object"
//         ? idOrRow
//         : (state.rows || []).find((r) => String(r._id) === String(idOrRow)) || { _id: idOrRow };
//     setDeleteError("");
//     setPendingDelete(row);
//   }

//   async function confirmDelete() {
//     if (!pendingDelete) return;
//     setDeleting(true);
//     setDeleteError("");
//     try {
//       const r = await fetch(cfg.endpoint + "/" + pendingDelete._id, { method: "DELETE" });
//       /* A refused delete used to look identical to a successful one - the
//          row simply stayed. Business Masters returns 409 for the main
//          branch. The reason now lands in the dialog, which stays up to
//          carry it rather than handing it to a second native alert. */
//       if (!r.ok) {
//         const d = await r.json().catch(() => ({}));
//         setDeleteError(d.error || "Could not delete this record.");
//         return;
//       }
//       setPendingDelete(null);
//       load();
//     } catch (e) {
//       setDeleteError(e.message || "Could not reach the server.");
//     } finally {
//       setDeleting(false);
//     }
//   }
 
//   return (
//     <>
//       {/* Summary boxes. Driven by cfg.summaryCards - [{ k, label, f }] - and
//           filled from the endpoint's `summary`, so the numbers cover every
//           matching row rather than the page on screen. */}
//       {cfg.summaryCards && state.summary && (
//         <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
//           {cfg.summaryCards.map((c) => (
//             <div key={c.k} className="card flex items-center gap-4 px-4 py-3">
//               <div className="min-w-0 flex-1">
//                 <div className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">
//                   {c.label}
//                 </div>
//                 {/* the figure wears the card's own colour, matching its icon */}
//                 <div
//                   className={'mt-1 text-[20px] font-bold' + (c.color ? '' : ' text-brand')}
//                   style={c.color ? { color: c.color } : undefined}
//                 >
//                   {c.f === "amount"
//                     ? Number(state.summary[c.k] || 0).toFixed(2)
//                     : c.f === "wholeAmount"
//                     ? Math.trunc(Number(state.summary[c.k] || 0))
//                     : (state.summary[c.k] ?? 0)}
//                 </div>
//                 {/* optional breakdown under the figure - cfg.summaryCards
//                     `breakdown` names a summary key holding [{ label, amount }] */}
//                 {c.breakdown && c.breakdownSide !== 'right' && Array.isArray(state.summary[c.breakdown]) && (
//                   <div className="mt-1.5 space-y-0.5 border-t border-line pt-1.5 text-[12px]">
//                     {state.summary[c.breakdown].map((b) => (
//                       <div key={b.label} className="flex justify-between gap-3">
//                         <span className="text-inkmuted">{b.label}</span>
//                         <span className="font-semibold text-ink">
//                           {c.f === "wholeAmount"
//                           ? Math.trunc(Number(b.amount || 0))
//                           : c.f === "qty"
//                           ? Math.round(Number(b.amount || 0) * 100) / 100
//                           : Number(b.amount || 0).toFixed(2)}
//                         </span>
//                       </div>
//                     ))}
//                   </div>
//                 )}
//               </div>
//               {/* `breakdownSide: 'right'` puts the breakdown BESIDE the
//                   figure, each amount right after its label */}
//               {c.breakdown && c.breakdownSide === 'right' && Array.isArray(state.summary[c.breakdown]) && (
//                 <div className="grid grid-cols-[auto_auto] items-baseline gap-x-2 gap-y-0.5 border-l border-line pl-4 text-[12px]">
//                   {state.summary[c.breakdown].map((b) => (
//                     <div key={b.label} className="contents">
//                       <span className="text-inkmuted">{b.label}</span>
//                       <span className="font-semibold text-ink">
//                         {c.f === "wholeAmount"
//                           ? Math.trunc(Number(b.amount || 0))
//                           : c.f === "qty"
//                           ? Math.round(Number(b.amount || 0) * 100) / 100
//                           : Number(b.amount || 0).toFixed(2)}
//                       </span>
//                     </div>
//                   ))}
//                 </div>
//               )}
//               {/* the card's mark, far right, in the figure's colour on a
//                   tint of it */}
//               {c.icon && (
//                 <span
//                   className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
//                   style={{ backgroundColor: (c.color || '#2563a9') + '1a', color: c.color || '#2563a9' }}
//                 >
//                   <Icon name={c.icon} size={20} stroke={2} />
//                 </span>
//               )}
//             </div>
//           ))}
//         </div>
//       )}

//       {cfg.aboveCardButton && (
//         <button type="button" className="btn btn-primary mb-3">
//           <Icon name="grid" size={14} /> {cfg.aboveCardButton}
//         </button>
//       )}
 
//       {cfg.filters && (
//         <FilterPanel
//           filters={cfg.filters}
//           onSearch={(f) => {
//             setPage(1);
//             setFilters(f);
//           }}
//         />
//       )}
 
//       {/* A SECOND LIST ABOVE THIS ONE, for a screen that wants the same
//           endpoint split into two sections - the Inter Company Delivery
//           Challan screen shows what the receiver has not approved yet above
//           what they have.

//           It sits HERE, below the summary boxes and the filter card, so the
//           screen keeps its familiar top: the boxes and the filter belong to
//           the whole screen, and a section slotted in above them would push
//           them into the middle of the page.

//           A plain node, rendered only when a screen passes one, so the other
//           55 lists that use this component are untouched. */}
//       {cfg.beforeTable || null}

//       {modal && (
//         <ModalForm
//           cfg={cfg}
//           slug={slugPath}
//           onClose={() => setModal(false)}
//           onSaved={() => {
//             setModal(false);
//             load();
//           }}
//         />
//       )}

//       {editRow && cfg.formMode === "modal" && (
//         <ModalForm
//           cfg={cfg}
//           slug={slugPath}
//           recordId={editRow._id}
//           onClose={() => setEditRow(null)}
//           onSaved={() => {
//             setEditRow(null);
//             load();
//           }}
//         />
//       )}
 
//       <div className="card">
//         <div className="card-head">
//           <span className="card-title">{cfg.title}</span>
//           <span className="flex-1" />
//           {cfg.extraAction && (
//             <button
//               type="button"
//               className="btn btn-primary"
//               onClick={() => router.push(cfg.extraAction.href)}
//             >
//               <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
//               {cfg.extraAction.label}
//             </button>
//           )}
//           {cfg.showRefresh !== false && (
//             <button type="button" className="btn btn-ghost" onClick={load}>
//               <Icon name="refresh" size={14} /> Refresh
//             </button>
//           )}
//         </div>
 
//         <div className="card-body">
//           <Toolbar
//             columns={columns}
//             hidden={hidden}
//             onToggleColumn={(t) =>
//               setHidden((h) =>
//                 h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
//               )
//             }
//             search={search}
//             onSearch={setSearch}
//             onAdd={() => {
//               if (cfg.formMode === "modal") return setModal(true);
//               /* Carry the top bar's scope onto the add screen.

//                  A full-screen screen like the POS till is outside this layout
//                  and has its own Business / Location pickers, which it seeds
//                  from the query string. Without this it opened on its OWN
//                  defaults, so ADD from a list showing one branch could land the
//                  operator on another - and the first scan would be billed
//                  against the wrong one.

//                  Only what the list itself declares is passed on, so a screen
//                  that is not scoped is left alone. */
//               if (cfg.addHref) {
//                 const needs = cfg.scope || [];
//                 const carry = new URLSearchParams();
//                 if (needs.includes("business") && business) carry.set("business", business);
//                 if (needs.includes("location") && location) carry.set("location", location);
//                 if (needs.includes("finYear") && finYear) carry.set("finYear", finYear);
//                 const qs = carry.toString();
//                 const url = cfg.addHref + (qs ? (cfg.addHref.includes("?") ? "&" : "?") + qs : "");
//                 /* cfg.addNewTab opens the add screen in a new browser tab and
//                    leaves the list where it is - POS opens the till this way */
//                 if (cfg.addNewTab) { window.open(url, "_blank", "noopener"); return undefined; }
//                 return router.push(url);
//               }
//               return router.push(base + "/add");
//             }}
//             showAdd={cfg.showAdd !== false}
//             addDisabled={!mayCreate}
//             addDisabledReason="You do not have Create permission for this screen."
//             showCsv={cfg.showCsv !== false}
//             exporting={exporting}
//             onExportCsv={() => runExport("csv")}
//             onExportExcel={() => runExport("excel")}
//             onExportPdf={() => runExport("pdf")}
//           />
 
//           {exporting && (
//             <div className="mt-2 text-[12.5px] text-inkmuted">
//               Collecting every row the filter matches for the download...
//             </div>
//           )}

//           <div className="mt-3 overflow-x-auto">
//             <table className="dt">
//               <thead>
//                 <tr>
//                   {actionPos === "left" && <th>Action</th>}
//                   {cfg.serialNumber && <th>#</th>}
//                   {visible.map((c, i) => (
//                     c.k && (cfg.sortable === true || (cfg.sortable || []).includes(c.k)) ? (
//                       <SortHeader
//                         key={c.t + i}
//                         label={c.t}
//                         sortKey={c.sortKey || c.k}
//                         sort={sort}
//                         style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
//                         onSort={(next) => { setSort(next); setPage(1); }}
//                       />
//                     ) : (
//                       <th
//                         key={c.t + i}
//                         style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
//                       >{c.t}</th>
//                     )
//                   ))}
//                   {actionPos === "right" && <th>Action</th>}
//                 </tr>
//               </thead>
//               <tbody>
//                 {(loading || scopePending) && (
//                   <tr>
//                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
//                       <span className="spin" />
//                     </td>
//                   </tr>
//                 )}
//                 {!loading && !scopePending && error && (
//                   <tr>
//                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty text-danger">
//                       {error}{" "}
//                       <button type="button" className="underline" onClick={load}>
//                         Retry
//                       </button>
//                     </td>
//                   </tr>
//                 )}
//                 {!loading && !scopePending && !error && noBusiness && (
//                   <tr>
//                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
//                       Select a business to view this list.
//                     </td>
//                   </tr>
//                 )}
//                 {!loading && !scopePending && !error && !noBusiness && !searched && (
//                   <tr>
//                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
//                       Use the filter above to search.
//                     </td>
//                   </tr>
//                 )}
//                 {!loading && !scopePending && !error && !noBusiness && searched && state.rows.length === 0 && (
//                   <tr>
//                     <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
//                       No Data..
//                     </td>
//                   </tr>
//                 )}
//                 {/* rows are kept on screen through an error - a failed refresh
//                     should not wipe the list the operator was looking at */}
//                 {!loading && !scopePending &&
//                   state.rows.map((row, rowIndex) => {
//                     const actions = (
//                       <td>
//                         {actionVariant === "dropdown" ? (
//                           <ActionMenu
//                             items={rowActions(row)}
//                             emptyReason="You do not have permission for any action on this screen."
//                             open={menuFor === row._id}
//                             onToggle={() =>
//                               setMenuFor((m) =>
//                                 m === row._id ? null : row._id,
//                               )
//                             }
//                             onGo={(href) => {
//                               setMenuFor(null);
//                               router.push(href);
//                             }}
//                             onAction={(action, item) => {
//                               setMenuFor(null);
//                               if (action === 'delete') {
//                                 remove(item.rowId);
//                               }
//                             }}
//                           />
//                         ) : actionVariant === "buttons" ? (
//                           /* The same entries the dropdown would list, laid out
//                              in a row. Used where the actions go to different
//                              places - POS has view, payments and print - which
//                              the icons variant below cannot express, because it
//                              builds every destination as base + /:id. */
//                           <span className="inline-flex flex-nowrap items-center gap-1 whitespace-nowrap">
//                             {rowActions(row).length === 0 ? (
//                               <span className="text-[11px] text-inkmuted">No actions</span>
//                             ) : rowActions(row).map((m) => (
//                               <button
//                                 key={m.label}
//                                 type="button"
//                                 /* flex-nowrap above and whitespace-nowrap here
//                                    keep the set on ONE line - they were wrapping
//                                    onto a second row and pushing every other
//                                    column narrow enough to wrap in turn. */
//                                 /* ICON ONLY. The label moves to title and
//                                    aria-label, so the button still says what it
//                                    is to a tooltip and to a screen reader while
//                                    the column gives its width back to the data.
//                                    Square and 32px tall - big enough to hit
//                                    accurately at a counter. */
//                                 className={'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded '
//                                   + (m.tone
//                                     || (m.action === 'delete' ? ACTION_TONE.trash : '')
//                                     || ACTION_TONE[m.icon]
//                                     || 'bg-brand text-white')}
//                                 title={m.label}
//                                 aria-label={m.label}
//                                 onClick={() => {
//                                   if (m.action === 'delete') { remove(m.rowId); return; }
//                                   /* `onClick` lets a screen handle the action
//                                      itself - POS opens View in a popup */
//                                   if (m.onClick) { m.onClick(m.row); return; }
//                                   if (m.href) router.push(m.href);
//                                 }}
//                               >
//                                 <Icon name={m.icon || 'eye'} size={15} />
//                               </button>
//                             ))}
//                           </span>
//                         ) : (
//                           <span className="inline-flex items-center gap-1.5">
//                             {(
//                               /* actionIcons may be a plain array, or a
//                                  function of the row when a particular record
//                                  shouldn't be offered every action - Business
//                                  Masters drops "delete" on the main branch, so
//                                  the button isn't shown for something the API
//                                  would refuse anyway. */
//                               typeof cfg.actionIcons === "function"
//                                 ? cfg.actionIcons(row) || []
//                                 : cfg.actionIcons || ["view", "edit", "delete"]
//                             ).map((a) => {
//                               if (a === "view")
//                                 return (
//                                   <button
//                                     key={a}
//                                     className="act-btn act-blue"
//                                     title="View"
//                                     onClick={() => (cfg.viewModal || cfg.viewModalRender) ? setViewRow(row) : setDetailRow(row)}
//                                   >
//                                     <Icon name="eye" size={12} />
//                                   </button>
//                                 );
//                               if (a === "edit")
//                                 return (
//                                   <button
//                                     key={a}
//                                     className="act-btn act-amber"
//                                     title="Edit"
//                                     onClick={() => {
//                                       if (cfg.formMode === "modal") {
//                                         setEditRow(row);
//                                       } else {
//                                         router.push(base + "/" + row._id);
//                                       }
//                                     }}
//                                   >
//                                     <Icon name="pencil" size={12} />
//                                   </button>
//                                 );
//                               if (a === "print")
//                                 return (
//                                   <button
//                                     key={a}
//                                     className="act-btn act-blue"
//                                     title="Print"
//                                     /* window.print() here prints the LIST,
//                                        which globals.css blanks at print time
//                                        (only .print-doc is visible). A screen
//                                        that has a real print page names it in
//                                        cfg.printHref; the old behaviour stays
//                                        for any list that does not. */
//                                     onClick={() => (cfg.printHref
//                                       ? router.push(cfg.printHref(row))
//                                       : window.print())}
//                                   >
//                                     <Icon name="file" size={12} />
//                                   </button>
//                                 );
//                               return (
//                                 <button
//                                   key={a}
//                                   className="act-btn act-red"
//                                   title="Delete"
//                                   onClick={() => remove(row._id)}
//                                 >
//                                   <Icon name="trash" size={12} />
//                                 </button>
//                               );
//                             })}
//                             {cfg.actionExtraButton && (
//                               <button
//                                 className="btn h-6 px-2 text-[11px]"
//                                 onClick={() => window.print()}
//                               >
//                                 <Icon name="file" size={11} />{" "}
//                                 {cfg.actionExtraButton}
//                               </button>
//                             )}
//                           </span>
//                         )}
//                       </td>
//                     );
//                     return (
//                       <tr key={row._id}>
//                         {actionPos === "left" && actions}
//                         {cfg.serialNumber && <td>{(page - 1) * (numberedPager ? (perPage || state.perPage || PER_PAGE) : PER_PAGE) + rowIndex + 1}</td>}
//                         {visible.map((c, i) => (
//                           <td
//                             key={c.t + i}
//                             style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
//                           >{cellValue(row, c)}</td>
//                         ))}
//                         {actionPos === "right" && actions}
//                       </tr>
//                     );
//                   })}
//               </tbody>
//             </table>
//           </div>
 
//           {numberedPager ? (
//             <NumberedPager
//               page={state.page}
//               pages={state.pages}
//               total={state.total}
//               shown={state.rows.length}
//               perPage={perPage || state.perPage || PER_PAGE}
//               onPage={setPage}
//               onPerPage={(n) => { setPerPage(n); setPage(1); }}
//             />
//           ) : (
//           <div className="flex items-center pt-3 text-[13px] text-cell">
//             <span>
//               Page <b className="text-brand-link">{state.page}</b> of{" "}
//               {state.pages}
//             </span>
//             <span className="flex-1" />
//             <span className="flex gap-2">
//               {/* arrows rather than "Previous" / "Next" text; the words stay
//                   as the tooltip and the screen-reader label */}
//               <button
//                 className="btn !px-2.5"
//                 title="Previous"
//                 aria-label="Previous page"
//                 disabled={state.page <= 1}
//                 onClick={() => setPage((p) => p - 1)}
//               >
//                 <Icon name="chevL" size={16} />
//               </button>
//               <button
//                 className="btn !px-2.5"
//                 title="Next"
//                 aria-label="Next page"
//                 disabled={state.page >= state.pages}
//                 onClick={() => setPage((p) => p + 1)}
//               >
//                 <Icon name="chevR" size={16} />
//               </button>
//             </span>
//           </div>
//           )}
//         </div>
//       </div>
//       {/* A SCREEN'S OWN VIEW POPUP. cfg.viewModal above is the Goods Received
//           Return preview and is written around that document's own fields -
//           vendor, GRT number - so it cannot show anything else. Rather than
//           teach it a second shape, a screen can hand over a renderer and draw
//           the panel itself; Stock Adjustments does.

//           Only the backdrop is shared. Clicking it closes, and a click inside
//           is stopped so the panel does not close under the operator's own
//           hands. Lists that set neither keep routing to their [id] page. */}
//       {viewRow && cfg.viewModalRender && (
//         <div
//           className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
//           onMouseDown={() => setViewRow(null)}
//         >
//           <div className="my-4 w-full max-w-6xl" onMouseDown={(e) => e.stopPropagation()}>
//             {cfg.viewModalRender(viewRow, state.labels, () => setViewRow(null))}
//           </div>
//         </div>
//       )}

//       {viewRow && cfg.viewModal && (
//         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={() => setViewRow(null)}>
//           <div className="max-h-[90vh] w-full max-w-6xl overflow-auto rounded-lg bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
//             <div className="flex items-center border-b border-line px-5 py-3"><span className="card-title">Preview {cfg.title}</span><span className="flex-1" /><button type="button" className="btn btn-primary mr-2" onClick={() => window.print()}>Download / Print</button><button type="button" className="btn" onClick={() => setViewRow(null)}>Close</button></div>
//             <div className="grid grid-cols-1 gap-2 border-b border-line p-5 text-sm md:grid-cols-4"><div><b>Vendor:</b> {state.labels[String(viewRow.supplierId)] || viewRow.supplierName || '-'}</div><div><b>GRT No:</b> {viewRow.grtNo || '-'}</div><div><b>GRT Date:</b> {fmt('date', viewRow.grtDate)}</div><div><b>Total Qty:</b> {viewRow.qty || 0}</div>{['oldStock', 'vendorGstNo', 'grcNumber', 'vendorDocNo', 'vendorDocDate', 'purchaseGroupId', 'occasion', 'purchaseTermId', 'agentId', 'logisticId'].map((key) => <div key={key}><b>{key}:</b> {key.endsWith('Date') ? fmt('date', viewRow[key]) : key.endsWith('Id') ? (state.labels[String(viewRow[key])] || viewRow[key] || '-') : (viewRow[key] || '-')}</div>)}</div>
//             <div className="overflow-x-auto p-5"><table className="dt min-w-[1450px]"><thead><tr><th>SL.No</th><th>Barcode</th><th>Item Code</th><th>Item Name</th><th>HSN</th><th>Pur Rate</th><th>Final NET</th><th>Retail Price</th><th>Qty</th><th>GST %</th><th>Before GST</th><th>IGST Amount</th><th>CGST Amount</th><th>SGST Amount</th><th>Net Amount</th></tr></thead><tbody>{(() => { const items = Array.isArray(viewRow.items) ? viewRow.items : []; const totals = { qty: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0, net: 0 }; const rows = items.map((item, index) => { const qty = Number(item.qty) || 0; const finalNet = Number(item.finalNet || item.purRate) || 0; const taxable = finalNet * qty; const gstAmount = taxable * ((Number(item.gst) || 0) / 100); const amounts = { qty, taxable, igst: 0, cgst: gstAmount / 2, sgst: gstAmount / 2, net: taxable + gstAmount }; Object.keys(totals).forEach((key) => { totals[key] += amounts[key]; }); return <tr key={item._id || index}><td>{index + 1}</td><td>{item.barcodeGenerated || item.barcodeNo || '-'}</td><td>{item.itemCode || '-'}</td><td>{item.supplierDescription || item.itemName || item.printDescription || '-'}</td><td>{item.hsn || '-'}</td><td>{item.purRate || '-'}</td><td>{item.finalNet || '-'}</td><td>{item.retailPrice || item.offerPrice || '-'}</td><td>{qty.toFixed(2)}</td><td>{item.gst || 0}%</td><td>{taxable.toFixed(2)}</td><td>{amounts.igst.toFixed(2)}</td><td>{amounts.cgst.toFixed(2)}</td><td>{amounts.sgst.toFixed(2)}</td><td>{amounts.net.toFixed(2)}</td></tr>; }); if (!items.length) return <tr><td colSpan={15} className="dt-empty">No items selected.</td></tr>; return <>{rows}<tr className="font-semibold"><td colSpan={8}>Total</td><td>{totals.qty.toFixed(2)}</td><td>-</td><td>{totals.taxable.toFixed(2)}</td><td>{totals.igst.toFixed(2)}</td><td>{totals.cgst.toFixed(2)}</td><td>{totals.sgst.toFixed(2)}</td><td>{totals.net.toFixed(2)}</td></tr></>; })()}</tbody></table></div>
//           </div>
//         </div>
//       )}

//       {/* ------------------------------------------- record preview --- */}
//       {/* Every column the screen defines, hidden ones included: the dialog
//           is where you go to see what the table is not showing. cellValue is
//           the table's own renderer, so a pill, a date or a resolved
//           reference reads here exactly as it does in the row. */}
//       <Modal
//         open={Boolean(detailRow)}
//         size="lg"
//         title={(cfg.title || "Record") + " details"}
//         onClose={() => setDetailRow(null)}
//         footer={
//           <button type="button" className="btn btn-primary" onClick={() => setDetailRow(null)}>
//             Close
//           </button>
//         }
//       >
//         {detailRow && (
//           <>
//             {/* The columns first, in the screen's own order and through its
//                 own renderer, so a pill, a date or a resolved reference reads
//                 here exactly as it does in the row. */}
//             <dl className="rec-grid">
//               {columns.map((c, i) => (
//                 <div key={c.t + i} className="rec-row">
//                   <dt className="rec-k">{c.t}</dt>
//                   <dd className="rec-v">
//                     {cellValue(detailRow, c) || <span className="rec-empty">&mdash;</span>}
//                   </dd>
//                 </div>
//               ))}
//             </dl>

//             {/* Then everything else the record carries. The table shows what
//                 a list needs; this is where the rest of the record lives. */}
//             {extraFields(detailRow).length > 0 && (
//               <>
//                 <p className="rec-more">Other details</p>
//                 <dl className="rec-grid">
//                   {extraFields(detailRow).map(([k, v]) => (
//                     <div key={k} className="rec-row">
//                       <dt className="rec-k">{humanKey(k)}</dt>
//                       <dd className="rec-v">{v}</dd>
//                     </div>
//                   ))}
//                 </dl>
//               </>
//             )}
//           </>
//         )}
//       </Modal>

//       {/* ------------------------------------------ delete, confirmed --- */}
//       <ConfirmDialog
//         open={Boolean(pendingDelete)}
//         recordName={pendingDelete ? rowLabel(pendingDelete) : ""}
//         busy={deleting}
//         error={deleteError}
//         onCancel={() => { setPendingDelete(null); setDeleteError(""); }}
//         onConfirm={confirmDelete}
//       />

//     </>
//   );
// }












"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "./Icon";
import Toolbar from "./Toolbar";
import ModalForm from "./ModalForm";
import FilterPanel, { filterDefaults } from "./FilterPanel";
import EccomProductFilterCard from "./EccomProductFilterCard";
import ProductImage from "./ProductImage";
import { useScope } from "./ScopeContext";
import NumberedPager, { SortHeader } from "./NumberedPager";
import Modal from "./Modal";
import ConfirmDialog from "./ConfirmDialog";
import { fmt, toCsv, toXlsHtml, download, printTable, exportFullData, formatFileSize } from "@/lib/format";
import { isListEndpointAllowed } from "@/lib/export/registry";
 
/* ==========================================================================
   Generic list card.
 
   The page passes its own cfg - columns, endpoint, base path. There is no
   registry lookup here any more; `cfg.endpoint` points at that resource's
   own REST route (/api/business, /api/ledger, ...).
 
   ========================================================================== */
 
/* Action ▾ button with its dropdown. The GRC list needs Edit / Barcode Print /
   GRC Print here; other lists fall back to a single Edit entry.
 
   The menu is positioned FIXED, anchored to the button, rather than absolute
   inside the row. The table sits in a `.overflow-x-auto` wrapper, and that
   clips absolutely-positioned children - so on any list wide enough to
   scroll, the Action column ends up at the edge and its menu was being cut
   off entirely. Fixed positioning escapes the clip; the rect is measured on
   open, and the menu flips to the left of the button when it would otherwise
   run off the right of the window. */
function ActionMenu({ items, open, onToggle, onGo, onAction, emptyReason = '' }) {
  /* Every entry can be filtered out by permissions, and a menu with nothing
     in it opened as a thin empty strip under the button - which reads as a
     broken dropdown rather than "you may not do anything here". Disable the
     button instead and say why on hover. */
  const empty = !items || items.length === 0;
  const btnRef = useRef(null);
  const [pos, setPos] = useState(null);
 
  useEffect(() => {
    if (!open || !btnRef.current) { setPos(null); return; }
    const r = btnRef.current.getBoundingClientRect();
    const WIDTH = 190;
    setPos({
      top: r.bottom + 2,
      left: Math.min(r.left, window.innerWidth - WIDTH - 12),
    });
  }, [open]);
 
  return (
    <span
      className="relative inline-block"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={btnRef}
        type="button"
        className={"h-[26px] rounded border-0 bg-brand px-2.5 text-xs text-white "
          + (empty ? "cursor-not-allowed opacity-50" : "cursor-pointer")}
        onClick={empty ? undefined : onToggle}
        disabled={empty}
        title={empty ? emptyReason : undefined}
      >
        Action &#9662;
      </button>
 
      {open && pos && !empty && (
        <span
          className="fixed z-50 block min-w-[190px] rounded-md border border-line bg-white py-1 shadow-pop"
          style={{ top: pos.top, left: pos.left }}
        >
          {items.map((m, i) => (
            <button
              key={m.label}
              type="button"
              onClick={() => {
                if (m.action) {
                  onAction(m.action, m);
                } else if (m.onClick) {
                  /* a screen can handle an entry itself, e.g. open View in a popup */
                  onAction('click', m);
                } else {
                  onGo(m.href);
                }
              }}
              className={
                "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13.5px] text-ink hover:bg-[#f5f8fd] " +
                (i > 0 ? "border-t border-line" : "")
              }
            >
              <Icon name={m.icon} size={14} />
              {m.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
 
/* `reloadKey` lets the screen hosting the list ask it to re-fetch - bump the
   number after something outside the list (a popup) changed its rows. The
   filters, page and search are kept. */
export default function ListView({ cfg, slug, reloadKey = 0 }) {
  const router = useRouter();
  const { business, location, finYear, businessReady, locationReady, can } = useScope();

  /* Which screen this list IS, for permission purposes. basePath + slugPath
     is already the sidebar href the permission matrix is keyed by
     ('/admin/contact/' + 'customer'), so nothing has to be declared twice;
     cfg.screen overrides it for a list that lives somewhere else.

     HIDING ONLY. The routes check every request for themselves - see
     lib/screenPermission.js. can() answers true whenever it does not
     positively know otherwise, so an ungoverned role, or a screen nobody has
     wired, keeps every control exactly as it was. */
  const screenKey = cfg.screen || ((cfg.basePath || '') + (cfg.slugPath || ''));
  const mayCreate = can(screenKey, 'create');
  const mayUpdate = can(screenKey, 'update');
  const mayDelete = can(screenKey, 'delete');
  const [state, setState] = useState({
    rows: [],
    labels: {},
    page: 1,
    pages: 1,
    total: 0,
  });
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [hidden, setHidden] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  /* cfg.pager === "numbered" (17-10-2026): a Rows-per-page select and a
     numbered pager; cfg.sortable lists the column keys whose header sorts
     the list on the server (true = every column; a column may name its own
     sort key with `sortKey`). Both opt-in - a screen without them sends and
     renders exactly what it always did. perPage stays null until the
     operator picks one, so the endpoint's own default page size is kept. */
  const numberedPager = cfg.pager === "numbered";
  const [perPage, setPerPage] = useState(null);
  const [sort, setSort] = useState({ key: null, dir: null });
  const [modal, setModal] = useState(false);
  const [editRow, setEditRow] = useState(null);
  /* seeded from the filter specs' `def` values, so a screen whose dates
     default to today loads today's rows and cards straight away - the same
     values FilterPanel opens its boxes with */
  const [filters, setFilters] = useState(() => filterDefaults(cfg.filters));
  const [menuFor, setMenuFor] = useState(null);
  const [viewRow, setViewRow] = useState(null);
  /* The row whose full record is on show, for the screens that have no
     viewModal of their own. */
  const [detailRow, setDetailRow] = useState(null);
  /* set when the quick view was opened from a View entry that also has a full page */
  const [detailHref, setDetailHref] = useState(null);
  /* The pending delete: the row itself, so the dialog can name what is
     about to go, plus the in-flight and failed states - the request is
     fired from the dialog and the dialog is where it reports back. */
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // Default items per page - matches API default
  const PER_PAGE = 10;
 
  /* close the open Action menu on any outside click */
  useEffect(() => {
    if (!menuFor) return;
    const close = () => setMenuFor(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menuFor]);
 
  const columns = cfg.columns || [];
  /* every table shows its Action column on the LEFT (user, 30-10-2026);
     cfg.actionPosition is no longer read */
  const actionPos = "left";
  const actionVariant = cfg.actionVariant || "icons";
  const verticalActions = cfg.actionLayout === "vertical";

  /* Colour for an action button, taken from the icon the cfg already names -
     so a list says what an action IS and gets the colour that goes with it,
     rather than declaring the same thing twice. `tone` on the entry overrides
     it for anything unusual. */
  const ACTION_TONE = {
    eye: "act-blue",
    ledger: "act-green",
    printer: "act-violet",
    file: "act-violet",
    barcode: "act-teal",
    pencil: "act-amber",
    trash: "act-red",
    share: "act-blue",
    upload: "act-teal",
  };

  /* The row's action entries, already filtered by permission and with their
     hrefs resolved. Shared by the dropdown and the buttons variant so the two
     can never offer different things.

     An entry is dropped when the role may not do it. `action: 'delete'` says
     so by itself; anything else declares `need` in the cfg, because a link's
     label is not something to guess a permission from. */
  const rowActions = (row) => (
    cfg.actionMenu || [
      { label: "Edit", icon: "pencil", to: (r) => base + "/" + r._id, need: "update" },
    ]
  )
    .filter((m) => {
      if (m.action === 'delete') return mayDelete;
      if (m.need === 'update') return mayUpdate;
      if (m.need === 'create') return mayCreate;
      if (m.need === 'delete') return mayDelete;
      return true;
    })
    .map((m) => ({ ...m, href: m.to ? m.to(row) : undefined, rowId: row._id, row }));
 
  const slugPath = cfg.slugPath || slug;
  const base = (cfg.basePath || "/admin/setting/") + slugPath;
 
  const searched = !cfg.searchOnly || Object.keys(filters).length > 0;
 
  /* ------------------------------------------------------------------
     Scope gate.

     Every business-scoped screen declares `scope: ["business", ...]` in its
     cfg, and SingleFormView / MappingView have always honoured it - ListView
     never did. The selectors are empty on the first render and only fill in
     once /api/options answers, so the list fired immediately with
     `business=&location=`. The API reads an empty business as "no business
     filter" and replies with every tenant's rows; a moment later the properly
     scoped request came back and replaced them. That is what made the Agents
     table paint rows and then drop to "No Data.." about a second later - the
     first response was never this business's data to begin with.

     So: wait until the selectors have actually resolved. The request carries
     business AND location whatever a screen declares in cfg.scope, and the
     provider fills location in a beat after business, so both have to be
     settled or the list simply fires twice - the second one being the flash
     all over again on any endpoint that filters by location. finYear is
     synchronous (it starts on FIN_YEARS[0]) and needs no gate.
     ------------------------------------------------------------------ */
  const needs = cfg.scope || [];
  const scoped = needs.includes("business") || needs.includes("location");
  const scopePending = scoped && (!businessReady || !locationReady);
  /* Resolved, but this deployment has no business at all - querying now would
     be the unscoped query all over again, so don't. */
  const noBusiness = needs.includes("business") && !scopePending && !business && !cfg.allowAllBusinesses;

  /* Only the newest request may write state. Two are still legitimately in
     flight at once (typing in Search, paging), and without this the slower of
     the two can land last and overwrite the newer answer. */
  const reqRef = useRef(0);
  /* The URL of the request currently on the wire. A second identical request
     - Enter and the Search button pressed in the same moment, or a filter
     applied twice - is not sent again: the answer already on its way covers
     it. Cleared when that request settles. */
  const inFlightUrlRef = useRef({ url: '', seq: 0 });

  const load = useCallback(async () => {
    /* Hold the spinner - deliberately NOT an empty table, which would read as
       "no records" for as long as the scope takes to arrive. */
    if (scopePending) return;
    if (noBusiness) {
      reqRef.current += 1;
      setError(null);
      setState({ rows: [], labels: {}, page: 1, pages: 1, total: 0, summary: null });
      setLoading(false);
      return;
    }
    if (cfg.searchOnly && Object.keys(filters).length === 0) {
      setLoading(false);
      return;
    }

    const activeBusiness = filters.companyFilter !== undefined
      ? String(filters.companyFilter || "")
      : (business || "");
    const qs = new URLSearchParams({
      page: String(page),
      search,
      business: activeBusiness,
      location: location || "",
      finYear: finYear || "",
    });
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null) {
        if (typeof v === 'string') {
          if (v || k === 'locationFilter' || k === 'companyFilter') qs.set(k, v);
        } else if (Array.isArray(v)) {
          if (v.length) qs.set(k, v.join(','));
        } else {
          qs.set(k, String(v));
        }
      }
    });
    if (numberedPager && perPage) qs.set("perPage", String(perPage));
    if (sort.key && sort.dir) {
      qs.set("sortBy", sort.key);
      qs.set("sortDir", sort.dir);
    }
 
    /* cfg.fixedQuery pins query parameters the SCREEN owns rather than the
       operator - the Incoming Transfers list is the same endpoint as Stock
       Transfers with box=in. Applied after the filters so a screen's own
       scope cannot be cleared by a filter of the same name. */
    Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
 
    const url = cfg.endpoint + "?" + qs;

    /* the same request is already on the wire - its answer serves this one too */
    if (inFlightUrlRef.current.url === url) return;

    setLoading(true);
    const seq = ++reqRef.current;
    /* remember which request owns the wire (the URL alone is not enough: an
       older request for the same URL must not clear a newer one's slot) */
    inFlightUrlRef.current = { url, seq };

    try {
      const r = await fetch(url, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));

      /* A newer request has already been sent - this answer is stale and must
         not be allowed to write over it. */
      if (seq !== reqRef.current) return;

      /* 401 / 403 / 500 is not "no records". Emptying the table on a failed
         request is what turns a session or server problem into a silent,
         wrong-looking empty list, so keep what is on screen and say so. */
      if (!r.ok) {
        setError(d.error || `Could not load ${cfg.title || "records"} (${r.status}).`);
        return;
      }
      setError(null);
      setState({
        rows: d.rows || [],
        labels: d.labels || {},
        page: d.page || 1,
        pages: d.pages || 1,
        total: d.total || 0,
        /* figures for cfg.summaryCards, computed server-side over the whole
           filtered set - see the endpoint. Absent on endpoints that do not
           send one, which is why the cards render only when both exist. */
        summary: d.summary || null,
        perPage: Number(d.perPage) || null,
      });
      cfg.onListResult?.({ query: qs.toString(), total: Number(d.total) || 0 });
    } catch (e) {
      if (seq === reqRef.current) setError("Network error - could not reach the server.");
    } finally {
      /* release the wire even when a newer request superseded it: only the
         request that owns the slot may clear it */
      if (inFlightUrlRef.current.seq === seq) inFlightUrlRef.current = { url: '', seq: 0 };
      if (seq === reqRef.current) setLoading(false);
    }
  }, [
    cfg.endpoint,
    cfg.title,
    cfg.onListResult,
    slugPath,
    page,
    search,
    business,
    location,
    finYear,
    filters,
    cfg.searchOnly,
    cfg.fixedQuery,
    scopePending,
    noBusiness,
    numberedPager,
    perPage,
    sort,
  ]);
 
  useEffect(() => {
    load();
  }, [load]);
  const selectionContextKey = JSON.stringify({
    business,
    location,
    finYear,
    search,
    filters,
    fixedQuery: cfg.fixedQuery || {},
  });
  useEffect(() => {
    cfg.onSelectionContextChange?.(selectionContextKey);
  }, [cfg.onSelectionContextChange, selectionContextKey]);
  /* skipped on mount - the effect above already loads once */
  useEffect(() => {
    if (reloadKey) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [slugPath, search, business, location, finYear]);
 
  const visible = columns.filter((c) => !hidden.includes(c.t));

  /* A human name for a row, for the delete confirmation. The first column
     is what the table leads with, so it is what the operator recognises.
     Only plain text is used - a column that renders JSX has nothing that
     would read sensibly in a sentence. */
  const rowLabel = (row) => {
    const col = columns[0];
    const raw = col ? (col.value ? col.value(row) : row[col.k]) : null;
    const text = raw ?? row.name ?? row.title ?? row.code ?? "";
    return typeof text === "string" || typeof text === "number" ? String(text) : "";
  };

  /* A camelCase key as a heading - "vendorDocNo" -> "Vendor Doc No" - for
     the record fields that no column declares a label for. */
  const humanKey = (k) =>
    String(k)
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/[_-]+/g, " ")
      .replace(/^./, (c) => c.toUpperCase())
      .trim();

  /* A value no column formats. Objects and arrays are summarised rather
     than dumped - a preview is for reading, and an embedded line table
     printed as JSON is not readable. An id that the list already resolved
     shows its name instead. */
  const rawValue = (v) => {
    if (v === null || v === undefined || v === "") return null;
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (Array.isArray(v)) return v.length ? v.length + " item" + (v.length === 1 ? "" : "s") : null;
    if (typeof v === "object") return null;
    const s = String(v);
    if (/^[0-9a-f]{24}$/i.test(s)) return state.labels[s] || s;
    if (/^d{4}-d{2}-d{2}T/.test(s)) return fmt("date", s);
    return s;
  };

  /* Fields on the record that no column covers. Mongo bookkeeping is left
     out; everything the operator could act on is kept. */
  const SKIP_KEYS = new Set(["_id", "__v", "id"]);
  const extraFields = (row) => {
    const covered = new Set((columns || []).map((c) => c.k).filter(Boolean));
    return Object.keys(row || {})
      .filter((k) => !covered.has(k) && !SKIP_KEYS.has(k))
      .map((k) => [k, rawValue(row[k])])
      .filter(([, v]) => v !== null);
  };
 
  const cellValue = (row, col) => {
    /* col.value lets a column derive its text from the whole row rather than
       one key - e.g. showing a boolean status as Active / Inactive */
    const raw = col.value ? col.value(row) : row[col.k];
    let content;
 
    /* col.render draws the cell itself, from the whole row. For a cell that
       is more than a formatted value - the POS list stacks the amount over
       the method it was paid by - where a format string has nowhere to put
       the second line.

       Checked FIRST, so a column can keep its `f` for the exports below while
       the screen shows something richer: exportRows does not call this, and a
       downloaded sheet stays plain text. Only a column that asks for one is
       affected; every other list is untouched. */
    if (col.render) {
      content = col.render(row);
    } else if (col.f === "activeText" || col.f === "yesno") {
      /* A status column reads as a state, not as a word in a cell. Only the
         SCREEN changes: exportRows calls fmt directly, so the same column
         still goes into a CSV or a sheet as plain text.

         The off state is grey rather than red - an inactive record is a
         setting someone chose, not a fault to flag. */
      const v = fmt(col.f, raw);
      const on = /^(active|yes|true)$/i.test(String(v).trim());
      content = v ? (
        <span className={"pill " + (on ? "pill-green" : "pill-grey")}>{v}</span>
      ) : (
        ""
      );
    } else if (col.f === "pill") {
      const v = String(raw || "");
      content = v ? (
        <span
          className={
            "pill " + (v === "Fully Adjusted" ? "pill-green" : "pill-grey")
          }
        >
          {v}
        </span>
      ) : (
        ""
      );
    } else if (col.f === "badges") {
      /* an array rendered as pills - Freight Mode on the Transporter list.
         col.tone(value) picks the colour; default grey. */
      const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
      content = list.length ? (
        <span className="inline-flex flex-wrap gap-1">
          {list.map((v) => (
            <span key={v} className={"pill pill-" + (col.tone ? col.tone(v) : "blue")}>
              {v}
            </span>
          ))}
        </span>
      ) : (
        ""
      );

      
    } else if (col.f === "dash") {
    } else if (col.f === "image") {
      /* ProductImage keeps a fixed 40px box whatever happens: no photo, a photo
         still loading and a broken photo all occupy exactly the same square.
         The old inline <img> hid itself on error, which left an empty cell and
         pushed the row out of alignment, and showed the browser's broken-image
         icon while a missing file was being fetched. It also takes the
         placeholder (the item's initials) from the row, so a product with no
         image is still identifiable rather than just blank. */
      content = (
        <ProductImage
          src={raw ? String(raw) : ""}
          alt={String(row.displayName || row.barcode || row.itemLabel || row.name || "")}
          size={40}
        />
      );
    } else {
      
      content = fmt(col.f, raw, state.labels);
    }
  
    

    
 
    /* Optional inline label after the value - `badge` is a function on the
       column that receives the whole row, so it can key off any field, not
       just this column's. Business Masters uses it to mark the main branch.
       Returns null for rows that shouldn't carry one. */
    const badge = col.badge ? col.badge(row) : null;
    if (!badge) return content;
 
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        {content}
        {badge.tone === "verified" ? (
          <svg
            width="18"
            height="18"
            viewBox="0 0 100 100"
            title="Verified"
            style={{ display: "inline-block", flexShrink: 0, verticalAlign: "middle" }}
          >
            <path
              fill="#42A5F5"
              d="M50 2 L62 12 L78 5 L84 21 L99 25 L92 40 L99 55 L84 63 L85 80 L68 79 L60 95 L50 87 L35 95 L28 80 L12 81 L13 64 L2 55 L9 40 L2 25 L18 20 L23 5 L39 12 Z"
            />
            <path
              d="M27 50 L42 65 L73 32"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="11"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
          </svg>
        ) : (
          <span
            className={
              "pill " + (badge.tone === "green" ? "pill-green" : "pill-grey")
            }
          >
            {badge.label}
          </span>
        )}
      </span>
    );
  };
 
  /* Takes the rows rather than reading state.rows, so the same formatting
     serves the page on screen and the whole filtered set fetched below.
     `labels` comes with the rows for the same reason: a `ref` column on page
     seven cannot be resolved from the labels page one happened to bring. */
  const exportRowsFrom = (rows, labels) =>
    rows.map((r) =>
      visible.map((c) => {
        const v = c.value ? c.value(r) : r[c.k];
        if (c.f === "pill") return String(v || "");
        if (c.f === "dash") return v ? String(v) : "";
        if (c.f === "image") return v ? String(v) : "";
        if (c.f === "badges") return Array.isArray(v) ? v.join(", ") : String(v ?? "");
        return fmt(c.f, v, labels);
      }),
    );
  const exportHeaders = () => visible.map((c) => c.t);

  /* Which columns Excel may keep as real numbers, so a sheet of amounts can
     still be summed. Only `amount` qualifies: everything else this app writes
     - a date, an invoice number with its leading zeros, a phone number - is
     corrupted by Excel's guessing. See toXlsHtml in lib/format.js. */
  const exportNumericCols = () => visible
    .map((c, idx) => (c.f === "amount" || c.f === "wholeAmount" ? idx : -1))
    .filter((idx) => idx >= 0);
  const fileBase = String(slugPath).replace(/\//g, "-");

  /* ------------------------------------------------------------------
     EXPORTS COVER EVERYTHING THE FILTER MATCHES, not the ten rows on
     screen. Downloading a CSV from page 1 of 4 and getting a quarter of the
     data is the kind of thing nobody notices until the figures are wrong.

     The rows are re-fetched rather than accumulated as the operator pages,
     because pages already seen may be stale and pages never visited were
     never held at all. Every part of the current query is reused - scope,
     search, the filter card, the screen's own fixedQuery - so what lands in
     the file is exactly what the table is showing, only all of it.
     ------------------------------------------------------------------ */
  const EXPORT_PAGE = 500;     // rows per request while collecting
  const EXPORT_MAX = 50000;    // refuse to build a file bigger than this
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState(null);

  async function fetchAllRows() {
    /* THE SCOPE GATE APPLIES HERE TOO. An unscoped request is answered with
       every tenant's rows - the whole reason load() waits - and an export is
       the last place that should happen, because it writes them to a file. */
    if (scopePending || noBusiness) return { rows: [], labels: {}, truncated: false };
    if (cfg.searchOnly && Object.keys(filters).length === 0) {
      return { rows: [], labels: {}, truncated: false };
    }

    let rows = [];
    let labels = {};
    let pageNo = 1;
    let pages = 1;

    do {
      const qs = new URLSearchParams({
        page: String(pageNo),
        perPage: String(EXPORT_PAGE),
        search,
        business: filters.companyFilter !== undefined
          ? String(filters.companyFilter || "")
          : (business || ""),
        location: location || "",
        finYear: finYear || "",
      });
      Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
      /* a sorted list exports in the order it is shown */
      if (sort.key && sort.dir) {
        qs.set("sortBy", sort.key);
        qs.set("sortDir", sort.dir);
      }
      Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
      });

      const r = await fetch(cfg.endpoint + "?" + qs, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `the server answered ${r.status}`);

      rows = rows.concat(d.rows || []);
      labels = { ...labels, ...(d.labels || {}) };
      /* Followed from the ANSWER, not assumed: an endpoint that caps perPage
         lower than we asked reports its own page count, and this still walks
         all of it. */
      pages = Number(d.pages) || 1;
      pageNo += 1;
    } while (pageNo <= pages && rows.length < EXPORT_MAX);

    return { rows, labels, truncated: pageNo <= pages };
  }

  async function runExport(kind) {
    /* One at a time. A second click while the first is still collecting
       would fetch the whole set twice and hand back two files. */
    if (exporting) return;
    setExporting(true);
    try {
      const { rows, labels, truncated } = await fetchAllRows();
      const headers = exportHeaders();
      const body = exportRowsFrom(rows, labels);

      if (kind === "csv") {
        download(fileBase + ".csv", toCsv(headers, body, exportNumericCols()), "text/csv");
      } else if (kind === "excel") {
        download(fileBase + ".xls", toXlsHtml(cfg.title, headers, body, exportNumericCols()), "application/vnd.ms-excel");
      } else {
        printTable(cfg.title, headers, body);
      }

      /* Said out loud rather than silently short - a truncated export that
         looks complete is the problem this whole change is fixing. */
      setError(truncated
        ? `Exported the first ${body.length} rows. Narrow the filter to take the rest.`
        : null);
    } catch (e) {
      setError(`Could not build the export - ${e.message || "the server did not answer."}`);
    } finally {
      setExporting(false);
    }
  }

  /* Full-database export. Same query as above, but the server walks the
     endpoint page by page and writes every MongoDB field, not the table's
     columns. "All accessible" drops search and the filter card. */
  function fullExportParams(mode) {
    const params = {};
    if (business) params.business = business;
    if (location) params.location = location;
    if (finYear) params.finYear = finYear;
    if (mode !== "all") {
      if (search) params.search = search;
      Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
    }
    if (sort.key && sort.dir) {
      params.sortBy = sort.key;
      params.sortDir = sort.dir;
    }
    Object.entries(cfg.fixedQuery || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") params[k] = String(v);
    });
    return params;
  }

  async function runFullExport(mode) {
    if (exporting) return;
    if (scopePending || noBusiness) {
      setExportMessage({ tone: "err", text: "Select a business before exporting." });
      return;
    }
    setExporting(true);
    setExportMessage(null);
    try {
      const result = await exportFullData({
        endpoint: cfg.fullExport?.endpoint || cfg.endpoint,
        params: fullExportParams(mode),
        title: cfg.fullExport?.title || cfg.title,
        fileBase: cfg.fullExport?.fileBase || slugPath,
      });
      const size = formatFileSize(result.bytes);
      setExportMessage({
        tone: result.truncated ? "warn" : "ok",
        text: `${result.filename}${size ? ` (${size})` : ""} - ${result.rows.toLocaleString("en-IN")} record${result.rows === 1 ? "" : "s"}.`
          + (result.truncated ? " The server capped the export; narrow the filter to take the rest." : ""),
      });
    } catch (e) {
      setExportMessage({ tone: "err", text: `Could not build the full export - ${e.message || "the server did not answer."}` });
    } finally {
      setExporting(false);
    }
  }
  
  /* Opens the confirmation. The delete itself is confirmDelete, below. */
  function remove(idOrRow) {
    const row =
      idOrRow && typeof idOrRow === "object"
        ? idOrRow
        : (state.rows || []).find((r) => String(r._id) === String(idOrRow)) || { _id: idOrRow };
    setDeleteError("");
    setPendingDelete(row);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const r = await fetch(cfg.endpoint + "/" + pendingDelete._id, { method: "DELETE" });
      /* A refused delete used to look identical to a successful one - the
         row simply stayed. Business Masters returns 409 for the main
         branch. The reason now lands in the dialog, which stays up to
         carry it rather than handing it to a second native alert. */
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setDeleteError(d.error || "Could not delete this record.");
        return;
      }
      setPendingDelete(null);
      load();
    } catch (e) {
      setDeleteError(e.message || "Could not reach the server.");
    } finally {
      setDeleting(false);
    }
  }
 
  return (
    <>
      {/* Summary boxes. Driven by cfg.summaryCards - [{ k, label, f }] - and
          filled from the endpoint's `summary`, so the numbers cover every
          matching row rather than the page on screen. */}
      {cfg.summaryCards && state.summary && (
        <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {cfg.summaryCards.map((c) => (
            <div key={c.k} className="card flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">
                  {c.label}
                </div>
                {/* the figure wears the card's own colour, matching its icon */}
                <div
                  className={'mt-1 text-[20px] font-bold' + (c.color ? '' : ' text-brand')}
                  style={c.color ? { color: c.color } : undefined}
                >
                  {c.f === "amount"
                    ? Number(state.summary[c.k] || 0).toFixed(2)
                    : c.f === "wholeAmount"
                    ? Math.trunc(Number(state.summary[c.k] || 0))
                    : (state.summary[c.k] ?? 0)}
                </div>
                {/* optional breakdown under the figure - cfg.summaryCards
                    `breakdown` names a summary key holding [{ label, amount }] */}
                {c.breakdown && c.breakdownSide !== 'right' && Array.isArray(state.summary[c.breakdown]) && (
                  <div className="mt-1.5 space-y-0.5 border-t border-line pt-1.5 text-[12px]">
                    {state.summary[c.breakdown].map((b) => (
                      <div key={b.label} className="flex justify-between gap-3">
                        <span className="text-inkmuted">{b.label}</span>
                        <span className="font-semibold text-ink">
                          {c.f === "wholeAmount"
                          ? Math.trunc(Number(b.amount || 0))
                          : c.f === "qty"
                          ? Math.round(Number(b.amount || 0) * 100) / 100
                          : Number(b.amount || 0).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {/* `breakdownSide: 'right'` puts the breakdown BESIDE the
                  figure, each amount right after its label */}
              {c.breakdown && c.breakdownSide === 'right' && Array.isArray(state.summary[c.breakdown]) && (
                <div className="grid grid-cols-[auto_auto] items-baseline gap-x-2 gap-y-0.5 border-l border-line pl-4 text-[12px]">
                  {state.summary[c.breakdown].map((b) => (
                    <div key={b.label} className="contents">
                      <span className="text-inkmuted">{b.label}</span>
                      <span className="font-semibold text-ink">
                        {c.f === "wholeAmount"
                          ? Math.trunc(Number(b.amount || 0))
                          : c.f === "qty"
                          ? Math.round(Number(b.amount || 0) * 100) / 100
                          : Number(b.amount || 0).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {/* the card's mark, far right, in the figure's colour on a
                  tint of it */}
              {c.icon && (
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                  style={{ backgroundColor: (c.color || '#2563a9') + '1a', color: c.color || '#2563a9' }}
                >
                  <Icon name={c.icon} size={20} stroke={2} />
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {cfg.aboveCardButton && (
        <button type="button" className="btn btn-primary mb-3">
          <Icon name="grid" size={14} /> {cfg.aboveCardButton}
        </button>
      )}
 
      {cfg.filters && (cfg.filterGroups ? (
        /* a screen that declares filterGroups gets the Master Stock Report's
           grouped, collapsible card instead of the plain one. Both call the
           same setFilters, so the request, paging and exports are unchanged. */
        <EccomProductFilterCard
          filters={cfg.filters}
          groups={cfg.filterGroups}
          headerDates={cfg.headerDates}
          loading={loading}
          onSearch={(f) => {
            setPage(1);
            setFilters(f);
          }}
          onReset={(nextFilters) => {
            setSearchInput("");
            setSearch("");
            setPerPage(null);
            setSort({ key: null, dir: null });
            setPage(1);
            setFilters(nextFilters);
          }}
        />
      ) : (
        <FilterPanel
          filters={cfg.filters}
          onSearch={(f) => {
            setPage(1);
            setFilters(f);
          }}
        />
      ))}
 
      {/* A SECOND LIST ABOVE THIS ONE, for a screen that wants the same
          endpoint split into two sections - the Inter Company Delivery
          Challan screen shows what the receiver has not approved yet above
          what they have.

          It sits HERE, below the summary boxes and the filter card, so the
          screen keeps its familiar top: the boxes and the filter belong to
          the whole screen, and a section slotted in above them would push
          them into the middle of the page.

          A plain node, rendered only when a screen passes one, so the other
          55 lists that use this component are untouched. */}
      {cfg.beforeTable || null}

      {modal && (
        <ModalForm
          cfg={cfg}
          slug={slugPath}
          onClose={() => setModal(false)}
          onSaved={() => {
            setModal(false);
            load();
          }}
        />
      )}

      {editRow && cfg.formMode === "modal" && (
        <ModalForm
          cfg={cfg}
          slug={slugPath}
          recordId={editRow._id}
          onClose={() => setEditRow(null)}
          onSaved={() => {
            setEditRow(null);
            load();
          }}
        />
      )}
 
      <div className="card">
        <div className="card-head">
          <span className="card-title">{cfg.title}</span>
          <span className="flex-1" />
          {cfg.extraAction && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => router.push(cfg.extraAction.href)}
            >
              <Icon name={cfg.extraAction.icon || "grid"} size={14} />{" "}
              {cfg.extraAction.label}
            </button>
          )}
          {cfg.showRefresh !== false && (
            <button type="button" className="btn btn-ghost" onClick={load}>
              <Icon name="refresh" size={14} /> Refresh
            </button>
          )}
        </div>
 
        <div className="card-body">
          <Toolbar
            columns={columns}
            hidden={hidden}
            onToggleColumn={(t) =>
              setHidden((h) =>
                h.includes(t) ? h.filter((x) => x !== t) : [...h, t],
              )
            }
            search={searchInput}
            onSearch={setSearchInput}
            onAdd={() => {
              if (cfg.formMode === "modal") return setModal(true);
              /* Carry the top bar's scope onto the add screen.

                 A full-screen screen like the POS till is outside this layout
                 and has its own Business / Location pickers, which it seeds
                 from the query string. Without this it opened on its OWN
                 defaults, so ADD from a list showing one branch could land the
                 operator on another - and the first scan would be billed
                 against the wrong one.

                 Only what the list itself declares is passed on, so a screen
                 that is not scoped is left alone. */
              if (cfg.addHref) {
                const needs = cfg.scope || [];
                const carry = new URLSearchParams();
                if (needs.includes("business") && business) carry.set("business", business);
                if (needs.includes("location") && location) carry.set("location", location);
                if (needs.includes("finYear") && finYear) carry.set("finYear", finYear);
                const qs = carry.toString();
                const url = cfg.addHref + (qs ? (cfg.addHref.includes("?") ? "&" : "?") + qs : "");
                /* cfg.addNewTab opens the add screen in a new browser tab and
                   leaves the list where it is - POS opens the till this way */
                if (cfg.addNewTab) { window.open(url, "_blank", "noopener"); return undefined; }
                window.open(url, "_blank", "noopener");
                return undefined;
              }
              /* Add opens in a new browser tab (30-10-2026) */
              window.open(base + "/add", "_blank", "noopener");
              return undefined;
            }}
            showAdd={cfg.showAdd !== false}
            addDisabled={!mayCreate}
            addDisabledReason="You do not have Create permission for this screen."
            showCsv={cfg.showCsv !== false}
            exporting={exporting}
            onExportCsv={() => runExport("csv")}
            onExportExcel={() => runExport("excel")}
            onExportPdf={() => runExport("pdf")}
            onExportFull={isListEndpointAllowed(cfg.fullExport?.endpoint || cfg.endpoint) ? runFullExport : null}
            exportingLabel={`Building the full ${cfg.title} export...`}
          />
 
          {exporting && (
            <div className="mt-2 text-[12.5px] text-inkmuted">
              Collecting every row the filter matches for the download...
            </div>
          )}
          {exportMessage && (
            <div className={'mt-2 text-[12.5px] ' + (exportMessage.tone === 'err' ? 'text-danger' : exportMessage.tone === 'warn' ? 'text-[#9a6700]' : 'text-okgreen')}>
              {exportMessage.text}
            </div>
          )}

          <div className="mt-3 overflow-x-auto">
            <table className={"dt" + (cfg.nowrapHead ? " dt-nowrap-head" : "") + (cfg.compact ? " dt-compact" : "") + (cfg.tableClass ? " " + cfg.tableClass : "")}>
              <thead>
                <tr>
                  {actionPos === "left" && (
                    <th className={(verticalActions || cfg.compact) ? "w-[1%] whitespace-nowrap !px-1.5 text-center" : undefined}>Action</th>
                  )}
                  {cfg.serialNumber && <th>#</th>}
                  {visible.map((c, i) => (
                    c.k && c.sortable !== false && (cfg.sortable === true || (cfg.sortable || []).includes(c.k)) ? (
                      <SortHeader
                        key={c.t + i}
                        label={c.t}
                        sortKey={c.sortKey || c.k}
                        sort={sort}
                        className={c.thClass}
                        style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
                        onSort={(next) => { setSort(next); setPage(1); }}
                      />
                    ) : (
                      <th
                        key={c.t + i}
                        className={c.thClass}
                        style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
                      >{c.t}</th>
                    )
                  ))}
                  {actionPos === "right" && (
                    <th className={(verticalActions || cfg.compact) ? "w-[1%] whitespace-nowrap !px-1.5 text-center" : undefined}>Action</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {(loading || scopePending) && (
                  <tr>
                    <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
                      <span className="spin" />
                    </td>
                  </tr>
                )}
                {!loading && !scopePending && error && (
                  <tr>
                    <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty text-danger">
                      {error}{" "}
                      <button type="button" className="underline" onClick={load}>
                        Retry
                      </button>
                    </td>
                  </tr>
                )}
                {!loading && !scopePending && !error && noBusiness && (
                  <tr>
                    <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
                      Select a business to view this list.
                    </td>
                  </tr>
                )}
                {!loading && !scopePending && !error && !noBusiness && !searched && (
                  <tr>
                    <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
                      Use the filter above to search.
                    </td>
                  </tr>
                )}
                {!loading && !scopePending && !error && !noBusiness && searched && state.rows.length === 0 && (
                  <tr>
                    <td colSpan={visible.length + 1 + (cfg.serialNumber ? 1 : 0)} className="dt-empty">
                      {cfg.emptyText || "No Data.."}
                    </td>
                  </tr>
                )}
                {/* rows are kept on screen through an error - a failed refresh
                    should not wipe the list the operator was looking at */}
                {!loading && !scopePending &&
                  state.rows.map((row, rowIndex) => {
                    const actions = (
                      <td className={(verticalActions || cfg.compact) ? "w-[1%] whitespace-nowrap !px-1.5 !py-1 align-middle" : undefined}>
                        {actionVariant === "dropdown" ? (
                          <ActionMenu
                            items={rowActions(row)}
                            emptyReason="You do not have permission for any action on this screen."
                            open={menuFor === row._id}
                            onToggle={() =>
                              setMenuFor((m) =>
                                m === row._id ? null : row._id,
                              )
                            }
                            onGo={(href) => {
                              setMenuFor(null);
                              router.push(href);
                            }}
                            onAction={(action, item) => {
                              setMenuFor(null);
                              if (action === 'delete') {
                                remove(item.rowId);
                              }
                              if (action === 'click') item.onClick(item.row);
                            }}
                          />
                        ) : actionVariant === "buttons" ? (
                          /* The same entries the dropdown would list, laid out
                             either horizontally or in a compact vertical stack.
                             Vertical is opt-in (cfg.actionLayout = "vertical"):
                             one button per line, each as wide as the widest
                             label, so the column stays narrow and nothing
                             overlaps or wraps. */
                          <span className={verticalActions
                            ? "inline-flex w-max flex-col items-stretch gap-[3px]"
                            : ("inline-flex flex-nowrap items-center whitespace-nowrap " + (cfg.compact ? "gap-1" : "gap-1.5"))
                          }>
                            {rowActions(row).length === 0 ? (
                              <span className="text-[11px] text-inkmuted">No actions</span>
                            ) : rowActions(row).map((m, mIdx) => {
                              const actLabel = typeof m.label === 'function' ? m.label(row) : m.label;
                              const actTooltip = typeof m.tooltip === 'function' ? m.tooltip(row) : (m.tooltip || actLabel);
                              const actIcon = typeof m.icon === 'function' ? m.icon(row) : m.icon;
                              const actTone = typeof m.tone === 'function' ? m.tone(row) : m.tone;
                              const toneCls = actTone
                                || (m.action === 'delete' ? ACTION_TONE.trash : '')
                                || ACTION_TONE[actIcon]
                                || 'act-blue';
                              return (
                              <button
                                key={actLabel || mIdx}
                                type="button"
                                className={verticalActions
                                  ? ('eccom-act-btn ' + toneCls)
                                  : ('act-btn shrink-0 ' + toneCls)
                                }
                                title={actTooltip}
                                aria-label={actTooltip}
                                onClick={() => {
                                  if (m.action === 'delete') { remove(m.rowId); return; }
                                  if (m.onClick) { m.onClick(m.row); return; }
                                  if (actIcon === "eye" && m.href) { setDetailHref(m.href); setDetailRow(m.row); return; }
                                  if (m.href) {
                                    if (actIcon === "pencil") { window.open(m.href, "_blank", "noopener"); return; }
                                    router.push(m.href);
                                  }
                                }}
                              >
                                <Icon name={actIcon || 'eye'} size={verticalActions ? 10 : (cfg.compact ? 13 : 15)} />
                                {verticalActions && !cfg.actionIconOnly && <span>{actLabel}</span>}
                              </button>
                              );
                            })}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            {(
                              /* actionIcons may be a plain array, or a
                                 function of the row when a particular record
                                 shouldn't be offered every action - Business
                                 Masters drops "delete" on the main branch, so
                                 the button isn't shown for something the API
                                 would refuse anyway. */
                              typeof cfg.actionIcons === "function"
                                ? cfg.actionIcons(row) || []
                                : cfg.actionIcons || ["view", "edit", "delete"]
                            ).filter((a) => (a === "edit" ? mayUpdate : a === "delete" ? mayDelete : true)).map((a) => {
                              if (a === "view")
                                return (
                                  <button
                                    key={a}
                                    className="act-btn act-blue"
                                    title="View"
                                    onClick={() => (cfg.viewModal || cfg.viewModalRender) ? setViewRow(row) : setDetailRow(row)}
                                  >
                                    <Icon name="eye" size={12} />
                                  </button>
                                );
                              if (a === "edit")
                                return (
                                  <button
                                    key={a}
                                    className="act-btn act-amber"
                                    title="Edit"
                                    onClick={() => {
                                      if (cfg.formMode === "modal") {
                                        setEditRow(row);
                                      } else {
                                        /* Edit opens in a new browser tab (30-10-2026) */
                                        window.open(base + "/" + row._id, "_blank", "noopener");
                                      }
                                    }}
                                  >
                                    <Icon name="pencil" size={12} />
                                  </button>
                                );
                              if (a === "print")
                                return (
                                  <button
                                    key={a}
                                    className="act-btn act-blue"
                                    title="Print"
                                    /* window.print() here prints the LIST,
                                       which globals.css blanks at print time
                                       (only .print-doc is visible). A screen
                                       that has a real print page names it in
                                       cfg.printHref; the old behaviour stays
                                       for any list that does not. */
                                    onClick={() => (cfg.printHref
                                      ? router.push(cfg.printHref(row))
                                      : window.print())}
                                  >
                                    <Icon name="file" size={12} />
                                  </button>
                                );
                              return (
                                <button
                                  key={a}
                                  className="act-btn act-red"
                                  title="Delete"
                                  onClick={() => remove(row._id)}
                                >
                                  <Icon name="trash" size={12} />
                                </button>
                              );
                            })}
                            {cfg.actionExtraButton && (
                              <button
                                className="btn h-6 px-2 text-[11px]"
                                onClick={() => window.print()}
                              >
                                <Icon name="file" size={11} />{" "}
                                {cfg.actionExtraButton}
                              </button>
                            )}
                          </span>
                        )}
                      </td>
                    );
                    return (
                      <tr key={row._id}>
                        {actionPos === "left" && actions}
                        {cfg.serialNumber && <td>{(page - 1) * (numberedPager ? (perPage || state.perPage || PER_PAGE) : PER_PAGE) + rowIndex + 1}</td>}
                        {visible.map((c, i) => (
                          <td
                            key={c.t + i}
                            className={c.tdClass}
                            style={c.minWidth ? { minWidth: c.minWidth, width: c.minWidth } : undefined}
                          >{cellValue(row, c)}</td>
                        ))}
                        {actionPos === "right" && actions}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
 
          {numberedPager ? (
            <NumberedPager
              page={state.page}
              pages={state.pages}
              total={state.total}
              shown={state.rows.length}
              perPage={perPage || state.perPage || PER_PAGE}
              onPage={setPage}
              onPerPage={(n) => { setPerPage(n); setPage(1); }}
            />
          ) : (
          <div className="flex items-center pt-3 text-[13px] text-cell">
            <span>
              Page <b className="text-brand-link">{state.page}</b> of{" "}
              {state.pages}
            </span>
            <span className="flex-1" />
            <span className="flex gap-2">
              {/* arrows rather than "Previous" / "Next" text; the words stay
                  as the tooltip and the screen-reader label */}
              <button
                className="btn !px-2.5"
                title="Previous"
                aria-label="Previous page"
                disabled={state.page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <Icon name="chevL" size={16} />
              </button>
              <button
                className="btn !px-2.5"
                title="Next"
                aria-label="Next page"
                disabled={state.page >= state.pages}
                onClick={() => setPage((p) => p + 1)}
              >
                <Icon name="chevR" size={16} />
              </button>
            </span>
          </div>
          )}
        </div>
      </div>
      {/* A SCREEN'S OWN VIEW POPUP. cfg.viewModal above is the Goods Received
          Return preview and is written around that document's own fields -
          vendor, GRT number - so it cannot show anything else. Rather than
          teach it a second shape, a screen can hand over a renderer and draw
          the panel itself; Stock Adjustments does.

          Only the backdrop is shared. Clicking it closes, and a click inside
          is stopped so the panel does not close under the operator's own
          hands. Lists that set neither keep routing to their [id] page. */}
      {viewRow && cfg.viewModalRender && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onMouseDown={() => setViewRow(null)}
        >
          <div className="my-4 w-full max-w-6xl" onMouseDown={(e) => e.stopPropagation()}>
            {cfg.viewModalRender(viewRow, state.labels, () => setViewRow(null))}
          </div>
        </div>
      )}

      {viewRow && cfg.viewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={() => setViewRow(null)}>
          <div className="max-h-[90vh] w-full max-w-6xl overflow-auto rounded-lg bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
            <div className="flex items-center border-b border-line px-5 py-3"><span className="card-title">Preview {cfg.title}</span><span className="flex-1" /><button type="button" className="btn btn-primary mr-2" onClick={() => window.print()}>Download / Print</button><button type="button" className="btn" onClick={() => setViewRow(null)}>Close</button></div>
            <div className="grid grid-cols-1 gap-2 border-b border-line p-5 text-sm md:grid-cols-4"><div><b>Vendor:</b> {state.labels[String(viewRow.supplierId)] || viewRow.supplierName || '-'}</div><div><b>GRT No:</b> {viewRow.grtNo || '-'}</div><div><b>GRT Date:</b> {fmt('date', viewRow.grtDate)}</div><div><b>Total Qty:</b> {viewRow.qty || 0}</div>{['oldStock', 'vendorGstNo', 'grcNumber', 'vendorDocNo', 'vendorDocDate', 'purchaseGroupId', 'occasion', 'purchaseTermId', 'agentId', 'logisticId'].map((key) => <div key={key}><b>{key}:</b> {key.endsWith('Date') ? fmt('date', viewRow[key]) : key.endsWith('Id') ? (state.labels[String(viewRow[key])] || viewRow[key] || '-') : (viewRow[key] || '-')}</div>)}</div>
            <div className="overflow-x-auto p-5"><table className="dt min-w-[1450px]"><thead><tr><th>SL.No</th><th>Barcode</th><th>Item Code</th><th>Item Name</th><th>HSN</th><th>Pur Rate</th><th>Final NET</th><th>Retail Price</th><th>Qty</th><th>GST %</th><th>Before GST</th><th>IGST Amount</th><th>CGST Amount</th><th>SGST Amount</th><th>Net Amount</th></tr></thead><tbody>{(() => { const items = Array.isArray(viewRow.items) ? viewRow.items : []; const totals = { qty: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0, net: 0 }; const rows = items.map((item, index) => { const qty = Number(item.qty) || 0; const finalNet = Number(item.finalNet || item.purRate) || 0; const taxable = finalNet * qty; const gstAmount = taxable * ((Number(item.gst) || 0) / 100); const amounts = { qty, taxable, igst: 0, cgst: gstAmount / 2, sgst: gstAmount / 2, net: taxable + gstAmount }; Object.keys(totals).forEach((key) => { totals[key] += amounts[key]; }); return <tr key={item._id || index}><td>{index + 1}</td><td>{item.barcodeGenerated || item.barcodeNo || '-'}</td><td>{item.itemCode || '-'}</td><td>{item.supplierDescription || item.itemName || item.printDescription || '-'}</td><td>{item.hsn || '-'}</td><td>{item.purRate || '-'}</td><td>{item.finalNet || '-'}</td><td>{item.retailPrice || item.offerPrice || '-'}</td><td>{qty.toFixed(2)}</td><td>{item.gst || 0}%</td><td>{taxable.toFixed(2)}</td><td>{amounts.igst.toFixed(2)}</td><td>{amounts.cgst.toFixed(2)}</td><td>{amounts.sgst.toFixed(2)}</td><td>{amounts.net.toFixed(2)}</td></tr>; }); if (!items.length) return <tr><td colSpan={15} className="dt-empty">No items selected.</td></tr>; return <>{rows}<tr className="font-semibold"><td colSpan={8}>Total</td><td>{totals.qty.toFixed(2)}</td><td>-</td><td>{totals.taxable.toFixed(2)}</td><td>{totals.igst.toFixed(2)}</td><td>{totals.cgst.toFixed(2)}</td><td>{totals.sgst.toFixed(2)}</td><td>{totals.net.toFixed(2)}</td></tr></>; })()}</tbody></table></div>
          </div>
        </div>
      )}

      {/* ------------------------------------------- record preview --- */}
      {/* Every column the screen defines, hidden ones included: the dialog
          is where you go to see what the table is not showing. cellValue is
          the table's own renderer, so a pill, a date or a resolved
          reference reads here exactly as it does in the row. */}
      <Modal
        open={Boolean(detailRow)}
        size="lg"
        title={(cfg.title || "Record") + " details"}
        onClose={() => { setDetailRow(null); setDetailHref(null); }}
        footer={
          <>
            {detailHref && (
              <button type="button" className="btn" onClick={() => { const h = detailHref; setDetailRow(null); setDetailHref(null); router.push(h); }}>
                Open full page
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => { setDetailRow(null); setDetailHref(null); }}>
              Close
            </button>
          </>
        }
      >
        {detailRow && (
          <>
            {/* The columns first, in the screen's own order and through its
                own renderer, so a pill, a date or a resolved reference reads
                here exactly as it does in the row. */}
            <dl className="rec-grid">
              {columns.map((c, i) => (
                <div key={c.t + i} className="rec-row">
                  <dt className="rec-k">{c.t}</dt>
                  <dd className="rec-v">
                    {cellValue(detailRow, c) || <span className="rec-empty">&mdash;</span>}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Then everything else the record carries. The table shows what
                a list needs; this is where the rest of the record lives. */}
            {extraFields(detailRow).length > 0 && (
              <>
                <p className="rec-more">Other details</p>
                <dl className="rec-grid">
                  {extraFields(detailRow).map(([k, v]) => (
                    <div key={k} className="rec-row">
                      <dt className="rec-k">{humanKey(k)}</dt>
                      <dd className="rec-v">{v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </>
        )}
      </Modal>

      {/* ------------------------------------------ delete, confirmed --- */}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        recordName={pendingDelete ? rowLabel(pendingDelete) : ""}
        busy={deleting}
        error={deleteError}
        onCancel={() => { setPendingDelete(null); setDeleteError(""); }}
        onConfirm={confirmDelete}
      />

    </>
  );
}

