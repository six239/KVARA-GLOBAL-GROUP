# APEX DRIVE ULTRA — Unity Android project

This folder is the Unity/C# implementation track. It is separate from the earlier browser prototype.

## Target
- Unity 6 LTS (or a compatible current Unity LTS release), Android Build Support.
- C# gameplay systems; mobile-first UI and touch controls.
- Single-player/free-roam designed to work offline. Online multiplayer is a separate networked feature.
- Keep the initial install lean; stream or optionally download high-resolution maps, vehicles, and audio packs. A 2.5–3 GB install is an upper target only if the actual content justifies it.

## Gameplay systems scaffolded
- On-foot character controller with joystick movement and sprint.
- Enter/exit vehicle state switching.
- Vehicle interaction hooks for doors and powered windows.
- Graphics toggles for tire smoke and skid marks.
- Air-suspension controls.
- Aerodynamic force component.
- Automatic/manual transmission mode and gear-selection hooks.
- Interactive map location marking: tap Mark Location, then tap the map to place a pin.

## Unity setup
1. Create a Unity 6 LTS 3D (URP) project.
2. Copy the `Assets` folder from this directory into the Unity project's `Assets` folder.
3. Add a CharacterController to the player character and assign it to `OnFootController`.
4. Add a Rigidbody to each vehicle and assign the vehicle scripts in the Inspector.
5. Create UI Buttons and connect their OnClick events to the public methods documented in each script.
6. Connect the on-foot joystick's drag events to `SetMoveInput`; connect sprint pointer down/up to `SetSprinting`. This joystick is for on-foot movement only; driving uses separate steering controls.
7. Connect transmission UI buttons to `TransmissionController`; connect the vehicle drivetrain to read `GearRatio` and `CurrentGear`.
8. Connect the map's Mark Location button to `BeginMarkMode`; assign the map camera, map-surface collider, and marker prefab. A tap on the map places a pin.
9. Build and test on a real Android device.

## Important status
This is source-code scaffolding, not a finished game or APK. Scenes, licensed/original 3D assets, animations, audio, UI prefabs, map geometry, and device testing still need to be added. The scripts expose button actions, but buttons are not visibly present until a Unity scene/prefab is built and wired in the Inspector.
