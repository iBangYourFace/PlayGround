(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const ui = {gold:$('goldValue'), wall:$('wallValue'), wallBar:$('wallBar'), keep:$('keepValue'), keepBar:$('keepBar'), wave:$('waveLabel'), countdown:$('waveCountdown'), toast:$('waveToast'), feed:$('battleFeed'), hint:$('aimHint'), start:$('startOverlay'), end:$('endOverlay'), endTitle:$('endTitle'), endText:$('endText'), endEyebrow:$('endEyebrow')};
  const BASE_H = 700, GROUND = 570, BOW = {x:150,y:479};
  let W=1280,H=BASE_H,scale=1,dpr=1,last=0,elapsed=0,gameOn=false,ended=false,muted=false;
  let gold=120,wallHp=100,keepHp=100,wave=0,spawned=0,waveTotal=0,spawnClock=0,nextWave=0,arrows=[],enemies=[],friends=[],particles=[],floaters=[],drag=null,screenShake=0,shotCount=0;
  const costs={militia:60,ranger:100,knight:160};
  const typeInfo={soldier:{hp:42,speed:14,damage:5,scale:1,body:'#a64b3c',metal:'#d6b87f',reward:24,name:'Raider'},knight:{hp:90,speed:9,damage:9,scale:1.16,body:'#584257',metal:'#bd9c75',reward:43,name:'Knight'},giant:{hp:245,speed:5,damage:17,scale:1.72,body:'#55434a',metal:'#a69579',reward:75,name:'Giant'},horse:{hp:68,speed:27,damage:8,scale:1.08,body:'#76533f',metal:'#b95d48',reward:38,name:'Cavalry'}};
  const rand=(a,b)=>a+Math.random()*(b-a), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function resize(){const r=canvas.getBoundingClientRect();dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);scale=canvas.height/BASE_H;W=canvas.width/scale;H=BASE_H;}
  new ResizeObserver(resize).observe(canvas); resize();
  function roundRect(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r)}
  function drawBackground(t){
    const sky=ctx.createLinearGradient(0,0,0,GROUND);sky.addColorStop(0,'#819d99');sky.addColorStop(.52,'#d7c5a0');sky.addColorStop(1,'#e1bd83');ctx.fillStyle=sky;ctx.fillRect(0,0,W,GROUND+18);
    const sunX=Math.min(W*.78,Math.max(W*.38,700));ctx.fillStyle='#ffdfa3';ctx.globalAlpha=.55;ctx.beginPath();ctx.arc(sunX,128,48,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
    ctx.fillStyle='#8c9a83';ctx.beginPath();ctx.moveTo(0,360);for(let x=0;x<=W+40;x+=40)ctx.lineTo(x,310+Math.sin(x*.012)*32+Math.sin(x*.026+2)*17);ctx.lineTo(W,GROUND);ctx.lineTo(0,GROUND);ctx.fill();
    ctx.fillStyle='#788d79';ctx.beginPath();ctx.moveTo(0,420);for(let x=0;x<=W+30;x+=30)ctx.lineTo(x,373+Math.sin(x*.017+1)*20+Math.sin(x*.039)*12);ctx.lineTo(W,GROUND);ctx.lineTo(0,GROUND);ctx.fill();
    // Distant banners and cypress silhouettes
    for(let i=0;i<Math.ceil(W/240);i++){let x=i*240+110+(i%2)*38;ctx.fillStyle='#405d54';ctx.beginPath();ctx.moveTo(x,431);ctx.lineTo(x-15,368);ctx.lineTo(x-2,376);ctx.lineTo(x+1,340);ctx.lineTo(x+8,380);ctx.lineTo(x+20,367);ctx.lineTo(x+13,431);ctx.fill()}
    const earth=ctx.createLinearGradient(0,GROUND,0,BASE_H);earth.addColorStop(0,'#71634e');earth.addColorStop(.18,'#554d3d');earth.addColorStop(1,'#343c35');ctx.fillStyle=earth;ctx.fillRect(0,GROUND,W,BASE_H-GROUND);
    ctx.fillStyle='#98a178';ctx.fillRect(0,GROUND,W,5);ctx.strokeStyle='#c1a576';ctx.globalAlpha=.34;ctx.lineWidth=1;
    for(let i=0;i<W/36;i++){let x=(i*67+14)%W,y=GROUND+rand(8,125);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+rand(-5,5),y+rand(2,7));ctx.stroke()}ctx.globalAlpha=1;
    // Low drifting dust on the road
    for(let i=0;i<6;i++){let x=((i*203+elapsed*10)%(W+80))-30,y=GROUND-8+(i%3)*10;ctx.fillStyle='#f0d9a1';ctx.globalAlpha=.06;ctx.beginPath();ctx.ellipse(x,y,rand(14,32),4,0,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
  }
  function drawTower(x,base,enemy=false){
    const c=enemy?'#67514b':'#666450',shadow=enemy?'#403936':'#42433a',edge=enemy?'#947365':'#aaa07c';ctx.save();ctx.translate(x,base);
    ctx.fillStyle=shadow;ctx.fillRect(-57,-206,113,207);ctx.fillStyle=c;ctx.fillRect(-63,-210,111,205);
    ctx.fillStyle=edge;ctx.fillRect(-63,-210,111,8);ctx.fillStyle=enemy?'#79605a':'#827f67';
    for(let i=0;i<6;i++){ctx.fillRect(-64+i*19,-222+(i%2)*3,12,16)}
    // stone blocks
    ctx.strokeStyle='#252c29';ctx.globalAlpha=.28;ctx.lineWidth=1;for(let row=0;row<8;row++){let y=-197+row*24;ctx.beginPath();ctx.moveTo(-62,y);ctx.lineTo(46,y);ctx.stroke();for(let col=0;col<4;col++){let xx=-54+col*28+(row%2)*13;ctx.beginPath();ctx.moveTo(xx,y-24);ctx.lineTo(xx,y);ctx.stroke()}}ctx.globalAlpha=1;
    ctx.fillStyle='#282c29';roundRect(ctx,-27,-166,17,45,8);ctx.fill();ctx.beginPath();ctx.arc(-18,-166,8.5,Math.PI,0);ctx.fill();
    ctx.fillStyle='#333732';ctx.fillRect(12,-127,17,122);ctx.fillStyle='#8b744f';ctx.fillRect(10,-127,3,122);
    if(enemy){ctx.fillStyle='#aa6654';ctx.fillRect(-12,-249,2,43);ctx.fillStyle='#c66f51';ctx.beginPath();ctx.moveTo(-10,-247);ctx.lineTo(25,-238);ctx.lineTo(-10,-225);ctx.fill()}
    ctx.restore();
  }
  function drawWall(){
    // Left battlement and enemy keep
    drawTower(48,GROUND,false);ctx.fillStyle='#686650';ctx.fillRect(0,GROUND-101,218,101);ctx.fillStyle='#9f9978';ctx.fillRect(0,GROUND-104,218,7);ctx.fillStyle='#77745c';for(let i=0;i<8;i++)ctx.fillRect(i*30,GROUND-117+(i%2)*4,19,17);
    ctx.fillStyle='#343833';ctx.fillRect(20,GROUND-61,19,61);ctx.fillStyle='#ae9470';ctx.fillRect(17,GROUND-64,5,64);
    const kx=W-80;drawTower(kx,GROUND,true);ctx.fillStyle='#62514c';ctx.fillRect(kx-83,GROUND-78,Math.max(58,W-kx+80),78);ctx.fillStyle='#987462';ctx.fillRect(kx-83,GROUND-82,Math.max(58,W-kx+80),6);
    ctx.fillStyle='#2d302e';ctx.beginPath();ctx.moveTo(kx-8,GROUND-43);ctx.lineTo(kx+32,GROUND-43);ctx.lineTo(kx+32,GROUND);ctx.lineTo(kx-8,GROUND);ctx.fill();
    ctx.fillStyle='#6b423a';ctx.fillRect(kx-4,GROUND-78,3,40);ctx.fillStyle='#d18b5d';ctx.beginPath();ctx.moveTo(kx-1,GROUND-77);ctx.lineTo(kx+28,GROUND-69);ctx.lineTo(kx-1,GROUND-60);ctx.fill();
    // crenel shadows
    ctx.fillStyle='#77725d';for(let i=0;i<7;i++)ctx.fillRect(kx-70+i*21,GROUND-96+(i%2)*4,13,14);
  }
  function drawArcher(){
    const x=139,y=GROUND-105;ctx.save();ctx.translate(x,y);
    // cloak and leather kit
    ctx.fillStyle='#293e39';ctx.beginPath();ctx.moveTo(-13,-49);ctx.lineTo(14,-48);ctx.lineTo(24,-4);ctx.lineTo(-19,-4);ctx.fill();ctx.fillStyle='#9c754e';ctx.fillRect(-8,-9,24,5);
    ctx.strokeStyle='#c4a16d';ctx.lineWidth=6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-5,-7);ctx.lineTo(-8,0);ctx.moveTo(11,-7);ctx.lineTo(13,0);ctx.stroke();
    ctx.fillStyle='#d6b58c';ctx.beginPath();ctx.arc(0,-59,11,0,Math.PI*2);ctx.fill();ctx.fillStyle='#59463b';ctx.beginPath();ctx.arc(0,-63,12,Math.PI,Math.PI*2);ctx.lineTo(13,-57);ctx.lineTo(-11,-57);ctx.fill();ctx.fillStyle='#d8a56a';ctx.fillRect(-8,-71,17,3);
    ctx.strokeStyle='#cca87a';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(10,-44);ctx.lineTo(25,-58);ctx.stroke();ctx.strokeStyle='#e3c88e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(24,-54);ctx.lineTo(24,-95);ctx.quadraticCurveTo(45,-74,24,-54);ctx.stroke();
    ctx.strokeStyle='#f3dfb2';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(24,-95);ctx.lineTo(24,-54);ctx.stroke();
    ctx.restore();
  }
  function drawPerson(x,base,team,kind,phase=0,scaleUnit=1,hp=1,maxHp=1){
    ctx.save();ctx.translate(x,base);ctx.scale(scaleUnit,scaleUnit);const friendly=team==='friend';let color=friendly?(kind==='ranger'?'#55795c':kind==='knight'?'#9c8053':'#74805b'):typeInfo[kind].body;let metal=friendly?'#c5b88a':typeInfo[kind].metal;
    let gait=Math.sin(phase*8),horse=kind==='horse';
    if(horse){ctx.fillStyle='#513e35';ctx.beginPath();ctx.ellipse(-1,-23,34,17,-.08,0,Math.PI*2);ctx.fill();ctx.fillStyle='#76533f';ctx.beginPath();ctx.moveTo(18,-29);ctx.lineTo(34,-48);ctx.lineTo(43,-46);ctx.lineTo(34,-25);ctx.lineTo(18,-19);ctx.fill();ctx.fillStyle='#372f2b';ctx.beginPath();ctx.moveTo(35,-48);ctx.lineTo(47,-43);ctx.lineTo(37,-38);ctx.fill();ctx.strokeStyle='#332f29';ctx.lineWidth=5;for(let i=0;i<4;i++){let lx=-20+i*14;ctx.beginPath();ctx.moveTo(lx,-14);ctx.lineTo(lx+gait*4,-2);ctx.stroke()}ctx.fillStyle='#8e4a3f';ctx.fillRect(-14,-38,29,8);}
    // legs
    ctx.strokeStyle=metal;ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-6,-17);ctx.lineTo(-8+gait*4,-2);ctx.moveTo(7,-17);ctx.lineTo(9-gait*4,-2);ctx.stroke();
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-13,-52);ctx.lineTo(13,-52);ctx.lineTo(11,-17);ctx.lineTo(-10,-17);ctx.fill();ctx.fillStyle=metal;ctx.fillRect(-13,-48,26,4);
    ctx.strokeStyle='#d6bd93';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-9,-45);ctx.lineTo(-18,-31+gait*2);ctx.moveTo(9,-45);ctx.lineTo(17,-31-gait*2);ctx.stroke();
    ctx.fillStyle='#d2ae85';ctx.beginPath();ctx.arc(0,-61,9,0,Math.PI*2);ctx.fill();ctx.fillStyle=metal;ctx.beginPath();ctx.arc(0,-64,10,Math.PI,Math.PI*2);ctx.lineTo(9,-60);ctx.lineTo(-10,-60);ctx.fill();
    // weapon / plume
    if(friendly&&kind==='ranger'){ctx.strokeStyle='#d2b077';ctx.lineWidth=2;ctx.beginPath();ctx.arc(20,-43,12,-1.2,1.2);ctx.stroke()}else{ctx.strokeStyle='#cec2a0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(19,-28);ctx.lineTo(28,-66);ctx.stroke();ctx.fillStyle='#c5a66f';ctx.fillRect(26,-68,3,8)}
    // health bar above damaged enemy
    if(!friendly&&hp<maxHp){ctx.fillStyle='#201e1c';ctx.fillRect(-17,-82,34,3);ctx.fillStyle='#df7858';ctx.fillRect(-17,-82,34*clamp(hp/maxHp,0,1),3)}
    ctx.restore();
  }
  function updateHud(){ui.gold.textContent=gold;ui.wall.textContent=`${Math.ceil(wallHp)}%`;ui.wallBar.style.width=`${wallHp}%`;ui.keep.textContent=`${Math.ceil(keepHp)}%`;ui.keepBar.style.width=`${keepHp}%`;ui.wave.textContent=`WAVE ${String(Math.max(wave,1)).padStart(2,'0')}`;document.querySelectorAll('.shop-card').forEach(b=>b.disabled=!gameOn||ended||gold<costs[b.dataset.unit]);if(!gameOn)ui.countdown.textContent='READY';else if(spawned<waveTotal)ui.countdown.textContent='UNDER ATTACK';else if(enemies.length)ui.countdown.textContent='CLEARING';else ui.countdown.textContent=nextWave>0?`${Math.ceil(nextWave)}s`:'READY';}
  function feed(message,accent=''){const item=document.createElement('div');item.className='feed-item';item.innerHTML=accent?`${message} <span>${accent}</span>`:message;ui.feed.prepend(item);while(ui.feed.children.length>3)ui.feed.lastChild.remove();setTimeout(()=>item.remove(),3500)}
  function toast(title,sub){ui.toast.querySelector('strong').textContent=title;ui.toast.querySelector('small').textContent=sub;ui.toast.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>ui.toast.classList.remove('show'),2300)}
  let audio;
  function tone(freq,duration,type='sine',volume=.035){if(muted)return;try{audio??=new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(freq,audio.currentTime);o.frequency.exponentialRampToValueAtTime(Math.max(50,freq*.55),audio.currentTime+duration);g.gain.setValueAtTime(volume,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration)}catch(_){}}
  function beginWave(){wave++;spawned=0;waveTotal=4+Math.min(10,wave*2);spawnClock=.8;nextWave=0;ui.wave.textContent=`WAVE ${String(wave).padStart(2,'0')}`;toast(`Wave ${wave}`,wave===1?'Scouts at the gate':wave===2?'Steel on the road':'The siege grows stronger');tone(430,.17,'triangle',.04);}
  function startGame(){gold=120;wallHp=100;keepHp=100;wave=0;spawned=0;waveTotal=0;spawnClock=0;nextWave=1.6;arrows=[];enemies=[];friends=[];particles=[];floaters=[];shotCount=0;gameOn=true;ended=false;ui.start.classList.add('hidden');ui.end.classList.add('hidden');ui.feed.innerHTML='';ui.hint.style.opacity='1';updateHud();}
  function endGame(won){if(ended)return;ended=true;gameOn=false;ui.endTitle.textContent=won?'Victory!':'The wall has fallen';ui.endTitle.style.color=won?'#f0c17a':'#e98b70';ui.endEyebrow.textContent=won?'THE KEEP IS YOURS':'THE SIEGE HAS BROKEN THROUGH';ui.endText.textContent=won?`Their keep is rubble. You held through ${wave} wave${wave===1?'':'s'} and earned ${gold} gold.`:`You held through ${wave} wave${wave===1?'':'s'}. Rally your troops and try a new strategy.`;ui.end.classList.remove('hidden');tone(won?590:180,.45,'sawtooth',.04);updateHud();}
  function spawnEnemy(){const roll=Math.random();let kind='soldier';if(wave>=2&&roll<.2)kind='horse';if(wave>=2&&roll<.42)kind='knight';if(wave>=3&&roll<.57)kind='giant';const def=typeInfo[kind],factor=1+(wave-1)*.075;enemies.push({kind,x:W-130-rand(0,22),hp:def.hp*factor,maxHp:def.hp*factor,speed:def.speed*(1+Math.min(.2,(wave-1)*.025)),damage:def.damage,scale:def.scale,phase:rand(0,10),attack:rand(.3,1),team:'enemy',reward:def.reward+Math.floor(wave*.8),stun:0});spawned++;if(kind==='giant')feed('A giant is closing in','HEAVY');}
  function buy(kind){if(!gameOn||ended||gold<costs[kind])return;gold-=costs[kind];let unit={kind,x:198+friends.length*12,hp:kind==='knight'?210:kind==='militia'?105:72,maxHp:kind==='knight'?210:kind==='militia'?105:72,speed:kind==='knight'?20:kind==='militia'?25:15,damage:kind==='knight'?24:kind==='militia'?15:9,range:kind==='ranger'?210:40,attack:rand(.2,.8),phase:rand(0,10),scale:kind==='knight'?1.18:.91};friends.push(unit);feed(`${kind==='knight'?'A knight rides out':kind==='ranger'?'Rangers take position':'Militia join the line'}`);tone(280,.1,'triangle');updateHud();}
  document.querySelectorAll('.shop-card').forEach(b=>b.addEventListener('click',()=>buy(b.dataset.unit)));
  $('startButton').addEventListener('click',startGame);$('restartButton').addEventListener('click',startGame);
  $('soundButton').addEventListener('click',e=>{muted=!muted;e.currentTarget.innerHTML=muted?'♫ <span>SOUND OFF</span>':'♫ <span>SOUND ON</span>';});
  function coords(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width/scale,y:(e.clientY-r.top)*canvas.height/r.height/scale}}
  function shoot(dx,dy,power=1,friendly=true){const len=Math.hypot(dx,dy)||1;const force=clamp(power,0,1);const speed=10+force*9;const vx=dx/len*speed,vy=dy/len*speed;arrows.push({x:BOW.x+20,y:BOW.y-48,vx,vy,gravity:.22,friendly,damage:friendly?18:8,life:5});shotCount++;ui.hint.style.opacity='0';tone(560,.11,'triangle',.025);}
  canvas.addEventListener('pointerdown',e=>{if(!gameOn||ended)return;canvas.setPointerCapture(e.pointerId);drag={start:coords(e),now:coords(e),id:e.pointerId};e.preventDefault()});
  canvas.addEventListener('pointermove',e=>{if(drag&&drag.id===e.pointerId){drag.now=coords(e);e.preventDefault()}});
  function release(e){if(!drag||drag.id!==e.pointerId)return;const p=coords(e),dx=drag.start.x-p.x,dy=drag.start.y-p.y,len=Math.hypot(dx,dy);if(len>12){shoot(dx,dy,clamp(len/115,.28,1));}drag=null;}
  canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',()=>drag=null);
  window.addEventListener('keydown',e=>{if(e.code==='Space'&&gameOn&&!ended){e.preventDefault();shoot(1,-.28,.65)}if(e.key==='m'||e.key==='M')$('soundButton').click()});
  function burst(x,y,color,n=8){for(let i=0;i<n;i++)particles.push({x,y,vx:rand(-75,75),vy:rand(-105,10),life:rand(.25,.65),max:.65,color,size:rand(2,4)})}
  function textFloat(x,y,text,color='#ffdc95'){floaters.push({x,y,text,color,life:1.05,max:1.05})}
  function killEnemy(e,headshot=false){const i=enemies.indexOf(e);if(i<0)return;enemies.splice(i,1);gold+=e.reward+(headshot?12:0);burst(e.x,GROUND-34,headshot?'#f6d884':'#cf926c',headshot?13:8);textFloat(e.x,GROUND-83,headshot?'HEADSHOT!':'+'+e.reward+(headshot?' +12':''),headshot?'#ffe18b':'#f3c477');tone(headshot?860:380,.13,'sine',.035);updateHud();}
  function update(dt){elapsed+=dt;if(!gameOn||ended)return;
    if(spawned===waveTotal&&enemies.length===0){if(!nextWave)nextWave=7;else{nextWave-=dt;if(nextWave<=0)beginWave()}}else if(spawned<waveTotal){spawnClock-=dt;if(spawnClock<=0){spawnEnemy();spawnClock=Math.max(.56,1.35-wave*.035)+rand(0,.35)}}
    // Enemy advance, engage defenders, or batter the wall.
    for(const e of [...enemies]){e.phase+=dt*(e.kind==='horse'?8:4);e.attack-=dt;if(e.stun>0)e.stun-=dt;let target=null;
      for(const f of friends){if(f.x<e.x+35&&e.x-f.x<60){target=f;break}}
      if(target){if(e.attack<=0){target.hp-=e.damage;e.attack=e.kind==='giant'?1.2:.88;burst(target.x,GROUND-32,'#d69d76',3);if(target.hp<=0){friends.splice(friends.indexOf(target),1);textFloat(target.x,GROUND-72,'FALLEN','#d99072')}}}
      else if(e.x>211){if(!e.stun)e.x-=e.speed*dt;if(e.x<=220&&e.attack<=0){wallHp=Math.max(0,wallHp-e.damage);e.attack=e.kind==='giant'?1.35:.95;screenShake=5;burst(214,GROUND-20,'#c58262',6);textFloat(218,GROUND-126,`-${e.damage} WALL`,'#f08c71')}}
    }
    // Friendly troops march right and duel. Archers provide ranged support.
    for(const f of [...friends]){f.phase+=dt*5;f.attack-=dt;let target=enemies.filter(e=>e.x>f.x-25).sort((a,b)=>a.x-b.x)[0];
      if(f.kind==='ranger'){if(target){if(f.attack<=0&&target.x-f.x<f.range){const aimY=GROUND-38;arrows.push({x:f.x+14,y:GROUND-46,vx:Math.min(13,(target.x-f.x)*.045+7),vy:-1.6,gravity:.2,friendly:true,damage:f.damage,life:3});f.attack=1.05;}}else f.x=Math.min(W-180,f.x+f.speed*dt*.55)}
      else if(target&&target.x-f.x<45){if(f.attack<=0){target.hp-=f.damage;target.stun=target.kind==='giant'?0:.1;f.attack=f.kind==='knight'?.8:.66;burst(target.x,GROUND-35,'#d3bf91',3);if(target.hp<=0)killEnemy(target)}}
      else if(!target){f.x=Math.min(W-165,f.x+f.speed*dt);if(f.x>=W-169&&f.attack<=0){keepHp=Math.max(0,keepHp-(f.kind==='knight'?3:1.7));f.attack=.7;burst(W-150,GROUND-95,'#d49771',3)}}
    }
    // Player and ranger arrows: head hitbox pays off with double damage.
    for(const a of [...arrows]){a.life-=dt;a.x+=a.vx*dt*60;a.y+=a.vy*dt*60;a.vy+=a.gravity*dt*60;if(a.life<=0||a.x>W+30||a.x<0||a.y>GROUND+30){arrows.splice(arrows.indexOf(a),1);continue}
      if(a.friendly){let hit=false;for(const e of [...enemies]){const headY=GROUND-64*e.scale,bodyY=GROUND-36*e.scale;if(Math.abs(a.x-e.x)<(e.kind==='giant'?27:18)&&Math.abs(a.y-headY)<(e.kind==='giant'?14:12)){e.hp-=a.damage*2;burst(a.x,a.y,'#f6d884',5);textFloat(e.x,headY-13,'2× HEADSHOT','#ffdf81');if(e.hp<=0)killEnemy(e,true);hit=true;break}else if(Math.abs(a.x-e.x)<(e.kind==='giant'?30:19)&&Math.abs(a.y-bodyY)<(e.kind==='giant'?30:23)){e.hp-=a.damage;burst(a.x,a.y,'#d9c29a',4);if(e.hp<=0)killEnemy(e);hit=true;break}}if(hit){const index=arrows.indexOf(a);if(index>=0)arrows.splice(index,1)}
        const kx=W-80;if(!hit&&a.x>kx-88&&a.x<kx+35&&a.y>GROUND-220){keepHp=Math.max(0,keepHp-2.7);burst(a.x,a.y,'#e5a078',5);arrows.splice(arrows.indexOf(a),1)}
      }
    }
    for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=160*dt;p.life-=dt}particles=particles.filter(p=>p.life>0);for(const f of floaters){f.y-=25*dt;f.life-=dt}floaters=floaters.filter(f=>f.life>0);screenShake=Math.max(0,screenShake-dt*16);
    if(wallHp<=0)endGame(false);else if(keepHp<=0)endGame(true);updateHud();
  }
  function drawEnemy(e){drawPerson(e.x,GROUND,e.team,e.kind,e.phase,e.scale,e.hp,e.maxHp)}
  function drawFriendly(u){drawPerson(u.x,GROUND,'friend',u.kind,u.phase,u.scale,1,1)}
  function drawArrow(a){ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(a.vy,a.vx));ctx.strokeStyle=a.friendly?'#e7d0a0':'#e98f71';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-16,0);ctx.lineTo(11,0);ctx.stroke();ctx.fillStyle=a.friendly?'#f0d49a':'#eb9a75';ctx.beginPath();ctx.moveTo(14,0);ctx.lineTo(8,-3.3);ctx.lineTo(8,3.3);ctx.fill();ctx.strokeStyle='#d7bd91';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-14,-1);ctx.lineTo(-18,-5);ctx.moveTo(-14,1);ctx.lineTo(-18,5);ctx.stroke();ctx.restore()}
  function render(){const t=elapsed;ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,W,H);if(screenShake){ctx.save();ctx.translate(rand(-screenShake,screenShake),rand(-screenShake/2,screenShake/2))}drawBackground(t);drawWall();drawArcher();
    // Warm pennants ripple along the battlements
    ctx.save();ctx.translate(191,GROUND-129);ctx.strokeStyle='#514c3c';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(0,25);ctx.stroke();ctx.fillStyle='#d5a25c';ctx.beginPath();ctx.moveTo(1,-14);ctx.quadraticCurveTo(15,-9,24,-14);ctx.lineTo(20,0);ctx.lineTo(1,-3);ctx.fill();ctx.restore();
    for(const f of friends)drawFriendly(f);for(const e of enemies)drawEnemy(e);for(const a of arrows)drawArrow(a);
    if(drag){const dx=drag.start.x-drag.now.x,dy=drag.start.y-drag.now.y,len=Math.hypot(dx,dy),power=clamp(len/115,0,1);ctx.save();ctx.setLineDash([5,6]);ctx.strokeStyle='#f7d08b';ctx.globalAlpha=.3+.45*power;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(BOW.x+20,BOW.y-48);ctx.lineTo(BOW.x+20+dx*1.5,BOW.y-48+dy*1.5);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=.7;ctx.strokeStyle='#ead5ae';ctx.beginPath();ctx.moveTo(BOW.x+20,BOW.y-48);ctx.lineTo(BOW.x+20-dx*.22,BOW.y-48-dy*.22);ctx.stroke();ctx.fillStyle='#f0ce8b';ctx.beginPath();ctx.arc(BOW.x+20-dx*.22,BOW.y-48-dy*.22,3+power*3,0,Math.PI*2);ctx.fill();ctx.restore()}
    for(const p of particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
    for(const f of floaters){ctx.globalAlpha=clamp(f.life/f.max,0,1);ctx.fillStyle=f.color;ctx.textAlign='center';ctx.font='700 11px DM Sans';ctx.shadowColor='#20201c';ctx.shadowBlur=5;ctx.fillText(f.text,f.x,f.y);ctx.shadowBlur=0}ctx.globalAlpha=1;
    if(screenShake)ctx.restore();requestAnimationFrame(frame);
  }
  function frame(now){const dt=Math.min(.04,(now-last)/1000||0);last=now;update(dt);render()}
  updateHud();requestAnimationFrame(frame);
})();
