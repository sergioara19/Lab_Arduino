/**
 * Lienzo interactivo SVG:
 * - Pan y Zoom suaves.
 * - Arrastre de componentes ajustado a la cuadrícula (14px).
 * - Cableado clic-a-clic entre pines con vista previa en vivo.
 * - Interacción directa con pulsadores y potenciómetros.
 * - Actualización en vivo de LEDs, LEDs del Arduino, Buzzer y Servomotor.
 */

import { COMPONENT_CATALOG, GRID, getPinWorldPos, getRotationPivot, isBreadboardType } from '../engine/components.js';
import { autoRouteSingleWire } from '../engine/wire-router.js';
import { renderComponentBody, svgEl } from './svg-components.js';

export class CircuitCanvas {
  constructor(svgElement, tooltipEl, circuit, callbacks = {}) {
    this.svg = svgElement;
    this.tooltip = tooltipEl;
    this.circuit = circuit;
    this.cb = callbacks; // { onSelect, onCircuitChange, onLiveInput }

    this.viewport = svgElement.querySelector('#viewport');
    this.layerBoards = svgElement.querySelector('#layer-boards');
    this.layerBoardPins = svgElement.querySelector('#layer-board-pins');
    this.layerComponents = svgElement.querySelector('#layer-components');
    this.layerWires = svgElement.querySelector('#layer-wires');
    this.layerPins = svgElement.querySelector('#layer-pins');
    this.layerOverlay = svgElement.querySelector('#layer-overlay');

    this.pan = { x: 40, y: 30 };
    this.zoom = 1;
    this.wireColor = '#22c55e';

    this.selected = null; // { kind: 'component'|'wire', id }
    this.wireDraft = null; // { from: { compId, pinId, x, y }, previewPath }
    this.compRefs = new Map(); // compId -> { g, parts }
    this.wireRefs = new Map(); // wireId -> g
    this.lastSolution = null;

    this._drag = null;
    this._panDrag = null;
    this._potDrag = null;
    this._handleDrag = null;
    this._spaceDown = false;

    this._bindEvents();
    this._applyTransform();
  }

  _applyTransform() {
    this.viewport.setAttribute('transform', `translate(${this.pan.x} ${this.pan.y}) scale(${this.zoom})`);
  }

  screenToWorld(clientX, clientY) {
    const rect = this.svg.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.pan.x) / this.zoom,
      y: (clientY - rect.top - this.pan.y) / this.zoom,
    };
  }

  zoomBy(factor, clientX = null, clientY = null) {
    const rect = this.svg.getBoundingClientRect();
    const cx = clientX !== null ? clientX - rect.left : rect.width / 2;
    const cy = clientY !== null ? clientY - rect.top : rect.height / 2;
    const newZoom = Math.max(0.45, Math.min(2.4, this.zoom * factor));
    const ratio = newZoom / this.zoom;
    this.pan.x = cx - (cx - this.pan.x) * ratio;
    this.pan.y = cy - (cy - this.pan.y) * ratio;
    this.zoom = newZoom;
    this._applyTransform();
  }

  fitView() {
    if (this.circuit.components.length === 0) {
      this.pan = { x: 40, y: 30 };
      this.zoom = 1;
      this._applyTransform();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of this.circuit.components) {
      const def = COMPONENT_CATALOG[c.type];
      minX = Math.min(minX, c.x);
      minY = Math.min(minY, c.y);
      maxX = Math.max(maxX, c.x + def.width);
      maxY = Math.max(maxY, c.y + def.height);
    }
    const rect = this.svg.getBoundingClientRect();
    const pad = 48;
    const w = Math.max(100, maxX - minX);
    const h = Math.max(100, maxY - minY);
    this.zoom = Math.max(0.55, Math.min(1.25, Math.min((rect.width - pad * 2) / w, (rect.height - pad * 2) / h)));
    this.pan.x = (rect.width - w * this.zoom) / 2 - minX * this.zoom;
    this.pan.y = (rect.height - h * this.zoom) / 2 - minY * this.zoom;
    this._applyTransform();
  }

  select(sel) {
    this.selected = sel;
    for (const [id, ref] of this.compRefs.entries()) {
      ref.g.classList.toggle('selected', sel?.kind === 'component' && sel.id === id);
    }
    for (const [id, g] of this.wireRefs.entries()) {
      g.classList.toggle('selected', sel?.kind === 'wire' && sel.id === id);
    }
    this._renderWireHandles();
    this.cb.onSelect?.(sel);
  }

  cancelWireDraft() {
    if (this.wireDraft) {
      this.wireDraft.previewGroup?.remove();
      this.wireDraft = null;
      this.svg.querySelectorAll('.pin-hotspot.wire-start').forEach(el => el.classList.remove('wire-start'));
    }
  }

  /**
   * Señala visualmente uno o varios pines del Arduino con anillos pulsantes (usado por el Tutor).
   */
  highlightArduinoPins(pinIds = [], durationMs = 4500) {
    this.layerOverlay.querySelectorAll('.tutor-pin-beacon').forEach(el => el.remove());
    if (this._beaconTimer) {
      clearTimeout(this._beaconTimer);
      this._beaconTimer = null;
    }
    const arduino = this.circuit.getArduino();
    if (!arduino || !pinIds.length) return;
    const def = COMPONENT_CATALOG[arduino.type];

    for (const pid of pinIds) {
      const pinDef = def.pins.find(p => p.id === String(pid));
      if (!pinDef) continue;
      const pos = getPinWorldPos(arduino, pinDef);
      const g = svgEl('g', { class: 'tutor-pin-beacon', style: 'pointer-events:none;' }, this.layerOverlay);
      svgEl('circle', {
        class: 'beacon-pulse',
        cx: pos.x,
        cy: pos.y,
        r: 9,
      }, g);
      svgEl('circle', {
        cx: pos.x,
        cy: pos.y,
        r: 5.5,
        fill: 'none',
        stroke: '#facc15',
        'stroke-width': 2,
      }, g);
    }

    this._beaconTimer = setTimeout(() => {
      this.layerOverlay.querySelectorAll('.tutor-pin-beacon').forEach(el => el.remove());
      this._beaconTimer = null;
    }, durationMs);
  }

  render() {
    this.cancelWireDraft();
    this.layerBoards.innerHTML = '';
    this.layerBoardPins.innerHTML = '';
    this.layerComponents.innerHTML = '';
    this.layerWires.innerHTML = '';
    this.layerPins.innerHTML = '';
    this.compRefs.clear();
    this.wireRefs.clear();

    // 1. Renderizar componentes (boards debajo; Arduino Nano y componentes encima para poder encajar Nano en protoboard)
    for (const comp of this.circuit.components) {
      const def = COMPONENT_CATALOG[comp.type];
      const layer = (def.category === 'board' && comp.type !== 'arduino-nano') ? this.layerBoards : this.layerComponents;
      const g = svgEl('g', {
        class: `comp-group${this.selected?.kind === 'component' && this.selected.id === comp.id ? ' selected' : ''}`,
        'data-comp-id': comp.id,
      }, layer);

      this._setCompTransform(g, comp);
      const parts = renderComponentBody(comp, g);
      // Etiqueta personalizada del componente (si el usuario le puso nombre)
      if (comp.props?.label && comp.props.label.trim()) {
        const lblText = comp.props.label.trim();
        const badgeW = Math.max(36, lblText.length * 6.2 + 12);
        const bx = def.width / 2 - badgeW / 2;
        const by = -17;
        const badgeG = svgEl('g', { class: 'comp-custom-label', style: 'pointer-events:none;' }, g);
        svgEl('rect', {
          x: bx, y: by, width: badgeW, height: 14, rx: 4,
          fill: '#0f172a', stroke: '#00b8a9', 'stroke-width': 1, opacity: 0.92,
        }, badgeG);
        const bt = svgEl('text', {
          x: def.width / 2, y: by + 10, 'text-anchor': 'middle',
          fill: '#e6edf7', 'font-size': 8.5, 'font-weight': '600', 'font-family': 'sans-serif',
        }, badgeG);
        bt.textContent = lblText;
      }
      this.compRefs.set(comp.id, { g, parts });

      // Eventos interactivos específicos (pulsador y potenciómetro)
      if (comp.type === 'button' && parts.cap) {
        parts.cap.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          comp.props.pressed = true;
          parts.cap.setAttribute('fill', '#ef4444');
          this.cb.onLiveInput?.();
          const release = () => {
            comp.props.pressed = false;
            parts.cap.setAttribute('fill', '#1e293b');
            this.cb.onLiveInput?.();
            window.removeEventListener('pointerup', release);
          };
          window.addEventListener('pointerup', release);
        });
      }

      if (comp.type === 'potentiometer' && parts.dialGroup) {
        parts.dialGroup.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          this.select({ kind: 'component', id: comp.id });
          this._potDrag = {
            comp,
            parts,
            startY: e.clientY,
            startVal: Number(comp.props.value ?? 0.5),
          };
        });
      }

      if (comp.type === 'slide-switch' && parts.knob) {
        const toggleSwitch = (e) => {
          e.stopPropagation();
          comp.props.position = comp.props.position === 'right' ? 'left' : 'right';
          this.render();
          this.cb.onLiveInput?.();
        };
        parts.knob.addEventListener('pointerdown', toggleSwitch);
        parts.body.addEventListener('dblclick', toggleSwitch);
      }

      if (comp.type === 'pir' && parts.dome) {
        parts.dome.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          comp.props.motion = !comp.props.motion;
          this.select({ kind: 'component', id: comp.id });
          this.render();
          this.cb.onLiveInput?.();
        });
      }

      // Arrastre de componente
      g.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || this._spaceDown) return;
        e.stopPropagation();
        this.select({ kind: 'component', id: comp.id });
        const pt = this.screenToWorld(e.clientX, e.clientY);
        this._drag = {
          comp,
          offsetX: pt.x - comp.x,
          offsetY: pt.y - comp.y,
          moved: false,
        };
      });
    }

    // 2. Renderizar cables
    for (const wire of this.circuit.wires) {
      this._renderWire(wire);
    }

    // 3. Renderizar hotspots de pines encima de todo
    for (const comp of this.circuit.components) {
      const def = COMPONENT_CATALOG[comp.type];
      for (const pin of def.pins) {
        const pos = getPinWorldPos(comp, pin);
        const isBB = isBreadboardType(comp.type);
        const targetPinLayer = isBB ? this.layerBoardPins : this.layerPins;
        const circle = svgEl('circle', {
          class: 'pin-hotspot',
          cx: pos.x,
          cy: pos.y,
          r: isBB ? 2.6 : 4.0,
          fill: isBB ? '#526075' : '#0f172a',
          stroke: isBB ? '#94a3b8' : '#f8fafc',
          'stroke-width': isBB ? 0.6 : 1.2,
          'data-comp-id': comp.id,
          'data-pin-id': pin.id,
        }, targetPinLayer);

        circle.addEventListener('pointerenter', (e) => {
          this._showPinTooltip(comp, pin, e.clientX, e.clientY);
        });
        circle.addEventListener('pointermove', (e) => {
          this._showPinTooltip(comp, pin, e.clientX, e.clientY);
        });
        circle.addEventListener('pointerleave', () => {
          this.tooltip.classList.add('hidden');
        });
        circle.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          this._handlePinClick(comp, pin, pos, circle);
        });
      }
    }

    // 4. Renderizar controles de codos del cable seleccionado
    this._renderWireHandles();
  }

  _setCompTransform(g, comp) {
    const def = COMPONENT_CATALOG[comp.type];
    const rot = comp.rotation || 0;
    const { cx, cy } = getRotationPivot(def);
    g.setAttribute('transform', `translate(${comp.x} ${comp.y}) rotate(${rot} ${cx} ${cy})`);
  }

  /**
   * Genera una polilínea SVG con esquinas suavemente redondeadas (estilo cable puente peinado).
   */
  _wirePathFromPoints(pts) {
    if (pts.length < 2) return '';
    if (pts.length === 2) {
      return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;
    }
    const radius = 6;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const next = pts[i + 1];
      const v1x = prev.x - cur.x;
      const v1y = prev.y - cur.y;
      const v2x = next.x - cur.x;
      const v2y = next.y - cur.y;
      const len1 = Math.hypot(v1x, v1y);
      const len2 = Math.hypot(v2x, v2y);
      if (len1 < 1 || len2 < 1) {
        d += ` L ${cur.x} ${cur.y}`;
        continue;
      }
      const r = Math.min(radius, len1 / 2, len2 / 2);
      const p1x = cur.x + (v1x / len1) * r;
      const p1y = cur.y + (v1y / len1) * r;
      const p2x = cur.x + (v2x / len2) * r;
      const p2y = cur.y + (v2y / len2) * r;
      d += ` L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${cur.x} ${cur.y} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return d;
  }

  _getWireAllPoints(wire) {
    const c1 = this.circuit.getComponent(wire.from.compId);
    const c2 = this.circuit.getComponent(wire.to.compId);
    if (!c1 || !c2) return null;
    const p1Def = COMPONENT_CATALOG[c1.type].pins.find(p => p.id === wire.from.pinId);
    const p2Def = COMPONENT_CATALOG[c2.type].pins.find(p => p.id === wire.to.pinId);
    if (!p1Def || !p2Def) return null;
    const p1 = getPinWorldPos(c1, p1Def);
    const p2 = getPinWorldPos(c2, p2Def);
    return [p1, ...(wire.points || []), p2];
  }

  _renderWire(wire) {
    const pts = this._getWireAllPoints(wire);
    if (!pts) return;
    const d = this._wirePathFromPoints(pts);

    const g = svgEl('g', {
      class: `wire-group${this.selected?.kind === 'wire' && this.selected.id === wire.id ? ' selected' : ''}`,
      'data-wire-id': wire.id,
    }, this.layerWires);

    svgEl('path', { class: 'wire-path wire-outline', d, stroke: '#0a0d12', 'stroke-width': 5.5, opacity: 0.6 }, g);
    svgEl('path', { class: 'wire-path wire-core', d, stroke: wire.color, 'stroke-width': 3.2 }, g);
    const hit = svgEl('path', { class: 'wire-hit', d }, g);

    hit.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.wireDraft) return;
      e.stopPropagation();
      this.select({ kind: 'wire', id: wire.id });
    });

    // Doble clic sobre el cable inserta un nuevo codo arrastrable en ese segmento
    hit.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const pt = this.screenToWorld(e.clientX, e.clientY);
      const snapped = {
        x: Math.round(pt.x / GRID) * GRID,
        y: Math.round(pt.y / GRID) * GRID,
      };
      const allPts = this._getWireAllPoints(wire);
      if (!allPts) return;
      let bestSeg = 0;
      let bestDist = Infinity;
      for (let i = 0; i < allPts.length - 1; i++) {
        const dist = this._distToSegment(pt, allPts[i], allPts[i + 1]);
        if (dist < bestDist) {
          bestDist = dist;
          bestSeg = i;
        }
      }
      if (!wire.points) wire.points = [];
      wire.points.splice(bestSeg, 0, snapped);
      this.select({ kind: 'wire', id: wire.id });
      this.render();
      this.cb.onCircuitChange?.();
    });

    this.wireRefs.set(wire.id, g);
  }

  _distToSegment(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }

  _renderWireHandles() {
    this.layerOverlay.querySelectorAll('.wire-handles-group').forEach(el => el.remove());
    if (this.selected?.kind !== 'wire') return;
    const wire = this.circuit.wires.find(w => w.id === this.selected.id);
    if (!wire || !wire.points || wire.points.length === 0) return;

    const hg = svgEl('g', { class: 'wire-handles-group' }, this.layerOverlay);
    wire.points.forEach((pt, idx) => {
      const handle = svgEl('circle', {
        class: 'wire-handle',
        cx: pt.x,
        cy: pt.y,
        r: 5,
        fill: '#facc15',
        stroke: '#0f172a',
        'stroke-width': 1.8,
        style: 'cursor: move;',
      }, hg);

      handle.addEventListener('pointerdown', (e) => {
        if (e.button === 2) {
          // Clic derecho elimina este codo
          e.stopPropagation();
          wire.points.splice(idx, 1);
          this.render();
          this.cb.onCircuitChange?.();
          return;
        }
        if (e.button !== 0) return;
        e.stopPropagation();
        this._handleDrag = { wire, idx, handle };
      });

      handle.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        wire.points.splice(idx, 1);
        this.render();
        this.cb.onCircuitChange?.();
      });
    });
  }

  _updateWireDraftPreview(cursorPt) {
    if (!this.wireDraft) return;
    const snapped = {
      x: Math.round(cursorPt.x / GRID) * GRID,
      y: Math.round(cursorPt.y / GRID) * GRID,
    };
    const pts = [
      { x: this.wireDraft.from.x, y: this.wireDraft.from.y },
      ...this.wireDraft.points,
      snapped,
    ];
    this.wireDraft.previewPath.setAttribute('d', this._wirePathFromPoints(pts));
    // Renderizar puntitos en los codos intermedios colocados
    this.wireDraft.dotsGroup.innerHTML = '';
    for (const p of this.wireDraft.points) {
      svgEl('circle', {
        cx: p.x, cy: p.y, r: 3.5, fill: '#facc15', stroke: '#0f172a', 'stroke-width': 1.2,
      }, this.wireDraft.dotsGroup);
    }
  }

  _handlePinClick(comp, pin, pos, circleEl) {
    if (!this.wireDraft) {
      circleEl.classList.add('wire-start');
      const previewGroup = svgEl('g', { style: 'pointer-events:none;' }, this.layerOverlay);
      const previewPath = svgEl('path', {
        class: 'wire-path',
        d: `M ${pos.x} ${pos.y} L ${pos.x} ${pos.y}`,
        stroke: this.wireColor,
        'stroke-width': 3,
        'stroke-dasharray': '5 4',
        opacity: 0.9,
      }, previewGroup);
      const dotsGroup = svgEl('g', {}, previewGroup);
      this.wireDraft = {
        from: { compId: comp.id, pinId: pin.id, x: pos.x, y: pos.y },
        points: [],
        previewGroup,
        previewPath,
        dotsGroup,
      };
    } else {
      const from = this.wireDraft.from;
      const manualPoints = [...this.wireDraft.points];
      const to = { compId: comp.id, pinId: pin.id };
      this.cancelWireDraft();
      const created = this.circuit.addWire(from, to, this.wireColor, null, manualPoints);
      if (created) {
        // Si el usuario conectó directo sin poner codos manuales, peinamos automáticamente el cable
        if (manualPoints.length === 0) {
          autoRouteSingleWire(this.circuit, created);
        }
        this.render();
        this.select({ kind: 'wire', id: created.id });
        this.cb.onCircuitChange?.();
      }
    }
  }

  _showPinTooltip(comp, pin, clientX, clientY) {
    const rect = this.svg.parentElement.getBoundingClientRect();
    let extra = '';
    if (this.lastSolution) {
      const key = this.lastSolution.pinKey(comp.id, pin.id);
      const root = this.lastSolution.uf.find(key);
      if (this.lastSolution.nodeVoltage.has(root)) {
        const v = this.lastSolution.nodeVoltage.get(root);
        extra = ` · ${v.toFixed(2)} V`;
      }
    }
    const compName = comp.props?.label?.trim();
    this.tooltip.textContent = `${compName ? compName + ' · ' : ''}${pin.label}${extra}`;
    this.tooltip.style.left = `${clientX - rect.left + 12}px`;
    this.tooltip.style.top = `${clientY - rect.top - 26}px`;
    this.tooltip.classList.remove('hidden');
  }

  /**
   * Actualiza los estados visuales en vivo (LEDs, Arduino ON/L/TX/RX, Buzzer, Servo, Cortocircuitos).
   */
  updateLiveVisuals(solution, hw, simTimeMs) {
    this.lastSolution = solution;

    // 1. Arduino integrado
    const arduino = this.circuit.getArduino();
    if (arduino && this.compRefs.has(arduino.id)) {
      const { parts } = this.compRefs.get(arduino.id);
      parts.ledOn.setAttribute('opacity', hw.powered ? '1' : '0.2');
      const p13 = hw.pins['13'];
      const lLit = hw.powered && p13 && (p13.outputValue > 0.1 || p13.inputVoltage > 2.5);
      parts.ledL.setAttribute('opacity', lLit ? '1' : '0.2');
      parts.ledTx.setAttribute('opacity', hw.powered && simTimeMs < hw.txLedUntil ? '1' : '0.2');
      parts.ledRx.setAttribute('opacity', hw.powered && simTimeMs < hw.rxLedUntil ? '1' : '0.2');
    }

    // 2. Componentes activos
    for (const comp of this.circuit.components) {
      const ref = this.compRefs.get(comp.id);
      if (!ref) continue;
      const st = solution.componentStates[comp.id];
      if (!st) continue;

      if (comp.type === 'led') {
        const b = st.brightness || 0;
        ref.parts.glow.setAttribute('opacity', (b * 0.95).toFixed(2));
        ref.parts.dome.setAttribute('fill-opacity', (0.35 + b * 0.65).toFixed(2));
        ref.parts.warnBadge.setAttribute('visibility', st.warning ? 'visible' : 'hidden');
      } else if (comp.type === 'buzzer') {
        ref.parts.waves.setAttribute('visibility', st.active ? 'visible' : 'hidden');
      } else if (comp.type === 'servo') {
        const deg = Math.round(st.angle ?? 90);
        // 0° -> -90°, 90° -> 0°, 180° -> +90°
        ref.parts.arm.setAttribute('transform', `rotate(${deg - 90} 28 28)`);
        ref.parts.degTxt.textContent = `${deg}°`;
      } else if (comp.type === 'led-rgb') {
        const r = Math.round((st.r || 0) * 255);
        const g = Math.round((st.g || 0) * 255);
        const b = Math.round((st.b || 0) * 255);
        const bright = st.brightness || 0;
        const rgb = bright > 0.03 ? `rgb(${r}, ${g}, ${b})` : '#cbd5e1';
        ref.parts.dome.setAttribute('fill', rgb);
        ref.parts.dome.setAttribute('fill-opacity', (0.65 + bright * 0.35).toFixed(2));
        ref.parts.glow.setAttribute('fill', rgb);
        ref.parts.glow.setAttribute('opacity', (bright * 0.95).toFixed(2));
      } else if (comp.type === 'lcd-i2c') {
        const lit = st.backlight;
        const bgColor = ref.parts.isBlue
          ? (lit ? '#2563eb' : '#172554')
          : (lit ? '#84cc16' : '#365314');
        ref.parts.screenBg.setAttribute('fill', bgColor);
        ref.parts.line0.textContent = st.powered ? (st.lines?.[0] || '') : '';
        ref.parts.line1.textContent = st.powered ? (st.lines?.[1] || '') : '';
      } else if (comp.type === 'relay') {
        ref.parts.led.setAttribute('opacity', st.active ? '1' : '0.2');
        ref.parts.stateTxt.textContent = st.active ? 'NO' : 'NC';
      } else if (comp.type === 'dc-motor') {
        const spd = st.speed || 0;
        comp._motorAngle = ((comp._motorAngle || 0) + spd * 14) % 360;
        ref.parts.rotor.setAttribute('transform', `rotate(${comp._motorAngle.toFixed(1)} 35 30)`);
        ref.parts.rpmTxt.textContent = `${st.rpm || 0} RPM`;
      } else if (comp.type === 'seven-seg') {
        for (const [seg, el] of Object.entries(ref.parts.segEls)) {
          el.setAttribute('fill', st.segs?.[seg] ? '#ef4444' : '#2a1a1f');
        }
      } else if (comp.type === 'bluetooth') {
        // Parpadeo lento cuando está emparejado, rápido cuando busca conexión
        const period = st.paired ? 1400 : 350;
        const lit = st.powered && ((simTimeMs % period) < (period * 0.45));
        ref.parts.led.setAttribute('fill', st.paired ? '#38bdf8' : '#ef4444');
        ref.parts.led.setAttribute('opacity', lit ? '1' : '0.25');
      }
    }

    // 3. Cables en cortocircuito
    for (const [wireId, g] of this.wireRefs.entries()) {
      g.classList.toggle('short-circuit', solution.shortCircuitWires.has(wireId));
    }
  }

  _bindEvents() {
    // Pan en fondo o clic derecho/medio; si estamos dibujando un cable, clic izquierdo añade un codo manual
    this.svg.addEventListener('pointerdown', (e) => {
      if (this.wireDraft && e.button === 0 && !this._spaceDown) {
        const pt = this.screenToWorld(e.clientX, e.clientY);
        const snapped = {
          x: Math.round(pt.x / GRID) * GRID,
          y: Math.round(pt.y / GRID) * GRID,
        };
        this.wireDraft.points.push(snapped);
        this._updateWireDraftPreview(snapped);
        return;
      }

      if (e.button === 1 || e.button === 2 || (e.button === 0 && (this._spaceDown || e.target.id === 'grid-bg' || e.target === this.svg))) {
        if (e.button === 0 && !this._spaceDown) {
          this.select(null);
          this.cancelWireDraft();
        }
        this._panDrag = {
          startX: e.clientX,
          startY: e.clientY,
          origPanX: this.pan.x,
          origPanY: this.pan.y,
        };
      }
    });

    this.svg.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('pointermove', (e) => {
      if (this._panDrag) {
        this.pan.x = this._panDrag.origPanX + (e.clientX - this._panDrag.startX);
        this.pan.y = this._panDrag.origPanY + (e.clientY - this._panDrag.startY);
        this._applyTransform();
        return;
      }
      if (this._handleDrag) {
        const { wire, idx } = this._handleDrag;
        const pt = this.screenToWorld(e.clientX, e.clientY);
        const nx = Math.round(pt.x / GRID) * GRID;
        const ny = Math.round(pt.y / GRID) * GRID;
        if (wire.points[idx].x !== nx || wire.points[idx].y !== ny) {
          wire.points[idx] = { x: nx, y: ny };
          this.render();
        }
        return;
      }
      if (this._potDrag) {
        const { comp, parts, startY, startVal } = this._potDrag;
        const delta = (startY - e.clientY) / 120;
        const val = Math.max(0, Math.min(1, startVal + delta));
        comp.props.value = val;
        const angle = -135 + val * 270;
        parts.pointer.setAttribute('transform', `rotate(${angle} 28 25)`);
        parts.valTxt.textContent = `${Math.round(val * 100)}%`;
        this.cb.onLiveInput?.();
        return;
      }
      if (this._drag) {
        const pt = this.screenToWorld(e.clientX, e.clientY);
        const nx = Math.round((pt.x - this._drag.offsetX) / GRID) * GRID;
        const ny = Math.round((pt.y - this._drag.offsetY) / GRID) * GRID;
        if (nx !== this._drag.comp.x || ny !== this._drag.comp.y) {
          this._drag.comp.x = nx;
          this._drag.comp.y = ny;
          this._drag.moved = true;
          this.render();
        }
        return;
      }
      if (this.wireDraft) {
        const pt = this.screenToWorld(e.clientX, e.clientY);
        this._updateWireDraftPreview(pt);
      }
    });

    window.addEventListener('pointerup', () => {
      if (this._drag?.moved || this._handleDrag) {
        this.cb.onCircuitChange?.();
      }
      this._drag = null;
      this._panDrag = null;
      this._potDrag = null;
      this._handleDrag = null;
    });

    this.svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      this.zoomBy(factor, e.clientX, e.clientY);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
        this._spaceDown = true;
      }
      if (e.key === 'Escape') {
        this.cancelWireDraft();
      }
      if (e.key === 'Backspace' && this.wireDraft && this.wireDraft.points.length > 0) {
        e.preventDefault();
        this.wireDraft.points.pop();
        const last = this.wireDraft.points[this.wireDraft.points.length - 1] || this.wireDraft.from;
        this._updateWireDraftPreview(last);
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') this._spaceDown = false;
    });
  }
}
