import torch; torch.set_num_threads(3)
from ultralytics import YOLO
YOLO('yolo11n.pt').train(data='br.yaml',imgsz=416,epochs=14,batch=16,workers=1,device='cpu',plots=False,project='./ml/runs',name='pre',exist_ok=True,freeze=0,close_mosaic=3,optimizer='AdamW',lr0=.001,warmup_epochs=1,verbose=False)
