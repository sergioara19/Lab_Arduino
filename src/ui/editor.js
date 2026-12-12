/**
 * Editor de código Arduino con números de línea, resaltado de sintaxis C++/Arduino
 * y soporte para tabulación.
 */

import { ARDUINO_DOCS } from './code-docs.js';

const KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default',
  'break', 'continue', 'return', 'const', 'unsigned', 'signed', 'static', 'sizeof',
]);

const TYPES = new Set([
  'void', 'int', 'long', 'short', 'byte', 'float', 'double',
  'bool', 'boolean', 'char', 'String', 'Servo', 'NewPing', 'DHT',
  'LiquidCrystal_I2C', 'LiquidCrystal', 'SoftwareSerial', 'uint8_t', 'uint16_t', 'uint32_t',
]);

const BUILTINS = new Set([
  'setup', 'loop', 'pinMode', 'digitalWrite', 'digitalRead',
  'analogRead', 'analogWrite', 'delay', 'delayMicroseconds',
  'millis', 'micros', 'tone', 'noTone', 'map', 'constrain',
  'min', 'max', 'abs', 'random', 'randomSeed', 'Serial', 'Wire',
  'begin', 'print', 'println', 'available', 'read', 'attach', 'write',
  'pulseIn', 'isnan', 'ping_cm', 'ping', 'ping_in',
  'readHumidity', 'readTemperature', 'computeHeatIndex',
  'init', 'backlight', 'noBacklight', 'clear', 'home', 'setCursor',
]);

const CONSTANTS = new Set([
  'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN',
  'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'true', 'false', 'PI', 'DEC', 'HEX', 'BIN',
  'DHT11', 'DHT22',
]);

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightArduino(code) {
  const tokenRe = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|^\s*#\w+.*|\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/gm;
  let result = '';
  let lastIndex = 0;

  for (const m of code.matchAll(tokenRe)) {
    const idx = m.index;
    result += escapeHtml(code.slice(lastIndex, idx));
    const tok = m[0];
    const esc = escapeHtml(tok);

    if (tok.startsWith('//') || tok.startsWith('/*')) {
      result += `<span class="tok-comment">${esc}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      result += `<span class="tok-string">${esc}</span>`;
    } else if (tok.trimStart().startsWith('#')) {
      result += `<span class="tok-preproc">${esc}</span>`;
    } else if (/^\d/.test(tok)) {
      result += `<span class="tok-number">${esc}</span>`;
    } else if (KEYWORDS.has(tok)) {
      result += `<span class="tok-keyword">${esc}</span>`;
    } else if (TYPES.has(tok)) {
      result += `<span class="tok-type">${esc}</span>`;
    } else if (BUILTINS.has(tok)) {
      result += `<span class="tok-builtin">${esc}</span>`;
    } else if (CONSTANTS.has(tok)) {
      result += `<span class="tok-const">${esc}</span>`;
    } else {
      result += esc;
    }
    lastIndex = idx + tok.length;
  }

  result += escapeHtml(code.slice(lastIndex));
  // Asegurar última línea visible para alinear scroll con textarea
  return result + '\n';
}

export class CodeEditor {
  constructor(textareaEl, highlightEl, lineNumbersEl, errorBannerEl, helpBarEl = null) {
    this.textarea = textareaEl;
    this.highlight = highlightEl.querySelector('code') || highlightEl;
    this.highlightPre = highlightEl;
    this.lineNumbers = lineNumbersEl;
    this.errorBanner = errorBannerEl;
    this.helpBar = helpBarEl;
    this._charWidth = null;

    this.textarea.addEventListener('input', () => {
      this.refresh();
      this._updateHelpFromCursor();
    });
    this.textarea.addEventListener('click', () => this._updateHelpFromCursor());
    this.textarea.addEventListener('keyup', () => this._updateHelpFromCursor());
    this.textarea.addEventListener('mousemove', (e) => this._updateHelpFromHover(e));
    this.textarea.addEventListener('scroll', () => {
      this.highlightPre.scrollTop = this.textarea.scrollTop;
      this.highlightPre.scrollLeft = this.textarea.scrollLeft;
      this.lineNumbers.scrollTop = this.textarea.scrollTop;
    });

    this.textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = this.textarea.selectionStart;
        const end = this.textarea.selectionEnd;
        const val = this.textarea.value;
        this.textarea.value = val.slice(0, start) + '  ' + val.slice(end);
        this.textarea.selectionStart = this.textarea.selectionEnd = start + 2;
        this.refresh();
      }
    });
  }

  _measureCharWidth() {
    if (this._charWidth) return this._charWidth;
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font-family:var(--font-mono);font-size:13px;';
    probe.textContent = 'MMMMMMMMMM';
    document.body.appendChild(probe);
    this._charWidth = probe.getBoundingClientRect().width / 10 || 7.8;
    probe.remove();
    return this._charWidth;
  }

  _wordAt(text, pos) {
    if (pos < 0 || pos > text.length) return '';
    let s = pos;
    let e = pos;
    while (s > 0 && /[A-Za-z0-9_]/.test(text[s - 1])) s--;
    while (e < text.length && /[A-Za-z0-9_]/.test(text[e])) e++;
    return text.slice(s, e);
  }

  _updateHelpFromCursor() {
    if (!this.helpBar) return;
    const word = this._wordAt(this.textarea.value, this.textarea.selectionStart);
    if (word && ARDUINO_DOCS[word]) {
      this._renderHelp(ARDUINO_DOCS[word]);
    }
  }

  _updateHelpFromHover(e) {
    if (!this.helpBar) return;
    const rect = this.textarea.getBoundingClientRect();
    const x = e.clientX - rect.left + this.textarea.scrollLeft - 12;
    const y = e.clientY - rect.top + this.textarea.scrollTop - 12;
    if (x < 0 || y < 0) return;
    const lineIdx = Math.floor(y / 20);
    const colIdx = Math.floor(x / this._measureCharWidth());
    const lines = this.textarea.value.split('\n');
    if (lineIdx < 0 || lineIdx >= lines.length) return;
    const word = this._wordAt(lines[lineIdx], colIdx);
    if (word && ARDUINO_DOCS[word]) {
      this._renderHelp(ARDUINO_DOCS[word]);
    }
  }

  _renderHelp(doc) {
    this.helpBar.innerHTML = `
      <div class="help-bar-top">
        <span class="help-bar-lib">${escapeHtml(doc.lib)}</span>
        <span class="help-bar-sig">${escapeHtml(doc.sig)}</span>
      </div>
      <div>${escapeHtml(doc.desc)} <span class="help-bar-ex">${escapeHtml(doc.example)}</span></div>
    `;
  }

  getValue() {
    return this.textarea.value;
  }

  setValue(code) {
    this.textarea.value = code;
    this.clearError();
    this.refresh();
  }

  refresh() {
    const code = this.textarea.value;
    this.highlight.innerHTML = highlightArduino(code);
    const lines = code.split('\n').length;
    let nums = '';
    for (let i = 1; i <= lines; i++) nums += i + '\n';
    this.lineNumbers.textContent = nums;
  }

  showError(message) {
    this.errorBanner.textContent = `⚠ Error: ${message}`;
    this.errorBanner.classList.remove('hidden');
  }

  clearError() {
    this.errorBanner.textContent = '';
    this.errorBanner.classList.add('hidden');
  }
}
