/* ShapeLab 3D — Modular Server-Side AI Provider Adapters (Zero Dependencies, Node 20+) */

function getEnv(name, fallback = '') {
  return (process.env[name] || fallback).trim();
}

export function detectProviderConfig() {
  const preferred = getEnv('AI_PROVIDER', 'gemini').toLowerCase();
  const hasGemini = Boolean(getEnv('GEMINI_API_KEY'));
  const hasOpenAI = Boolean(getEnv('OPENAI_API_KEY'));
  const hasAnthropic = Boolean(getEnv('ANTHROPIC_API_KEY'));

  const pick = (name) => {
    if (name === 'gemini' && hasGemini) return { provider: 'gemini', model: getEnv('GEMINI_MODEL', 'gemini-3.5-flash-lite'), multimodal: true };
    if (name === 'openai' && hasOpenAI) return { provider: 'openai', model: getEnv('OPENAI_MODEL', 'gpt-4o-mini'), multimodal: true };
    if (name === 'anthropic' && hasAnthropic) return { provider: 'anthropic', model: getEnv('ANTHROPIC_MODEL', 'claude-3-5-haiku-latest'), multimodal: true };
    return null;
  };

  const resolved = pick(preferred) || pick('gemini') || pick('openai') || pick('anthropic');
  if (resolved) return { configured: true, ...resolved };
  return {
    configured: false,
    provider: 'none',
    model: '',
    multimodal: false,
    requiredEnv: ['GEMINI_API_KEY (or OPENAI_API_KEY / ANTHROPIC_API_KEY)'],
  };
}

async function fetchWithTimeout(url, options, timeoutMs = 25000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ac.signal });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Provider HTTP ${res.status}: ${text.slice(0, 260)}`);
    }
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

export async function callAI({ systemPrompt, userPrompt, image = null, jsonMode = false, timeoutMs = 25000 }) {
  const cfg = detectProviderConfig();
  if (!cfg.configured) {
    const err = new Error('AI provider API key is not configured on the server.');
    err.code = 'AI_NOT_CONFIGURED';
    throw err;
  }

  if (cfg.provider === 'gemini') {
    const key = getEnv('GEMINI_API_KEY');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(key)}`;
    const parts = [{ text: userPrompt }];
    if (image?.base64 && image?.mimeType) {
      parts.push({ inline_data: { mime_type: image.mimeType, data: image.base64 } });
    }
    const body = {
      system_instruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: jsonMode ? 0.5 : 0.4,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };
    const data = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, timeoutMs);
    const outText = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    return { provider: cfg.provider, model: cfg.model, text: outText };
  }

  if (cfg.provider === 'openai') {
    const key = getEnv('OPENAI_API_KEY');
    const content = [{ type: 'text', text: userPrompt }];
    if (image?.base64 && image?.mimeType) {
      content.push({ type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.base64}` } });
    }
    const body = {
      model: cfg.model,
      temperature: jsonMode ? 0.5 : 0.4,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        { role: 'user', content },
      ],
    };
    const data = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    }, timeoutMs);
    const outText = data?.choices?.[0]?.message?.content || '';
    return { provider: cfg.provider, model: cfg.model, text: outText };
  }

  if (cfg.provider === 'anthropic') {
    const key = getEnv('ANTHROPIC_API_KEY');
    const content = [];
    if (image?.base64 && image?.mimeType) {
      content.push({ type: 'image', source: { type: 'base64', media_type: image.mimeType, data: image.base64 } });
    }
    content.push({ type: 'text', text: userPrompt });
    const body = {
      model: cfg.model,
      max_tokens: 2048,
      ...(systemPrompt ? { system: systemPrompt } : {}),
      messages: [{ role: 'user', content }],
    };
    const data = await fetchWithTimeout('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
    }, timeoutMs);
    const outText = data?.content?.map((c) => c.text || '').join('') || '';
    return { provider: cfg.provider, model: cfg.model, text: outText };
  }

  throw new Error('Unsupported AI provider.');
}
