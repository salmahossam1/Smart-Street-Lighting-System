# Smart Street Lighting System

An IoT-based street lighting prototype that automatically switches three LEDs on when an object is detected and turns them off after 10 seconds without detection. The system combines embedded control, cloud telemetry and a responsive monitoring dashboard.

**[Open the live dashboard](https://salmahossam1.github.io/Smart-Street-Lighting-System/)**

## 🎥 Project Demo

A short demonstration of the physical ESP32 prototype, automatic lighting control, ThingSpeak integration, and near real-time dashboard monitoring.

https://github.com/user-attachments/assets/7f86ca7c-a3ef-448c-b3c5-2f1902acc018

![Dashboard showing object detection](images/dashboard-detected.png)

## System architecture

```text
IR sensor → ESP32 → Three synchronized LEDs
              ↓ Wi-Fi
          ThingSpeak
              ↓ HTTP polling
          Web dashboard
```

## Features

- Automatic object detection and lighting control with a 10-second shutdown delay.
- Local lighting control without a continuous internet connection.
- Near-real-time monitoring, street visualization and estimated shutdown timer.
- Estimated energy savings, operating time, historical charts and CSV export.
- Responsive web interface hosted on GitHub Pages.

## Hardware prototype

| Lights ON | Lights OFF |
| --- | --- |
| <img src="images/lights-on.jpeg" width="300" alt="Prototype with LEDs on"> | <img src="images/lights-off.jpeg" width="300" alt="Prototype with LEDs off"> |

### Components and connections

ESP32 development board, IR obstacle sensor, three LEDs, three 220-ohm resistors, breadboard, jumper wires and USB cable.

| Component | ESP32 connection |
| --- | --- |
| IR sensor OUT (active LOW) | GPIO 13 |
| IR sensor VCC / GND | 3.3 V / GND |
| LED 1 | GPIO 26 |
| LED 2 | GPIO 27 |
| LED 3 | GPIO 25 |

Each LED uses its own series resistor and a common ground.

## Cloud integration

The ESP32 uploads readings to ThingSpeak approximately every 16 seconds. The dashboard polls every 5 seconds.

| Field | Description |
| --- | --- |
| 1 | Object detected (1/0) |
| 2 | Lighting state (1/0) |
| 3 | Estimated energy saving (%) |
| 4 | Cumulative light ON time (minutes since restart) |

Estimated savings = (1 − light ON time / total system time) × 100. This assumes constant lighting power when on and excludes controller consumption. It is not a direct electricity measurement.

## Dashboard screenshots

### Shutdown countdown
![Estimated countdown](images/dashboard-countdown.png)

### Standby mode
![Lights off](images/dashboard-off.png)

### Analytics
![Analytics](images/dashboard-analytics.png)

### Historical data
![Historical readings](images/dashboard-history.png)

### ThingSpeak
![Cloud monitoring](images/thingspeak.png)

## Getting started

1. Install Arduino IDE, the ESP32 board package and the ThingSpeak library.
2. Assemble the circuit using the pin mapping above.
3. Open `Smart_Street_Lighting_System/Smart_Street_Lighting_System.ino` and enter your own Wi-Fi credentials, ThingSpeak channel ID and write API key locally.
4. Upload to your ESP32 and open Serial Monitor at 115200 baud.
5. For your own public ThingSpeak channel, update the channel ID in `script.js`.
6. Open `index.html` using a local web server or deploy the web files using GitHub Pages.

Never commit real Wi-Fi passwords or write API keys.

## Limitations

This is a small-scale prototype, not a road-ready installation. All three lights operate together. Cloud sampling may miss short events, and the countdown is estimated rather than measured directly. The public dashboard displays the latest reported state, not independent confirmation of hardware connectivity.

## Technologies

ESP32 · Arduino C++ · IR sensor · Wi-Fi · ThingSpeak · HTML · CSS · JavaScript · Chart.js · GitHub Pages
