/* ShapeLab 3D — AI Question Lab (Structured AI + Deterministic Validator + Three.js + Tutor + History) */
import * as THREE from 'three';
import { createMiniViewport, disposeObjectTree, addEdgeLines } from './mini-viewport.js';
import { AI_CATEGORIES, validateQuestion, generateLocalVerifiedQuestions } from './ai-schema.js';

const HISTORY_KEY = 'shapelab_ai_history';
const DEG = Math.PI / 180;

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || 'null') || {
      attempted: 0, correct: 0, incorrect: 0, byCategory: {}, byDifficulty: {}, revisions: [],
    };
  } catch {
    return { attempted: 0, correct: 0, incorrect: 0, byCategory: {}, byDifficulty: {}, revisions: [] };
  }
}

function saveHistory(h) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); } catch {}
}

export class AIQuestionLab {
  constructor(app) {
    this.app = app;
    this.stage = document.getElementById('ailab-stage');
    this.vp = null;
    this.sceneGroup = null;
    this.activeMeshes = [];
    this.solutionTimer = null;
    this.questions = [];
    this.qIndex = 0;
    this.answeredMap = new Map();
    this.hintLevel = 0;
    this.subView = 'generate'; // generate | upload | similar | history
    this.providerStatus = { configured: false, provider: 'none', model: '' };
    this.history = loadHistory();
    this._mounted = false;
  }

  open() {
    this.cleanup();
    this._mounted = true;
    this._renderShell();
    this._checkServerStatus();
    if (!this.questions.length) {
      this._generateQuestions({ category: 'block_counting', difficulty: 'medium', count: 5, format: 'mcq', preferLocal: true });
    } else {
      this._renderCurrentQuestion();
    }
  }

  cleanup() {
    if (this.solutionTimer) { clearInterval(this.solutionTimer); this.solutionTimer = null; }
    if (this.vp) { this.vp.dispose(); this.vp = null; }
    this.sceneGroup = null;
    this.activeMeshes = [];
    this._mounted = false;
  }

  async _checkServerStatus() {
    const badge = document.getElementById('ai-status-badge');
    try {
      const res = await fetch('/api/ai/status');
      if (!res.ok) throw new Error('offline');
      const data = await res.json();
      this.providerStatus = data;
      if (badge) {
        badge.className = `ai-status-pill ${data.configured ? 'connected' : 'offline'}`;
        badge.textContent = data.configured
          ? `Live AI: ${data.provider} (${data.model})`
          : 'Offline Verified Mode (No API Key)';
      }
    } catch {
      this.providerStatus = { configured: false, provider: 'none', model: '' };
      if (badge) {
        badge.className = 'ai-status-pill offline';
        badge.textContent = 'Offline Verified Mode (Start server/index.mjs for AI)';
      }
    }
  }

  _renderShell() {
    this.stage.innerHTML = `
      <div class="ai-layout">
        <!-- LEFT PANEL: Categories, Difficulty & Generation Settings -->
        <aside class="ai-panel ai-left">
          <div class="ai-status-pill offline" id="ai-status-badge">Checking AI status...</div>
          <div class="ai-subnav" id="ai-subnav">
            <button class="soft-btn ${this.subView === 'generate' ? 'active' : ''}" data-sv="generate">Generate</button>
            <button class="soft-btn ${this.subView === 'upload' ? 'active' : ''}" data-sv="upload">Upload</button>
            <button class="soft-btn ${this.subView === 'history' ? 'active' : ''}" data-sv="history">History</button>
          </div>

          <div id="ai-left-gen">
            <div class="ctrl-group">
              <div class="ctrl-label"><span>Category (14 UCEED Topics)</span></div>
              <select id="ai-cat" class="select-input">
                ${AI_CATEGORIES.map((c) => `<option value="${c.id}">${c.label}${c.verifiable ? ' ✓' : ''}</option>`).join('')}
              </select>
            </div>
            <div class="ctrl-group" style="margin-top:8px">
              <div class="ctrl-label"><span>Difficulty</span></div>
              <div class="seg-row" id="ai-diff">
                <button class="seg-btn" data-d="easy">Easy</button>
                <button class="seg-btn active" data-d="medium">Medium</button>
                <button class="seg-btn" data-d="hard">Hard</button>
              </div>
            </div>
            <div class="ctrl-group" style="margin-top:8px">
              <div class="ctrl-label"><span>Question Format</span></div>
              <select id="ai-fmt" class="select-input">
                <option value="mcq">Multiple Choice (MCQ)</option>
                <option value="visual">Visual Identification</option>
                <option value="interactive3d">Interactive 3D Question</option>
                <option value="logical">Logical Spatial Reasoning</option>
                <option value="stepbystep">Step-by-Step Problem</option>
              </select>
            </div>
            <div class="ctrl-group" style="margin-top:8px">
              <div class="ctrl-label"><span>Count</span></div>
              <div class="seg-row" id="ai-cnt">
                <button class="seg-btn" data-n="1">1</button>
                <button class="seg-btn active" data-n="5">5</button>
                <button class="seg-btn" data-n="10">10</button>
              </div>
            </div>
            <button class="primary-btn" id="ai-gen-btn" style="width:100%;margin-top:10px">Generate Questions</button>
            <button class="outline-btn small" id="ai-similar-btn" style="width:100%;margin-top:6px">Generate Similar Question</button>
            <div class="mini-hint" id="ai-gen-note" style="margin-top:8px">
              Uses the server-side AI provider when configured; otherwise creates mathematically verified original questions with ShapeLab's local geometry engine.
            </div>
          </div>

          <div id="ai-left-setup" class="ai-setup-note" style="margin-top:auto">
            <strong>Need live AI?</strong><br/>
            Copy <code>.env.example</code> → <code>.env</code>, add <code>GEMINI_API_KEY</code> (or OpenAI / Anthropic), and run <code>node server/index.mjs</code>.
          </div>
        </aside>

        <!-- MAIN AREA: Question Display, Interactive 3D Workspace & Answers -->
        <main class="ai-main" id="ai-main-pane">
          <div id="ai-view-generate">
            <div class="ai-q-header">
              <div class="ctrl-row">
                <span class="dir-label-pill" id="ai-q-badge">Question 1 / 5</span>
                <span class="dir-label-pill" id="ai-v-badge" style="background:var(--success-soft);color:var(--success)">Local Verified</span>
                <span class="mini-hint" id="ai-q-origin" style="margin:0">Practice Question (not official UCEED)</span>
              </div>
              <div class="ctrl-row">
                <button class="outline-btn small" id="ai-prev">← Prev</button>
                <button class="outline-btn small" id="ai-next">Next →</button>
              </div>
            </div>

            <div class="ai-q-text" id="ai-q-text">Click Generate Questions to start!</div>

            <div class="canvas-card">
              <div class="canvas-card-head">
                <strong id="ai-vp-title">Interactive 3D Question Scene</strong>
                <div class="ctrl-row">
                  <button class="soft-btn" id="ai-vis-sol">▶ Visual Solution</button>
                  <button class="soft-btn" id="ai-send-pg">Send to Playground</button>
                </div>
              </div>
              <div style="position:relative">
                <div class="canvas-box" id="ai-3d" style="height:310px"></div>
                <div class="av-orient-hud" id="ai-sol-hud" style="display:none"></div>
              </div>
            </div>

            <div class="ai-opts-grid" id="ai-opts"></div>
            <div class="feedback-banner info" id="ai-feedback" style="margin-top:4px">Select an answer above, or ask the AI Tutor on the right for a progressive hint.</div>
          </div>

          <div id="ai-view-upload" style="display:none">
            <h2 style="font-size:17px;margin-bottom:4px">Upload &amp; Understand a Question Diagram</h2>
            <p class="mini-hint" style="margin-bottom:10px">Upload a PNG, JPEG, or WebP screenshot/diagram (max 5 MB). Server-side AI extracts text, detects objects &amp; flags ambiguities honestly.</p>
            <input type="file" id="ai-img-input" accept="image/png,image/jpeg,image/webp" class="file-input" />
            <div class="lab-dual" style="margin-top:12px">
              <div class="canvas-card">
                <div class="canvas-card-head"><strong>Original Uploaded Image</strong></div>
                <div id="ai-img-preview" style="padding:12px;min-height:200px;display:flex;align-items:center;justify-content:center;color:var(--text-muted)">No image uploaded yet.</div>
              </div>
              <div class="controls-card">
                <div class="ctrl-label"><span>Extraction &amp; Ambiguity Analysis</span></div>
                <div id="ai-img-result" class="feedback-banner info">Upload a diagram and click Analyse to extract geometry. Never invents unreadable measurements!</div>
                <button class="primary-btn small" id="ai-img-analyse" disabled>Analyse Image with AI</button>
                <button class="soft-btn" id="ai-img-build" style="display:none">Reconstruct in 3D Scene</button>
              </div>
            </div>
          </div>

          <div id="ai-view-history" style="display:none"></div>
        </main>

        <!-- RIGHT PANEL: AI Tutor, Progressive Hints & Validation Info -->
        <aside class="ai-panel ai-right">
          <div class="panel-title" style="margin:0">AI Tutor &amp; Hints</div>
          <div class="ctrl-row">
            <button class="soft-btn ai-tbtn" data-p="Explain this question simply">Explain</button>
            <button class="soft-btn ai-tbtn" id="ai-hint-next">Next Hint</button>
            <button class="soft-btn ai-tbtn" data-p="Explain the rotation or geometry">Geometry</button>
            <button class="soft-btn ai-tbtn" data-p="Give me an easier explanation">Easier</button>
          </div>
          <div id="ai-hints-box" style="display:flex;flex-direction:column;gap:6px"></div>
          <div class="ai-chat-log" id="ai-chat-log">
            <div class="ai-msg bot">Ask me for a hint, explanation, or why an option is wrong — I see the current 3D scene!</div>
          </div>
          <div class="ctrl-row" style="margin-top:6px">
            <input type="text" id="ai-chat-in" class="select-input" placeholder="Ask tutor..." style="flex:1;padding:6px 8px" />
            <button class="primary-btn small" id="ai-chat-send">Ask</button>
          </div>
          <div class="panel-title" style="margin:10px 0 4px">Validation Diagnostics</div>
          <div class="info-list" id="ai-val-info"></div>
        </aside>
      </div>
    `;

    // Sub-view switcher
    this.stage.querySelectorAll('#ai-subnav .soft-btn').forEach((b) => b.addEventListener('click', () => {
      this.subView = b.dataset.sv;
      this.stage.querySelectorAll('#ai-subnav .soft-btn').forEach((x) => x.classList.toggle('active', x === b));
      document.getElementById('ai-view-generate').style.display = this.subView === 'generate' ? 'flex' : 'none';
      document.getElementById('ai-view-upload').style.display = this.subView === 'upload' ? 'block' : 'none';
      document.getElementById('ai-view-history').style.display = this.subView === 'history' ? 'block' : 'none';
      if (this.subView === 'history') this._renderHistoryView();
    }));

    // Difficulty & Count selectors
    this.stage.querySelectorAll('#ai-diff .seg-btn').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('#ai-diff .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    }));
    this.stage.querySelectorAll('#ai-cnt .seg-btn').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('#ai-cnt .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    }));

    document.getElementById('ai-gen-btn').addEventListener('click', () => {
      const category = document.getElementById('ai-cat').value;
      const difficulty = document.querySelector('#ai-diff .seg-btn.active')?.dataset.d || 'medium';
      const format = document.getElementById('ai-fmt').value;
      const count = parseInt(document.querySelector('#ai-cnt .seg-btn.active')?.dataset.n || '5', 10);
      this._generateQuestions({ category, difficulty, count, format });
    });
    document.getElementById('ai-similar-btn').addEventListener('click', () => {
      const q = this.questions[this.qIndex];
      if (!q) return;
      this._generateQuestions({ category: q.category, difficulty: q.difficulty, count: 1, format: q.format, bypassCache: true });
    });

    document.getElementById('ai-prev').addEventListener('click', () => {
      if (this.qIndex > 0) { this.qIndex--; this._renderCurrentQuestion(); }
    });
    document.getElementById('ai-next').addEventListener('click', () => {
      if (this.qIndex < this.questions.length - 1) { this.qIndex++; this._renderCurrentQuestion(); }
    });
    document.getElementById('ai-vis-sol').addEventListener('click', () => this._runVisualSolution());
    document.getElementById('ai-send-pg').addEventListener('click', () => this._sendToPlayground());

    // Tutor controls
    document.getElementById('ai-hint-next').addEventListener('click', () => this._revealNextHint());
    this.stage.querySelectorAll('.ai-tbtn[data-p]').forEach((b) => b.addEventListener('click', () => this._askTutor(b.dataset.p)));
    document.getElementById('ai-chat-send').addEventListener('click', () => {
      const inp = document.getElementById('ai-chat-in');
      const txt = inp.value.trim();
      if (!txt) return;
      inp.value = '';
      this._askTutor(txt);
    });

    // Image upload workflow
    let uploaded = null;
    let lastAnalysis = null;
    document.getElementById('ai-img-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        document.getElementById('ai-img-result').className = 'feedback-banner bad';
        document.getElementById('ai-img-result').textContent = 'Unsupported file type. Use PNG, JPEG, or WebP.';
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        document.getElementById('ai-img-result').className = 'feedback-banner bad';
        document.getElementById('ai-img-result').textContent = 'File exceeds 5 MB limit.';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        uploaded = { mimeType: file.type, base64: dataUrl.split(',')[1] || '', name: file.name };
        document.getElementById('ai-img-preview').innerHTML = `<img src="${dataUrl}" alt="Uploaded diagram" style="max-width:100%;max-height:240px;border-radius:8px"/>`;
        document.getElementById('ai-img-analyse').disabled = false;
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('ai-img-analyse').addEventListener('click', async () => {
      if (!uploaded) return;
      const box = document.getElementById('ai-img-result');
      box.className = 'feedback-banner info';
      box.textContent = 'Analysing uploaded diagram on server...';
      try {
        const res = await fetch('/api/ai/analyze-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(uploaded),
        });
        const data = await res.json();
        if (!res.ok) {
          box.className = 'feedback-banner bad';
          box.textContent = data.message || 'Image analysis unavailable. Configure an API key in .env and restart server/index.mjs.';
          return;
        }
        lastAnalysis = data.analysis;
        const amb = (lastAnalysis.ambiguities || []).length ? ` Ambiguities: ${lastAnalysis.ambiguities.join('; ')}` : '';
        box.className = 'feedback-banner good';
        box.innerHTML = `<strong>Extracted (${lastAnalysis.confidence} confidence):</strong> ${lastAnalysis.extractedQuestion || 'No text detected'}<br/><strong>Objects:</strong> ${(lastAnalysis.detectedObjects || []).join(', ') || 'None specified'}${amb}`;
        if (lastAnalysis.scene?.objects?.length) {
          document.getElementById('ai-img-build').style.display = 'inline-flex';
        }
      } catch {
        box.className = 'feedback-banner bad';
        box.textContent = 'Could not reach /api/ai/analyze-image. Start server/index.mjs with a valid multimodal API key.';
      }
    });

    document.getElementById('ai-img-build').addEventListener('click', () => {
      if (!lastAnalysis?.scene) return;
      const q = {
        id: `img_${Date.now()}`,
        category: lastAnalysis.category || 'spatial_orientation',
        difficulty: 'medium',
        format: 'interactive3d',
        source: 'ai-image',
        question: lastAnalysis.extractedQuestion || 'Uploaded diagram reconstructed in 3D.',
        scene: lastAnalysis.scene,
        options: ['Reconstructed scene ready', 'Needs manual adjustment'],
        correctIndex: 0,
        hints: [lastAnalysis.suggestedApproach || 'Inspect the reconstructed 3D objects carefully.'],
        explanation: 'Reconstructed from uploaded diagram via multimodal AI.',
      };
      const val = validateQuestion(q, 'ai');
      this.questions.unshift({ ...val.normalized, validation: val });
      this.qIndex = 0;
      this.stage.querySelector('#ai-subnav [data-sv="generate"]').click();
      this._renderCurrentQuestion();
    });

    // Mount dedicated Three.js mini-viewport reusing ShapeLab's own helper
    this.vp = createMiniViewport(document.getElementById('ai-3d'), { camPos: [4.8, 4.0, 5.2], shadows: true, grid: true, target: [0, 0.8, 0] });
    this.sceneGroup = new THREE.Group();
    this.vp.scene.add(this.sceneGroup);
    this.vp.scene.add(new THREE.AxesHelper(2.2));
  }

  async _generateQuestions({ category, difficulty, count, format, preferLocal = false, bypassCache = false }) {
    const note = document.getElementById('ai-gen-note');
    if (this.providerStatus.configured && !preferLocal) {
      if (note) note.textContent = `Requesting ${count} question(s) from ${this.providerStatus.provider}...`;
      try {
        const res = await fetch('/api/ai/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ category, difficulty, count, format, bypassCache }),
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.questions) && data.questions.length) {
          const validated = data.questions
            .map((raw) => validateQuestion(raw, 'ai'))
            .filter((v) => v.valid)
            .map((v) => ({ ...v.normalized, source: 'ai', validation: v }));
          if (validated.length) {
            this.questions = validated;
            this.qIndex = 0;
            this.answeredMap.clear();
            if (note) note.textContent = `Generated ${validated.length} AI question(s) via ${data.provider}${data.cached ? ' (cached)' : ''}.`;
            this._renderCurrentQuestion();
            return;
          }
        }
      } catch {
        // Fall through honestly to local verified engine
      }
    }

    // Verified Local Procedural Engine (works reliably with zero API keys!)
    this.questions = generateLocalVerifiedQuestions({ category, difficulty, count, format });
    this.qIndex = 0;
    this.answeredMap.clear();
    if (note) {
      note.textContent = this.providerStatus.configured
        ? 'Loaded locally verified fallback questions (AI response failed validation).'
        : 'Generated locally verified original questions (configure .env for live AI generation).';
    }
    this._renderCurrentQuestion();
  }

  _renderCurrentQuestion() {
    if (this.solutionTimer) { clearInterval(this.solutionTimer); this.solutionTimer = null; }
    document.getElementById('ai-sol-hud').style.display = 'none';
    const q = this.questions[this.qIndex];
    if (!q) return;
    this.hintLevel = 0;
    document.getElementById('ai-hints-box').innerHTML = '';

    document.getElementById('ai-q-badge').textContent = `Question ${this.qIndex + 1} / ${this.questions.length} · ${q.difficulty.toUpperCase()}`;
    const vStatus = q.validation?.status || 'ai-review';
    const vBadge = document.getElementById('ai-v-badge');
    vBadge.textContent = vStatus === 'local-verified' ? '✓ Local Verified' : vStatus === 'ai-verified' ? '✓ AI + Math Verified' : '⚠ Needs Review';
    vBadge.style.background = vStatus === 'ai-review' ? 'var(--warning-soft)' : 'var(--success-soft)';
    vBadge.style.color = vStatus === 'ai-review' ? 'var(--warning)' : 'var(--success)';
    document.getElementById('ai-q-origin').textContent = q.source === 'ai' ? 'AI-Generated (not official UCEED)' : 'Local Procedural (not official UCEED)';
    document.getElementById('ai-q-text').textContent = q.question;

    // Build 3D scene reusing ShapeLab's own ObjectManager geometry builder!
    while (this.sceneGroup.children.length > 0) this.sceneGroup.remove(this.sceneGroup.children[0]);
    this.sceneGroup.rotation.set(0, 0, 0);
    this.activeMeshes = [];
    (q.scene?.objects || []).forEach((o) => {
      const built = this.app.objMgr._buildGeometryForType(o.type, 1.0);
      const mat = new THREE.MeshStandardMaterial({ color: o.color || '#6366F1', roughness: 0.42 });
      const mesh = new THREE.Mesh(built.geometry, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.set(...(o.position || [0, 0.5, 0]));
      mesh.rotation.set((o.rotation?.[0] || 0) * DEG, (o.rotation?.[1] || 0) * DEG, (o.rotation?.[2] || 0) * DEG);
      mesh.scale.set(...(o.scale || [1, 1, 1]));
      addEdgeLines(mesh, 0x1E293B, 22);
      mesh.userData.basePos = mesh.position.clone();
      this.sceneGroup.add(mesh);
      this.activeMeshes.push(mesh);
    });

    // Camera view
    const cv = q.scene?.camera?.view || 'isometric';
    if (cv === 'top') this.vp.camera.position.set(0, 7.6, 0.01);
    else if (cv === 'front') this.vp.camera.position.set(0, 1.4, 6.8);
    else if (cv === 'perspective') this.vp.camera.position.set(0.8, 1.8, 6.2);
    else this.vp.camera.position.set(4.8, 4.0, 5.2);
    this.vp.controls.target.set(0, 0.8, 0);
    this.vp.controls.update();

    // Options
    const prevChoice = this.answeredMap.get(q.id);
    const optsEl = document.getElementById('ai-opts');
    optsEl.innerHTML = q.options.map((opt, idx) => {
      let cls = 'opt-text-btn';
      if (prevChoice !== undefined) {
        if (idx === q.correctIndex) cls += ' correct';
        else if (idx === prevChoice) cls += ' wrong';
      }
      return `<button class="${cls}" data-i="${idx}"><strong>${String.fromCharCode(65 + idx)}.</strong> ${opt}</button>`;
    }).join('');
    optsEl.querySelectorAll('button').forEach((btn) => btn.addEventListener('click', () => {
      const choice = parseInt(btn.dataset.i, 10);
      this._submitAnswer(q, choice);
    }));

    const fb = document.getElementById('ai-feedback');
    if (prevChoice !== undefined) {
      const ok = prevChoice === q.correctIndex;
      fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
      fb.textContent = `${ok ? 'Correct!' : 'Incorrect.'} ${q.explanation}`;
    } else {
      fb.className = 'feedback-banner info';
      fb.textContent = 'Orbit the 3D scene freely, select an option, or use Visual Solution / AI Tutor.';
    }

    // Validation diagnostics (never spoil answer before submission!)
    const m = q.validation?.computedMeta || {};
    const isAnswered = prevChoice !== undefined;
    document.getElementById('ai-val-info').innerHTML = `
      <div class="info-kv"><span>Category</span><strong>${q.category}</strong></div>
      <div class="info-kv"><span>Objects</span><strong>${m.objectCount ?? this.activeMeshes.length}</strong></div>
      <div class="info-kv"><span>Status</span><strong>${vStatus}</strong></div>
      ${isAnswered && m.shadowDirection ? `<div class="info-kv"><span>True Shadow</span><strong>${m.shadowDirection}</strong></div>` : ''}
    `;
  }

  _submitAnswer(q, choice) {
    if (this.answeredMap.has(q.id)) return;
    this.answeredMap.set(q.id, choice);
    const correct = choice === q.correctIndex;

    // Record local practice history
    this.history.attempted++;
    if (correct) this.history.correct++; else this.history.incorrect++;
    const catStats = this.history.byCategory[q.category] || { a: 0, c: 0 };
    catStats.a++; if (correct) catStats.c++;
    this.history.byCategory[q.category] = catStats;
    const diffStats = this.history.byDifficulty[q.difficulty] || { a: 0, c: 0 };
    diffStats.a++; if (correct) diffStats.c++;
    this.history.byDifficulty[q.difficulty] = diffStats;
    if (!correct) this.history.revisions = [{ q: q.question, cat: q.category, ans: q.options[q.correctIndex] }, ...this.history.revisions].slice(0, 15);
    saveHistory(this.history);

    this._renderCurrentQuestion();
  }

  _revealNextHint() {
    const q = this.questions[this.qIndex];
    if (!q) return;
    const hints = q.hints || [];
    if (this.hintLevel >= hints.length) return;
    const box = document.getElementById('ai-hints-box');
    const div = document.createElement('div');
    div.className = 'feedback-banner info';
    div.style.fontSize = '11.5px';
    div.innerHTML = `<strong>Hint ${this.hintLevel + 1}:</strong> ${hints[this.hintLevel]}`;
    box.appendChild(div);
    this.hintLevel++;
  }

  async _askTutor(promptText) {
    const q = this.questions[this.qIndex];
    if (!q) return;
    const log = document.getElementById('ai-chat-log');
    const userDiv = document.createElement('div');
    userDiv.className = 'ai-msg user';
    userDiv.textContent = promptText;
    log.appendChild(userDiv);

    const botDiv = document.createElement('div');
    botDiv.className = 'ai-msg bot';
    botDiv.textContent = 'Thinking...';
    log.appendChild(botDiv);
    log.scrollTop = log.scrollHeight;

    if (this.providerStatus.configured) {
      try {
        const res = await fetch('/api/ai/tutor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: q.question,
            category: q.category,
            difficulty: q.difficulty,
            objectCount: q.scene?.objects?.length || 0,
            options: q.options,
            hintLevel: this.hintLevel,
            answered: this.answeredMap.has(q.id),
            userPrompt: promptText,
          }),
        });
        const data = await res.json();
        if (res.ok && data.reply) {
          botDiv.textContent = data.reply;
          log.scrollTop = log.scrollHeight;
          return;
        }
      } catch {
        // fallback below
      }
    }

    // Concise deterministic Local Tutor guide when live AI isn't configured
    const answered = this.answeredMap.has(q.id);
    if (/hint|clue/i.test(promptText)) {
      const h = q.hints?.[Math.min(this.hintLevel, (q.hints?.length || 1) - 1)] || 'Orbit the 3D view and inspect symmetry.';
      this.hintLevel = Math.min((q.hints?.length || 1), this.hintLevel + 1);
      botDiv.textContent = `[Local Tutor Hint]: ${h}`;
    } else if (answered) {
      botDiv.textContent = `[Local Tutor]: ${q.explanation}`;
    } else {
      botDiv.textContent = `[Local Tutor]: Focus on the geometry: ${q.hints?.[0] || 'Check the 3D axes.'} Use "Visual Solution" to animate it! (Add an API key in .env for open-ended AI chat.)`;
    }
    log.scrollTop = log.scrollHeight;
  }

  _runVisualSolution() {
    const q = this.questions[this.qIndex];
    if (!q || !this.sceneGroup) return;
    if (this.solutionTimer) { clearInterval(this.solutionTimer); this.solutionTimer = null; }
    const hud = document.getElementById('ai-sol-hud');
    hud.style.display = 'block';
    const vs = q.visualSolution || { type: 'sweep_views' };

    if (vs.type === 'block_count') {
      let i = 0;
      this.activeMeshes.forEach((m) => m.material.color.set('#475569'));
      hud.textContent = `Counting blocks: 0 / ${this.activeMeshes.length}`;
      this.solutionTimer = setInterval(() => {
        if (i >= this.activeMeshes.length) {
          clearInterval(this.solutionTimer); this.solutionTimer = null;
          hud.textContent = `Total exact count: ${this.activeMeshes.length} cubes`;
          return;
        }
        this.activeMeshes[i].material.color.set('#10B981');
        i++;
        hud.textContent = `Counting blocks: ${i} / ${this.activeMeshes.length}`;
      }, 240);
    } else if (vs.type === 'rotate') {
      const target = (vs.deg || 90) * DEG;
      let step = 0;
      const steps = 30;
      this.sceneGroup.rotation.set(0, 0, 0);
      this.solutionTimer = setInterval(() => {
        step++;
        this.sceneGroup.rotation[vs.axis || 'y'] = target * (step / steps);
        hud.textContent = `Animating ${vs.axis?.toUpperCase()} rotation: ${Math.round((vs.deg || 90) * (step / steps))}°`;
        if (step >= steps) { clearInterval(this.solutionTimer); this.solutionTimer = null; }
      }, 30);
    } else if (vs.type === 'shadow') {
      const az = (vs.azimuth ?? 45) * DEG;
      this.vp.keyLight.position.set(Math.sin(az) * 10, 8, Math.cos(az) * 10);
      hud.textContent = `Light positioned at azimuth ${vs.azimuth}° → Shadow stretches opposite (${(vs.azimuth + 180) % 360}°)`;
    } else if (vs.type === 'explode') {
      let t = 0;
      this.solutionTimer = setInterval(() => {
        t += 0.08;
        this.activeMeshes.forEach((m) => {
          const dir = m.userData.basePos.clone().sub(new THREE.Vector3(0, 0.9, 0));
          m.position.copy(m.userData.basePos).addScaledVector(dir, Math.min(1, t) * 0.7);
        });
        hud.textContent = `Separating assembly into ${this.activeMeshes.length} individual components`;
        if (t >= 1) { clearInterval(this.solutionTimer); this.solutionTimer = null; }
      }, 35);
    } else if (vs.type === 'cross_section') {
      const rad = (vs.angle || 0) * DEG;
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 3.2),
        new THREE.MeshBasicMaterial({ color: 0x10B981, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
      );
      plane.position.y = vs.offset || 0.9;
      plane.rotation.set(Math.PI / 2 - rad, 0, 0);
      this.sceneGroup.add(plane);
      hud.textContent = `Cutting plane displayed at ${vs.angle || 0}° tilt`;
    } else {
      // Sweep Isometric -> Front -> Top
      const views = [
        { pos: [4.8, 4.0, 5.2], lbl: 'Isometric View' },
        { pos: [0, 1.2, 6.8], lbl: 'Front (+Z) View' },
        { pos: [0, 7.6, 0.01], lbl: 'Top (+Y) Plan View' },
      ];
      let vi = 0;
      hud.textContent = views[0].lbl;
      this.vp.camera.position.set(...views[0].pos);
      this.solutionTimer = setInterval(() => {
        vi++;
        if (vi >= views.length) { clearInterval(this.solutionTimer); this.solutionTimer = null; return; }
        this.vp.camera.position.set(...views[vi].pos);
        this.vp.controls.update();
        hud.textContent = views[vi].lbl;
      }, 950);
    }
  }

  _sendToPlayground() {
    const q = this.questions[this.qIndex];
    if (!q?.scene?.objects?.length) return;
    this.app.objMgr.clearAll(true);
    q.scene.objects.forEach((o) => {
      const obj = this.app.objMgr.createShape(o.type, 1.0, {
        position: o.position || [0, 0.5, 0],
        color: o.color || '#6366F1',
      });
      if (obj) {
        obj.mesh.position.set(...(o.position || [0, 0.5, 0]));
        obj.mesh.rotation.set((o.rotation?.[0] || 0) * DEG, (o.rotation?.[1] || 0) * DEG, (o.rotation?.[2] || 0) * DEG);
        obj.mesh.scale.set(...(o.scale || [1, 1, 1]));
        this.app.objMgr.updateObjectTransform(obj);
      }
    });
    this.app.objMgr.pushHistory();
    this.app.objMgr.onSceneChanged();
    this.app.switchSection('playground');
    this.app.ui.showToast('Question scene loaded into Shape Playground!');
  }

  _renderHistoryView() {
    const h = this.history;
    const acc = h.attempted ? Math.round((h.correct / h.attempted) * 100) : 0;
    const weak = Object.entries(h.byCategory)
      .map(([k, v]) => ({ k, pct: Math.round((v.c / v.a) * 100), a: v.a }))
      .sort((a, b) => a.pct - b.pct);
    const wrap = document.getElementById('ai-view-history');
    wrap.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <h2 style="font-size:17px">My Practice History (Local)</h2>
        <button class="outline-btn small" id="ai-hist-clear">Clear History</button>
      </div>
      <div class="stat-strip" style="margin-bottom:12px">
        <div class="stat-box"><span>Attempted</span><strong>${h.attempted}</strong></div>
        <div class="stat-box"><span>Correct</span><strong style="color:var(--success)">${h.correct}</strong></div>
        <div class="stat-box"><span>Incorrect</span><strong style="color:var(--danger)">${h.incorrect}</strong></div>
        <div class="stat-box"><span>Accuracy</span><strong style="color:var(--accent)">${acc}%</strong></div>
      </div>
      <div class="controls-card">
        <div class="ctrl-label"><span>Category Accuracy &amp; Weak-Topic Recommendations</span></div>
        ${weak.length ? weak.map((w) => `
          <div class="info-kv"><span>${w.k} (${w.a} tried)</span><strong>${w.pct}%</strong></div>
        `).join('') : '<div class="mini-hint">Answer a few questions to see personalized recommendations!</div>'}
        ${weak[0] ? `<button class="primary-btn small" id="ai-weak-go" style="margin-top:8px">Practise Weakest: ${weak[0].k}</button>` : ''}
      </div>
    `;
    document.getElementById('ai-hist-clear').addEventListener('click', () => {
      this.history = { attempted: 0, correct: 0, incorrect: 0, byCategory: {}, byDifficulty: {}, revisions: [] };
      saveHistory(this.history);
      this._renderHistoryView();
    });
    document.getElementById('ai-weak-go')?.addEventListener('click', () => {
      document.getElementById('ai-cat').value = weak[0].k;
      this.stage.querySelector('#ai-subnav [data-sv="generate"]').click();
      this._generateQuestions({ category: weak[0].k, difficulty: 'medium', count: 5, format: 'mcq' });
    });
  }
}
