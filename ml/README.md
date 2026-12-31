# The pothole model

YOLO11n at 416 px, exported to ONNX (10.5 MB), run in the browser with ONNX Runtime Web.

| Test set (never trained on) | Images | Precision | Recall | mAP50 |
|---|---|---|---|---|
| Indian road photos | 18 (41 potholes) | 0.61 | 0.55 | 0.54 |
| Highway survey camera, Brazil | 96 (157 potholes) | 0.59 | 0.54 | 0.57 |

The Indian test is small, so these numbers can move a lot. The highway set also chose the best epoch, so its score is slightly generous.

## Training

1. Start from the official Ultralytics `yolo11n.pt`.
2. Pretrain for 14 epochs on 564 pothole images plus 200 clean ones from [Cracks and Potholes in Road Images](https://github.com/biankatpas/Cracks-and-Potholes-in-Road-Images-Dataset) (MIT). Masks were turned into boxes.
3. Fine-tune for 24 epochs with 54 Indian photos added. The boxes in `indian_labels.txt` were drawn by an AI assistant from downsized images. Check them by hand before relying on them.

## Data rights

The Indian photos come from [IRDID](https://github.com/ahs695/Indian-Road-Damage-Infrastructure-Dataset). It is labelled CC BY 4.0, but its own source list names news and stock sites, so the label may not hold. None of those photos are in this repository. Replace them with your own footage before selling anything.

## Known misses

Large collapses and sinkholes, night scenes, and potholes far from the camera. The next step is a few thousand labelled frames from Indian dashcams.
