<div align="center">

<img src="public/icon.svg" width="88" alt="Red warning triangle with a pothole">

# Pothole Detection and Prevention

**Smarter roads. Safer journeys.**

One system that spots a pothole, confirms it, steers drivers around it, gets it repaired,<br>and shows which road will fail next.

![React 19](https://img.shields.io/badge/React_19-17191d?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-17191d?logo=typescript)
![YOLO11n](https://img.shields.io/badge/YOLO11n-in_the_browser-ffc629?labelColor=17191d)
![three.js](https://img.shields.io/badge/three.js-17191d?logo=threedotjs)
![MapLibre](https://img.shields.io/badge/MapLibre-17191d?logo=maplibre)
![No server](https://img.shields.io/badge/server-none-0f7a43?labelColor=17191d)

### [Open the live demo](https://aayushsinghtech.github.io/pothole-detection-prevention/)

[Screens](#screens) · [How it works](#how-it-works) · [Run it](#run-it) · [Deploy](#deploy) · [What is real](#what-is-real-and-what-is-simulated) · [Limits](#limits)

</div>

![Overview screen with a map of Bengaluru potholes](docs/overview.jpg)

## Why

The Indian government told Parliament that [2,385 people died in pothole-related crashes in 2024](https://telanganatoday.com/pothole-related-deaths-rise-53-per-cent-in-five-years-centre-tells-parliament). Three things make potholes hard to beat:

| Challenge | Our answer |
|---|---|
| Poor light, rain and shake fool cameras | A motion sensor confirms what the camera sees |
| Speed breakers and manholes cause false alarms | The sensor box compares body roll with body pitch to tell them apart |
| Phones are slow and data is costly | The AI model is 10.5 MB and runs on the device, so no photo is uploaded |

## How it works

```mermaid
flowchart LR
  A["Spot it<br>camera AI"] --> C{"Confirmed by<br>two sources?"}
  B["Feel it<br>sensor box"] --> C
  C -- yes --> D["Steer around it<br>smoothest and safest routes"]
  C -- yes --> E["Fix it<br>ranked ticket and letter"]
  E --> F{"Do passing vehicles<br>still feel a jolt?"}
  F -- yes --> E
  F -- "no, 10 smooth passes" --> G["Closed on evidence"]
  G --> H["Stop the next one<br>forecast and budget"]
```

New here? Press **Start the 5-step tour** on the first screen. It follows one pothole through every step.

## Screens

### 1. Camera AI

Test it on 25 sample photos, your own photo or video, or a live camera. The samples come in three groups: **clear**, **difficult** (night, mud, shade, far away) and **tricks** with no pothole at all, such as drains and manhole covers. Tick **Show the answers** to compare the AI with the labelled potholes, misses included.

Daylight, rain and shake sliders make any picture harder.

![Camera AI marking potholes on a highway](docs/camera.jpg)

### 2. Sensor box

A 3D drive along a Bengaluru street with a suspension model for each vehicle. The detector sees only motion, never the road. You can also turn your phone into the sensor.

- Drive a car, auto, bus or ambulance. Steer with the arrow keys; the vehicle stays where you put it.
- Watch from outside, from the driver's seat or beside the wheel, by day, evening or night, in rain, in slow motion, with sound.
- Potholes the network already knows are marked ahead, and the vehicle can steer around them.

| On the road | Inside the box |
|---|---|
| ![Car hitting a pothole in the simulation](docs/sensor.jpg) | ![Exploded view of the sensor box](docs/sensor-box.jpg) |

| A bus wheel in a pothole | Driver's view on a rainy night |
|---|---|
| ![Bus wheel dropping into a pothole](docs/sensor-wheel.jpg) | ![Driver's view with a known pothole marked ahead](docs/sensor-night.jpg) |

**What the box records**

| Data | How it is used |
|---|---|
| GPS position, heading, speed, time | Places the jolt on the map |
| Up-down force, body roll, body pitch, 100 times a second | Tells a pothole from a speed breaker or a cover |
| Which wheel dropped, and estimated depth | Goes into the repair ticket |
| Road roughness for every 100 m | Shows wear before a pothole forms |

Each jolt is sent as one 24-byte packet with a checksum. Events and raw motion can be saved as CSV.

### 3. Routes

Compares real alternative roads and picks the best one for each goal within the extra time you accept.

![Fastest, smoothest and safest routes compared](docs/routes.jpg)

| Goal | What it minimises |
|---|---|
| **Fastest** | Travel time, including braking for potholes |
| **Smoothest** | The number and depth of potholes |
| **Safest** | Deep potholes, big junctions, highway stretches and dark lanes |

The result depends on the vehicle, time of day and weather. If two goals share the same road, the app says so. Routes open in Google Maps, with spoken alerts in English, Hindi and Kannada during the preview.

### 4. Repair desk

Tickets are ranked by severity, traffic and waiting time. Each one has a ready complaint letter. Ten smooth passes close a repair, and two jolts reopen it.

![Repair desk with ranked tickets](docs/repair-desk.jpg)

### 5. Prevention

Forecasts which roads will fail next from rain, traffic and wear, then spends a budget where it prevents the most potholes.

![Prevention map with risky and treated roads](docs/prevention.jpg)

### On a phone

| | | | |
|---|---|---|---|
| ![Overview on a phone](docs/phone-overview.jpg) | ![Camera on a phone](docs/phone-camera.jpg) | ![Sensor box on a phone](docs/phone-sensor.jpg) | ![Routes on a phone](docs/phone-routes.jpg) |

## Run it

You need Node.js 22.

```bash
git clone https://github.com/aayushsinghtech/pothole-detection-prevention.git
```

```bash
cd pothole-detection-prevention && npm install
```

```bash
npm run dev
```

`npm test` checks the routes, one-way roads, the Google Maps link, the data packet, and that each vehicle's wheels really meet the potholes and are named correctly.

## Deploy

**Vercel:** [import this repository](https://vercel.com/new) and press Deploy. There is nothing to configure. `vercel.json` also turns on multi-threaded AI.

**GitHub Pages:** open Settings, then Pages, and set Source to GitHub Actions. Every push to `main` then deploys.

Live camera, location and phone motion need HTTPS, which both provide.

## What is real and what is simulated

| Part | Status |
|---|---|
| Pothole AI model | **Real.** Trained for this project |
| Bengaluru road map, 1,571 km | **Real.** Overture Maps and OpenStreetMap |
| Route finding | **Real.** Computed live from the potholes on the map |
| Phone as sensor | **Real.** Reads the phone's motion sensor |
| Sensor box | Real detector on a **simulated** road and vehicle |
| Potholes on the map | **Sample data**, plus any you add |
| Repair desk | Working flow, but **no authority is connected** |
| Forecast, costs and due dates | **Assumptions** we chose |

### How good is the AI?

| Test set, never trained on | Photos | Potholes | Precision | Recall | mAP50 |
|---|---|---|---|---|---|
| Indian roads, mixed photos | 18 | 58 | 0.62 | 0.52 | 0.53 |
| Pune, from a scooter | 19 | 21 | 0.81 | 0.61 | 0.71 |
| Night, flash or street light | 21 | 22 | 0.77 | 0.92 | 0.94 |
| Highway camera, Brazil | 96 | 157 | 0.62 | 0.59 | 0.60 |

These are early results on small tests, and the night photos show only a few different holes. Training steps, data sources and known misses are in [`ml/README.md`](ml/README.md).

## Project layout

```text
src/views/       one file per screen
src/lib/         routing, suspension physics, forecast, tickets, tests
src/components/  map and 3D stage
src/world/       3D street, vehicles, weather and sound, all drawn in code
src/workers/     AI model runner
public/          road data, model, sample photos
ml/              training scripts and model notes
```

## Limits

- Reports stay in one browser. Sharing them needs a database.
- Google Maps cannot be told about potholes. We pass it stops along our route, and it may choose its own roads between them.
- Travel times use average speeds, not live traffic.
- The model misses large collapses and distant potholes, and manhole covers can still fool it.

## What comes next

1. A shared database, so every report reaches every driver
2. A few thousand labelled frames from Indian dashcams
3. A first real sensor box (ESP32, MPU-6050, GPS) on a campus vehicle
4. A pilot with one ward office

## Sustainable Development Goals

**3** Good health and well-being · **9** Industry, innovation and infrastructure · **11** Sustainable cities and communities

## Credits and licences

- Roads and places: Overture Maps Foundation and © OpenStreetMap contributors (ODbL)
- Photos: Gangaasoonu and Rrthakur22 on Wikimedia Commons (CC BY-SA 4.0), [QR4Change photos from Pune](https://data.mendeley.com/datasets/zndzygc3p3) (CC BY 4.0, some cropped, with faces and plates blurred), the [Bengkulu Nighttime Pothole Dataset](https://github.com/Bumbii12/Bengkulu-Nighttime-Pothole-Dataset) (CC BY 4.0), and [DNIT highway images](https://github.com/biankatpas/Cracks-and-Potholes-in-Road-Images-Dataset) (MIT)
- Model: Ultralytics YOLO11, AGPL-3.0. A closed-source product needs their commercial licence or a model from another family.
