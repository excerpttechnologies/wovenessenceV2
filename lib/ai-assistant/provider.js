/* AI provider abstraction.

   The assistant must not depend on one vendor, and no credential may ever
   reach the browser. Everything below reads configuration from the server
   environment only:

     AI_PROVIDER   openai | anthropic | gemini   (default: openai when a key is set)
     AI_API_KEY    the provider key             (never returned to a client)
     AI_MODEL      model id                     (provider default if unset)
     AI_BASE_URL   optional, for an OpenAI-compatible gateway (OpenRouter,
                   Groq, Together, Azure deployment URL, a local model server)
     AI_REQUEST_TIMEOUT_MS request timeout, default 60000

   Business query planning requires a configured provider. The configured
   badge describes server settings. A successful request identifies the
   actual responding model. HTTP failures expose only sanitized categories.
   ========================================================================== */

const DEFAULT_MODELS = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-latest',
  gemini: 'gemini-1.5-flash',
  nvidia: 'meta/llama-3.3-70b-instruct',
};

const DEFAULT_BASE = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  nvidia: 'https://integrate.api.nvidia.com/v1',
};

function env(purpose = 'analysis') {
  const validation = purpose === 'validation';
  const aiKey = String(process.env.AI_API_KEY || '').trim();
  const nvidiaKey = String(process.env.NVIDIA_API_KEY || '').trim();
  const primaryProvider = String(process.env.AI_PROVIDER || '').trim().toLowerCase()
    || (aiKey ? 'openai' : nvidiaKey ? 'nvidia' : '');
  const resolved = (validation ? String(process.env.AI_VALIDATION_PROVIDER || '').trim().toLowerCase() : '')
    || primaryProvider;
  const known = Object.hasOwn(DEFAULT_MODELS, resolved);
  const primaryBase = String(process.env.AI_BASE_URL || '').trim()
    || (primaryProvider === 'nvidia' ? String(process.env.NVIDIA_BASE_URL || '').trim() : '')
    || DEFAULT_BASE[primaryProvider] || '';
  const validatorBase = validation ? String(process.env.AI_VALIDATION_BASE_URL || '').trim() : '';
  const baseUrl = validatorBase || (resolved === primaryProvider ? primaryBase : DEFAULT_BASE[resolved]) || '';
  const separate = resolved !== primaryProvider || baseUrl.replace(/\/+$/, '') !== primaryBase.replace(/\/+$/, '');
  const validationKey = validation ? String(process.env.AI_VALIDATION_API_KEY || '').trim() : '';
  const apiKey = validationKey || (separate ? '' : resolved === 'nvidia' ? (nvidiaKey || aiKey) : aiKey);
  const configuredModel = String((validation && process.env.AI_VALIDATION_MODEL) || (!separate && process.env.AI_MODEL) || '').trim()
    || (resolved === 'nvidia' && !separate ? String(process.env.AI_CHAT_MODEL || '').trim() : '');
  const model = configuredModel || DEFAULT_MODELS[resolved] || '';
  const configuredTimeout = process.env.AI_REQUEST_TIMEOUT_MS || process.env.AI_TIMEOUT_MS || (resolved === 'nvidia' ? process.env.NVIDIA_TIMEOUT_MS : '');
  const timeoutMs = Math.max(3000, Math.min(60000, Number(configuredTimeout) || 60000));
  return { provider: resolved, known, apiKey, model, baseUrl: baseUrl.replace(/\/+$/, ''), timeoutMs };
}

export function isConfigured() {
  const config = env();
  return Boolean(config.apiKey && config.known && config.model && config.baseUrl);
}

/* Safe to return to the browser: whether AI is on, which model writes the
   explanation, and why not when it is off. Never the key. */
export function describeProvider(purpose) {
  const config = env(purpose);
  if (config.apiKey && !config.known) {
    return {
      configured: false,
      provider: null,
      model: null,
      reason: 'AI_PROVIDER must be one of openai, anthropic, gemini or nvidia.',
    };
  }
  if (!config.apiKey) {
    return {
      configured: false,
      provider: null,
      model: null,
      reason: 'Set a valid server-side AI provider credential to enable business analysis.',
    };
  }
  return {
    configured: true,
    provider: config.provider,
    model: config.model,
    reason: '',
  };
}

class ProviderError extends Error {
  constructor(code, message, status) {
    super(message);
    this.code = code;
    this.httpStatus = status;
  }
}

/* Retry only transient failures. Bound the complete request, including retries. */
async function request(provider, url, options, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let delay = 600;
    let retry = false;
    let failure;
    try {
      const remaining = deadline - Date.now();
      const timeout = attempt === 0 ? Math.ceil(remaining * 0.7) : remaining;
      const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(Math.max(1, timeout)) });
      if (response.ok) {
        return await response.json().catch((error) => {
          if (error.name === 'TimeoutError' || error.name === 'AbortError') throw error;
          throw new ProviderError('AI_INVALID_RESPONSE', 'The AI provider returned invalid JSON.');
        });
      }
      const status = response.status;
      const code = status === 401 || status === 403 ? 'AI_CREDENTIALS'
        : status === 429 ? 'AI_RATE_LIMIT' : status === 404 ? 'AI_MODEL_UNAVAILABLE' : 'AI_PROVIDER_ERROR';
      failure = new ProviderError(code, `${provider} returned HTTP ${status}.`, status);
      retry = status === 429 || status >= 500;
      const after = response.headers.get('retry-after');
      if (after) {
        const seconds = Number(after);
        const requestedDelay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(after) - Date.now();
        if (Number.isFinite(requestedDelay)) delay = Math.max(delay, requestedDelay);
      }
      await response.body?.cancel().catch(() => {});
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      const timeout = error.name === 'TimeoutError' || error.name === 'AbortError';
      failure = new ProviderError(timeout ? 'AI_TIMEOUT' : 'AI_NETWORK', timeout
        ? `${provider} request timed out.` : `${provider} could not be reached.`);
      retry = true;
    }
    if (!retry || attempt > 0 || Date.now() + delay >= deadline) throw failure;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

function normaliseTools(tools) {
  return (tools || []).map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters || { type: 'object', properties: {} },
  }));
}

/* ---------------------------------------------------------------- openai -- */

async function callOpenAiCompatible({ system, messages, tools, config, temperature, maxTokens, jsonMode }) {
  const body = {
    model: config.model,
    temperature,
    max_tokens: maxTokens,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    messages: [
      ...(system ? [{ role: 'system', content: system }] : []),
      ...messages.map((message) => ({ role: message.role, content: message.content })),
    ],
  };
  if (tools?.length) {
    body.tools = normaliseTools(tools).map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    }));
    body.tool_choice = 'auto';
  }

  const json = await request('OpenAI-compatible', `${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
  }, config.timeoutMs);

  const message = json?.choices?.[0]?.message || {};
  const toolCalls = (message.tool_calls || []).map((call) => {
    let args = {};
    try { args = JSON.parse(call.function?.arguments || '{}'); } catch { args = null; }
    return { id: call.id || '', name: call.function?.name || '', args };
  });

  return {
    text: typeof message.content === 'string' ? message.content.trim() : '',
    toolCalls,
    usage: json?.usage || null,
    model: json?.model || config.model,
  };
}

/* ------------------------------------------------------------- anthropic -- */

async function callAnthropic({ system, messages, tools, config, temperature, maxTokens, jsonMode }) {
  const body = {
    model: config.model,
    max_tokens: maxTokens,
    temperature,
    system: system || undefined,
    messages: messages.map((message) => ({
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: String(message.content || ''),
    })),
  };
  if (tools?.length) {
    body.tools = normaliseTools(tools).map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.parameters,
    }));
  }

  const json = await request('Anthropic', `${config.baseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  }, config.timeoutMs);

  const blocks = Array.isArray(json?.content) ? json.content : [];
  const text = blocks.filter((block) => block.type === 'text').map((block) => block.text).join('\n').trim();
  const toolCalls = blocks
    .filter((block) => block.type === 'tool_use')
    .map((block) => ({ id: block.id || '', name: block.name || '', args: block.input || {} }));

  return {
    text,
    toolCalls,
    usage: json?.usage || null,
    model: json?.model || config.model,
  };
}

/* ---------------------------------------------------------------- gemini -- */

async function callGemini({ system, messages, tools, config, temperature, maxTokens, jsonMode }) {
  const body = {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents: messages.map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(message.content || '') }],
    })),
    generationConfig: { temperature, maxOutputTokens: maxTokens, ...(jsonMode ? { responseMimeType: 'application/json' } : {}) },
  };
  if (tools?.length) {
    body.tools = [{
      functionDeclarations: normaliseTools(tools).map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      })),
    }];
  }

  const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;
  const json = await request('Gemini', url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey },
    body: JSON.stringify(body),
  }, config.timeoutMs);

  const parts = json?.candidates?.[0]?.content?.parts || [];
  const text = parts.filter((part) => typeof part.text === 'string').map((part) => part.text).join('\n').trim();
  const toolCalls = parts
    .filter((part) => part.functionCall)
    .map((part, index) => ({
      id: `gemini-${index}`,
      name: part.functionCall.name || '',
      args: part.functionCall.args || {},
    }));

  return {
    text,
    toolCalls,
    usage: json?.usageMetadata || null,
    model: config.model,
  };
}

/* The one entry point the orchestrator uses. Returns null when no provider is
   configured, so the caller can answer deterministically without branching on
   provider details. */
export async function callModel({
  system,
  messages,
  tools = [],
  temperature = 0.1,
  maxTokens = 1200,
  jsonMode = false,
  purpose = 'analysis',
}) {
  const config = env(purpose);
  if (!config.apiKey || !config.known) return null;
  const adapter = config.provider === 'anthropic' ? callAnthropic
    : config.provider === 'gemini' ? callGemini : callOpenAiCompatible;
  const args = { system, messages, tools, temperature, maxTokens, jsonMode };
  const fallbackModel = (purpose === 'validation' ? process.env.AI_VALIDATION_FALLBACK_MODEL
    : process.env.AI_FALLBACK_MODEL || (config.provider === 'nvidia' ? process.env.AI_CHAT_FALLBACK_MODEL : ''))?.trim();
  const startedAt = Date.now();
  let result;
  let fallbackReason;
  try {
    result = await adapter({ ...args, config });
  } catch (error) {
    if (!fallbackModel || fallbackModel === config.model
      || !['AI_MODEL_UNAVAILABLE', 'AI_PROVIDER_ERROR', 'AI_RATE_LIMIT'].includes(error.code)) throw error;
    fallbackReason = error.code;
    result = await adapter({ ...args, config: { ...config, model: fallbackModel } });
  }
  const usage = result.usage;
  return {
    ...result,
    metrics: {
      provider: config.provider,
      model: result.model,
      latencyMs: Date.now() - startedAt,
      inputTokens: usage?.prompt_tokens ?? usage?.input_tokens ?? usage?.promptTokenCount ?? null,
      outputTokens: usage?.completion_tokens ?? usage?.output_tokens ?? usage?.candidatesTokenCount ?? null,
      ...(fallbackReason ? { fallbackReason } : {}),
    },
  };
}
