/**
 * Renderizadores SVG para cada componente del simulador y miniaturas de la paleta.
 */

import {
  COMPONENT_CATALOG,
  LED_COLORS,
  getResistorBands,
  formatResistance,
  isBreadboardType,
  GRID,
} from '../engine/components.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function svgEl(tag, attrs = {}, parent = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(el);
  return el;
}

export function renderComponentBody(comp, g) {
  const def = COMPONENT_CATALOG[comp.type];
  // Anillo de selección
  svgEl('rect', {
    class: 'comp-selection-ring',
    x: -4,
    y: -4,
    width: def.width + 8,
    height: def.height + 8,
    rx: 6,
  }, g);

  switch (comp.type) {
    case 'arduino-uno':
      return renderArduinoUno(g, def, { title: 'UNO', chip: 'ATMEGA328P', usbStyle: 'usb-b', pcbColor: '#007a82' });
    case 'arduino-leonardo':
      return renderArduinoUno(g, def, { title: 'LEONARDO', chip: 'ATMEGA32U4', usbStyle: 'micro-usb', pcbColor: '#006d8f' });
    case 'arduino-nano':
      return renderArduinoNano(g, def);
    case 'arduino-mega':
      return renderArduinoMega(g, def);
    case 'breadboard':
    case 'breadboard-mini':
    case 'breadboard-full':
      return renderBreadboard(g, def);
    case 'led':
      return renderLed(comp, g);
    case 'resistor':
      return renderResistor(comp, g);
    case 'button':
      return renderButton(comp, g);
    case 'potentiometer':
      return renderPotentiometer(comp, g);
    case 'buzzer':
      return renderBuzzer(g);
    case 'servo':
      return renderServo(comp, g);
    case 'led-rgb':
      return renderLedRgb(comp, g);
    case 'ultrasonic':
      return renderUltrasonic(comp, g);
    case 'dht':
      return renderDht(comp, g);
    case 'moisture':
      return renderMoisture(comp, g);
    case 'lcd-i2c':
      return renderLcdI2c(comp, g);
    case 'ldr':
      return renderLdr(comp, g);
    case 'pir':
      return renderPir(comp, g);
    case 'relay':
      return renderRelay(comp, g);
    case 'dc-motor':
      return renderDcMotor(g);
    case 'slide-switch':
      return renderSlideSwitch(comp, g);
    case 'seven-seg':
      return renderSevenSeg(g);
    case 'bluetooth':
      return renderBluetooth(comp, g);
    default:
      return {};
  }
}

function renderArduinoUno(g, def, opts = {}) {
  const title = opts.title || 'UNO';
  const chip = opts.chip || 'ATMEGA328P';
  const usbStyle = opts.usbStyle || 'usb-b';
  const pcbColor = opts.pcbColor || '#007a82';

  // PCB principal
  svgEl('rect', {
    x: 10, y: 4, width: def.width - 14, height: def.height - 8,
    rx: 8, fill: pcbColor, stroke: '#00a3ad', 'stroke-width': 1.5,
  }, g);

  // Puerto USB metálico (USB-B en UNO, Micro-USB en Leonardo)
  if (usbStyle === 'micro-usb') {
    svgEl('rect', {
      x: 2, y: 44, width: 22, height: 22, rx: 3,
      fill: '#cbd5e1', stroke: '#475569', 'stroke-width': 1.2,
    }, g);
    svgEl('rect', { x: 5, y: 48, width: 14, height: 14, rx: 2, fill: '#94a3b8' }, g);
  } else {
    svgEl('rect', {
      x: 0, y: 34, width: 34, height: 42, rx: 3,
      fill: '#cbd5e1', stroke: '#64748b', 'stroke-width': 1.2,
    }, g);
    svgEl('rect', { x: 4, y: 40, width: 22, height: 30, rx: 2, fill: '#94a3b8' }, g);
  }

  // Jack DC alimentación
  svgEl('rect', {
    x: 0, y: 132, width: 36, height: 32, rx: 3,
    fill: '#1e293b', stroke: '#475569', 'stroke-width': 1.2,
  }, g);

  // Botón Reset
  svgEl('rect', { x: 24, y: 12, width: 14, height: 14, rx: 2, fill: '#cbd5e1' }, g);
  svgEl('circle', { cx: 31, cy: 19, r: 4.5, fill: '#ef4444' }, g);

  // Chip principal
  svgEl('rect', {
    x: 122, y: 112, width: 124, height: 34, rx: 3,
    fill: '#181c24', stroke: '#334155', 'stroke-width': 1,
  }, g);
  svgEl('circle', { cx: 132, cy: 129, r: 4, fill: '#273043' }, g);
  const chipTxt = svgEl('text', {
    x: 184, y: 133, 'text-anchor': 'middle', fill: '#94a3b8',
    'font-size': 9, 'font-family': 'monospace',
  }, g);
  chipTxt.textContent = chip;

  // Patillas del chip
  for (let i = 0; i < 14; i++) {
    const px = 128 + i * 8.6;
    svgEl('rect', { x: px, y: 108, width: 3, height: 4, fill: '#cbd5e1' }, g);
    svgEl('rect', { x: px, y: 146, width: 3, height: 4, fill: '#cbd5e1' }, g);
  }

  // Logo y serigrafía
  const brand = svgEl('text', {
    x: 105, y: 76, fill: '#e2f8f7', 'font-size': 14, 'font-weight': 'bold',
    'font-family': 'sans-serif', 'letter-spacing': 0.8,
  }, g);
  brand.textContent = 'ARDUINO';
  const uno = svgEl('text', {
    x: 184, y: 76, fill: '#ffffff', 'font-size': title.length > 4 ? 12 : 15, 'font-weight': '800',
    'font-family': 'sans-serif',
  }, g);
  uno.textContent = title;

  // Headers negros superior e inferior
  svgEl('rect', { x: 35, y: 7, width: 112, height: 14, rx: 2, fill: '#111827' }, g);
  svgEl('rect', { x: 161, y: 7, width: 112, height: 14, rx: 2, fill: '#111827' }, g);
  svgEl('rect', { x: 63, y: 175, width: 98, height: 14, rx: 2, fill: '#111827' }, g);
  svgEl('rect', { x: 175, y: 175, width: 84, height: 14, rx: 2, fill: '#111827' }, g);

  // Etiquetas de pines
  for (const pin of def.pins) {
    const isTop = pin.y < 100;
    const shortLbl = pin.id.startsWith('GND') ? 'GND' : pin.id;
    const t = svgEl('text', {
      x: pin.x,
      y: isTop ? 33 : 169,
      'text-anchor': 'middle',
      fill: '#d1faf7',
      'font-size': shortLbl.length > 3 ? 6.5 : 7.5,
      'font-family': 'monospace',
    }, g);
    t.textContent = shortLbl;
  }

  // LEDs integrados: ON, L (pin 13), TX, RX
  const makeBoardLed = (x, y, label, color) => {
    const led = svgEl('rect', {
      x: x - 4, y: y - 2.5, width: 8, height: 5, rx: 1.5,
      fill: color, opacity: 0.25,
    }, g);
    const lbl = svgEl('text', {
      x: x + 9, y: y + 2.5, fill: '#ccfbf1', 'font-size': 7.5, 'font-family': 'monospace',
    }, g);
    lbl.textContent = label;
    return led;
  };

  const ledOn = makeBoardLed(248, 52, 'ON', '#22c55e');
  const ledL  = makeBoardLed(76, 52, 'L (13)', '#f59e0b');
  const ledTx = makeBoardLed(76, 66, 'TX', '#facc15');
  const ledRx = makeBoardLed(76, 80, 'RX', '#facc15');

  return { ledOn, ledL, ledTx, ledRx };
}

function renderArduinoNano(g, def) {
  // PCB compacto azul clásico del Nano
  svgEl('rect', {
    x: 12, y: 4, width: def.width - 18, height: def.height - 8,
    rx: 5, fill: '#0b5d8a', stroke: '#38bdf8', 'stroke-width': 1.4,
  }, g);

  // Puerto Mini-USB a la izquierda
  svgEl('rect', {
    x: 0, y: 26, width: 24, height: 32, rx: 3,
    fill: '#cbd5e1', stroke: '#475569', 'stroke-width': 1.2,
  }, g);
  svgEl('rect', { x: 4, y: 31, width: 15, height: 22, rx: 2, fill: '#94a3b8' }, g);

  // Chip ATmega328P en rombo 45°
  svgEl('rect', {
    x: 108, y: 27, width: 30, height: 30, rx: 2,
    fill: '#181c24', stroke: '#475569', 'stroke-width': 1,
    transform: 'rotate(45 123 42)',
  }, g);

  // Botón Reset central
  svgEl('rect', { x: 164, y: 35, width: 12, height: 14, rx: 2, fill: '#cbd5e1' }, g);
  svgEl('circle', { cx: 170, cy: 42, r: 4, fill: '#f8fafc', stroke: '#64748b' }, g);

  // Texto NANO
  const lbl = svgEl('text', {
    x: 54, y: 46, fill: '#e0f2fe', 'font-size': 11, 'font-weight': 'bold', 'font-family': 'sans-serif',
  }, g);
  lbl.textContent = 'NANO';

  // Etiquetas de pines superior e inferior
  for (const pin of def.pins) {
    const isTop = pin.y < 42;
    const shortLbl = pin.id.startsWith('GND') ? 'GND' : pin.id.startsWith('RESET') ? 'RST' : pin.id;
    const t = svgEl('text', {
      x: pin.x,
      y: isTop ? 27 : 61,
      'text-anchor': 'middle',
      fill: '#bae6fd',
      'font-size': shortLbl.length > 3 ? 5.5 : 6.5,
      'font-family': 'monospace',
    }, g);
    t.textContent = shortLbl;
  }

  // LEDs integrados
  const makeLed = (x, y, color) => svgEl('rect', { x, y, width: 6, height: 4, rx: 1, fill: color, opacity: 0.25 }, g);
  const ledOn = makeLed(192, 32, '#22c55e');
  const ledL  = makeLed(192, 40, '#f59e0b');
  const ledTx = makeLed(204, 32, '#facc15');
  const ledRx = makeLed(204, 40, '#facc15');

  return { ledOn, ledL, ledTx, ledRx };
}

function renderArduinoMega(g, def) {
  // PCB extendido Mega 2560
  svgEl('rect', {
    x: 10, y: 4, width: def.width - 14, height: def.height - 8,
    rx: 8, fill: '#00697a', stroke: '#00a3ad', 'stroke-width': 1.5,
  }, g);

  // Puerto USB-B y Jack DC
  svgEl('rect', { x: 0, y: 34, width: 34, height: 42, rx: 3, fill: '#cbd5e1', stroke: '#64748b', 'stroke-width': 1.2 }, g);
  svgEl('rect', { x: 4, y: 40, width: 22, height: 30, rx: 2, fill: '#94a3b8' }, g);
  svgEl('rect', { x: 0, y: 132, width: 36, height: 32, rx: 3, fill: '#1e293b', stroke: '#475569', 'stroke-width': 1.2 }, g);

  // Botón Reset
  svgEl('rect', { x: 24, y: 12, width: 14, height: 14, rx: 2, fill: '#cbd5e1' }, g);
  svgEl('circle', { cx: 31, cy: 19, r: 4.5, fill: '#ef4444' }, g);

  // Chip cuadrado ATmega2560
  svgEl('rect', {
    x: 174, y: 78, width: 52, height: 52, rx: 3,
    fill: '#181c24', stroke: '#334155', 'stroke-width': 1.2,
  }, g);
  const chipTxt = svgEl('text', {
    x: 200, y: 107, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 7.5, 'font-family': 'monospace',
  }, g);
  chipTxt.textContent = 'ATMEGA2560';

  // Logo MEGA 2560
  const brand = svgEl('text', {
    x: 256, y: 98, fill: '#e2f8f7', 'font-size': 15, 'font-weight': 'bold', 'font-family': 'sans-serif',
  }, g);
  brand.textContent = 'ARDUINO';
  const mega = svgEl('text', {
    x: 256, y: 118, fill: '#ffffff', 'font-size': 16, 'font-weight': '800', 'font-family': 'sans-serif',
  }, g);
  mega.textContent = 'MEGA 2560';

  // Headers negros superior e inferior
  svgEl('rect', { x: 35, y: 7, width: 112, height: 14, rx: 2, fill: '#111827' }, g);
  svgEl('rect', { x: 161, y: 7, width: 112, height: 14, rx: 2, fill: '#111827' }, g);
  svgEl('rect', { x: 287, y: 7, width: 112, height: 14, rx: 2, fill: '#111827' }, g);
  svgEl('rect', { x: 49, y: 175, width: 98, height: 14, rx: 2, fill: '#111827' }, g);
  svgEl('rect', { x: 161, y: 175, width: 224, height: 14, rx: 2, fill: '#111827' }, g);

  for (const pin of def.pins) {
    const isTop = pin.y < 100;
    const shortLbl = pin.id.startsWith('GND') ? 'GND' : pin.id;
    const t = svgEl('text', {
      x: pin.x,
      y: isTop ? 33 : 169,
      'text-anchor': 'middle',
      fill: '#d1faf7',
      'font-size': shortLbl.length > 3 ? 5.8 : 7,
      'font-family': 'monospace',
    }, g);
    t.textContent = shortLbl;
  }

  const makeBoardLed = (x, y, label, color) => {
    const led = svgEl('rect', { x: x - 4, y: y - 2.5, width: 8, height: 5, rx: 1.5, fill: color, opacity: 0.25 }, g);
    const lbl = svgEl('text', { x: x + 9, y: y + 2.5, fill: '#ccfbf1', 'font-size': 7.5, 'font-family': 'monospace' }, g);
    lbl.textContent = label;
    return led;
  };
  const ledOn = makeBoardLed(350, 52, 'ON', '#22c55e');
  const ledL  = makeBoardLed(76, 52, 'L (13)', '#f59e0b');
  const ledTx = makeBoardLed(76, 66, 'TX', '#facc15');
  const ledRx = makeBoardLed(76, 80, 'RX', '#facc15');

  return { ledOn, ledL, ledTx, ledRx };
}

function renderBreadboard(g, def) {
  const cols = def.bbCols || 30;
  const hasRails = def.hasRails !== false;
  const topStartY = hasRails ? 56 : 28;
  const botStartY = hasRails ? 140 : 112;
  const channelY = hasRails ? 121 : 93;

  svgEl('rect', {
    x: 4, y: 2, width: def.width - 8, height: def.height - 4,
    rx: 6, fill: '#e8edf3', stroke: '#94a3b8', 'stroke-width': 1.5,
  }, g);

  if (hasRails) {
    // Líneas de rieles de alimentación
    svgEl('line', { x1: 24, y1: 7,   x2: def.width - 24, y2: 7,   stroke: '#2563eb', 'stroke-width': 2 }, g);
    svgEl('line', { x1: 24, y1: 35,  x2: def.width - 24, y2: 35,  stroke: '#dc2626', 'stroke-width': 2 }, g);
    svgEl('line', { x1: 24, y1: 217, x2: def.width - 24, y2: 217, stroke: '#dc2626', 'stroke-width': 2 }, g);
    svgEl('line', { x1: 24, y1: 245, x2: def.width - 24, y2: 245, stroke: '#2563eb', 'stroke-width': 2 }, g);

    // Signos + y -
    const railMark = (x, y, txt, color) => {
      const t = svgEl('text', { x, y, fill: color, 'font-size': 11, 'font-weight': 'bold', 'font-family': 'monospace' }, g);
      t.textContent = txt;
    };
    railMark(12, 18, '-', '#2563eb');
    railMark(12, 32, '+', '#dc2626');
    railMark(12, 228, '+', '#dc2626');
    railMark(12, 242, '-', '#2563eb');
  }

  // Canal central
  svgEl('rect', {
    x: 16, y: channelY, width: def.width - 32, height: 10, rx: 2,
    fill: '#cbd5e1', stroke: '#b0bccb', 'stroke-width': 1,
  }, g);

  // Letras de filas
  const rowsTop = ['a', 'b', 'c', 'd', 'e'];
  rowsTop.forEach((r, idx) => {
    const t = svgEl('text', {
      x: 12, y: topStartY + 3 + idx * GRID, fill: '#475569', 'font-size': 8.5, 'font-family': 'monospace',
    }, g);
    t.textContent = r;
  });
  const rowsBot = ['f', 'g', 'h', 'i', 'j'];
  rowsBot.forEach((r, idx) => {
    const t = svgEl('text', {
      x: 12, y: botStartY + 3 + idx * GRID, fill: '#475569', 'font-size': 8.5, 'font-family': 'monospace',
    }, g);
    t.textContent = r;
  });

  // Números de columna cada 5
  const topNumY = topStartY - 9;
  const botNumY = botStartY + 4 * GRID + 13;
  for (let col = 1; col <= cols; col++) {
    if (col === 1 || col % 5 === 0 || col === cols) {
      const x = 28 + (col - 1) * GRID;
      const t1 = svgEl('text', {
        x, y: topNumY, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 7.5, 'font-family': 'monospace',
      }, g);
      t1.textContent = String(col);
      const t2 = svgEl('text', {
        x, y: botNumY, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 7.5, 'font-family': 'monospace',
      }, g);
      t2.textContent = String(col);
    }
  }

  return {};
}

function renderLed(comp, g) {
  const c = LED_COLORS[comp.props.color] || LED_COLORS.red;

  // Patillas metálicas con alto contraste
  svgEl('line', { x1: 14, y1: 28, x2: 14, y2: 42, stroke: '#475569', 'stroke-width': 2.6 }, g);
  svgEl('line', { x1: 28, y1: 28, x2: 28, y2: 42, stroke: '#334155', 'stroke-width': 2.6 }, g);

  // Halo de luz (se anima con brightness)
  const glow = svgEl('circle', {
    cx: 21, cy: 17, r: 18, fill: c.glow, opacity: 0, filter: 'url(#led-glow)',
  }, g);

  // Cápsula del LED con borde oscuro definido
  const dome = svgEl('path', {
    d: 'M 9 26 L 9 15 A 12 12 0 0 1 33 15 L 33 26 Z',
    fill: c.hex,
    'fill-opacity': 0.72,
    stroke: '#0f172a',
    'stroke-width': 1.6,
  }, g);

  // Base de la cápsula
  svgEl('rect', {
    x: 7, y: 25, width: 28, height: 4.5, rx: 1.5,
    fill: c.hex, stroke: '#0f172a', 'stroke-width': 1.2,
  }, g);

  // Reflejo de cristal
  svgEl('path', {
    d: 'M 13 18 A 7 7 0 0 1 18 10',
    fill: 'none', stroke: '#ffffff', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.55,
  }, g);

  // Signos + y -
  const plus = svgEl('text', { x: 8, y: 39, fill: '#b91c1c', 'font-size': 9, 'font-weight': 'bold', 'font-family': 'monospace' }, g);
  plus.textContent = '+';
  const minus = svgEl('text', { x: 30, y: 39, fill: '#334155', 'font-size': 9, 'font-weight': 'bold', 'font-family': 'monospace' }, g);
  minus.textContent = '-';

  // Insignia de alerta (oculta por defecto)
  const warnBadge = svgEl('g', { visibility: 'hidden' }, g);
  svgEl('circle', { cx: 34, cy: 6, r: 7, fill: '#ef4444', stroke: '#fff', 'stroke-width': 1 }, warnBadge);
  const wt = svgEl('text', {
    x: 34, y: 9.5, 'text-anchor': 'middle', fill: '#fff', 'font-size': 10, 'font-weight': 'bold',
  }, warnBadge);
  wt.textContent = '!';

  return { glow, dome, warnBadge, colorInfo: c };
}

function renderResistor(comp, g) {
  const ohms = Number(comp.props.resistance) || 220;
  const bands = getResistorBands(ohms);

  // Cables metálicos laterales más oscuros
  svgEl('line', { x1: 0, y1: 14, x2: 12, y2: 14, stroke: '#334155', 'stroke-width': 2.8 }, g);
  svgEl('line', { x1: 44, y1: 14, x2: 56, y2: 14, stroke: '#334155', 'stroke-width': 2.8 }, g);

  // Cuerpo cerámico con mayor contraste sobre blanco
  svgEl('rect', {
    x: 11, y: 5.5, width: 34, height: 17, rx: 6,
    fill: '#d4a359', stroke: '#5c3d12', 'stroke-width': 1.5,
  }, g);

  // 4 bandas de color
  const xs = [16, 22, 28, 36];
  bands.forEach((col, i) => {
    svgEl('rect', { x: xs[i], y: 6.2, width: 3.6, height: 15.6, fill: col }, g);
  });

  // Etiqueta con pastilla oscura para legibilidad sobre cualquier fondo
  svgEl('rect', { x: 10, y: 24, width: 36, height: 11, rx: 3, fill: '#0f172a', opacity: 0.85 }, g);
  const lbl = svgEl('text', {
    x: 28, y: 32, 'text-anchor': 'middle', fill: '#f8fafc', 'font-size': 7.5, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  lbl.textContent = formatResistance(ohms);

  return { lbl };
}

function renderButton(comp, g) {
  // 4 patillas metálicas
  svgEl('line', { x1: 14, y1: 0, x2: 14, y2: 7, stroke: '#334155', 'stroke-width': 2.8 }, g);
  svgEl('line', { x1: 42, y1: 0, x2: 42, y2: 7, stroke: '#334155', 'stroke-width': 2.8 }, g);
  svgEl('line', { x1: 14, y1: 21, x2: 14, y2: 28, stroke: '#334155', 'stroke-width': 2.8 }, g);
  svgEl('line', { x1: 42, y1: 21, x2: 42, y2: 28, stroke: '#334155', 'stroke-width': 2.8 }, g);

  // Carcasa metálica oscura de alto contraste
  svgEl('rect', {
    x: 9, y: 2, width: 38, height: 24, rx: 4,
    fill: '#475569', stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);

  // Remaches en esquinas
  svgEl('circle', { cx: 13, cy: 6, r: 1.5, fill: '#0f172a' }, g);
  svgEl('circle', { cx: 43, cy: 6, r: 1.5, fill: '#0f172a' }, g);
  svgEl('circle', { cx: 13, cy: 22, r: 1.5, fill: '#0f172a' }, g);
  svgEl('circle', { cx: 43, cy: 22, r: 1.5, fill: '#0f172a' }, g);

  // Botón táctil interactivo
  const cap = svgEl('circle', {
    cx: 28, cy: 14, r: 8.5,
    fill: comp.props.pressed ? '#ef4444' : '#0f172a',
    stroke: '#e2e8f0', 'stroke-width': 1.5,
    class: 'interactive-btn-cap',
    style: 'cursor: pointer;',
  }, g);

  return { cap };
}

function renderPotentiometer(comp, g) {
  // 3 patillas
  svgEl('line', { x1: 14, y1: 44, x2: 14, y2: 56, stroke: '#334155', 'stroke-width': 2.6 }, g);
  svgEl('line', { x1: 28, y1: 44, x2: 28, y2: 56, stroke: '#334155', 'stroke-width': 2.6 }, g);
  svgEl('line', { x1: 42, y1: 44, x2: 42, y2: 56, stroke: '#334155', 'stroke-width': 2.6 }, g);

  // Base azul profunda del potenciómetro
  svgEl('rect', {
    x: 6, y: 6, width: 44, height: 40, rx: 6,
    fill: '#1e3a8a', stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);

  // Dial giratorio
  const dialGroup = svgEl('g', {
    class: 'interactive-pot-knob',
    style: 'cursor: ns-resize;',
  }, g);

  svgEl('circle', {
    cx: 28, cy: 25, r: 15, fill: '#0f172a', stroke: '#cbd5e1', 'stroke-width': 1.6,
  }, dialGroup);

  const val = Number(comp.props.value ?? 0.5);
  const angle = -135 + val * 270;
  const pointer = svgEl('line', {
    x1: 28, y1: 25, x2: 28, y2: 12,
    stroke: '#38bdf8', 'stroke-width': 3, 'stroke-linecap': 'round',
    transform: `rotate(${angle} 28 25)`,
  }, dialGroup);

  svgEl('rect', { x: 11, y: 59, width: 34, height: 11, rx: 3, fill: '#0f172a', opacity: 0.85 }, g);
  const valTxt = svgEl('text', {
    x: 28, y: 67.5, 'text-anchor': 'middle', fill: '#f8fafc', 'font-size': 7.8, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  valTxt.textContent = `${Math.round(val * 100)}%`;

  return { dialGroup, pointer, valTxt };
}

function renderBuzzer(g) {
  svgEl('line', { x1: 14, y1: 44, x2: 14, y2: 56, stroke: '#334155', 'stroke-width': 2.6 }, g);
  svgEl('line', { x1: 42, y1: 44, x2: 42, y2: 56, stroke: '#334155', 'stroke-width': 2.6 }, g);

  svgEl('circle', {
    cx: 28, cy: 25, r: 21, fill: '#111827', stroke: '#020617', 'stroke-width': 1.8,
  }, g);
  svgEl('circle', {
    cx: 28, cy: 25, r: 7, fill: '#334155', stroke: '#94a3b8', 'stroke-width': 1.2,
  }, g);

  const plus = svgEl('text', { x: 11, y: 15, fill: '#f87171', 'font-size': 10, 'font-weight': 'bold' }, g);
  plus.textContent = '+';

  // Ondas sonoras animables
  const waves = svgEl('g', { visibility: 'hidden' }, g);
  svgEl('circle', { cx: 28, cy: 25, r: 12, fill: 'none', stroke: '#38bdf8', 'stroke-width': 1.8, opacity: 0.9 }, waves);
  svgEl('circle', { cx: 28, cy: 25, r: 17, fill: 'none', stroke: '#38bdf8', 'stroke-width': 1.4, opacity: 0.6 }, waves);

  return { waves };
}

function renderServo(comp, g) {
  // Cables de colores (GND marrón, VCC rojo, SIG naranja)
  svgEl('line', { x1: 14, y1: 54, x2: 14, y2: 70, stroke: '#78350f', 'stroke-width': 3 }, g);
  svgEl('line', { x1: 28, y1: 54, x2: 28, y2: 70, stroke: '#dc2626', 'stroke-width': 3 }, g);
  svgEl('line', { x1: 42, y1: 54, x2: 42, y2: 70, stroke: '#ea580c', 'stroke-width': 3 }, g);

  // Pestañas de montaje
  svgEl('rect', { x: 2, y: 20, width: 80, height: 8, rx: 2, fill: '#1e3a8a', stroke: '#0f172a', 'stroke-width': 1.2 }, g);
  // Cuerpo SG90
  svgEl('rect', {
    x: 10, y: 10, width: 64, height: 46, rx: 5,
    fill: '#1d4ed8', stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);

  const lbl = svgEl('text', {
    x: 56, y: 46, 'text-anchor': 'middle', fill: '#eff6ff', 'font-size': 8.5, 'font-weight': 'bold',
  }, g);
  lbl.textContent = 'SG90';

  // Eje y brazo giratorio del servo
  svgEl('circle', { cx: 28, cy: 28, r: 11, fill: '#1e3a8a', stroke: '#93c5fd', 'stroke-width': 1.2 }, g);

  const arm = svgEl('g', { transform: 'rotate(0 28 28)' }, g);
  svgEl('path', {
    d: 'M 23 28 L 23 4 A 5 5 0 0 1 33 4 L 33 28 A 5 5 0 0 1 23 28 Z',
    fill: '#f8fafc', stroke: '#0f172a', 'stroke-width': 1.4,
  }, arm);
  svgEl('circle', { cx: 28, cy: 28, r: 3.5, fill: '#1e293b' }, arm);

  svgEl('rect', { x: 46, y: 57, width: 28, height: 11, rx: 3, fill: '#0f172a', opacity: 0.85 }, g);
  const degTxt = svgEl('text', {
    x: 60, y: 65.5, 'text-anchor': 'middle', fill: '#f8fafc', 'font-size': 7.8, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  degTxt.textContent = '90°';

  return { arm, degTxt };
}

function renderLedRgb(comp, g) {
  // 4 patillas (R, COM, G, B)
  const xs = [14, 28, 42, 56];
  const lbls = ['R', comp.props.common === 'anode' ? '+' : '-', 'G', 'B'];
  const lColors = ['#dc2626', '#334155', '#16a34a', '#2563eb'];
  xs.forEach((x, i) => {
    svgEl('line', { x1: x, y1: 28, x2: x, y2: 42, stroke: '#334155', 'stroke-width': 2.5 }, g);
    const t = svgEl('text', {
      x, y: 53, 'text-anchor': 'middle', fill: lColors[i], 'font-size': 8, 'font-weight': 'bold', 'font-family': 'monospace',
    }, g);
    t.textContent = lbls[i];
  });

  // Halo de luz RGB
  const glow = svgEl('circle', {
    cx: 35, cy: 17, r: 20, fill: '#ffffff', opacity: 0, filter: 'url(#led-glow)',
  }, g);

  // Cápsula transparente del LED RGB
  const dome = svgEl('path', {
    d: 'M 21 26 L 21 15 A 14 14 0 0 1 49 15 L 49 26 Z',
    fill: '#cbd5e1',
    'fill-opacity': 0.78,
    stroke: '#0f172a',
    'stroke-width': 1.6,
  }, g);

  svgEl('rect', {
    x: 18, y: 25, width: 34, height: 4.5, rx: 1.5,
    fill: '#64748b', stroke: '#0f172a', 'stroke-width': 1.2,
  }, g);

  // Reflejo
  svgEl('path', {
    d: 'M 26 18 A 8 8 0 0 1 32 9',
    fill: 'none', stroke: '#ffffff', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.6,
  }, g);

  return { glow, dome };
}

function renderUltrasonic(comp, g) {
  // 4 pines inferiores (VCC, TRIG, ECHO, GND)
  [14, 28, 42, 56].forEach(x => {
    svgEl('line', { x1: x, y1: 42, x2: x, y2: 56, stroke: '#334155', 'stroke-width': 2.5 }, g);
  });

  // Placa azul HC-SR04
  svgEl('rect', {
    x: 4, y: 4, width: 76, height: 40, rx: 4,
    fill: '#1d4ed8', stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);

  // Dos transductores metálicos (ojos)
  const drawEye = (cx, label) => {
    svgEl('circle', { cx, cy: 23, r: 13.5, fill: '#cbd5e1', stroke: '#0f172a', 'stroke-width': 1.5 }, g);
    svgEl('circle', { cx, cy: 23, r: 9.5, fill: '#334155', stroke: '#475569', 'stroke-width': 1 }, g);
    svgEl('circle', { cx, cy: 23, r: 4, fill: '#94a3b8' }, g);
    const t = svgEl('text', {
      x: cx, y: 11.5, 'text-anchor': 'middle', fill: '#dbeafe', 'font-size': 6.5, 'font-weight': 'bold', 'font-family': 'monospace',
    }, g);
    t.textContent = label;
  };
  drawEye(22, 'T');
  drawEye(62, 'R');

  // Cristal central
  svgEl('rect', { x: 38.5, y: 11, width: 7, height: 14, rx: 3, fill: '#e2e8f0', stroke: '#475569', 'stroke-width': 0.9 }, g);

  // Etiqueta de distancia actual
  svgEl('rect', { x: 22, y: 36, width: 40, height: 11, rx: 3, fill: '#0f172a', opacity: 0.9 }, g);
  const distTxt = svgEl('text', {
    x: 42, y: 44, 'text-anchor': 'middle', fill: '#38bdf8', 'font-size': 7.5, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  distTxt.textContent = `${comp.props.distanceCm ?? 25} cm`;

  return { distTxt };
}

function renderDht(comp, g) {
  const is22 = comp.props.model === 'DHT22';
  // 3 pines (VCC, DATA, GND)
  [14, 28, 42].forEach(x => {
    svgEl('line', { x1: x, y1: 44, x2: x, y2: 56, stroke: '#334155', 'stroke-width': 2.5 }, g);
  });

  // Carcasa azul (DHT11) o blanca/gris (DHT22)
  svgEl('rect', {
    x: 7, y: 4, width: 42, height: 42, rx: 4,
    fill: is22 ? '#f1f5f9' : '#0284c7',
    stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);

  // Rejilla de ventilación
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      svgEl('rect', {
        x: 12 + col * 8.5, y: 10 + row * 7.5, width: 6, height: 5, rx: 1,
        fill: is22 ? '#334155' : '#0c4a6e',
      }, g);
    }
  }

  const mdl = svgEl('text', {
    x: 28, y: 42, 'text-anchor': 'middle',
    fill: is22 ? '#0f172a' : '#e0f2fe', 'font-size': 7.5, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  mdl.textContent = comp.props.model || 'DHT11';

  // Lectura actual en pastilla oscura
  svgEl('rect', { x: 2, y: 58, width: 52, height: 11, rx: 3, fill: '#0f172a', opacity: 0.9 }, g);
  const valTxt = svgEl('text', {
    x: 28, y: 66, 'text-anchor': 'middle', fill: '#38bdf8', 'font-size': 7, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  valTxt.textContent = `${comp.props.temperature ?? 24}°C ${comp.props.humidity ?? 55}%`;

  return { valTxt };
}

function renderMoisture(comp, g) {
  // 3 pines superiores (VCC, GND, SIG)
  [14, 28, 42].forEach(x => {
    svgEl('line', { x1: x, y1: 14, x2: x, y2: 24, stroke: '#334155', 'stroke-width': 2.5 }, g);
  });

  // Cabezal PCB negro
  svgEl('rect', {
    x: 6, y: 20, width: 44, height: 20, rx: 3,
    fill: '#1e293b', stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);

  // Dos puntas de sonda chapadas en oro (estilo Crowtail Moisture)
  svgEl('path', {
    d: 'M 10 40 L 10 74 L 16 80 L 22 74 L 22 40 Z',
    fill: '#ca8a04', stroke: '#0f172a', 'stroke-width': 1.4,
  }, g);
  svgEl('path', {
    d: 'M 34 40 L 34 74 L 40 80 L 46 74 L 46 40 Z',
    fill: '#ca8a04', stroke: '#0f172a', 'stroke-width': 1.4,
  }, g);

  // Etiqueta de humedad
  svgEl('rect', { x: 10, y: 24, width: 36, height: 11, rx: 3, fill: '#0f172a', opacity: 0.9 }, g);
  const valTxt = svgEl('text', {
    x: 28, y: 32, 'text-anchor': 'middle', fill: '#38bdf8', 'font-size': 7.5, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  valTxt.textContent = `${comp.props.moisture ?? 45}%`;

  return { valTxt };
}

function renderLcdI2c(comp, g) {
  const isBlue = comp.props.backlightColor === 'blue';
  // 4 pines inferiores (GND, VCC, SDA, SCL)
  [14, 28, 42, 56].forEach(x => {
    svgEl('line', { x1: x, y1: 86, x2: x, y2: 98, stroke: '#334155', 'stroke-width': 2.5 }, g);
  });

  // Placa PCB verde del LCD 16x2
  svgEl('rect', {
    x: 4, y: 4, width: 216, height: 84, rx: 5,
    fill: '#15803d', stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);

  // Marco metálico negro de la pantalla
  svgEl('rect', {
    x: 16, y: 12, width: 192, height: 64, rx: 3,
    fill: '#0f172a', stroke: '#334155', 'stroke-width': 1.2,
  }, g);

  // Pantalla retroiluminada
  const screenBg = svgEl('rect', {
    x: 24, y: 19, width: 176, height: 50, rx: 2,
    fill: isBlue ? '#1e3a8a' : '#365314',
    stroke: '#020617', 'stroke-width': 1,
  }, g);

  const line0 = svgEl('text', {
    x: 32, y: 40, fill: isBlue ? '#e0f2fe' : '#0f172a',
    'font-size': 15.5, 'font-weight': 'bold', 'font-family': 'Consolas, monospace',
    'xml:space': 'preserve',
  }, g);
  const line1 = svgEl('text', {
    x: 32, y: 60, fill: isBlue ? '#e0f2fe' : '#0f172a',
    'font-size': 15.5, 'font-weight': 'bold', 'font-family': 'Consolas, monospace',
    'xml:space': 'preserve',
  }, g);

  // Etiquetas de pines I2C
  ['GND', 'VCC', 'SDA', 'SCL'].forEach((lbl, i) => {
    const t = svgEl('text', {
      x: 14 + i * 14, y: 84, 'text-anchor': 'middle', fill: '#dcfce7', 'font-size': 5.8, 'font-family': 'monospace',
    }, g);
    t.textContent = lbl;
  });

  return { screenBg, line0, line1, isBlue };
}

function renderLdr(comp, g) {
  svgEl('line', { x1: 14, y1: 28, x2: 14, y2: 42, stroke: '#334155', 'stroke-width': 2.6 }, g);
  svgEl('line', { x1: 28, y1: 28, x2: 28, y2: 42, stroke: '#334155', 'stroke-width': 2.6 }, g);

  // Cabeza cerámica con pista en zigzag característica de la LDR
  svgEl('circle', {
    cx: 21, cy: 17, r: 13, fill: '#b45309', stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);
  svgEl('circle', { cx: 21, cy: 17, r: 9.5, fill: '#f59e0b', opacity: 0.9 }, g);
  svgEl('path', {
    d: 'M 14 14 L 28 14 L 14 17 L 28 17 L 14 20 L 28 20',
    fill: 'none', stroke: '#7c2d12', 'stroke-width': 1.5, 'stroke-linejoin': 'round',
  }, g);

  svgEl('rect', { x: 4, y: 44, width: 34, height: 11, rx: 3, fill: '#0f172a', opacity: 0.9 }, g);
  const valTxt = svgEl('text', {
    x: 21, y: 52, 'text-anchor': 'middle', fill: '#fbbf24', 'font-size': 7.2, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  valTxt.textContent = `☀${comp.props.light ?? 50}%`;

  return { valTxt };
}

function renderPir(comp, g) {
  [14, 28, 42].forEach(x => {
    svgEl('line', { x1: x, y1: 44, x2: x, y2: 56, stroke: '#334155', 'stroke-width': 2.5 }, g);
  });

  // Placa PCB verde
  svgEl('rect', {
    x: 4, y: 4, width: 48, height: 42, rx: 4,
    fill: '#15803d', stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);

  // Cúpula blanca Fresnel interactiva (clic para activar/desactivar movimiento)
  const dome = svgEl('circle', {
    cx: 28, cy: 25, r: 16,
    fill: comp.props.motion ? '#fef08a' : '#f8fafc',
    stroke: comp.props.motion ? '#eab308' : '#334155',
    'stroke-width': 1.6,
    style: 'cursor: pointer;',
  }, g);
  // Facetas de la lente Fresnel
  svgEl('circle', { cx: 28, cy: 25, r: 10, fill: 'none', stroke: '#94a3b8', 'stroke-width': 0.8, style: 'pointer-events:none;' }, g);
  svgEl('line', { x1: 12, y1: 25, x2: 44, y2: 25, stroke: '#94a3b8', 'stroke-width': 0.7, style: 'pointer-events:none;' }, g);
  svgEl('line', { x1: 28, y1: 9, x2: 28, y2: 41, stroke: '#94a3b8', 'stroke-width': 0.7, style: 'pointer-events:none;' }, g);

  svgEl('rect', { x: 8, y: 58, width: 40, height: 11, rx: 3, fill: '#0f172a', opacity: 0.9 }, g);
  const statusTxt = svgEl('text', {
    x: 28, y: 66, 'text-anchor': 'middle',
    fill: comp.props.motion ? '#facc15' : '#94a3b8', 'font-size': 7, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  statusTxt.textContent = comp.props.motion ? 'MOV!' : 'PIR';

  return { dome, statusTxt };
}

function renderRelay(comp, g) {
  // Pines superiores (NO, COM, NC) e inferiores (VCC, GND, IN)
  [14, 28, 42].forEach(x => {
    svgEl('line', { x1: x, y1: 0, x2: x, y2: 10, stroke: '#334155', 'stroke-width': 2.6 }, g);
    svgEl('line', { x1: x, y1: 58, x2: x, y2: 70, stroke: '#334155', 'stroke-width': 2.6 }, g);
  });

  // PCB verde del módulo relé
  svgEl('rect', {
    x: 4, y: 8, width: 76, height: 54, rx: 4,
    fill: '#166534', stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);

  // Bloque azul del relé SRD-05VDC
  svgEl('rect', {
    x: 10, y: 18, width: 44, height: 34, rx: 3,
    fill: '#1d4ed8', stroke: '#0f172a', 'stroke-width': 1.4,
  }, g);
  const rTxt = svgEl('text', {
    x: 32, y: 37, 'text-anchor': 'middle', fill: '#dbeafe', 'font-size': 7.5, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  rTxt.textContent = '5V RELAY';

  // LED indicador de activación
  const led = svgEl('circle', { cx: 66, cy: 35, r: 5, fill: '#ef4444', stroke: '#0f172a', 'stroke-width': 1, opacity: 0.25 }, g);
  const stateTxt = svgEl('text', {
    x: 66, y: 50, 'text-anchor': 'middle', fill: '#dcfce7', 'font-size': 6.5, 'font-family': 'monospace',
  }, g);
  stateTxt.textContent = 'NC';

  return { led, stateTxt };
}

function renderDcMotor(g) {
  svgEl('line', { x1: 28, y1: 54, x2: 28, y2: 70, stroke: '#dc2626', 'stroke-width': 2.8 }, g);
  svgEl('line', { x1: 42, y1: 54, x2: 42, y2: 70, stroke: '#334155', 'stroke-width': 2.8 }, g);

  // Carcasa metálica cilíndrica
  svgEl('circle', {
    cx: 35, cy: 30, r: 24, fill: '#64748b', stroke: '#0f172a', 'stroke-width': 1.8,
  }, g);
  svgEl('circle', {
    cx: 35, cy: 30, r: 18, fill: '#334155', stroke: '#94a3b8', 'stroke-width': 1,
  }, g);

  // Hélice giratoria
  const rotor = svgEl('g', { transform: 'rotate(0 35 30)' }, g);
  svgEl('rect', { x: 31, y: 12, width: 8, height: 36, rx: 3, fill: '#facc15', stroke: '#0f172a', 'stroke-width': 1.2 }, rotor);
  svgEl('rect', { x: 17, y: 26, width: 36, height: 8, rx: 3, fill: '#facc15', stroke: '#0f172a', 'stroke-width': 1.2 }, rotor);
  svgEl('circle', { cx: 35, cy: 30, r: 4.5, fill: '#0f172a' }, rotor);

  svgEl('rect', { x: 15, y: 56, width: 40, height: 11, rx: 3, fill: '#0f172a', opacity: 0.9 }, g);
  const rpmTxt = svgEl('text', {
    x: 35, y: 64, 'text-anchor': 'middle', fill: '#facc15', 'font-size': 7, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  rpmTxt.textContent = '0 RPM';

  return { rotor, rpmTxt };
}

function renderSlideSwitch(comp, g) {
  [14, 28, 42].forEach(x => {
    svgEl('line', { x1: x, y1: 18, x2: x, y2: 28, stroke: '#334155', 'stroke-width': 2.6 }, g);
  });

  // Cuerpo metálico del interruptor
  const body = svgEl('rect', {
    x: 8, y: 4, width: 40, height: 18, rx: 3,
    fill: '#475569', stroke: '#0f172a', 'stroke-width': 1.6,
    style: 'cursor: pointer;',
  }, g);

  // Ranura interior
  svgEl('rect', { x: 14, y: 8, width: 28, height: 10, rx: 2, fill: '#0f172a', style: 'pointer-events:none;' }, g);

  // Deslizador negro interactivo
  const isRight = comp.props.position === 'right';
  const knob = svgEl('rect', {
    x: isRight ? 28 : 15, y: 9, width: 13, height: 8, rx: 1.5,
    fill: isRight ? '#22c55e' : '#f8fafc', stroke: '#0f172a', 'stroke-width': 1,
    style: 'cursor: pointer;',
  }, g);

  return { body, knob };
}

function renderSevenSeg(g) {
  // 4 pines arriba (f, g, a, b) y 4 abajo (e, d, COM, c)
  [14, 28, 42, 56].forEach(x => {
    svgEl('line', { x1: x, y1: 0, x2: x, y2: 10, stroke: '#334155', 'stroke-width': 2.4 }, g);
    svgEl('line', { x1: x, y1: 74, x2: x, y2: 84, stroke: '#334155', 'stroke-width': 2.4 }, g);
  });

  // Carcasa negra del display
  svgEl('rect', {
    x: 8, y: 8, width: 54, height: 68, rx: 4,
    fill: '#111827', stroke: '#020617', 'stroke-width': 1.6,
  }, g);

  // 7 segmentos a..g
  const segRects = {
    a: { x: 22, y: 15, w: 26, h: 5 },
    b: { x: 48, y: 20, w: 5,  h: 20 },
    c: { x: 48, y: 44, w: 5,  h: 20 },
    d: { x: 22, y: 64, w: 26, h: 5 },
    e: { x: 17, y: 44, w: 5,  h: 20 },
    f: { x: 17, y: 20, w: 5,  h: 20 },
    g: { x: 22, y: 39.5, w: 26, h: 5 },
  };
  const segEls = {};
  for (const [k, r] of Object.entries(segRects)) {
    segEls[k] = svgEl('rect', {
      x: r.x, y: r.y, width: r.w, height: r.h, rx: 2,
      fill: '#2a1a1f',
    }, g);
  }
  return { segEls };
}

function renderBluetooth(comp, g) {
  // 4 pines inferiores (VCC, GND, TXD, RXD)
  [14, 28, 42, 56].forEach(x => {
    svgEl('line', { x1: x, y1: 56, x2: x, y2: 70, stroke: '#334155', 'stroke-width': 2.5 }, g);
  });

  // Placa base azul HC-05 / HC-06
  svgEl('rect', {
    x: 4, y: 4, width: 62, height: 54, rx: 4,
    fill: '#1e40af', stroke: '#0f172a', 'stroke-width': 1.6,
  }, g);

  // Sub-placa RF verde característica del módulo
  svgEl('rect', {
    x: 11, y: 8, width: 48, height: 34, rx: 2,
    fill: '#15803d', stroke: '#0f172a', 'stroke-width': 1.2,
  }, g);

  // Antena PCB dorada en zigzag en la parte superior
  svgEl('path', {
    d: 'M 16 14 L 16 11 L 22 11 L 22 16 L 28 16 L 28 11 L 34 11 L 34 16 L 40 16 L 40 11 L 46 11 L 46 16 L 53 16',
    fill: 'none', stroke: '#facc15', 'stroke-width': 1.6, 'stroke-linejoin': 'round',
  }, g);

  // Chip RF negro central
  svgEl('rect', { x: 24, y: 20, width: 22, height: 14, rx: 1.5, fill: '#111827', stroke: '#475569', 'stroke-width': 0.8 }, g);

  // Símbolo Bluetooth y modelo
  const mdl = svgEl('text', {
    x: 35, y: 30, 'text-anchor': 'middle', fill: '#38bdf8', 'font-size': 7, 'font-weight': 'bold', 'font-family': 'monospace',
  }, g);
  mdl.textContent = comp.props.model || 'HC-05';

  // LED de estado rojo/azul
  const led = svgEl('circle', {
    cx: 16, cy: 36, r: 3, fill: '#ef4444', stroke: '#0f172a', 'stroke-width': 0.8, opacity: 0.25,
  }, g);

  // Etiquetas de los 4 pines
  ['VCC', 'GND', 'TXD', 'RXD'].forEach((lbl, i) => {
    const t = svgEl('text', {
      x: 14 + i * 14, y: 53, 'text-anchor': 'middle', fill: '#dbeafe', 'font-size': 5.6, 'font-family': 'monospace',
    }, g);
    t.textContent = lbl;
  });

  return { led };
}

/**
 * Genera una miniatura SVG simple para la paleta lateral.
 */
export function getPaletteIconSVG(type) {
  switch (type) {
    case 'breadboard-mini':
      return `<svg viewBox="0 0 60 40"><rect x="12" y="7" width="36" height="26" rx="3" fill="#e2e8f0" stroke="#94a3b8"/><rect x="16" y="18" width="28" height="4" fill="#cbd5e1"/><text x="30" y="16" text-anchor="middle" font-size="6.5" fill="#475569" font-family="monospace">170</text></svg>`;
    case 'breadboard':
      return `<svg viewBox="0 0 60 40"><rect x="6" y="5" width="48" height="30" rx="3" fill="#e2e8f0" stroke="#94a3b8"/><line x1="10" y1="9" x2="50" y2="9" stroke="#ef4444" stroke-width="1.5"/><line x1="10" y1="31" x2="50" y2="31" stroke="#3b82f6" stroke-width="1.5"/><rect x="10" y="18" width="40" height="4" fill="#cbd5e1"/></svg>`;
    case 'breadboard-full':
      return `<svg viewBox="0 0 60 40"><rect x="2" y="5" width="56" height="30" rx="3" fill="#e2e8f0" stroke="#94a3b8"/><line x1="5" y1="9" x2="55" y2="9" stroke="#ef4444" stroke-width="1.5"/><line x1="5" y1="31" x2="55" y2="31" stroke="#3b82f6" stroke-width="1.5"/><rect x="5" y="18" width="50" height="4" fill="#cbd5e1"/><text x="30" y="16" text-anchor="middle" font-size="6.5" fill="#475569" font-family="monospace">830</text></svg>`;
    case 'led':
      return `<svg viewBox="0 0 40 40"><line x1="15" y1="26" x2="15" y2="37" stroke="#cbd5e1" stroke-width="2"/><line x1="25" y1="26" x2="25" y2="37" stroke="#94a3b8" stroke-width="2"/><path d="M11 26 L11 16 A9 9 0 0 1 29 16 L29 26 Z" fill="#ef4444" fill-opacity="0.7" stroke="#f87171"/></svg>`;
    case 'resistor':
      return `<svg viewBox="0 0 56 30"><line x1="2" y1="15" x2="13" y2="15" stroke="#cbd5e1" stroke-width="2"/><line x1="43" y1="15" x2="54" y2="15" stroke="#cbd5e1" stroke-width="2"/><rect x="13" y="8" width="30" height="14" rx="5" fill="#e7c89b"/><rect x="18" y="8" width="3" height="14" fill="#dc2626"/><rect x="24" y="8" width="3" height="14" fill="#dc2626"/><rect x="30" y="8" width="3" height="14" fill="#92400e"/></svg>`;
    case 'button':
      return `<svg viewBox="0 0 48 36"><rect x="10" y="6" width="28" height="24" rx="4" fill="#94a3b8"/><circle cx="24" cy="18" r="7" fill="#1e293b" stroke="#e2e8f0" stroke-width="1.5"/></svg>`;
    case 'potentiometer':
      return `<svg viewBox="0 0 48 44"><rect x="8" y="4" width="32" height="28" rx="4" fill="#1d4ed8"/><circle cx="24" cy="18" r="10" fill="#0f172a" stroke="#94a3b8"/><line x1="24" y1="18" x2="29" y2="11" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'buzzer':
      return `<svg viewBox="0 0 44 44"><circle cx="22" cy="20" r="15" fill="#181c24" stroke="#64748b" stroke-width="1.5"/><circle cx="22" cy="20" r="5" fill="#334155"/></svg>`;
    case 'servo':
      return `<svg viewBox="0 0 56 44"><rect x="8" y="10" width="40" height="26" rx="4" fill="#2563eb"/><circle cx="20" cy="22" r="7" fill="#1d4ed8"/><rect x="17" y="4" width="6" height="18" rx="3" fill="#f8fafc"/></svg>`;
    case 'led-rgb':
      return `<svg viewBox="0 0 44 40"><line x1="10" y1="26" x2="10" y2="36" stroke="#ef4444" stroke-width="2"/><line x1="18" y1="26" x2="18" y2="36" stroke="#94a3b8" stroke-width="2"/><line x1="26" y1="26" x2="26" y2="36" stroke="#22c55e" stroke-width="2"/><line x1="34" y1="26" x2="34" y2="36" stroke="#3b82f6" stroke-width="2"/><path d="M12 25 L12 15 A10 10 0 0 1 32 15 L32 25 Z" fill="url(#rgbGrad)" stroke="#cbd5e1"/><defs><linearGradient id="rgbGrad"><stop offset="0%" stop-color="#ef4444"/><stop offset="50%" stop-color="#22c55e"/><stop offset="100%" stop-color="#3b82f6"/></linearGradient></defs></svg>`;
    case 'ultrasonic':
      return `<svg viewBox="0 0 56 38"><rect x="4" y="6" width="48" height="26" rx="3" fill="#1d4ed8"/><circle cx="17" cy="19" r="8" fill="#cbd5e1"/><circle cx="17" cy="19" r="5" fill="#334155"/><circle cx="39" cy="19" r="8" fill="#cbd5e1"/><circle cx="39" cy="19" r="5" fill="#334155"/></svg>`;
    case 'dht':
      return `<svg viewBox="0 0 44 40"><rect x="8" y="4" width="28" height="28" rx="3" fill="#0284c7" stroke="#38bdf8"/><rect x="13" y="9" width="6" height="5" fill="#0c4a6e"/><rect x="23" y="9" width="6" height="5" fill="#0c4a6e"/><rect x="13" y="17" width="6" height="5" fill="#0c4a6e"/><rect x="23" y="17" width="6" height="5" fill="#0c4a6e"/></svg>`;
    case 'moisture':
      return `<svg viewBox="0 0 44 42"><rect x="8" y="4" width="28" height="12" rx="2" fill="#1e293b" stroke="#64748b"/><path d="M11 16 L11 35 L15 39 L19 35 L19 16 Z" fill="#ca8a04"/><path d="M25 16 L25 35 L29 39 L33 35 L33 16 Z" fill="#ca8a04"/></svg>`;
    case 'lcd-i2c':
      return `<svg viewBox="0 0 60 36"><rect x="3" y="4" width="54" height="28" rx="3" fill="#15803d"/><rect x="8" y="8" width="44" height="20" rx="2" fill="#65a30d" stroke="#0f172a"/><text x="12" y="21" font-size="7" fill="#0f172a" font-family="monospace">LCD 16x2</text></svg>`;
    case 'ldr':
      return `<svg viewBox="0 0 40 40"><line x1="15" y1="26" x2="15" y2="36" stroke="#94a3b8" stroke-width="2"/><line x1="25" y1="26" x2="25" y2="36" stroke="#94a3b8" stroke-width="2"/><circle cx="20" cy="16" r="10" fill="#d97706" stroke="#fbbf24"/><path d="M14 14 L26 14 L14 17 L26 17 L14 20 L26 20" fill="none" stroke="#7c2d12" stroke-width="1.4"/></svg>`;
    case 'pir':
      return `<svg viewBox="0 0 44 40"><rect x="6" y="6" width="32" height="26" rx="3" fill="#15803d"/><circle cx="22" cy="19" r="10" fill="#f8fafc" stroke="#94a3b8"/><circle cx="22" cy="19" r="6" fill="none" stroke="#cbd5e1"/></svg>`;
    case 'relay':
      return `<svg viewBox="0 0 54 40"><rect x="5" y="6" width="44" height="28" rx="3" fill="#166534"/><rect x="9" y="10" width="24" height="20" rx="2" fill="#2563eb"/><circle cx="41" cy="20" r="3.5" fill="#ef4444"/></svg>`;
    case 'dc-motor':
      return `<svg viewBox="0 0 44 44"><circle cx="22" cy="20" r="14" fill="#64748b" stroke="#94a3b8"/><rect x="19" y="9" width="6" height="22" rx="2" fill="#facc15"/><rect x="11" y="17" width="22" height="6" rx="2" fill="#facc15"/><circle cx="22" cy="20" r="3" fill="#0f172a"/></svg>`;
    case 'slide-switch':
      return `<svg viewBox="0 0 48 34"><rect x="8" y="8" width="32" height="16" rx="3" fill="#475569"/><rect x="13" y="12" width="22" height="8" rx="1.5" fill="#0f172a"/><rect x="14" y="13" width="9" height="6" rx="1" fill="#22c55e"/></svg>`;
    case 'seven-seg':
      return `<svg viewBox="0 0 40 44"><rect x="8" y="4" width="24" height="36" rx="3" fill="#111827" stroke="#475569"/><rect x="14" y="9" width="12" height="3" fill="#ef4444"/><rect x="26" y="12" width="3" height="9" fill="#ef4444"/><rect x="14" y="21" width="12" height="3" fill="#ef4444"/><rect x="26" y="24" width="3" height="9" fill="#ef4444"/><rect x="14" y="33" width="12" height="3" fill="#ef4444"/></svg>`;
    case 'bluetooth':
      return `<svg viewBox="0 0 44 44"><rect x="6" y="4" width="32" height="32" rx="4" fill="#1e40af" stroke="#60a5fa"/><path d="M18 14 L27 23 L22 28 L22 10 L27 15 L18 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    default:
      return `<svg viewBox="0 0 40 40"><rect x="6" y="6" width="28" height="28" rx="4" fill="#007a82"/></svg>`;
  }
}
