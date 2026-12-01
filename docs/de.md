# ROMY

Steuern Sie Ihren **ROMY**-Saugroboter (C5, L6 Performance, L6 Animal…) aus Gladys, **lokal**: Start, Stopp, zurück zur Station, Akkustand und Saugstufe. Gladys spricht direkt mit dem Roboter in Ihrem Heimnetz, ohne die ROMY-Cloud.

## Bevor Sie beginnen

- Roboter und Gladys müssen im **selben lokalen Netz** sein.
- Geben Sie dem Roboter im Router eine **feste IP-Adresse** (DHCP-Reservierung): Darüber findet Gladys ihn.
- Die lokale Schnittstelle des Roboters kann **gesperrt** sein. Ihr **8-stelliges** Passwort steht als QR-Code auf dem Etikett **unter dem Staubbehälter**, im Inneren des Roboters.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **ROMY** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Im Reiter **Konfiguration** der Integration:

| Feld                               | Zweck                                                                                                          |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| IP-Adresse des Roboters            | Zum Beispiel `192.168.1.50`. Fügen Sie `:port` nur hinzu, wenn der Roboter weder auf 8080, 10009 noch 80 hört. |
| Passwort der lokalen Schnittstelle | Die 8 Zeichen vom Etikett unter dem Staubbehälter. Leer lassen, wenn die Schnittstelle schon offen ist.        |
| Aktualisierungsintervall (s)       | Wie oft der Zustand des Roboters gelesen wird (standardmäßig 15 s, 5 bis 600 s).                               |
| Schwelle für niedrigen Akku (%)    | Wert, unter dem der Auslöser „Akku niedrig“ auslöst (standardmäßig 20 %, 0 schaltet ihn ab).                   |

Speichern Sie und klicken Sie auf **Verbindung testen**: Name, Firmware, Status und Akku des Roboters werden angezeigt. Andernfalls sagt die Meldung, was zu prüfen ist (Adresse, Passwort, Roboter eingeschaltet).

## Verwendung

Der Roboter erscheint im Reiter **Erkennung** der Integration: Klicken Sie auf **Hinzufügen**. Das Gladys-Gerät umfasst:

- **Status**: bereit, reinigt, fährt zur Station, in der Station, pausiert, braucht Hilfe;
- **Reinigung**: Reinigung starten (oder fortsetzen) und stoppen;
- **Saugstufe**: Standard, normal, leise, intensiv, extra leise, hoch, auto;
- **Zurück zur Station**;
- **Akku** (%) und **Lädt**;
- die Zähler des Roboters: gesamte Reinigungszeit (h), gereinigte Fläche (m²), gefahrene Strecke (m), Anzahl der Reinigungen.

## Szenen und Dashboards

**Szenen-Auslöser**

- **ROMY-Status geändert**: Der Roboter wechselt den Status. Filter auf den neuen und/oder vorherigen Status; Variablen `state`, `previous_state`, `battery`.
- **Reinigung beendet**: Der Roboter hat die Reinigung beendet (er fährt zur Station oder wartet); Variablen `duration_minutes` und `battery`.
- **Akku niedrig**: Der Akku fällt unter die Schwelle der Konfiguration; Variable `battery`.
- **Roboter-Warnung**: Roboter festgefahren oder angehoben, Staubbehälter entfernt, Wassertank leer (Wischmodelle). Filter auf die Warnung; Variablen `alert` und `mode`.
- **Roboter nicht erreichbar**: Der Roboter antwortet nicht mehr im lokalen Netz; Variable `reason`.

**Szenen-Aktionen**

- **Reinigung starten**, mit einer Saugstufe Ihrer Wahl (oder der aktuellen); Ausgabe `started`.
- **Roboter stoppen**; Ausgabe `stopped`.
- **Zurück zur Station**; Ausgabe `sent`.
- **Saugstufe einstellen**; Ausgabe `suction_mode`.
- **Roboterstatus lesen**: Ausgaben `reachable`, `state`, `battery`, `charging`, `suction_mode`, um die nächsten Aktionen davon abhängig zu machen (zum Beispiel „nur wenn der Akku über 50 % liegt“).

**Dashboard-Widget „ROMY-Saugroboter“**: Akku live, Status, Saugstufe, Laden, Staubbehälter, Wassertank und Verbindung, mit den Tasten **Starten**, **Stoppen**, **Station** und **Saugstufe** (Auswahl der Stufe).

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-romy/issues).
