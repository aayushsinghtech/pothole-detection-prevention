# Pothole Detection and Prevention

Smarter roads. Safer journeys. A working prototype that follows a pothole from the photo that finds it to the traffic that proves it is fixed, on real Bengaluru roads.

| Screen | What it does | Status |
|---|---|---|
| Camera AI | Finds potholes in photos, video or the live camera, inside the browser. Daylight, rain and shake sliders test it. | Real model |
| Sensor box | 3D drive with a suspension model. The detector sees only motion and tells potholes from speed breakers and manholes. A phone can be the sensor too. | Real algorithm, simulated road |
| Routes | Fastest, smoothest and safest route by vehicle, time and weather. Opens in Google Maps through waypoints. | Real roads, sample potholes |
| Repair desk | Ranked tickets, complaint letter, CSV export. Ten smooth passes close a repair, two jolts reopen it. | Simulated workflow |
| Prevention | Forecasts which roads fail next and spends a budget where it prevents the most. | Simulated wear, assumed weights |

## Run

```bash
npm install
```

```bash
npm run dev
```

`npm test` checks routing, one-way roads, the Google Maps link and sensor accuracy for each vehicle.

## Deploy

- **Vercel:** import the repository. It detects Vite, and `vercel.json` turns on multi-threaded AI.
- **GitHub Pages:** Settings, Pages, Source: GitHub Actions. Every push to `main` deploys.

## Limits to know

- Reports are saved in one browser. Sharing them between people needs a database.
- Google Maps cannot be told about potholes. The app computes the route and passes three stops along it. Google may still pick its own roads between stops.
- Offices, due dates, costs and forecast weights are placeholders.
- `ml/README.md` covers the model, its scores and data licences. Ultralytics YOLO is AGPL-3.0: a closed-source product needs their commercial licence or a retrained model from another family.

## Data

Roads, lakes and places: Overture Maps Foundation and © OpenStreetMap contributors (ODbL). Photo credits are on the About screen.
