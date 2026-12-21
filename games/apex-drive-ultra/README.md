# APEX DRIVE ULTRA

A browser-playable, Forza-inspired 3D arcade racing prototype built with Three.js.

## Run
Open `index.html` from a local web server (recommended) or deploy this folder as a static site. The Three.js module is loaded from jsDelivr, so an internet connection is required.

## Controls
- W / Arrow Up: accelerate
- S / Arrow Down: brake / reverse
- A,D / Left,Right: steer
- Space: handbrake
- C: cycle chase / elevated / close camera
- Mobile: on-screen steering, brake and throttle

## Game economy
Coins: unlimited (∞)
Silver: unlimited (∞)

These are prototype HUD values; no server-backed store or persistent progression is implemented.

## Included
- Procedural 3D coastal circuit, road markings, kerbs, guardrail, trees and buildings
- Procedural sports coupe with rotating wheels
- Follow camera, speedometer, gear display and lap timer
- Responsive keyboard and touch controls
- Unlimited currency display

## Scope and honest asset-size note
This repository folder is source code, not a 670 MB asset bundle. The environment and car are generated procedurally, and Three.js is fetched from a CDN. A genuine 670 MB edition requires licensed high-resolution vehicle/environment models, textures, audio and other authored assets. Do not pad the repository with random data: GitHub blocks ordinary files over 100 MB, and large binary assets should use Git LFS or external asset hosting.

This is an arcade prototype, not a photorealistic commercial simulator.