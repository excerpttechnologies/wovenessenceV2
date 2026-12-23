/* Seeds the first release note or a specified curated release.

   Run with:
     npm run seed:releases
     npm run seed:releases -- --version 1.4.0

   WHAT IS SEEDED, AND WHY ONLY THIS

   Version 1.2.0 describes the work that actually shipped with this change:
   the Frequently Visited Pages section, the three header quick actions, the
   dashboard announcement and the administrative Release Notes screen. Nothing
   from before this release is claimed, and no fix is listed that was not made.

   IDEMPOTENT. If 1.2.0 already exists the script leaves it alone - an
   administrator may have edited the wording since it was first published, and
   re-running a seed must not overwrite that work. If it does not exist, it is
   created as the latest release only when no published release already holds
   that flag. */

import mongoose from 'mongoose';
import dbConnect from '@/lib/db';
import Release from '@/models/Release';
import { normaliseRelease, releaseCounts } from '@/lib/releases';

const STOCK_RELEASE = {
  version: '1.4.0',
  previousVersion: '1.3.0',
  title: 'Stock Intelligence, POS Enhancements & Operational Controls',
  releaseDate: '2026-12-23T00:00:00.000Z',
  status: 'published',
  // Last commit covered by these notes, so the next sync starts after it.
  gitHead: '12e44c3fd76321a76266a5a195b89082f2a628f9',
  features: [
    {
      module: 'Advanced Stock Correction & Approval Workflow',
      text: 'Stock Adjustment now shows the barcode number, product image, salesperson and quantities added or deducted. Additions and deductions above 0.24 MTR require approval. Pending corrections appear in the notification bell, where approvers can accept or reject them.',
    },
    {
      module: 'Realized Profit in Barcode Report',
      text: 'The Barcode Report now shows realized profit per barcode, including any applicable inter-store profit share.',
    },
    {
      module: 'Enhanced Barcode Detail & Audit',
      text: 'The upgraded barcode detail view makes it easier to reconcile transactions and trace stock activity for each barcode during an audit.',
    },
    {
      module: 'Advanced Item Stock Report',
      text: 'Filter Item Stock by unit of measure, stock status and movement. Adjusted quantity and rate columns provide more detail for stock analysis.',
    },
  ],
  fixes: [
    {
      module: 'Master Stock Report Data Accuracy',
      text: 'The Master Stock Report now offers item codes in the item-code filter and retrieves missing supplier codes from the Goods Receipt Challan (GRC) when available.',
    },
    {
      module: 'Stock Correction Notification Rendering',
      text: 'Stock correction alerts now appear in the active notification bell.',
    },
    {
      module: 'POS Exchange Net Amount Calculation',
      text: 'POS reports now show the correct net exchange credit when the linked return note falls outside the selected reporting period.',
    },
    {
      module: 'Item Stock Calculation Accuracy',
      text: 'Item Stock now applies India Standard Time date boundaries, tracks pieces and metres separately, displays outward quantities as positive values and calculates stock valuation correctly. The report presents quantities consistently across views.',
    },
    {
      module: 'Stock Transfer Delivery Challan Printing',
      text: 'Authorized users can print Stock Transfer Delivery Challans directly from the read-only view.',
    },
    {
      module: 'POS Returns & Exchange Reconciliation',
      text: 'POS returns, exchanges and transaction summaries now reconcile with transaction records and reporting totals.',
    },
    {
      module: 'Inter-store Stock Receipt Timing',
      text: 'Transferred stock becomes available at the receiving location only after the required acceptance workflow is complete.',
    },
  ],
  security: [
    {
      module: 'Cashier POS Edit Authorization',
      text: 'Cashiers need administrator approval to edit an existing POS invoice.',
    },
    {
      module: 'Cashier Delivery Challan Inward Permissions',
      text: 'Cashiers can process inward Delivery Challans at assigned business locations when their role grants the required permission.',
    },
  ],
  improvements: [
    {
      module: 'Preserve Original POS RSP & Barcode Offers',
      text: 'POS billing preserves the original retail selling price (RSP) when applying barcode-specific offers.',
    },
    {
      module: 'Read-only POS Discounts for Cashiers',
      text: 'Cashiers can see POS discount percentages and amounts. Editing them requires permission.',
    },
    {
      module: 'POS Report & Navigation Updates',
      text: 'Updated the fields shown in POS reports and the navigation configuration.',
    },
    {
      module: 'Stock Gallery Image & Quantity Accuracy',
      text: 'The Stock Gallery shows the image for the exact product and displays quantities separately by unit.',
    },
    {
      module: 'Simplified Stock & Purchase Invoice Presentation',
      text: 'Item Stock now omits the Item Name and Item Wise Summary sections. Purchase Invoice previews, printouts and downloads show Barcode No in place of Item Name.',
    },
  ],
};

const VERSION = '1.2.0';

const RELEASE = {
  version: VERSION,
  title: 'Faster navigation and release notes',
  description:
    'A shorter path to the documents an operator creates every day, a sidebar '
    + 'that remembers the screens each account uses most, and a dashboard '
    + 'announcement that tells the team what\'s new.',
  /* Published on the day the seed runs. The dashboard formats the day in
     India time, so a fresh install announces the day it went live rather
     than a date fixed in the past. */
  releaseDate: new Date(),
  status: 'published',

  features: [
    {
      module: 'Sidebar',
      text: 'Added Frequently Visited Pages below Dashboard, ranked per user and business by visit count and last visit.',
    },
    {
      module: 'Header',
      text: 'Added Create New POS, Create DC and Create GRC quick actions beside the brand, using the existing Add routes.',
    },
    {
      module: 'Dashboard',
      text: 'Added a latest-release announcement with feature, fix, security and improvement counts, plus a full release history dialog.',
    },
    {
      module: 'Settings',
      text: 'Added an administrator-only Release Notes screen to create, preview, publish, edit and delete releases.',
    },
  ],

  fixes: [],

  security: [
    {
      module: 'Release notes',
      text: 'Release writes require the existing administrative permission; drafts are readable by administrators only.',
    },
    {
      module: 'Frequently Visited Pages',
      text: 'Visits are recorded for the signed-in account and checked against the role screen permissions for the selected business.',
    },
  ],

  improvements: [
    {
      module: 'Sidebar',
      text: 'Frequently Visited Pages ignores the dashboard, login, logout, error pages and detail URLs, so a shortcut always points at its menu page.',
    },
    {
      module: 'Header',
      text: 'Quick actions follow the selected company, location and financial year, and stay compact on narrow screens.',
    },
    {
      module: 'Dashboard',
      text: 'The release panel can be dismissed per user and reopened from a compact What\'s new bar; a new release announces itself again.',
    },
    {
      module: 'Permissions',
      text: 'The Release Notes menu item is hidden from non-administrator roles in both the sidebar and the permission matrix.',
    },
  ],
};

async function seedStockRelease() {
  const data = normaliseRelease(STOCK_RELEASE);
  const counts = releaseCounts(data);
  const expected = { features: 4, fixes: 7, security: 2, improvements: 5 };
  for (const [category, count] of Object.entries(expected)) {
    if (counts[category] !== count) {
      throw new Error(`Expected ${count} ${category} for v${data.version}, got ${counts[category]}.`);
    }
  }
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const description = `${total} changes since v${STOCK_RELEASE.previousVersion}`;
  const { isLatest, ...release } = data;

  await Release.init();
  const latest = await mongoose.connection.transaction(async (session) => {
    const newerRelease = await Release.exists({
      status: 'published',
      $or: [
        { releaseDate: { $gt: data.releaseDate } },
        { releaseDate: data.releaseDate, version: { $gt: data.version } },
      ],
    }).collation({ locale: 'en', numericOrdering: true }).session(session);

    await Release.updateOne(
      { version: data.version },
      {
        $set: {
          ...release,
          description,
          gitHead: STOCK_RELEASE.gitHead,
          updatedBy: 'seed',
          ...(!newerRelease && { isLatest: true }),
        },
        $setOnInsert: { createdBy: 'seed' },
      },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true, session }
    );

    if (!newerRelease) {
      await Release.updateMany(
        { version: { $ne: data.version }, isLatest: true },
        { $set: { isLatest: false } },
        { session, timestamps: false }
      );
    }
    return !newerRelease;
  });

  console.log(`Seeded v${data.version}${latest ? ' (latest)' : ''}. ${description}.`, counts);
}

async function seedInitialRelease() {

  const existing = await Release.findOne({ version: VERSION }).lean();
  if (existing) {
    console.log(`Release v${VERSION} already exists; left unchanged.`);
    return;
  }

  const publishedExists = await Release.exists({ status: 'published' });
  const makeLatest = !publishedExists;

  const created = await Release.create({
    ...RELEASE,
    isLatest: makeLatest,
    createdBy: 'seed',
    updatedBy: 'seed',
  });

  if (makeLatest) {
    await Release.updateMany(
      { _id: { $ne: created._id } },
      { $set: { isLatest: false } }
    );
  }

  console.log(
    `Created release v${created.version}: ${created.title}`
    + (makeLatest ? ' (latest)' : '')
  );
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    await dbConnect();
    await seedInitialRelease();
    return;
  }
  if (args.length !== 2 || args[0] !== '--version' || args[1].replace(/^v/i, '') !== STOCK_RELEASE.version) {
    throw new Error('Use npm run seed:releases -- --version 1.4.0 to seed this release.');
  }
  if (!process.env.MONGODB_URI?.trim()) {
    throw new Error('Set MONGODB_URI for the intended database before seeding this release.');
  }
  await dbConnect();
  await seedStockRelease();
}

main()
  .catch((err) => {
    console.error('Release seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
