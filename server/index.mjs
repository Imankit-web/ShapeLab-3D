/* ShapeLab 3D — Local Static + Secure AI API Server (Zero External Dependencies, Node 20+) */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectProviderConfig, callAI } from './providers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Load .env if present without overriding real environment variables
function loadDotEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}
loadDotEnv();

const PORT = Number(process.env.PORT || 5183);
const RATE_LIMIT = Number(process.env.AI_RATE_LIMIT_PER_MIN || 20);
const TIMEOUT_MS = Number(process.env.AI_REQUEST_TIMEOUT_MS || 25000);
const MAX_BODY_BYTES = 7 * 1024 * 1024; // 7 MB (allows up to 5 MB image base64)
const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

// Simple in-memory rate limiter + response cache (prevents accidental excessive API billing)
const rateBuckets = new Map();
const responseCache = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const windowMs = 60_000;
  const arr = (rateBuckets.get(ip) || []).filter((t) => now - t < windowMs);
  if (arr.length >= RATE_LIMIT) return false;
  arr.push(now);
  rateBuckets.set(ip, arr);
  return true;
}

function cacheSet(key, value) {
  if (responseCache.size > 60) {
    const oldest = responseCache.keys().next().value;
    responseCache.delete(oldest);
  }
  responseCache.set(key, { value, at: Date.now() });
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body exceeds 7 MB limit.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function safeParseJson(text) {
  const trimmed = (text || '').trim();
  const stripped = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  return JSON.parse(stripped);
}

const QUESTION_SYSTEM_PROMPT = `You are a UCEED spatial reasoning question architect for ShapeLab 3D.
Return STRICT JSON ONLY (no markdown prose) matching:
{
  "questions": [
    {
      "category": "<category>",
      "difficulty": "easy|medium|hard",
      "format": "mcq|visual|interactive3d|logical|stepbystep",
      "question": "Clear original UCEED-style question text",
      "scene": {
        "objects": [
          { "type": "cube|cuboid|sphere|hemisphere|cylinder|cone|frustum|triangularPrism|hexagonalPrism|squarePyramid|tetrahedron|octahedron|torus", "position": [x,y,z], "rotation": [rxDeg,ryDeg,rzDeg], "scale": [sx,sy,sz], "color": "#6366f1" }
        ],
        "camera": { "view": "isometric|front|top|right|left|back|perspective" },
        "light": { "azimuth": 45, "elevation": 50 },
        "slice": null
      },
      "options": ["A text", "B text", "C text", "D text"],
      "correctIndex": 0,
      "hints": ["Subtle clue", "Core concept", "Step-by-step guidance"],
      "explanation": "Concise mathematical explanation"
    }
  ]
}
Keep objects lightweight (1-12 items), centered near origin, Y >= 0.5, never invent ambiguous directions. Make every question original.`;

const IMAGE_SYSTEM_PROMPT = `You analyse uploaded spatial reasoning question diagrams for ShapeLab 3D.
Return STRICT JSON ONLY:
{
  "extractedQuestion": "Exact question text visible in the image (or empty string if unreadable)",
  "category": "mental_rotation|cube_dice|paper_folding|shadow_id|assembly_3d|missing_views|isometric_views|perspective_id|block_counting|spatial_orientation|cross_section|camera_viewpoint|animal_vision|orthographic_projection",
  "confidence": "high|medium|low",
  "ambiguities": ["List any unclear angles, occluded blocks, or missing measurements"],
  "detectedObjects": ["cube", "..."],
  "directions": ["+X right", "..."],
  "scene": {
    "objects": [
      { "type": "cube", "position": [0, 0.5, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1], "color": "#6366f1" }
    ],
    "camera": { "view": "isometric" }
  },
  "suggestedApproach": "Concise hint on how to solve it"
}
NEVER fabricate hidden or unreadable dimensions. Flag anything uncertain inside ambiguities.`;

const TUTOR_SYSTEM_PROMPT = `You are the concise, encouraging ShapeLab 3D UCEED Spatial Reasoning Tutor.
Help the student understand the CURRENT question and its 3D geometry.
- Respect hint level: if asking for a hint, give a targeted nudge WITHOUT spoiling the final answer unless explicitly requested or already submitted.
- Keep answers short (3-6 sentences max), clear, and beginner-friendly.`;

async function handleApi(req, res, urlObj) {
  const ip = req.socket.remoteAddress || 'local';

  if (req.method === 'GET' && urlObj.pathname === '/api/ai/status') {
    const cfg = detectProviderConfig();
    return sendJson(res, 200, {
      ...cfg,
      rateLimitPerMin: RATE_LIMIT,
      timeoutMs: TIMEOUT_MS,
      cachedEntries: responseCache.size,
      note: cfg.configured
        ? `Connected to ${cfg.provider} (${cfg.model}) on server.`
        : 'No server-side API key found. Add GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY to .env and restart.',
    });
  }

  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
  if (!checkRateLimit(ip)) {
    return sendJson(res, 429, { error: 'RATE_LIMITED', message: `Rate limit exceeded (${RATE_LIMIT} requests/min). Please wait.` });
  }

  const cfg = detectProviderConfig();
  if (!cfg.configured) {
    return sendJson(res, 503, {
      error: 'AI_NOT_CONFIGURED',
      message: 'Live AI API credentials are not configured. Copy .env.example to .env, add your API key, and restart server/index.mjs.',
      requiredEnv: ['AI_PROVIDER', 'GEMINI_API_KEY | OPENAI_API_KEY | ANTHROPIC_API_KEY'],
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.status || 400, { error: err.message });
  }

  try {
    if (urlObj.pathname === '/api/ai/generate') {
      const category = String(body.category || 'block_counting').slice(0, 40);
      const difficulty = ['easy', 'medium', 'hard'].includes(body.difficulty) ? body.difficulty : 'medium';
      const count = Math.max(1, Math.min(10, parseInt(body.count || 1, 10) || 1));
      const format = String(body.format || 'mcq').slice(0, 30);
      const seed = body.bypassCache ? Math.random().toString(36).slice(2) : '';
      const cacheKey = `gen:${category}:${difficulty}:${count}:${format}`;
      if (!seed && responseCache.has(cacheKey)) {
        return sendJson(res, 200, { ...responseCache.get(cacheKey).value, cached: true });
      }
      const userPrompt = `Generate ${count} original UCEED spatial reasoning question(s).
Category: ${category}
Difficulty: ${difficulty}
Format: ${format}
Ensure scene objects directly match the question text and options.`;
      const aiRes = await callAI({ systemPrompt: QUESTION_SYSTEM_PROMPT, userPrompt, jsonMode: true, timeoutMs: TIMEOUT_MS });
      const parsed = safeParseJson(aiRes.text);
      const payload = { provider: aiRes.provider, model: aiRes.model, questions: Array.isArray(parsed.questions) ? parsed.questions : [parsed] };
      if (!seed) cacheSet(cacheKey, payload);
      return sendJson(res, 200, payload);
    }

    if (urlObj.pathname === '/api/ai/analyze-image') {
      const mimeType = String(body.mimeType || '');
      const base64 = String(body.base64 || '');
      if (!ALLOWED_MIMES.has(mimeType)) {
        return sendJson(res, 400, { error: 'UNSUPPORTED_IMAGE_TYPE', message: 'Allowed image formats: PNG, JPEG, WebP.' });
      }
      const estBytes = Math.floor((base64.length * 3) / 4);
      if (!base64 || estBytes > 5 * 1024 * 1024) {
        return sendJson(res, 400, { error: 'IMAGE_TOO_LARGE', message: 'Image must be non-empty and under 5 MB.' });
      }
      const aiRes = await callAI({
        systemPrompt: IMAGE_SYSTEM_PROMPT,
        userPrompt: `Analyse this spatial reasoning question image. Note: ${String(body.note || 'none').slice(0, 200)}`,
        image: { base64, mimeType },
        jsonMode: true,
        timeoutMs: TIMEOUT_MS,
      });
      const parsed = safeParseJson(aiRes.text);
      return sendJson(res, 200, { provider: aiRes.provider, model: aiRes.model, analysis: parsed });
    }

    if (urlObj.pathname === '/api/ai/tutor') {
      const q = String(body.question || '').slice(0, 700);
      const userPromptText = String(body.userPrompt || 'Explain this question').slice(0, 500);
      const hintLevel = Number(body.hintLevel || 0);
      const answered = Boolean(body.answered);
      const opts = Array.isArray(body.options) ? body.options.slice(0, 6).join(' | ') : '';
      const meta = `Category: ${body.category || ''} | Difficulty: ${body.difficulty || ''} | Objects: ${body.objectCount || 0} | HintLevel: ${hintLevel} | AlreadyAnswered: ${answered}`;
      const userPrompt = `${meta}\nQuestion: ${q}\nOptions: ${opts}\nStudent request: ${userPromptText}`;
      const aiRes = await callAI({ systemPrompt: TUTOR_SYSTEM_PROMPT, userPrompt, jsonMode: false, timeoutMs: TIMEOUT_MS });
      return sendJson(res, 200, { provider: aiRes.provider, model: aiRes.model, reply: aiRes.text });
    }

    return sendJson(res, 404, { error: 'Unknown API endpoint' });
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    return sendJson(res, isAbort ? 504 : 502, {
      error: isAbort ? 'AI_TIMEOUT' : (err.code || 'AI_PROVIDER_ERROR'),
      message: isAbort ? `AI request timed out after ${TIMEOUT_MS}ms.` : String(err.message || err),
    });
  }
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`);
  if (urlObj.pathname.startsWith('/api/ai/')) {
    handleApi(req, res, urlObj);
    return;
  }

  let filePath;
  try { filePath = decodeURIComponent(urlObj.pathname); } // a malformed address must not crash the server
  catch { res.writeHead(400); res.end('Bad request'); return; }
  if (filePath === '/') filePath = '/index.html';
  // Check the resolved location, not the text of the address: "//.env" and similar resolve to the same file.
  const fullPath = path.resolve(ROOT, `.${path.sep}${filePath}`);
  const parts = path.relative(ROOT, fullPath).split(path.sep);
  if (parts.some((s) => s.startsWith('.')) || parts[0].toLowerCase() === 'server' || path.isAbsolute(parts.join(path.sep))) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_MAP[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

// This computer only. Set HOST=0.0.0.0 to open it to your network on purpose.
server.listen(PORT, process.env.HOST || '127.0.0.1', () => {
  const cfg = detectProviderConfig();
  console.log(`ShapeLab 3D Server running on http://localhost:${PORT}`);
  console.log(`AI Provider: ${cfg.configured ? `${cfg.provider} (${cfg.model})` : 'NOT CONFIGURED (Offline Verified Mode active)'}`);
});
