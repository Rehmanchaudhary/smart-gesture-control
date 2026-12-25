import { FilesetResolver, GestureRecognizer } from
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
import { classifyCustom, isHeart, MotionTracker, DwellFilter, GESTURE_INFO, pinchDistance } from './gestures.js';

const $ = id => document.getElementById(id);
const video=$('video'), overlay=$('overlay'), ctx=overlay.getContext('2d');
const EMOJI={Thumb_Up:'👍',Thumb_Down:'👎',Open_Palm:'✋',Closed_Fist:'✊',Victory:'✌️',Pointing_Up:'☝️',ILoveYou:'🤟',ok_sign:'👌',pinch:'🤏',rock:'🤘',call_me:'🤙',three:'3️⃣',four:'4️⃣',point_gun:'👉',point:'👆',heart:'🫶',swipe_left:'👈',swipe_right:'👉',swipe_up:'👆',swipe_down:'👇',wave:'👋'};
const CONNECTIONS=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
let recognizer=null, running=false, mode='explain';
const motion=new MotionTracker(), dwell=new DwellFilter(300,900);
let lastGesture=null, frames=0, fpsTime=performance.now(), drawPrev=null;

// vocab grid
$('vocab').innerHTML=Object.entries(GESTURE_INFO).map(([k,v])=>
  `<article><div class="e">${EMOJI[k]||'✋'}</div><h3>${v.label}</h3><p>${v.meaning}</p><p><strong>Action:</strong> ${v.action}</p></article>`).join('');

document.querySelectorAll('.modes button').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.modes button').forEach(x=>x.classList.remove('active'));
  b.classList.add('active'); mode=b.dataset.mode;
  $('controlArea').hidden=mode!=='control';
  $('learnArea').hidden=mode!=='learn';
});

// demo cards + quiz
const CARDS=[['🍎','Apple'],['🚀','Rocket'],['🐱','Cat'],['⚽','Football'],['🎸','Guitar']];
let cardIdx=0, playing=true, score=0;
function showCard(){ $('demoEmoji').textContent=CARDS[cardIdx][0]; $('demoTitle').textContent=CARDS[cardIdx][1];
  $('demoCount').textContent=`${cardIdx+1} / ${CARDS.length}`; }
showCard();
const QUIZ=['Thumb_Up','Open_Palm','Victory','ILoveYou','ok_sign','rock','call_me','Closed_Fist','Thumb_Down','heart'];
let quizIdx=0;
function showQuiz(){ const k=QUIZ[quizIdx%QUIZ.length];
  $('learnTarget').textContent=`${EMOJI[k]} ${GESTURE_INFO[k].label}`; }
showQuiz();
$('nextQuiz').onclick=()=>{quizIdx++;showQuiz();};

function log(msg){ const d=document.createElement('div'); d.textContent=msg;
  $('log').prepend(d); while($('log').children.length>8) $('log').lastChild.remove(); }
function speak(text){ if($('speakToggle').checked && 'speechSynthesis' in window){
  speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text)); } }

function onConfirmed(gesture){
  const info=GESTURE_INFO[gesture]; if(!info) return;
  log(`${EMOJI[gesture]||''} ${info.label} — ${info.meaning}`);
  if(mode==='explain') speak(`${info.label}. ${info.meaning}`);
  if(mode==='control'){
    if(gesture==='swipe_left'){cardIdx=(cardIdx+1)%CARDS.length;showCard();}
    if(gesture==='swipe_right'){cardIdx=(cardIdx-1+CARDS.length)%CARDS.length;showCard();}
    if(gesture==='Open_Palm'){playing=!playing;$('playState').textContent=playing?'▶ Playing — open palm to pause, swipe to change card':'⏸ Paused — open palm to resume';}
    if(gesture==='Closed_Fist'){const c=$('drawCanvas');c.getContext('2d').clearRect(0,0,c.width,c.height);}
    if(gesture==='swipe_up') $('volume').value=Math.min(100,+$('volume').value+10);
    if(gesture==='swipe_down') $('volume').value=Math.max(0,+$('volume').value-10);
  }
  if(mode==='learn' && gesture===QUIZ[quizIdx%QUIZ.length]){
    score++; $('learnScore').textContent=`Score: ${score}`; log('✅ Correct!');
    speak('Correct'); quizIdx++; showQuiz();
  }
}

async function init(){
  $('startBtn').textContent='Loading AI model…'; $('startBtn').disabled=true;
  const vision=await FilesetResolver.forVisionTasks(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
  recognizer=await GestureRecognizer.createFromOptions(vision,{
    baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',delegate:'GPU'},
    runningMode:'VIDEO', numHands:2,
    minHandDetectionConfidence:0.5, minHandPresenceConfidence:0.5, minTrackingConfidence:0.5});
  const stream=await navigator.mediaDevices.getUserMedia({video:{width:1280,height:960,facingMode:'user'},audio:false});
  video.srcObject=stream; await video.play();
  overlay.width=video.videoWidth; overlay.height=video.videoHeight;
  $('placeholder').style.display='none'; running=true; requestAnimationFrame(loop);
}
$('startBtn').onclick=()=>init().catch(e=>{
  $('startBtn').disabled=false; $('startBtn').textContent='Start Camera';
  $('gestureMeaning').textContent='Camera/model error: '+e.message+' (camera needs HTTPS or localhost)';});

function drawSkeleton(hands){
  ctx.clearRect(0,0,overlay.width,overlay.height);
  for(const lm of hands){
    ctx.strokeStyle='#22c55e'; ctx.lineWidth=3;
    for(const [a,b] of CONNECTIONS){ ctx.beginPath();
      ctx.moveTo(lm[a].x*overlay.width,lm[a].y*overlay.height);
      ctx.lineTo(lm[b].x*overlay.width,lm[b].y*overlay.height); ctx.stroke(); }
    ctx.fillStyle='#facc15';
    for(const p of lm){ ctx.beginPath();
      ctx.arc(p.x*overlay.width,p.y*overlay.height,4,0,Math.PI*2); ctx.fill(); }
  }
}

function loop(){
  if(!running) return;
  const now=performance.now();
  frames++; if(now-fpsTime>=1000){ $('fps').textContent=frames+' FPS'; frames=0; fpsTime=now; }
  if(video.readyState>=2){
    const res=recognizer.recognizeForVideo(video,now);
    const hands=res.landmarks||[];
    $('handsHud').textContent=hands.length+(hands.length===1?' hand':' hands');
    drawSkeleton(hands);
    let gesture=null, confidence=0, handed='';
    if(isHeart(hands)){ gesture='heart'; confidence=0.9; }
    else if(hands.length){
      const g=res.gestures?.[0]?.[0];
      handed=res.handedness?.[0]?.[0]?.categoryName||'';
      const custom=classifyCustom(hands[0]);
      // Custom geometry wins for signs the built-in model does not know.
      if(custom && !['victory_custom','fist_custom','open_palm_custom'].includes(custom)){gesture=custom;confidence=0.85;}
      else if(g && g.categoryName!=='None' && g.score>=0.55){gesture=g.categoryName;confidence=g.score;}
      else if(custom){gesture={victory_custom:'Victory',fist_custom:'Closed_Fist',open_palm_custom:'Open_Palm'}[custom];confidence=0.7;}
      // motion from wrist (mirrored x so swipe direction matches what user sees)
      const m=motion.push(1-hands[0][0].x,hands[0][0].y,now);
      if(m) gesture=m;
      // pinch volume + air drawing in control mode
      if(mode==='control'){
        const pd=pinchDistance(hands[0]);
        if(gesture==='pinch'){
          $('volume').value=Math.round(Math.min(100,Math.max(0,pd*260)));
          const c=$('drawCanvas'), dctx=c.getContext('2d');
          const x=(1-hands[0][8].x)*c.width, y=hands[0][8].y*c.height;
          if(drawPrev){dctx.strokeStyle='#38bdf8';dctx.lineWidth=4;dctx.lineCap='round';
            dctx.beginPath();dctx.moveTo(drawPrev.x,drawPrev.y);dctx.lineTo(x,y);dctx.stroke();}
          drawPrev={x,y};
        } else drawPrev=null;
      }
    } else motion.reset();
    // smooth display: only change card when gesture changes
    if(gesture!==lastGesture){
      lastGesture=gesture;
      if(gesture&&GESTURE_INFO[gesture]){
        $('gestureEmoji').textContent=EMOJI[gesture]||'✋';
        $('gestureName').textContent=GESTURE_INFO[gesture].label;
        $('gestureMeaning').textContent=GESTURE_INFO[gesture].meaning;
      } else if(!hands.length){
        $('gestureEmoji').textContent='✋'; $('gestureName').textContent='Waiting for a hand…';
        $('gestureMeaning').textContent='Show a gesture to the camera.';
      }
    }
    $('gestureMeta').textContent=gesture?`${handed?handed+' hand · ':''}confidence ${Math.round(confidence*100)}%`:'';
    $('confidenceBar').style.width=Math.round(confidence*100)+'%';
    const confirmed=dwell.update(gesture,now);
    if(confirmed) onConfirmed(confirmed);
  }
  requestAnimationFrame(loop);
}
