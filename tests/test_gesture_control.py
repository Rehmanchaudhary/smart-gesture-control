import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
from gesture_control import classify, is_heart, MotionTracker

def hand(thumb=False,index=False,middle=False,ring=False,pinky=False,pinch=False):
    lm=[(0.5,0.6)]*21
    lm=list(lm); lm[0]=(0.5,0.85)
    def finger(mcp,pip,dip,tip,x,ext):
        lm[mcp]=(x,0.62); lm[pip]=(x,0.52)
        lm[dip]=(x,0.44) if ext else (x,0.58)
        lm[tip]=(x,0.36) if ext else (x,0.64)
    finger(5,6,7,8,0.44,index); finger(9,10,11,12,0.5,middle)
    finger(13,14,15,16,0.56,ring); finger(17,18,19,20,0.62,pinky)
    lm[1]=(0.42,0.75); lm[2]=(0.40,0.70)
    if thumb: lm[3]=(0.34,0.62); lm[4]=(0.29,0.54)
    else: lm[3]=(0.45,0.66); lm[4]=(0.48,0.62)
    if pinch: lm[8]=(0.40,0.55); lm[4]=(0.405,0.55); lm[3]=(0.42,0.60)
    return lm

class TestClassify(unittest.TestCase):
    def test_rock(self): self.assertEqual(classify(hand(index=True,pinky=True)),"rock")
    def test_i_love_you(self): self.assertEqual(classify(hand(thumb=True,index=True,pinky=True)),"i_love_you")
    def test_call_me(self): self.assertEqual(classify(hand(thumb=True,pinky=True)),"call_me")
    def test_three_four(self):
        self.assertEqual(classify(hand(index=True,middle=True,ring=True)),"three")
        self.assertEqual(classify(hand(index=True,middle=True,ring=True,pinky=True)),"four")
    def test_open_palm_fist(self):
        self.assertEqual(classify(hand(thumb=True,index=True,middle=True,ring=True,pinky=True)),"open_palm")
        self.assertEqual(classify(hand()),"fist")
    def test_pinch_ok(self):
        self.assertEqual(classify(hand(pinch=True)),"pinch")
        self.assertEqual(classify(hand(middle=True,ring=True,pinky=True,pinch=True)),"ok_sign")
    def test_heart(self):
        a=hand(); b=hand()
        a[8]=(0.48,0.4); b[8]=(0.52,0.4); a[4]=(0.48,0.6); b[4]=(0.52,0.6)
        a[0]=(0.3,0.85); b[0]=(0.7,0.85)
        self.assertTrue(is_heart([a,b])); self.assertFalse(is_heart([a]))
    def test_swipe(self):
        m=MotionTracker(); out=None
        for i in range(10): out=m.push(0.8-i*0.05,0.5,i*0.05) or out
        self.assertEqual(out,"swipe_left")

if __name__=="__main__":
    unittest.main()
