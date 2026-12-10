import assert from 'node:assert/strict';
import { test } from 'node:test';
import { callModel } from '@/lib/ai-assistant/provider';
import { resolveFilters } from '@/lib/ai-assistant/scope';
import { findTool, validateArgs } from '@/lib/ai-assistant/tools';
import { assessResult, evidenceFor, selectedEvidence, validationFor } from '@/lib/ai-assistant/validation';

const ids = {
  company: '610000000000000000000001',
  branch: '610000000000000000000002',
  location: '610000000000000000000003',
  denied: '610000000000000000000004',
};
const company = { businessId: ids.company, name: 'Company' };
const branch = { branchId: ids.branch, businessId: ids.company, branchName: 'Branch' };
const scope = {
  businesses: [company], allBusinesses: [company], branches: [branch], businessIds: [ids.company],
  locationIds: [ids.location], locations: [{ locationId: ids.location, businessId: ids.company, name: 'Location' }],
  branchByBusiness: new Map([[ids.company, branch]]),
};

test('unknown scopes and undeclared tool arguments are rejected', () => {
  assert.throws(() => resolveFilters(scope, { branch: ids.denied }), { code: 'WRONG_BRANCH' });
  assert.throws(() => resolveFilters(scope, { company: ids.denied }), { code: 'WRONG_COMPANY' });
  assert.throws(() => resolveFilters(scope, { locationId: ids.denied }), { code: 'WRONG_LOCATION' });
  assert.deepEqual(resolveFilters(scope, { locationId: ids.location }).locationIds, [ids.location]);
  assert.equal(resolveFilters(scope).includesWebsite, false);
  const tool = findTool('queryERPData');
  assert.throws(() => validateArgs(tool, { field: { nested: 1 } }), { code: 'INVALID_TOOL_ARGS' });
  assert.throws(() => validateArgs(tool, { unlisted: '' }), { code: 'INVALID_TOOL_ARGS' });
});

const posResult = (value, referenceValue) => assessResult({
  title: 'POS', tool: 'getPosReport', sources: ['POS Report'],
  databaseCheck: { passed: true, message: 'Read count matches' },
  kpis: [{ label: 'Bills', value, display: String(value), check: { referenceValue, referenceKind: 'erp_report' } }],
});

test('AI agreement cannot pass a failed calculation and resolved mismatches can be revalidated', () => {
  const failed = posResult(2, 3);
  assert.equal(failed.result.kpis[0].difference, -1);
  const details = { failures: [], corrections: [], aiReviewed: true };
  assert.equal(validationFor({ ...details, assessments: [failed] }).status, 'failed');
  const matched = posResult(3, 3);
  assert.equal(validationFor({ ...details, assessments: [matched], aiReviewed: false }).status, 'partially_verified');
  assert.equal(validationFor({ ...details, assessments: [matched] }).status, 'verified');
});

test('evidence selection rejects fabricated and duplicate references', () => {
  const evidence = evidenceFor([posResult(3, 3).result]);
  assert.equal(evidence.length, 1);
  assert.equal(selectedEvidence({ evidenceIds: ['invented'] }, evidence), null);
  assert.equal(selectedEvidence({ evidenceIds: [evidence[0].id, evidence[0].id] }, evidence), null);
  assert.deepEqual(selectedEvidence({ evidenceIds: [evidence[0].id] }, evidence), evidence);
  assert.equal(evidenceFor([posResult(2, 3).result]).length, 0);
});

test('provider handles invalid key, retry, model fallback and timeout without exposing credentials', async (t) => {
  const settings = {
    AI_PROVIDER: 'openai', AI_API_KEY: 'controlled-case-key', AI_MODEL: 'primary',
    AI_FALLBACK_MODEL: 'secondary', AI_REQUEST_TIMEOUT_MS: '3000',
  };
  const original = Object.fromEntries(Object.keys(settings).map((key) => [key, process.env[key]]));
  Object.assign(process.env, settings);
  const realFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const args = { messages: [{ role: 'user', content: 'Probe' }] };
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response('controlled-case-key', { status: 401 });
  };
  await assert.rejects(callModel(args), (error) => error.code === 'AI_CREDENTIALS'
    && !error.message.includes(settings.AI_API_KEY));
  assert.equal(calls, 1);

  const success = () => Response.json({ choices: [{ message: { content: '{}' } }], usage: { prompt_tokens: 8 } });
  globalThis.fetch = async (_url, options) => {
    calls += 1;
    const { model } = JSON.parse(options.body);
    return model === 'primary' ? new Response(null, { status: 404 }) : success();
  };
  const fallback = await callModel(args);
  assert.equal(fallback.metrics.model, 'secondary');
  assert.equal(fallback.metrics.fallbackReason, 'AI_MODEL_UNAVAILABLE');
  assert.equal(fallback.metrics.inputTokens, 8);
  assert.equal(calls, 3);

  globalThis.fetch = async () => {
    calls += 1;
    return calls === 4 ? new Response(null, { status: 429, headers: { 'Retry-After': '0' } }) : success();
  };
  await callModel(args);
  assert.equal(calls, 5);

  globalThis.fetch = async (_url, options) => {
    assert.ok(options.signal instanceof AbortSignal);
    throw new DOMException('Timed out', 'TimeoutError');
  };
  await assert.rejects(callModel(args), { code: 'AI_TIMEOUT' });
});
