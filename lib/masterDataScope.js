import { isValidObjectId, Types } from 'mongoose';
import MasterDataScope, {
  MASTER_DATA_SCOPES, SCOPE_UNIVERSAL, SCOPE_LOCATION,
} from '@/models/MasterDataScope';
import CompanyLocation from '@/models/CompanyLocation';
import { MASTER_DATA_MODULES, moduleByKey } from '@/lib/masterDataRegistry';

/* MASTER DATA SCOPE - whether a master's records are shared across a
   business's locations or belong to specific ones, and how that is applied to
   every list, picker and write in the ERP.

   THE TWO INHERITANCE MECHANISMS STAY SEPARATE.

     permissions  lib/screenPermission.js resolves what a ROLE may do, with
                  the business-level matrix as the default and no per-location
                  matrix to fall back on
     master scope here

   This file never reads a permission matrix and lib/screenPermission.js never
   reads a scope document. A user needs BOTH to see a record: the module
   permission (through the screen's own gate) and the master scope (through the
   filter below). Universal availability is not universal access.

   THE SAFETY RULE, and the reason this can ship without changing what anybody
   sees today:

     no scope document        -> universal, exactly as the masters behaved
     a location-scoped module -> legacy records with no assignment still show
                                 everywhere until an explicit migration
                                 assigns them; nothing is hidden silently

   So saving a scope document changes only what NEW records default to and
   which records are narrowed - it never rewrites existing rows. The
   conversion is a separate, previewed, confirmed action (applyScopeChange).

   Every query helper returns a fragment for `$and` rather than `$or`, because
   list routes already use `$or` for their search box and merging into it
   would clobber the search. */

export { SCOPE_UNIVERSAL, SCOPE_LOCATION, MASTER_DATA_SCOPES };

/* TWO VOCABULARIES, DELIBERATELY SEPARATE.

     module setting   'universal' | 'location'    models/MasterDataScope.js
     record value     'universal' | 'locations'   models/Item.js, contactSchema.js

   They read almost the same and mean different things: the module says how a
   master behaves, the record says where one row is available. Mixing them is
   what would put 'location' into a schema whose enum says 'locations' and
   silently fail validation, so the record values are named once here. */
export const RECORD_SCOPE_UNIVERSAL = 'universal';
export const RECORD_SCOPE_LOCATIONS = 'locations';

const ALL_LOCATIONS_ROLES = new Set(['Super Admin', 'Admin']);

export function isBusinessId(id) {
  return Boolean(id) && isValidObjectId(String(id));
}

/* Everything saved for one business, as { moduleKey: 'universal'|'location' }. */
export async function loadScopeConfigMap(businessId) {
  if (!isBusinessId(businessId)) return {};
  const rows = await MasterDataScope.find({ businessId: String(businessId) })
    .select('module scope')
    .lean();
  const map = {};
  rows.forEach((row) => {
    if (!row.module) return;
    map[row.module] = row.scope === SCOPE_LOCATION ? SCOPE_LOCATION : SCOPE_UNIVERSAL;
  });
  return map;
}

/* The scope in force for one module. Unconfigured means universal - the
   behaviour every master had before this collection existed. */
export function scopeFor(key, configMap) {
  const saved = configMap?.[key];
  return saved === SCOPE_LOCATION ? SCOPE_LOCATION : SCOPE_UNIVERSAL;
}

export async function moduleScope(businessId, key) {
  const map = await loadScopeConfigMap(businessId);
  return scopeFor(key, map);
}

/* Records a location-based module must hide from somebody standing at
   `locationIds`. Written as one $or so the caller can push it into $and.

     universal / no scope  -> visible
     located records       -> visible only where one of their locations is
                              among the caller's authorized locations */
export function masterScopeClause(locationIds) {
  const ids = [...new Set((locationIds || []).map(String).filter(isValidObjectId))];
  const or = [
    { scope: { $in: [SCOPE_UNIVERSAL, null, ''] } },
  ];
  if (ids.length) {
    /* Both ObjectId and string forms: the schemas cast to ObjectId, but some
       rows written by earlier scripts carry strings, and a record must not
       become invisible because of how its assignment was stored. */
    or.push({ scope: RECORD_SCOPE_LOCATIONS, locationIds: { $in: ids.map((id) => new Types.ObjectId(id)) } });
    or.push({ scope: RECORD_SCOPE_LOCATIONS, locationIds: { $in: ids } });
  }
  return { $or: or };
}

/* Applies a location-based module's scope to an existing filter. Returns the
   filter unchanged (but always the same object) when the module is universal.

   `locationIds` is the caller's authorized locations. An unrestricted
   administrator passes null/undefined and sees everything the business has -
   which is the same thing for a universal module and the intended result for
   a location-based one. */
export async function applyMasterScope(filter, { businessId, moduleKey, locationIds, respectRecordScope = false }) {
  if (!moduleKey) return filter;

  /* An unrestricted account (allowedLocationIds === null) may read every
     location of the business, so there is nothing to narrow. This is not a
     permission bypass: the route's screen gate has already run. */
  if (locationIds === null || locationIds === undefined) return filter;

  if (!respectRecordScope) {
    if (!isBusinessId(businessId)) return filter;
    const scope = await moduleScope(businessId, moduleKey);
    if (scope !== SCOPE_LOCATION) return filter;
  }

  filter.$and = [...(filter.$and || []), masterScopeClause(locationIds)];
  return filter;
}

/* Same, from a config map the caller already loaded - avoids re-reading the
   document once per dropdown row. */
export function applyMasterScopeFromMap(filter, { moduleKey, locationIds, configMap }) {
  if (!moduleKey) return filter;
  if (scopeFor(moduleKey, configMap) !== SCOPE_LOCATION) return filter;
  if (locationIds === null || locationIds === undefined) return filter;
  filter.$and = [...(filter.$and || []), masterScopeClause(locationIds)];
  return filter;
}

/* ------------------------------------------------------------ writes ---- */

/* What a record being created or edited should store, given the module's
   scope and what the form asked for.

   Returns { scope, locationIds } or { error }. The caller writes the result
   onto the document; nothing here touches the database except to read the
   module's configuration.

   THE RULES:

     no scope asked for          -> the module's own default
     universal asked for         -> allowed, but only an administrator may
                                    create a shared record in a module that is
                                    configured location-based (otherwise a
                                    branch user could hand their record to
                                    every branch)
     locations asked for         -> must name at least one authorized location;
                                    an administrator may assign any location of
                                    the business
     scope asked for while the
     module is universal         -> allowed to RESTRICT (safe), and only an
                                    administrator may widen back to universal */
export async function resolveRecordScope({
  businessId,
  moduleKey,
  requestedScope = '',
  requestedLocationIds = [],
  allowedLocationIds,
  defaultLocationId = '',
  role = '',
}) {
  const mod = moduleByKey(moduleKey);
  const configMap = await loadScopeConfigMap(businessId);
  const configured = scopeFor(moduleKey, configMap);
  const isAdmin = ALL_LOCATIONS_ROLES.has(String(role || '').trim());

  /* Models that cannot store an assignment cannot honour a per-record one. */
  if (!mod?.recordScope) {
    return { scope: RECORD_SCOPE_UNIVERSAL, locationIds: [], implicit: true };
  }

  const asked = String(requestedScope || '').trim().toLowerCase();
  const wantsUniversal = asked === SCOPE_UNIVERSAL || asked === 'all';
  const wantsLocations = asked === SCOPE_LOCATION || asked === 'locations';

  if (!wantsUniversal && !wantsLocations) {
    /* No choice made - the module decides. */
    if (configured === SCOPE_LOCATION) {
      const fallback = String(defaultLocationId || (allowedLocationIds || [])[0] || '');
      if (!fallback || !isValidObjectId(fallback)) {
        return { error: 'This master is location based - choose the location this record belongs to.' };
      }
      return { scope: RECORD_SCOPE_LOCATIONS, locationIds: [String(fallback)], implicit: true };
    }
    return { scope: RECORD_SCOPE_UNIVERSAL, locationIds: [], implicit: true };
  }

  if (wantsUniversal) {
    if (configured === SCOPE_LOCATION && !isAdmin) {
      return {
        error: 'Only an administrator can make a record available to every location of this business.',
      };
    }
    return { scope: RECORD_SCOPE_UNIVERSAL, locationIds: [] };
  }

  const ids = [...new Set((Array.isArray(requestedLocationIds) ? requestedLocationIds : [requestedLocationIds])
    .map(String)
    .filter(isValidObjectId))];
  if (!ids.length) return { error: 'Select at least one location this record should be available in.' };

  if (!isAdmin && Array.isArray(allowedLocationIds)) {
    const allowed = new Set(allowedLocationIds.map(String));
    if (ids.some((id) => !allowed.has(id))) {
      return { error: 'One or more selected locations are not assigned to your account.' };
    }
  }

  return { scope: RECORD_SCOPE_LOCATIONS, locationIds: ids };
}

/* A record the caller reached BY ID - an edit form, a direct URL - must obey
   the same assignment its list entry does. Without this, hiding a location
   based item from the list would still leave it at its own URL.

   Only an explicit assignment is enforced here. A record with scope absent or
   universal is available everywhere, exactly as the list treats it. */
export async function availabilityDenial(session, doc) {
  if (!doc) return null;
  /* Imported lazily: lib/locationAccess reaches the session, which imports
     next/headers and cannot be loaded by the plain-Node verification script.
     A route pays for this import once per request; a script never does. */
  const { getSessionLocationAccess } = await import('@/lib/locationAccess');
  const access = await getSessionLocationAccess(session);
  if (access.unrestricted) return null;
  if (doc.scope !== RECORD_SCOPE_LOCATIONS) return null;
  const ids = (Array.isArray(doc.locationIds) ? doc.locationIds : []).map(String).filter(Boolean);
  if (!ids.length) return null;
  if (ids.some((id) => access.allowedLocationIdSet.has(id))) return null;
  return Response.json(
    { error: 'This record is not available at your assigned locations.', code: 'WRONG_LOCATION' },
    { status: 403 },
  );
}

/* -------------------------------------------------------------- stats ---- */

export async function businessLocationCount(businessId) {
  if (!isBusinessId(businessId)) return 0;
  return CompanyLocation.countDocuments({ businessId: String(businessId) });
}

/* One aggregation per module - grouping by scope is enough to report the
   record count, how many are shared, how many are assigned and how many
   predate the setting. Nothing loads documents. */
export async function moduleStats(businessId, mod) {
  if (!mod?.model || !isBusinessId(businessId)) {
    return { total: 0, universal: 0, located: 0, legacy: 0, locationsCovered: 0 };
  }
  const groups = await mod.model.aggregate([
    { $match: { businessId: new Types.ObjectId(String(businessId)) } },
    { $group: { _id: { $ifNull: ['$scope', 'legacy'] }, count: { $sum: 1 } } },
  ]);
  const byScope = {};
  groups.forEach((g) => { byScope[String(g._id)] = g.count || 0; });

  const located = byScope[RECORD_SCOPE_LOCATIONS] || 0;
  let locationsCovered = 0;
  if (located && mod.recordScope) {
    const ids = await mod.model.distinct('locationIds', {
      businessId: String(businessId),
      scope: RECORD_SCOPE_LOCATIONS,
    });
    locationsCovered = new Set(ids.filter(Boolean).map(String)).size;
  }

  return {
    total: Object.values(byScope).reduce((n, v) => n + v, 0),
    universal: byScope[RECORD_SCOPE_UNIVERSAL] || 0,
    located,
    legacy: byScope.legacy || 0,
    locationsCovered,
  };
}

/* Everything the screen needs for one business: each module, its saved scope
   and its record counts. */
export async function scopeOverview(businessId) {
  const [configMap, locations] = await Promise.all([
    loadScopeConfigMap(businessId),
    businessLocationCount(businessId),
  ]);

  const rows = await Promise.all(MASTER_DATA_MODULES.map(async (mod) => {
    const stats = await moduleStats(businessId, mod);
    return {
      key: mod.key,
      label: mod.label,
      group: mod.group,
      href: mod.href,
      recordScope: Boolean(mod.recordScope),
      configured: Object.prototype.hasOwnProperty.call(configMap, mod.key),
      scope: scopeFor(mod.key, configMap),
      locations: locations,
      ...stats,
    };
  }));

  return { rows, locations };
}

/* ----------------------------------------------------------- migration -- */

/* What changing a module's scope would touch. Shown before anything is
   written, because a scope change is the one action here that can affect
   existing records. */
export async function previewScopeChange({ businessId, moduleKey }) {
  const mod = moduleByKey(moduleKey);
  if (!mod) return { error: 'Unknown master data module.' };
  if (!isBusinessId(businessId)) return { error: 'Choose a business in the top bar first.' };

  const [stats, locations] = await Promise.all([
    moduleStats(businessId, mod),
    CompanyLocation.find({ businessId: String(businessId) }).select('_id name city').sort({ name: 1 }).lean(),
  ]);

  return {
    module: mod.key,
    label: mod.label,
    recordScope: Boolean(mod.recordScope),
    ...stats,
    locations: locations.map((l) => ({
      id: String(l._id),
      label: String(l.name || '').trim() || '(untitled)',
      city: String(l.city || '').trim(),
    })),
  };
}

/* Applies a scope change and, when converting universal -> location based,
   migrates the existing records according to an explicit strategy:

     keep-universal  mark every existing record universal, so it stays visible
                     everywhere. Safe default, no record moves.
     assign          mark every unassigned record as belonging to one chosen
                     location. Requires that location to be given explicitly -
                     shared records are never arbitrarily split.

   Converting location -> universal marks every record universal and KEEPS its
   locationIds, so an accidental change back does not lose the assignment.
   Record ids and references are untouched in both directions. */
export async function applyScopeChange({
  businessId, moduleKey, targetScope, strategy = '', locationId = '', updatedBy = '',
}) {
  const mod = moduleByKey(moduleKey);
  if (!mod) return { error: 'Unknown master data module.' };
  if (!isBusinessId(businessId)) return { error: 'Choose a business in the top bar first.' };
  if (!MASTER_DATA_SCOPES.includes(targetScope)) return { error: 'Choose Universal or Location Based.' };

  const previous = await moduleScope(businessId, moduleKey);
  const migration = { attempted: false, updated: 0, strategy: '' };

  if (mod.recordScope) {
    if (targetScope === SCOPE_UNIVERSAL) {
      const res = await mod.model.updateMany(
        { businessId: String(businessId), scope: { $ne: SCOPE_UNIVERSAL } },
        { $set: { scope: SCOPE_UNIVERSAL } },
      );
      migration.attempted = true;
      migration.strategy = 'share-all';
      migration.updated = res.modifiedCount || 0;
    } else {
      const mode = String(strategy || '').trim();
      if (mode === 'assign') {
        if (!isValidObjectId(locationId)) {
          return { error: 'Choose the location the existing records should be assigned to.' };
        }
        const belongs = await CompanyLocation.exists({ _id: locationId, businessId: String(businessId) });
        if (!belongs) return { error: 'That location does not belong to the selected business.' };
        const res = await mod.model.updateMany(
          {
            businessId: String(businessId),
            $or: [{ scope: { $exists: false } }, { scope: null }],
          },
          { $set: { scope: RECORD_SCOPE_LOCATIONS, locationIds: [new Types.ObjectId(String(locationId))] } },
        );
        migration.attempted = true;
        migration.strategy = 'assign';
        migration.updated = res.modifiedCount || 0;
      } else if (mode === 'keep-universal') {
        const res = await mod.model.updateMany(
          {
            businessId: String(businessId),
            $or: [{ scope: { $exists: false } }, { scope: null }],
          },
          { $set: { scope: SCOPE_UNIVERSAL } },
        );
        migration.attempted = true;
        migration.strategy = 'keep-universal';
        migration.updated = res.modifiedCount || 0;
      } else {
        return {
          error: 'Choose what should happen to existing records: keep them available in every location, '
            + 'or assign them to a location.',
        };
      }
    }
  }

  const doc = await MasterDataScope.findOneAndUpdate(
    { businessId: String(businessId), module: moduleKey },
    {
      $set: {
        scope: targetScope,
        updatedBy: String(updatedBy || ''),
        ...(migration.attempted ? { migratedAt: new Date(), migratedFrom: previous } : {}),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  return {
    ok: true,
    module: moduleKey,
    scope: doc?.scope || targetScope,
    previous,
    migration,
  };
}
