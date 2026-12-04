/**
 * Enrutador ortogonal de cables ("Peinado de cables"):
 * Usa búsqueda A* sobre la cuadrícula GRID = 14px con:
 * - Penalización por atravesar cuerpos de componentes (rodea Arduino, servos, potenciómetros, etc.)
 * - Penalización por solapamiento con otros cables (separa carriles paralelos automáticamente)
 * - Penalización por giro (prefiere trazos limpios con el mínimo de codos)
 */

import { COMPONENT_CATALOG, GRID, getPinWorldPos, getRotationPivot, isBreadboardType, isArduinoType } from './components.js';

function getComponentWorldRect(comp) {
  const def = COMPONENT_CATALOG[comp.type];
  const rot = ((comp.rotation || 0) % 360 + 360) % 360;
  const { cx, cy } = getRotationPivot(def);
  const corners = [
    { x: 0, y: 0 },
    { x: def.width, y: 0 },
    { x: def.width, y: def.height },
    { x: 0, y: def.height },
  ].map(pt => {
    const dx = pt.x - cx;
    const dy = pt.y - cy;
    let rx = pt.x, ry = pt.y;
    if (rot === 90)       { rx = cx - dy; ry = cy + dx; }
    else if (rot === 180) { rx = cx - dx; ry = cy - dy; }
    else if (rot === 270) { rx = cx + dy; ry = cy - dx; }
    return { x: comp.x + rx, y: comp.y + ry };
  });
  return {
    minX: Math.min(...corners.map(c => c.x)),
    maxX: Math.max(...corners.map(c => c.x)),
    minY: Math.min(...corners.map(c => c.y)),
    maxY: Math.max(...corners.map(c => c.y)),
  };
}

function simplifyCorners(path) {
  if (path.length <= 2) return [];
  const corners = [];
  for (let i = 1; i < path.length - 1; i++) {
    const prev = path[i - 1];
    const cur = path[i];
    const next = path[i + 1];
    const dx1 = Math.sign(cur.x - prev.x);
    const dy1 = Math.sign(cur.y - prev.y);
    const dx2 = Math.sign(next.x - cur.x);
    const dy2 = Math.sign(next.y - cur.y);
    if (dx1 !== dx2 || dy1 !== dy2) {
      corners.push({ x: cur.x * GRID, y: cur.y * GRID });
    }
  }
  return corners;
}

function buildObstacleMap(circuit) {
  const obs = new Map(); // "gx,gy" -> extra cost
  for (const comp of circuit.components) {
    if (isBreadboardType(comp.type)) continue;
    const rect = getComponentWorldRect(comp);
    // Margen interior para no bloquear los propios pines del borde
    const isBoard = isArduinoType(comp.type);
    const inset = isBoard ? GRID : Math.round(GRID * 0.4);
    const gx0 = Math.ceil((rect.minX + inset) / GRID);
    const gx1 = Math.floor((rect.maxX - inset) / GRID);
    const gy0 = Math.ceil((rect.minY + inset) / GRID);
    const gy1 = Math.floor((rect.maxY - inset) / GRID);
    const penalty = isBoard ? 28 : 18;
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gy = gy0; gy <= gy1; gy++) {
        const k = `${gx},${gy}`;
        obs.set(k, Math.max(obs.get(k) || 0, penalty));
      }
    }
  }
  return obs;
}

function routeSingleWire(p1, p2, bounds, obstacleCost, usedCells) {
  const sx = Math.round(p1.x / GRID);
  const sy = Math.round(p1.y / GRID);
  const tx = Math.round(p2.x / GRID);
  const ty = Math.round(p2.y / GRID);

  if (sx === tx && sy === ty) return [];

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  // Estado: "x,y,dirIdx" (dirIdx = 4 para el origen sin dirección)
  const startKey = `${sx},${sy},4`;
  const gScore = new Map([[startKey, 0]]);
  const cameFrom = new Map();
  const closed = new Set();

  // Min-heap ligero para A* rápido
  const heap = [{ key: startKey, x: sx, y: sy, dir: 4, f: Math.abs(tx - sx) + Math.abs(ty - sy) }];
  const push = (item) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].f <= heap[i].f) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      while (true) {
        let s = i;
        const l = i * 2 + 1;
        const r = i * 2 + 2;
        if (l < heap.length && heap[l].f < heap[s].f) s = l;
        if (r < heap.length && heap[r].f < heap[s].f) s = r;
        if (s === i) break;
        [heap[s], heap[i]] = [heap[i], heap[s]];
        i = s;
      }
    }
    return top;
  };

  let goalKey = null;
  let expansions = 0;
  const maxExpansions = 6500;

  while (heap.length > 0 && expansions++ < maxExpansions) {
    const cur = pop();
    if (closed.has(cur.key)) continue;
    closed.add(cur.key);

    if (cur.x === tx && cur.y === ty) {
      goalKey = cur.key;
      break;
    }

    const curG = gScore.get(cur.key);

    for (let d = 0; d < 4; d++) {
      const nx = cur.x + dirs[d][0];
      const ny = cur.y + dirs[d][1];
      if (nx < bounds.minX || nx > bounds.maxX || ny < bounds.minY || ny > bounds.maxY) continue;

      const nKey = `${nx},${ny},${d}`;
      if (closed.has(nKey)) continue;

      const cellKey = `${nx},${ny}`;
      const isGoal = nx === tx && ny === ty;
      let stepCost = 1;
      if (cur.dir !== 4 && cur.dir !== d) stepCost += 1.6; // Penalizar giros innecesarios
      if (!isGoal) {
        stepCost += obstacleCost.get(cellKey) || 0;
        const used = usedCells.get(cellKey) || 0;
        if (used > 0) stepCost += used * 6.5; // Separar carriles paralelos
      }

      const tentativeG = curG + stepCost;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        gScore.set(nKey, tentativeG);
        cameFrom.set(nKey, cur.key);
        const h = Math.abs(tx - nx) + Math.abs(ty - ny);
        push({ key: nKey, x: nx, y: ny, dir: d, f: tentativeG + h });
      }
    }
  }

  if (!goalKey) {
    // Fallback ortogonal simple en L si no convergió
    if (sx !== tx && sy !== ty) return [{ x: tx * GRID, y: sy * GRID }];
    return [];
  }

  const path = [];
  let k = goalKey;
  while (k) {
    const [xs, ys] = k.split(',');
    path.push({ x: parseInt(xs, 10), y: parseInt(ys, 10) });
    k = cameFrom.get(k);
  }
  path.reverse();

  // Registrar celdas ocupadas para que los siguientes cables tomen carriles paralelos
  for (let i = 1; i < path.length - 1; i++) {
    const ck = `${path[i].x},${path[i].y}`;
    usedCells.set(ck, (usedCells.get(ck) || 0) + 1);
  }

  return simplifyCorners(path);
}

function computeGridBounds(circuit) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of circuit.components) {
    const r = getComponentWorldRect(c);
    minX = Math.min(minX, r.minX);
    minY = Math.min(minY, r.minY);
    maxX = Math.max(maxX, r.maxX);
    maxY = Math.max(maxY, r.maxY);
  }
  if (!Number.isFinite(minX)) {
    return { minX: -10, minY: -10, maxX: 60, maxY: 60 };
  }
  const margin = 8; // 8 celdas de margen exterior para rodear placas
  return {
    minX: Math.floor(minX / GRID) - margin,
    minY: Math.floor(minY / GRID) - margin,
    maxX: Math.ceil(maxX / GRID) + margin,
    maxY: Math.ceil(maxY / GRID) + margin,
  };
}

function getWireEndpoints(circuit, wire) {
  const c1 = circuit.getComponent(wire.from.compId);
  const c2 = circuit.getComponent(wire.to.compId);
  if (!c1 || !c2) return null;
  const p1Def = COMPONENT_CATALOG[c1.type].pins.find(p => p.id === wire.from.pinId);
  const p2Def = COMPONENT_CATALOG[c2.type].pins.find(p => p.id === wire.to.pinId);
  if (!p1Def || !p2Def) return null;
  return {
    p1: getPinWorldPos(c1, p1Def),
    p2: getPinWorldPos(c2, p2Def),
  };
}

/**
 * Peina todos los cables del circuito (empezando por los más cortos para minimizar cruces).
 */
export function autoRouteAllWires(circuit) {
  const bounds = computeGridBounds(circuit);
  const obstacleCost = buildObstacleMap(circuit);
  const usedCells = new Map();

  const items = circuit.wires
    .map(wire => {
      const ep = getWireEndpoints(circuit, wire);
      if (!ep) return null;
      const dist = Math.abs(ep.p1.x - ep.p2.x) + Math.abs(ep.p1.y - ep.p2.y);
      return { wire, ep, dist };
    })
    .filter(Boolean)
    .sort((a, b) => a.dist - b.dist);

  for (const item of items) {
    item.wire.points = routeSingleWire(item.ep.p1, item.ep.p2, bounds, obstacleCost, usedCells);
  }
}

/**
 * Peina un único cable respetando los demás cables existentes como carriles ocupados.
 */
export function autoRouteSingleWire(circuit, targetWire) {
  const ep = getWireEndpoints(circuit, targetWire);
  if (!ep) return;
  const bounds = computeGridBounds(circuit);
  const obstacleCost = buildObstacleMap(circuit);
  const usedCells = new Map();

  // Marcar celdas ocupadas por otros cables
  for (const w of circuit.wires) {
    if (w.id === targetWire.id) continue;
    const wep = getWireEndpoints(circuit, w);
    if (!wep) continue;
    const pts = [wep.p1, ...(w.points || []), wep.p2];
    for (let i = 0; i < pts.length - 1; i++) {
      const x0 = Math.round(pts[i].x / GRID);
      const y0 = Math.round(pts[i].y / GRID);
      const x1 = Math.round(pts[i + 1].x / GRID);
      const y1 = Math.round(pts[i + 1].y / GRID);
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let s = 1; s < steps; s++) {
        const gx = Math.round(x0 + ((x1 - x0) * s) / steps);
        const gy = Math.round(y0 + ((y1 - y0) * s) / steps);
        const ck = `${gx},${gy}`;
        usedCells.set(ck, (usedCells.get(ck) || 0) + 1);
      }
    }
  }

  targetWire.points = routeSingleWire(ep.p1, ep.p2, bounds, obstacleCost, usedCells);
}
