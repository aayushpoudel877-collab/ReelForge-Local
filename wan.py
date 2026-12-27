"""Install weights or generate a silent portrait clip on explicit request."""
from pathlib import Path
import sys
import time
import os

root = Path(__file__).resolve().parent
os.environ['HF_HOME'] = str(root / 'hf')
os.environ['HF_HUB_DISABLE_TELEMETRY'] = '1'
os.environ['TORCH_HOME'] = str(root / 'torch')
import torch
from diffusers import AutoencoderKLWan, WanPipeline
from diffusers.utils import export_to_video
from huggingface_hub import snapshot_download

model = root / 'wan'
if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported():
    raise RuntimeError('A CUDA GPU with BF16 and a compatible NVIDIA driver is required.')
if sys.argv[1:] == ['setup']:
    snapshot_download('Wan-AI/Wan2.1-T2V-1.3B-Diffusers', local_dir=model,
                      allow_patterns=['*.json','*.safetensors','*.model','*.txt'])
    WanPipeline.load_config(str(model), local_files_only=True)
    for part in ('text_encoder','transformer','vae'):
        if not any((model / part).glob('*.safetensors')):
            raise RuntimeError('Missing weights for ' + part)
    print('Wan weights ready')
else:
    prompt = input('Describe your vertical shot in English: ').strip()
    if not prompt:
        sys.exit('Empty prompt')
    vae = AutoencoderKLWan.from_pretrained(str(model), subfolder='vae',
                                          torch_dtype=torch.float32, local_files_only=True)
    pipe = WanPipeline.from_pretrained(str(model), vae=vae,
                 torch_dtype=torch.bfloat16, local_files_only=True)
    pipe.enable_model_cpu_offload()
    vae.enable_tiling()
    frames = pipe(prompt=prompt, width=432, height=768, num_frames=49,
                  num_inference_steps=30, guidance_scale=5).frames[0]
    dest = root / 'broll' / f'wan-{time.time_ns()}.mp4'
    export_to_video(frames, str(dest), fps=16)
    print(dest)
