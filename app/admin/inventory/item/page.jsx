'use client';
import ListView from '@/components/ListView';

/* Items - list. Columns declared here, not fetched from a registry. */

const CONFIG = {
  title: "Items",
  basePath: '/admin/inventory/',
  slugPath: "item",
  endpoint: '/api/item',
  /* numbered pager with Rows-per-page, and every column header sorts on
     click (components/ListView.jsx) */
  pager: 'numbered',
  sortable: true,
  scope: ["business"],
  addTitle: "Add Item",
  serialNumber: true,  // Enable serial numbers
  columns: [
    { k: "itemCode", t: "Item Code" },
    // Keep Item Type in the record preview and exports.
    { k: "itemType", t: "Item Type", hideInList: true },
    { k: "hsnId", t: "HSN Code", f: "ref" },
    { k: "uomId", t: "UOM", f: "ref" },
    // { k: "prefix", t: "Prefix" },
    // { k: "itemCode", t: "Item Code" },
    // { k: "groupId", t: "Group", f: "ref" },
    { k: "subGroupId", t: " Group", f: "ref" },
  ],
};

export default function ItemListPage() {
  return <ListView cfg={CONFIG} />;
}
