/**
 * Punto de entrada de ArduinoLab Simulator.
 * Conecta el motor (Circuit + Electronics + ArduinoRuntime) con la interfaz (Canvas + Editor + Serial + Inspector).
 */

import {
  COMPONENT_CATALOG,
  LED_COLORS,
  WIRE_COLORS,
  RESISTOR_PRESETS,
  formatResistance,
  isBreadboardType,
  isArduinoType,
} from './engine/components.js';
import { Circuit } from './engine/circuit.js';
import { autoRouteAllWires, autoRouteSingleWire } from './engine/wire-router.js';
import {
  ArduinoHardwareState,
  ARDUINO_DIGITAL_PINS,
  PIN_MODE,
  solveCircuit,
} from './engine/electronics.js';
import { ArduinoRuntime } from './engine/interpreter.js';
import { EXAMPLES } from './engine/examples.js';
import { CircuitCanvas } from './ui/canvas.js';
import { getPaletteIconSVG } from './ui/svg-components.js';
import { CodeEditor } from './ui/editor.js';
import { ARDUINO_DOCS } from './ui/code-docs.js';
import { SerialMonitor } from './ui/serial-monitor.js';
import { BuzzerAudio } from './ui/audio.js';
import { TutorPanel } from './ui/tutor-panel.js';
import { CircuitRecorder } from './ui/recorder.js';

// Estado global de la app
const circuit = new Circuit();
const hw = new ArduinoHardwareState();
const audio = new BuzzerAudio();

// Elementos del DOM
const els = {
  exampleSelect: document.getElementById('example-select'),
  btnNew: document.getElementById('btn-new'),
  btnSave: document.getElementById('btn-save'),
  btnLoad: document.getElementById('btn-load'),
  fileInput: document.getElementById('file-input'),
  btnRun: document.getElementById('btn-run'),
  btnStop: document.getElementById('btn-stop'),
  btnReset: document.getElementById('btn-reset'),
  btnRecord: document.getElementById('btn-record'),
  btnMute: document.getElementById('btn-mute'),
  btnHelp: document.getElementById('btn-help'),
  tutorPanelRoot: document.getElementById('tutor-panel'),
  helpModal: document.getElementById('help-modal'),
  btnCloseHelp: document.getElementById('btn-close-help'),
  btnLibs: document.getElementById('btn-libs'),
  libsModal: document.getElementById('libs-modal'),
  btnCloseLibs: document.getElementById('btn-close-libs'),
  libsList: document.getElementById('libs-list'),
  simClock: document.getElementById('sim-clock'),
  palette: document.getElementById('component-palette'),
  inspectorContent: document.getElementById('inspector-content'),
  btnDeleteSelected: document.getElementById('btn-delete-selected'),
  wireColorPicker: document.getElementById('wire-color-picker'),
  btnCombWires: document.getElementById('btn-comb-wires'),
  btnClearCircuit: document.getElementById('btn-clear-circuit'),
  btnRotate: document.getElementById('btn-rotate'),
  btnZoomIn: document.getElementById('btn-zoom-in'),
  btnZoomOut: document.getElementById('btn-zoom-out'),
  btnZoomFit: document.getElementById('btn-zoom-fit'),
  alertsBar: document.getElementById('alerts-bar'),
  svg: document.getElementById('circuit-svg'),
  tooltip: document.getElementById('pin-tooltip'),
  compileStatus: document.getElementById('compile-status'),
  btnClearSketch: document.getElementById('btn-clear-sketch'),
  pinMonitor: document.getElementById('pin-monitor'),
  resizer: document.getElementById('resizer'),
  codePanel: document.getElementById('code-panel'),
  serialResizer: document.getElementById('serial-resizer'),
  serialPanel: document.getElementById('serial-panel'),
};

const editor = new CodeEditor(
  document.getElementById('code-editor'),
  document.getElementById('code-highlight'),
  document.getElementById('line-numbers'),
  document.getElementById('error-banner'),
  document.getElementById('code-help-bar')
);

let runtime = null;
let uiLoopId = null;

const serialMonitor = new SerialMonitor(
  document.getElementById('serial-output'),
  document.getElementById('serial-form'),
  document.getElementById('serial-input'),
  document.getElementById('btn-serial-clear'),
  (text) => runtime?.pushSerialInput(text)
);

const canvas = new CircuitCanvas(els.svg, els.tooltip, circuit, {
  onSelect: (sel) => updateInspector(sel),
  onCircuitChange: () => refreshElectronics(),
  onLiveInput: () => refreshElectronics(),
});

const tutorPanel = new TutorPanel(els.tutorPanelRoot, {
  onHighlightPins: (pins) => canvas.highlightArduinoPins(pins),
  onStartBlankTask: (starterCode) => {
    createBlankProject(starterCode);
  },
  getCurrentCode: () => editor.getValue(),
  onPlanChanged: () => refreshElectronics(),
});

editor.textarea.addEventListener('input', () => {
  tutorPanel.evaluateProgress(circuit, canvas.lastSolution, editor.getValue(), hw, runtime?.running);
});

const btLogs = new Map(); // compId -> string log

function appendBtLog(compId, text) {
  const prev = btLogs.get(compId) || '';
  const next = (prev + text).slice(-1200);
  btLogs.set(compId, next);
  const logEl = document.getElementById(`bt-log-${compId}`);
  if (logEl) {
    logEl.textContent = next;
    logEl.scrollTop = logEl.scrollHeight;
  }
}

runtime = new ArduinoRuntime(hw, {
  onSerialPrint: (text) => serialMonitor.print(text),
  onBluetoothTx: (compId, text) => appendBtLog(compId, text),
  onStep: () => refreshElectronics(),
  onError: (err) => {
    stopSimulation();
    editor.showError(err.message);
    setStatus('Error', 'error');
  },
});

/* ===========================
 * Simulación y refresco
 * =========================== */

function refreshElectronics() {
  const simMs = runtime.running ? runtime.millis() : 0;
  const sol = solveCircuit(circuit, hw, simMs);
  canvas.updateLiveVisuals(sol, hw, simMs);
  audio.setFrequency(runtime.running ? sol.activeBuzzerFreq : 0);
  renderAlerts(sol.alerts);
  updatePinMonitor();
  tutorPanel.evaluateProgress(circuit, sol, editor.getValue(), hw, runtime.running);
}

function renderAlerts(alerts) {
  if (!alerts || alerts.length === 0) {
    els.alertsBar.classList.add('hidden');
    els.alertsBar.innerHTML = '';
    return;
  }
  const hasError = alerts.some(a => a.level === 'error');
  els.alertsBar.classList.remove('hidden');
  els.alertsBar.classList.toggle('warning-only', !hasError);
  els.alertsBar.innerHTML = alerts
    .slice(0, 3)
    .map(a => `<span class="alert-pill">${a.level === 'error' ? '🔴' : '⚠️'} ${a.message}</span>`)
    .join('');
}

function formatClock(ms) {
  const totalSec = Math.floor(ms / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  const remMs = String(ms % 1000).padStart(3, '0');
  return `${mins}:${secs}.${remMs}`;
}

function setStatus(label, kind) {
  els.compileStatus.textContent = label;
  els.compileStatus.className = `status-pill status-${kind}`;
}

function startSimulation() {
  editor.clearError();
  serialMonitor.clear();
  try {
    runtime.compile(editor.getValue());
  } catch (err) {
    editor.showError(err.message);
    setStatus('Error de sintaxis', 'error');
    return;
  }

  els.btnRun.disabled = true;
  els.btnStop.disabled = false;
  els.btnReset.disabled = false;
  setStatus('Ejecutando', 'running');

  runtime.run(editor.getValue());

  const tickUI = () => {
    if (!runtime.running) return;
    els.simClock.textContent = formatClock(runtime.millis());
    refreshElectronics();
    uiLoopId = requestAnimationFrame(tickUI);
  };
  uiLoopId = requestAnimationFrame(tickUI);
}

function stopSimulation() {
  runtime.stop();
  if (uiLoopId) {
    cancelAnimationFrame(uiLoopId);
    uiLoopId = null;
  }
  hw.reset();
  audio.stop();
  els.btnRun.disabled = false;
  els.btnStop.disabled = true;
  els.btnReset.disabled = true;
  els.simClock.textContent = '00:00.000';
  setStatus('Detenido', 'idle');
  refreshElectronics();
}

/* ===========================
 * Paleta e Inspector
 * =========================== */

function initPalette() {
  const order = [
    'led', 'led-rgb', 'resistor', 'button', 'slide-switch', 'potentiometer',
    'buzzer', 'servo', 'dc-motor', 'relay', 'lcd-i2c', 'seven-seg',
    'ultrasonic', 'dht', 'moisture', 'ldr', 'pir', 'bluetooth', 'breadboard',
  ];
  els.palette.innerHTML = '';
  for (const type of order) {
    const def = COMPONENT_CATALOG[type];
    const btn = document.createElement('button');
    btn.className = 'palette-item';
    btn.title = `Añadir ${def.name} al lienzo`;
    btn.innerHTML = `${getPaletteIconSVG(type)}<span class="palette-item-name">${def.name}</span>`;
    btn.addEventListener('click', () => {
      // Colocar cerca del centro visible
      const rect = els.svg.getBoundingClientRect();
      const pt = canvas.screenToWorld(rect.left + rect.width * 0.52, rect.top + rect.height * 0.42);
      const comp = circuit.addComponent(type, pt.x - def.width / 2, pt.y - def.height / 2);
      canvas.render();
      canvas.select({ kind: 'component', id: comp.id });
      refreshElectronics();
    });
    els.palette.appendChild(btn);
  }
}

function initWireColors() {
  els.wireColorPicker.innerHTML = '';
  WIRE_COLORS.forEach((c) => {
    const sw = document.createElement('button');
    sw.className = `color-swatch${c.hex === canvas.wireColor ? ' active' : ''}`;
    sw.style.backgroundColor = c.hex;
    sw.title = c.name;
    sw.addEventListener('click', () => {
      canvas.wireColor = c.hex;
      els.wireColorPicker.querySelectorAll('.color-swatch').forEach(el => el.classList.remove('active'));
      sw.classList.add('active');
      // Si hay un cable seleccionado, cambiar su color también
      if (canvas.selected?.kind === 'wire') {
        const w = circuit.wires.find(item => item.id === canvas.selected.id);
        if (w) {
          w.color = c.hex;
          canvas.render();
        }
      }
    });
    els.wireColorPicker.appendChild(sw);
  });
}

function updateInspector(sel) {
  const container = els.inspectorContent;
  els.btnDeleteSelected.disabled = true;
  els.btnRotate.disabled = true;

  if (!sel) {
    container.innerHTML = '<p class="muted-text">Haz clic en un componente o cable para editar sus propiedades o ver su estado eléctrico.</p>';
    return;
  }

  if (sel.kind === 'wire') {
    const wire = circuit.wires.find(w => w.id === sel.id);
    if (!wire) return;
    els.btnDeleteSelected.disabled = false;
    container.innerHTML = `
      <div class="prop-stat"><span>Elemento</span><strong>Cable</strong></div>
      <div class="prop-stat"><span>Desde</span><strong>${wire.from.pinId}</strong></div>
      <div class="prop-stat"><span>Hasta</span><strong>${wire.to.pinId}</strong></div>
      <div class="prop-stat"><span>Codos</span><strong>${(wire.points || []).length}</strong></div>
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:2px;">
        <button id="btn-comb-single-wire" class="btn-mini btn-primary">✨ Peinar cable</button>
        <button id="btn-clear-wire-pts" class="btn-mini">Recto</button>
      </div>
      <p class="muted-text">Arrastra los puntos amarillos para guiar el cable. Doble clic en el cable añade un codo; clic derecho en un punto lo borra.</p>
    `;
    container.querySelector('#btn-comb-single-wire')?.addEventListener('click', () => {
      autoRouteSingleWire(circuit, wire);
      canvas.render();
      updateInspector(sel);
    });
    container.querySelector('#btn-clear-wire-pts')?.addEventListener('click', () => {
      wire.points = [];
      canvas.render();
      updateInspector(sel);
    });
    return;
  }

  const comp = circuit.getComponent(sel.id);
  if (!comp) return;
  const def = COMPONENT_CATALOG[comp.type];
  els.btnDeleteSelected.disabled = isArduinoType(comp.type);
  els.btnRotate.disabled = !def.rotatable;

  container.innerHTML = `<div class="prop-stat"><span>${def.name}</span><strong>${comp.props?.label?.trim() || comp.id}</strong></div>`;

  // Campo editable de nombre/etiqueta para cualquier componente
  const nameRow = document.createElement('div');
  nameRow.className = 'prop-row';
  nameRow.innerHTML = `<label>Nombre / Etiqueta</label>`;
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.maxLength = 24;
  nameInput.placeholder = `Ej: ${def.name} 1`;
  nameInput.value = comp.props?.label || '';
  nameInput.addEventListener('input', () => {
    comp.props.label = nameInput.value;
    const headerStrong = container.querySelector('.prop-stat strong');
    if (headerStrong) headerStrong.textContent = comp.props.label.trim() || comp.id;
    canvas.render();
  });
  nameRow.appendChild(nameInput);
  container.appendChild(nameRow);

  if (isArduinoType(comp.type)) {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>Modelo de placa Arduino</label>`;
    const select = document.createElement('select');
    const boardModels = [
      { value: 'arduino-uno',      label: 'Arduino UNO (ATmega328P)' },
      { value: 'arduino-nano',     label: 'Arduino Nano (Compacto · A0–A7)' },
      { value: 'arduino-mega',     label: 'Arduino Mega 2560 (D0–D21 · A0–A15)' },
      { value: 'arduino-leonardo', label: 'Arduino Leonardo (ATmega32U4)' },
    ];
    for (const m of boardModels) {
      const opt = document.createElement('option');
      opt.value = m.value;
      opt.textContent = m.label;
      opt.selected = comp.type === m.value;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      const newType = select.value;
      if (newType === comp.type) return;
      comp.type = newType;
      const validPins = new Set(COMPONENT_CATALOG[newType].pins.map(p => p.id));
      circuit.wires = circuit.wires.filter(w => {
        if (w.from.compId === comp.id && !validPins.has(w.from.pinId)) return false;
        if (w.to.compId === comp.id && !validPins.has(w.to.pinId)) return false;
        return true;
      });
      canvas.render();
      canvas.fitView();
      refreshElectronics();
      updateInspector(sel);
    });
    row.appendChild(select);
    container.appendChild(row);
  } else if (isBreadboardType(comp.type)) {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>Modelo de protoboard</label>`;
    const select = document.createElement('select');
    const bbModels = [
      { value: 'breadboard-mini', label: 'Mini (170 puntos · sin rieles)' },
      { value: 'breadboard',      label: 'Media (400 puntos · estándar)' },
      { value: 'breadboard-full', label: 'Grande (830 puntos · completa)' },
    ];
    for (const m of bbModels) {
      const opt = document.createElement('option');
      opt.value = m.value;
      opt.textContent = m.label;
      opt.selected = comp.type === m.value;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      const newType = select.value;
      if (newType === comp.type) return;
      comp.type = newType;
      // Limpiar cables que apuntaban a pines inexistentes en el nuevo tamaño
      const validPins = new Set(COMPONENT_CATALOG[newType].pins.map(p => p.id));
      circuit.wires = circuit.wires.filter(w => {
        if (w.from.compId === comp.id && !validPins.has(w.from.pinId)) return false;
        if (w.to.compId === comp.id && !validPins.has(w.to.pinId)) return false;
        return true;
      });
      canvas.render();
      canvas.fitView();
      refreshElectronics();
      updateInspector(sel);
    });
    row.appendChild(select);
    container.appendChild(row);
  } else if (comp.type === 'led') {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>Color del LED</label>`;
    const select = document.createElement('select');
    for (const [key, info] of Object.entries(LED_COLORS)) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = info.label;
      opt.selected = comp.props.color === key;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      comp.props.color = select.value;
      canvas.render();
      refreshElectronics();
    });
    row.appendChild(select);
    container.appendChild(row);
  } else if (comp.type === 'resistor') {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>Valor (${formatResistance(comp.props.resistance)})</label>`;
    const select = document.createElement('select');
    for (const preset of RESISTOR_PRESETS) {
      const opt = document.createElement('option');
      opt.value = preset.value;
      opt.textContent = preset.label;
      opt.selected = Number(comp.props.resistance) === preset.value;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      comp.props.resistance = Number(select.value);
      canvas.render();
      refreshElectronics();
      updateInspector(sel);
    });
    row.appendChild(select);
    container.appendChild(row);
  } else if (comp.type === 'potentiometer') {
    const rRow = document.createElement('div');
    rRow.className = 'prop-row';
    rRow.innerHTML = `<label>Resistencia total</label>`;
    const rSelect = document.createElement('select');
    const potPresets = [
      { value: 1000,   label: '1 kΩ' },
      { value: 10000,  label: '10 kΩ (Estándar)' },
      { value: 50000,  label: '50 kΩ' },
      { value: 100000, label: '100 kΩ' },
    ];
    for (const p of potPresets) {
      const opt = document.createElement('option');
      opt.value = p.value;
      opt.textContent = p.label;
      opt.selected = Number(comp.props.resistance || 10000) === p.value;
      rSelect.appendChild(opt);
    }
    rSelect.addEventListener('change', () => {
      comp.props.resistance = Number(rSelect.value);
      refreshElectronics();
    });
    rRow.appendChild(rSelect);
    container.appendChild(rRow);

    const row = document.createElement('div');
    row.className = 'prop-row';
    const pct = Math.round((comp.props.value ?? 0.5) * 100);
    row.innerHTML = `<label>Posición del cursor: <strong id="pot-pct-lbl">${pct}%</strong></label>`;
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = String(pct);
    slider.addEventListener('input', () => {
      comp.props.value = Number(slider.value) / 100;
      row.querySelector('#pot-pct-lbl').textContent = `${slider.value}%`;
      canvas.render();
      refreshElectronics();
    });
    row.appendChild(slider);
    container.appendChild(row);
  } else if (comp.type === 'button') {
    const p = document.createElement('p');
    p.className = 'muted-text';
    p.textContent = 'Haz clic y mantén pulsado el botón central del pulsador en el lienzo para cerrar el circuito.';
    container.appendChild(p);
  } else if (comp.type === 'servo') {
    const st = canvas.lastSolution?.componentStates[comp.id];
    const stat = document.createElement('div');
    stat.className = 'prop-stat';
    stat.innerHTML = `<span>Ángulo actual</span><strong>${Math.round(st?.angle ?? 90)}°</strong>`;
    container.appendChild(stat);
  } else if (comp.type === 'led-rgb') {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>Tipo de LED RGB</label>`;
    const select = document.createElement('select');
    [
      { value: 'cathode', label: 'Cátodo común (− a GND)' },
      { value: 'anode',   label: 'Ánodo común (+ a 5V)' },
    ].forEach(optDef => {
      const opt = document.createElement('option');
      opt.value = optDef.value;
      opt.textContent = optDef.label;
      opt.selected = (comp.props.common || 'cathode') === optDef.value;
      select.appendChild(opt);
    });
    select.addEventListener('change', () => {
      comp.props.common = select.value;
      canvas.render();
      refreshElectronics();
    });
    row.appendChild(select);
    container.appendChild(row);
  } else if (comp.type === 'ultrasonic') {
    const row = document.createElement('div');
    row.className = 'prop-row';
    const dist = Number(comp.props.distanceCm ?? 25);
    row.innerHTML = `<label>Distancia del objeto: <strong id="us-dist-lbl">${dist} cm</strong></label>`;
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '2';
    slider.max = '400';
    slider.value = String(dist);
    slider.addEventListener('input', () => {
      comp.props.distanceCm = Number(slider.value);
      row.querySelector('#us-dist-lbl').textContent = `${slider.value} cm`;
      canvas.render();
      refreshElectronics();
    });
    row.appendChild(slider);
    container.appendChild(row);
  } else if (comp.type === 'dht') {
    const mRow = document.createElement('div');
    mRow.className = 'prop-row';
    mRow.innerHTML = `<label>Modelo</label>`;
    const mSelect = document.createElement('select');
    ['DHT11', 'DHT22'].forEach(m => {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = m;
      opt.selected = (comp.props.model || 'DHT11') === m;
      mSelect.appendChild(opt);
    });
    mSelect.addEventListener('change', () => {
      comp.props.model = mSelect.value;
      canvas.render();
      refreshElectronics();
    });
    mRow.appendChild(mSelect);
    container.appendChild(mRow);

    const tRow = document.createElement('div');
    tRow.className = 'prop-row';
    const temp = Number(comp.props.temperature ?? 24);
    tRow.innerHTML = `<label>Temperatura: <strong id="dht-t-lbl">${temp} °C</strong></label>`;
    const tSlider = document.createElement('input');
    tSlider.type = 'range';
    tSlider.min = '0';
    tSlider.max = '50';
    tSlider.value = String(temp);
    tSlider.addEventListener('input', () => {
      comp.props.temperature = Number(tSlider.value);
      tRow.querySelector('#dht-t-lbl').textContent = `${tSlider.value} °C`;
      canvas.render();
      refreshElectronics();
    });
    tRow.appendChild(tSlider);
    container.appendChild(tRow);

    const hRow = document.createElement('div');
    hRow.className = 'prop-row';
    const hum = Number(comp.props.humidity ?? 55);
    hRow.innerHTML = `<label>Humedad relativa: <strong id="dht-h-lbl">${hum} %</strong></label>`;
    const hSlider = document.createElement('input');
    hSlider.type = 'range';
    hSlider.min = '5';
    hSlider.max = '100';
    hSlider.value = String(hum);
    hSlider.addEventListener('input', () => {
      comp.props.humidity = Number(hSlider.value);
      hRow.querySelector('#dht-h-lbl').textContent = `${hSlider.value} %`;
      canvas.render();
      refreshElectronics();
    });
    hRow.appendChild(hSlider);
    container.appendChild(hRow);
  } else if (comp.type === 'moisture') {
    const modeRow = document.createElement('div');
    modeRow.className = 'prop-row';
    modeRow.innerHTML = `<label>Curva de salida</label>`;
    const modeSel = document.createElement('select');
    [
      { value: 'inverted', label: 'Resistivo (1023 seco → 0 mojado)' },
      { value: 'standard', label: 'Directo (0 seco → 1023 mojado)' },
    ].forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      opt.selected = (comp.props.inverted ? 'inverted' : 'standard') === o.value;
      modeSel.appendChild(opt);
    });
    modeSel.addEventListener('change', () => {
      comp.props.inverted = modeSel.value === 'inverted';
      refreshElectronics();
    });
    modeRow.appendChild(modeSel);
    container.appendChild(modeRow);

    const row = document.createElement('div');
    row.className = 'prop-row';
    const moist = Number(comp.props.moisture ?? 45);
    row.innerHTML = `<label>Humedad del suelo: <strong id="moist-lbl">${moist} %</strong></label>`;
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = String(moist);
    slider.addEventListener('input', () => {
      comp.props.moisture = Number(slider.value);
      row.querySelector('#moist-lbl').textContent = `${slider.value} %`;
      canvas.render();
      refreshElectronics();
    });
    row.appendChild(slider);
    container.appendChild(row);
  } else if (comp.type === 'lcd-i2c') {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>Color de retroiluminación</label>`;
    const sel = document.createElement('select');
    [
      { value: 'green', label: 'Verde clásico' },
      { value: 'blue',  label: 'Azul retroiluminado' },
    ].forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      opt.selected = (comp.props.backlightColor || 'green') === o.value;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', () => {
      comp.props.backlightColor = sel.value;
      canvas.render();
      refreshElectronics();
    });
    row.appendChild(sel);
    container.appendChild(row);
  } else if (comp.type === 'ldr') {
    const row = document.createElement('div');
    row.className = 'prop-row';
    const light = Number(comp.props.light ?? 50);
    row.innerHTML = `<label>Nivel de luz ambiente: <strong id="ldr-lbl">${light}%</strong></label>`;
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = String(light);
    slider.addEventListener('input', () => {
      comp.props.light = Number(slider.value);
      row.querySelector('#ldr-lbl').textContent = `${slider.value}%`;
      canvas.render();
      refreshElectronics();
    });
    row.appendChild(slider);
    container.appendChild(row);
  } else if (comp.type === 'pir') {
    const btn = document.createElement('button');
    btn.className = `btn-mini ${comp.props.motion ? 'btn-primary' : ''}`;
    btn.textContent = comp.props.motion ? '🟢 Movimiento ACTIVO (clic para parar)' : '⚪ Simular movimiento';
    btn.addEventListener('click', () => {
      comp.props.motion = !comp.props.motion;
      canvas.render();
      refreshElectronics();
      updateInspector(sel);
    });
    container.appendChild(btn);
  } else if (comp.type === 'relay') {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>Lógica de activación (IN)</label>`;
    const sel = document.createElement('select');
    [
      { value: 'high', label: 'Activo en HIGH (5V)' },
      { value: 'low',  label: 'Activo en LOW (0V)' },
    ].forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      opt.selected = (comp.props.trigger || 'high') === o.value;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', () => {
      comp.props.trigger = sel.value;
      refreshElectronics();
    });
    row.appendChild(sel);
    container.appendChild(row);
  } else if (comp.type === 'slide-switch') {
    const btn = document.createElement('button');
    btn.className = 'btn-mini';
    btn.textContent = comp.props.position === 'right' ? 'Posición: Derecha (COM↔2) · Cambiar' : 'Posición: Izquierda (COM↔1) · Cambiar';
    btn.addEventListener('click', () => {
      comp.props.position = comp.props.position === 'right' ? 'left' : 'right';
      canvas.render();
      refreshElectronics();
      updateInspector(sel);
    });
    container.appendChild(btn);
  } else if (comp.type === 'seven-seg') {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>Tipo de display</label>`;
    const sel = document.createElement('select');
    [
      { value: 'cathode', label: 'Cátodo común (− a GND)' },
      { value: 'anode',   label: 'Ánodo común (+ a 5V)' },
    ].forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      opt.selected = (comp.props.common || 'cathode') === o.value;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', () => {
      comp.props.common = sel.value;
      refreshElectronics();
    });
    row.appendChild(sel);
    container.appendChild(row);
  } else if (comp.type === 'dc-motor') {
    const st = canvas.lastSolution?.componentStates[comp.id];
    const stat = document.createElement('div');
    stat.className = 'prop-stat';
    stat.innerHTML = `<span>Velocidad</span><strong>${st?.rpm || 0} RPM</strong>`;
    container.appendChild(stat);
  } else if (comp.type === 'bluetooth') {
    const mRow = document.createElement('div');
    mRow.className = 'prop-row';
    mRow.innerHTML = `<label>Modelo Bluetooth</label>`;
    const mSel = document.createElement('select');
    [
      { value: 'HC-05', label: 'HC-05 (Maestro / Esclavo)' },
      { value: 'HC-06', label: 'HC-06 (Esclavo)' },
    ].forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      opt.selected = (comp.props.model || 'HC-05') === o.value;
      mSel.appendChild(opt);
    });
    mSel.addEventListener('change', () => {
      comp.props.model = mSel.value;
      canvas.render();
      refreshElectronics();
    });
    mRow.appendChild(mSel);
    container.appendChild(mRow);

    const pairBtn = document.createElement('button');
    const isPaired = comp.props.paired !== false;
    pairBtn.className = `btn-mini ${isPaired ? 'btn-primary' : ''}`;
    pairBtn.textContent = isPaired ? '📱 Móvil emparejado (clic para desconectar)' : '⚪ Desconectado (clic para emparejar)';
    pairBtn.addEventListener('click', () => {
      comp.props.paired = !isPaired;
      refreshElectronics();
      updateInspector(sel);
    });
    container.appendChild(pairBtn);

    // Botones rápidos de comando móvil
    const quickRow = document.createElement('div');
    quickRow.style.cssText = 'display:flex; gap:4px; flex-wrap:wrap;';
    const sendBtCmd = (cmd) => {
      const ok = runtime.pushBluetoothInput(comp.id, cmd);
      appendBtLog(comp.id, ok ? `📱→ ${cmd}\n` : `⚠ Inicia simulación y conecta VCC/GND/TXD\n`);
    };
    ['1', '0', 'ON', 'OFF'].forEach(cmd => {
      const b = document.createElement('button');
      b.className = 'btn-mini';
      b.textContent = cmd;
      b.title = `Enviar "${cmd}" por Bluetooth`;
      b.addEventListener('click', () => sendBtCmd(cmd));
      quickRow.appendChild(b);
    });
    container.appendChild(quickRow);

    // Entrada de texto libre
    const form = document.createElement('form');
    form.style.cssText = 'display:flex; gap:4px;';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = 'Enviar texto por BT...';
    inp.style.cssText = 'flex:1; min-width:0; background:var(--bg-input); border:1px solid var(--border); color:var(--text); border-radius:4px; padding:3px 6px; font-size:11.5px;';
    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'btn-mini btn-primary';
    sendBtn.textContent = 'Enviar';
    form.appendChild(inp);
    form.appendChild(sendBtn);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!inp.value) return;
      sendBtCmd(inp.value);
      inp.value = '';
    });
    container.appendChild(form);

    // Mini registro de comunicación Bluetooth
    const logBox = document.createElement('pre');
    logBox.id = `bt-log-${comp.id}`;
    logBox.style.cssText = 'background:#0a0d12; border:1px solid var(--border); border-radius:4px; padding:5px 6px; font-family:var(--font-mono); font-size:10.5px; color:#cbd5e1; max-height:68px; overflow-y:auto; white-space:pre-wrap; margin:0;';
    logBox.textContent = btLogs.get(comp.id) || 'Mini Terminal Bluetooth lista...';
    container.appendChild(logBox);
  }
}

/* ===========================
 * Monitor de pines en vivo
 * =========================== */

function updatePinMonitor() {
  if (!document.getElementById('tab-pins').classList.contains('active')) return;
  const modeNames = { [PIN_MODE.INPUT]: 'IN', [PIN_MODE.OUTPUT]: 'OUT', [PIN_MODE.INPUT_PULLUP]: 'IN_PU' };
  const arduino = circuit.getArduino();
  const boardPinIds = arduino ? new Set(COMPONENT_CATALOG[arduino.type].pins.map(p => p.id)) : null;
  const visiblePins = ARDUINO_DIGITAL_PINS.filter(p => !boardPinIds || boardPinIds.has(p));

  els.pinMonitor.innerHTML = visiblePins.map((name) => {
    const p = hw.pins[name];
    const mode = modeNames[p.mode] || 'IN';
    let dotClass = '';
    let valText = 'LOW';
    if (hw.powered) {
      if (p.isPwm) {
        dotClass = p.pwmDuty > 0 ? 'pwm' : '';
        valText = `PWM ${p.pwmDuty}`;
      } else if (p.toneFreq > 0) {
        dotClass = 'pwm';
        valText = `${Math.round(p.toneFreq)}Hz`;
      } else if (p.mode === PIN_MODE.OUTPUT) {
        dotClass = p.outputValue ? 'high' : '';
        valText = p.outputValue ? 'HIGH' : 'LOW';
      } else {
        dotClass = p.inputVoltage >= 2.5 ? 'high' : '';
        valText = name.startsWith('A') ? `${Math.round((p.inputVoltage / 5) * 1023)}` : `${p.inputVoltage.toFixed(1)}V`;
      }
    }
    return `
      <div class="pin-card">
        <span><span class="pin-dot ${dotClass}"></span>${name.startsWith('A') ? name : 'D' + name} <small style="color:#64748b">${mode}</small></span>
        <strong>${valText}</strong>
      </div>
    `;
  }).join('');
}

/* ===========================
 * Ejemplos, Nuevo, Guardar/Abrir
 * =========================== */

function loadExample(exampleId) {
  const ex = EXAMPLES.find(e => e.id === exampleId) || EXAMPLES[0];
  stopSimulation();
  circuit.loadJSON(ex.circuit);
  autoRouteAllWires(circuit);
  editor.setValue(ex.code);
  canvas.select(null);
  canvas.render();
  canvas.fitView();
  refreshElectronics();
}

function initExamples() {
  els.exampleSelect.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = '— Elegir ejemplo —';
  els.exampleSelect.appendChild(placeholder);
  for (const ex of EXAMPLES) {
    const opt = document.createElement('option');
    opt.value = ex.id;
    opt.textContent = ex.name;
    els.exampleSelect.appendChild(opt);
  }
  els.exampleSelect.addEventListener('change', () => {
    if (els.exampleSelect.value) loadExample(els.exampleSelect.value);
  });
}

function createBlankProject(customCode = null) {
  stopSimulation();
  const existingArd = circuit.getArduino();
  const ardType = existingArd ? existingArd.type : 'arduino-uno';
  const existingBB = circuit.components.find(c => isBreadboardType(c.type));
  const bbType = existingBB ? existingBB.type : 'breadboard';

  circuit.clear();
  circuit.addComponent(ardType, 42, 42, {}, 'arduino_1');
  circuit.addComponent(bbType, 42, 266, {}, 'bb_1');
  els.exampleSelect.value = '';
  editor.setValue(customCode || `void setup() {\n  \n}\n\nvoid loop() {\n  \n}\n`);
  canvas.select(null);
  canvas.render();
  canvas.fitView();
  refreshElectronics();
}

function deleteSelected() {
  if (!canvas.selected) return;
  if (canvas.selected.kind === 'component') {
    circuit.removeComponent(canvas.selected.id);
  } else if (canvas.selected.kind === 'wire') {
    circuit.removeWire(canvas.selected.id);
  }
  canvas.select(null);
  canvas.render();
  refreshElectronics();
}

function rotateSelected() {
  if (canvas.selected?.kind !== 'component') return;
  const comp = circuit.getComponent(canvas.selected.id);
  if (!comp || !COMPONENT_CATALOG[comp.type].rotatable) return;
  comp.rotation = ((comp.rotation || 0) + 90) % 360;
  canvas.render();
  refreshElectronics();
}

/* ===========================
 * Eventos globales y Resizer
 * =========================== */

els.btnRun.addEventListener('click', startSimulation);
els.btnStop.addEventListener('click', stopSimulation);
els.btnReset.addEventListener('click', () => {
  stopSimulation();
  startSimulation();
});

els.btnNew.addEventListener('click', createBlankProject);
els.btnClearSketch.addEventListener('click', () => {
  if (runtime.running) stopSimulation();
  editor.setValue(`void setup() {\n  \n}\n\nvoid loop() {\n  \n}\n`);
  switchRightTab('sketch');
  editor.textarea.focus();
  tutorPanel.evaluateProgress(circuit, canvas.lastSolution, editor.getValue(), hw, runtime.running);
});
els.btnDeleteSelected.addEventListener('click', deleteSelected);
els.btnCombWires.addEventListener('click', () => {
  autoRouteAllWires(circuit);
  canvas.render();
  if (canvas.selected?.kind === 'wire') updateInspector(canvas.selected);
});
els.btnClearCircuit.addEventListener('click', () => {
  if (runtime.running) stopSimulation();
  const existingArd = circuit.getArduino();
  const ardType = existingArd ? existingArd.type : 'arduino-uno';
  const existingBB = circuit.components.find(c => isBreadboardType(c.type));
  const bbType = existingBB ? existingBB.type : 'breadboard';
  circuit.clear();
  circuit.addComponent(ardType, 42, 42, {}, 'arduino_1');
  circuit.addComponent(bbType, 42, 266, {}, 'bb_1');
  canvas.select(null);
  canvas.render();
  canvas.fitView();
  refreshElectronics();
});
els.btnRotate.addEventListener('click', rotateSelected);
els.btnZoomIn.addEventListener('click', () => canvas.zoomBy(1.18));
els.btnZoomOut.addEventListener('click', () => canvas.zoomBy(0.85));
els.btnZoomFit.addEventListener('click', () => canvas.fitView());

els.btnMute.addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  els.btnMute.textContent = audio.muted ? '🔇 Silenciado' : '🔊 Sonido';
});

els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));
els.helpModal.addEventListener('click', (e) => {
  if (e.target === els.helpModal) els.helpModal.classList.add('hidden');
});

// Modal de librerías soportadas (con ayuda por método al pasar el ratón + ejemplo completo)
const SUPPORTED_LIBS = [
  {
    header: '#include <Servo.h>',
    name: 'Servo',
    desc: 'Controla servomotores (0°–180°).',
    methods: ['Servo', 'attach', 'write', 'read', 'detach'],
    example: `#include <Servo.h>\nServo miServo;\nvoid setup() {\n  miServo.attach(9);\n}\nvoid loop() {\n  miServo.write(0);  delay(1000);\n  miServo.write(90); delay(1000);\n}`,
  },
  {
    header: '#include <NewPing.h>',
    name: 'NewPing',
    desc: 'Mide distancias con el sensor ultrasónico HC-SR04.',
    methods: ['NewPing', 'ping_cm', 'ping', 'ping_in', 'ping_median'],
    example: `#include <NewPing.h>\nNewPing sonar(9, 10, 400);\nvoid setup() { Serial.begin(9600); }\nvoid loop() {\n  Serial.println(sonar.ping_cm());\n  delay(300);\n}`,
  },
  {
    header: '#include <DHT.h>',
    name: 'DHT (DHT11 / DHT22)',
    desc: 'Lee temperatura, humedad e índice de calor.',
    methods: ['DHT', 'begin', 'readHumidity', 'readTemperature', 'computeHeatIndex', 'isnan'],
    example: `#include <DHT.h>\nDHT dht(2, DHT11);\nvoid setup() { Serial.begin(9600); dht.begin(); }\nvoid loop() {\n  float t = dht.readTemperature();\n  float h = dht.readHumidity();\n  if (!isnan(t)) { Serial.print(t); Serial.print("C "); Serial.println(h); }\n  delay(2000);\n}`,
  },
  {
    header: '#include <LiquidCrystal_I2C.h>',
    name: 'LiquidCrystal_I2C',
    desc: 'Escribe texto en la pantalla LCD 16×2 I2C.',
    methods: ['LiquidCrystal_I2C', 'init', 'backlight', 'clear', 'setCursor', 'print'],
    example: `#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27, 16, 2);\nvoid setup() {\n  lcd.init();\n  lcd.backlight();\n  lcd.setCursor(0, 0);\n  lcd.print("Hola Arduino!");\n}\nvoid loop() {}`,
  },
  {
    header: '#include <Wire.h>',
    name: 'Wire (I2C)',
    desc: 'Bus I2C para comunicar con pantallas y sensores.',
    methods: ['begin'],
    example: `#include <Wire.h>\nvoid setup() { Wire.begin(); }\nvoid loop() {}`,
  },
  {
    header: '#include <SoftwareSerial.h>',
    name: 'SoftwareSerial (Bluetooth)',
    desc: 'Puerto serie virtual para módulos Bluetooth HC-05 / HC-06.',
    methods: ['SoftwareSerial', 'begin', 'available', 'read', 'println'],
    example: `#include <SoftwareSerial.h>\nSoftwareSerial bt(10, 11); // RX=10 (a TXD), TX=11 (a RXD)\nvoid setup() {\n  pinMode(13, OUTPUT);\n  bt.begin(9600);\n}\nvoid loop() {\n  if (bt.available()) {\n    char c = bt.read();\n    if (c == '1') { digitalWrite(13, HIGH); bt.println("LED ON"); }\n    if (c == '0') { digitalWrite(13, LOW);  bt.println("LED OFF"); }\n  }\n}`,
  },
];

function renderLibsModal() {
  els.libsList.innerHTML = '';
  for (const lib of SUPPORTED_LIBS) {
    const card = document.createElement('div');
    card.className = 'tutor-step-card';
    const chipsHtml = lib.methods.map(m => {
      const doc = ARDUINO_DOCS[m];
      const tip = doc ? `${doc.sig} — ${doc.desc}` : m;
      return `<span class="lib-method-chip" title="${tip.replace(/"/g, '&quot;')}">${m}()</span>`;
    }).join(' ');

    card.innerHTML = `
      <div class="tutor-row-between">
        <strong>${lib.name}</strong>
        <div style="display:flex; gap:5px;">
          <button class="btn-mini btn-lib-ex">📖 Ejemplo</button>
          <button class="btn-mini btn-primary btn-lib-inc">+ #include</button>
        </div>
      </div>
      <div class="tutor-step-desc">${lib.desc}</div>
      <div style="display:flex; flex-wrap:wrap; gap:4px;">${chipsHtml}</div>
      <div class="tutor-collapsible tutor-snippet hidden">
        <pre><code>${lib.example.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</code></pre>
        <button class="btn-mini btn-copy-ex">📋 Copiar ejemplo</button>
      </div>
    `;

    card.querySelector('.btn-lib-inc').addEventListener('click', () => {
      const cur = editor.getValue();
      if (!cur.includes(lib.header)) {
        editor.setValue(`${lib.header}\n${cur}`);
      }
      els.libsModal.classList.add('hidden');
      switchRightTab('sketch');
    });
    card.querySelector('.btn-lib-ex').addEventListener('click', () => {
      card.querySelector('.tutor-snippet').classList.toggle('hidden');
    });
    card.querySelector('.btn-copy-ex').addEventListener('click', (e) => {
      navigator.clipboard?.writeText(lib.example).catch(() => {});
      e.currentTarget.textContent = '✅ Copiado';
      setTimeout(() => { e.currentTarget.textContent = '📋 Copiar ejemplo'; }, 1200);
    });
    els.libsList.appendChild(card);
  }
}

renderLibsModal();
els.btnLibs.addEventListener('click', () => els.libsModal.classList.remove('hidden'));
els.btnCloseLibs.addEventListener('click', () => els.libsModal.classList.add('hidden'));
els.libsModal.addEventListener('click', (e) => {
  if (e.target === els.libsModal) els.libsModal.classList.add('hidden');
});

// Guardar como .ino compatible con Arduino IDE (incrusta el circuito en un comentario al final)
const CIRCUIT_MARKER_START = '/* === ARDUINOLAB_CIRCUIT ===';
const CIRCUIT_MARKER_END = '=== END_ARDUINOLAB_CIRCUIT === */';

els.btnSave.addEventListener('click', () => {
  const cleanCode = editor.getValue().trimEnd();
  const circuitData = circuit.toJSON('');
  delete circuitData.code;
  const content = `${cleanCode}\n\n${CIRCUIT_MARKER_START}\n${JSON.stringify(circuitData)}\n${CIRCUIT_MARKER_END}\n`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'proyecto_arduino.ino';
  a.click();
  URL.revokeObjectURL(a.href);
});

els.btnLoad.addEventListener('click', () => els.fileInput.click());
els.fileInput.addEventListener('change', async () => {
  const file = els.fileInput.files?.[0];
  if (!file) return;
  try {
    const raw = await file.text();
    stopSimulation();
    if (file.name.toLowerCase().endsWith('.json')) {
      const data = JSON.parse(raw);
      circuit.loadJSON(data);
      if (typeof data.code === 'string') editor.setValue(data.code);
    } else {
      // Archivo .ino (puede incluir o no circuito incrustado de ArduinoLab)
      const startIdx = raw.indexOf(CIRCUIT_MARKER_START);
      const endIdx = raw.indexOf(CIRCUIT_MARKER_END);
      if (startIdx !== -1 && endIdx > startIdx) {
        const jsonStr = raw.slice(startIdx + CIRCUIT_MARKER_START.length, endIdx).trim();
        const codePart = raw.slice(0, startIdx).trimEnd() + '\n';
        const data = JSON.parse(jsonStr);
        circuit.loadJSON(data);
        editor.setValue(codePart);
      } else {
        // .ino externo de Arduino IDE: carga el código y genera automáticamente la guía paso a paso del circuito en Tutor
        editor.setValue(raw);
        tutorPanel.loadFromSketch(raw);
        switchRightTab('tutor');
      }
    }
    canvas.select(null);
    canvas.render();
    canvas.fitView();
    refreshElectronics();
  } catch (err) {
    alert('No se pudo cargar el archivo: ' + err.message);
  }
  els.fileInput.value = '';
});

// Grabador de vídeo del circuito
const recorder = new CircuitRecorder(els.svg, () => els.simClock.textContent);
els.btnRecord.addEventListener('click', () => {
  if (!recorder.recording) {
    els.btnRecord.classList.add('btn-recording');
    els.btnRecord.textContent = '⏹ 00:00';
    recorder.start(
      (sec) => {
        const mm = String(Math.floor(sec / 60)).padStart(2, '0');
        const ss = String(sec % 60).padStart(2, '0');
        els.btnRecord.textContent = `⏹ ${mm}:${ss}`;
      },
      () => {
        els.btnRecord.classList.remove('btn-recording');
        els.btnRecord.textContent = '⏺ Grabar';
      }
    );
  } else {
    recorder.stop();
  }
});

// Pestañas sketch / tutor / pines
function switchRightTab(tabName) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tabName));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === `tab-${tabName}`));
  if (tabName === 'pins') updatePinMonitor();
  if (tabName === 'tutor') {
    tutorPanel.evaluateProgress(circuit, canvas.lastSolution, editor.getValue(), hw, runtime.running);
  }
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => switchRightTab(tab.dataset.tab));
});

// Atajos de teclado
window.addEventListener('keydown', (e) => {
  const inInput = document.activeElement?.tagName === 'TEXTAREA' || document.activeElement?.tagName === 'INPUT';
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    if (runtime.running) stopSimulation();
    else startSimulation();
    return;
  }
  if (inInput) return;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    deleteSelected();
  } else if (e.key.toLowerCase() === 'r') {
    rotateSelected();
  }
});

// Resizer del panel de código
let resizing = false;
els.resizer.addEventListener('pointerdown', () => {
  resizing = true;
  els.resizer.classList.add('active');
});
window.addEventListener('pointermove', (e) => {
  if (!resizing) return;
  const newWidth = Math.max(300, Math.min(window.innerWidth * 0.62, window.innerWidth - e.clientX));
  els.codePanel.style.width = `${newWidth}px`;
});
window.addEventListener('pointerup', () => {
  resizing = false;
  els.resizer.classList.remove('active');
});

// Resizer horizontal del Monitor Serie
let resizingSerial = false;
let lastSerialHeight = 195;
els.serialResizer.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  resizingSerial = true;
  els.serialResizer.classList.add('active');
});
els.serialResizer.addEventListener('dblclick', () => {
  const cur = els.serialPanel.getBoundingClientRect().height;
  if (cur > 50) {
    lastSerialHeight = cur;
    els.serialPanel.style.height = '36px';
  } else {
    els.serialPanel.style.height = `${Math.max(150, lastSerialHeight)}px`;
  }
});
window.addEventListener('pointermove', (e) => {
  if (!resizingSerial) return;
  const panelRect = els.codePanel.getBoundingClientRect();
  const maxH = Math.max(120, panelRect.height - 140);
  const newH = Math.max(36, Math.min(maxH, panelRect.bottom - e.clientY));
  els.serialPanel.style.height = `${newH}px`;
});
window.addEventListener('pointerup', () => {
  resizingSerial = false;
  els.serialResizer.classList.remove('active');
});

// Inicializar aplicación con circuito y sketch limpios
initPalette();
initWireColors();
initExamples();
createBlankProject();
