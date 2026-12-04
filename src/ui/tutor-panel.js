/**
 * Panel interactivo del Tutor Educativo:
 * Permite pegar/escribir cualquier enunciado o elegir un reto guiado,
 * y muestra pasos de cableado y programación con comprobación en vivo.
 */

import { GUIDED_CHALLENGES, analyzeTaskPrompt, analyzeSketchCode } from '../engine/tutor.js';

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export class TutorPanel {
  constructor(rootEl, callbacks = {}) {
    this.root = rootEl;
    this.cb = callbacks; // { onHighlightPins, onStartBlankTask, onCopySnippet }
    this.plan = null;
    this.stepEls = new Map(); // stepId -> { card, badge }
    this._renderShell();
  }

  _renderShell() {
    const optionsHtml = GUIDED_CHALLENGES.map(
      c => `<option value="${c.id}">[${c.level}] ${c.title}</option>`
    ).join('');

    this.root.innerHTML = `
      <div class="tutor-input-box">
        <div class="tutor-row-between">
          <label class="tutor-label" for="tutor-challenge-select">Retos guiados</label>
          <select id="tutor-challenge-select" class="select-mini">
            <option value="">— Elegir reto —</option>
            ${optionsHtml}
          </select>
        </div>
        <textarea
          id="tutor-prompt-input"
          class="tutor-textarea"
          rows="3"
          placeholder="Escribe o pega el enunciado de tu tarea... Ej: 'Haz que un LED rojo en el pin 13 parpadee cada segundo'"
        ></textarea>
        <div class="tutor-actions">
          <button id="btn-tutor-analyze" class="btn-mini btn-primary">🎓 Desde enunciado</button>
          <button id="btn-tutor-from-sketch" class="btn-mini" title="Lee tu sketch.ino actual y genera los pasos para montar su circuito">🔍 Desde mi código</button>
          <button id="btn-tutor-blank" class="btn-mini" title="Limpia el circuito y carga plantilla con TODOs para practicar desde cero">🧹 Mesa limpia</button>
        </div>
      </div>
      <div id="tutor-plan-container" class="tutor-plan-container">
        <div class="tutor-empty">
          <p><strong>¡Bienvenido al Modo Tutor!</strong></p>
          <p>Puedes <strong>escribir un enunciado</strong> arriba, elegir un reto guiado, o pulsar <strong>🔍 Desde mi código</strong> para que analice tu <code>sketch.ino</code> y te guíe paso a paso al montar los cables.</p>
        </div>
      </div>
    `;

    this.challengeSelect = this.root.querySelector('#tutor-challenge-select');
    this.promptInput = this.root.querySelector('#tutor-prompt-input');
    this.btnAnalyze = this.root.querySelector('#btn-tutor-analyze');
    this.btnFromSketch = this.root.querySelector('#btn-tutor-from-sketch');
    this.btnBlank = this.root.querySelector('#btn-tutor-blank');
    this.planContainer = this.root.querySelector('#tutor-plan-container');

    this.challengeSelect.addEventListener('change', () => {
      const ch = GUIDED_CHALLENGES.find(c => c.id === this.challengeSelect.value);
      if (ch) {
        this.promptInput.value = ch.prompt;
        this.loadPrompt(ch.prompt);
      }
    });

    this.btnAnalyze.addEventListener('click', () => {
      const text = this.promptInput.value.trim();
      if (!text) {
        this.promptInput.focus();
        return;
      }
      this.loadPrompt(text);
    });

    this.btnFromSketch.addEventListener('click', () => {
      const code = this.cb.getCurrentCode?.() || '';
      this.loadFromSketch(code);
    });

    this.btnBlank.addEventListener('click', () => {
      if (!this.plan) {
        const text = this.promptInput.value.trim();
        if (text) this.loadPrompt(text);
      }
      this.cb.onStartBlankTask?.(this.plan?.starterCode || null);
    });
  }

  loadPrompt(text) {
    this.plan = analyzeTaskPrompt(text);
    this._renderPlan();
    this.cb.onPlanChanged?.();
  }

  loadFromSketch(code) {
    this.plan = analyzeSketchCode(code);
    this._renderPlan();
    this.cb.onPlanChanged?.();
  }

  _renderPlan() {
    this.stepEls.clear();
    if (!this.plan) return;

    const conceptsHtml = this.plan.concepts
      .map(c => `<span class="tutor-chip">${escapeHtml(c)}</span>`)
      .join('');

    this.planContainer.innerHTML = `
      <div class="tutor-progress-card">
        <div class="tutor-row-between">
          <span class="tutor-progress-title">Progreso de la tarea</span>
          <strong id="tutor-progress-count">0 / 0</strong>
        </div>
        <div class="tutor-progress-bar">
          <div id="tutor-progress-fill" class="tutor-progress-fill" style="width:0%"></div>
        </div>
        <div id="tutor-complete-banner" class="tutor-complete-banner hidden">
          🎉 ¡Tarea completada! Tu circuito y tu programa cumplen todos los pasos.
        </div>
        <div class="tutor-chips">${conceptsHtml}</div>
      </div>

      <div class="tutor-section-title">🔌 Fase 1: Circuito y Cables</div>
      <div id="tutor-wiring-list" class="tutor-steps-list"></div>

      <div class="tutor-section-title">💻 Fase 2: Programación en Arduino</div>
      <div id="tutor-code-list" class="tutor-steps-list"></div>
    `;

    this.progressCountEl = this.planContainer.querySelector('#tutor-progress-count');
    this.progressFillEl = this.planContainer.querySelector('#tutor-progress-fill');
    this.completeBannerEl = this.planContainer.querySelector('#tutor-complete-banner');

    const wiringList = this.planContainer.querySelector('#tutor-wiring-list');
    for (const step of this.plan.wiringSteps) {
      wiringList.appendChild(this._createStepCard(step, 'wiring'));
    }

    const codeList = this.planContainer.querySelector('#tutor-code-list');
    for (const step of this.plan.codeSteps) {
      codeList.appendChild(this._createStepCard(step, 'code'));
    }
  }

  _createStepCard(step, kind) {
    const card = document.createElement('div');
    card.className = 'tutor-step-card';

    const hasHighlight = kind === 'wiring' && step.highlightPins && step.highlightPins.length > 0;
    const hasWhy = Boolean(step.why);
    const hasSnippet = Boolean(step.snippet);

    card.innerHTML = `
      <div class="tutor-step-head">
        <span class="tutor-step-badge">⬜</span>
        <span class="tutor-step-title">${escapeHtml(step.title)}</span>
      </div>
      <p class="tutor-step-desc">${escapeHtml(step.explanation)}</p>
      <div class="tutor-step-tools">
        ${hasHighlight ? '<button class="btn-mini btn-beacon">🎯 Señalar pines</button>' : ''}
        ${hasWhy ? '<button class="btn-mini btn-toggle-why">❓ ¿Por qué?</button>' : ''}
        ${step.hint ? '<button class="btn-mini btn-toggle-hint">💡 Pista</button>' : ''}
        ${hasSnippet ? '<button class="btn-mini btn-toggle-code">👁 Ver código</button>' : ''}
      </div>
      ${hasWhy ? `<div class="tutor-collapsible tutor-why hidden"><strong>¿Por qué?</strong> ${escapeHtml(step.why)}</div>` : ''}
      ${step.hint ? `<div class="tutor-collapsible tutor-hint hidden"><strong>Pista:</strong> ${escapeHtml(step.hint)}</div>` : ''}
      ${hasSnippet ? `
        <div class="tutor-collapsible tutor-snippet hidden">
          <pre><code>${escapeHtml(step.snippet)}</code></pre>
          <button class="btn-mini btn-copy-snippet">📋 Copiar fragmento</button>
        </div>
      ` : ''}
    `;

    card.querySelector('.btn-beacon')?.addEventListener('click', () => {
      this.cb.onHighlightPins?.(step.highlightPins);
    });
    card.querySelector('.btn-toggle-why')?.addEventListener('click', () => {
      card.querySelector('.tutor-why')?.classList.toggle('hidden');
    });
    card.querySelector('.btn-toggle-hint')?.addEventListener('click', () => {
      card.querySelector('.tutor-hint')?.classList.toggle('hidden');
    });
    card.querySelector('.btn-toggle-code')?.addEventListener('click', () => {
      card.querySelector('.tutor-snippet')?.classList.toggle('hidden');
    });
    card.querySelector('.btn-copy-snippet')?.addEventListener('click', (e) => {
      navigator.clipboard?.writeText(step.snippet).catch(() => {});
      const btn = e.currentTarget;
      btn.textContent = '✅ Copiado';
      setTimeout(() => { btn.textContent = '📋 Copiar fragmento'; }, 1200);
    });

    this.stepEls.set(step.id, {
      card,
      badge: card.querySelector('.tutor-step-badge'),
    });
    return card;
  }

  /**
   * Evalúa el avance del alumno en tiempo real con el estado actual del circuito y código.
   */
  evaluateProgress(circuit, solution, code, hw, running) {
    if (!this.plan) return;
    let done = 0;
    const total = this.plan.wiringSteps.length + this.plan.codeSteps.length;

    for (const step of this.plan.wiringSteps) {
      const ok = Boolean(step.check(circuit, solution));
      if (ok) done++;
      this._setStepStatus(step.id, ok);
    }
    for (const step of this.plan.codeSteps) {
      const ok = Boolean(step.check(code, hw, running, solution));
      if (ok) done++;
      this._setStepStatus(step.id, ok);
    }

    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    if (this.progressCountEl) this.progressCountEl.textContent = `${done} / ${total}`;
    if (this.progressFillEl) this.progressFillEl.style.width = `${pct}%`;
    if (this.completeBannerEl) {
      this.completeBannerEl.classList.toggle('hidden', done < total || total === 0);
    }
  }

  _setStepStatus(id, isDone) {
    const ref = this.stepEls.get(id);
    if (!ref) return;
    ref.card.classList.toggle('done', isDone);
    ref.badge.textContent = isDone ? '✅' : '⬜';
  }
}
