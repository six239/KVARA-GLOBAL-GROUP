# KVARA Creative Engine — $0 Architecture

This is the isolated design workspace for KVARA image and video generation. It does not modify the production KGG Worker, frontend, bindings, databases, or deployment.

## Goal

Build a self-hosted generation stack around open-weight models and ComfyUI, using only genuinely free compute that the provider explicitly permits. No paid generation APIs, subscriptions, rented GPUs, or hidden paid dependencies are part of the initial design.

**Important cost reality:** software and eligible model weights can be free; GPU compute, storage, bandwidth, and reliable public availability are not guaranteed to be free. Free notebook GPUs are temporary, quota-limited, and may be unavailable. This architecture therefore starts as a user-launched batch-generation lab, not an always-on public generation service.

## Architecture

```text
KVARA UI (future integration; no production changes now)
        |
        v
Creative API / job specification
        |
        v
Job manifest (JSON; local or permitted free storage)
        |
        v
User-launched free GPU notebook worker
        |
        v
ComfyUI API on the same runtime
        |
        +--> Image workflow (text-to-image / image editing)
        |
        +--> Video workflow (text-to-video / image-to-video)
        |
        v
Output validation and metadata manifest
        |
        v
User download or permitted free storage
```

### Components

| Layer | Initial choice | Notes |
|---|---|---|
| Workflow engine | ComfyUI | Open-source node-based inference and workflow API |
| Image inference | An appropriately licensed Stable Diffusion-family checkpoint | Select exact model only after checking its model card and license |
| Video inference | An appropriately licensed open-weight video checkpoint, e.g. LTX-Video or Wan family | Hardware needs vary; start with a small supported workflow |
| Runtime | PyTorch + model-specific dependencies | Pin compatible versions per workflow |
| Compute | Free GPU notebook sessions when offered | User starts the session; no quota bypass or unattended keep-alive |
| Job format | JSON manifest | Portable between providers |
| Output | Local notebook files first | Optional storage only after reviewing free-tier limits and terms |
| Frontend integration | Later, through a separately approved API | Not connected to production in this phase |

## $0 operating rules

1. Use only free compute explicitly offered for the intended workload. Follow provider quotas, session limits, and restrictions.
2. Do not rotate accounts, evade quotas, fake activity, or keep sessions alive against provider rules.
3. Do not assume a notebook GPU can host a public, always-on API. Most free notebook sessions are ephemeral and unsuitable for that.
4. Do not use paid APIs, paid GPU rental, or require a payment method for the zero-budget path.
5. Download only model weights whose licenses permit the intended personal/public/commercial use. "Open weights" does not automatically mean unrestricted commercial use.
6. Keep provider tokens and credentials out of Git. Use notebook secrets or environment variables where needed.
7. Treat user prompts and uploaded images/videos as private input. Do not add private content to training datasets.
8. Validate output files and record model name, model revision, workflow version, and license/source in a manifest.

## Phased delivery

### Phase 0 — CPU-only preparation
- Define job schema and API contract.
- Validate workflow JSON and output metadata.
- Prepare notebook setup instructions.
- CPU can handle orchestration and small validation tasks; it is not the image/video inference engine.

### Phase 1 — Image MVP
- Launch a permitted free GPU notebook manually.
- Install ComfyUI and a compatible image checkpoint.
- Run a small text-to-image workflow.
- Save output locally and record reproducibility metadata.
- Only then test image-to-image/editing.

### Phase 2 — Video experiment
- Check the selected video model's license, memory requirements, and official workflow.
- Start with a short, low-resolution clip if the available GPU can support it.
- If the GPU cannot fit the model, stop rather than implying CPU will be practical.

### Phase 3 — Multi-provider notebook support
- Keep a provider-neutral job manifest.
- Add separate setup instructions for each provider that explicitly permits the workload.
- A worker is online only while its notebook session is active.
- Do not promise that multiple free sessions can be combined into one larger GPU; independent workers generally run separate jobs, not one model across GPUs.

### Phase 4 — KVARA integration
- Only after a stable, permitted worker and storage path exist, propose a separate API integration.
- Add authentication, queue limits, cancellation, output expiration, abuse controls, and cost/quota monitoring.
- Require explicit approval before touching any production repository or deployment.

## Current environment

The current Colab runtime reported by the user is CPU-only: x86_64, 2 CPU cores, 12.67 GB RAM, and CUDA unavailable. It can prepare files and validate manifests, but it cannot practically run the planned GPU image/video inference workflows.

## Status

Architecture and API contract are being added to the `kvara-model-lab` branch. No model has been downloaded, no GPU worker is running, no media has been generated, and no production system has been changed.
