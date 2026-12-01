# ROMY

Control your **ROMY** robot vacuum (C5, L6 Performance, L6 Animal…) from Gladys, **locally**: start, stop, return to dock, battery level and suction mode. Gladys talks directly to the robot on your home network, without the ROMY cloud.

## Before you start

- The robot and Gladys must be on the **same local network**.
- Give the robot a **fixed IP address** in your router (DHCP reservation): Gladys finds it through it.
- The local interface of the robot may be **locked**. Its **8-character** password is printed as a QR code on the label **under the dust bin**, inside the robot.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **ROMY** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

In the **Configuration** tab of the integration:

| Field                     | Purpose                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| Robot IP address          | For example `192.168.1.50`. Add `:port` only if the robot listens on none of 8080, 10009 and 80. |
| Local interface password  | The 8 characters of the label under the dust bin. Leave empty if the interface is already open.  |
| Refresh interval (s)      | How often the robot state is read (15 s by default, 5 to 600 s).                                 |
| Low battery threshold (%) | Level under which the "Low battery" trigger fires (20 % by default, 0 to turn it off).           |

Save, then click **Test the connection**: the robot name, firmware, state and battery show up. Otherwise, the message says what to check (address, password, robot switched on).

## Usage

The robot shows up in the **Discovery** tab of the integration: click **Add**. The Gladys device gathers:

- **State**: idle, cleaning, returning to dock, docked, paused, needs help;
- **Cleaning**: start (or continue) and stop cleaning;
- **Suction mode**: default, normal, silent, intensive, super silent, high, auto;
- **Return to dock**;
- **Battery** (%) and **Charging**;
- the robot counters: total cleaning time (h), area cleaned (m²), distance driven (m), cleaning runs.

## Scenes and dashboards

**Scene triggers**

- **ROMY state changed**: the robot changes state. Filter on the new and/or the previous state; variables `state`, `previous_state`, `battery`.
- **Cleaning finished**: the robot stopped cleaning (it goes back to its dock or waits); variables `duration_minutes` and `battery`.
- **Low battery**: the battery drops below the threshold of the configuration; variable `battery`.
- **Robot alert**: robot stuck or lifted, dust bin removed, water tank empty (mopping models). Filter on the alert; variables `alert` and `mode`.
- **Robot unreachable**: the robot stopped answering on the local network; variable `reason`.

**Scene actions**

- **Start cleaning**, with a suction mode of your choice (or the current one); output `started`.
- **Stop the robot**; output `stopped`.
- **Return to dock**; output `sent`.
- **Set the suction mode**; output `suction_mode`.
- **Read the robot state**: outputs `reachable`, `state`, `battery`, `charging`, `suction_mode`, to gate the next actions (for example "only if the battery is above 50 %").

**"ROMY robot vacuum" dashboard widget**: live battery, state, suction mode, charging, dust bin, water tank and connection, with the **Start**, **Stop**, **Dock** and **Suction** (mode choice) buttons.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-romy/issues).
