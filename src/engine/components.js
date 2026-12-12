/**
 * Catálogo de componentes electrónicos y sus definiciones geométricas y eléctricas.
 * Todas las posiciones de pines están alineadas a la cuadrícula GRID = 14px.
 */

export const GRID = 14;

export const LED_COLORS = {
  red:    { label: 'Rojo',    hex: '#ef4444', glow: '#ff4d4d', vf: 2.0 },
  green:  { label: 'Verde',   hex: '#22c55e', glow: '#4ade80', vf: 2.2 },
  yellow: { label: 'Amarillo',hex: '#eab308', glow: '#fde047', vf: 2.1 },
  blue:   { label: 'Azul',    hex: '#3b82f6', glow: '#60a5fa', vf: 3.0 },
  orange: { label: 'Naranja', hex: '#f97316', glow: '#fb923c', vf: 2.0 },
  white:  { label: 'Blanco',  hex: '#f8fafc', glow: '#ffffff', vf: 3.1 },
};

export const WIRE_COLORS = [
  { name: 'Rojo (5V)',      hex: '#ef4444' },
  { name: 'Negro (GND)',    hex: '#334155' },
  { name: 'Verde',          hex: '#22c55e' },
  { name: 'Azul',           hex: '#3b82f6' },
  { name: 'Amarillo',       hex: '#eab308' },
  { name: 'Naranja',        hex: '#f97316' },
  { name: 'Morado',         hex: '#a855f7' },
  { name: 'Cian',           hex: '#06b6d4' },
];

export const RESISTOR_PRESETS = [
  { value: 100,    label: '100 Ω' },
  { value: 220,    label: '220 Ω (LED)' },
  { value: 330,    label: '330 Ω (LED)' },
  { value: 470,    label: '470 Ω' },
  { value: 1000,   label: '1 kΩ' },
  { value: 4700,   label: '4.7 kΩ' },
  { value: 10000,  label: '10 kΩ (Pull-down)' },
  { value: 100000, label: '100 kΩ' },
];

function buildArduinoUnoPins() {
  const topNames = [
    { id: 'AREF', label: 'AREF', x: 42 },
    { id: 'GND_T', label: 'GND', x: 56, role: 'gnd' },
    { id: '13', label: 'D13 (LED)', x: 70, role: 'digital' },
    { id: '12', label: 'D12', x: 84, role: 'digital' },
    { id: '11', label: 'D11 (~PWM)', x: 98, role: 'pwm' },
    { id: '10', label: 'D10 (~PWM)', x: 112, role: 'pwm' },
    { id: '9',  label: 'D9 (~PWM)', x: 126, role: 'pwm' },
    { id: '8',  label: 'D8', x: 140, role: 'digital' },
    // espacio en 154
    { id: '7',  label: 'D7', x: 168, role: 'digital' },
    { id: '6',  label: 'D6 (~PWM)', x: 182, role: 'pwm' },
    { id: '5',  label: 'D5 (~PWM)', x: 196, role: 'pwm' },
    { id: '4',  label: 'D4', x: 210, role: 'digital' },
    { id: '3',  label: 'D3 (~PWM)', x: 224, role: 'pwm' },
    { id: '2',  label: 'D2', x: 238, role: 'digital' },
    { id: '1',  label: 'D1 (TX)', x: 252, role: 'digital' },
    { id: '0',  label: 'D0 (RX)', x: 266, role: 'digital' },
  ].map(p => ({ ...p, y: 14 }));

  const bottomNames = [
    { id: 'IOREF', label: 'IOREF', x: 70 },
    { id: 'RESET', label: 'RESET', x: 84 },
    { id: '3.3V',  label: '3.3V',  x: 98,  role: 'power3v3' },
    { id: '5V',    label: '5V',    x: 112, role: 'power5v' },
    { id: 'GND1',  label: 'GND',   x: 126, role: 'gnd' },
    { id: 'GND2',  label: 'GND',   x: 140, role: 'gnd' },
    { id: 'VIN',   label: 'VIN',   x: 154 },
    // espacio en 168
    { id: 'A0', label: 'A0', x: 182, role: 'analog' },
    { id: 'A1', label: 'A1', x: 196, role: 'analog' },
    { id: 'A2', label: 'A2', x: 210, role: 'analog' },
    { id: 'A3', label: 'A3', x: 224, role: 'analog' },
    { id: 'A4', label: 'A4 (SDA)', x: 238, role: 'analog' },
    { id: 'A5', label: 'A5 (SCL)', x: 252, role: 'analog' },
  ].map(p => ({ ...p, y: 182 }));

  return [...topNames, ...bottomNames];
}

export function isBreadboardType(type) {
  return type === 'breadboard' || type === 'breadboard-mini' || type === 'breadboard-full';
}

export function isArduinoType(type) {
  return (
    type === 'arduino-uno' ||
    type === 'arduino-nano' ||
    type === 'arduino-mega' ||
    type === 'arduino-leonardo'
  );
}

function buildArduinoNanoPins() {
  // Compacto 15 pines arriba (y=14) y 15 pines abajo (y=70), x = 28..224
  const topDefs = [
    { id: '12', label: 'D12', role: 'digital' },
    { id: '11', label: 'D11 (~PWM)', role: 'pwm' },
    { id: '10', label: 'D10 (~PWM)', role: 'pwm' },
    { id: '9',  label: 'D9 (~PWM)', role: 'pwm' },
    { id: '8',  label: 'D8', role: 'digital' },
    { id: '7',  label: 'D7', role: 'digital' },
    { id: '6',  label: 'D6 (~PWM)', role: 'pwm' },
    { id: '5',  label: 'D5 (~PWM)', role: 'pwm' },
    { id: '4',  label: 'D4', role: 'digital' },
    { id: '3',  label: 'D3 (~PWM)', role: 'pwm' },
    { id: '2',  label: 'D2', role: 'digital' },
    { id: 'GND_T', label: 'GND', role: 'gnd' },
    { id: 'RESET', label: 'RST' },
    { id: '0',  label: 'D0 (RX)', role: 'digital' },
    { id: '1',  label: 'D1 (TX)', role: 'digital' },
  ].map((p, i) => ({ ...p, x: 28 + i * GRID, y: 14 }));

  const botDefs = [
    { id: '13', label: 'D13 (LED)', role: 'digital' },
    { id: '3.3V', label: '3.3V', role: 'power3v3' },
    { id: 'AREF', label: 'AREF' },
    { id: 'A0', label: 'A0', role: 'analog' },
    { id: 'A1', label: 'A1', role: 'analog' },
    { id: 'A2', label: 'A2', role: 'analog' },
    { id: 'A3', label: 'A3', role: 'analog' },
    { id: 'A4', label: 'A4 (SDA)', role: 'analog' },
    { id: 'A5', label: 'A5 (SCL)', role: 'analog' },
    { id: 'A6', label: 'A6', role: 'analog' },
    { id: 'A7', label: 'A7', role: 'analog' },
    { id: '5V', label: '5V', role: 'power5v' },
    { id: 'RESET2', label: 'RST' },
    { id: 'GND1', label: 'GND', role: 'gnd' },
    { id: 'VIN', label: 'VIN' },
  ].map((p, i) => ({ ...p, x: 28 + i * GRID, y: 70 }));

  return [...topDefs, ...botDefs];
}

function buildArduinoMegaPins() {
  // Mega 2560: ancho 406 (29*14), alto 196 (14*14)
  const topLeft = [
    { id: 'AREF', label: 'AREF', x: 42 },
    { id: 'GND_T', label: 'GND', x: 56, role: 'gnd' },
    { id: '13', label: 'D13 (~PWM/LED)', x: 70, role: 'pwm' },
    { id: '12', label: 'D12 (~PWM)', x: 84, role: 'pwm' },
    { id: '11', label: 'D11 (~PWM)', x: 98, role: 'pwm' },
    { id: '10', label: 'D10 (~PWM)', x: 112, role: 'pwm' },
    { id: '9',  label: 'D9 (~PWM)', x: 126, role: 'pwm' },
    { id: '8',  label: 'D8 (~PWM)', x: 140, role: 'pwm' },
    { id: '7',  label: 'D7 (~PWM)', x: 168, role: 'pwm' },
    { id: '6',  label: 'D6 (~PWM)', x: 182, role: 'pwm' },
    { id: '5',  label: 'D5 (~PWM)', x: 196, role: 'pwm' },
    { id: '4',  label: 'D4 (~PWM)', x: 210, role: 'pwm' },
    { id: '3',  label: 'D3 (~PWM)', x: 224, role: 'pwm' },
    { id: '2',  label: 'D2 (~PWM)', x: 238, role: 'pwm' },
    { id: '1',  label: 'D1 (TX0)', x: 252, role: 'digital' },
    { id: '0',  label: 'D0 (RX0)', x: 266, role: 'digital' },
    // Bloque extra comunicación / digital D14..D21
    { id: '14', label: 'D14 (TX3)', x: 294, role: 'digital' },
    { id: '15', label: 'D15 (RX3)', x: 308, role: 'digital' },
    { id: '16', label: 'D16 (TX2)', x: 322, role: 'digital' },
    { id: '17', label: 'D17 (RX2)', x: 336, role: 'digital' },
    { id: '18', label: 'D18 (TX1)', x: 350, role: 'digital' },
    { id: '19', label: 'D19 (RX1)', x: 364, role: 'digital' },
    { id: '20', label: 'D20 (SDA)', x: 378, role: 'digital' },
    { id: '21', label: 'D21 (SCL)', x: 392, role: 'digital' },
  ].map(p => ({ ...p, y: 14 }));

  const bot = [
    { id: 'IOREF', label: 'IOREF', x: 56 },
    { id: 'RESET', label: 'RESET', x: 70 },
    { id: '3.3V',  label: '3.3V',  x: 84,  role: 'power3v3' },
    { id: '5V',    label: '5V',    x: 98,  role: 'power5v' },
    { id: 'GND1',  label: 'GND',   x: 112, role: 'gnd' },
    { id: 'GND2',  label: 'GND',   x: 126, role: 'gnd' },
    { id: 'VIN',   label: 'VIN',   x: 140 },
    // Analógicos A0..A15
    ...Array.from({ length: 16 }, (_, i) => ({
      id: `A${i}`,
      label: `A${i}`,
      x: 168 + i * GRID,
      role: 'analog',
    })),
  ].map(p => ({ ...p, y: 182 }));

  return [...topLeft, ...bot];
}

function buildBreadboardPins(cols = 30, hasRails = true) {
  const pins = [];
  const topStartY = hasRails ? 56 : 28;
  const botStartY = hasRails ? 140 : 112;

  if (hasRails) {
    // Rieles superiores (- en y=14, + en y=28)
    for (let col = 2; col <= cols - 1; col++) {
      const x = 28 + (col - 1) * GRID;
      pins.push({ id: `tn_${col}`, label: `Riel - superior (${col})`, x, y: 14, group: 'rail_top_neg' });
      pins.push({ id: `tp_${col}`, label: `Riel + superior (${col})`, x, y: 28, group: 'rail_top_pos' });
    }
  }

  // Filas a-e (conectadas verticalmente por columna)
  const topRows = ['a', 'b', 'c', 'd', 'e'];
  for (let col = 1; col <= cols; col++) {
    const x = 28 + (col - 1) * GRID;
    topRows.forEach((row, idx) => {
      pins.push({
        id: `${row}${col}`,
        label: `Protoboard ${row.toUpperCase()}${col}`,
        x,
        y: topStartY + idx * GRID,
        group: `top_col_${col}`,
      });
    });
  }

  // Filas f-j (conectadas verticalmente por columna)
  const botRows = ['f', 'g', 'h', 'i', 'j'];
  for (let col = 1; col <= cols; col++) {
    const x = 28 + (col - 1) * GRID;
    botRows.forEach((row, idx) => {
      pins.push({
        id: `${row}${col}`,
        label: `Protoboard ${row.toUpperCase()}${col}`,
        x,
        y: botStartY + idx * GRID,
        group: `bot_col_${col}`,
      });
    });
  }

  if (hasRails) {
    // Rieles inferiores (+ en y=224, - en y=238)
    for (let col = 2; col <= cols - 1; col++) {
      const x = 28 + (col - 1) * GRID;
      pins.push({ id: `bp_${col}`, label: `Riel + inferior (${col})`, x, y: 224, group: 'rail_bot_pos' });
      pins.push({ id: `bn_${col}`, label: `Riel - inferior (${col})`, x, y: 238, group: 'rail_bot_neg' });
    }
  }
  return pins;
}

export const COMPONENT_CATALOG = {
  'arduino-uno': {
    type: 'arduino-uno',
    name: 'Arduino UNO',
    category: 'board',
    width: 294,
    height: 196,
    rotatable: true,
    singleton: true,
    defaultProps: {},
    pins: buildArduinoUnoPins(),
  },
  'arduino-nano': {
    type: 'arduino-nano',
    name: 'Arduino Nano',
    category: 'board',
    width: 252,
    height: 84,
    rotatable: true,
    singleton: true,
    defaultProps: {},
    pins: buildArduinoNanoPins(),
  },
  'arduino-mega': {
    type: 'arduino-mega',
    name: 'Arduino Mega 2560',
    category: 'board',
    width: 406,
    height: 196,
    rotatable: true,
    singleton: true,
    defaultProps: {},
    pins: buildArduinoMegaPins(),
  },
  'arduino-leonardo': {
    type: 'arduino-leonardo',
    name: 'Arduino Leonardo',
    category: 'board',
    width: 294,
    height: 196,
    rotatable: true,
    singleton: true,
    defaultProps: {},
    pins: buildArduinoUnoPins(),
  },
  'breadboard-mini': {
    type: 'breadboard-mini',
    name: 'Protoboard 170',
    category: 'board',
    width: 280,
    height: 196,
    bbCols: 17,
    hasRails: false,
    rotatable: true,
    defaultProps: {},
    pins: buildBreadboardPins(17, false),
  },
  breadboard: {
    type: 'breadboard',
    name: 'Protoboard',
    category: 'board',
    width: 462,
    height: 252,
    bbCols: 30,
    hasRails: true,
    rotatable: true,
    defaultProps: {},
    pins: buildBreadboardPins(30, true),
  },
  'breadboard-full': {
    type: 'breadboard-full',
    name: 'Protoboard 830',
    category: 'board',
    width: 924,
    height: 252,
    bbCols: 63,
    hasRails: true,
    rotatable: true,
    defaultProps: {},
    pins: buildBreadboardPins(63, true),
  },
  led: {
    type: 'led',
    name: 'LED',
    category: 'output',
    width: 42,
    height: 56,
    rotatable: true,
    defaultProps: { color: 'red' },
    pins: [
      { id: 'A', label: 'Ánodo (+)', x: 14, y: 42 },
      { id: 'K', label: 'Cátodo (−)', x: 28, y: 42 },
    ],
  },
  resistor: {
    type: 'resistor',
    name: 'Resistencia',
    category: 'passive',
    width: 56,
    height: 28,
    rotatable: true,
    defaultProps: { resistance: 220 },
    pins: [
      { id: '1', label: 'Terminal 1', x: 0, y: 14 },
      { id: '2', label: 'Terminal 2', x: 56, y: 14 },
    ],
  },
  button: {
    type: 'button',
    name: 'Pulsador',
    category: 'input',
    width: 56,
    height: 42,
    rotatable: true,
    defaultProps: { pressed: false },
    pins: [
      { id: '1a', label: 'Terminal 1A', x: 14, y: 0 },
      { id: '2a', label: 'Terminal 2A', x: 42, y: 0 },
      { id: '1b', label: 'Terminal 1B', x: 14, y: 28 },
      { id: '2b', label: 'Terminal 2B', x: 42, y: 28 },
    ],
  },
  potentiometer: {
    type: 'potentiometer',
    name: 'Potenciómetro',
    category: 'input',
    width: 56,
    height: 70,
    rotatable: true,
    defaultProps: { value: 0.5, resistance: 10000 },
    pins: [
      { id: '1', label: 'Terminal 1 (Izq)', x: 14, y: 56 },
      { id: '2', label: 'Cursor (Wiper)', x: 28, y: 56 },
      { id: '3', label: 'Terminal 2 (Der)', x: 42, y: 56 },
    ],
  },
  buzzer: {
    type: 'buzzer',
    name: 'Buzzer Piezo',
    category: 'output',
    width: 56,
    height: 56,
    rotatable: true,
    defaultProps: {},
    pins: [
      { id: '+', label: 'Positivo (+)', x: 14, y: 56 },
      { id: '-', label: 'Negativo (−)', x: 42, y: 56 },
    ],
  },
  servo: {
    type: 'servo',
    name: 'Servomotor',
    category: 'output',
    width: 84,
    height: 70,
    rotatable: true,
    defaultProps: {},
    pins: [
      { id: 'GND', label: 'GND (Marrón)', x: 14, y: 70 },
      { id: 'VCC', label: 'VCC 5V (Rojo)', x: 28, y: 70 },
      { id: 'SIG', label: 'Señal (Naranja)', x: 42, y: 70 },
    ],
  },
  'led-rgb': {
    type: 'led-rgb',
    name: 'LED RGB',
    category: 'output',
    width: 70,
    height: 56,
    rotatable: true,
    defaultProps: { common: 'cathode' }, // 'cathode' | 'anode'
    pins: [
      { id: 'R',   label: 'Rojo (R)',       x: 14, y: 42 },
      { id: 'COM', label: 'Común (GND/5V)', x: 28, y: 42 },
      { id: 'G',   label: 'Verde (G)',      x: 42, y: 42 },
      { id: 'B',   label: 'Azul (B)',       x: 56, y: 42 },
    ],
  },
  ultrasonic: {
    type: 'ultrasonic',
    name: 'Ultrasónico',
    category: 'sensor',
    width: 84,
    height: 56,
    rotatable: true,
    defaultProps: { distanceCm: 25 },
    pins: [
      { id: 'VCC',  label: 'VCC (5V)', x: 14, y: 56 },
      { id: 'TRIG', label: 'TRIG',     x: 28, y: 56 },
      { id: 'ECHO', label: 'ECHO',     x: 42, y: 56 },
      { id: 'GND',  label: 'GND',      x: 56, y: 56 },
    ],
  },
  dht: {
    type: 'dht',
    name: 'Sensor DHT',
    category: 'sensor',
    width: 56,
    height: 70,
    rotatable: true,
    defaultProps: { model: 'DHT11', temperature: 24, humidity: 55 },
    pins: [
      { id: 'VCC',  label: 'VCC (5V)', x: 14, y: 56 },
      { id: 'DATA', label: 'DATA',     x: 28, y: 56 },
      { id: 'GND',  label: 'GND',      x: 42, y: 56 },
    ],
  },
  moisture: {
    type: 'moisture',
    name: 'Humedad Suelo',
    category: 'sensor',
    width: 56,
    height: 84,
    rotatable: true,
    defaultProps: { moisture: 45, inverted: true }, // 0..100%, inverted: 1023=seco, 0=mojado
    pins: [
      { id: 'VCC', label: 'VCC (5V)',       x: 14, y: 14 },
      { id: 'GND', label: 'GND',            x: 28, y: 14 },
      { id: 'SIG', label: 'Señal (Analóg)', x: 42, y: 14 },
    ],
  },
  'lcd-i2c': {
    type: 'lcd-i2c',
    name: 'LCD 16×2 I2C',
    category: 'output',
    width: 224,
    height: 98,
    rotatable: true,
    defaultProps: { backlightColor: 'green' }, // 'green' | 'blue'
    pins: [
      { id: 'GND', label: 'GND',      x: 14, y: 98 },
      { id: 'VCC', label: 'VCC (5V)', x: 28, y: 98 },
      { id: 'SDA', label: 'SDA (A4)', x: 42, y: 98 },
      { id: 'SCL', label: 'SCL (A5)', x: 56, y: 98 },
    ],
  },
  ldr: {
    type: 'ldr',
    name: 'Fotoresistencia',
    category: 'sensor',
    width: 42,
    height: 56,
    rotatable: true,
    defaultProps: { light: 50 }, // 0..100%
    pins: [
      { id: '1', label: 'Terminal 1', x: 14, y: 42 },
      { id: '2', label: 'Terminal 2', x: 28, y: 42 },
    ],
  },
  pir: {
    type: 'pir',
    name: 'Sensor PIR',
    category: 'sensor',
    width: 56,
    height: 70,
    rotatable: true,
    defaultProps: { motion: false },
    pins: [
      { id: 'VCC', label: 'VCC (5V)', x: 14, y: 56 },
      { id: 'OUT', label: 'OUT (Señal)', x: 28, y: 56 },
      { id: 'GND', label: 'GND',      x: 42, y: 56 },
    ],
  },
  relay: {
    type: 'relay',
    name: 'Módulo Relé',
    category: 'output',
    width: 84,
    height: 70,
    rotatable: true,
    defaultProps: { trigger: 'high' }, // 'high' | 'low'
    pins: [
      { id: 'NO',  label: 'NO (Normal. Abierto)', x: 14, y: 0 },
      { id: 'COM', label: 'COM (Común)',          x: 28, y: 0 },
      { id: 'NC',  label: 'NC (Normal. Cerrado)', x: 42, y: 0 },
      { id: 'VCC', label: 'VCC (5V)',             x: 14, y: 70 },
      { id: 'GND', label: 'GND',                  x: 28, y: 70 },
      { id: 'IN',  label: 'IN (Señal)',           x: 42, y: 70 },
    ],
  },
  'dc-motor': {
    type: 'dc-motor',
    name: 'Motor DC',
    category: 'output',
    width: 70,
    height: 70,
    rotatable: true,
    defaultProps: {},
    pins: [
      { id: '+', label: 'Terminal +', x: 28, y: 70 },
      { id: '-', label: 'Terminal −', x: 42, y: 70 },
    ],
  },
  'slide-switch': {
    type: 'slide-switch',
    name: 'Interruptor',
    category: 'input',
    width: 56,
    height: 42,
    rotatable: true,
    defaultProps: { position: 'left' }, // 'left' | 'right'
    pins: [
      { id: '1',   label: 'Terminal 1 (Izq)', x: 14, y: 28 },
      { id: 'COM', label: 'Común (Centro)',   x: 28, y: 28 },
      { id: '2',   label: 'Terminal 2 (Der)', x: 42, y: 28 },
    ],
  },
  'seven-seg': {
    type: 'seven-seg',
    name: 'Display 7 Seg',
    category: 'output',
    width: 70,
    height: 84,
    rotatable: true,
    defaultProps: { common: 'cathode' }, // 'cathode' | 'anode'
    pins: [
      { id: 'f',   label: 'Segmento F', x: 14, y: 0 },
      { id: 'g',   label: 'Segmento G', x: 28, y: 0 },
      { id: 'a',   label: 'Segmento A', x: 42, y: 0 },
      { id: 'b',   label: 'Segmento B', x: 56, y: 0 },
      { id: 'e',   label: 'Segmento E', x: 14, y: 84 },
      { id: 'd',   label: 'Segmento D', x: 28, y: 84 },
      { id: 'COM', label: 'Común (GND/5V)', x: 42, y: 84 },
      { id: 'c',   label: 'Segmento C', x: 56, y: 84 },
    ],
  },
  bluetooth: {
    type: 'bluetooth',
    name: 'Bluetooth',
    category: 'sensor',
    width: 70,
    height: 70,
    rotatable: true,
    defaultProps: { model: 'HC-05', paired: true },
    pins: [
      { id: 'VCC', label: 'VCC (5V)',          x: 14, y: 70 },
      { id: 'GND', label: 'GND',               x: 28, y: 70 },
      { id: 'TXD', label: 'TXD (→ RX Arduino)', x: 42, y: 70 },
      { id: 'RXD', label: 'RXD (→ TX Arduino)', x: 56, y: 70 },
    ],
  },
};

/**
 * Devuelve el pivote de rotación alineado a la cuadrícula GRID para que
 * los pines nunca se desfasen al rotar 90/180/270 grados.
 */
export function getRotationPivot(def) {
  return {
    cx: Math.round((def.width / 2) / GRID) * GRID,
    cy: Math.round((def.height / 2) / GRID) * GRID,
  };
}

/**
 * Calcula la posición absoluta (en coordenadas del lienzo) de un pin de componente,
 * teniendo en cuenta la rotación (0, 90, 180, 270 grados) alrededor de su pivote.
 */
export function getPinWorldPos(comp, pin) {
  const def = COMPONENT_CATALOG[comp.type];
  const rot = ((comp.rotation || 0) % 360 + 360) % 360;
  let lx = pin.x;
  let ly = pin.y;
  const { cx, cy } = getRotationPivot(def);

  if (rot !== 0) {
    const dx = lx - cx;
    const dy = ly - cy;
    if (rot === 90) {
      lx = cx - dy;
      ly = cy + dx;
    } else if (rot === 180) {
      lx = cx - dx;
      ly = cy - dy;
    } else if (rot === 270) {
      lx = cx + dy;
      ly = cy - dx;
    }
  }
  return {
    x: Math.round((comp.x + lx) / GRID) * GRID,
    y: Math.round((comp.y + ly) / GRID) * GRID,
  };
}

/**
 * Devuelve las 4 bandas de color estándar de una resistencia (en ohmios).
 */
export function getResistorBands(ohms) {
  const colors = [
    '#111827', // 0 negro
    '#92400e', // 1 marrón
    '#dc2626', // 2 rojo
    '#f97316', // 3 naranja
    '#eab308', // 4 amarillo
    '#16a34a', // 5 verde
    '#2563eb', // 6 azul
    '#9333ea', // 7 violeta
    '#6b7280', // 8 gris
    '#f8fafc', // 9 blanco
  ];
  const val = Math.max(10, Math.round(ohms));
  const str = String(val);
  const d1 = parseInt(str[0], 10) || 1;
  const d2 = parseInt(str[1], 10) || 0;
  const mult = Math.max(0, Math.min(9, str.length - 2));
  return [colors[d1], colors[d2], colors[mult], '#d4af37'];
}

export function formatResistance(ohms) {
  if (ohms >= 1000000) return `${(ohms / 1000000).toFixed(1).replace(/\.0$/, '')} MΩ`;
  if (ohms >= 1000) return `${(ohms / 1000).toFixed(1).replace(/\.0$/, '')} kΩ`;
  return `${ohms} Ω`;
}
