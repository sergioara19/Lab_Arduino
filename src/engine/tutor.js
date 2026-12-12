/**
 * Motor pedagógico de ArduinoLab:
 * - Analiza cualquier enunciado de tarea escrito en español y genera un plan paso a paso
 *   de montaje de circuito, cableado y programación.
 * - Incluye comprobación en vivo del circuito (componentes y conexiones reales) y del código.
 * - Incluye retos educativos guiados por niveles.
 */

import { COMPONENT_CATALOG, LED_COLORS } from './components.js';

export const GUIDED_CHALLENGES = [
  {
    id: 'reto-blink',
    level: 'Nivel 1 · Básico',
    title: 'Tu primer LED parpadeante',
    prompt: 'Conecta un LED rojo con una resistencia de 220 ohmios al pin 13 y haz que parpadee cada segundo mostrando el estado por el Monitor Serie.',
  },
  {
    id: 'reto-semaforo',
    level: 'Nivel 1 · Básico',
    title: 'Semáforo de 3 luces',
    prompt: 'Construye un semáforo con 3 LEDs (rojo en pin 11, amarillo en pin 10 y verde en pin 9) que cambie automáticamente en secuencia.',
  },
  {
    id: 'reto-boton',
    level: 'Nivel 2 · Entradas',
    title: 'Interruptor con pulsador',
    prompt: 'Conecta un pulsador al pin 2 usando INPUT_PULLUP y haz que encienda un LED verde en el pin 13 mientras esté pulsado.',
  },
  {
    id: 'reto-dimmer',
    level: 'Nivel 2 · Analógico',
    title: 'Regulador de brillo (Dimmer)',
    prompt: 'Usa un potenciómetro en A0 para regular el brillo de un LED azul en el pin 9 con PWM y muestra la lectura por Serial.',
  },
  {
    id: 'reto-alarma',
    level: 'Nivel 2 · Sonido',
    title: 'Alarma sonora con botón',
    prompt: 'Conecta un buzzer al pin 8 y un pulsador al pin 2 para que suene un pitido con tone() cuando se pulse el botón.',
  },
  {
    id: 'reto-servo',
    level: 'Nivel 3 · Actuadores',
    title: 'Brazo robótico con Servomotor',
    prompt: 'Controla el ángulo de un servomotor en el pin 9 (de 0 a 180 grados) girando un potenciómetro conectado en A0.',
  },
];

/* ===========================
 * Helpers de comprobación en vivo
 * =========================== */

function countComponents(circuit, type) {
  return circuit.components.filter(c => c.type === type).length;
}

function isArduinoPinWired(circuit, solution, pinId) {
  const arduino = circuit.getArduino();
  if (!arduino || !solution) return false;
  const targetKey = solution.pinKey(arduino.id, String(pinId));
  const targetRoot = solution.uf.find(targetKey);

  // Comprobar si algún cable conecta con el pin o comparte nodo con otro componente
  let countInNet = 0;
  for (const comp of circuit.components) {
    if (comp.id === arduino.id) continue;
    const def = COMPONENT_CATALOG[comp.type];
    for (const p of def.pins) {
      if (solution.uf.find(solution.pinKey(comp.id, p.id)) === targetRoot) {
        countInNet++;
      }
    }
  }
  return countInNet > 0;
}

function isGndWiredToBreadboardOrComp(circuit, solution) {
  return (
    isArduinoPinWired(circuit, solution, 'GND1') ||
    isArduinoPinWired(circuit, solution, 'GND2') ||
    isArduinoPinWired(circuit, solution, 'GND_T')
  );
}

function hasComponentConnectedToPin(circuit, solution, compType, pinId) {
  const arduino = circuit.getArduino();
  if (!arduino || !solution) return false;
  const pinRoot = solution.uf.find(solution.pinKey(arduino.id, String(pinId)));

  for (const comp of circuit.components) {
    if (comp.type !== compType) continue;
    const def = COMPONENT_CATALOG[comp.type];
    for (const p of def.pins) {
      if (solution.uf.find(solution.pinKey(comp.id, p.id)) === pinRoot) {
        return true;
      }
    }
  }
  return false;
}

function stripComments(code) {
  return code
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

/* ===========================
 * Analizador de enunciados en español
 * =========================== */

function extractPins(text) {
  const pins = {
    digital: [],
    analog: [],
  };

  // Pines analógicos A0..A5
  for (const m of text.matchAll(/\bA([0-5])\b/gi)) {
    const p = `A${m[1]}`;
    if (!pins.analog.includes(p)) pins.analog.push(p);
  }

  // "pines 11, 10 y 9" o "pin 13" o "D8"
  const multiMatch = text.matchAll(/pines?\s+([\d,\sy]+)/gi);
  for (const m of multiMatch) {
    for (const num of m[1].matchAll(/\b(\d{1,2})\b/g)) {
      const n = parseInt(num[1], 10);
      if (n >= 0 && n <= 13 && !pins.digital.includes(String(n))) {
        pins.digital.push(String(n));
      }
    }
  }
  for (const m of text.matchAll(/\bD(\d{1,2})\b/gi)) {
    const n = parseInt(m[1], 10);
    if (n >= 0 && n <= 13 && !pins.digital.includes(String(n))) {
      pins.digital.push(String(n));
    }
  }
  return pins;
}

/**
 * Analiza un enunciado en texto libre y devuelve una guía educativa paso a paso.
 */
export function analyzeTaskPrompt(rawPrompt) {
  const prompt = (rawPrompt || '').trim();
  const low = prompt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const extracted = extractPins(prompt);

  // Detectar componentes y conceptos mencionados
  const isTrafficLight = /semaforo/.test(low);
  const wantsPot = /potenciometro|perilla|rueda|dimmer|analogread|analogic/.test(low);
  const wantsButton = /pulsador|boton|interruptor|apretar|pulsar/.test(low);
  const wantsBuzzer = /buzzer|zumbador|pitido|sonido|melodia|alarma|nota|tone/.test(low);
  const wantsServo = /servo|servomotor|barrera|angulo|brazo/.test(low);
  const wantsPwm = /pwm|brillo|intensidad|atenuar|dimmer|analogwrite/.test(low);
  const wantsSerial = /serial|monitor|consola|imprimir|mostrar|pantalla|texto/.test(low);
  const wantsBlink = /parpad|blink|intermitente|encender y apagar/.test(low);

  // Cuántos LEDs
  let ledCount = 0;
  if (isTrafficLight) {
    ledCount = 3;
  } else {
    const countMatch = low.match(/(\d+)\s*leds?/);
    if (countMatch) ledCount = Math.min(6, Math.max(1, parseInt(countMatch[1], 10)));
    else if (/\bleds?\b|\bluz\b|\bluces\b|\bbombilla\b/.test(low)) ledCount = 1;
  }

  // Si no se detectó ningún componente claro, proponer práctica básica de LED
  if (ledCount === 0 && !wantsPot && !wantsButton && !wantsBuzzer && !wantsServo) {
    ledCount = 1;
  }

  // Asignar pines inteligentes sin colisiones
  const usedPins = new Set();
  const takePin = (preferredList) => {
    for (const p of preferredList) {
      if (!usedPins.has(p)) {
        usedPins.add(p);
        return p;
      }
    }
    return '13';
  };

  // Repartir pines extraídos según contexto
  const digitalQueue = [...extracted.digital];
  const popExtractedOr = (fallbacks) => {
    while (digitalQueue.length > 0) {
      const candidate = digitalQueue.shift();
      if (!usedPins.has(candidate)) {
        usedPins.add(candidate);
        return candidate;
      }
    }
    return takePin(fallbacks);
  };

  const ledPins = [];
  if (isTrafficLight) {
    ledPins.push(popExtractedOr(['11', '13', '8']));
    ledPins.push(popExtractedOr(['10', '12', '7']));
    ledPins.push(popExtractedOr(['9', '11', '6']));
  } else {
    for (let i = 0; i < ledCount; i++) {
      const defaults = wantsPwm ? ['9', '10', '11', '6', '5', '3'] : ['13', '12', '11', '10', '9', '8'];
      ledPins.push(popExtractedOr(defaults));
    }
  }

  const servoPin = wantsServo ? popExtractedOr(['9', '10', '11', '6']) : null;
  const buzzerPin = wantsBuzzer ? popExtractedOr(['8', '7', '6', '5']) : null;
  const buttonPin = wantsButton ? popExtractedOr(['2', '3', '4', '7']) : null;
  const potPin = wantsPot ? (extracted.analog[0] || 'A0') : null;

  // Construir conceptos clave
  const concepts = [];
  if (ledCount > 0) concepts.push('Salidas digitales (OUTPUT) y resistencia limitadora');
  if (wantsPwm) concepts.push('Modulación PWM (analogWrite 0–255)');
  if (wantsButton) concepts.push('Entradas digitales con INPUT_PULLUP');
  if (wantsPot) concepts.push('Lectura analógica (analogRead 0–1023) y map()');
  if (wantsBuzzer) concepts.push('Generación de frecuencias con tone()');
  if (wantsServo) concepts.push('Control de servomotores con la librería Servo');
  if (wantsSerial) concepts.push('Comunicación por Monitor Serie (Serial)');

  // =====================================
  // FASE 1: PASOS DE MONTAJE Y CABLEADO
  // =====================================
  const wiringSteps = [];

  // Paso base: alimentación GND (y 5V si hace falta)
  wiringSteps.push({
    id: 'wire-gnd',
    title: wantsPot || wantsServo ? 'Lleva alimentación (5V y GND) a la protoboard' : 'Conecta GND del Arduino a la protoboard',
    explanation: wantsPot || wantsServo
      ? 'Conecta un cable negro desde GND del Arduino al riel azul (−) de la protoboard, y un cable rojo desde 5V al riel rojo (+).'
      : 'Conecta un cable negro desde cualquier pin GND del Arduino al riel azul (−) de la protoboard.',
    why: 'Todos los circuitos necesitan cerrar el camino hacia tierra (GND, 0V) para que la corriente circule.',
    hint: 'Haz clic en el pin GND inferior del Arduino y luego en cualquier agujero de la fila azul (−) de la protoboard.',
    highlightPins: wantsPot || wantsServo ? ['GND1', '5V'] : ['GND1'],
    check: (circuit, sol) => {
      const gndOk = isGndWiredToBreadboardOrComp(circuit, sol);
      if (wantsPot || wantsServo) return gndOk && isArduinoPinWired(circuit, sol, '5V');
      return gndOk;
    },
  });

  // LEDs + Resistencias
  if (ledCount > 0) {
    const colorNames = isTrafficLight ? ['Rojo', 'Amarillo', 'Verde'] : [];
    wiringSteps.push({
      id: 'place-leds',
      title: ledCount === 1
        ? 'Coloca 1 LED y 1 Resistencia de 220 Ω'
        : `Coloca ${ledCount} LEDs y ${ledCount} Resistencias de 220 Ω`,
      explanation: isTrafficLight
        ? 'Añade 3 LEDs desde la paleta (puedes cambiar sus colores a Rojo, Amarillo y Verde en el Inspector) y una resistencia de 220 Ω para cada uno.'
        : `Añade ${ledCount} LED${ledCount > 1 ? 's' : ''} y ${ledCount} resistencia${ledCount > 1 ? 's' : ''} de 220 Ω sobre la protoboard.`,
      why: 'Un LED conectado directamente a 5V absorbe demasiada corriente y puede quemarse. La resistencia de 220 Ω limita la corriente a ~13 mA.',
      hint: 'Coloca cada resistencia en serie con la patilla larga (+ Ánodo) del LED sobre la misma columna de la protoboard.',
      highlightPins: [],
      check: (circuit) => countComponents(circuit, 'led') >= ledCount && countComponents(circuit, 'resistor') >= ledCount,
    });

    wiringSteps.push({
      id: 'wire-leds',
      title: ledCount === 1
        ? `Conecta el LED al pin ${ledPins[0]} y a GND`
        : `Conecta los LEDs a los pines ${ledPins.join(', ')} y a GND`,
      explanation: ledCount === 1
        ? `Lleva un cable desde el pin D${ledPins[0]} del Arduino hasta un extremo de la resistencia, el otro extremo al Ánodo (+) del LED, y el Cátodo (−) del LED al riel GND.`
        : `Conecta cada pin (${ledPins.map((p, i) => `D${p}${colorNames[i] ? ' → ' + colorNames[i] : ''}`).join(', ')}) a su resistencia → Ánodo (+) del LED, y todos los Cátodos (−) al riel GND.`,
      why: 'Los LEDs tienen polaridad: la corriente solo entra por el Ánodo (+) y sale por el Cátodo (−).',
      hint: 'Recuerda que en la protoboard los 5 agujeros verticales de cada columna (a–e) ya están unidos entre sí.',
      highlightPins: ledPins,
      check: (circuit, sol) => ledPins.every(p => isArduinoPinWired(circuit, sol, p)),
    });
  }

  // Pulsador
  if (wantsButton) {
    wiringSteps.push({
      id: 'wire-button',
      title: `Coloca y conecta el Pulsador al pin ${buttonPin}`,
      explanation: `Añade un Pulsador sobre el canal central de la protoboard. Conecta un lado al pin D${buttonPin} del Arduino y el otro lado a GND.`,
      why: 'Usando INPUT_PULLUP en el código no necesitas una resistencia externa: el pin leerá HIGH en reposo y LOW al pulsar.',
      hint: 'Las dos patillas izquierdas del pulsador están unidas entre sí, y al pulsar se unen con las dos patillas derechas.',
      highlightPins: [buttonPin, 'GND1'],
      check: (circuit, sol) => countComponents(circuit, 'button') >= 1 && isArduinoPinWired(circuit, sol, buttonPin),
    });
  }

  // Potenciómetro
  if (wantsPot) {
    wiringSteps.push({
      id: 'wire-pot',
      title: `Conecta el Potenciómetro a 5V, ${potPin} y GND`,
      explanation: `Añade un Potenciómetro en la protoboard. Conecta su pin izquierdo (1) a 5V, el pin central (Cursor/Wiper) al pin analógico ${potPin}, y el pin derecho (3) a GND.`,
      why: 'El potenciómetro actúa como un divisor de tensión variable entre 0V y 5V que Arduino convierte en un número de 0 a 1023.',
      hint: 'El pin del medio es siempre la señal analógica que va a ' + potPin + '.',
      highlightPins: [potPin, '5V', 'GND1'],
      check: (circuit, sol) => countComponents(circuit, 'potentiometer') >= 1 && isArduinoPinWired(circuit, sol, potPin),
    });
  }

  // Buzzer
  if (wantsBuzzer) {
    wiringSteps.push({
      id: 'wire-buzzer',
      title: `Conecta el Buzzer Piezo al pin ${buzzerPin} y GND`,
      explanation: `Añade un Buzzer desde la paleta. Conecta su terminal positivo (+) al pin D${buzzerPin} y su terminal negativo (−) a GND.`,
      why: 'Arduino genera una onda cuadrada con tone(pin, frecuencia) que hace vibrar el disco piezoeléctrico produciendo sonido.',
      hint: 'Asegúrate de tener el botón "🔊 Sonido" activado en la barra superior.',
      highlightPins: [buzzerPin, 'GND1'],
      check: (circuit, sol) => countComponents(circuit, 'buzzer') >= 1 && isArduinoPinWired(circuit, sol, buzzerPin),
    });
  }

  // Servomotor
  if (wantsServo) {
    wiringSteps.push({
      id: 'wire-servo',
      title: `Conecta el Servomotor (GND, 5V y señal en pin ${servoPin})`,
      explanation: `Añade un Servomotor. Conecta GND (marrón) a GND, VCC (rojo) a 5V y SIG (naranja) al pin D${servoPin} del Arduino.`,
      why: 'El servomotor necesita alimentación de 5V para el motor interno y una señal de control en el pin SIG para saber a qué ángulo girar.',
      hint: 'Pasa el ratón por las 3 patillas del servo para ver cuál es GND, VCC y SIG.',
      highlightPins: [servoPin, '5V', 'GND1'],
      check: (circuit, sol) =>
        countComponents(circuit, 'servo') >= 1 &&
        (hasComponentConnectedToPin(circuit, sol, 'servo', servoPin) || isArduinoPinWired(circuit, sol, servoPin)),
    });
  }

  // =====================================
  // FASE 2: PASOS DE PROGRAMACIÓN
  // =====================================
  const codeSteps = [];

  // Paso 1: Constantes / Declaraciones
  const declLines = [];
  if (wantsServo) {
    declLines.push('#include <Servo.h>', 'Servo miServo;');
  }
  if (isTrafficLight) {
    declLines.push(`const int ROJO = ${ledPins[0]};`, `const int AMARILLO = ${ledPins[1]};`, `const int VERDE = ${ledPins[2]};`);
  } else if (ledCount === 1) {
    declLines.push(`const int LED_PIN = ${ledPins[0]};`);
  } else {
    ledPins.forEach((p, i) => declLines.push(`const int LED_${i + 1} = ${p};`));
  }
  if (wantsButton) declLines.push(`const int BTN_PIN = ${buttonPin};`);
  if (wantsPot) declLines.push(`const int POT_PIN = ${potPin};`);
  if (wantsBuzzer) declLines.push(`const int BUZZER_PIN = ${buzzerPin};`);

  codeSteps.push({
    id: 'code-decls',
    title: '1. Declara los pines y objetos al inicio del programa',
    explanation: wantsServo
      ? 'Incluye la librería <Servo.h>, crea el objeto Servo y define constantes para los pines que vas a usar.'
      : 'Usa constantes (const int) antes de setup() para dar nombres claros a cada pin. Así tu código será más fácil de leer y cambiar.',
    hint: `Declara las constantes para tus pines: ${[...ledPins, buttonPin, potPin, buzzerPin, servoPin].filter(Boolean).join(', ')}.`,
    snippet: declLines.join('\n'),
    check: (code) => {
      const c = stripComments(code);
      if (wantsServo && !/\bServo\s+\w+/.test(c)) return false;
      const needed = [...ledPins, buttonPin, potPin, buzzerPin, servoPin].filter(Boolean);
      return needed.some(p => new RegExp(`\\b${p}\\b`).test(c));
    },
  });

  // Paso 2: setup()
  const setupLines = [];
  if (isTrafficLight) {
    setupLines.push('  pinMode(ROJO, OUTPUT);', '  pinMode(AMARILLO, OUTPUT);', '  pinMode(VERDE, OUTPUT);');
  } else if (ledCount === 1) {
    setupLines.push('  pinMode(LED_PIN, OUTPUT);');
  } else {
    ledPins.forEach((_, i) => setupLines.push(`  pinMode(LED_${i + 1}, OUTPUT);`));
  }
  if (wantsButton) setupLines.push('  pinMode(BTN_PIN, INPUT_PULLUP);');
  if (wantsBuzzer) setupLines.push('  pinMode(BUZZER_PIN, OUTPUT);');
  if (wantsServo) setupLines.push(`  miServo.attach(${servoPin});`);
  if (wantsSerial || wantsPot) setupLines.push('  Serial.begin(9600);');

  codeSteps.push({
    id: 'code-setup',
    title: '2. Configura los pines en void setup()',
    explanation: 'La función setup() se ejecuta una sola vez al encender el Arduino. Aquí indicamos qué pines son OUTPUT (salidas) y cuáles son INPUT_PULLUP (entradas).',
    hint: wantsServo
      ? 'Usa pinMode(...) para salidas/entradas y miServo.attach(...) para vincular el servomotor.'
      : 'Usa pinMode(pin, OUTPUT) para LEDs/buzzer y pinMode(pin, INPUT_PULLUP) para el pulsador.',
    snippet: `void setup() {\n${setupLines.join('\n')}\n}`,
    check: (code) => {
      const c = stripComments(code);
      const hasSetup = /void\s+setup\s*\(\s*\)/.test(c);
      if (!hasSetup) return false;
      if (wantsServo && !/\.attach\s*\(/.test(c)) return false;
      if ((ledCount > 0 || wantsBuzzer) && !/pinMode\s*\([^)]*OUTPUT/.test(c)) return false;
      if (wantsButton && !/pinMode\s*\([^)]*INPUT/.test(c)) return false;
      return true;
    },
  });

  // Paso 3: loop()
  const loopLines = [];
  let loopExpl = 'La función loop() se repite continuamente. Aquí va la lógica principal del programa.';
  let loopHint = '';

  if (isTrafficLight) {
    loopExpl = 'Enciende cada LED por turnos (Verde → Amarillo → Rojo) apagando los demás y esperando con delay().';
    loopHint = 'Usa digitalWrite(VERDE, HIGH); delay(2000); y luego cambia al amarillo y al rojo.';
    loopLines.push(
      '  digitalWrite(VERDE, HIGH);',
      '  digitalWrite(AMARILLO, LOW);',
      '  digitalWrite(ROJO, LOW);',
      '  delay(2000);',
      '',
      '  digitalWrite(VERDE, LOW);',
      '  digitalWrite(AMARILLO, HIGH);',
      '  delay(800);',
      '',
      '  digitalWrite(AMARILLO, LOW);',
      '  digitalWrite(ROJO, HIGH);',
      '  delay(2000);'
    );
  } else if (wantsServo && wantsPot) {
    loopExpl = 'Lee el potenciómetro con analogRead(), convierte el rango 0–1023 a 0–180 grados con map() y mueve el servo con write().';
    loopHint = 'int angulo = map(analogRead(POT_PIN), 0, 1023, 0, 180); miServo.write(angulo);';
    loopLines.push(
      '  int lectura = analogRead(POT_PIN);',
      '  int angulo = map(lectura, 0, 1023, 0, 180);',
      '  miServo.write(angulo);',
      '  Serial.println(angulo);',
      '  delay(50);'
    );
  } else if (wantsServo && wantsButton) {
    const targetDeg = /\b180\b/.test(low) ? 180 : 90;
    loopExpl = `Lee el pulsador con digitalRead(BTN_PIN). Como usa INPUT_PULLUP, al pulsar devuelve LOW y movemos el servomotor a ${targetDeg}°; al soltar vuelve a 0°.`;
    loopHint = `Usa if (digitalRead(BTN_PIN) == LOW) { miServo.write(${targetDeg}); } else { miServo.write(0); }`;
    loopLines.push(
      '  if (digitalRead(BTN_PIN) == LOW) {',
      `    miServo.write(${targetDeg});`,
      wantsSerial ? `    Serial.println("Pulsado -> ${targetDeg}°");` : null,
      '  } else {',
      '    miServo.write(0);',
      '  }',
      '  delay(20);'
    );
  } else if (wantsServo) {
    loopExpl = 'Mueve el servomotor a distintos ángulos usando miServo.write(angulo) y pausas con delay().';
    loopHint = 'Prueba a moverlo a 0, 90 y 180 grados con delay(1000) entre cada posición.';
    loopLines.push(
      '  miServo.write(0);',
      '  delay(1000);',
      '  miServo.write(90);',
      '  delay(1000);',
      '  miServo.write(180);',
      '  delay(1000);'
    );
  } else if (wantsPot && ledCount > 0) {
    loopExpl = 'Lee el potenciómetro con analogRead() (0–1023), conviértelo a 0–255 con map() y aplícalo al LED con analogWrite().';
    loopHint = 'int brillo = map(analogRead(POT_PIN), 0, 1023, 0, 255); analogWrite(LED_PIN, brillo);';
    loopLines.push(
      '  int lectura = analogRead(POT_PIN);',
      '  int brillo = map(lectura, 0, 1023, 0, 255);',
      '  analogWrite(LED_PIN, brillo);',
      '  Serial.println(brillo);',
      '  delay(80);'
    );
  } else if (wantsButton && wantsBuzzer) {
    loopExpl = 'Lee el botón con digitalRead(). Si es LOW (pulsado), haz sonar el buzzer con tone(); si no, apágalo con noTone().';
    loopHint = 'Con INPUT_PULLUP, el botón pulsado devuelve LOW.';
    loopLines.push(
      '  if (digitalRead(BTN_PIN) == LOW) {',
      '    tone(BUZZER_PIN, 880);',
      '  } else {',
      '    noTone(BUZZER_PIN);',
      '  }',
      '  delay(20);'
    );
  } else if (wantsButton && ledCount > 0) {
    loopExpl = 'Lee el pulsador con digitalRead(BTN_PIN). Como usa INPUT_PULLUP, cuando está pulsado devuelve LOW y entonces encendemos el LED.';
    loopHint = 'Usa un bloque if (digitalRead(BTN_PIN) == LOW) { digitalWrite(LED_PIN, HIGH); } else { ... }';
    loopLines.push(
      '  if (digitalRead(BTN_PIN) == LOW) {',
      '    digitalWrite(LED_PIN, HIGH);',
      '  } else {',
      '    digitalWrite(LED_PIN, LOW);',
      '  }',
      '  delay(20);'
    );
  } else if (wantsBuzzer) {
    loopExpl = 'Usa tone(BUZZER_PIN, frecuencia, duracion) y delay() para crear pitidos o una melodía.';
    loopHint = 'Por ejemplo: tone(BUZZER_PIN, 440, 250); delay(500);';
    loopLines.push(
      '  tone(BUZZER_PIN, 440, 250);',
      '  delay(400);',
      '  tone(BUZZER_PIN, 587, 250);',
      '  delay(400);',
      '  noTone(BUZZER_PIN);',
      '  delay(600);'
    );
  } else {
    loopExpl = wantsBlink
      ? 'Enciende el LED con digitalWrite(..., HIGH), espera con delay(), apágalo con LOW y vuelve a esperar.'
      : 'Controla el LED con digitalWrite(LED_PIN, HIGH) y LOW combinados con delay().';
    loopHint = 'Recuerda poner un delay() tanto después de encender como después de apagar, o el parpadeo será demasiado rápido para verlo.';
    loopLines.push(
      '  digitalWrite(LED_PIN, HIGH);',
      wantsSerial ? '  Serial.println("LED encendido");' : null,
      '  delay(1000);',
      '  digitalWrite(LED_PIN, LOW);',
      wantsSerial ? '  Serial.println("LED apagado");' : null,
      '  delay(1000);'
    );
  }

  const cleanLoopLines = loopLines.filter(l => l !== null);

  codeSteps.push({
    id: 'code-loop',
    title: '3. Programa la lógica principal en void loop()',
    explanation: loopExpl,
    hint: loopHint,
    snippet: `void loop() {\n${cleanLoopLines.join('\n')}\n}`,
    check: (code) => {
      const c = stripComments(code);
      if (!/void\s+loop\s*\(\s*\)/.test(c)) return false;
      if (wantsServo && !/\.write\s*\(/.test(c)) return false;
      if (wantsPot && !/analogRead\s*\(/.test(c)) return false;
      if (wantsPwm && !/analogWrite\s*\(/.test(c)) return false;
      if (wantsBuzzer && !/tone\s*\(/.test(c)) return false;
      if (wantsButton && !/digitalRead\s*\(/.test(c)) return false;
      if (ledCount > 0 && !wantsPwm && !/digitalWrite\s*\(/.test(c)) return false;
      return true;
    },
  });

  // Paso 4: Probar en simulación sin alertas eléctricas
  codeSteps.push({
    id: 'code-run',
    title: '4. Inicia la simulación y comprueba que no haya alertas',
    explanation: 'Pulsa "▶ Iniciar Simulación" (o Ctrl+Enter). Comprueba que el circuito funciona como esperabas y que no aparece ninguna alerta de cortocircuito o falta de resistencia.',
    hint: 'Si un LED no enciende, revisa su polaridad (+ Ánodo hacia la señal, − Cátodo hacia GND) y el Monitor Serie.',
    snippet: null,
    check: (_code, _hw, running, sol) => {
      return running && (!sol || sol.alerts.length === 0);
    },
  });

  // Plantilla inicial con TODOs para que el alumno practique escribiendo el código
  const starterCode = `// TAREA: ${prompt || 'Práctica guiada de Arduino'}
// Sigue los pasos de la pestaña "Tutor" para completar el programa.

// PASO 1: Declara aquí tus pines y objetos
${wantsServo ? '// Ejemplo: #include <Servo.h> y Servo miServo;\n' : ''}
void setup() {
  // PASO 2: Configura los pines con pinMode(...)
}

void loop() {
  // PASO 3: Escribe aquí la lógica principal
}
`;

  return {
    prompt,
    concepts,
    wiringSteps,
    codeSteps,
    starterCode,
  };
}

/* ===========================
 * Analizador de código sketch.ino -> Guía de montaje de circuito
 * =========================== */

function extractSymbolTable(code) {
  const symbols = new Map();
  // #define NAME VALUE
  for (const m of code.matchAll(/^\s*#define\s+([A-Za-z_]\w*)\s+([A-Za-z0-9_]+)/gm)) {
    symbols.set(m[1], m[2]);
  }
  // const int NAME = VALUE; / int NAME = VALUE;
  for (const m of code.matchAll(/\b(?:const\s+)?(?:int|byte|uint8_t)\s+([A-Za-z_]\w*)\s*=\s*(A[0-5]|\d{1,2})\s*;/g)) {
    symbols.set(m[1], m[2]);
  }
  return symbols;
}

function resolvePinToken(tok, symbols) {
  if (!tok) return null;
  let v = String(tok).trim();
  if (symbols.has(v)) v = symbols.get(v);
  if (/^A[0-5]$/i.test(v)) return v.toUpperCase();
  if (/^\d{1,2}$/.test(v)) {
    const n = parseInt(v, 10);
    if (n >= 0 && n <= 13) return String(n);
  }
  return null;
}

/**
 * Analiza un código Arduino (.ino) y genera una guía paso a paso para montar y cablear
 * exactamente los componentes que necesita ese sketch.
 */
export function analyzeSketchCode(rawCode) {
  const code = rawCode || '';
  const clean = stripComments(code);
  const low = code.toLowerCase();
  const symbols = extractSymbolTable(code);

  const usedPins = new Set();
  const concepts = [];
  const wiringSteps = [];
  const detectedSummary = [];

  // 1. Detectar NewPing (Sensor Ultrasónico HC-SR04)
  let ultrasonic = null;
  const npMatch = clean.match(/\bNewPing\s+\w+\s*\(\s*([^,]+)\s*,\s*([^,)]+)/);
  if (npMatch) {
    const trig = resolvePinToken(npMatch[1], symbols) || '9';
    const echo = resolvePinToken(npMatch[2], symbols) || '10';
    ultrasonic = { trig, echo };
    usedPins.add(trig);
    usedPins.add(echo);
  } else if (/\bpulseIn\s*\(/.test(clean) && (symbols.has('TRIG') || symbols.has('ECHO') || /trig|echo/i.test(code))) {
    const trig = resolvePinToken('TRIG', symbols) || '9';
    const echo = resolvePinToken('ECHO', symbols) || '10';
    ultrasonic = { trig, echo };
    usedPins.add(trig);
    usedPins.add(echo);
  }

  // 2. Detectar DHT11 / DHT22
  let dht = null;
  const dhtMatch = clean.match(/\bDHT\s+\w+\s*\(\s*([^,]+)\s*,\s*([^)]+)\)/);
  if (dhtMatch) {
    const dataPin = resolvePinToken(dhtMatch[1], symbols) || '2';
    let model = dhtMatch[2].trim();
    if (symbols.has(model)) model = symbols.get(model);
    if (!/DHT22/i.test(model)) model = 'DHT11';
    dht = { dataPin, model };
    usedPins.add(dataPin);
  }

  // 3. Detectar Servomotor
  let servoPin = null;
  const servoAttach = clean.match(/\.attach\s*\(\s*([^)]+)\s*\)/);
  if (/\bServo\s+\w+/.test(clean) || servoAttach) {
    servoPin = resolvePinToken(servoAttach?.[1], symbols) || '9';
    usedPins.add(servoPin);
  }

  // 3b. Detectar SoftwareSerial (Bluetooth HC-05 / HC-06)
  let bluetooth = null;
  const ssMatch = clean.match(/\bSoftwareSerial\s+\w+\s*\(\s*([^,]+)\s*,\s*([^)]+)\)/);
  if (ssMatch) {
    const rx = resolvePinToken(ssMatch[1], symbols) || '10';
    const tx = resolvePinToken(ssMatch[2], symbols) || '11';
    bluetooth = { rx, tx };
    usedPins.add(rx);
    usedPins.add(tx);
  }

  // 4. Detectar Buzzer
  let buzzerPin = null;
  const toneMatch = clean.match(/\btone\s*\(\s*([^,)]+)/);
  if (toneMatch) {
    buzzerPin = resolvePinToken(toneMatch[1], symbols);
  } else {
    for (const [k, v] of symbols.entries()) {
      if (/buzzer|zumbador/i.test(k)) {
        buzzerPin = resolvePinToken(v, symbols);
        break;
      }
    }
  }
  if (buzzerPin) usedPins.add(buzzerPin);

  // 5. Detectar entradas analógicas (Humedad Suelo o Potenciómetro)
  const analogPins = [];
  for (const m of clean.matchAll(/\banalogRead\s*\(\s*([^)]+)\s*\)/g)) {
    const p = resolvePinToken(m[1], symbols);
    if (p && !analogPins.includes(p)) analogPins.push(p);
  }
  const isMoisture = /humedad|moisture|suelo|seco|mojado/.test(low) && !dht;

  // 6. Detectar LED RGB (variables rojo/verde/azul)
  let rgbPins = null;
  let rPin = null, gPin = null, bPin = null;
  for (const [k, v] of symbols.entries()) {
    if (/rojo|red/i.test(k) && /led|pin|r/i.test(k)) rPin = resolvePinToken(v, symbols);
    if (/verde|green/i.test(k) && /led|pin|g/i.test(k)) gPin = resolvePinToken(v, symbols);
    if (/azul|blue/i.test(k) && /led|pin|b/i.test(k)) bPin = resolvePinToken(v, symbols);
  }
  if (rPin && gPin && bPin && /\banalogWrite\s*\(/.test(clean)) {
    rgbPins = { r: rPin, g: gPin, b: bPin };
    usedPins.add(rPin);
    usedPins.add(gPin);
    usedPins.add(bPin);
  }

  // 7. Detectar Pulsadores (INPUT / INPUT_PULLUP)
  const buttons = [];
  for (const m of clean.matchAll(/\bpinMode\s*\(\s*([^,]+)\s*,\s*(INPUT_PULLUP|INPUT)\s*\)/g)) {
    const p = resolvePinToken(m[1], symbols);
    if (p && !usedPins.has(p) && !buttons.some(b => b.pin === p)) {
      buttons.push({ pin: p, pullup: m[2] === 'INPUT_PULLUP' });
      usedPins.add(p);
    }
  }

  // 8. Detectar LEDs (OUTPUT explícitos o bucles for de pinMode)
  const ledPins = [];
  for (const m of clean.matchAll(/\bpinMode\s*\(\s*([^,]+)\s*,\s*OUTPUT\s*\)/g)) {
    const p = resolvePinToken(m[1], symbols);
    if (p && !usedPins.has(p) && !ledPins.includes(p)) {
      ledPins.push(p);
      usedPins.add(p);
    }
  }
  // Bucles for(int pin = 2; pin <= 8; pin++) con pinMode(..., OUTPUT)
  const forLoopMatch = clean.match(/for\s*\(\s*(?:int\s+)?(\w+)\s*=\s*(\d+)\s*;\s*\1\s*(<=|<)\s*(\d+)\s*;[^)]*\)\s*\{[^}]*pinMode\s*\(\s*\1\s*,\s*OUTPUT\s*\)/);
  if (forLoopMatch) {
    const start = parseInt(forLoopMatch[2], 10);
    const end = parseInt(forLoopMatch[4], 10) - (forLoopMatch[3] === '<' ? 1 : 0);
    for (let p = start; p <= end && p <= 13; p++) {
      const ps = String(p);
      if (!usedPins.has(ps) && !ledPins.includes(ps)) {
        ledPins.push(ps);
        usedPins.add(ps);
      }
    }
  }
  // También detectar #define LED 11 si no se declaró en pinMode
  for (const [k, v] of symbols.entries()) {
    if (/^led\d*$/i.test(k)) {
      const p = resolvePinToken(v, symbols);
      if (p && !usedPins.has(p) && !ledPins.includes(p)) {
        ledPins.push(p);
        usedPins.add(p);
      }
    }
  }

  // ¿Necesita 5V en la protoboard?
  const needs5V = Boolean(ultrasonic || dht || servoPin || bluetooth || analogPins.length > 0 || buttons.some(b => !b.pullup));

  // Paso 1: Alimentación
  wiringSteps.push({
    id: 'sk-power',
    title: needs5V ? '1. Conecta alimentación 5V y GND a la protoboard' : '1. Conecta GND del Arduino a la protoboard',
    explanation: needs5V
      ? 'Lleva un cable rojo desde el pin 5V del Arduino al riel rojo (+) de la protoboard y un cable negro desde GND al riel azul (−).'
      : 'Lleva un cable negro desde cualquier pin GND del Arduino al riel azul (−) de la protoboard.',
    why: needs5V
      ? 'Tus sensores/actuadores necesitan 5V para alimentarse y GND (0V) como referencia común.'
      : 'Todos los componentes del circuito deben cerrar el camino hacia GND (0V).',
    hint: 'Usa los rieles horizontales superior o inferior de la protoboard para repartir 5V y GND cómodamente.',
    highlightPins: needs5V ? ['5V', 'GND1'] : ['GND1'],
    check: (circuit, sol) => {
      const gndOk = isGndWiredToBreadboardOrComp(circuit, sol);
      return needs5V ? (gndOk && isArduinoPinWired(circuit, sol, '5V')) : gndOk;
    },
  });

  // Pasos específicos por componente detectado
  if (ultrasonic) {
    detectedSummary.push(`Sensor Ultrasónico HC-SR04 (TRIG=${ultrasonic.trig}, ECHO=${ultrasonic.echo})`);
    concepts.push('Sensor Ultrasónico HC-SR04 (NewPing / pulseIn)');
    wiringSteps.push({
      id: 'sk-us-place',
      title: 'Añade el Sensor Ultrasónico desde la paleta',
      explanation: 'Haz clic en "Ultrasónico" en la paleta izquierda y colócalo sobre la protoboard.',
      why: 'El HC-SR04 mide distancias emitiendo pulsos ultrasónicos por TRIG y midiendo el eco en ECHO.',
      hint: 'Puedes ajustar la distancia simulada (2–400 cm) haciendo clic en el sensor y moviendo el deslizador del Inspector.',
      highlightPins: [],
      check: (circuit) => countComponents(circuit, 'ultrasonic') >= 1,
    });
    wiringSteps.push({
      id: 'sk-us-wire',
      title: `Conecta HC-SR04: VCC→5V, TRIG→D${ultrasonic.trig}, ECHO→D${ultrasonic.echo}, GND→GND`,
      explanation: `Conecta las 4 patillas del sensor ultrasónico: VCC al riel 5V, TRIG al pin D${ultrasonic.trig}, ECHO al pin D${ultrasonic.echo} y GND al riel azul (−).`,
      why: `Tu código define TRIG en el pin ${ultrasonic.trig} y ECHO en el pin ${ultrasonic.echo}. Si se intercambian, la lectura será 0 cm.`,
      hint: 'Pasa el ratón por las 4 patillas del HC-SR04 para confirmar cuál es VCC, TRIG, ECHO y GND.',
      highlightPins: [ultrasonic.trig, ultrasonic.echo, '5V', 'GND1'],
      check: (circuit, sol) =>
        isArduinoPinWired(circuit, sol, ultrasonic.trig) &&
        isArduinoPinWired(circuit, sol, ultrasonic.echo),
    });
  }

  if (dht) {
    detectedSummary.push(`Sensor ${dht.model} (DATA=D${dht.dataPin})`);
    concepts.push(`Sensor de Temperatura y Humedad (${dht.model})`);
    wiringSteps.push({
      id: 'sk-dht-place',
      title: `Añade el Sensor DHT (${dht.model}) desde la paleta`,
      explanation: `Haz clic en "Sensor DHT" en la paleta y colócalo en la protoboard.${dht.model === 'DHT22' ? ' En el Inspector cambia el modelo a DHT22.' : ''}`,
      why: 'El sensor DHT envía temperatura y humedad digitalmente por un solo cable de datos.',
      hint: 'Puedes cambiar la temperatura y humedad en vivo desde el Inspector mientras simulas.',
      highlightPins: [],
      check: (circuit) => countComponents(circuit, 'dht') >= 1,
    });
    wiringSteps.push({
      id: 'sk-dht-wire',
      title: `Conecta ${dht.model}: VCC→5V, DATA→D${dht.dataPin}, GND→GND`,
      explanation: `Conecta VCC (izquierda) al riel 5V, DATA (centro) al pin D${dht.dataPin} del Arduino y GND (derecha) al riel GND.`,
      why: 'Si el sensor no está alimentado o DATA no coincide con el pin del código, readHumidity() y readTemperature() devolverán NaN (error).',
      hint: 'Comprueba en tu código que #define DHTPIN coincide con el pin D' + dht.dataPin + '.',
      highlightPins: [dht.dataPin, '5V', 'GND1'],
      check: (circuit, sol) => isArduinoPinWired(circuit, sol, dht.dataPin),
    });
  }

  if (analogPins.length > 0) {
    const ap = analogPins[0];
    if (isMoisture) {
      detectedSummary.push(`Sensor de Humedad de Suelo (SIG=${ap})`);
      concepts.push('Lectura analógica de Humedad de Suelo');
      wiringSteps.push({
        id: 'sk-moist',
        title: `Añade "Humedad Suelo" y conéctalo: VCC→5V, GND→GND, SIG→${ap}`,
        explanation: `Añade el componente "Humedad Suelo" desde la paleta. Conecta VCC a 5V, GND a tierra y SIG al pin analógico ${ap}.`,
        why: `El sensor varía el voltaje en SIG entre 0V y 5V según la humedad; analogRead(${ap}) lo lee como un número de 0 a 1023.`,
        hint: 'Haz clic en el sensor para mover el deslizador de humedad (0%–100%) mientras se ejecuta la simulación.',
        highlightPins: [ap, '5V', 'GND1'],
        check: (circuit, sol) => countComponents(circuit, 'moisture') >= 1 && isArduinoPinWired(circuit, sol, ap),
      });
    } else {
      detectedSummary.push(`Potenciómetro (${ap})`);
      concepts.push('Lectura analógica (analogRead)');
      wiringSteps.push({
        id: 'sk-pot',
        title: `Añade un Potenciómetro y conéctalo: 5V, ${ap} (centro) y GND`,
        explanation: `Coloca un Potenciómetro en la protoboard. Conecta un extremo a 5V, el pin central (Wiper) a ${ap} y el otro extremo a GND.`,
        why: 'El pin central entrega un voltaje proporcional al giro de la perilla.',
        hint: 'Puedes girar la perilla arrastrándola verticalmente durante la simulación.',
        highlightPins: [ap, '5V', 'GND1'],
        check: (circuit, sol) => countComponents(circuit, 'potentiometer') >= 1 && isArduinoPinWired(circuit, sol, ap),
      });
    }
  }

  if (rgbPins) {
    detectedSummary.push(`LED RGB (R=D${rgbPins.r}, G=D${rgbPins.g}, B=D${rgbPins.b})`);
    concepts.push('LED RGB y mezcla de colores');
    wiringSteps.push({
      id: 'sk-rgb',
      title: `Añade un LED RGB y conéctalo: R→D${rgbPins.r}, G→D${rgbPins.g}, B→D${rgbPins.b}, COM→GND`,
      explanation: `Coloca un "LED RGB" en la protoboard. Conecta la patilla R al pin D${rgbPins.r}, G al pin D${rgbPins.g}, B al pin D${rgbPins.b} (idealmente con resistencias de 220 Ω) y la patilla común (−) a GND.`,
      why: 'Combinando la intensidad de los canales Rojo, Verde y Azul puedes formar cualquier color del arco iris.',
      hint: 'Pasa el ratón por las 4 patillas del LED RGB para identificar R, −, G y B.',
      highlightPins: [rgbPins.r, rgbPins.g, rgbPins.b, 'GND1'],
      check: (circuit, sol) =>
        countComponents(circuit, 'led-rgb') >= 1 &&
        isArduinoPinWired(circuit, sol, rgbPins.r) &&
        isArduinoPinWired(circuit, sol, rgbPins.g) &&
        isArduinoPinWired(circuit, sol, rgbPins.b),
    });
  }

  if (servoPin) {
    detectedSummary.push(`Servomotor (SIG=D${servoPin})`);
    concepts.push('Control de Servomotor');
    wiringSteps.push({
      id: 'sk-servo',
      title: `Añade el Servomotor: GND→GND, VCC→5V, SIG→D${servoPin}`,
      explanation: `Coloca un Servomotor. Conecta el cable marrón (GND) a tierra, el rojo (VCC) a 5V y el naranja (SIG) al pin D${servoPin}.`,
      why: `Tu código enlaza el servo con attach(${servoPin}).`,
      hint: 'Puedes rotar el servomotor con la tecla R para alinear cómodamente sus patillas con la protoboard.',
      highlightPins: [servoPin, '5V', 'GND1'],
      check: (circuit, sol) => countComponents(circuit, 'servo') >= 1 && isArduinoPinWired(circuit, sol, servoPin),
    });
  }

  if (bluetooth) {
    detectedSummary.push(`Bluetooth HC-05 (TXD→D${bluetooth.rx}, RXD→D${bluetooth.tx})`);
    concepts.push('Comunicación Bluetooth (SoftwareSerial)');
    wiringSteps.push({
      id: 'sk-bt',
      title: `Añade Bluetooth: VCC→5V, GND→GND, TXD→D${bluetooth.rx}, RXD→D${bluetooth.tx}`,
      explanation: `Coloca el módulo "Bluetooth" desde la paleta. Conecta VCC a 5V, GND a tierra y CRUZA los cables de datos: TXD del módulo al pin D${bluetooth.rx} (RX) y RXD del módulo al pin D${bluetooth.tx} (TX).`,
      why: 'En comunicación serie los cables siempre van cruzados: lo que transmite (TX) un dispositivo lo recibe (RX) el otro.',
      hint: 'Haz clic en el módulo Bluetooth durante la simulación para abrir su Mini Terminal móvil y enviar comandos.',
      highlightPins: [bluetooth.rx, bluetooth.tx, '5V', 'GND1'],
      check: (circuit, sol) =>
        countComponents(circuit, 'bluetooth') >= 1 &&
        isArduinoPinWired(circuit, sol, bluetooth.rx) &&
        isArduinoPinWired(circuit, sol, bluetooth.tx),
    });
  }

  if (buzzerPin) {
    detectedSummary.push(`Buzzer Piezo (D${buzzerPin})`);
    concepts.push('Salida de audio con Buzzer');
    wiringSteps.push({
      id: 'sk-buzzer',
      title: `Añade el Buzzer Piezo: (+)→D${buzzerPin}, (−)→GND`,
      explanation: `Coloca un Buzzer Piezo y conecta su pin positivo (+) al pin D${buzzerPin} y su pin negativo (−) a GND.`,
      why: 'Permite emitir alarmas y tonos audibles.',
      hint: 'Asegúrate de tener activado "🔊 Sonido" en la barra superior.',
      highlightPins: [buzzerPin, 'GND1'],
      check: (circuit, sol) => countComponents(circuit, 'buzzer') >= 1 && isArduinoPinWired(circuit, sol, buzzerPin),
    });
  }

  for (const btn of buttons) {
    detectedSummary.push(`Pulsador (D${btn.pin} · ${btn.pullup ? 'INPUT_PULLUP' : 'INPUT'})`);
    concepts.push(btn.pullup ? 'Entrada digital con INPUT_PULLUP' : 'Entrada digital con resistencia Pull-Down');
    wiringSteps.push({
      id: `sk-btn-${btn.pin}`,
      title: `Conecta un Pulsador al pin D${btn.pin}`,
      explanation: btn.pullup
        ? `Coloca un Pulsador sobre el canal central de la protoboard. Conecta un lado al pin D${btn.pin} y el otro lado a GND.`
        : `Coloca un Pulsador en la protoboard. Conecta un lado a 5V, el otro lado al pin D${btn.pin} y añade una resistencia de 10 kΩ desde ese mismo lado hacia GND (pull-down).`,
      why: btn.pullup
        ? 'Tu código usa INPUT_PULLUP, así que el Arduino ya activa su resistencia interna.'
        : 'Tu código usa pinMode(..., INPUT), por lo que la resistencia de 10 kΩ a GND evita lecturas aleatorias cuando el botón no está pulsado.',
      hint: 'Las dos patillas izquierdas del botón están unidas entre sí, y al pulsar se unen con las dos derechas.',
      highlightPins: btn.pullup ? [btn.pin, 'GND1'] : [btn.pin, '5V', 'GND1'],
      check: (circuit, sol) => countComponents(circuit, 'button') >= 1 && isArduinoPinWired(circuit, sol, btn.pin),
    });
  }

  if (ledPins.length > 0) {
    detectedSummary.push(`${ledPins.length} LED${ledPins.length > 1 ? 's' : ''} (D${ledPins.join(', D')})`);
    concepts.push('Salidas digitales con LEDs y resistencias de 220 Ω');
    wiringSteps.push({
      id: 'sk-leds',
      title: `Coloca y conecta ${ledPins.length} LED${ledPins.length > 1 ? 's' : ''} en ${ledPins.map(p => 'D' + p).join(', ')}`,
      explanation: `Añade ${ledPins.length} LED${ledPins.length > 1 ? 's' : ''} y ${ledPins.length} resistencia${ledPins.length > 1 ? 's' : ''} de 220 Ω. Conecta cada pin (${ledPins.map(p => 'D' + p).join(', ')}) → resistencia → Ánodo (+) del LED, y el Cátodo (−) al riel GND.`,
      why: 'La resistencia de 220 Ω protege cada LED para que no reciba demasiada corriente.',
      hint: 'Puedes cambiar el color de cada LED haciendo clic en él y eligiendo el color en el Inspector.',
      highlightPins: ledPins,
      check: (circuit, sol) =>
        countComponents(circuit, 'led') >= ledPins.length &&
        ledPins.every(p => isArduinoPinWired(circuit, sol, p)),
    });
  }

  if (detectedSummary.length === 0) {
    concepts.push('Análisis de sketch');
    wiringSteps.push({
      id: 'sk-empty',
      title: 'Añade componentes según tu código',
      explanation: 'No se detectaron sensores o pines concretos en sketch.ino todavía. Escribe tus pinMode() o declara tus sensores (NewPing, DHT, Servo) y pulsa de nuevo "Analizar mi código".',
      why: 'El Tutor lee automáticamente tus #define, const int, pinMode() y librerías para saber qué pines necesitas conectar.',
      hint: 'También puedes escribir un enunciado arriba si quieres que te guíe desde cero.',
      highlightPins: [],
      check: () => false,
    });
  }

  // Paso final: comprobar simulación
  const codeSteps = [
    {
      id: 'sk-sim-run',
      title: 'Inicia la simulación y revisa el Monitor Serie',
      explanation: 'Cuando termines de conectar los cables, pulsa "▶ Iniciar Simulación" (o Ctrl+Enter) y comprueba el resultado en el circuito y en el Monitor Serie.',
      hint: 'Si aparece algún error de compilación en rojo debajo del editor (por ejemplo una mayúscula en "If" o una variable mal escrita), corrígelo y vuelve a pulsar Iniciar.',
      snippet: null,
      check: (_code, _hw, running, sol) => running && (!sol || sol.alerts.length === 0),
    },
  ];

  return {
    mode: 'sketch',
    prompt: `Guía de montaje generada desde sketch.ino (${detectedSummary.join(' · ') || 'sin pines detectados'})`,
    concepts,
    wiringSteps,
    codeSteps,
    starterCode: null,
  };
}
