import Contact from '@/models/Contact';
import SupplierModel from '@/models/Supplier';
import CustomerModel from '@/models/Customer';
import AgentModel from '@/models/Agent';
import { isSplitContactStorage, CONTACT_KINDS } from '@/lib/contactStorage';
import { LABEL_FIELD } from '@/models/contactSchema';

/* The model each kind of contact is read and written through.

   Every route that touches a supplier, a customer or an agent imports its
   model from HERE, never from models/Contact.js - so which collection that
   is (see lib/contactStorage.js) is decided in one place, and a supplier
   route cannot reach customers once the kinds live apart:

     Supplier   supplierId on GRC, GRT, delivery, purchase invoice, debit
                note, logistic, barcode rows, stock transfer lines
     Customer   customerId on POS bills, POS returns, POS holds, sales
                invoices and returns, delivery challans
     Agent      agentId on GRC, GRT, purchase invoice, supplier; and
                salesPersonId, which the sales screens pick from the agent
                list */

const split = isSplitContactStorage();

export const Supplier = split ? SupplierModel : Contact;
export const Customer = split ? CustomerModel : Contact;
export const Agent = split ? AgentModel : Contact;

/* Contacts are SHARED MASTER DATA across every branch the account may
   access: a customer, supplier or agent created under one business is the
   same record everywhere, so lists and pickers must not narrow to the
   single business selected in the top bar.

   Returns the Mongo filter value for `businessId`:
     - unrestricted accounts (admins): null - no business restriction at
       all, every contact in every branch;
     - restricted accounts: only their authorized businesses, so a branch
       user never sees a contact outside their assignment;
     - no authorized businesses: an impossible {$in: []} rather than an
       open door.
   The record's own businessId is still stamped on create - it records who
   owns the entry - it just no longer hides the entry elsewhere. */
export function globalContactBusinessFilter(access) {
  if (!access || access.unrestricted) return null;
  const ids = access.allowedBusinessIds || [];
  /* null is in the list on purpose: a contact saved without a business is
     effectively global and must stay visible to every branch. */
  if (!ids.length) return { $in: [null] };
  return { $in: [...ids, null] };
}

export const CONTACT_MODEL_BY_KIND = { Supplier, Customer, Agent };

/* The distinct models behind the three kinds: [Contact] until the split,
   [Supplier, Customer, Agent] after it. */
export const CONTACT_MODELS = [...new Set(CONTACT_KINDS.map((k) => CONTACT_MODEL_BY_KIND[k]))];

export { LABEL_FIELD };

/* Records of a KNOWN kind by id - `ids` may mix ObjectIds and strings. */
export function findContactsOfKind(kind, ids, projection) {
  const Model = CONTACT_MODEL_BY_KIND[kind];
  if (!Model) throw new Error('Unknown contact kind: ' + kind);
  const query = Model.find({ _id: { $in: ids } });
  return (projection ? query.select(projection) : query).lean();
}
