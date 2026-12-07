import mongoose from 'mongoose';

/* HOW EACH MASTER DATA MODULE IS SHARED - one document per business per module.

   Two independent questions exist in this ERP and they must not be confused:

     USER PERMISSIONS     what a role may do (models/RolePermission.js)
     MASTER DATA SCOPE    whether a master's records are shared across the
                          business's locations or belong to specific ones

   This collection answers the second one. A module with no document has never
   been configured and uses DEFAULT_SCOPE - universal - because that is exactly
   how every master behaved before this collection existed. Nothing is
   restricted until an administrator deliberately says so.

     universal  one set of records, visible in every location of the business
     location   each record belongs to the location(s) it was assigned to

   These are BUSINESS-SCOPED, like every other setting in this project. A
   master configured universal under one business is never shared with another
   business; the businessId on the records themselves already enforces that.

   SCOPE IS NOT A MIGRATION. Changing this document changes what the list and
   dropdown queries return. Existing records are only touched by an explicit
   migration (see lib/masterDataScope.js), which previews its impact and
   requires confirmation - never by saving this row.

   Collection name pinned lowercase, same reasoning as every other model. */

export const SCOPE_UNIVERSAL = 'universal';
export const SCOPE_LOCATION = 'location';

export const MASTER_DATA_SCOPES = [SCOPE_UNIVERSAL, SCOPE_LOCATION];

const MasterDataScopeSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'business',
      default: null,
      index: true,
    },

    /* The module key from lib/masterDataRegistry.js - stable, not a ref. A
       module that is removed from the registry stops being honoured, but its
       saved row is kept so re-adding the module restores the configured
       behaviour rather than silently resetting it to universal. */
    module: { type: String, default: '', index: true },

    scope: {
      type: String,
      enum: MASTER_DATA_SCOPES,
      default: SCOPE_UNIVERSAL,
    },

    /* Who last changed it, for the audit trail - a string rather than a ref so
       a deleted account does not break the record. */
    updatedBy: { type: String, default: '' },

    /* When the last scope conversion migration ran, if one ever has. */
    migratedAt: { type: Date, default: null },
    migratedFrom: { type: String, default: '' },
  },
  { timestamps: true }
);

MasterDataScopeSchema.index(
  { businessId: 1, module: 1 },
  { unique: true, partialFilterExpression: { module: { $gt: '' } } }
);

export default mongoose.models.masterDataScope ||
  mongoose.model('masterDataScope', MasterDataScopeSchema, 'masterdatascope');
