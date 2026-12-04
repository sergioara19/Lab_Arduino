/**
 * Monitor Serie interactivo (salida Serial.print/println y entrada hacia Serial.read()).
 */

export class SerialMonitor {
  constructor(outputEl, formEl, inputEl, clearBtnEl, onSend) {
    this.outputEl = outputEl;
    this.inputEl = inputEl;
    this.onSend = onSend;
    this._buffer = '';

    clearBtnEl.addEventListener('click', () => this.clear());
    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.inputEl.value;
      if (!text) return;
      this.appendInputEcho(text);
      this.onSend?.(text + '\n');
      this.inputEl.value = '';
    });
  }

  print(text) {
    this._buffer += text;
    // Limitar tamaño máximo del historial para mantener rendimiento
    if (this._buffer.length > 16000) {
      this._buffer = this._buffer.slice(-12000);
    }
    this.outputEl.textContent = this._buffer;
    this.outputEl.scrollTop = this.outputEl.scrollHeight;
  }

  appendInputEcho(text) {
    this.print(`> ${text}\n`);
  }

  clear() {
    this._buffer = '';
    this.outputEl.textContent = '';
  }
}
