# KVARA Model Lab

This directory is the isolated research and training workspace for KVARA's own model. It is deliberately separate from the existing KGG production Worker and frontend.

## Goal

Build a KVARA-owned model artifact by adapting an openly licensed small language model, then connect it to a separately deployed inference runtime after evaluation.

The first milestone is a small instruction model with Georgian, English, and Russian examples. It is not realistic to reproduce GPT-6/Astra-scale capability, train a frontier model from scratch, or promise unlimited inference for $0. The realistic $0 starting point is parameter-efficient fine-tuning (LoRA/QLoRA) of a small open-weight base model using an available free GPU session. Free GPU availability and quotas are not guaranteed.

## Safety boundaries

- Do not place provider tokens, passwords, or private user data in this repository.
- Do not change the existing `kvaraglobalgroup` Worker, its bindings, D1 database, production URL, or KGG app while working in this lab.
- Do not add a new production Worker or deploy automatically from this branch.
- Check the selected base model's license and model-card restrictions before training or redistribution.
- Keep evaluation data separate from training data to detect memorization and regressions.

## Initial model target

Start by evaluating a compact instruction-tuned base model (target class: 0.5B–1.5B parameters) that supports multilingual text and has a license permitting the intended adaptation and distribution. Select the exact checkpoint only after checking current model-card terms and whether the free training runtime can fit it.

## Milestones

1. **Dataset:** create a small, original, reviewed set of instruction/answer pairs in Georgian, English, and Russian. Never scrape private chats or include personal data.
2. **Baseline:** test the untouched base model on a held-out multilingual evaluation set.
3. **Fine-tune:** run LoRA/QLoRA in a temporary free GPU notebook environment when available; export adapter weights and training metadata.
4. **Evaluate:** compare baseline and tuned outputs for instruction following, language quality, factuality, and safety.
5. **Package:** store model configuration, adapter reference, tokenizer/base-model identity, and license notices. Keep large weight files outside Git.
6. **Inference:** only after the model passes evaluation, choose a low-cost/free runtime and connect it to KGG through a separate API route. No production changes until explicitly approved.

## Cost reality

- Git branch and source files: $0.
- Free notebook GPU: $0 while a free quota/session is available; not guaranteed.
- Model inference: $0 only while a genuinely free runtime/quota is available. Always check limits and terms.
- Dedicated always-on GPU server: not available for $0 in a reliable, production-grade way.

## Current status

Research workspace initialized. No model has been trained yet, no production deployment has been changed, and no new API key or paid service is required for this setup stage.
