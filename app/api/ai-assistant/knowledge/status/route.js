import { PERMISSIONS, requirePermission } from '@/lib/rbac';
import dbConnect from '@/lib/db';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { getKnowledgeStatus } from '@/lib/ai-assistant/vectorStore';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  Vary: 'Cookie',
};

/* Read-only health of the knowledge store for the Knowledge Base tab. A
   missing or still-building Atlas index is a normal state here: it returns 200
   with `ok: false` and an actionable message, so the screen never renders a
   crash or a misleading "empty knowledge base". */
export async function GET() {
  try {
    const session = await requirePermission(PERMISSIONS.REPORTS_VIEW);
    await dbConnect();
    const denied = await screenDenial({
      session,
      screen: SCREENS.AI_ASSISTANT,
      action: PERM.READ,
      label: 'AI Intelligence',
    });
    if (denied) {
      return Response.json({ error: denied.message, code: denied.code }, { status: 403, headers: HEADERS });
    }

    const status = await getKnowledgeStatus();
    return Response.json(status, { headers: HEADERS });
  } catch (err) {
    if (err?.status && err.message) {
      return Response.json({ error: err.message, code: err.code || 'ERROR' },
        { status: err.status, headers: HEADERS });
    }
    console.error('[ai-assistant/knowledge/status]', err?.message || err);
    return Response.json({
      ok: false,
      state: 'error',
      message: 'Could not read the knowledge index status. Check the MongoDB connection and try again.',
      code: 'STATUS_UNAVAILABLE',
    }, { status: 503, headers: HEADERS });
  }
}
