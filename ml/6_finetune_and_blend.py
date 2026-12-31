# 20 more epochs on the wider mix, then an even average with the earlier model.
import torch
from ultralytics import YOLO
OLD, NEW = 'runs/ft/weights/best.pt', 'runs/ft2/weights/last.pt'
YOLO(OLD).train(data='mix.yaml', imgsz=416, epochs=20, batch=16, device='cpu', project='runs', name='ft2', exist_ok=True, optimizer='AdamW', lr0=.0007, lrf=.05, warmup_epochs=1, close_mosaic=5, degrees=4, scale=.6, hsv_v=.6, erasing=0)
load = lambda p: torch.load(p, map_location='cpu', weights_only=False)
old, ck = load(OLD), load(NEW); a = (old.get('ema') or old['model']).float().state_dict(); m = (ck.get('ema') or ck['model']).float(); b = m.state_dict()
m.load_state_dict({k: (a[k] + b[k]) / 2 if b[k].is_floating_point() else b[k] for k in b}); ck.update(model=m, ema=None); torch.save(ck, 'pothole.pt')
YOLO('pothole.pt').export(format='onnx', imgsz=416, opset=17, simplify=True)
