"""Smart Gesture Control System - Python desktop version.

OpenCV + MediaPipe HandLandmarker. Same gesture vocabulary as the web app:
built-in-style signs classified from 21 hand landmarks with original
geometry rules, plus pinch, OK sign, rock, call-me, three/four fingers,
swipe motion and two-hand heart.

Run:
    pip install -r requirements.txt
    python gesture_control.py            # webcam 0
    python gesture_control.py --camera 1

Press q to quit. The hand_landmarker.task model is downloaded once from
Google's public MediaPipe model storage on first run.
"""
import argparse
import math
import os
import time
import urllib.request

MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
             "hand_landmarker/float16/1/hand_landmarker.task")
MODEL_PATH = os.path.join(os.path.dirname(__file__), "hand_landmarker.task")

MEANINGS = {
    "thumbs_up": "Yes / Approve", "thumbs_down": "No / Disapprove",
    "open_palm": "Stop / Wait", "fist": "Hold / Grab",
    "victory": "Peace / Two", "point": "That one",
    "i_love_you": "I love you (ASL)", "ok_sign": "Perfect / OK",
    "pinch": "Zoom / Select", "rock": "Rock on",
    "call_me": "Call me", "three": "Number three",
    "four": "Number four", "point_gun": "Got it",
    "heart": "Love / Thank you",
    "swipe_left": "Next", "swipe_right": "Previous",
    "swipe_up": "Increase", "swipe_down": "Decrease",
    "wave": "Hello / Goodbye",
}


def dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def finger_states(lm):
    """lm: list of 21 (x, y) tuples. Rotation-tolerant extension test."""
    wrist = lm[0]
    def ext(tip, pip):
        return dist(lm[tip], wrist) > dist(lm[pip], wrist) * 1.08
    return {
        "thumb": dist(lm[4], lm[17]) > dist(lm[3], lm[17]) * 1.05,
        "index": ext(8, 6), "middle": ext(12, 10),
        "ring": ext(16, 14), "pinky": ext(20, 18),
    }


def classify(lm):
    """Return gesture name or None from 21 landmarks."""
    if not lm or len(lm) < 21:
        return None
    f = finger_states(lm)
    size = dist(lm[0], lm[9]) or 1e-6
    pinch = dist(lm[4], lm[8]) / size
    if pinch < 0.28 and f["middle"] and f["ring"] and f["pinky"]:
        return "ok_sign"
    if pinch < 0.22 and dist(lm[8], lm[0]) > size * 1.15:
        return "pinch"
    up = sum(f[k] for k in ("index", "middle", "ring", "pinky"))
    if f["index"] and f["pinky"] and not f["middle"] and not f["ring"]:
        # I-love-you also has thumb out
        return "i_love_you" if f["thumb"] else "rock"
    if f["thumb"] and f["pinky"] and up == 1:
        return "call_me"
    if f["index"] and f["middle"] and f["ring"] and not f["pinky"]:
        return "three"
    if up == 4 and not f["thumb"]:
        return "four"
    if up == 4 and f["thumb"]:
        return "open_palm"
    if up == 2 and f["index"] and f["middle"]:
        return "victory"
    if f["index"] and f["thumb"] and up == 1:
        return "point_gun"
    if up == 1 and f["index"]:
        return "point"
    if up == 0:
        # thumb up vs down by thumb tip height relative to wrist
        if f["thumb"]:
            return "thumbs_up" if lm[4][1] < lm[0][1] else "thumbs_down"
        return "fist"
    return None


def is_heart(hands):
    if len(hands) < 2:
        return False
    a, b = hands[0], hands[1]
    return (dist(a[8], b[8]) < 0.09 and dist(a[4], b[4]) < 0.09
            and dist(a[0], b[0]) > 0.15)


class MotionTracker:
    def __init__(self):
        self.history = []

    def push(self, x, y, t):
        self.history.append((x, y, t))
        self.history = [p for p in self.history if t - p[2] < 0.7]
        if len(self.history) < 6:
            return None
        first, last = self.history[0], self.history[-1]
        dx, dy, dt = last[0] - first[0], last[1] - first[1], last[2] - first[2]
        if dt < 0.12:
            return None
        reversals, prev = 0, 0
        for i in range(1, len(self.history)):
            d = self.history[i][0] - self.history[i - 1][0]
            s = (1 if d > 0.004 else -1) if abs(d) > 0.004 else 0
            if s and prev and s != prev:
                reversals += 1
            if s:
                prev = s
        if reversals >= 3 and abs(dx) < 0.18:
            self.history = []
            return "wave"
        if abs(dx) > 0.22 and abs(dx) > abs(dy) * 1.6:
            self.history = []
            return "swipe_right" if dx > 0 else "swipe_left"
        if abs(dy) > 0.22 and abs(dy) > abs(dx) * 1.6:
            self.history = []
            return "swipe_down" if dy > 0 else "swipe_up"
        return None


def ensure_model():
    if not os.path.exists(MODEL_PATH):
        print("Downloading hand landmark model (one time)...")
        urllib.request.urlretrieve(MODEL_URL, MODEL_PATH)
    return MODEL_PATH


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--camera", type=int, default=0)
    args = parser.parse_args()

    import cv2
    import mediapipe as mp
    from mediapipe.tasks import python as mp_python
    from mediapipe.tasks.python import vision

    options = vision.HandLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=ensure_model()),
        running_mode=vision.RunningMode.VIDEO, num_hands=2,
        min_hand_detection_confidence=0.5,
        min_hand_presence_confidence=0.5, min_tracking_confidence=0.5)
    landmarker = vision.HandLandmarker.create_from_options(options)

    cap = cv2.VideoCapture(args.camera)
    if not cap.isOpened():
        raise SystemExit("Could not open camera. Try --camera 1")
    motion, current, since, last_fired = MotionTracker(), None, 0.0, -9.0
    start = time.time()
    connections = [(0,1),(1,2),(2,3),(3,4),(0,5),(5,6),(6,7),(7,8),(5,9),
                   (9,10),(10,11),(11,12),(9,13),(13,14),(14,15),(15,16),
                   (13,17),(17,18),(18,19),(19,20),(0,17)]
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        frame = cv2.flip(frame, 1)
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        ts = int((time.time() - start) * 1000)
        result = landmarker.detect_for_video(image, ts)
        hands = [[(p.x, p.y) for p in hand] for hand in result.hand_landmarks]
        h, w = frame.shape[:2]
        for lm in hands:
            for a, b in connections:
                cv2.line(frame, (int(lm[a][0]*w), int(lm[a][1]*h)),
                         (int(lm[b][0]*w), int(lm[b][1]*h)), (0, 200, 0), 2)
            for x, y in lm:
                cv2.circle(frame, (int(x*w), int(y*h)), 3, (0, 220, 255), -1)
        gesture = None
        if is_heart(hands):
            gesture = "heart"
        elif hands:
            gesture = classify(hands[0])
            moved = motion.push(hands[0][0][0], hands[0][0][1], time.time())
            if moved:
                gesture = moved
        now = time.time()
        if gesture != current:
            current, since = gesture, now
        confirmed = None
        if gesture and now - since >= 0.3 and now - last_fired >= 0.9:
            confirmed, last_fired, since = gesture, now, now + 0.9
            print(f"{gesture}: {MEANINGS.get(gesture, '')}")
        label = gesture or "show a gesture"
        meaning = MEANINGS.get(gesture, "") if gesture else ""
        cv2.rectangle(frame, (0, 0), (w, 64), (15, 23, 42), -1)
        cv2.putText(frame, label, (16, 30), cv2.FONT_HERSHEY_SIMPLEX,
                    0.9, (255, 255, 255), 2)
        cv2.putText(frame, meaning, (16, 56), cv2.FONT_HERSHEY_SIMPLEX,
                    0.6, (180, 220, 255), 1)
        cv2.imshow("Smart Gesture Control - q to quit", frame)
        if cv2.waitKey(1) & 0xFF == ord("q"):
            break
    cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
