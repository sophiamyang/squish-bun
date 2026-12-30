# Squish Bun

[Play Squish Bun](https://sophiamyang.github.io/squish-bun/)

A soft pink 3D bun that squishes, stretches, and springs back with sound.

## Play

- **One hand** — Select **Hand tracking**, allow camera access, then close your hand to squeeze. Open it to release.
- **Two hands** — Spread your hands apart to stretch the bun. Bring them together to squish it.
- **Mouse or touch** — Press and hold, or drag to stretch. You can also hold the space bar.

The camera starts only when you choose hand tracking. Video frames are processed locally and never uploaded by the app. Switch back to pointer or touch mode to turn off the camera.

## Run locally

The repository contains a static site. From its root, run the following command and open [localhost](http://localhost:8000/) in a WebGL 2 browser.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

GitHub Pages serves the root of the `main` branch. The 3D renderer, hand tracking model, WebAssembly runtime, fonts and sounds are all served from this directory.

## Credits

- [Three.js](https://threejs.org/) provides the 3D renderer.
- [MediaPipe](https://github.com/google-ai-edge/mediapipe) provides Tasks Vision and the [Hand Landmarker model](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task).
- Fredoka One, Nunito, and Kalam are bundled through Fontsource.
- The squish effects were generated with OpenAI Sound.

See [third-party notices](licenses.txt) and the [MediaPipe license](LICENSE-MediaPipe.txt).
