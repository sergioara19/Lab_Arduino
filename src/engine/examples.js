/**
 * Proyectos de ejemplo listos para simular y aprender.
 * Coordenadas verificadas sobre Arduino UNO en (42, 42) y Protoboard en (42, 266).
 */

export const EXAMPLES = [
  {
    id: 'blink',
    name: '1. Parpadeo LED (Blink)',
    circuit: {
      components: [
        { id: 'arduino_1', type: 'arduino-uno', x: 42, y: 42, rotation: 0, props: {} },
        { id: 'bb_1', type: 'breadboard', x: 42, y: 266, rotation: 0, props: {} },
        // Resistencia 220Ω de c6 (140,350) a c10 (196,350)
        { id: 'res_1', type: 'resistor', x: 140, y: 336, rotation: 0, props: { resistance: 220 } },
        // LED rojo: A en b10 (196,336), K en b11 (210,336)
        { id: 'led_1', type: 'led', x: 182, y: 294, rotation: 0, props: { color: 'red' } },
      ],
      wires: [
        { id: 'w_1', from: { compId: 'arduino_1', pinId: '13' }, to: { compId: 'bb_1', pinId: 'e6' }, color: '#22c55e' },
        { id: 'w_2', from: { compId: 'bb_1', pinId: 'e11' }, to: { compId: 'bb_1', pinId: 'tn_11' }, color: '#334155' },
        { id: 'w_3', from: { compId: 'arduino_1', pinId: 'GND1' }, to: { compId: 'bb_1', pinId: 'tn_4' }, color: '#334155' },
      ],
    },
    code: `// Ejemplo 1: Parpadeo de LED (Blink)
// El pin 13 controla tanto el LED rojo en la protoboard
// como el LED integrado "L" de la placa Arduino UNO.

const int LED_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Iniciando Blink en pin 13...");
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  Serial.println("LED ENCENDIDO");
  delay(600);

  digitalWrite(LED_PIN, LOW);
  Serial.println("LED APAGADO");
  delay(600);
}
`,
  },
  {
    id: 'traffic-light',
    name: '2. Semáforo (3 LEDs)',
    circuit: {
      components: [
        { id: 'arduino_1', type: 'arduino-uno', x: 42, y: 42, rotation: 0, props: {} },
        { id: 'bb_1', type: 'breadboard', x: 42, y: 266, rotation: 0, props: {} },
        // Rojo: res c4..c8, LED b8..b9
        { id: 'res_r', type: 'resistor', x: 112, y: 336, rotation: 0, props: { resistance: 220 } },
        { id: 'led_r', type: 'led', x: 154, y: 294, rotation: 0, props: { color: 'red' } },
        // Amarillo: res c12..c16, LED b16..b17
        { id: 'res_y', type: 'resistor', x: 224, y: 336, rotation: 0, props: { resistance: 220 } },
        { id: 'led_y', type: 'led', x: 266, y: 294, rotation: 0, props: { color: 'yellow' } },
        // Verde: res c20..c24, LED b24..b25
        { id: 'res_g', type: 'resistor', x: 336, y: 336, rotation: 0, props: { resistance: 220 } },
        { id: 'led_g', type: 'led', x: 378, y: 294, rotation: 0, props: { color: 'green' } },
      ],
      wires: [
        { id: 'w_1', from: { compId: 'arduino_1', pinId: '11' }, to: { compId: 'bb_1', pinId: 'e4' }, color: '#ef4444' },
        { id: 'w_2', from: { compId: 'arduino_1', pinId: '10' }, to: { compId: 'bb_1', pinId: 'e12' }, color: '#eab308' },
        { id: 'w_3', from: { compId: 'arduino_1', pinId: '9' },  to: { compId: 'bb_1', pinId: 'e20' }, color: '#22c55e' },
        { id: 'w_4', from: { compId: 'bb_1', pinId: 'e9' },  to: { compId: 'bb_1', pinId: 'tn_9' }, color: '#334155' },
        { id: 'w_5', from: { compId: 'bb_1', pinId: 'e17' }, to: { compId: 'bb_1', pinId: 'tn_17' }, color: '#334155' },
        { id: 'w_6', from: { compId: 'bb_1', pinId: 'e25' }, to: { compId: 'bb_1', pinId: 'tn_25' }, color: '#334155' },
        { id: 'w_7', from: { compId: 'arduino_1', pinId: 'GND1' }, to: { compId: 'bb_1', pinId: 'tn_3' }, color: '#334155' },
      ],
    },
    code: `// Ejemplo 2: Semáforo de 3 colores
const int ROJO = 11;
const int AMARILLO = 10;
const int VERDE = 9;

void setup() {
  pinMode(ROJO, OUTPUT);
  pinMode(AMARILLO, OUTPUT);
  pinMode(VERDE, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  Serial.println("VERDE - Avanzar");
  digitalWrite(VERDE, HIGH);
  digitalWrite(AMARILLO, LOW);
  digitalWrite(ROJO, LOW);
  delay(2000);

  Serial.println("AMARILLO - Precaución");
  digitalWrite(VERDE, LOW);
  digitalWrite(AMARILLO, HIGH);
  delay(800);

  Serial.println("ROJO - Detenerse");
  digitalWrite(AMARILLO, LOW);
  digitalWrite(ROJO, HIGH);
  delay(2000);
}
`,
  },
  {
    id: 'button-led',
    name: '3. Pulsador + LED',
    circuit: {
      components: [
        { id: 'arduino_1', type: 'arduino-uno', x: 42, y: 42, rotation: 0, props: {} },
        { id: 'bb_1', type: 'breadboard', x: 42, y: 266, rotation: 0, props: {} },
        // LED verde + resistencia 220Ω
        { id: 'res_1', type: 'resistor', x: 112, y: 336, rotation: 0, props: { resistance: 220 } },
        { id: 'led_1', type: 'led', x: 154, y: 294, rotation: 0, props: { color: 'green' } },
        // Pulsador cruzando el canal central: pines en e16, e18, f16, f18
        { id: 'btn_1', type: 'button', x: 266, y: 378, rotation: 0, props: { pressed: false } },
      ],
      wires: [
        { id: 'w_1', from: { compId: 'arduino_1', pinId: '13' }, to: { compId: 'bb_1', pinId: 'e4' }, color: '#22c55e' },
        { id: 'w_2', from: { compId: 'bb_1', pinId: 'e9' }, to: { compId: 'bb_1', pinId: 'tn_9' }, color: '#334155' },
        { id: 'w_3', from: { compId: 'arduino_1', pinId: '2' }, to: { compId: 'bb_1', pinId: 'c16' }, color: '#3b82f6' },
        { id: 'w_4', from: { compId: 'bb_1', pinId: 'c18' }, to: { compId: 'bb_1', pinId: 'tn_18' }, color: '#334155' },
        { id: 'w_5', from: { compId: 'arduino_1', pinId: 'GND1' }, to: { compId: 'bb_1', pinId: 'tn_4' }, color: '#334155' },
      ],
    },
    code: `// Ejemplo 3: Pulsador con resistencia interna INPUT_PULLUP
// Mantén pulsado el botón en la protoboard para encender el LED.

const int BTN_PIN = 2;
const int LED_PIN = 13;
int ultimoEstado = HIGH;

void setup() {
  pinMode(BTN_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Pulsa el botón en la protoboard...");
}

void loop() {
  int estado = digitalRead(BTN_PIN);

  if (estado == LOW) {
    digitalWrite(LED_PIN, HIGH);
  } else {
    digitalWrite(LED_PIN, LOW);
  }

  if (estado != ultimoEstado) {
    Serial.println(estado == LOW ? "Botón PULSADO" : "Botón SUELTO");
    ultimoEstado = estado;
  }
  delay(20);
}
`,
  },
  {
    id: 'pot-dimmer',
    name: '4. Dimmer con Potenciómetro (PWM)',
    circuit: {
      components: [
        { id: 'arduino_1', type: 'arduino-uno', x: 42, y: 42, rotation: 0, props: {} },
        { id: 'bb_1', type: 'breadboard', x: 42, y: 266, rotation: 0, props: {} },
        // LED azul en PWM pin 9
        { id: 'res_1', type: 'resistor', x: 112, y: 336, rotation: 0, props: { resistance: 220 } },
        { id: 'led_1', type: 'led', x: 154, y: 294, rotation: 0, props: { color: 'blue' } },
        // Potenciómetro en columnas 18, 19, 20 fila f (y=406 -> comp y=350)
        { id: 'pot_1', type: 'potentiometer', x: 294, y: 350, rotation: 0, props: { value: 0.65, resistance: 10000 } },
      ],
      wires: [
        { id: 'w_1', from: { compId: 'arduino_1', pinId: '9' }, to: { compId: 'bb_1', pinId: 'e4' }, color: '#3b82f6' },
        { id: 'w_2', from: { compId: 'bb_1', pinId: 'e9' }, to: { compId: 'bb_1', pinId: 'tn_9' }, color: '#334155' },
        { id: 'w_3', from: { compId: 'arduino_1', pinId: '5V' }, to: { compId: 'bb_1', pinId: 'tp_4' }, color: '#ef4444' },
        { id: 'w_4', from: { compId: 'arduino_1', pinId: 'GND1' }, to: { compId: 'bb_1', pinId: 'tn_4' }, color: '#334155' },
        { id: 'w_5', from: { compId: 'bb_1', pinId: 'tp_18' }, to: { compId: 'bb_1', pinId: 'j18' }, color: '#ef4444' },
        { id: 'w_6', from: { compId: 'bb_1', pinId: 'j19' }, to: { compId: 'arduino_1', pinId: 'A0' }, color: '#eab308' },
        { id: 'w_7', from: { compId: 'bb_1', pinId: 'tn_20' }, to: { compId: 'bb_1', pinId: 'j20' }, color: '#334155' },
      ],
    },
    code: `// Ejemplo 4: Control de brillo (PWM) con Potenciómetro
// Arrastra verticalmente la perilla del potenciómetro para regular el LED.

const int POT_PIN = A0;
const int LED_PIN = 9; // Pin con soporte PWM (~)

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int lectura = analogRead(POT_PIN);         // 0 a 1023
  int brillo = map(lectura, 0, 1023, 0, 255); // 0 a 255

  analogWrite(LED_PIN, brillo);

  Serial.print("A0 = ");
  Serial.print(lectura);
  Serial.print("  |  PWM = ");
  Serial.println(brillo);

  delay(120);
}
`,
  },
  {
    id: 'buzzer-melody',
    name: '5. Melodía con Buzzer (tone)',
    circuit: {
      components: [
        { id: 'arduino_1', type: 'arduino-uno', x: 42, y: 42, rotation: 0, props: {} },
        { id: 'bb_1', type: 'breadboard', x: 42, y: 266, rotation: 0, props: {} },
        // Buzzer pines en c14 (+) y c16 (-) -> y = 350 - 56 = 294, x = 70 + 12*14 = 238
        { id: 'buz_1', type: 'buzzer', x: 238, y: 294, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w_1', from: { compId: 'arduino_1', pinId: '8' }, to: { compId: 'bb_1', pinId: 'e14' }, color: '#a855f7' },
        { id: 'w_2', from: { compId: 'bb_1', pinId: 'e16' }, to: { compId: 'arduino_1', pinId: 'GND1' }, color: '#334155' },
      ],
    },
    code: `// Ejemplo 5: Escala musical con Buzzer Piezoeléctrico
const int BUZZER_PIN = 8;

int notas[] = { 262, 294, 330, 349, 392, 440, 494, 523 };

void setup() {
  pinMode(BUZZER_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Tocando escala Do mayor...");
}

void loop() {
  for (int i = 0; i < 8; i++) {
    Serial.print("Nota Hz: ");
    Serial.println(notas[i]);
    tone(BUZZER_PIN, notas[i], 220);
    delay(280);
  }
  noTone(BUZZER_PIN);
  delay(800);
}
`,
  },
  {
    id: 'servo-pot',
    name: '6. Servomotor + Potenciómetro',
    circuit: {
      components: [
        { id: 'arduino_1', type: 'arduino-uno', x: 42, y: 42, rotation: 0, props: {} },
        { id: 'bb_1', type: 'breadboard', x: 42, y: 266, rotation: 0, props: {} },
        // Potenciómetro en f10, f11, f12
        { id: 'pot_1', type: 'potentiometer', x: 182, y: 350, rotation: 0, props: { value: 0.5, resistance: 10000 } },
        // Servo a la derecha del Arduino
        { id: 'servo_1', type: 'servo', x: 392, y: 84, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w_1', from: { compId: 'arduino_1', pinId: '5V' }, to: { compId: 'bb_1', pinId: 'tp_4' }, color: '#ef4444' },
        { id: 'w_2', from: { compId: 'arduino_1', pinId: 'GND1' }, to: { compId: 'bb_1', pinId: 'tn_4' }, color: '#334155' },
        { id: 'w_3', from: { compId: 'bb_1', pinId: 'tp_10' }, to: { compId: 'bb_1', pinId: 'j10' }, color: '#ef4444' },
        { id: 'w_4', from: { compId: 'bb_1', pinId: 'j11' }, to: { compId: 'arduino_1', pinId: 'A0' }, color: '#eab308' },
        { id: 'w_5', from: { compId: 'bb_1', pinId: 'tn_12' }, to: { compId: 'bb_1', pinId: 'j12' }, color: '#334155' },
        { id: 'w_6', from: { compId: 'servo_1', pinId: 'GND' }, to: { compId: 'bb_1', pinId: 'tn_26' }, color: '#334155' },
        { id: 'w_7', from: { compId: 'servo_1', pinId: 'VCC' }, to: { compId: 'bb_1', pinId: 'tp_26' }, color: '#ef4444' },
        { id: 'w_8', from: { compId: 'servo_1', pinId: 'SIG' }, to: { compId: 'arduino_1', pinId: '9' }, color: '#f97316' },
      ],
    },
    code: `// Ejemplo 6: Control de Servomotor con Potenciómetro
// Gira la perilla del potenciómetro para mover el brazo del servo (0° a 180°).

#include <Servo.h>

Servo miServo;
const int POT_PIN = A0;

void setup() {
  miServo.attach(9);
  Serial.begin(9600);
  Serial.println("Servo listo en pin 9");
}

void loop() {
  int val = analogRead(POT_PIN);
  int angulo = map(val, 0, 1023, 0, 180);
  miServo.write(angulo);

  Serial.print("Ángulo: ");
  Serial.print(angulo);
  Serial.println("°");

  delay(80);
}
`,
  },
];
