import { Supplier, Customer, Agent } from '@/lib/contacts';
import ContactType from '@/models/ContactType';
import Item from '@/models/Item';
import ProductGroup from '@/models/ProductGroup';
import ProductFilter from '@/models/ProductFilter';
import Uom from '@/models/Uom';
import AttributeAddon from '@/models/AttributeAddon';
import Hsn from '@/models/Hsn';
import Tax from '@/models/Tax';
import CityGroup from '@/models/CityGroup';
import PurchaseCharge from '@/models/PurchaseCharge';
import PurchaseTerm from '@/models/PurchaseTerm';
import SalesTerm from '@/models/SalesTerm';
import PaymentMethod from '@/models/PaymentMethod';
import Transporter from '@/models/Transporter';
import Vehicle from '@/models/Vehicle';
import Driver from '@/models/Driver';
import TransportRoute from '@/models/TransportRoute';
import PurchaseGroup from '@/models/PurchaseGroup';
import Ledger from '@/models/Ledger';
import LedgerGroup from '@/models/LedgerGroup';

/* EVERY MASTER DATA MODULE THE ERP ACTUALLY HAS.

   The Roles & Permissions screen shows one Universal / Location Based control
   per entry, and the list / dropdown routes resolve the same key when they
   decide which records to return. One registry, so a module cannot be
   configurable on the screen while nothing enforces it, and a route cannot
   enforce a module the screen never offers.

   Keyed by a stable short key rather than a sidebar href, because a master is
   read from several screens (Suppliers from Purchase, GRC and Reports) while
   its SCOPE is a property of the master itself.

   recordScope says whether the model carries per-record availability
   (`scope` + `locationIds`). Where it does not, the module can still be
   configured - and the list/picker queries honour it - but existing records
   have no location assignment, so they stay visible until a record is saved
   with one. Those modules say so on the screen rather than pretending the
   conversion did something.

   optionRefs maps the `ref` names /api/options already uses onto the module,
   so dropdowns honour scope without every caller passing a module key. */

export const MASTER_DATA_MODULES = [
  {
    key: 'supplier',
    label: 'Suppliers',
    group: 'Contacts',
    href: '/admin/contact/supplier',
    model: Supplier,
    recordScope: true,
    optionRefs: ['supplier'],
  },
  {
    key: 'customer',
    label: 'Customers',
    group: 'Contacts',
    href: '/admin/contact/customer',
    model: Customer,
    recordScope: true,
    optionRefs: ['customer'],
  },
  {
    key: 'agent',
    label: 'Agents',
    group: 'Contacts',
    href: '/admin/contact/agent',
    model: Agent,
    recordScope: true,
    optionRefs: ['agent'],
  },
  {
    key: 'contact-type',
    label: 'Contact Types',
    group: 'Contacts',
    href: '/admin/contact/contact-type',
    model: ContactType,
    recordScope: false,
    optionRefs: ['contact-type', 'contact-type-agent', 'contact-type-supplier', 'contact-type-customer'],
  },
  {
    key: 'item',
    label: 'Items / Products',
    group: 'Inventory',
    href: '/admin/inventory/item',
    model: Item,
    recordScope: true,
    optionRefs: ['item', 'item-code'],
  },
  {
    key: 'product-group',
    label: 'Item Groups / Categories',
    group: 'Inventory',
    href: '/admin/inventory/product/group',
    model: ProductGroup,
    recordScope: false,
    optionRefs: ['product/group', 'product/group-parent'],
  },
  {
    key: 'product-filter',
    label: 'Filters / Brands',
    group: 'Inventory',
    href: '/admin/inventory/product/filter',
    model: ProductFilter,
    recordScope: false,
    optionRefs: ['product/filter'],
  },
  {
    key: 'uom',
    label: 'Units of Measurement',
    group: 'Inventory',
    href: '/admin/inventory/uom',
    model: Uom,
    recordScope: false,
    optionRefs: ['uom'],
  },
  {
    key: 'attribute-addon',
    label: 'Attribute Addons',
    group: 'Inventory',
    href: '/admin/inventory/attribute-addon',
    model: AttributeAddon,
    recordScope: false,
    optionRefs: ['attribute-addon'],
  },
  {
    key: 'hsn',
    label: 'HSN',
    group: 'Masters',
    href: '/admin/setting/hsn',
    model: Hsn,
    recordScope: false,
    optionRefs: ['hsn'],
  },
  {
    key: 'tax',
    label: 'Tax Masters',
    group: 'Masters',
    href: '/admin/setting/tax',
    model: Tax,
    recordScope: false,
    optionRefs: ['tax'],
  },
  {
    key: 'city-group',
    label: 'City Groups',
    group: 'Masters',
    href: '/admin/setting/citygroup',
    model: CityGroup,
    recordScope: false,
    optionRefs: ['citygroup'],
  },
  {
    key: 'purchase-charge',
    label: 'Purchase Charges',
    group: 'Masters',
    href: '/admin/setting/purchase/master/charge',
    model: PurchaseCharge,
    recordScope: false,
    optionRefs: ['purchase/master/charge'],
  },
  {
    key: 'purchase-term',
    label: 'Purchase Terms',
    group: 'Masters',
    href: '/admin/setting/purchase/master/term',
    model: PurchaseTerm,
    recordScope: false,
    optionRefs: ['purchase/master/term'],
  },
  {
    key: 'sales-term',
    label: 'Sales Terms',
    group: 'Masters',
    href: '/admin/setting/sales/master/term',
    model: SalesTerm,
    recordScope: false,
    optionRefs: ['sales/master/term'],
  },
  {
    key: 'payment-method',
    label: 'Payment Methods',
    group: 'Masters',
    href: '/admin/setting/paymentmethod',
    model: PaymentMethod,
    recordScope: false,
    optionRefs: ['paymentmethod'],
  },
  {
    key: 'purchase-group',
    label: 'Purchase Groups',
    group: 'Masters',
    href: '/admin/setting/purchasegroup',
    model: PurchaseGroup,
    recordScope: false,
    optionRefs: ['purchasegroup'],
  },
  {
    key: 'ledger',
    label: 'Ledgers',
    group: 'Masters',
    href: '/admin/setting/ledger',
    model: Ledger,
    recordScope: false,
    optionRefs: ['ledger'],
  },
  {
    key: 'ledger-group',
    label: 'Ledger Groups',
    group: 'Masters',
    href: '/admin/setting/ledgergroups',
    model: LedgerGroup,
    recordScope: false,
    optionRefs: ['ledgergroups'],
  },
  {
    key: 'transporter',
    label: 'Transporters',
    group: 'Transportation',
    href: '/admin/transport/transporter',
    model: Transporter,
    recordScope: false,
    optionRefs: ['transporter'],
  },
  {
    key: 'vehicle',
    label: 'Vehicles',
    group: 'Transportation',
    href: '/admin/transport/vehicle',
    model: Vehicle,
    recordScope: false,
    optionRefs: ['vehicle'],
  },
  {
    key: 'driver',
    label: 'Drivers',
    group: 'Transportation',
    href: '/admin/transport/driver',
    model: Driver,
    recordScope: false,
    optionRefs: ['driver'],
  },
  {
    key: 'transport-route',
    label: 'Routes',
    group: 'Transportation',
    href: '/admin/transport/route',
    model: TransportRoute,
    recordScope: false,
    optionRefs: ['transport-route'],
  },
];

export function moduleByKey(key) {
  return MASTER_DATA_MODULES.find((m) => m.key === key) || null;
}

export function moduleByOptionRef(ref) {
  if (!ref) return null;
  return MASTER_DATA_MODULES.find((m) => (m.optionRefs || []).includes(ref)) || null;
}
