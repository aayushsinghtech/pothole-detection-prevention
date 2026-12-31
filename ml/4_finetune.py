import torch; torch.set_num_threads(3)
from ultralytics import YOLO
R='./ml/'
YOLO(R+'runs/pre/weights/last.pt').train(data='mix.yaml',imgsz=416,epochs=24,batch=16,workers=1,device='cpu',plots=False,project=R+'runs',name='ft',exist_ok=True,optimizer='AdamW',lr0=.0008,lrf=.05,warmup_epochs=1,close_mosaic=5,degrees=4,scale=.6,hsv_v=.5,erasing=0,verbose=False)
