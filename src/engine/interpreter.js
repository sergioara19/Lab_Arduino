/**
 * Intérprete de Arduino C++ (subset completo para prácticas y proyectos).
 * Incluye preprocesador (#define/#include), lexer, parser recursivo a AST
 * y evaluador asíncrono cooperativo (nunca bloquea el navegador).
 */

import { PIN_MODE, PWM_PINS, normalizePinName } from './electronics.js';

const OBJECT_TYPES = new Set(['Servo', 'NewPing', 'DHT', 'LiquidCrystal_I2C', 'LiquidCrystal', 'SoftwareSerial']);

const TYPE_KEYWORDS = new Set([
  'void', 'int', 'long', 'short', 'byte', 'float', 'double',
  'bool', 'boolean', 'char', 'String', 'Servo', 'NewPing', 'DHT',
  'LiquidCrystal_I2C', 'LiquidCrystal', 'SoftwareSerial',
  'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t',
  'size_t', 'word',
]);

const QUALIFIERS = new Set(['const', 'unsigned', 'signed', 'static', 'volatile']);

const KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default',
  'break', 'continue', 'return', 'true', 'false', 'sizeof',
  ...TYPE_KEYWORDS, ...QUALIFIERS,
]);

export class ArduinoError extends Error {
  constructor(message, line = null) {
    super(line ? `Línea ${line}: ${message}` : message);
    this.line = line;
  }
}

/* ===========================
 * 1. Preprocesador y Lexer
 * =========================== */

function preprocess(source) {
  const defines = new Map();
  const lines = source.split(/\r?\n/);
  const cleaned = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('#include')) {
      cleaned.push('');
      continue;
    }
    const defMatch = trimmed.match(/^#define\s+([A-Za-z_]\w*)(?:\s+(.*))?$/);
    if (defMatch) {
      const name = defMatch[1];
      let val = (defMatch[2] || '1').replace(/\/\/.*$/, '').trim();
      defines.set(name, val);
      cleaned.push('');
      continue;
    }
    if (trimmed.startsWith('#')) {
      cleaned.push('');
      continue;
    }
    cleaned.push(line);
  }

  let out = cleaned.join('\n');
  // Reemplazo seguro de macros #define fuera de cadenas
  if (defines.size > 0) {
    const names = [...defines.keys()].sort((a, b) => b.length - a.length);
    const re = new RegExp(`"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|//[^\\n]*|/\\*[\\s\\S]*?\\*/|\\b(${names.join('|')})\\b`, 'g');
    out = out.replace(re, (m, id) => (id && defines.has(id) ? defines.get(id) : m));
  }
  return out;
}

function tokenize(source) {
  const code = preprocess(source);
  const tokens = [];
  let i = 0;
  let line = 1;
  const n = code.length;

  const twoCharOps = new Set([
    '==', '!=', '<=', '>=', '&&', '||', '++', '--',
    '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>',
  ]);

  while (i < n) {
    const ch = code[i];

    if (ch === '\n') { line++; i++; continue; }
    if (/\s/.test(ch)) { i++; continue; }

    // Comentarios
    if (ch === '/' && code[i + 1] === '/') {
      while (i < n && code[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) {
        if (code[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }

    // Cadenas
    if (ch === '"') {
      const startLine = line;
      i++;
      let str = '';
      while (i < n && code[i] !== '"') {
        if (code[i] === '\\' && i + 1 < n) {
          const esc = code[i + 1];
          if (esc === 'n') str += '\n';
          else if (esc === 't') str += '\t';
          else if (esc === 'r') str += '\r';
          else str += esc;
          i += 2;
        } else {
          if (code[i] === '\n') line++;
          str += code[i++];
        }
      }
      if (i >= n) throw new ArduinoError('Cadena de texto sin cerrar (falta ")', startLine);
      i++;
      tokens.push({ type: 'STRING', value: str, line: startLine });
      continue;
    }

    // Caracteres
    if (ch === "'") {
      const startLine = line;
      i++;
      let val = '';
      if (code[i] === '\\' && i + 1 < n) {
        const esc = code[i + 1];
        val = esc === 'n' ? '\n' : esc === 't' ? '\t' : esc === '0' ? '\0' : esc;
        i += 2;
      } else {
        val = code[i++] || '';
      }
      if (code[i] !== "'") throw new ArduinoError("Carácter literal inválido (falta ')", startLine);
      i++;
      tokens.push({ type: 'NUMBER', value: val.charCodeAt(0) || 0, line: startLine });
      continue;
    }

    // Números (decimal, float, hex 0x, bin 0b)
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(code[i + 1] || ''))) {
      const start = i;
      if (ch === '0' && (code[i + 1] === 'x' || code[i + 1] === 'X')) {
        i += 2;
        while (i < n && /[0-9a-fA-F]/.test(code[i])) i++;
        const raw = code.slice(start, i);
        while (i < n && /[uUlL]/.test(code[i])) i++;
        tokens.push({ type: 'NUMBER', value: parseInt(raw, 16), line });
        continue;
      }
      if (ch === '0' && (code[i + 1] === 'b' || code[i + 1] === 'B')) {
        i += 2;
        while (i < n && /[01]/.test(code[i])) i++;
        const raw = code.slice(start + 2, i);
        tokens.push({ type: 'NUMBER', value: parseInt(raw, 2), line });
        continue;
      }
      let hasDot = false;
      while (i < n && (/[0-9]/.test(code[i]) || (!hasDot && code[i] === '.'))) {
        if (code[i] === '.') hasDot = true;
        i++;
      }
      const raw = code.slice(start, i);
      while (i < n && /[uUlLfF]/.test(code[i])) i++;
      tokens.push({ type: 'NUMBER', value: hasDot ? parseFloat(raw) : parseInt(raw, 10), line });
      continue;
    }

    // Identificadores y palabras clave
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < n && /[A-Za-z0-9_]/.test(code[i])) i++;
      const word = code.slice(start, i);
      // Literales binarios estilo Arduino B10101010
      if (/^B[01]{1,8}$/.test(word)) {
        tokens.push({ type: 'NUMBER', value: parseInt(word.slice(1), 2), line });
      } else if (KEYWORDS.has(word)) {
        tokens.push({ type: 'KEYWORD', value: word, line });
      } else {
        tokens.push({ type: 'IDENT', value: word, line });
      }
      continue;
    }

    // Operadores de 2 caracteres
    const two = code.slice(i, i + 2);
    if (twoCharOps.has(two)) {
      tokens.push({ type: 'OP', value: two, line });
      i += 2;
      continue;
    }

    // Operadores y puntuación de 1 carácter
    if ('+-*/%<>=!&|^~?:.,;()[]{}'.includes(ch)) {
      tokens.push({ type: 'OP', value: ch, line });
      i++;
      continue;
    }

    throw new ArduinoError(`Carácter inesperado '${ch}'`, line);
  }

  tokens.push({ type: 'EOF', value: null, line });
  return tokens;
}

/* ===========================
 * 2. Parser a AST
 * =========================== */

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }

  peek(offset = 0) {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  next() {
    return this.tokens[this.pos++];
  }

  matchOp(op) {
    if (this.peek().type === 'OP' && this.peek().value === op) {
      this.pos++;
      return true;
    }
    return false;
  }

  expectOp(op) {
    const t = this.peek();
    if (t.type !== 'OP' || t.value !== op) {
      throw new ArduinoError(`Se esperaba '${op}' pero se encontró '${t.value ?? 'fin de archivo'}'`, t.line);
    }
    return this.next();
  }

  matchKeyword(kw) {
    if (this.peek().type === 'KEYWORD' && this.peek().value === kw) {
      this.pos++;
      return true;
    }
    return false;
  }

  isTypeStart(offset = 0) {
    const t = this.peek(offset);
    return t.type === 'KEYWORD' && (TYPE_KEYWORDS.has(t.value) || QUALIFIERS.has(t.value));
  }

  parseTypeName() {
    let typeName = '';
    while (this.peek().type === 'KEYWORD' && QUALIFIERS.has(this.peek().value)) {
      this.next();
    }
    if (this.peek().type === 'KEYWORD' && TYPE_KEYWORDS.has(this.peek().value)) {
      typeName = this.next().value;
      // Soportar "long long", "unsigned long int", etc.
      while (this.peek().type === 'KEYWORD' && (this.peek().value === 'int' || this.peek().value === 'long')) {
        this.next();
      }
    } else {
      typeName = 'int';
    }
    // Ignorar punteros simples como char*
    while (this.matchOp('*')) {}
    return typeName;
  }

  parseProgram() {
    const body = [];
    while (this.peek().type !== 'EOF') {
      if (this.matchOp(';')) continue;
      body.push(this.parseTopLevel());
    }
    return { type: 'Program', body };
  }

  parseTopLevel() {
    if (this.isTypeStart()) {
      const save = this.pos;
      const line = this.peek().line;
      const typeName = this.parseTypeName();
      const nameTok = this.peek();
      if (nameTok.type === 'IDENT') {
        this.next();
        if (this.peek().type === 'OP' && this.peek().value === '(') {
          // Constructores de objetos globales: NewPing sonar(9, 10, 400); DHT dht(2, DHT11);
          if (OBJECT_TYPES.has(typeName)) {
            this.pos = save;
            return this.parseVarDecl(true);
          }
          return this.parseFunctionDecl(typeName, nameTok.value, line);
        }
      }
      this.pos = save;
      return this.parseVarDecl(true);
    }
    return this.parseStatement();
  }

  parseFunctionDecl(returnType, name, line) {
    this.expectOp('(');
    const params = [];
    if (!this.matchOp(')')) {
      do {
        if (this.peek().type === 'KEYWORD' && this.peek().value === 'void' && this.peek(1).value === ')') {
          this.next();
          break;
        }
        const pType = this.parseTypeName();
        this.matchOp('&');
        const pName = this.next();
        if (pName.type !== 'IDENT') {
          throw new ArduinoError('Se esperaba el nombre del parámetro', pName.line);
        }
        if (this.matchOp('[')) {
          if (this.peek().value !== ']') this.parseExpression();
          this.expectOp(']');
        }
        params.push({ name: pName.value, varType: pType });
      } while (this.matchOp(','));
      this.expectOp(')');
    }
    // Prototipo de función sin cuerpo
    if (this.matchOp(';')) {
      return { type: 'Empty', line };
    }
    const body = this.parseBlock();
    return { type: 'FunctionDecl', returnType, name, params, body, line };
  }

  parseVarDecl(expectSemi = true) {
    const line = this.peek().line;
    const varType = this.parseTypeName();
    const decls = [];

    do {
      const nameTok = this.next();
      if (nameTok.type !== 'IDENT') {
        throw new ArduinoError(`Se esperaba un nombre de variable, se encontró '${nameTok.value}'`, nameTok.line);
      }
      let isArray = false;
      let arraySize = null;
      if (this.matchOp('[')) {
        isArray = true;
        if (this.peek().value !== ']') {
          arraySize = this.parseExpression();
        }
        this.expectOp(']');
      }
      let init = null;
      let ctorArgs = null;
      if (OBJECT_TYPES.has(varType) && this.matchOp('(')) {
        ctorArgs = [];
        if (!this.matchOp(')')) {
          do {
            ctorArgs.push(this.parseExpression());
          } while (this.matchOp(','));
          this.expectOp(')');
        }
      } else if (this.matchOp('=')) {
        if (this.matchOp('{')) {
          const items = [];
          if (!this.matchOp('}')) {
            do {
              if (this.peek().value === '}') break;
              items.push(this.parseExpression());
            } while (this.matchOp(','));
            this.expectOp('}');
          }
          init = { type: 'ArrayLiteral', items, line };
        } else {
          init = this.parseExpression();
        }
      }
      decls.push({ name: nameTok.value, isArray, arraySize, init, ctorArgs });
    } while (this.matchOp(','));

    if (expectSemi) this.expectOp(';');
    return { type: 'VarDecl', varType, decls, line };
  }

  parseBlock() {
    const line = this.expectOp('{').line;
    const statements = [];
    while (this.peek().type !== 'EOF' && !(this.peek().type === 'OP' && this.peek().value === '}')) {
      statements.push(this.parseStatement());
    }
    this.expectOp('}');
    return { type: 'Block', statements, line };
  }

  parseStatement() {
    const t = this.peek();
    if (t.type === 'OP' && t.value === '{') return this.parseBlock();
    if (t.type === 'OP' && t.value === ';') { this.next(); return { type: 'Empty', line: t.line }; }

    if (t.type === 'KEYWORD') {
      if (t.value === 'if') return this.parseIf();
      if (t.value === 'for') return this.parseFor();
      if (t.value === 'while') return this.parseWhile();
      if (t.value === 'do') return this.parseDoWhile();
      if (t.value === 'switch') return this.parseSwitch();
      if (t.value === 'return') {
        this.next();
        const value = this.peek().value === ';' ? null : this.parseExpression();
        this.expectOp(';');
        return { type: 'Return', value, line: t.line };
      }
      if (t.value === 'break') { this.next(); this.expectOp(';'); return { type: 'Break', line: t.line }; }
      if (t.value === 'continue') { this.next(); this.expectOp(';'); return { type: 'Continue', line: t.line }; }
      if (this.isTypeStart()) {
        // Distinguir String(...) expresión de declaración String x
        if (t.value === 'String' && this.peek(1).value === '(') {
          const expr = this.parseExpression();
          this.expectOp(';');
          return { type: 'ExprStmt', expr, line: t.line };
        }
        return this.parseVarDecl(true);
      }
    }

    const expr = this.parseExpression();
    this.expectOp(';');
    return { type: 'ExprStmt', expr, line: t.line };
  }

  parseIf() {
    const line = this.next().line;
    this.expectOp('(');
    const test = this.parseExpression();
    this.expectOp(')');
    const consequent = this.parseStatement();
    let alternate = null;
    if (this.matchKeyword('else')) {
      alternate = this.parseStatement();
    }
    return { type: 'If', test, consequent, alternate, line };
  }

  parseFor() {
    const line = this.next().line;
    this.expectOp('(');
    let init = null;
    if (!this.matchOp(';')) {
      if (this.isTypeStart()) {
        init = this.parseVarDecl(true);
      } else {
        init = { type: 'ExprStmt', expr: this.parseExpression(), line };
        this.expectOp(';');
      }
    }
    let test = null;
    if (this.peek().value !== ';') test = this.parseExpression();
    this.expectOp(';');
    let update = null;
    if (this.peek().value !== ')') update = this.parseExpression();
    this.expectOp(')');
    const body = this.parseStatement();
    return { type: 'For', init, test, update, body, line };
  }

  parseWhile() {
    const line = this.next().line;
    this.expectOp('(');
    const test = this.parseExpression();
    this.expectOp(')');
    const body = this.parseStatement();
    return { type: 'While', test, body, line };
  }

  parseDoWhile() {
    const line = this.next().line;
    const body = this.parseStatement();
    if (!this.matchKeyword('while')) {
      throw new ArduinoError("Se esperaba 'while' después de 'do'", this.peek().line);
    }
    this.expectOp('(');
    const test = this.parseExpression();
    this.expectOp(')');
    this.expectOp(';');
    return { type: 'DoWhile', body, test, line };
  }

  parseSwitch() {
    const line = this.next().line;
    this.expectOp('(');
    const discriminant = this.parseExpression();
    this.expectOp(')');
    this.expectOp('{');
    const cases = [];
    while (this.peek().type !== 'EOF' && this.peek().value !== '}') {
      if (this.matchKeyword('case')) {
        const test = this.parseExpression();
        this.expectOp(':');
        const consequent = [];
        while (
          this.peek().type !== 'EOF' &&
          this.peek().value !== '}' &&
          !(this.peek().type === 'KEYWORD' && (this.peek().value === 'case' || this.peek().value === 'default'))
        ) {
          consequent.push(this.parseStatement());
        }
        cases.push({ test, consequent });
      } else if (this.matchKeyword('default')) {
        this.expectOp(':');
        const consequent = [];
        while (
          this.peek().type !== 'EOF' &&
          this.peek().value !== '}' &&
          !(this.peek().type === 'KEYWORD' && (this.peek().value === 'case' || this.peek().value === 'default'))
        ) {
          consequent.push(this.parseStatement());
        }
        cases.push({ test: null, consequent });
      } else {
        throw new ArduinoError("Se esperaba 'case' o 'default' dentro de switch", this.peek().line);
      }
    }
    this.expectOp('}');
    return { type: 'Switch', discriminant, cases, line };
  }

  /* Expresiones con precedencia estándar de C++ */
  parseExpression() { return this.parseAssign(); }

  parseAssign() {
    const left = this.parseTernary();
    const ops = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=']);
    if (this.peek().type === 'OP' && ops.has(this.peek().value)) {
      const op = this.next();
      const right = this.parseAssign();
      return { type: 'Assign', op: op.value, left, right, line: op.line };
    }
    return left;
  }

  parseTernary() {
    let expr = this.parseLogicalOr();
    if (this.matchOp('?')) {
      const consequent = this.parseExpression();
      this.expectOp(':');
      const alternate = this.parseTernary();
      return { type: 'Ternary', test: expr, consequent, alternate, line: expr.line };
    }
    return expr;
  }

  parseBinary(nextFn, opSet) {
    let left = nextFn.call(this);
    while (this.peek().type === 'OP' && opSet.has(this.peek().value)) {
      const op = this.next();
      const right = nextFn.call(this);
      left = { type: 'Binary', op: op.value, left, right, line: op.line };
    }
    return left;
  }

  parseLogicalOr()  { return this.parseBinary(this.parseLogicalAnd, new Set(['||'])); }
  parseLogicalAnd() { return this.parseBinary(this.parseBitOr, new Set(['&&'])); }
  parseBitOr()      { return this.parseBinary(this.parseBitXor, new Set(['|'])); }
  parseBitXor()     { return this.parseBinary(this.parseBitAnd, new Set(['^'])); }
  parseBitAnd()     { return this.parseBinary(this.parseEquality, new Set(['&'])); }
  parseEquality()   { return this.parseBinary(this.parseRelational, new Set(['==', '!='])); }
  parseRelational() { return this.parseBinary(this.parseShift, new Set(['<', '<=', '>', '>='])); }
  parseShift()      { return this.parseBinary(this.parseAdditive, new Set(['<<', '>>'])); }
  parseAdditive()   { return this.parseBinary(this.parseMultiplicative, new Set(['+', '-'])); }
  parseMultiplicative() { return this.parseBinary(this.parseUnary, new Set(['*', '/', '%'])); }

  parseUnary() {
    const t = this.peek();
    // Cast estilo C: (int)x, (float)x
    if (t.type === 'OP' && t.value === '(' && this.isTypeStart(1)) {
      const save = this.pos;
      this.next();
      const castType = this.parseTypeName();
      if (this.matchOp(')')) {
        const arg = this.parseUnary();
        return { type: 'Cast', castType, arg, line: t.line };
      }
      this.pos = save;
    }

    if (t.type === 'OP' && ['!', '-', '+', '~', '++', '--'].includes(t.value)) {
      this.next();
      const arg = this.parseUnary();
      return { type: 'Unary', op: t.value, prefix: true, arg, line: t.line };
    }
    return this.parsePostfix();
  }

  parsePostfix() {
    let expr = this.parsePrimary();
    while (true) {
      if (this.matchOp('(')) {
        const args = [];
        if (!this.matchOp(')')) {
          do {
            args.push(this.parseExpression());
          } while (this.matchOp(','));
          this.expectOp(')');
        }
        expr = { type: 'Call', callee: expr, args, line: expr.line };
      } else if (this.matchOp('[')) {
        const index = this.parseExpression();
        this.expectOp(']');
        expr = { type: 'Index', object: expr, index, line: expr.line };
      } else if (this.matchOp('.')) {
        const prop = this.next();
        if (prop.type !== 'IDENT' && prop.type !== 'KEYWORD') {
          throw new ArduinoError('Se esperaba un nombre de método o propiedad después de "."', prop.line);
        }
        expr = { type: 'Member', object: expr, prop: prop.value, line: prop.line };
      } else if (this.peek().type === 'OP' && (this.peek().value === '++' || this.peek().value === '--')) {
        const op = this.next();
        expr = { type: 'Unary', op: op.value, prefix: false, arg: expr, line: op.line };
      } else {
        break;
      }
    }
    return expr;
  }

  parsePrimary() {
    const t = this.peek();
    if (t.type === 'NUMBER') { this.next(); return { type: 'Literal', value: t.value, line: t.line }; }
    if (t.type === 'STRING') { this.next(); return { type: 'Literal', value: t.value, line: t.line }; }
    if (t.type === 'KEYWORD' && t.value === 'true')  { this.next(); return { type: 'Literal', value: 1, line: t.line }; }
    if (t.type === 'KEYWORD' && t.value === 'false') { this.next(); return { type: 'Literal', value: 0, line: t.line }; }
    if (t.type === 'KEYWORD' && t.value === 'String') {
      this.next();
      return { type: 'Ident', name: 'String', line: t.line };
    }
    if (t.type === 'KEYWORD' && t.value === 'sizeof') {
      this.next();
      this.expectOp('(');
      const arg = this.parseExpression();
      this.expectOp(')');
      return { type: 'Sizeof', arg, line: t.line };
    }
    if (t.type === 'IDENT') { this.next(); return { type: 'Ident', name: t.value, line: t.line }; }
    if (this.matchOp('(')) {
      const expr = this.parseExpression();
      this.expectOp(')');
      return expr;
    }
    throw new ArduinoError(`Expresión inesperada '${t.value ?? 'fin de archivo'}'`, t.line);
  }
}

/* ===========================
 * 3. Evaluador Asíncrono
 * =========================== */

class ReturnSignal { constructor(value) { this.value = value; } }
class BreakSignal {}
class ContinueSignal {}
class StopSignal {}

class Env {
  constructor(parent = null) {
    this.parent = parent;
    this.vars = new Map();
  }
  define(name, value) {
    this.vars.set(name, value);
  }
  has(name) {
    if (this.vars.has(name)) return true;
    return this.parent ? this.parent.has(name) : false;
  }
  get(name, line) {
    if (this.vars.has(name)) return this.vars.get(name);
    if (this.parent) return this.parent.get(name, line);
    throw new ArduinoError(`Variable o función no declarada: '${name}'`, line);
  }
  set(name, value, line) {
    if (this.vars.has(name)) { this.vars.set(name, value); return; }
    if (this.parent) { this.parent.set(name, value, line); return; }
    throw new ArduinoError(`Variable no declarada: '${name}'`, line);
  }
}

export class ArduinoRuntime {
  constructor(hw, hooks = {}) {
    this.hw = hw;
    this.hooks = hooks; // { onSerialPrint, onStep, onError }
    this.running = false;
    this.startTime = 0;
    this.serialRxBuffer = [];
    this.softSerials = [];
    this.stepCounter = 0;
    this._delayTimer = null;
    this._delayReject = null;
    this.ast = null;
    this.functions = new Map();
    this.globalEnv = null;
  }

  compile(source) {
    const tokens = tokenize(source);
    const parser = new Parser(tokens);
    const ast = parser.parseProgram();

    const funcs = new Map();
    for (const node of ast.body) {
      if (node.type === 'FunctionDecl') {
        if (funcs.has(node.name)) {
          throw new ArduinoError(`La función '${node.name}()' está definida más de una vez`, node.line);
        }
        funcs.set(node.name, node);
      }
    }
    if (!funcs.has('setup')) {
      throw new ArduinoError('Falta la función obligatoria void setup()');
    }
    if (!funcs.has('loop')) {
      throw new ArduinoError('Falta la función obligatoria void loop()');
    }

    this.ast = ast;
    this.functions = funcs;
    return ast;
  }

  pushSerialInput(text) {
    for (const ch of text) {
      this.serialRxBuffer.push(ch);
    }
    this.hw.rxLedUntil = this.millis() + 140;
  }

  /**
   * Envía texto desde un módulo Bluetooth emparejado hacia el Arduino
   * (entrega a cualquier SoftwareSerial cuyo pin RX esté conectado a TXD, o a Serial si TXD va al pin 0).
   */
  pushBluetoothInput(compId, text) {
    if (!this.running) return false;
    const bt = this.hw.sensors.bluetoothModules.find(m => m.id === compId);
    if (!bt || !bt.powered || !bt.paired) return false;
    let delivered = false;

    for (const ss of this.softSerials) {
      if (bt.rxArduinoPins.includes(ss.rxPin)) {
        for (const ch of text) ss.rxBuffer.push(ch);
        delivered = true;
      }
    }
    if (bt.rxArduinoPins.includes('0')) {
      this.pushSerialInput(text);
      delivered = true;
    }
    return delivered;
  }

  millis() {
    return this.startTime ? Math.floor(performance.now() - this.startTime) : 0;
  }

  micros() {
    return this.startTime ? Math.floor((performance.now() - this.startTime) * 1000) : 0;
  }

  stop() {
    this.running = false;
    if (this._delayTimer) {
      clearTimeout(this._delayTimer);
      this._delayTimer = null;
    }
    if (this._delayReject) {
      this._delayReject(new StopSignal());
      this._delayReject = null;
    }
  }

  async _yieldFrame(ms = 0) {
    if (!this.running) throw new StopSignal();
    return new Promise((resolve, reject) => {
      this._delayReject = reject;
      this._delayTimer = setTimeout(() => {
        this._delayTimer = null;
        this._delayReject = null;
        if (!this.running) reject(new StopSignal());
        else resolve();
      }, Math.max(0, ms));
    });
  }

  async _tick() {
    if (!this.running) throw new StopSignal();
    this.stepCounter++;
    if (this.stepCounter % 180 === 0) {
      this.hooks.onStep?.();
      await this._yieldFrame(0);
    }
  }

  _createServoInstance() {
    const runtime = this;
    const servo = {
      __type: 'Servo',
      pin: null,
      angle: 90,
      attach(pin) {
        this.pin = normalizePinName(pin);
        const p = runtime.hw.pins[this.pin];
        if (p) {
          p.mode = PIN_MODE.OUTPUT;
          p.servoAngle = this.angle;
        }
        runtime.hooks.onStep?.();
        return 0;
      },
      write(angle) {
        this.angle = Math.max(0, Math.min(180, Number(angle) || 0));
        if (this.pin && runtime.hw.pins[this.pin]) {
          runtime.hw.pins[this.pin].servoAngle = this.angle;
        }
        runtime.hooks.onStep?.();
      },
      read() {
        return this.angle;
      },
      detach() {
        if (this.pin && runtime.hw.pins[this.pin]) {
          runtime.hw.pins[this.pin].servoAngle = null;
        }
        this.pin = null;
      },
    };
    return servo;
  }

  _createNewPingInstance(trigPin, echoPin, maxDistCm = 500) {
    const rt = this;
    const trig = normalizePinName(trigPin);
    const echo = normalizePinName(echoPin);
    const maxDist = Number(maxDistCm) || 500;
    return {
      __type: 'NewPing',
      ping_cm() {
        rt.hooks.onStep?.();
        const s = rt.hw.sensors.ultrasonicByPins.get(`${trig},${echo}`) || rt.hw.sensors.ultrasonicByEcho.get(echo);
        if (!s || !s.powered) return 0;
        return s.distanceCm <= maxDist ? Math.round(s.distanceCm) : 0;
      },
      ping() {
        const cm = this.ping_cm();
        return cm > 0 ? Math.round(cm * 58.2) : 0;
      },
      ping_in() {
        const cm = this.ping_cm();
        return cm > 0 ? Math.round(cm / 2.54) : 0;
      },
      ping_median() {
        return this.ping();
      },
    };
  }

  _createDhtInstance(dataPin, dhtType = 11) {
    const rt = this;
    const pin = normalizePinName(dataPin);
    return {
      __type: 'DHT',
      pin,
      dhtType,
      begin() {},
      readHumidity() {
        rt.hooks.onStep?.();
        const s = rt.hw.sensors.dhtByPin.get(pin);
        if (!s || !s.powered) return NaN;
        return Number(s.humidity);
      },
      readTemperature(isFahrenheit = false) {
        rt.hooks.onStep?.();
        const s = rt.hw.sensors.dhtByPin.get(pin);
        if (!s || !s.powered) return NaN;
        const c = Number(s.temperature);
        return isFahrenheit ? (c * 9) / 5 + 32 : c;
      },
      computeHeatIndex(temp, humidity, isFahrenheit = true) {
        let t = Number(temp);
        const rh = Number(humidity);
        if (Number.isNaN(t) || Number.isNaN(rh)) return NaN;
        if (!isFahrenheit) t = (t * 9) / 5 + 32;
        let hi = 0.5 * (t + 61.0 + (t - 68.0) * 1.2 + rh * 0.094);
        if (hi > 79) {
          hi = -42.379 + 2.04901523 * t + 10.14333127 * rh
             - 0.22475541 * t * rh - 0.00683783 * t * t
             - 0.05481717 * rh * rh + 0.00122874 * t * t * rh
             + 0.00085282 * t * rh * rh - 0.00000199 * t * t * rh * rh;
        }
        return isFahrenheit ? hi : ((hi - 32) * 5) / 9;
      },
    };
  }

  _createLcdInstance() {
    const rt = this;
    const writeText = (val) => {
      const lcd = rt.hw.lcd;
      let str = typeof val === 'number' && !Number.isInteger(val) ? val.toFixed(1) : String(val ?? '');
      const row = Math.max(0, Math.min(1, lcd.cursorRow));
      let col = Math.max(0, Math.min(15, lcd.cursorCol));
      const chars = lcd.lines[row].split('');
      for (const ch of str) {
        if (col >= 16) break;
        chars[col++] = ch;
      }
      lcd.lines[row] = chars.join('');
      lcd.cursorCol = col;
      rt.hooks.onStep?.();
    };
    return {
      __type: 'LiquidCrystal_I2C',
      init() { rt.hw.lcd.backlight = true; rt.hooks.onStep?.(); },
      begin() { rt.hw.lcd.backlight = true; rt.hooks.onStep?.(); },
      backlight() { rt.hw.lcd.backlight = true; rt.hooks.onStep?.(); },
      noBacklight() { rt.hw.lcd.backlight = false; rt.hooks.onStep?.(); },
      clear() {
        rt.hw.lcd.lines = ['                ', '                '];
        rt.hw.lcd.cursorCol = 0;
        rt.hw.lcd.cursorRow = 0;
        rt.hooks.onStep?.();
      },
      home() {
        rt.hw.lcd.cursorCol = 0;
        rt.hw.lcd.cursorRow = 0;
      },
      setCursor(col, row) {
        rt.hw.lcd.cursorCol = Math.max(0, Math.min(15, Math.trunc(Number(col) || 0)));
        rt.hw.lcd.cursorRow = Math.max(0, Math.min(1, Math.trunc(Number(row) || 0)));
      },
      print(val) { writeText(val); },
      println(val) { writeText(val); rt.hw.lcd.cursorCol = 0; rt.hw.lcd.cursorRow = (rt.hw.lcd.cursorRow + 1) % 2; },
      write(ch) { writeText(typeof ch === 'number' ? String.fromCharCode(ch) : ch); },
    };
  }

  _createSoftwareSerialInstance(rxPin, txPin) {
    const rt = this;
    const rx = normalizePinName(rxPin);
    const tx = normalizePinName(txPin);
    const inst = {
      __type: 'SoftwareSerial',
      rxPin: rx,
      txPin: tx,
      rxBuffer: [],
      begin() {},
      available() {
        return this.rxBuffer.length;
      },
      read() {
        if (this.rxBuffer.length === 0) return -1;
        return this.rxBuffer.shift().charCodeAt(0);
      },
      readString() {
        const s = this.rxBuffer.join('');
        this.rxBuffer.length = 0;
        return s;
      },
      readStringUntil(delim) {
        const ch = typeof delim === 'number' ? String.fromCharCode(delim) : String(delim);
        const idx = this.rxBuffer.indexOf(ch);
        if (idx === -1) return this.readString();
        const s = this.rxBuffer.splice(0, idx).join('');
        this.rxBuffer.shift();
        return s;
      },
      parseInt() {
        const s = this.readString();
        const m = s.match(/-?\d+/);
        return m ? parseInt(m[0], 10) : 0;
      },
      print(val = '') {
        const out = typeof val === 'number' && !Number.isInteger(val) ? val.toFixed(2) : String(val);
        rt._emitBluetoothTx(tx, out);
      },
      println(val = '') {
        this.print(val);
        rt._emitBluetoothTx(tx, '\n');
      },
      write(val) {
        const out = typeof val === 'number' ? String.fromCharCode(val) : String(val);
        rt._emitBluetoothTx(tx, out);
        return out.length;
      },
    };
    this.softSerials.push(inst);
    return inst;
  }

  _emitBluetoothTx(arduinoTxPin, text) {
    for (const bt of this.hw.sensors.bluetoothModules) {
      if (bt.powered && bt.paired && bt.txArduinoPins.includes(arduinoTxPin)) {
        this.hooks.onBluetoothTx?.(bt.id, text);
      }
    }
  }

  _buildGlobalEnv() {
    const env = new Env();
    // Constantes estándar de Arduino
    env.define('HIGH', 1);
    env.define('LOW', 0);
    env.define('INPUT', PIN_MODE.INPUT);
    env.define('OUTPUT', PIN_MODE.OUTPUT);
    env.define('INPUT_PULLUP', PIN_MODE.INPUT_PULLUP);
    env.define('LED_BUILTIN', 13);
    for (let i = 0; i <= 15; i++) {
      env.define(`A${i}`, 100 + i);
    }
    env.define('PI', Math.PI);
    env.define('HALF_PI', Math.PI / 2);
    env.define('TWO_PI', Math.PI * 2);
    env.define('DEC', 10);
    env.define('HEX', 16);
    env.define('BIN', 2);
    env.define('DHT11', 11);
    env.define('DHT22', 22);
    env.define('NAN', NaN);

    env.define('Wire', {
      begin() {},
      beginTransmission() {},
      endTransmission() { return 0; },
      write() { return 1; },
      requestFrom() { return 0; },
      available() { return 0; },
      read() { return 0; },
    });

    const rt = this;
    // Objeto Serial
    env.define('Serial', {
      begin() {},
      print(val = '', fmt = null) {
        let out = val;
        if (typeof val === 'number' && fmt === 16) out = Math.trunc(val).toString(16).toUpperCase();
        else if (typeof val === 'number' && fmt === 2) out = Math.trunc(val).toString(2);
        else if (typeof val === 'number' && !Number.isInteger(val)) out = val.toFixed(2);
        rt.hw.txLedUntil = rt.millis() + 140;
        rt.hooks.onSerialPrint?.(String(out));
        rt._emitBluetoothTx('1', String(out));
      },
      println(val = '', fmt = null) {
        this.print(val, fmt);
        rt.hooks.onSerialPrint?.('\n');
        rt._emitBluetoothTx('1', '\n');
      },
      available() {
        return rt.serialRxBuffer.length;
      },
      read() {
        if (rt.serialRxBuffer.length === 0) return -1;
        return rt.serialRxBuffer.shift().charCodeAt(0);
      },
      readString() {
        const s = rt.serialRxBuffer.join('');
        rt.serialRxBuffer.length = 0;
        return s;
      },
      readStringUntil(delim) {
        const ch = typeof delim === 'number' ? String.fromCharCode(delim) : String(delim);
        const idx = rt.serialRxBuffer.indexOf(ch);
        if (idx === -1) return this.readString();
        const s = rt.serialRxBuffer.splice(0, idx).join('');
        rt.serialRxBuffer.shift();
        return s;
      },
      parseInt() {
        const s = this.readString();
        const m = s.match(/-?\d+/);
        return m ? parseInt(m[0], 10) : 0;
      },
    });

    // Funciones integradas de Arduino
    env.define('pinMode', (pin, mode) => {
      const p = rt.hw.pins[normalizePinName(pin)];
      if (p) {
        p.mode = Number(mode);
        rt.hooks.onStep?.();
      }
    });

    env.define('digitalWrite', (pin, val) => {
      const p = rt.hw.pins[normalizePinName(pin)];
      if (p) {
        p.isPwm = false;
        p.outputValue = val ? 1 : 0;
        if (p.mode === PIN_MODE.INPUT && val) p.mode = PIN_MODE.INPUT_PULLUP;
        rt.hooks.onStep?.();
      }
    });

    env.define('digitalRead', (pin) => {
      rt.hooks.onStep?.();
      const p = rt.hw.pins[normalizePinName(pin)];
      if (!p) return 0;
      if (p.mode === PIN_MODE.OUTPUT) return p.outputValue ? 1 : 0;
      return p.inputVoltage >= 2.5 ? 1 : 0;
    });

    env.define('analogWrite', (pin, val) => {
      const name = normalizePinName(pin);
      const p = rt.hw.pins[name];
      if (p) {
        const clamped = Math.max(0, Math.min(255, Math.round(Number(val) || 0)));
        p.mode = PIN_MODE.OUTPUT;
        if (PWM_PINS.has(name)) {
          p.isPwm = true;
          p.pwmDuty = clamped;
          p.outputValue = clamped / 255;
        } else {
          p.isPwm = false;
          p.outputValue = clamped >= 128 ? 1 : 0;
        }
        rt.hooks.onStep?.();
      }
    });

    env.define('analogRead', (pin) => {
      rt.hooks.onStep?.();
      let name = normalizePinName(pin);
      if (/^\d{1,2}$/.test(name) && Number(name) <= 15) name = `A${name}`;
      const p = rt.hw.pins[name];
      if (!p) return 0;
      return Math.max(0, Math.min(1023, Math.round((p.inputVoltage / 5.0) * 1023)));
    });

    env.define('tone', (pin, freq, duration = 0) => {
      const p = rt.hw.pins[normalizePinName(pin)];
      if (p) {
        p.mode = PIN_MODE.OUTPUT;
        p.toneFreq = Math.max(31, Math.min(15000, Number(freq) || 0));
        p.toneEndMs = duration > 0 ? rt.millis() + Number(duration) : 0;
        rt.hooks.onStep?.();
      }
    });

    env.define('noTone', (pin) => {
      const p = rt.hw.pins[normalizePinName(pin)];
      if (p) {
        p.toneFreq = 0;
        p.toneEndMs = 0;
        rt.hooks.onStep?.();
      }
    });

    env.define('delay', async (ms) => {
      rt.hooks.onStep?.();
      const target = Math.max(0, Number(ms) || 0);
      // Dividir esperas largas para mantener la UI responsiva y actualizar tone()
      let remaining = target;
      while (remaining > 0) {
        const chunk = Math.min(remaining, 25);
        await rt._yieldFrame(chunk);
        remaining -= chunk;
        rt.hooks.onStep?.();
      }
    });

    env.define('delayMicroseconds', async (us) => {
      if (us >= 1000) await rt._yieldFrame(us / 1000);
    });

    env.define('millis', () => rt.millis());
    env.define('micros', () => rt.micros());

    env.define('pulseIn', (pin) => {
      rt.hooks.onStep?.();
      const s = rt.hw.sensors.ultrasonicByEcho.get(normalizePinName(pin));
      if (!s || !s.powered) return 0;
      return Math.round(s.distanceCm * 58.2);
    });

    env.define('isnan', (x) => (Number.isNaN(Number(x)) ? 1 : 0));

    // Utilidades matemáticas
    env.define('min', (a, b) => Math.min(a, b));
    env.define('max', (a, b) => Math.max(a, b));
    env.define('abs', (x) => Math.abs(x));
    env.define('constrain', (x, a, b) => Math.max(a, Math.min(b, x)));
    env.define('map', (x, inMin, inMax, outMin, outMax) =>
      Math.trunc(((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin)
    );
    env.define('pow', (a, b) => Math.pow(a, b));
    env.define('sqrt', (x) => Math.sqrt(x));
    env.define('sin', (x) => Math.sin(x));
    env.define('cos', (x) => Math.cos(x));
    env.define('tan', (x) => Math.tan(x));
    env.define('randomSeed', () => {});
    env.define('random', (a, b) => {
      if (b === undefined) return Math.floor(Math.random() * a);
      return Math.floor(Math.random() * (b - a)) + a;
    });
    env.define('String', (v) => String(v ?? ''));

    return env;
  }

  async run(source) {
    this.stop();
    this.compile(source);
    this.hw.reset();
    this.hw.powered = true;
    this.serialRxBuffer = [];
    this.softSerials = [];
    this.startTime = performance.now();
    this.stepCounter = 0;
    this.running = true;

    const env = this._buildGlobalEnv();
    this.globalEnv = env;

    try {
      // Inicializar declaraciones globales
      for (const node of this.ast.body) {
        if (node.type === 'VarDecl') {
          await this._execVarDecl(node, env);
        }
      }

      // Ejecutar setup()
      this.hooks.onStep?.();
      await this._callUserFunction(this.functions.get('setup'), [], env);
      this.hooks.onStep?.();

      // Bucle principal loop()
      const loopFn = this.functions.get('loop');
      while (this.running) {
        await this._callUserFunction(loopFn, [], env);
        this.hooks.onStep?.();
        await this._yieldFrame(4);
      }
    } catch (err) {
      if (err instanceof StopSignal) return;
      this.running = false;
      this.hooks.onError?.(err);
    }
  }

  async _callUserFunction(fnNode, argValues, callerEnv) {
    const fnEnv = new Env(this.globalEnv);
    fnNode.params.forEach((p, idx) => {
      fnEnv.define(p.name, argValues[idx] !== undefined ? argValues[idx] : 0);
    });
    try {
      await this._execBlock(fnNode.body, fnEnv);
    } catch (sig) {
      if (sig instanceof ReturnSignal) return sig.value;
      throw sig;
    }
    return undefined;
  }

  async _execBlock(block, parentEnv) {
    const env = new Env(parentEnv);
    for (const stmt of block.statements) {
      await this._execStmt(stmt, env);
    }
  }

  async _execVarDecl(node, env) {
    for (const d of node.decls) {
      let val;
      if (node.varType === 'Servo') {
        val = this._createServoInstance();
      } else if (node.varType === 'NewPing') {
        const args = [];
        for (const a of (d.ctorArgs || [])) args.push(await this._evalExpr(a, env));
        val = this._createNewPingInstance(args[0], args[1], args[2]);
      } else if (node.varType === 'DHT') {
        const args = [];
        for (const a of (d.ctorArgs || [])) args.push(await this._evalExpr(a, env));
        val = this._createDhtInstance(args[0], args[1]);
      } else if (node.varType === 'LiquidCrystal_I2C' || node.varType === 'LiquidCrystal') {
        val = this._createLcdInstance();
      } else if (node.varType === 'SoftwareSerial') {
        const args = [];
        for (const a of (d.ctorArgs || [])) args.push(await this._evalExpr(a, env));
        val = this._createSoftwareSerialInstance(args[0], args[1]);
      } else if (d.isArray) {
        if (d.init && d.init.type === 'ArrayLiteral') {
          val = [];
          for (const item of d.init.items) val.push(await this._evalExpr(item, env));
        } else {
          const size = d.arraySize ? Math.max(0, Math.trunc(await this._evalExpr(d.arraySize, env))) : 0;
          val = new Array(size).fill(node.varType === 'String' ? '' : 0);
        }
      } else if (d.init) {
        val = await this._evalExpr(d.init, env);
        if (node.varType === 'int' || node.varType === 'long' || node.varType === 'byte') {
          if (typeof val === 'number') val = Math.trunc(val);
        } else if (node.varType === 'String') {
          val = String(val);
        }
      } else {
        val = node.varType === 'String' ? '' : 0;
      }
      env.define(d.name, val);
    }
  }

  async _execStmt(stmt, env) {
    await this._tick();
    switch (stmt.type) {
      case 'Empty':
        return;
      case 'Block':
        return this._execBlock(stmt, env);
      case 'VarDecl':
        return this._execVarDecl(stmt, env);
      case 'ExprStmt':
        await this._evalExpr(stmt.expr, env);
        return;
      case 'If': {
        const cond = await this._evalExpr(stmt.test, env);
        if (cond) await this._execStmt(stmt.consequent, env);
        else if (stmt.alternate) await this._execStmt(stmt.alternate, env);
        return;
      }
      case 'While': {
        while (await this._evalExpr(stmt.test, env)) {
          try {
            await this._execStmt(stmt.body, env);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
          await this._tick();
        }
        return;
      }
      case 'DoWhile': {
        do {
          try {
            await this._execStmt(stmt.body, env);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
          await this._tick();
        } while (await this._evalExpr(stmt.test, env));
        return;
      }
      case 'For': {
        const loopEnv = new Env(env);
        if (stmt.init) await this._execStmt(stmt.init, loopEnv);
        while (!stmt.test || (await this._evalExpr(stmt.test, loopEnv))) {
          try {
            await this._execStmt(stmt.body, loopEnv);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (!(sig instanceof ContinueSignal)) throw sig;
          }
          if (stmt.update) await this._evalExpr(stmt.update, loopEnv);
          await this._tick();
        }
        return;
      }
      case 'Switch': {
        const val = await this._evalExpr(stmt.discriminant, env);
        let matched = false;
        let defaultCase = null;
        try {
          for (const c of stmt.cases) {
            if (c.test === null) {
              defaultCase = c;
              if (matched) {
                for (const s of c.consequent) await this._execStmt(s, env);
              }
              continue;
            }
            if (!matched) {
              const cv = await this._evalExpr(c.test, env);
              if (cv === val) matched = true;
            }
            if (matched) {
              for (const s of c.consequent) await this._execStmt(s, env);
            }
          }
          if (!matched && defaultCase) {
            for (const s of defaultCase.consequent) await this._execStmt(s, env);
          }
        } catch (sig) {
          if (!(sig instanceof BreakSignal)) throw sig;
        }
        return;
      }
      case 'Return': {
        const v = stmt.value ? await this._evalExpr(stmt.value, env) : undefined;
        throw new ReturnSignal(v);
      }
      case 'Break':
        throw new BreakSignal();
      case 'Continue':
        throw new ContinueSignal();
      default:
        throw new ArduinoError(`Sentencia no soportada: ${stmt.type}`, stmt.line);
    }
  }

  async _assignTarget(target, newVal, env, line) {
    if (target.type === 'Ident') {
      env.set(target.name, newVal, line);
      return newVal;
    }
    if (target.type === 'Index') {
      const obj = await this._evalExpr(target.object, env);
      const idx = Math.trunc(await this._evalExpr(target.index, env));
      if (!Array.isArray(obj)) throw new ArduinoError('El elemento no es un array', line);
      obj[idx] = newVal;
      return newVal;
    }
    throw new ArduinoError('Destino de asignación inválido', line);
  }

  async _evalExpr(expr, env) {
    switch (expr.type) {
      case 'Literal':
        return expr.value;
      case 'Ident':
        return env.get(expr.name, expr.line);
      case 'Sizeof': {
        const val = await this._evalExpr(expr.arg, env);
        if (Array.isArray(val)) return val.length * 2;
        return 2;
      }
      case 'Cast': {
        const v = await this._evalExpr(expr.arg, env);
        if (['int', 'long', 'byte', 'short', 'char'].includes(expr.castType)) return Math.trunc(Number(v));
        if (['float', 'double'].includes(expr.castType)) return Number(v);
        if (expr.castType === 'String') return String(v);
        return v;
      }
      case 'Unary': {
        if (expr.op === '++' || expr.op === '--') {
          const cur = Number(await this._evalExpr(expr.arg, env));
          const updated = expr.op === '++' ? cur + 1 : cur - 1;
          await this._assignTarget(expr.arg, updated, env, expr.line);
          return expr.prefix ? updated : cur;
        }
        const v = await this._evalExpr(expr.arg, env);
        if (expr.op === '!') return v ? 0 : 1;
        if (expr.op === '-') return -v;
        if (expr.op === '+') return +v;
        if (expr.op === '~') return ~v;
        return v;
      }
      case 'Binary': {
        if (expr.op === '&&') {
          const l = await this._evalExpr(expr.left, env);
          return l ? ((await this._evalExpr(expr.right, env)) ? 1 : 0) : 0;
        }
        if (expr.op === '||') {
          const l = await this._evalExpr(expr.left, env);
          return l ? 1 : ((await this._evalExpr(expr.right, env)) ? 1 : 0);
        }
        const l = await this._evalExpr(expr.left, env);
        const r = await this._evalExpr(expr.right, env);
        switch (expr.op) {
          case '+': return (typeof l === 'string' || typeof r === 'string') ? String(l) + String(r) : l + r;
          case '-': return l - r;
          case '*': return l * r;
          case '/': return r === 0 ? 0 : l / r;
          case '%': return r === 0 ? 0 : l % r;
          case '==': return l == r ? 1 : 0;
          case '!=': return l != r ? 1 : 0;
          case '<':  return l < r ? 1 : 0;
          case '<=': return l <= r ? 1 : 0;
          case '>':  return l > r ? 1 : 0;
          case '>=': return l >= r ? 1 : 0;
          case '&':  return l & r;
          case '|':  return l | r;
          case '^':  return l ^ r;
          case '<<': return l << r;
          case '>>': return l >> r;
          default: return 0;
        }
      }
      case 'Ternary': {
        const c = await this._evalExpr(expr.test, env);
        return c ? this._evalExpr(expr.consequent, env) : this._evalExpr(expr.alternate, env);
      }
      case 'Assign': {
        const r = await this._evalExpr(expr.right, env);
        if (expr.op === '=') return this._assignTarget(expr.left, r, env, expr.line);
        const l = await this._evalExpr(expr.left, env);
        let res = r;
        if (expr.op === '+=') res = (typeof l === 'string' || typeof r === 'string') ? String(l) + String(r) : l + r;
        else if (expr.op === '-=') res = l - r;
        else if (expr.op === '*=') res = l * r;
        else if (expr.op === '/=') res = r === 0 ? 0 : l / r;
        else if (expr.op === '%=') res = r === 0 ? 0 : l % r;
        else if (expr.op === '&=') res = l & r;
        else if (expr.op === '|=') res = l | r;
        else if (expr.op === '^=') res = l ^ r;
        return this._assignTarget(expr.left, res, env, expr.line);
      }
      case 'Index': {
        const obj = await this._evalExpr(expr.object, env);
        const idx = Math.trunc(await this._evalExpr(expr.index, env));
        if (Array.isArray(obj) || typeof obj === 'string') return obj[idx] ?? 0;
        throw new ArduinoError('No se puede indexar este valor', expr.line);
      }
      case 'Member': {
        const obj = await this._evalExpr(expr.object, env);
        if (typeof obj === 'string') {
          if (expr.prop === 'length') return () => obj.length;
          if (expr.prop === 'toInt') return () => parseInt(obj, 10) || 0;
          if (expr.prop === 'toFloat') return () => parseFloat(obj) || 0;
          if (expr.prop === 'trim') return () => obj.trim();
          if (expr.prop === 'toUpperCase') return () => obj.toUpperCase();
          if (expr.prop === 'toLowerCase') return () => obj.toLowerCase();
          if (expr.prop === 'substring') return (a, b) => obj.substring(a, b);
        }
        if (obj && typeof obj === 'object' && expr.prop in obj) {
          const val = obj[expr.prop];
          return typeof val === 'function' ? val.bind(obj) : val;
        }
        throw new ArduinoError(`Propiedad o método '${expr.prop}' no encontrado`, expr.line);
      }
      case 'Call': {
        const args = [];
        for (const a of expr.args) args.push(await this._evalExpr(a, env));

        if (expr.callee.type === 'Ident' && this.functions.has(expr.callee.name)) {
          return this._callUserFunction(this.functions.get(expr.callee.name), args, env);
        }
        const fn = await this._evalExpr(expr.callee, env);
        if (typeof fn !== 'function') {
          throw new ArduinoError(`'${expr.callee.name || 'expresión'}' no es una función`, expr.line);
        }
        return await fn(...args);
      }
      default:
        throw new ArduinoError(`Expresión no soportada: ${expr.type}`, expr.line);
    }
  }
}
