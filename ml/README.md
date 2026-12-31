# The pothole model

YOLO11n at 416 px, exported to ONNX (10.5 MB), run in the browser with ONNX Runtime Web.

| Test set, never trained on | Photos | Potholes | Precision | Recall | mAP50 |
|---|---|---|---|---|---|
| Indian roads, mixed photos | 18 | 58 | 0.62 | 0.52 | 0.53 |
| Pune, from a scooter | 19 | 21 | 0.81 | 0.61 | 0.71 |
| Night, flash or street light | 21 | 22 | 0.77 | 0.92 | 0.94 |
| Highway camera, Brazil | 96 | 157 | 0.62 | 0.59 | 0.60 |

These sets are small, so the numbers can move a lot. The night photos show only a few different holes, from the same streets and days as the training photos, so expect a lower score on other roads at night. The highway set also chose the best epoch of step 3, so its score is slightly generous.

At the score limit the app uses (0.35), compared with the version before the night and Pune photos:

| Test set | Found before | Found now | False alarms before | False alarms now |
|---|---|---|---|---|
| Indian roads | 35 of 58 | 34 of 58 | 12 | 11 |
| Pune | 15 of 21 | 15 of 21 | 11 | 7 |
| Night | 9 of 22 | 18 of 22 | 7 | 4 |
| Highway, Brazil | 93 of 157 | 91 of 157 | 33 | 33 |

## Training

1. Start from the official Ultralytics `yolo11n.pt`.
2. Pretrain for 14 epochs on 564 pothole images plus 200 clean ones from [Cracks and Potholes in Road Images](https://github.com/biankatpas/Cracks-and-Potholes-in-Road-Images-Dataset) (MIT). Masks were turned into boxes.
3. Fine-tune for 24 epochs with 54 Indian photos added. The boxes in `indian_labels.txt` were drawn by an AI assistant from downsized images. Check them by hand before relying on them.
4. Fine-tune for 20 more epochs with 56 photos from Pune ([QR4Change](https://data.mendeley.com/datasets/zndzygc3p3), CC BY 4.0) and 49 night photos ([Bengkulu Nighttime Pothole Dataset](https://github.com/Bumbii12/Bengkulu-Nighttime-Pothole-Dataset), CC BY 4.0) added. The Pune boxes in `pune_labels.json` were also drawn by an AI assistant. The night set was published as a test set, so we split it by pothole: the holes in our night score were never in training.
5. Average the weights of steps 3 and 4, half each. Step 4 alone was better at night but found only 26 of the 58 Indian potholes. The half-and-half mix was the only one tried.

## Data rights

The Indian photos come from [IRDID](https://github.com/ahs695/Indian-Road-Damage-Infrastructure-Dataset). It is labelled CC BY 4.0, but its own source list names news and stock sites, so the label may not hold. None of those photos are in this repository. Replace them with your own footage before selling anything.

## Known misses

Large collapses and sinkholes, potholes far from the camera, and damage in deep shade. Manhole covers and concrete slabs can still fool it. The next step is a few thousand labelled frames from Indian dashcams.
