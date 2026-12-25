// Pure gesture geometry: no DOM, no camera. Unit-tested in tests/.
// Landmarks: 21 points {x,y,z} normalized 0..1 (MediaPipe hand model).
export const LM = { WRIST:0, THUMB_CMC:1, THUMB_MCP:2, THUMB_IP:3, THUMB_TIP:4,
  INDEX_MCP:5, INDEX_PIP:6, INDEX_DIP:7, INDEX_TIP:8,
  MIDDLE_MCP:9, MIDDLE_PIP:10, MIDDLE_DIP:11, MIDDLE_TIP:12,
  RING_MCP:13, RING_PIP:14, RING_DIP:15, RING_TIP:16,
  PINKY_MCP:17, PINKY_PIP:18, PINKY_DIP:19, PINKY_TIP:20 };
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function handSize(lm){return dist(lm[LM.WRIST],lm[LM.MIDDLE_MCP])||1e-6;}
// Finger extended if tip is farther from wrist than its PIP joint (rotation tolerant).
export function fingerStates(lm){
  const w=lm[LM.WRIST];
  const ext=(tip,pip)=>dist(lm[tip],w)>dist(lm[pip],w)*1.08;
  return {
    thumb: dist(lm[LM.THUMB_TIP],lm[LM.PINKY_MCP])>dist(lm[LM.THUMB_IP],lm[LM.PINKY_MCP])*1.05,
    index: ext(LM.INDEX_TIP,LM.INDEX_PIP),
    middle: ext(LM.MIDDLE_TIP,LM.MIDDLE_PIP),
    ring: ext(LM.RING_TIP,LM.RING_PIP),
    pinky: ext(LM.PINKY_TIP,LM.PINKY_PIP),
  };
}
export function pinchDistance(lm){return dist(lm[LM.THUMB_TIP],lm[LM.INDEX_TIP])/handSize(lm);}
export function classifyCustom(lm){
  if(!lm||lm.length<21) return null;
  const f=fingerStates(lm), size=handSize(lm);
  const pinch=pinchDistance(lm);
  const thumbIndex=dist(lm[LM.THUMB_TIP],lm[LM.INDEX_TIP]);
  // OK sign: thumb+index form a circle, other three fingers up
  if(pinch<0.28 && f.middle && f.ring && f.pinky) return 'ok_sign';
  if(pinch<0.22 && dist(lm[LM.INDEX_TIP],lm[LM.WRIST])>size*1.15) return 'pinch';
  const up=[f.index,f.middle,f.ring,f.pinky].filter(Boolean).length;
  if(f.index&&f.pinky&&!f.middle&&!f.ring) return 'rock';
  if(f.thumb&&f.pinky&&!f.index&&!f.middle&&!f.ring) return 'call_me';
  if(f.index&&f.middle&&f.ring&&!f.pinky) return 'three';
  if(up===4&&!f.thumb) return 'four';
  if(f.index&&f.thumb&&!f.middle&&!f.ring&&!f.pinky){
    // gun: thumb up-ish, index pointing sideways/forward
    return 'point_gun';
  }
  if(up===1&&f.index) return 'point';
  if(up===2&&f.index&&f.middle) return 'victory_custom';
  if(up===0&&!f.thumb) return 'fist_custom';
  if(up===4&&f.thumb) return 'open_palm_custom';
  return null;
}
// Two-hand heart: both index tips close, both thumb tips close, hands apart horizontally
export function isHeart(hands){
  if(!hands||hands.length<2) return false;
  const [a,b]=hands;
  const idx=dist(a[LM.INDEX_TIP],b[LM.INDEX_TIP]);
  const thb=dist(a[LM.THUMB_TIP],b[LM.THUMB_TIP]);
  const wrists=dist(a[LM.WRIST],b[LM.WRIST]);
  return idx<0.09&&thb<0.09&&wrists>0.15;
}
// Motion: track wrist positions over time -> swipe / wave
export class MotionTracker{
  constructor(){this.history=[];}
  push(x,y,t){
    this.history.push({x,y,t});
    this.history=this.history.filter(p=>t-p.t<700);
    if(this.history.length<6) return null;
    const first=this.history[0], last=this.history[this.history.length-1];
    const dx=last.x-first.x, dy=last.y-first.y, dt=last.t-first.t;
    if(dt<120) return null;
    // wave: direction reversals in x
    let reversals=0, prev=0;
    for(let i=1;i<this.history.length;i++){
      const d=this.history[i].x-this.history[i-1].x;
      const s=Math.abs(d)>0.004?Math.sign(d):0;
      if(s&&prev&&s!==prev) reversals++;
      if(s) prev=s;
    }
    if(reversals>=3 && Math.abs(dx)<0.18) {this.history=[];return 'wave';}
    if(Math.abs(dx)>0.22&&Math.abs(dx)>Math.abs(dy)*1.6){this.history=[];return dx>0?'swipe_right':'swipe_left';}
    if(Math.abs(dy)>0.22&&Math.abs(dy)>Math.abs(dx)*1.6){this.history=[];return dy>0?'swipe_down':'swipe_up';}
    return null;
  }
  reset(){this.history=[];}
}
// Dwell confirmation: same gesture held for dwellMs, then cooldown
export class DwellFilter{
  constructor(dwellMs=300,cooldownMs=900){this.dwellMs=dwellMs;this.cooldownMs=cooldownMs;this.current=null;this.since=0;this.lastFired=-Infinity;this.lastGesture=null;}
  update(gesture,t){
    if(gesture!==this.current){this.current=gesture;this.since=t;return null;}
    if(!gesture) return null;
    if(t-this.since>=this.dwellMs && t-this.lastFired>=this.cooldownMs){
      this.lastFired=t;this.since=t+this.cooldownMs; // require re-hold
      return gesture;
    }
    return null;
  }
}
export const GESTURE_INFO={
  Thumb_Up:{label:'Thumbs Up',meaning:'Yes / Approve / Good job',action:'Confirm'},
  Thumb_Down:{label:'Thumbs Down',meaning:'No / Disapprove',action:'Reject'},
  Open_Palm:{label:'Open Palm',meaning:'Stop / Wait / Hello',action:'Pause'},
  Closed_Fist:{label:'Closed Fist',meaning:'Hold / Grab / Power',action:'Grab / Clear drawing'},
  Victory:{label:'Victory',meaning:'Peace / Number two / Win',action:'Peace'},
  Pointing_Up:{label:'Pointing Up',meaning:'Look here / Number one / Idea',action:'Select'},
  ILoveYou:{label:'I Love You',meaning:'I love you (ASL sign)',action:'Love'},
  ok_sign:{label:'OK Sign',meaning:'Perfect / Everything is fine',action:'Confirm perfect'},
  pinch:{label:'Pinch',meaning:'Small amount / Zoom / Select',action:'Draw / Adjust volume'},
  rock:{label:'Rock / Horns',meaning:'Rock on / Energy',action:'Rock'},
  call_me:{label:'Call Me',meaning:'Call me / Phone',action:'Call'},
  three:{label:'Three Fingers',meaning:'Number three',action:'Three'},
  four:{label:'Four Fingers',meaning:'Number four',action:'Four'},
  point_gun:{label:'Finger Gun',meaning:'Got it / You are the one',action:'Point select'},
  point:{label:'Pointing',meaning:'That one / Direction',action:'Select'},
  heart:{label:'Heart (two hands)',meaning:'Love / Thank you',action:'Love'},
  swipe_left:{label:'Swipe Left',meaning:'Next',action:'Next card / slide'},
  swipe_right:{label:'Swipe Right',meaning:'Previous / Back',action:'Previous card / slide'},
  swipe_up:{label:'Swipe Up',meaning:'Scroll up / Increase',action:'Volume up'},
  swipe_down:{label:'Swipe Down',meaning:'Scroll down / Decrease',action:'Volume down'},
  wave:{label:'Wave',meaning:'Hello / Goodbye',action:'Greet'},
};
