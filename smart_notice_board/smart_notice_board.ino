#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <MD_Parola.h>
#include <MD_MAX72xx.h>
#include <SPI.h>
#include "secrets.h"


const char* WIFI_SSID = NOTICE_WIFI_SSID;
const char* WIFI_PASS = NOTICE_WIFI_PASS;
const char* DB_URL = "https://digital-notice-board-be939-default-rtdb.asia-southeast1.firebasedatabase.app/currentNotice.json";


#define HW_TYPE MD_MAX72XX::FC16_HW   
#define MAX_DEVICES 4
#define CS_PIN 5

MD_Parola display = MD_Parola(HW_TYPE, CS_PIN, MAX_DEVICES);

char curMsg[200] = "Connecting...";
String lastText = "";
unsigned long lastPoll = 0;
const unsigned long POLL_MS = 5000;

void fetchNotice() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    return;
  }
  WiFiClientSecure client;
  client.setInsecure(); 
  HTTPClient http;
  http.begin(client, DB_URL);
  int code = http.GET();
  if (code == 200) {
    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, http.getString());
    if (!err && !doc.isNull()) {
      String t = String(doc["title"] | "") + ": " + String(doc["message"] | "");
      if (t != lastText) {
        lastText = t;
        t.toCharArray(curMsg, sizeof(curMsg));
        display.displayReset();
        Serial.println("New notice: " + t);
      }
    }
  } else {
    Serial.printf("HTTP error: %d\n", code);
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  display.begin();
  display.setIntensity(2);  
  display.displayClear();
  display.displayScroll(curMsg, PA_LEFT, PA_SCROLL_LEFT, 100);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
}

void loop() {
  if (millis() - lastPoll > POLL_MS) {
    lastPoll = millis();
    fetchNotice();
  }
  if (display.displayAnimate()) {
    display.displayReset(); 
  }
}
