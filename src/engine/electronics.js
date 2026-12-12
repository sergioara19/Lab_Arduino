/**
 * Motor eléctrico del simulador:
 * - Construye nodos conductores (cables, pistas internas de protoboard, pines encajados en protoboard, pulsadores).
 * - Detecta cortocircuitos directos (5V/OUTPUT HIGH conectado directamente a GND/OUTPUT LOW).
 * - Resuelve voltajes por relajación nodal (Gauss-Seidel) con resistencias, potenciómetros, INPUT_PULLUP y LEDs.
 * - Evalúa estados de LEDs (brillo, polaridad inversa, aviso por falta de resistencia), Buzzers y Servos.
 */

import { COMPONENT_CATALOG, LED_COLORS, getPinWorldPos, isBreadboardType, isArduinoType } from './components.js';

export const PIN_MODE = {
  INPUT: 0,
  OUTPUT: 1,
  INPUT_PULLUP: 2,
};

export const ARDUINO_DIGITAL_PINS = [
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13',
  '14', '15', '16', '17', '18', '19', '20', '21',
  'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7',
  'A8', 'A9', 'A10', 'A11', 'A12', 'A13', 'A14', 'A15',
];

export const PWM_PINS = new Set(['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13']);

export function normalizePinName(pin) {
  if (typeof pin === 'string') {
    const up = pin.trim().toUpperCase();
    if (/^A\d{1,2}$/.test(up)) return up;
    if (/^D\d{1,2}$/.test(up)) return up.slice(1);
    return up;
  }
  const n = Number(pin);
  if (n >= 54 && n <= 69) return `A${n - 54}`;
  if (n >= 100 && n <= 115) return `A${n - 100}`;
  return String(n);
}

/**
 * Estado eléctrico del Arduino UNO en ejecución.
 */
export class ArduinoHardwareState {
  constructor() {
    this.reset();
  }

  reset() {
    this.pins = {};
    for (const p of ARDUINO_DIGITAL_PINS) {
      this.pins[p] = {
        mode: PIN_MODE.INPUT,
        outputValue: 0,      // 0..1 (digital LOW=0, HIGH=1, PWM=val/255)
        isPwm: false,
        pwmDuty: 0,          // 0..255
        toneFreq: 0,         // Hz si tone() está activo
        toneEndMs: 0,        // 0 = indefinido
        servoAngle: null,    // 0..180 si un Servo está conectado a este pin
        inputVoltage: 0,     // Calculado por el solver eléctrico
      };
    }
    this.txLedUntil = 0;
    this.rxLedUntil = 0;
    this.powered = false;
    // Sensores y pantallas conectados detectados por el solver eléctrico
    this.sensors = {
      ultrasonicByPins: new Map(), // "trig,echo" -> { powered, distanceCm }
      ultrasonicByEcho: new Map(), // "echo" -> { powered, distanceCm }
      dhtByPin: new Map(),         // "dataPin" -> { powered, temperature, humidity, model }
      bluetoothModules: [],        // [{ id, powered, paired, model, rxArduinoPins, txArduinoPins }]
    };
    this.lcd = {
      lines: ['                ', '                '],
      backlight: true,
      cursorCol: 0,
      cursorRow: 0,
    };
  }
}

class UnionFind {
  constructor() {
    this.parent = new Map();
  }
  find(x) {
    if (!this.parent.has(x)) this.parent.set(x, x);
    let r = x;
    while (this.parent.get(r) !== r) r = this.parent.get(r);
    let cur = x;
    while (cur !== r) {
      const next = this.parent.get(cur);
      this.parent.set(cur, r);
      cur = next;
    }
    return r;
  }
  union(a, b) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

function pinKey(compId, pinId) {
  return `${compId}::${pinId}`;
}

/**
 * Resuelve el estado eléctrico completo del circuito para un instante dado.
 */
export function solveCircuit(circuit, hw, simTimeMs = 0) {
  const uf = new UnionFind();
  const allPinKeys = [];
  const pinToComp = new Map();

  // 1. Registrar pines y pistas internas de protoboard + pulsadores
  const breadboardHolesByPos = new Map(); // "x,y" -> pinKey

  for (const comp of circuit.components) {
    const def = COMPONENT_CATALOG[comp.type];
    const groupLeaders = new Map();

    for (const pin of def.pins) {
      const key = pinKey(comp.id, pin.id);
      allPinKeys.push(key);
      pinToComp.set(key, { comp, pin });
      uf.find(key);

      // Pistas internas de la protoboard
      if (pin.group) {
        const gk = `${comp.id}::${pin.group}`;
        if (groupLeaders.has(gk)) {
          uf.union(groupLeaders.get(gk), key);
        } else {
          groupLeaders.set(gk, key);
        }
      }

      if (isBreadboardType(comp.type)) {
        const pos = getPinWorldPos(comp, pin);
        breadboardHolesByPos.set(`${pos.x},${pos.y}`, key);
      }
    }

    // Conexiones internas del pulsador (1a-1b y 2a-2b siempre conectados; 1-2 al pulsar)
    if (comp.type === 'button') {
      uf.union(pinKey(comp.id, '1a'), pinKey(comp.id, '1b'));
      uf.union(pinKey(comp.id, '2a'), pinKey(comp.id, '2b'));
      if (comp.props.pressed) {
        uf.union(pinKey(comp.id, '1a'), pinKey(comp.id, '2a'));
      }
    }

    // Interruptor deslizante (COM conectado a 1 o 2)
    if (comp.type === 'slide-switch') {
      const target = comp.props.position === 'right' ? '2' : '1';
      uf.union(pinKey(comp.id, 'COM'), pinKey(comp.id, target));
    }

    // Módulo Relé: conecta COM con NO si estuvo activo en el ciclo anterior, o con NC en reposo
    if (comp.type === 'relay') {
      const contact = comp._relayActive ? 'NO' : 'NC';
      uf.union(pinKey(comp.id, 'COM'), pinKey(comp.id, contact));
    }
  }

  // 2. Conexión automática de patillas de componentes que caen sobre agujeros de protoboard
  for (const comp of circuit.components) {
    if (isBreadboardType(comp.type)) continue;
    // Arduino Nano también encaja directamente sobre la protoboard; UNO/Mega/Leonardo no
    if (isArduinoType(comp.type) && comp.type !== 'arduino-nano') continue;
    const def = COMPONENT_CATALOG[comp.type];
    for (const pin of def.pins) {
      const pos = getPinWorldPos(comp, pin);
      const holeKey = breadboardHolesByPos.get(`${pos.x},${pos.y}`);
      if (holeKey) {
        uf.union(pinKey(comp.id, pin.id), holeKey);
      }
    }
  }

  // 3. Conectar todos los cables
  for (const wire of circuit.wires) {
    const k1 = pinKey(wire.from.compId, wire.from.pinId);
    const k2 = pinKey(wire.to.compId, wire.to.pinId);
    if (pinToComp.has(k1) && pinToComp.has(k2)) {
      uf.union(k1, k2);
    }
  }

  // 4. Recopilar fuentes de voltaje fijas y señales digitales/tono/servo por nodo
  const fixedSources = new Map(); // root -> [{ voltage, label }]
  const netTone = new Map();      // root -> freq
  const netServo = new Map();     // root -> angle
  const resistors = [];           // { n1, n2, R }

  const addFixed = (key, voltage, label) => {
    const root = uf.find(key);
    if (!fixedSources.has(root)) fixedSources.set(root, []);
    fixedSources.get(root).push({ voltage, label });
  };

  const arduino = circuit.getArduino();
  const alerts = [];
  const shortCircuitNets = new Set();

  if (arduino && hw.powered) {
    const boardDef = COMPONENT_CATALOG[arduino.type];
    const boardPinIds = new Set(boardDef.pins.map(p => p.id));

    for (const p of boardDef.pins) {
      if (p.role === 'power5v') addFixed(pinKey(arduino.id, p.id), 5.0, '5V');
      else if (p.role === 'power3v3') addFixed(pinKey(arduino.id, p.id), 3.3, '3.3V');
      else if (p.role === 'gnd') addFixed(pinKey(arduino.id, p.id), 0.0, 'GND');
    }

    // Pines digitales/analógicos presentes en esta placa Arduino
    for (const pName of ARDUINO_DIGITAL_PINS) {
      if (!boardPinIds.has(pName)) continue;
      const pState = hw.pins[pName];
      const key = pinKey(arduino.id, pName);
      const root = uf.find(key);

      // Expiración de tone() con duración
      if (pState.toneFreq > 0 && pState.toneEndMs > 0 && simTimeMs >= pState.toneEndMs) {
        pState.toneFreq = 0;
        pState.toneEndMs = 0;
      }

      if (pState.toneFreq > 0) {
        netTone.set(root, pState.toneFreq);
        addFixed(key, 2.5, `D${pName} (tone)`);
      } else if (pState.mode === PIN_MODE.OUTPUT) {
        const v = pState.isPwm ? (5.0 * pState.pwmDuty) / 255 : (pState.outputValue ? 5.0 : 0.0);
        addFixed(key, v, `Pin ${pName}`);
      } else if (pState.mode === PIN_MODE.INPUT_PULLUP) {
        // Resistencia interna pull-up ~30kΩ a 5V
        resistors.push({ n1: root, n2: '__INTERNAL_5V__', R: 30000 });
      }

      if (pState.servoAngle !== null) {
        netServo.set(root, pState.servoAngle);
      }
    }
  }

  // 5. Detectar cortocircuitos en nodos con múltiples fuentes fijas en conflicto
  const nodeVoltage = new Map();
  const isFixedNode = new Set();
  nodeVoltage.set('__INTERNAL_5V__', 5.0);
  isFixedNode.add('__INTERNAL_5V__');

  for (const [root, sources] of fixedSources.entries()) {
    let minV = Infinity;
    let maxV = -Infinity;
    let minLbl = '';
    let maxLbl = '';
    for (const s of sources) {
      if (s.voltage < minV) { minV = s.voltage; minLbl = s.label; }
      if (s.voltage > maxV) { maxV = s.voltage; maxLbl = s.label; }
    }
    if (maxV - minV > 1.5) {
      shortCircuitNets.add(root);
      alerts.push({
        level: 'error',
        message: `¡Cortocircuito detectado! Conexión directa entre ${maxLbl} (${maxV.toFixed(1)}V) y ${minLbl} (${minV.toFixed(1)}V).`,
      });
      nodeVoltage.set(root, 0.0);
    } else {
      nodeVoltage.set(root, (minV + maxV) / 2);
    }
    isFixedNode.add(root);
  }

  // 6. Añadir elementos resistivos (resistencias, potenciómetros y sensores analógicos)
  for (const comp of circuit.components) {
    if (comp.type === 'resistor') {
      const n1 = uf.find(pinKey(comp.id, '1'));
      const n2 = uf.find(pinKey(comp.id, '2'));
      if (n1 !== n2) {
        resistors.push({ n1, n2, R: Math.max(1, Number(comp.props.resistance) || 220) });
      }
    } else if (comp.type === 'potentiometer') {
      const n1 = uf.find(pinKey(comp.id, '1'));
      const nw = uf.find(pinKey(comp.id, '2'));
      const n3 = uf.find(pinKey(comp.id, '3'));
      const totalR = Math.max(100, Number(comp.props.resistance) || 10000);
      const pos = Math.max(0.001, Math.min(0.999, Number(comp.props.value ?? 0.5)));
      resistors.push({ n1, n2: nw, R: totalR * pos });
      resistors.push({ n1: nw, n2: n3, R: totalR * (1 - pos) });
    } else if (comp.type === 'moisture') {
      // Sensor de humedad de suelo: divisor resistivo entre VCC y GND hacia SIG
      const nVcc = uf.find(pinKey(comp.id, 'VCC'));
      const nGnd = uf.find(pinKey(comp.id, 'GND'));
      const nSig = uf.find(pinKey(comp.id, 'SIG'));
      const pct = Math.max(0, Math.min(100, Number(comp.props.moisture ?? 45))) / 100;
      // Si inverted=true (ej. 1023=seco, 0=mojado), mayor humedad -> menor voltaje
      const ratio = comp.props.inverted ? (1 - pct) : pct;
      const clamped = Math.max(0.002, Math.min(0.998, ratio));
      resistors.push({ n1: nVcc, n2: nSig, R: 10000 * (1 - clamped) });
      resistors.push({ n1: nSig, n2: nGnd, R: 10000 * clamped });
    } else if (comp.type === 'ldr') {
      // Fotoresistencia: oscuridad ~100kΩ, luz plena ~500Ω
      const n1 = uf.find(pinKey(comp.id, '1'));
      const n2 = uf.find(pinKey(comp.id, '2'));
      if (n1 !== n2) {
        const light = Math.max(0, Math.min(100, Number(comp.props.light ?? 50)));
        const R = Math.round(500 * Math.pow(200, 1 - light / 100));
        resistors.push({ n1, n2, R });
      }
    } else if (comp.type === 'pir') {
      // Sensor PIR: si detecta movimiento empuja OUT hacia VCC (5V), si no hacia GND (0V)
      const nVcc = uf.find(pinKey(comp.id, 'VCC'));
      const nGnd = uf.find(pinKey(comp.id, 'GND'));
      const nOut = uf.find(pinKey(comp.id, 'OUT'));
      if (comp.props.motion) {
        resistors.push({ n1: nVcc, n2: nOut, R: 100 });
      } else {
        resistors.push({ n1: nGnd, n2: nOut, R: 1000 });
      }
    }
  }

  // Construir adyacencia resistiva
  const adj = new Map();
  const addEdge = (a, b, R) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    const g = 1 / R;
    adj.get(a).push({ to: b, g });
    adj.get(b).push({ to: a, g });
  };
  for (const r of resistors) {
    addEdge(r.n1, r.n2, r.R);
  }

  // 7. Relajación nodal de Gauss-Seidel (calcula divisores de tensión, pull-up/pull-down, etc.)
  const floatNodes = [...adj.keys()].filter(n => !isFixedNode.has(n));
  for (const n of floatNodes) {
    if (!nodeVoltage.has(n)) nodeVoltage.set(n, 0);
  }

  for (let iter = 0; iter < 40; iter++) {
    for (const n of floatNodes) {
      const neighbors = adj.get(n);
      let sumGV = 0;
      let sumG = 0;
      for (const nb of neighbors) {
        if (nodeVoltage.has(nb.to)) {
          sumGV += nb.g * nodeVoltage.get(nb.to);
          sumG += nb.g;
        }
      }
      if (sumG > 0) {
        nodeVoltage.set(n, sumGV / sumG);
      }
    }
  }

  // 8. Calcular resistencia equivalente de Thévenin aproximada hacia una fuente fija para detectar LEDs sin resistencia
  const getMinResistanceToFixed = (startNode) => {
    if (isFixedNode.has(startNode)) return 0;
    // Dijkstra simple sobre el grafo resistivo
    const dist = new Map([[startNode, 0]]);
    const visited = new Set();
    while (true) {
      let best = null;
      let bestD = Infinity;
      for (const [n, d] of dist.entries()) {
        if (!visited.has(n) && d < bestD) { best = n; bestD = d; }
      }
      if (best === null) return Infinity;
      if (isFixedNode.has(best)) return bestD;
      visited.add(best);
      for (const nb of adj.get(best) || []) {
        const nd = bestD + 1 / nb.g;
        if (nd < (dist.get(nb.to) ?? Infinity)) {
          dist.set(nb.to, nd);
        }
      }
    }
  };

  // 9. Evaluar componentes activos (LEDs, LED RGB, Buzzers, Servos, Sensores)
  const componentStates = {};
  let activeBuzzerFreq = 0;

  // Mapa rápido nodo -> pin del Arduino (para sensores digitales DHT / HC-SR04)
  const rootToArduinoPins = new Map();
  if (arduino) {
    const boardPinIds = new Set(COMPONENT_CATALOG[arduino.type].pins.map(p => p.id));
    for (const pName of ARDUINO_DIGITAL_PINS) {
      if (!boardPinIds.has(pName)) continue;
      const r = uf.find(pinKey(arduino.id, pName));
      if (!rootToArduinoPins.has(r)) rootToArduinoPins.set(r, []);
      rootToArduinoPins.get(r).push(pName);
    }
  }
  hw.sensors.ultrasonicByPins.clear();
  hw.sensors.ultrasonicByEcho.clear();
  hw.sensors.dhtByPin.clear();
  hw.sensors.bluetoothModules = [];

  for (const comp of circuit.components) {
    if (comp.type === 'led') {
      const nA = uf.find(pinKey(comp.id, 'A'));
      const nK = uf.find(pinKey(comp.id, 'K'));
      const vA = nodeVoltage.has(nA) ? nodeVoltage.get(nA) : null;
      const vK = nodeVoltage.has(nK) ? nodeVoltage.get(nK) : null;
      const colorInfo = LED_COLORS[comp.props.color] || LED_COLORS.red;

      let brightness = 0;
      let currentMa = 0;
      let warning = null;

      if (hw.powered && vA !== null && vK !== null && nA !== nK) {
        const dv = vA - vK;
        if (dv > colorInfo.vf * 0.55) {
          // Resistencia en serie estimada desde ambos lados del LED
          const rA = getMinResistanceToFixed(nA);
          const rK = getMinResistanceToFixed(nK);
          const rSeries = Math.max(0, (Number.isFinite(rA) ? rA : 0) + (Number.isFinite(rK) ? rK : 0));
          const effR = rSeries + 20; // ~20Ω resistencia interna del pin del ATmega328P
          const vDrop = Math.max(0, dv - colorInfo.vf * 0.85);
          currentMa = (vDrop / effR) * 1000;

          if (rSeries < 60 && dv >= colorInfo.vf) {
            brightness = 1;
            warning = 'Sin resistencia limitadora';
            alerts.push({
              level: 'warning',
              message: `LED (${comp.props?.label?.trim() || comp.id}): conectado sin resistencia limitadora (~${Math.round(currentMa)} mA). Añade una resistencia de 220 Ω en serie.`,
            });
          } else {
            brightness = Math.max(0, Math.min(1, currentMa / 15));
          }
        } else if (dv < -1.0) {
          warning = 'Polaridad inversa (Ánodo/Cátodo al revés)';
        }
      }

      componentStates[comp.id] = { brightness, currentMa, warning, vA, vK };
    } else if (comp.type === 'buzzer') {
      const nP = uf.find(pinKey(comp.id, '+'));
      const nN = uf.find(pinKey(comp.id, '-'));
      const vP = nodeVoltage.get(nP) ?? null;
      const vN = nodeVoltage.get(nN) ?? null;
      let freq = 0;

      if (hw.powered && nP !== nN) {
        const toneP = netTone.get(nP) || 0;
        const toneN = netTone.get(nN) || 0;
        if (toneP > 0 && vN !== null && vN < 1.0) {
          freq = toneP;
        } else if (toneN > 0 && vP !== null && vP < 1.0) {
          freq = toneN;
        } else if (vP !== null && vN !== null && Math.abs(vP - vN) >= 2.5) {
          // Buzzer activo alimentado en DC
          freq = 880;
        }
      }
      if (freq > 0) activeBuzzerFreq = freq;
      componentStates[comp.id] = { freq, active: freq > 0 };
    } else if (comp.type === 'servo') {
      const nGnd = uf.find(pinKey(comp.id, 'GND'));
      const nVcc = uf.find(pinKey(comp.id, 'VCC'));
      const nSig = uf.find(pinKey(comp.id, 'SIG'));
      const vGnd = nodeVoltage.get(nGnd);
      const vVcc = nodeVoltage.get(nVcc);
      const powered = hw.powered && vVcc !== undefined && vGnd !== undefined && (vVcc - vGnd) >= 3.0;
      const angle = powered && netServo.has(nSig) ? netServo.get(nSig) : (comp._lastAngle ?? 90);
      comp._lastAngle = angle;
      componentStates[comp.id] = { powered, angle };
    } else if (comp.type === 'led-rgb') {
      const nR = uf.find(pinKey(comp.id, 'R'));
      const nG = uf.find(pinKey(comp.id, 'G'));
      const nB = uf.find(pinKey(comp.id, 'B'));
      const nCom = uf.find(pinKey(comp.id, 'COM'));
      const vR = nodeVoltage.get(nR);
      const vG = nodeVoltage.get(nG);
      const vB = nodeVoltage.get(nB);
      const vCom = nodeVoltage.get(nCom);
      const isAnode = comp.props.common === 'anode';

      const channelLevel = (vCh) => {
        if (!hw.powered || vCh === undefined || vCom === undefined) return 0;
        const dv = isAnode ? (vCom - vCh) : (vCh - vCom);
        return Math.max(0, Math.min(1, dv / 5.0));
      };
      const r = channelLevel(vR);
      const g = channelLevel(vG);
      const b = channelLevel(vB);
      componentStates[comp.id] = { r, g, b, brightness: Math.max(r, g, b) };
    } else if (comp.type === 'ultrasonic') {
      const nVcc = uf.find(pinKey(comp.id, 'VCC'));
      const nGnd = uf.find(pinKey(comp.id, 'GND'));
      const nTrig = uf.find(pinKey(comp.id, 'TRIG'));
      const nEcho = uf.find(pinKey(comp.id, 'ECHO'));
      const vVcc = nodeVoltage.get(nVcc);
      const vGnd = nodeVoltage.get(nGnd);
      const powered = hw.powered && vVcc !== undefined && vGnd !== undefined && (vVcc - vGnd) >= 3.0;
      const dist = Number(comp.props.distanceCm ?? 25);
      const trigPins = rootToArduinoPins.get(nTrig) || [];
      const echoPins = rootToArduinoPins.get(nEcho) || [];
      for (const tp of trigPins) {
        for (const ep of echoPins) {
          hw.sensors.ultrasonicByPins.set(`${tp},${ep}`, { powered, distanceCm: dist });
        }
      }
      for (const ep of echoPins) {
        hw.sensors.ultrasonicByEcho.set(ep, { powered, distanceCm: dist });
      }
      componentStates[comp.id] = { powered, distanceCm: dist };
    } else if (comp.type === 'dht') {
      const nVcc = uf.find(pinKey(comp.id, 'VCC'));
      const nGnd = uf.find(pinKey(comp.id, 'GND'));
      const nData = uf.find(pinKey(comp.id, 'DATA'));
      const vVcc = nodeVoltage.get(nVcc);
      const vGnd = nodeVoltage.get(nGnd);
      const powered = hw.powered && vVcc !== undefined && vGnd !== undefined && (vVcc - vGnd) >= 3.0;
      const temp = Number(comp.props.temperature ?? 24);
      const hum = Number(comp.props.humidity ?? 55);
      const dataPins = rootToArduinoPins.get(nData) || [];
      for (const dp of dataPins) {
        hw.sensors.dhtByPin.set(dp, { powered, temperature: temp, humidity: hum, model: comp.props.model || 'DHT11' });
      }
      componentStates[comp.id] = { powered, temperature: temp, humidity: hum };
    } else if (comp.type === 'moisture') {
      const nVcc = uf.find(pinKey(comp.id, 'VCC'));
      const nGnd = uf.find(pinKey(comp.id, 'GND'));
      const nSig = uf.find(pinKey(comp.id, 'SIG'));
      const vVcc = nodeVoltage.get(nVcc);
      const vGnd = nodeVoltage.get(nGnd);
      const powered = hw.powered && vVcc !== undefined && vGnd !== undefined && (vVcc - vGnd) >= 3.0;
      const vSig = nodeVoltage.get(nSig) ?? 0;
      componentStates[comp.id] = { powered, moisture: Number(comp.props.moisture ?? 45), vSig };
    } else if (comp.type === 'lcd-i2c') {
      const nVcc = uf.find(pinKey(comp.id, 'VCC'));
      const nGnd = uf.find(pinKey(comp.id, 'GND'));
      const vVcc = nodeVoltage.get(nVcc);
      const vGnd = nodeVoltage.get(nGnd);
      const powered = hw.powered && vVcc !== undefined && vGnd !== undefined && (vVcc - vGnd) >= 3.0;
      componentStates[comp.id] = {
        powered,
        backlight: powered && hw.lcd.backlight,
        lines: powered ? [...hw.lcd.lines] : ['                ', '                '],
      };
    } else if (comp.type === 'relay') {
      const nVcc = uf.find(pinKey(comp.id, 'VCC'));
      const nGnd = uf.find(pinKey(comp.id, 'GND'));
      const nIn  = uf.find(pinKey(comp.id, 'IN'));
      const vVcc = nodeVoltage.get(nVcc);
      const vGnd = nodeVoltage.get(nGnd);
      const vIn  = nodeVoltage.get(nIn);
      const powered = hw.powered && vVcc !== undefined && vGnd !== undefined && (vVcc - vGnd) >= 3.0;
      const isLowTrig = comp.props.trigger === 'low';
      const active = powered && vIn !== undefined && (isLowTrig ? vIn < 1.5 : vIn >= 2.5);
      comp._relayActive = active;
      componentStates[comp.id] = { powered, active };
    } else if (comp.type === 'dc-motor') {
      const nP = uf.find(pinKey(comp.id, '+'));
      const nN = uf.find(pinKey(comp.id, '-'));
      const vP = nodeVoltage.get(nP);
      const vN = nodeVoltage.get(nN);
      const dv = (hw.powered && vP !== undefined && vN !== undefined) ? (vP - vN) : 0;
      const speed = Math.abs(dv) >= 0.8 ? (dv / 5.0) : 0; // -1..+1
      componentStates[comp.id] = { speed, rpm: Math.round(speed * 240) };
    } else if (comp.type === 'pir') {
      const nVcc = uf.find(pinKey(comp.id, 'VCC'));
      const nGnd = uf.find(pinKey(comp.id, 'GND'));
      const vVcc = nodeVoltage.get(nVcc);
      const vGnd = nodeVoltage.get(nGnd);
      const powered = hw.powered && vVcc !== undefined && vGnd !== undefined && (vVcc - vGnd) >= 3.0;
      componentStates[comp.id] = { powered, motion: Boolean(comp.props.motion) };
    } else if (comp.type === 'seven-seg') {
      const nCom = uf.find(pinKey(comp.id, 'COM'));
      const vCom = nodeVoltage.get(nCom);
      const isAnode = comp.props.common === 'anode';
      const segs = {};
      for (const s of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) {
        const vS = nodeVoltage.get(uf.find(pinKey(comp.id, s)));
        if (hw.powered && vS !== undefined && vCom !== undefined) {
          const dv = isAnode ? (vCom - vS) : (vS - vCom);
          segs[s] = dv >= 1.5;
        } else {
          segs[s] = false;
        }
      }
      componentStates[comp.id] = { segs };
    } else if (comp.type === 'bluetooth') {
      const nVcc = uf.find(pinKey(comp.id, 'VCC'));
      const nGnd = uf.find(pinKey(comp.id, 'GND'));
      const nTxd = uf.find(pinKey(comp.id, 'TXD'));
      const nRxd = uf.find(pinKey(comp.id, 'RXD'));
      const vVcc = nodeVoltage.get(nVcc);
      const vGnd = nodeVoltage.get(nGnd);
      const powered = hw.powered && vVcc !== undefined && vGnd !== undefined && (vVcc - vGnd) >= 3.0;
      const paired = powered && comp.props.paired !== false;
      // TXD del módulo va al RX del Arduino; RXD del módulo va al TX del Arduino
      const rxArduinoPins = rootToArduinoPins.get(nTxd) || [];
      const txArduinoPins = rootToArduinoPins.get(nRxd) || [];
      hw.sensors.bluetoothModules.push({
        id: comp.id,
        powered,
        paired,
        model: comp.props.model || 'HC-05',
        rxArduinoPins,
        txArduinoPins,
      });
      componentStates[comp.id] = { powered, paired, rxArduinoPins, txArduinoPins };
    }
  }

  // 10. Actualizar lecturas de voltaje en pines INPUT del Arduino
  if (arduino && hw.powered) {
    const boardPinIds = new Set(COMPONENT_CATALOG[arduino.type].pins.map(p => p.id));
    for (const pName of ARDUINO_DIGITAL_PINS) {
      if (!boardPinIds.has(pName)) continue;
      const pState = hw.pins[pName];
      const root = uf.find(pinKey(arduino.id, pName));
      if (pState.mode !== PIN_MODE.OUTPUT) {
        pState.inputVoltage = nodeVoltage.has(root) ? nodeVoltage.get(root) : 0;
      } else {
        pState.inputVoltage = nodeVoltage.get(root) ?? 0;
      }
    }
  }

  // Marcar cables que pertenecen a un nodo en cortocircuito
  const shortCircuitWires = new Set();
  for (const w of circuit.wires) {
    const root = uf.find(pinKey(w.from.compId, w.from.pinId));
    if (shortCircuitNets.has(root)) shortCircuitWires.add(w.id);
  }

  return {
    nodeVoltage,
    uf,
    pinKey,
    componentStates,
    alerts,
    shortCircuitWires,
    activeBuzzerFreq,
  };
}
