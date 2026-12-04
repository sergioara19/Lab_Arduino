/**
 * Modelo de datos del circuito: componentes, cables y serialización JSON.
 * 100% independiente del DOM para facilitar migración futura.
 */

import { COMPONENT_CATALOG, GRID, isArduinoType } from './components.js';

export class Circuit {
  constructor() {
    this.components = [];
    this.wires = [];
    this._idCounter = 1;
  }

  nextId(prefix) {
    return `${prefix}_${this._idCounter++}`;
  }

  addComponent(type, x, y, props = {}, id = null, rotation = 0) {
    const def = COMPONENT_CATALOG[type];
    if (!def) throw new Error(`Componente desconocido: ${type}`);
    if (def.singleton && this.components.some(c => c.type === type)) {
      return this.components.find(c => c.type === type);
    }
    const comp = {
      id: id || this.nextId(type.replace('-', '_')),
      type,
      x: Math.round(x / GRID) * GRID,
      y: Math.round(y / GRID) * GRID,
      rotation,
      props: { ...def.defaultProps, ...props },
    };
    this.components.push(comp);
    return comp;
  }

  removeComponent(id) {
    const comp = this.getComponent(id);
    if (!comp || isArduinoType(comp.type)) return false;
    this.components = this.components.filter(c => c.id !== id);
    this.wires = this.wires.filter(w => w.from.compId !== id && w.to.compId !== id);
    return true;
  }

  getComponent(id) {
    return this.components.find(c => c.id === id) || null;
  }

  getArduino() {
    return this.components.find(c => isArduinoType(c.type)) || null;
  }

  addWire(from, to, color = '#22c55e', id = null, points = []) {
    if (from.compId === to.compId && from.pinId === to.pinId) return null;
    // Evitar cables duplicados entre los mismos dos pines
    const exists = this.wires.some(
      w =>
        (w.from.compId === from.compId && w.from.pinId === from.pinId &&
         w.to.compId === to.compId && w.to.pinId === to.pinId) ||
        (w.from.compId === to.compId && w.from.pinId === to.pinId &&
         w.to.compId === from.compId && w.to.pinId === from.pinId)
    );
    if (exists) return null;

    const wire = {
      id: id || this.nextId('wire'),
      from: { compId: from.compId, pinId: from.pinId },
      to: { compId: to.compId, pinId: to.pinId },
      color,
      points: (points || []).map(p => ({ x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID })),
    };
    this.wires.push(wire);
    return wire;
  }

  removeWire(id) {
    const before = this.wires.length;
    this.wires = this.wires.filter(w => w.id !== id);
    return this.wires.length !== before;
  }

  clear() {
    this.components = [];
    this.wires = [];
    this._idCounter = 1;
  }

  toJSON(code = '') {
    return {
      version: 1,
      code,
      components: this.components.map(c => ({
        id: c.id,
        type: c.type,
        x: c.x,
        y: c.y,
        rotation: c.rotation || 0,
        props: { ...c.props },
      })),
      wires: this.wires.map(w => ({
        id: w.id,
        from: { ...w.from },
        to: { ...w.to },
        color: w.color,
        points: (w.points || []).map(p => ({ x: p.x, y: p.y })),
      })),
    };
  }

  loadJSON(data) {
    this.clear();
    let maxNum = 1;
    const trackId = id => {
      const m = String(id).match(/_(\d+)$/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10) + 1);
    };

    for (const c of data.components || []) {
      trackId(c.id);
      this.addComponent(c.type, c.x, c.y, c.props || {}, c.id, c.rotation || 0);
    }
    for (const w of data.wires || []) {
      trackId(w.id);
      this.addWire(w.from, w.to, w.color, w.id, w.points || []);
    }
    this._idCounter = Math.max(this._idCounter, maxNum);
  }
}
