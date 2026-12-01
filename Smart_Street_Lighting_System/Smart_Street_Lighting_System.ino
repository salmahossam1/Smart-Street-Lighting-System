#include <WiFi.h>
#include <ThingSpeak.h>

// ---------- Pins ----------
#define IR_PIN 13

#define LED1_PIN 26
#define LED2_PIN 27
#define LED3_PIN 25

// ---------- WiFi ----------
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";

// ---------- ThingSpeak ----------
unsigned long channelID = 3601169;
const char* writeAPIKey = "YOUR_THINGSPEAK_WRITE_API_KEY";

WiFiClient client;

// ---------- Time Settings ----------
const unsigned long OFF_DELAY = 10000;
const unsigned long updateInterval = 16000;
const unsigned long printInterval = 1000;
const unsigned long wifiRetryInterval = 60000;

// ---------- Timers ----------
unsigned long lastDetection = 0;
unsigned long lastUpdate = 0;
unsigned long lastPrint = 0;
unsigned long lastLoopTime = 0;
unsigned long lastWiFiRetry = 0;

// ---------- System Status ----------
bool lightState = false;
bool objectDetected = false;
bool wasConnected = false;

// ---------- Energy Statistics ----------
uint64_t totalLightOnTime = 0;
uint64_t totalSystemTime = 0;

float energySaving = 0.0;
float operatingTime = 0.0;

// ---------- Setup ----------
void setup() {

  Serial.begin(115200);

  pinMode(IR_PIN, INPUT_PULLUP);

  pinMode(LED1_PIN, OUTPUT);
  pinMode(LED2_PIN, OUTPUT);
  pinMode(LED3_PIN, OUTPUT);

  digitalWrite(LED1_PIN, LOW);
  digitalWrite(LED2_PIN, LOW);
  digitalWrite(LED3_PIN, LOW);

  Serial.println("=============================");
  Serial.println("EcoLight System Started!");
  Serial.println("=============================");

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(ssid, password);

  Serial.println("Connecting to WiFi...");

  ThingSpeak.begin(client);

  lastLoopTime = millis();
  lastWiFiRetry = millis();
}

// ---------- WiFi Management ----------
void manageWiFi(unsigned long currentTime) {

  bool connected = WiFi.status() == WL_CONNECTED;

  if (connected && !wasConnected) {

    Serial.println("WiFi Connected Successfully!");

    Serial.print("IP Address: ");
    Serial.println(WiFi.localIP());
  }

  if (!connected) {

    if (wasConnected) {

      Serial.println("WiFi Connection Lost!");

      lastWiFiRetry = currentTime;
    }

    if (currentTime - lastWiFiRetry >= wifiRetryInterval) {

      lastWiFiRetry = currentTime;

      Serial.println("Reconnecting to WiFi...");

      Serial.print("WiFi Status Code: ");
      Serial.println(WiFi.status());

      WiFi.disconnect();
      WiFi.begin(ssid, password);
    }
  }

  wasConnected = connected;
}

// ---------- Main Loop ----------
void loop() {

  unsigned long currentTime = millis();

  // Calculate operating time
  unsigned long elapsedTime = currentTime - lastLoopTime;

  totalSystemTime += elapsedTime;

  if (lightState) {
    totalLightOnTime += elapsedTime;
  }

  lastLoopTime = currentTime;

  // Read IR Sensor (Active LOW)
  objectDetected = digitalRead(IR_PIN) == LOW;

  // ---------- Automatic Lighting Control ----------
  if (objectDetected) {

    lastDetection = currentTime;

    if (!lightState) {

      lightState = true;

      Serial.println("Object Detected - Lights ON");
    }
  }

  // ---------- Turn Lights OFF After 10 Seconds ----------
  if (lightState &&
      currentTime - lastDetection >= OFF_DELAY) {

    lightState = false;

    Serial.println("No Object - Lights OFF");
  }

  // ---------- Control 3 LEDs ----------
  digitalWrite(LED1_PIN, lightState ? HIGH : LOW);
  digitalWrite(LED2_PIN, lightState ? HIGH : LOW);
  digitalWrite(LED3_PIN, lightState ? HIGH : LOW);

  // ---------- Calculate Energy Statistics ----------
  operatingTime = totalLightOnTime / 60000.0;

  if (totalSystemTime > 0) {

    energySaving = 100.0 *
      (1.0 - (double)totalLightOnTime / totalSystemTime);
  }

  // ---------- Manage WiFi ----------
  manageWiFi(currentTime);

  // ---------- Serial Monitor ----------
  if (currentTime - lastPrint >= printInterval) {

    lastPrint = currentTime;

    Serial.println("-----------------------------");
    Serial.println("EcoLight - Smart Stair Light");

    Serial.print("Object Status: ");
    Serial.println(objectDetected ? "Detected" : "No Object");

    Serial.print("Light Status: ");
    Serial.println(lightState ? "ON" : "OFF");

    Serial.print("LED 1: ");
    Serial.println(lightState ? "ON" : "OFF");

    Serial.print("LED 2: ");
    Serial.println(lightState ? "ON" : "OFF");

    Serial.print("LED 3: ");
    Serial.println(lightState ? "ON" : "OFF");

    Serial.print("Estimated Energy Saving: ");
    Serial.print(energySaving, 2);
    Serial.println("%");

    Serial.print("Light Operating Time: ");
    Serial.print(operatingTime, 2);
    Serial.println(" min");

    Serial.print("WiFi Status: ");

    if (WiFi.status() == WL_CONNECTED) {
      Serial.println("Connected");
    }
    else {
      Serial.println("Disconnected / Connecting...");
    }

    Serial.println("-----------------------------");
  }

  // ---------- ThingSpeak ----------
  if (WiFi.status() == WL_CONNECTED &&
      currentTime - lastUpdate >= updateInterval) {

    lastUpdate = currentTime;

    ThingSpeak.setField(1, objectDetected ? 1 : 0);
    ThingSpeak.setField(2, lightState ? 1 : 0);
    ThingSpeak.setField(3, energySaving);
    ThingSpeak.setField(4, operatingTime);

    int response = ThingSpeak.writeFields(
      channelID,
      writeAPIKey
    );

    if (response == 200) {

      Serial.println("IoT Data Sent Successfully!");
    }
    else {

      Serial.print("ThingSpeak Error: ");
      Serial.println(response);
    }
  }

  delay(50);
}