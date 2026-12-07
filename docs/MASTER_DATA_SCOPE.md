# Master Data Scope & Permission Inheritance

Staff Management → Roles & Permissions → **Master Data Scope**.

Two settings that used to be one question are now answered separately:

| Concern | What it controls | Stored in | Enforced by |
|---|---|---|---|
| **Role permissions** | what a role may do on a screen | `rolepermission` (per business, per role) | `lib/screenPermission.js` on every wired route |
| **Master data scope** | whether a master's records are shared across locations or belong to specific ones | `masterdatascope` (per business, per master) | `lib/masterDataScope.js` on list, picker and by-id routes |

Universal availability never means universal access. A user still needs the
module's Read permission and an authorized business/location; the scope
setting decides only which of the records they are allowed to read exist for
them.

---

## 1. Existing architecture (as found)

- `models/User.js` — `role`, `businessId`, `locationIds` (empty = all, the
  pre-existing behaviour), `allow`/`deny`.
- `lib/rbac.js` / `app/api/role-permission/route.js` — per-business matrix,
  edited on the same page, applied by `screenDenial()`.
- `lib/locationAccess.js` — `resolveAuthorizedScope()` resolves the effective
  business + location set from the user's assigned `locationIds`. Never
  widened by a query string.
- Masters carried `businessId` only. Nothing carried a location, so any
  per-location sharing had to be introduced as an *addition*, not a rewrite.

## 2. Masters discovered and covered

`lib/masterDataRegistry.js` is the single list (23 modules). Keys are stable,
not hrefs, because a master is read from several screens.

Contacts: Suppliers, Customers, Agents, Contact Types.
Inventory: Items/Products, Item Groups/Categories, Filters/Brands, UOM,
Attribute Addons.
Masters: HSN, Tax, City Groups, Purchase Charges, Purchase Terms, Sales Terms,
Payment Methods, Purchase Groups, Ledgers, Ledger Groups.
Transportation: Transporters, Vehicles, Drivers, Routes.

Per-record availability (`scope` + `locationIds`) is supported by **Suppliers,
Customers, Agents and Items** — the models that were extended. The rest store
the module setting and honour it in queries; their existing records carry no
assignment, which the UI states plainly.

Stock Points, Cash Counters and Location Settings are intentionally absent:
they already belong to one location and are not shared masters.

## 3. Module scope

`models/MasterDataScope.js` — one document per `businessId + module`:

```
{ businessId, module: 'supplier', scope: 'universal' | 'location',
  updatedBy, migratedAt, migratedFrom }
```

No document = **universal** = exactly how every master behaved before this
shipped. Saving a document changes the default for new records and narrows
reads; it never rewrites existing rows.

`app/api/master-data-scope/route.js` (ADMIN_ALL only):

- `GET  ?business=` → every module with saved scope, record count, shared /
  assigned / unassigned counts, locations under the business.
- `GET  ?business=&module=` → migration preview for that module.
- `POST { business, module, scope, strategy, locationId }` → save + migrate.

## 4. Record-level scope

`models/contactSchema.js` (supplier/customer/agent, plus the legacy
`models/Contact.js` used while `CONTACT_STORAGE` is unset) and `models/Item.js`
carry:

```
scope:       'universal' | 'locations' | null
locationIds: [ObjectId]
```

`null` = predates the setting, treated as universal. Availability Scope and
Availability Locations appear on the Supplier, Customer, Agent and Item forms.
The server — not the form — decides what is allowed
(`resolveRecordScope` in `lib/masterDataScope.js`):

- no choice → the module's setting decides (location modules use the current
  location);
- `locations` → at least one authorized location; any location of the business
  for an administrator;
- `universal` on a **location-based** module → administrator only, so a branch
  user cannot hand their record to every branch.

## 5. Enforcement points

| Path | Change |
|---|---|
| `app/api/supplier/route.js`, `customer/route.js`, `agent/route.js` | list filter + create scope default |
| `app/api/item/route.js` | list filter + create scope default |
| `app/api/{supplier,customer,agent,item}/[id]/route.js` | by-id availability guard, edit scope (record ids only) |
| `app/api/options/route.js` | every picker whose `ref` maps to a module — Purchase, Sales, POS, GRC, GRT, Inventory, reports |
| `app/admin/staff-management/roles-permissions/MasterDataScopePanel.jsx` | the UI |

The scope clause is always pushed into `$and`, never `$or`, so it cannot
clobber a list's search filter. A location-based module returns:

```
{ $or: [
    { scope: { $in: ['universal', null] } },          // shared or legacy
    { scope: 'locations', locationIds: { $in: authorizedLocationIds } },
] }
```

Unrestricted administrators are not narrowed — they may read every location of
the business, which is not the same as every business.

## 6. Converting a module

The toggle never saves on click. It opens the preview:

- **Universal → Location Based**
  - *Keep existing records available everywhere* (default): marks unassigned
    rows `universal`. Nothing moves, nothing is hidden.
  - *Assign to one location*: the administrator names the location. Shared
    records are never split arbitrarily.
- **Location Based → Universal**: every row is marked `universal`;
  `locationIds` is kept, so changing back does not lose the assignment.

Neither direction duplicates, deletes or re-points a record. Transaction
references (`supplierId`, `customerId`, `agentId`, `itemId`) are untouched
because ids never change.

## 7. Security

- Scope settings: `ADMIN_ALL` only, business checked against the session's
  authorized businesses.
- Reads: the route's screen gate (role permission) runs first; the scope filter
  runs after it. Neither replaces the other.
- Writes: the server stamps `businessId`, validates location assignments
  against the caller's authorized set, and refuses unauthorized universal
  creation.
- Direct URLs: `availabilityDenial()` blocks an explicitly location-assigned
  record reached by id from outside its locations.

## 8. Verification

- `npm run build` — production build passes.
- Pure scope logic (registry completeness, default resolution, clause shape,
  record-scope resolution incl. refusals): passing.
- `npm run test:master-scope` — read-only checks against the real database:
  module count, defaults, per-module independence, legacy records still
  visible under a location-based module, record-scope rules, and record counts
  unchanged before/after. **Not run here: no MongoDB server in this
  environment** (`127.0.0.1:27017` refused).

## 9. Known limitations

- Module scope is honoured by the master **list APIs wired above** and by
  **every picker** through `/api/options`. List pages of the smaller masters
  (UOM, HSN, Tax, terms, ledgers, transport) are not narrowed yet; they are
  universal by default, so nothing changes until one is switched to Location
  Based — at which point the pickers are already correct but the list page
  would still show every record.
- Only Suppliers, Customers, Agents and Items can store a per-record
  assignment; the UI says so before converting.
- The legacy `contact` collection is used when `CONTACT_STORAGE` is unset; its
  schema was extended so the assignment is not dropped there either.
