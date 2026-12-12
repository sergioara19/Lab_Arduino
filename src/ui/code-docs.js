/**
 * Diccionario de ayuda contextual en español para funciones de Arduino y librerías soportadas.
 */

export const ARDUINO_DOCS = {
  // === Servo.h ===
  Servo: {
    lib: 'Servo.h',
    sig: 'Servo miServo;',
    desc: 'Crea un objeto para controlar un servomotor (0° a 180°).',
    example: 'Servo miServo;  // Luego usa miServo.attach(9);',
  },
  attach: {
    lib: 'Servo.h',
    sig: 'miServo.attach(pin)',
    desc: 'Conecta el objeto Servo al pin digital donde está el cable de señal (naranja).',
    example: 'miServo.attach(9);  // Dentro de setup()',
  },
  write: {
    lib: 'Servo.h / LCD',
    sig: 'miServo.write(angulo)',
    desc: 'Mueve el brazo del servomotor al ángulo indicado (de 0 a 180 grados).',
    example: 'miServo.write(90);  // Posición central',
  },
  detach: {
    lib: 'Servo.h',
    sig: 'miServo.detach()',
    desc: 'Desconecta el servomotor del pin para dejar de enviar señal.',
    example: 'miServo.detach();',
  },

  // === NewPing.h ===
  NewPing: {
    lib: 'NewPing.h',
    sig: 'NewPing sonar(pinTrig, pinEcho, distMaxCm);',
    desc: 'Inicializa un sensor ultrasónico HC-SR04 indicando TRIG, ECHO y distancia máxima en cm.',
    example: 'NewPing sonar(9, 10, 400);',
  },
  ping_cm: {
    lib: 'NewPing.h',
    sig: 'int cm = sonar.ping_cm()',
    desc: 'Mide y devuelve la distancia al objeto en centímetros (devuelve 0 si supera la distancia máxima o no está conectado).',
    example: 'int d = sonar.ping_cm();',
  },
  ping: {
    lib: 'NewPing.h',
    sig: 'unsigned int us = sonar.ping()',
    desc: 'Devuelve el tiempo de ida y vuelta del pulso ultrasónico en microsegundos.',
    example: 'int us = sonar.ping();',
  },
  ping_in: {
    lib: 'NewPing.h',
    sig: 'int pulgadas = sonar.ping_in()',
    desc: 'Mide y devuelve la distancia al objeto en pulgadas.',
    example: 'int pulg = sonar.ping_in();',
  },
  ping_median: {
    lib: 'NewPing.h',
    sig: 'sonar.ping_median(iteraciones)',
    desc: 'Realiza varias mediciones y devuelve el tiempo mediano en microsegundos.',
    example: 'int us = sonar.ping_median(5);',
  },

  // === DHT.h ===
  DHT: {
    lib: 'DHT.h',
    sig: 'DHT dht(pinDatos, DHT11);',
    desc: 'Crea un sensor de temperatura y humedad DHT11 o DHT22 conectado al pin indicado.',
    example: 'DHT dht(2, DHT11);  // Luego llama a dht.begin();',
  },
  readHumidity: {
    lib: 'DHT.h',
    sig: 'float h = dht.readHumidity()',
    desc: 'Lee la humedad relativa en porcentaje (0%–100%). Devuelve NaN si falla la conexión.',
    example: 'float h = dht.readHumidity();',
  },
  readTemperature: {
    lib: 'DHT.h',
    sig: 'float t = dht.readTemperature(esFahrenheit)',
    desc: 'Lee la temperatura en °C (por defecto) o en °F si pasas true.',
    example: 'float t = dht.readTemperature();',
  },
  computeHeatIndex: {
    lib: 'DHT.h',
    sig: 'float hic = dht.computeHeatIndex(temp, hum, false)',
    desc: 'Calcula la sensación térmica (índice de calor). Usa false al final para trabajar en °C.',
    example: 'float hic = dht.computeHeatIndex(t, h, false);',
  },
  isnan: {
    lib: 'DHT.h / Math',
    sig: 'isnan(valor)',
    desc: 'Devuelve verdadero (1) si el número no es válido (NaN), útil para comprobar errores del DHT.',
    example: 'if (isnan(h) || isnan(t)) return;',
  },

  // === LiquidCrystal_I2C.h ===
  LiquidCrystal_I2C: {
    lib: 'LiquidCrystal_I2C.h',
    sig: 'LiquidCrystal_I2C lcd(0x27, 16, 2);',
    desc: 'Crea una pantalla LCD I2C (dirección habitual 0x27, 16 columnas, 2 filas).',
    example: 'LiquidCrystal_I2C lcd(0x27, 16, 2);',
  },
  init: {
    lib: 'LiquidCrystal_I2C.h',
    sig: 'lcd.init()',
    desc: 'Inicializa la pantalla LCD I2C dentro de setup().',
    example: 'lcd.init(); lcd.backlight();',
  },
  backlight: {
    lib: 'LiquidCrystal_I2C.h',
    sig: 'lcd.backlight()',
    desc: 'Enciende la luz de fondo de la pantalla LCD.',
    example: 'lcd.backlight();',
  },
  noBacklight: {
    lib: 'LiquidCrystal_I2C.h',
    sig: 'lcd.noBacklight()',
    desc: 'Apaga la luz de fondo de la pantalla LCD.',
    example: 'lcd.noBacklight();',
  },
  clear: {
    lib: 'LiquidCrystal_I2C.h',
    sig: 'lcd.clear()',
    desc: 'Borra todo el texto de la pantalla LCD y devuelve el cursor a (0, 0).',
    example: 'lcd.clear();',
  },
  setCursor: {
    lib: 'LiquidCrystal_I2C.h',
    sig: 'lcd.setCursor(columna, fila)',
    desc: 'Sitúa el cursor de escritura (columna 0–15, fila 0 o 1).',
    example: 'lcd.setCursor(0, 1); lcd.print("Hola!");',
  },

  // === SoftwareSerial.h ===
  SoftwareSerial: {
    lib: 'SoftwareSerial.h',
    sig: 'SoftwareSerial bt(pinRX, pinTX);',
    desc: 'Crea un puerto serie virtual para módulos Bluetooth (HC-05/HC-06). Recuerda cruzar cables: TXD del módulo → pinRX, RXD → pinTX.',
    example: 'SoftwareSerial bt(10, 11);  // Luego bt.begin(9600);',
  },

  // === Core Arduino ===
  pinMode: {
    lib: 'Arduino',
    sig: 'pinMode(pin, modo)',
    desc: 'Configura un pin como OUTPUT (salida), INPUT (entrada) o INPUT_PULLUP (entrada con resistencia interna).',
    example: 'pinMode(13, OUTPUT);',
  },
  digitalWrite: {
    lib: 'Arduino',
    sig: 'digitalWrite(pin, valor)',
    desc: 'Pone un pin de salida en HIGH (5V) o LOW (0V).',
    example: 'digitalWrite(13, HIGH);',
  },
  digitalRead: {
    lib: 'Arduino',
    sig: 'int estado = digitalRead(pin)',
    desc: 'Lee un pin digital y devuelve HIGH (1) o LOW (0).',
    example: 'if (digitalRead(2) == LOW) { ... }',
  },
  analogRead: {
    lib: 'Arduino',
    sig: 'int val = analogRead(pinAnalogico)',
    desc: 'Lee el voltaje (0V–5V) en A0–A15 y devuelve un entero de 0 a 1023.',
    example: 'int val = analogRead(A0);',
  },
  analogWrite: {
    lib: 'Arduino',
    sig: 'analogWrite(pinPWM, valor)',
    desc: 'Genera una señal PWM (0 a 255) para regular brillo de LEDs o velocidad de motores.',
    example: 'analogWrite(9, 128);  // 50% potencia',
  },
  delay: {
    lib: 'Arduino',
    sig: 'delay(milisegundos)',
    desc: 'Pausa el programa el tiempo indicado (1000 ms = 1 segundo).',
    example: 'delay(1000);',
  },
  millis: {
    lib: 'Arduino',
    sig: 'unsigned long t = millis()',
    desc: 'Devuelve los milisegundos transcurridos desde que arrancó el Arduino.',
    example: 'if (millis() - ultimo > 500) { ... }',
  },
  map: {
    lib: 'Arduino',
    sig: 'map(valor, deMin, deMax, aMin, aMax)',
    desc: 'Reescala un número de un rango a otro (ej. 0–1023 a 0–180° o 0–255).',
    example: 'int ang = map(val, 0, 1023, 0, 180);',
  },
  constrain: {
    lib: 'Arduino',
    sig: 'constrain(x, min, max)',
    desc: 'Limita un valor x para que nunca salga del intervalo [min, max].',
    example: 'brillo = constrain(brillo, 0, 255);',
  },
  tone: {
    lib: 'Arduino',
    sig: 'tone(pin, frecuenciaHz, duracionMs)',
    desc: 'Hace sonar un buzzer en la frecuencia indicada (la duración es opcional).',
    example: 'tone(8, 440, 300);  // Nota La',
  },
  noTone: {
    lib: 'Arduino',
    sig: 'noTone(pin)',
    desc: 'Detiene el sonido generado por tone() en ese pin.',
    example: 'noTone(8);',
  },
  pulseIn: {
    lib: 'Arduino',
    sig: 'long us = pulseIn(pin, HIGH)',
    desc: 'Mide la duración de un pulso en microsegundos (muy usado en el pin ECHO del HC-SR04).',
    example: 'long duracion = pulseIn(ECHO, HIGH);',
  },
  Serial: {
    lib: 'Serial',
    sig: 'Serial.begin(9600) / Serial.println(texto)',
    desc: 'Envía y recibe datos por el Monitor Serie para depurar tu programa.',
    example: 'Serial.begin(9600); Serial.println("Listo");',
  },
  begin: {
    lib: 'Serial / DHT / LCD',
    sig: 'objeto.begin(...)',
    desc: 'Inicializa la comunicación serie (Serial.begin(9600)) o un sensor/pantalla (dht.begin()).',
    example: 'Serial.begin(9600);',
  },
  print: {
    lib: 'Serial / LCD',
    sig: 'Serial.print(valor) / lcd.print(valor)',
    desc: 'Imprime texto o números sin salto de línea al final.',
    example: 'Serial.print("Temp: ");',
  },
  println: {
    lib: 'Serial',
    sig: 'Serial.println(valor)',
    desc: 'Imprime texto o números en el Monitor Serie y salta a la línea siguiente.',
    example: 'Serial.println(distancia);',
  },
  available: {
    lib: 'Serial',
    sig: 'Serial.available()',
    desc: 'Devuelve cuántos caracteres han llegado al Monitor Serie listos para leer.',
    example: 'if (Serial.available() > 0) { ... }',
  },
  read: {
    lib: 'Serial / Servo',
    sig: 'Serial.read() / miServo.read()',
    desc: 'Lee el siguiente carácter del Monitor Serie, o el ángulo actual del servomotor.',
    example: 'char c = Serial.read();',
  },
};
