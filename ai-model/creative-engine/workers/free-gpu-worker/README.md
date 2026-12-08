# Free GPU Notebook Worker

This worker is a user-launched, temporary inference runner. It is not an always-on server and must not be used to evade provider quotas or session restrictions.

## Responsibilities

1. Check that a GPU is actually available.
2. Confirm the selected ComfyUI workflow and model are allowlisted and licensed for the intended use.
3. Start ComfyUI in the notebook session.
4. Submit one approved workflow at a time.
5. Save generated files to the notebook workspace.
6. Write a metadata manifest with task, model ID/revision, workflow version, seed, dimensions, and output filenames.
7. Stop when the provider session ends or its permitted quota is exhausted.

## Runtime check

Run this in the notebook before installing or downloading large models:

```python
import torch

print("CUDA available:", torch.cuda.is_available())
if torch.cuda.is_available():
    print("GPU:", torch.cuda.get_device_name(0))
    print("VRAM GiB:", round(
        torch.cuda.get_device_properties(0).total_memory / 1024**3, 2
    ))
else:
    print("No CUDA GPU. Use this session for preparation only.")
```

A CUDA check does not detect every non-NVIDIA accelerator. This initial worker design targets NVIDIA/CUDA; other accelerator backends need their own tested setup.

## Provider portability

Keep provider-specific installation commands in separate notebook setup cells. Do not hardcode provider tokens, personal credentials, or storage secrets. Never assume that a provider allows public web serving, persistent background processes, or redistribution of generated files; check its current terms first.

## First milestone

Use a free GPU session only when it is actually offered. Run a small image workflow first, verify the output, then consider video. Do not download a large video checkpoint before checking its model card, license, VRAM requirement, and the current runtime's available memory.

## Current status

Specification only. No worker implementation is deployed or running.
