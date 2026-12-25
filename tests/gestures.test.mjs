import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyCustom,isHeart,MotionTracker,DwellFilter,pinchDistance} from '../js/gestures.js';
// Build synthetic hand: wrist origin, fingers along -y when extended, folded = tip near palm
function hand({thumb=false,index=false,middle=false,ring=false,pinky=false,pinch=false}={}){
  const lm=Array.from({length:21},()=>({x:0.5,y:0.6,z:0}));
  lm[0]={x:0.5,y:0.85,z:0}; // wrist
  const finger=(mcp,pip,dip,tip,x,extended)=>{
    lm[mcp]={x,y:0.62,z:0};lm[pip]={x,y:0.52,z:0};
    if(extended){lm[dip]={x,y:0.44,z:0};lm[tip]={x,y:0.36,z:0};}
    else{lm[dip]={x,y:0.58,z:0};lm[tip]={x,y:0.64,z:0};}
  };
  finger(5,6,7,8,0.44,index);finger(9,10,11,12,0.5,middle);
  finger(13,14,15,16,0.56,ring);finger(17,18,19,20,0.62,pinky);
  lm[1]={x:0.42,y:0.75,z:0};lm[2]={x:0.40,y:0.70,z:0};
  if(thumb){lm[3]={x:0.34,y:0.62,z:0};lm[4]={x:0.29,y:0.54,z:0};}
  else{lm[3]={x:0.45,y:0.66,z:0};lm[4]={x:0.48,y:0.62,z:0};}
  if(pinch){lm[8]={x:0.40,y:0.55,z:0};lm[4]={x:0.405,y:0.55,z:0};lm[3]={x:0.42,y:0.60,z:0};}
  return lm;
}
test('rock: index+pinky up',()=>assert.equal(classifyCustom(hand({index:true,pinky:true})),'rock'));
test('call me: thumb+pinky',()=>assert.equal(classifyCustom(hand({thumb:true,pinky:true})),'call_me'));
test('three fingers',()=>assert.equal(classifyCustom(hand({index:true,middle:true,ring:true})),'three'));
test('four fingers',()=>assert.equal(classifyCustom(hand({index:true,middle:true,ring:true,pinky:true})),'four'));
test('open palm custom',()=>assert.equal(classifyCustom(hand({thumb:true,index:true,middle:true,ring:true,pinky:true})),'open_palm_custom'));
test('fist custom',()=>assert.equal(classifyCustom(hand({})),'fist_custom'));
test('pinch detected, distance small',()=>{
  const lm=hand({pinch:true});
  assert.ok(pinchDistance(lm)<0.22);
  assert.equal(classifyCustom(lm),'pinch');
});
test('ok sign: pinch + three fingers up',()=>{
  const lm=hand({middle:true,ring:true,pinky:true,pinch:true});
  assert.equal(classifyCustom(lm),'ok_sign');
});
test('heart two hands',()=>{
  const a=hand({});const b=hand({});
  a[8]={x:0.48,y:0.4,z:0};b[8]={x:0.52,y:0.4,z:0};
  a[4]={x:0.48,y:0.6,z:0};b[4]={x:0.52,y:0.6,z:0};
  a[0]={x:0.3,y:0.85,z:0};b[0]={x:0.7,y:0.85,z:0};
  assert.equal(isHeart([a,b]),true);
  assert.equal(isHeart([a]),false);
});
test('swipe left/right motion',()=>{
  const m=new MotionTracker();let out=null;
  for(let i=0;i<10;i++) out=m.push(0.8-i*0.05,0.5,i*50)||out;
  assert.equal(out,'swipe_left');
  const m2=new MotionTracker();out=null;
  for(let i=0;i<10;i++) out=m2.push(0.2+i*0.05,0.5,i*50)||out;
  assert.equal(out,'swipe_right');
});
test('dwell filter requires hold + cooldown',()=>{
  const d=new DwellFilter(300,900);
  assert.equal(d.update('Thumb_Up',0),null);
  assert.equal(d.update('Thumb_Up',200),null);
  assert.equal(d.update('Thumb_Up',350),'Thumb_Up');
  assert.equal(d.update('Thumb_Up',500),null);
});
