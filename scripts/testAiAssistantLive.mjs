import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { MongoClient } from 'mongodb';
import { callModel, describeProvider } from '../lib/ai-assistant/provider.js';

const questions = [
  'How many POS bills did we issue and what was their net billed value this month?',
  'And what about last month?',
  'Compare POS bill totals in the last seven days and the preceding seven days.',
  'How much did we sell yesterday after returns?',
  'Which branch led in net revenue last month?',
  'Compare sales by channel this month.',
  'What are the ten best-selling products by revenue in the past 30 days?',
  'Which products have high stock and no sales in the last 30 days?',
  'What should we reorder based on current stock and sales velocity?',
  'Compare purchases, net sales and current stock value.',
  'How many goods receipts are still waiting for a purchase invoice?',
  'What are the current amounts payable to suppliers and receivable from customers?',
  'Show the outward and inward GST totals for last month.',
  'Show the POS return amount and number of POS returns last month.',
  'How much did sales returns reduce gross revenue this month?',
  'Show receipt voucher value grouped by voucher type last month.',
  'Which suppliers have the most stock value on hand today?',
  'Show stock movements by day for the last seven days.',
  'Compare customer buying activity this month and last month.',
  'How many confirmed storefront orders did we receive last month, and what was their value?',
];

async function check(label, run) {
  const startedAt = Date.now();
  try {
    const result = await run();
    console.log(JSON.stringify({ label, status: 'passed', elapsedMs: Date.now() - startedAt, ...result }));
    return true;
  } catch (error) {
    console.log(JSON.stringify({
      label, status: 'failed',
      code: error.code || error.name,
      http: error.httpStatus || undefined,
      elapsedMs: Date.now() - startedAt,
    }));
    process.exitCode = 1;
    return false;
  }
}

const providerOk = await check('Provider structured JSON and model invocation', async () => {
  const response = await callModel({
    system: 'Return a JSON object whose only property is ok with boolean value true.',
    messages: [{ role: 'user', content: 'Return the JSON health probe result.' }],
    jsonMode: true,
    maxTokens: 80,
  });
  assert.ok(response);
  assert.deepEqual(JSON.parse(response.text), { ok: true });
  return response.metrics;
});
const toolsOk = await check('Provider native tool calling', async () => {
  const response = await callModel({
    system: 'Call the healthProbe tool with an empty argument object.',
    messages: [{ role: 'user', content: 'Run the health probe using the available tool.' }],
    tools: [{
      name: 'healthProbe', description: 'A no-op test tool. Call it for the health probe.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    }],
    maxTokens: 100,
  });
  assert.ok(response?.toolCalls.some((tool) => tool.name === 'healthProbe' && tool.args
    && Object.keys(tool.args).length === 0));
  return response.metrics;
});
const validatorOk = await check('Validation provider structured response', async () => {
  const response = await callModel({
    system: 'Return a JSON object with approved true and reason ok.',
    messages: [{ role: 'user', content: 'Confirm the structured response capability.' }],
    purpose: 'validation',
    jsonMode: true,
    maxTokens: 80,
  });
  assert.ok(response);
  assert.deepEqual(JSON.parse(response.text), { approved: true, reason: 'ok' });
  return response.metrics;
});
const databaseOk = await check('MongoDB read-only ping', async () => {
  assert.ok(process.env.MONGODB_URI);
  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 7000 });
  try {
    assert.equal((await client.db().command({ ping: 1 })).ok, 1);
    return {};
  } catch (error) {
    const networkCode = [...(error.reason?.servers?.values() || [])]
      .map((server) => server.error?.cause?.code || server.error?.code).find(Boolean);
    if (networkCode) error.code = networkCode;
    throw error;
  } finally {
    await client.close();
  }
});

const { AI_E2E_URL: url, AI_E2E_COOKIE: cookie, AI_E2E_EVIDENCE_FILE: evidenceFile } = process.env;
if (!providerOk || !toolsOk || !validatorOk || !databaseOk || !url || !cookie || !evidenceFile) {
  console.log(JSON.stringify({ status: 'blocked', configuredModel: describeProvider().model,
    pending: '20 authenticated ERP questions',
    appUrlConfigured: Boolean(url), sessionConfigured: Boolean(cookie), evidenceFileConfigured: Boolean(evidenceFile),
  }));
  process.exitCode = 1;
} else {
  const base = new URL(url);
  assert.ok(!base.username && !base.password && ['http:', 'https:'].includes(base.protocol));
  const headers = { 'Content-Type': 'application/json', Cookie: cookie };
  const chatUrl = new URL('/api/ai-assistant/chat', base);
  const request = (question, options = {}, signedIn = true) => fetch(chatUrl, {
    method: 'POST',
    headers: signedIn ? headers : { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, stream: false, ...options }),
    redirect: 'error',
    signal: AbortSignal.timeout(270000),
  });

  await check('The chat requires authentication', async () => {
    assert.equal((await request(questions[0], {}, false)).status, 401);
    return {};
  });
  await check('The chat rejects an out-of-scope branch filter', async () => {
    assert.equal((await request(questions[0], { filters: { branch: '000000000000000000000000' } })).status, 403);
    return {};
  });
  const metaResponse = await fetch(new URL('/api/ai-assistant/meta', base), { headers, redirect: 'error' });
  assert.ok(metaResponse.ok);
  const meta = await metaResponse.json();
  const companies = meta.scope?.companies || [];
  const runs = [];
  let priorReply = null;
  for (const [index, question] of questions.entries()) {
    const start = Date.now();
    try {
      const followUp = index === 1 && priorReply;
      const period = followUp ? priorReply.metadata.period : null;
      const options = followUp ? {
        context: { questionType: priorReply.questionType, period: { start: period?.from, end: period?.to } },
        history: [{ role: 'user', content: questions[0] }],
      } : {};
      if (companies.length > 1 && index >= 2 && index <= 3) {
        options.filters = { company: companies[index - 2].id };
      }
      const response = await request(question, options);
      const answer = await response.json();
      const metrics = (answer.validation?.checks || []).filter((row) => row.layer === 'calculation').map((row) => ({
        label: row.label, reportValue: row.value, referenceValue: row.referenceValue, difference: row.difference,
      }));
      runs.push({
        question, http: response.status, executionTimeMs: Date.now() - start,
        provider: answer.execution?.provider, model: answer.execution?.model,
        sources: answer.dataSources, comparisons: metrics,
        validationStatus: answer.validation?.status || 'failed', finalResult: answer,
      });
      console.log(JSON.stringify({ index: index + 1, http: response.status,
        status: answer.validation?.status, comparisonCount: metrics.length, timeMs: Date.now() - start }));
      if (response.ok && index === 0) priorReply = answer;
      if (!response.ok || answer.type !== 'erp_report' || answer.validation?.status !== 'verified'
        || !answer.execution?.provider || !answer.execution?.model || !answer.dataSources?.length
        || !answer.kpis?.length || !metrics.length || !answer.validation.aiReviewed) process.exitCode = 1;
    } catch (error) {
      runs.push({ question, executionTimeMs: Date.now() - start, validationStatus: 'failed', error: error.code || error.name });
      process.exitCode = 1;
    }
  }
  // Contains authorized ERP information. Store at the operator's private path.
  await writeFile(evidenceFile, JSON.stringify(runs, null, 2), { flag: 'wx', mode: 0o600 });
}
