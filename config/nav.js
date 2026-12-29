import {
  LuGauge,
  LuSettings,
  LuBuilding2,
  LuMapPin,
  LuLayers3,
  LuBookOpen,
  LuGitBranch,
  LuSlidersHorizontal,
  LuFileCog,
  LuShoppingBag,
  LuWarehouse,
  LuMonitor,
  LuBarcode,
  LuBinary,
  LuSplit,
  LuTag,
  LuCreditCard,
  LuPercent,
  LuReceipt,
  LuMap,
  LuBadgeIndianRupee,
  LuFileText,
  LuHeart,
  LuShieldCheck,
  LuMonitorCog,
  LuShoppingCart,
  LuPanelTop,
  LuMapPinned,
  LuContact,
  LuGrid3X3,
  LuFilter,
  LuPackage,
  LuRuler,
  LuPuzzle,
  LuBox,
  LuPrinter,
  LuScanBarcode,
  LuClipboardList,
  LuUsers,
  LuUserCog,
  LuTruck,
  LuUserRound,
  LuContactRound,
  LuShoppingBasket,
  LuUndo2,
  LuFileMinus,
  LuFilePlus,
  LuShuffle,
  LuHouse,
  LuChartNoAxesColumn,
  LuMail,
  LuWrench,
  LuCircleDollarSign,
  LuFileCheck,
  LuBookMarked,
  LuStore,
  LuShoppingBag as LuEcommerce,
  LuWalletCards,
  LuLogOut,
  LuBus,
  LuIdCard,
  LuRoute,
  LuSend,
  LuPackageCheck,
  LuImage,
  LuPackageMinus,
  LuArchive,
  LuSparkles,
  LuMegaphone
} from 'react-icons/lu';

/* Archive menu on/off - see the Archive entry near the end (23-10-2026) */
const SHOW_ARCHIVE = false;

export const NAV = [

  {
    label: 'Dashboard',
    icon: LuGauge,
    href: '/admin',
  },

  /* AI Intelligence sits directly under the dashboard: it is the other place
     an operator starts their day. Its API is gated by the existing
     reports.view permission, so no new permission key is invented for it. */
  {
    label: 'AI Intelligence',
    icon: LuSparkles,
    href: '/admin/ai-assistant',
  },

  {
    label: 'Masters',
    icon: LuSettings,
    children: [
      /* Accounts, roles and the locations each may work at. This is what
         makes the permission model in lib/rbac.js configurable - without it
         every account stays unrestricted. */
      {
        label: 'Users & Permissions',
        icon: LuUsers,
        href: '/admin/setting/users',
      },
      {
        label: 'Business Masters',
        icon: LuBuilding2,
        href: '/admin/setting/business',
      },
      {
        label: 'Company Locations',
        icon: LuMapPin,
        href: '/admin/setting/companylocations',
      },
      {
        label: 'Transport Master',
        icon: LuTruck,
        href: '/admin/transport/transporter',
      },
      {
        label: 'Ledger Group',
        icon: LuLayers3,
        href: '/admin/setting/ledgergroups',
      },
      {
        label: 'Ledger',
        icon: LuBookOpen,
        href: '/admin/setting/ledger',
      },
      {
        label: 'Ledger Mapping',
        icon: LuGitBranch,
        href: '/admin/setting/ledgergroupmapping',
      },
      {
        label: 'Voucher Settings',
        icon: LuSlidersHorizontal,
        href: '/admin/setting/voucher-setting',
      },
      {
        label: 'Doc Setup',
        icon: LuFileCog,
        href: '/admin/setting/docsetup',
      },
      {
        label: 'Purchase Group Master',
        icon: LuShoppingBag,
        href: '/admin/setting/purchasegroup',
      },
      {
        label: 'Stock Point Master',
        icon: LuWarehouse,
        href: '/admin/setting/stockpoint',
      },
      {
        /* Named to match the POS field it fills ("Select Cash Counter").
           It was "Pos Counter Master", which did not read as the same thing. */
        label: 'Cash Counter Master',
        icon: LuMonitor,
        href: '/admin/setting/poscounter',
      },
      /* footers for the POS invoice, picked on the invoice page (26-10-2026) */
      {
        label: 'POS Footer Templates',
        icon: LuMonitor,
        href: '/admin/setting/pos-footer',
      },
      {
        label: 'Barcode Settings',
        icon: LuBarcode,
        href: '/admin/setting/barcodesetting',
      },
      {
        label: 'Split Barcode Settings',
        icon: LuSplit,
        href: '/admin/setting/split-barcode-setting',
      },
      {
        label: 'Barcode Label Settings',
        icon: LuTag,
        href: '/admin/setting/barcode-label-setting',
      },
      /* The digit -> letter code a purchase rate is printed in on a label
         (lib/purchaseRateCode.js). The page was built but had no menu entry,
         so it could only be reached by typing its URL. */
      {
        label: 'Purchase Rate Code Master',
        icon: LuBinary,
        href: '/admin/setting/purchase-rate-code',
      },
      {
        label: 'Payment Method Master',
        icon: LuCreditCard,
        href: '/admin/setting/paymentmethod',
      },
       {
        label: 'GST Report Email Schedule',
        icon: LuMail,
        href: '/admin/setting/gst-report-schedule',

      },
      {
        label: 'Sales Person Incentive',
        icon: LuBadgeIndianRupee,
        href: '/admin/setting/sales-person-incentive',
      },
      {
        label: 'Tax Master',
        icon: LuPercent,
        href: '/admin/setting/tax',
      },
      {
        label: 'HSN Master',
        icon: LuReceipt,
        href: '/admin/setting/hsn',
      },
      {
        label: 'City Group Master',
        icon: LuMap,
        href: '/admin/setting/citygroup',
      },
      {
        label: 'Purchase Charge Master',
        icon: LuBadgeIndianRupee,
        href: '/admin/setting/purchase/master/charge',
      },
      {
        label: 'Purchase Term Master',
        icon: LuFileText,
        href: '/admin/setting/purchase/master/term',
      },
      {
        label: 'Sales Term Master',
        icon: LuFileText,
        href: '/admin/setting/sales/master/term',
      },
      {
        label: 'Loyalty Point',
        icon: LuHeart,
        href: '/admin/setting/loyaltypoint',
      },
      {
        label: 'Login Security',
        icon: LuShieldCheck,
        href: '/admin/setting/login-security',
      },
      {
        label: 'Pos Settings',
        icon: LuMonitorCog,
        href: '/admin/setting/pos_setting',
      },
      {
        label: 'Ecom Settings',
        icon: LuShoppingCart,
        href: '/admin/setting/ecom_setting',
      },
      {
        label: 'Invoice Layout Setting',
        icon: LuPanelTop,
        href: '/admin/setting/invoice-layout-setting',
      },
      {
        label: 'GSTZen',
        icon: LuShieldCheck,
        href: '/admin/setting/gstzen',
        adminOnly: true,
      },
      {
        label: 'General Setting (Location)',
        icon: LuMapPinned,
        href: '/admin/setting/location-setting',
      },
      {
        label: 'Business Contact',
        icon: LuContact,
        href: '/admin/setting/business-contact',
      },
      /* Release announcements are administered here and read by every signed-in
         user from the dashboard. Marked adminOnly so the rail, the permission
         matrix and /api/user-activity all apply one rule: only an account that
         already holds ADMIN_ALL may see or open it. */
      {
        label: 'Release Notes',
        icon: LuMegaphone,
        href: '/admin/setting/releases',
        adminOnly: true,
      },
    ],
  },

  {
    label: 'Inventory',
    icon: LuGrid3X3,
    children: [
      {
        label: 'Filter',
        icon: LuFilter,
        href: '/admin/inventory/product/filter',
      },
      {
        label: 'Group',
        icon: LuLayers3,
        href: '/admin/inventory/product/group',
      },
      {
        label: 'Unit of Measurement',
        icon: LuRuler,
        href: '/admin/inventory/uom',
      },
      {
        label: 'Attribute Addons',
        icon: LuPuzzle,
        href: '/admin/inventory/attribute-addon',
      },
      {
        label: 'Item',
        icon: LuBox,
        href: '/admin/inventory/item',
      },
      {
        label: 'Print Label',
        icon: LuPrinter,
        href: '/admin/inventory/barcode-print',
      },
      {
        label: 'Barcode Item',
        icon: LuScanBarcode,
        href: '/admin/inventory/barcodeitem',
      },
      {
        label: 'Stock Correction',
        icon: LuClipboardList,
        href: '/admin/inventory/stock-adjustment',
      },
    ],
  },

  {
    label: 'Contacts',
    icon: LuUsers,
    children: [
      {
        label: 'Contact Types',
        icon: LuContactRound,
        href: '/admin/contact/contact-type',
      },
      {
        label: 'Suppliers',
        icon: LuTruck,
        href: '/admin/contact/supplier',
      },
      {
        label: 'Agents',
        icon: LuUserCog,
        href: '/admin/contact/agent',
      },
      {
        label: 'Customers',
        icon: LuUserRound,
        href: '/admin/contact/customer',
      },
    ],
  },


  {
    label: 'Logistic',
    icon: LuTruck,
    href: '/admin/logistic',
  },


  {
    label: 'Transportation',
    icon: LuTruck,
    children: [


      {
        label: 'Vehicle Master',
        icon: LuBus,
        href: '/admin/transport/vehicle',
      },
      {
        label: 'Driver Master',
        icon: LuIdCard,
        href: '/admin/transport/driver',
      },
      {
        label: 'Route Master',
        icon: LuRoute,
        href: '/admin/transport/route',
      },
      {
        label: 'Dispatch',
        icon: LuSend,
        href: '/admin/transport/dispatch',
      },
    ],
  },

  {
    label: 'Purchase',
    icon: LuShoppingBasket,
    children: [
      {
        label: 'Goods Received',
        icon: LuPackageCheck,
        href: '/admin/transport/delivery',
      },
      {
        label: 'Goods Receipt Challan',
        icon: LuFileCheck,
        href: '/admin/transaction/purchase/grc',
      },
      // {
      //   label: 'Purchase Invoice',
      //   icon: LuFileText,
      //   href: '/admin/transaction/purchase/invoice',
      // },
      {
        label: 'Goods Return Note',
        icon: LuUndo2,
        href: '/admin/transaction/purchase/grt',
      },
      // {
      //   label: 'Debit Note',
      //   icon: LuFileMinus,
      //   href: '/admin/transaction/purchase/debitnote',
      // },

    ],
  },


  {
    label: 'Sell',
    icon: LuShoppingBag,
    children: [
      // {
      //   label: 'Delivery Challan',
      //   icon: LuFileCheck,
      //   href: '/admin/transaction/sell/deliverychallan',
      // },
      // {
      //   label: 'Sales Invoice',
      //   icon: LuFileText,
      //   href: '/admin/transaction/sell/salesinvoice',
      // },
      // {
      //   label: 'Sales Return',
      //   icon: LuUndo2,
      //   href: '/admin/transaction/sell/salereturn',
      // },
      // {
      //   label: 'Credit Note',
      //   icon: LuFilePlus,
      //   href: '/admin/transaction/sell/creditnote',
      // },
      {
        label: 'POS',
        icon: LuMonitor,
        href: '/admin/transaction/sell/pos',
      },
      /* Re-enabled: the return/refund flow is implemented end to end and
         puts stock back. It was an empty stub before, which is presumably
         why it was hidden. */
      {
        label: 'Online Billing',
        icon: LuShoppingCart,
        href: '/admin/transaction/sell/online-billing',
      },


      {
        label: 'POS Return',
        icon: LuUndo2,
        href: '/admin/transaction/sell/pos-return',
      },
      // {
      //   label: 'B2B Invoice',
      //   icon: LuFileText,
      //   href: '/admin/transaction/sell/b2binvoice',
      // },
    ],
  },

  {
    label: 'Stock Transfers',
    icon: LuShuffle,
    children: [
      /* The barcode-driven transfer: scan out, receive in, return, bill.
         This is the one that moves stock. The three Packet/Location/Received
         screens below it are the earlier document flow and are kept for the
         records already raised on them. */
      {
        label: 'Stock Transfer', icon: LuShuffle,
        href: '/admin/transaction/stocktransfers/transfer'
      },
      // { label: 'Incoming Transfers', icon: LuPackageCheck,
      //   href: '/admin/transaction/stocktransfers/incoming' },

      // { label: 'Transfer Stock Packet', icon: LuPackage,
      //   href: '/admin/transaction/stocktransfers/transferstockpacket' },
      // { label: 'Transfer Stock Location', icon: LuMapPinned,
      //   href: '/admin/transaction/stocktransfers/transferstocklocation' },
      // { label: 'Transfer Stock Received', icon: LuPackageCheck,
      //   href: '/admin/transaction/stocktransfers/transferstockreceiveds' },
    ],
  },
  // {
  //   label: 'Inter Company Sell',
  //   icon: LuHouse,
  //   children: [
  //     { label: 'Delivery Challan', icon: LuFileCheck,
  //       href: '/admin/transaction/intercompanysell/deliverychallan' },
  //     { label: 'Sales Invoice', icon: LuFileText,
  //       href: '/admin/transaction/intercompanysell/salesinvoice' },
  //     { label: 'Auto Purchases Received', icon: LuPackageCheck,
  //       href: '/admin/transaction/intercompanysell/auto-purchases-received' },
  //     { label: 'Auto Purchases Return', icon: LuPackageMinus,
  //       href: '/admin/transaction/intercompanysell/auto-purchases-return' },
  //     { label: 'Sales Return', icon: LuUndo2,
  //       href: '/admin/transaction/intercompanysell/salereturn' },
  //   ],
  // },


  //  {
  //   label: 'Inter Company Sell',
  //   icon: LuHouse,
  //   children: [
  //     { label: 'Delivery Challan', icon: LuFileCheck,
  //       href: '/admin/transaction/intercompanysell/deliverychallan' },
  //     { label: 'Receive Delivery Challan', icon: LuPackageCheck,
  //       href: '/admin/transaction/intercompanysell/receivedeliverychallan' },
  //     /* Consignment billing: the sender invoices the units its receivers
  //        have SOLD - not the whole challan, which is what the older hidden
  //        salesinvoice screen below did. */
  //     { label: 'Sales Invoice', icon: LuFileText,
  //       href: '/admin/transaction/intercompanysell/sales-invoice' },
  //     /* the returns of IC challans, moved out of Receive Delivery
  //        Challan's Returns tab onto a page of their own */
  //     { label: 'Return Approval', icon: LuUndo2,
  //       href: '/admin/transaction/intercompanysell/consignment' },
  //     // { label: 'Sales Invoice', icon: LuFileText,
  //     //   href: '/admin/transaction/intercompanysell/salesinvoice' },
  //     // { label: 'Auto Purchases Received', icon: LuPackageCheck,
  //     //   href: '/admin/transaction/intercompanysell/auto-purchases-received' },
  //     // { label: 'Auto Purchases Return', icon: LuPackageMinus,
  //     //   href: '/admin/transaction/intercompanysell/auto-purchases-return' },
  //     // { label: 'Sales Return', icon: LuUndo2,
  //     //   href: '/admin/transaction/intercompanysell/salereturn' },
  //   ],
  // },


  //  {
  //     label: 'Inter Company Sell',
  //     icon: LuHouse,
  //     children: [
  //       { label: 'Consignment', icon: LuFileCheck,
  //         href: '/admin/transaction/intercompanysell/deliverychallan' },
  //       { label: 'Receive Delivery Challan', icon: LuPackageCheck,
  //         href: '/admin/transaction/intercompanysell/receivedeliverychallan' },
  //       /* Consignment billing: the sender invoices the units its receivers
  //          have SOLD - not the whole challan, which is what the older hidden
  //          salesinvoice screen below did. */
  //       { label: 'Sales Invoice', icon: LuFileText,
  //         href: '/admin/transaction/intercompanysell/sales-invoice' },
  //       /* the receiver saves the sender's Sales Invoice as its purchase -
  //          static page for now (14-10-2026) */
  //       { label: 'Auto Purchases Receiveds', icon: LuPackageCheck,
  //         href: '/admin/transaction/intercompanysell/auto-purchase-receiveds' },
  //       /* the returns of IC challans, moved out of Receive Delivery
  //          Challan's Returns tab onto a page of their own */
  //       { label: 'Return Approval', icon: LuUndo2,
  //         href: '/admin/transaction/intercompanysell/consignment' },
  //       // { label: 'Sales Invoice', icon: LuFileText,
  //       //   href: '/admin/transaction/intercompanysell/salesinvoice' },
  //       // { label: 'Auto Purchases Received', icon: LuPackageCheck,
  //       //   href: '/admin/transaction/intercompanysell/auto-purchases-received' },
  //       // { label: 'Auto Purchases Return', icon: LuPackageMinus,
  //       //   href: '/admin/transaction/intercompanysell/auto-purchases-return' },
  //       // { label: 'Sales Return', icon: LuUndo2,
  //       //   href: '/admin/transaction/intercompanysell/salereturn' },
  //     ],
  //   },

  {
    label: 'Inter Company Sell',
    icon: LuHouse,
    children: [
      {
        label: 'Consignment Given', icon: LuFileCheck,
        href: '/admin/transaction/intercompanysell/deliverychallan'
      },
      {
        label: 'Consignment Receive', icon: LuPackageCheck,
        href: '/admin/transaction/intercompanysell/receivedeliverychallan'
      },
      // { label: 'Auto Purchases Received', icon: LuPackageCheck,
      //   href: '/admin/transaction/intercompanysell/auto-purchase-receiveds' },
      // { label: 'Return Approval', icon: LuUndo2,
      //   href: '/admin/transaction/intercompanysell/consignment' },
    ],
  },



  {
    label: 'INTER STORE SELL',
    icon: LuStore,
    children: [
      {
        label: 'Delivery Challan Sent',
        icon: LuFileCheck,
        href: '/admin/transaction/interstoresell/deliverychallan',
        interStoreModes: ['warehouse_group', 'different_gstin'],
      },
      {
        label: 'Sales Invoice',
        icon: LuFileText,
        href: '/admin/transaction/interstoresell/salesinvoice',
        interStoreModes: ['warehouse_group'],
      },
      {
        label: 'Sales Return',
        icon: LuUndo2,
        href: '/admin/transaction/interstoresell/salesreturn',
        interStoreModes: ['warehouse_group'],
        tone: 'red',
      },
      {
        label: 'DC Return (RDC)',
        icon: LuUndo2,
        href: '/admin/transaction/interstoresell/dcreturn',
        interStoreModes: ['different_gstin'],
      },
      {
        label: 'Purchase Return',
        icon: LuUndo2,
        href: '/admin/transaction/interstoresell/purchasereturn',
        interStoreModes: ['different_gstin'],
      },
      {
        label: 'Purchases',
        icon: LuPackageCheck,
        href: '/admin/transaction/interstoresell/purchases',
        interStoreModes: ['different_gstin'],
      },
      {
        label: 'Delivery Challan Received',
        icon: LuPackageCheck,
        href: '/admin/transaction/interstoresell/receivedeliverychallan',
        interStoreModes: ['warehouse_group', 'different_gstin'],
      },
      {
        label: 'WSP Billing',
        icon: LuReceipt,
        href: '/admin/transaction/interstoresell/wsp-billing',
        interStoreModes: ['warehouse_group'],
      },
    ],
  },

  /* A TOP-LEVEL group of its own, between Inter Company Sell and Reports, so
     the hierarchy is exactly:  Main Reports > Master Stock Report  - with no
     intermediate menu. It is deliberately NOT a child of Reports, and the
     entry is not repeated there, so one route has one place in the nav.
     components/Sidebar.jsx expands whichever group owns the current path
     (its useEffect on pathname), so a direct URL or a refresh opens this
     group and highlights the child without any change to that component. */
  {
    label: 'Main Reports',
    icon: LuChartNoAxesColumn,
    children: [
      {
        label: 'Master Stock Report', icon: LuWarehouse,
        href: '/admin/report/master-stock-report'
      },
      /* Sits with Master Stock Report rather than in the Reports list below,
         because that is where it is reached from: every barcode number on the
         Master Stock Report links straight into it. The href is unchanged, so
         any permission already saved against it still applies. */
      {
        label: 'Barcode Report', icon: LuBarcode,
        href: '/admin/reports/barcode-report'
      },
      {
        label: 'Excel / Data Import', icon: LuFileCog,
        href: '/admin/report/data-import'
      },
    ],
  },

  {
    label: 'Reports',
    icon: LuChartNoAxesColumn,
    children: [
      {
        label: 'Voucher Reports',
        icon: LuBookMarked,
        children: [
          {
            label: 'Receipt Voucher Report', icon: LuBadgeIndianRupee,
            href: '/admin/reports/receipt-voucher-report'
          },
          {
            label: 'Payment Voucher Report', icon: LuWalletCards,
            href: '/admin/reports/payment-voucher-report'
          },
          {
            label: 'Journal Voucher Report', icon: LuBookMarked,
            href: '/admin/reports/journal-voucher-report'
          },
        ],
      },
      {
        label: 'Sales Reports',
        icon: LuChartNoAxesColumn,
        children: [
          {
            label: 'Sales Analysis', icon: LuChartNoAxesColumn,
            href: '/admin/reports/sales-analysis'
          },
          {
            label: 'Sales Report', icon: LuFileText,
            href: '/admin/reports/sales-report'
          },
          {
            label: 'Sales Image', icon: LuImage,
            href: '/admin/reports/sales-image-report'
          },
          {
            label: 'Performance Log Report', icon: LuClipboardList,
            href: '/admin/reports/performance-log-report'
          },
          {
            label: 'Sales Person', icon: LuUserRound,
            href: '/admin/reports/sales-person'
          },
        ],
      },
      {
        label: 'Tax Reports',
        icon: LuPercent,
        children: [
          {
            label: 'GST Report', icon: LuPercent,
            href: '/admin/reports/gst-report'
          },
          {
            label: 'HSN Summary', icon: LuScanBarcode,
            href: '/admin/reports/hsn-summary'
          },
          {
            label: 'GST Summary Report', icon: LuPercent,
            href: '/admin/reports/gst-summary'
          },
        ],
      },
      {
        label: 'POS Reports',
        icon: LuMonitor,
        children: [
          {
            label: 'POS Summary', icon: LuMonitor,
            href: '/admin/reports/pos-summary'
          },
          {
            label: 'POS Report', icon: LuStore,
            href: '/admin/reports/pos-report'
          },
          {
            label: 'POS Credit Note', icon: LuFileMinus,
            href: '/admin/reports/pos-credit-note'
          },
          {
            label: 'Day End Report', icon: LuFileText,
            href: '/admin/reports/day-end-report'
          },
        ],
      },
      {
        label: 'Stock Reports',
        icon: LuWarehouse,
        children: [
          {
            label: 'Item Stock', icon: LuWarehouse,
            href: '/admin/reports/item-stock'
          },
          {
            label: 'Stock Summary Report', icon: LuWarehouse,
            href: '/admin/reports/stock-summary'
          },
          /* Daily stock transactions from the movement ledger - received,
             transferred, returned, sold - by day, type, location, barcode
             and document. */
          {
            label: 'Stock Movement', icon: LuShuffle,
            href: '/admin/reports/stock-movement'
          },
          {
            label: 'Stock Image', icon: LuImage,
            href: '/admin/reports/stock-image'
          },
          {
            label: 'Library', icon: LuWarehouse,
            href: '/admin/reports/stock-gallery-view'
          },
          {
            label: 'Get Item Barcode', icon: LuBarcode,
            href: '/admin/reports/item-barcode'
          },
        ],
      },
      {
        label: 'Supplier Reports',
        icon: LuReceipt,
        children: [
          {
            label: 'Supplier Bill Report', icon: LuReceipt,
            href: '/admin/reports/supplier-bill'
          },
          {
            label: 'Supplier Outstanding Report', icon: LuCreditCard,
            href: '/admin/reports/supplier-outstanding'
          },
          /* Supplier stock reports - Summary -> Bill-wise -> Batch-wise, and
             the visual gallery. The two supplier reports above are the money
             side (what a bill is, what is still owed); these are the stock
             side. */
          {
            label: 'Supplier Summary Report', icon: LuChartNoAxesColumn,
            href: '/admin/reports/supplier-summary-report'
          },
          {
            label: 'Supplier Bill-wise Report', icon: LuReceipt,
            href: '/admin/reports/supplier-summary-report/bill-wise'
          },
          {
            label: 'Supplier Batch-wise Report', icon: LuFileText,
            href: '/admin/reports/supplier-summary-report/batch-wise'
          },
        ],
      },
      {
        label: 'Customer Reports',
        icon: LuContactRound,
        children: [
          {
            label: 'Customer Report', icon: LuContactRound,
            href: '/admin/reports/customer-report'
          },
          {
            label: 'Customer Outstanding Report', icon: LuContactRound,
            href: '/admin/reports/customer-outstanding'
          },
          {
            label: 'Transaction Summary Report', icon: LuBookMarked,
            href: '/admin/reports/transaction-summary-report'
          },
        ],
      },
      {
        label: 'Other Reports',
        icon: LuFileText,
        children: [
          {
            label: 'Master Report', icon: LuFileText,
            href: '/admin/reports/master-report'
          },
        ],
      },
    ],
  },



  /* Tools - the operational utilities that act on barcodes rather than on a
     purchase or a sale. Barcode Split and Barcode Merge are new; Create New
     Barcode is the existing Barcode Generation screen, and Imports is the
     existing Excel / Data Import screen, so no route is duplicated behind a
     second implementation. */
  {
    label: 'Tools',
    icon: LuWrench,
    children: [
      {
        label: 'Barcode Split', icon: LuSplit,
        href: '/admin/tools/barcode-split'
      },
      {
        label: 'Barcode Merge', icon: LuLayers3,
        href: '/admin/tools/barcode-merge'
      },
      {
        label: 'Create New Barcode', icon: LuBarcode,
        href: '/admin/inventory/barcode-generation'
      },

      {
        label: 'UOM Conversion', icon: LuRuler,
        href: '/admin/tools/uom-conversion'
      },
      {
        label: 'Imports', icon: LuFileCog,
        href: '/admin/report/data-import'
      },
    ],
  },



  // {
  //   label: 'Staff Management',
  //   icon: LuUsers,
  //   children: [
  //     {
  //       label: 'Roles & Permissions',
  //       icon: LuShieldCheck,
  //       href: '/admin/staff-management/roles-permissions',
  //     },
  //     /* Staffs still has no screen - kept commented rather than shipped as a
  //        dead link, the same call the E-commerce block's Orders and Coupons
  //        entries got. */
  //     // {
  //     //   label: 'Staffs',
  //     //   icon: LuUsers,
  //     //   href: '/admin/staff-management/staff',
  //     // },
  //     {
  //       label: 'Sales Persons',
  //       icon: LuUserRound,
  //       href: '/admin/staff-management/staff/salesperson',
  //     },
  //     {
  //       label: 'Barcode Scan User',
  //       icon: LuScanBarcode,
  //       href: '/admin/staff-management/barcode-scan-user',
  //     },
  //   ],
  // },


  {
    label: 'Staff Management',
    icon: LuUsers,
    children: [
      {
        label: 'Roles & Permissions',
        icon: LuShieldCheck,
        href: '/admin/staff-management/roles-permissions',
      },
      /* Staffs still has no screen - kept commented rather than shipped as a
         dead link, the same call the E-commerce block's Orders and Coupons
         entries got. */
      // {
      //   label: 'Staffs',
      //   icon: LuUsers,
      //   href: '/admin/staff-management/staff',
      // },
      {
        label: 'Sales Persons',
        icon: LuUserRound,
        href: '/admin/staff-management/staff/salesperson',
      },
      {
        label: 'Barcode Scan User',
        icon: LuScanBarcode,
        href: '/admin/staff-management/barcode-scan-user',
      },
      /* E-com Register (19-12-2026) - logins for the mobile app's E-com Login */
    {
        label: 'E-com Register',
        icon: LuScanBarcode,
        href: '/admin/staff-management/ecom-register',
        /* Hidden from the sidebar (22-12-2026): it is now a tab on the
           Barcode Scan User page. Kept here so Roles & Permissions and the
           access checks still know the screen. */
        hideInSidebar: true,
      },
      // {
      //   label: 'Ecom Register',
      //   icon: LuUserRound,
      //   href: '/admin/staff-management/ecom-register',
      // },
    ],
  },


  // {
  //   label: 'Stock Transfers',
  //   icon: LuShuffle,
  //   children: [],
  // },

  // {
  //   label: 'Inter Company Sell',
  //   icon: LuHouse,
  //   children: [],
  // },

  // {
  //   label: 'Communication',
  //   icon: LuMail,
  //   children: [],
  // },

  // {
  //   label: 'Tools',
  //   icon: LuWrench,
  //   children: [],
  // },

  // {
  //   label: 'Cash Register',
  //   icon: LuCircleDollarSign,
  //   children: [],
  // },

  // {
  //   label: 'Voucher',
  //   icon: LuFileCheck,
  //   children: [],
  // },

  // {
  //   label: 'Ledger Transaction',
  //   icon: LuBookMarked,
  //   children: [],
  // },

  /* ==========================================================================
     ACCOUNTS (31-10-2026).

     A group of its own rather than entries inside Reports or Setting: the
     chart, the journal and its settings are where the books are KEPT, and
     the six reports read those books. Deliberately separate from the older
     "Ledger Transaction" screen below, which derives a Dr / Cr list from the
     documents themselves and posts nothing - see its own note.
     ========================================================================== */
  {
    label: 'Accounts',
    icon: LuWalletCards,
    children: [
      {
        label: 'Chart of Accounts', icon: LuBookOpen,
        href: '/admin/accounting/chart-of-accounts'
      },
      {
        label: 'Journal Entries', icon: LuFileCheck,
        href: '/admin/accounting/journal'
      },
      {
        label: 'Accounting Settings', icon: LuSettings,
        href: '/admin/accounting/settings'
      },
      {
        label: 'Ledger', icon: LuBookMarked,
        href: '/admin/accounting/reports/ledger'
      },
      {
        label: 'Trial Balance', icon: LuChartNoAxesColumn,
        href: '/admin/accounting/reports/trial-balance'
      },
      {
        label: 'Profit & Loss', icon: LuChartNoAxesColumn,
        href: '/admin/accounting/reports/profit-loss'
      },
      {
        label: 'Balance Sheet', icon: LuLayers3,
        href: '/admin/accounting/reports/balance-sheet'
      },
      {
        label: 'GST Ledger', icon: LuPercent,
        href: '/admin/accounting/reports/gst-ledger'
      },
      {
        label: 'Bank & Cash', icon: LuWalletCards,
        href: '/admin/accounting/reports/bank-cash'
      },
    ],
  },

  {
    label: 'Cash Register',
    icon: LuCircleDollarSign,
    children: [
      { label: 'Cash Registers', icon: LuCircleDollarSign, href: '/admin/cashregister' },
      { label: 'Open Register', icon: LuFileCheck, href: '/admin/cashregister/open' },
    ],
  },

  {
    label: 'Voucher',
    icon: LuFileCheck,
    children: [
      { label: 'Receipt Vouchers', icon: LuBadgeIndianRupee, href: '/admin/voucher/receipt-vouchers' },
      { label: 'Contra Vouchers', icon: LuShuffle, href: '/admin/voucher/contra-vouchers' },
      { label: 'Payment Vouchers', icon: LuWalletCards, href: '/admin/voucher/payment-vouchers' },
    ],
  },

  {
    label: 'Ledger Transaction',
    icon: LuBookMarked,
    href: '/admin/ledger-transaction',
  },

  {
    label: 'E-commerce',
    icon: LuShoppingCart,
    children: [
      { label: 'Products', icon: LuTag, href: '/admin/ecommerce/product' },
      /* a test copy of Products, same data (19-10-2026) */
      { label: 'product-eccom', icon: LuTag, href: '/admin/ecommerce/product-eccom' },
      /* the five classification lists (28-10-2026) - a name added here shows
         in the same picker on product-eccom/add */
      /* new product types for the Product Type dropdown on product-eccom/add (29-10-2026) */
      { label: 'Product Type', icon: LuTag, href: '/admin/ecommerce/product-type' },
      { label: 'By Weave', icon: LuTag, href: '/admin/ecommerce/by-weave' },
      { label: 'By Fabric', icon: LuTag, href: '/admin/ecommerce/by-fabric' },
      { label: 'By Craft', icon: LuTag, href: '/admin/ecommerce/by-craft' },
      { label: 'By Occasion', icon: LuTag, href: '/admin/ecommerce/by-occasion' },
      { label: 'By Colour', icon: LuTag, href: '/admin/ecommerce/by-colour' },
      /* The same transfer engine as Stock Transfers, raised from the
         e-commerce side - not a separate inventory path. */
      {
        label: 'Direct Stock Transfer', icon: LuShuffle,
        href: '/admin/ecommerce/direct-stock-transfer'
      },
      /* Visitor behaviour, traffic sources and online order performance. Reads
         the storefront collections that share this database; it never writes
         to an order, cart or customer record. */
      {
        label: 'Website Analytics', icon: LuChartNoAxesColumn,
        href: '/admin/ecommerce/website-analytics'
      },
      /* Orders and Coupons are on the deployed sidebar but have no screen
         here yet. Left out rather than shipped as dead links - the same call
         Staff Management's three entries got. */
    ],
  },

  /* Archive (21-10-2026): bills deleted from Sell -> POS land here, view
     only. Visible to every logged-in user.
     HIDDEN for now (client, 23-10-2026) - set SHOW_ARCHIVE to true to bring
     it back; the page /admin/archive/pos is kept. */
  ...(SHOW_ARCHIVE ? [{
    label: 'Archive',
    icon: LuArchive,
    children: [
      { label: 'POS Bills', icon: LuArchive, href: '/admin/archive/pos' },
    ],
  }] : []),

  {
    label: 'Logout',
    icon: LuLogOut,
    href: '/logout',
  },

];
