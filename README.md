# Smart Gesture Control System

Hand-gesture recognition that runs entirely on your device. Open the web
app, allow the camera, and show a hand sign: the system detects it,
explains what it means, and can use it to control things. A Python
desktop version with the same gesture vocabulary is included.

**Live demo:** https://rehmanchaudhary.github.io/smart-gesture-control/

No video leaves your device. The web app uses MediaPipe's Gesture
Recognizer (WebAssembly/GPU in the browser); the Python version uses
MediaPipe HandLandmarker with OpenCV.

## Modes

- **Explain** — shows the gesture name, its meaning, confidence and
  handedness, with optional speech output.
- **Control** — swipe to change demo cards, open palm to play/pause,
  pinch distance adjusts a volume slider, pinch draws in the air,
  closed fist clears the drawing.
- **Learn** — a quiz asks for a gesture and scores you when the camera
  sees it.

## Gesture vocabulary (21)

Built-in model gestures are combined with original landmark-geometry
rules, motion tracking, and a two-hand sign, so the vocabulary goes well
beyond the model's eight classes.

| Gesture | Meaning | Example action |
|---|---|---|
| Thumbs Up | Yes / Approve / Good job | Confirm |
| Thumbs Down | No / Disapprove | Reject |
| Open Palm | Stop / Wait / Hello | Pause |
| Closed Fist | Hold / Grab / Power | Grab / clear drawing |
| Victory | Peace / Two / Win | Peace |
| Pointing Up | Look here / One / Idea | Select |
| I Love You | I love you (ASL) | Love |
| OK Sign | Perfect / Everything is fine | Confirm |
| Pinch | Small amount / Zoom | Draw, adjust volume |
| Rock / Horns | Rock on / Energy | Rock |
| Call Me | Call me / Phone | Call |
| Three Fingers | Number three | Three |
| Four Fingers | Number four | Four |
| Finger Gun | Got it / You are the one | Point select |
| Pointing | That one / Direction | Select |
| Heart (two hands) | Love / Thank you | Love |
| Swipe Left | Next | Next card / slide |
| Swipe Right | Previous / Back | Previous card / slide |
| Swipe Up | Scroll up / Increase | Volume up |
| Swipe Down | Scroll down / Decrease | Volume down |
| Wave | Hello / Goodbye | Greet |

## How it works

```mermaid
flowchart LR
    A[Camera] --> B[MediaPipe Gesture Recognizer<br/>21 landmarks per hand, up to 2 hands]
    B --> C[Built-in gesture classes]
    B --> D[Custom geometry rules<br/>pinch, OK, rock, call-me, counts, heart]
    B --> E[Motion tracker<br/>swipe and wave]
    C --> F[Dwell + cooldown filter<br/>300 ms hold, 900 ms cooldown]
    D --> F
    E --> F
    F --> G[Explain / Control / Learn]
```

Stability comes from three layers: a confidence threshold on the model
output, a 300 ms dwell (a gesture must be held before it fires), and a
900 ms cooldown so one sign does not trigger repeatedly. The HUD shows
live FPS, hand count, handedness and confidence.

## Run the web app locally

Camera access requires HTTPS or `localhost`.

```bash
git clone https://github.com/Rehmanchaudhary/smart-gesture-control.git
cd smart-gesture-control
python3 -m http.server 8000
```

Then open http://localhost:8000 and click **Start Camera**.

## Run the Python version

```bash
cd python
pip install -r requirements.txt
python gesture_control.py
```

Press `q` to quit. The hand landmark model (about 8 MB) downloads once
from Google's public MediaPipe model storage on first run.

## Tests

Gesture geometry is pure logic with no camera dependency, so it is unit
tested in both languages with synthetic landmark hands:

```bash
node --test tests/gestures.test.mjs
python3 -m unittest discover -s tests
```

Both suites pass locally (19 tests in total).

## Privacy

- Web: frames are processed in your browser tab; nothing is uploaded.
- Python: frames stay in the local process.
- The only network requests are the model/library downloads.

## Limitations

- Rule-based custom gestures can confuse similar signs in poor light or
  at extreme angles; the dwell filter reduces, but does not remove,
  false triggers.
- Two-hand heart needs both hands fully in frame.
- Speech output depends on browser `speechSynthesis` support.
- No accuracy percentage is claimed: detection quality depends on
  lighting, camera and hand position. Try the live demo to judge it.

## Roadmap

- Custom gesture recording (train your own sign from a few samples)
- Presentation mode with real slide control
- Sign-language alphabet practice set

## License

MIT — see [LICENSE](LICENSE).
