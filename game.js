(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const ui = {
    gold: $('goldValue'), wave: $('waveNumber'), day: $('dayNumber'), health: $('wallHealth'),
    healthFill: $('healthFill'), progress: $('waveProgress'), hint: $('aimHint'), combo: $('comboToast'),
    gameOver: $('gameOver'), victory: $('victoryToast'), command: $('commandTitle'), sub: $('commandSub'),
    stats: $('finalStats'), sound: $('soundButton')
  };
  const TYPES = {
    soldier: { hp: 42, speed: 36, damage: 6, reward: 24, scale: 1, color: '#9c665c', name: 'RAIDER' },
    knight: { hp: 92, speed: 25, damage: 11, reward: 42, scale: 1.18, color: '#687c83', name: 'IRON KNIGHT' },
    horse: { hp: 72, speed: 57, damage: 10, reward: 38, scale: 1.25, color: '#967357', name: 'CAVALRY' },
    giant: { hp: 260, speed: 14, damage: 24, reward: 95, scale: 1.85, color: '#69764d', name: 'GIANT' }
  };
  const UNIT_TYPES = {
    guard: { cost: 80, hp: 100, speed: 27, damage: 19, range: 49, cadence: 1.05, color: '#b8a477', icon: '♜' },
    ranger: { cost: 120, hp: 58, speed: 20, damage: 23, range: 245, cadence: 1.35, color: '#94b394', icon: '➶' },
    knight: { cost: 180, hp: 190, speed: 39, damage: 38, range: 55, cadence: 1.1, color: '#b0c1c8', icon: '♞' }
  };
  let W = 1000, H = 560, dpr = 1, ground = 425;
  let gold = 180, wallHp = 100, castleHp = 100, wave = 1, kills = 0, state = 'playing';
  let enemies = [], allies = [], arrows = [], particles = [], floating = [], spawnQueue = [], spawnTimer = 2.3;
  let pointer = null, shotCooldown = 0, waveToastTimer = 0, comboTimer = 0, comboCount = 0;
  let lastTime = 0, soundOn = false, audioCtx = null, shake = 0;
  const rng = (min, max) => min + Math.random() * (max - min);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const hero = () => ({ x: W * .17, y: ground - 99 });
  const enemyGate = () => W * .9;

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    H = 560; W = H * r.width / r.height;
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ground = H * .765;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function makeWave(n) {
    const count = Math.min(4 + n * 2, 20);
    const queue = [];
    for (let i = 0; i < count; i++) {
      let type = 'soldier';
      const roll = Math.random();
      if (n >= 2 && roll > .83) type = 'knight';
      if (n >= 3 && roll > .89) type = 'horse';
      if (n >= 2 && i === count - 1 && n % 2 === 0) type = 'giant';
      queue.push(type);
    }
    return queue;
  }
  function startWave() {
    spawnQueue = makeWave(wave);
    spawnTimer = .72;
    ui.wave.textContent = wave;
    ui.day.textContent = String(wave).padStart(2, '0');
    ui.command.textContent = wave === 1 ? 'YOUR TURN, WARDEN' : `WAVE ${wave} — HOLD THE PASS`;
    ui.sub.textContent = wave === 1 ? 'The pass won’t hold itself.' : 'Keep your eyes on the horizon.';
    syncUi();
  }
  function syncUi() {
    ui.gold.textContent = gold;
    ui.health.textContent = `${Math.round(wallHp)}%`;
    ui.healthFill.style.width = `${wallHp}%`;
    ui.healthFill.style.background = wallHp < 30 ? '#d37660' : '#9bb887';
    ui.progress.style.width = `${(enemies.length ? 100 * (1 - enemies.length / Math.max(1, 4 + wave * 2)) : 0)}%`;
    document.querySelectorAll('.recruit-card').forEach((b) => {
      const unit = UNIT_TYPES[b.dataset.unit];
      b.disabled = gold < unit.cost || state !== 'playing';
    });
  }
  function spawnEnemy(type) {
    const t = TYPES[type];
    enemies.push({ type, x: enemyGate() + rng(18, 52), y: ground, hp: t.hp + (wave - 1) * (type === 'giant' ? 18 : 5), maxHp: t.hp + (wave - 1) * (type === 'giant' ? 18 : 5), attack: rng(.2, .8), anim: rng(0, 8), hit: 0, lane: rng(-2, 3) });
  }
  function hire(type) {
    const t = UNIT_TYPES[type];
    if (gold < t.cost || state !== 'playing') return;
    gold -= t.cost;
    allies.push({ type, x: W * .235 + allies.length * 11, y: ground, hp: t.hp, maxHp: t.hp, attack: rng(.2, .8), anim: rng(0, 4), hit: 0 });
    burst(W * .2, ground - 19, '#dfbd70', 9);
    sound('hire'); syncUi();
  }
  document.querySelectorAll('.recruit-card').forEach((b) => b.addEventListener('click', () => hire(b.dataset.unit)));

  function sound(kind) {
    if (!soundOn) return;
    try {
      audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.connect(gain); gain.connect(audioCtx.destination);
      const now = audioCtx.currentTime;
      const freq = kind === 'shot' ? 410 : kind === 'hit' ? 180 : 580;
      osc.type = kind === 'shot' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * (kind === 'hit' ? .55 : 1.4), now + .075);
      gain.gain.setValueAtTime(kind === 'shot' ? .022 : .035, now);
      gain.gain.exponentialRampToValueAtTime(.001, now + .1);
      osc.start(now); osc.stop(now + .11);
    } catch (_) { /* Audio is optional. */ }
  }
  ui.sound.addEventListener('click', () => {
    soundOn = !soundOn;
    ui.sound.textContent = soundOn ? '♫' : '♪';
    ui.sound.style.color = soundOn ? '#f0cc75' : '';
    if (soundOn) sound('hire');
  });

  function getPointer(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'playing') return;
    e.preventDefault(); canvas.setPointerCapture(e.pointerId);
    pointer = { id: e.pointerId, p: getPointer(e), down: true };
    ui.hint.style.opacity = '0';
    ui.command.textContent = 'NICE AND STEADY…';
    ui.sub.textContent = 'Pull farther for a faster shot.';
  });
  canvas.addEventListener('pointermove', (e) => { if (pointer?.id === e.pointerId) pointer.p = getPointer(e); });
  canvas.addEventListener('pointerup', (e) => {
    if (!pointer || pointer.id !== e.pointerId) return;
    pointer.p = getPointer(e);
    fireArrow(pointer.p); pointer = null;
    ui.command.textContent = 'YOUR TURN, WARDEN';
    ui.sub.textContent = 'Aim for the head. It hurts twice as much.';
  });
  canvas.addEventListener('pointercancel', () => { pointer = null; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && state === 'playing') { e.preventDefault(); quickShot(); }
    if (e.key.toLowerCase() === 'r') restart();
    if (e.key === '1') hire('guard'); if (e.key === '2') hire('ranger'); if (e.key === '3') hire('knight');
  });
  function fireArrow(p) {
    const h = hero();
    const dx = h.x - p.x, dy = h.y - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 12) { quickShot(); return; }
    const power = clamp(len, 35, 180);
    const dir = { x: dx / len, y: dy / len };
    const speed = 330 + power * 2.45;
    arrows.push({ x: h.x + dir.x * 24, y: h.y + dir.y * 24, vx: dir.x * speed, vy: dir.y * speed, life: 3, player: true, damage: 42 + power * .13, angle: Math.atan2(dir.y, dir.x) });
    shotCooldown = .28;
    burst(h.x, h.y, '#e9cc87', 3);
    sound('shot');
  }
  function quickShot() {
    const h = hero();
    const target = enemies.reduce((best, e) => !best || e.x < best.x ? e : best, null);
    const aimX = target ? target.x - h.x : W * .52;
    const aimY = target ? target.y - (target.type === 'giant' ? 115 : 72) - h.y : -12;
    const d = Math.hypot(aimX, aimY) || 1;
    fireArrow({ x: h.x - aimX / d * 92, y: h.y - aimY / d * 92 });
  }
  $('restartButton').addEventListener('click', restart);
  function restart() {
    gold = 180; wallHp = 100; castleHp = 100; wave = 1; kills = 0; state = 'playing';
    enemies = []; allies = []; arrows = []; particles = []; floating = []; pointer = null; comboCount = 0;
    ui.gameOver.classList.remove('show'); ui.victory.classList.remove('show');
    startWave();
  }

  function burst(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, speed = rng(25, 115);
      particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: rng(.25, .65), max: .65, color, size: rng(1.5, 3.5) });
    }
  }
  function textPop(x, y, text, color = '#f3d487') { floating.push({ x, y, text, color, life: .9 }); }
  function killEnemy(e, headshot) {
    const idx = enemies.indexOf(e); if (idx < 0) return;
    enemies.splice(idx, 1);
    const t = TYPES[e.type];
    gold += t.reward; kills++;
    comboCount = comboTimer > 0 ? comboCount + 1 : 1; comboTimer = 1.8;
    burst(e.x, e.y - 34, headshot ? '#f7df9c' : '#da9c70', headshot ? 17 : 10);
    textPop(e.x, e.y - (e.type === 'giant' ? 120 : 75), `+${t.reward} ◈`);
    if (headshot) showCombo('HEADSHOT  ×2');
    else if (comboCount >= 3) showCombo(`${comboCount} IN A ROW!`);
    sound('hit'); syncUi();
  }
  let toastTimeout;
  function showCombo(text) {
    ui.combo.textContent = text; ui.combo.classList.add('show');
    clearTimeout(toastTimeout); toastTimeout = setTimeout(() => ui.combo.classList.remove('show'), 1000);
  }
  function damageWall(amount) {
    wallHp = Math.max(0, wallHp - amount);
    shake = Math.max(shake, 6); syncUi();
    if (wallHp <= 0) {
      state = 'lost'; ui.stats.textContent = `You defeated ${kills} raiders and held for ${wave} ${wave === 1 ? 'day' : 'days'}.`;
      ui.gameOver.classList.add('show'); syncUi();
    }
  }

  function update(dt) {
    if (state !== 'playing') return;
    shotCooldown = Math.max(0, shotCooldown - dt); comboTimer = Math.max(0, comboTimer - dt); waveToastTimer = Math.max(0, waveToastTimer - dt); shake = Math.max(0, shake - 22 * dt);
    if (spawnQueue.length) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) { spawnEnemy(spawnQueue.shift()); spawnTimer = rng(.7, 1.4) * Math.max(.56, 1 - wave * .035); }
    } else if (enemies.length === 0) {
      if (waveToastTimer <= 0) {
        gold += 40 + wave * 5; wave++;
        ui.victory.classList.add('show'); waveToastTimer = 3.5;
        startWave(); syncUi();
      }
    }
    if (waveToastTimer > 0 && ui.victory.classList.contains('show') && waveToastTimer < 2.6) ui.victory.classList.remove('show');

    for (const e of enemies) {
      const t = TYPES[e.type]; e.anim += dt * (e.type === 'horse' ? 11 : 7); e.hit = Math.max(0, e.hit - dt);
      const target = allies.filter(a => a.hp > 0).sort((a,b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0];
      const isBlocking = target && Math.abs(target.x - e.x) < (t.scale * 31 + 24);
      const wallX = W * .205;
      if (isBlocking) {
        e.attack -= dt;
        if (e.attack <= 0) { target.hp -= t.damage * .6; target.hit = .18; e.attack = .95; burst(target.x, ground - 28, '#e28c69', 4); }
      } else if (e.x > wallX + 26) e.x -= t.speed * (e.type === 'horse' && e.attack < .12 ? 1.35 : 1) * dt;
      else {
        e.attack -= dt;
        if (e.attack <= 0) { damageWall(t.damage); e.attack = e.type === 'giant' ? 1.65 : 1.05; burst(wallX + 8, ground - 42, '#c77d5d', 7); }
      }
    }
    allies = allies.filter(a => a.hp > 0);
    for (const a of allies) {
      const t = UNIT_TYPES[a.type]; a.anim += dt * (a.type === 'knight' ? 8 : 5); a.hit = Math.max(0, a.hit - dt); a.attack -= dt;
      const enemy = enemies.filter(e => e.hp > 0 && Math.abs(e.x - a.x) < t.range).sort((x,y) => x.x - y.x)[0];
      if (enemy) {
        if (a.type === 'ranger') {
          if (a.attack <= 0) {
            const dx = enemy.x - a.x, dy = (enemy.y - (enemy.type === 'giant' ? 98 : 53)) - (ground - 35);
            const d = Math.hypot(dx, dy) || 1;
            arrows.push({ x:a.x + 10,y:ground-38,vx:dx/d*390,vy:dy/d*390,life:2,player:false,damage:t.damage,angle:Math.atan2(dy,dx),color:'#9bc49a' });
            a.attack = t.cadence; sound('shot');
          }
        } else {
          if (Math.abs(enemy.x - a.x) > 29) a.x += Math.sign(enemy.x - a.x) * t.speed * dt;
          else if (a.attack <= 0) { enemy.hp -= t.damage; enemy.hit = .16; a.attack = t.cadence; burst(enemy.x - 8, ground - 29, '#e6c176', 4); if (enemy.hp <= 0) killEnemy(enemy, false); }
        }
      } else if (a.type !== 'ranger' && a.x < enemyGate() - 43) {
        a.x += t.speed * dt;
      } else if (a.type === 'ranger' && enemies.length === 0 && a.attack <= 0 && castleHp > 0) {
        castleHp = Math.max(0, castleHp - 1.8); a.attack = t.cadence;
        if (castleHp === 0) winGame();
      }
    }
    for (const arrow of arrows) {
      arrow.life -= dt; arrow.vy += 245 * dt; arrow.x += arrow.vx * dt; arrow.y += arrow.vy * dt; arrow.angle = Math.atan2(arrow.vy, arrow.vx);
      if (arrow.player) {
        for (const e of [...enemies]) {
          const headY = e.y - (e.type === 'giant' ? 110 : 63) * TYPES[e.type].scale;
          const bodyY = e.y - (e.type === 'giant' ? 51 : 30) * TYPES[e.type].scale;
          const isHead = Math.abs(arrow.x - e.x) < (e.type === 'giant' ? 25 : 18) && Math.abs(arrow.y - headY) < (e.type === 'giant' ? 27 : 20);
          const isBody = Math.abs(arrow.x - e.x) < (e.type === 'giant' ? 31 : 23) && Math.abs(arrow.y - bodyY) < (e.type === 'giant' ? 46 : 35);
          if (isHead || isBody) {
            e.hp -= arrow.damage * (isHead ? 2 : 1); e.hit = .16; arrow.life = 0;
            burst(arrow.x, arrow.y, isHead ? '#ffe4a0' : '#e2ae79', isHead ? 8 : 5);
            if (isHead) { textPop(e.x, headY - 15, 'CRITICAL!', '#ffe4a0'); showCombo('HEADSHOT  ×2'); }
            if (e.hp <= 0) killEnemy(e, isHead);
            break;
          }
        }
      } else {
        for (const e of [...enemies]) if (Math.abs(arrow.x-e.x)<20 && Math.abs(arrow.y-(ground-35))<40) {
          e.hp -= arrow.damage; e.hit=.13; arrow.life=0; burst(arrow.x,arrow.y,'#b7d0a3',4); if(e.hp<=0)killEnemy(e,false); break;
        }
      }
    }
    arrows = arrows.filter(a => a.life > 0 && a.x > -40 && a.x < W + 30 && a.y < H + 20);
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.life -= dt; p.vx *= .97; }
    particles = particles.filter(p => p.life > 0);
    for (const f of floating) { f.y -= 26 * dt; f.life -= dt; }
    floating = floating.filter(f => f.life > 0);
    syncUi();
  }
  function winGame() {
    state = 'won'; ui.gameOver.classList.add('show'); ui.stats.textContent = `The enemy keep is broken. ${kills} raiders defeated, ${gold} coins earned.`;
    document.querySelector('.eyebrow').textContent = 'THE PASS IS YOURS';
    document.querySelector('.game-over h2').innerHTML = 'THE DAWN<br><i>IS OURS.</i>';
    syncUi();
  }

  function draw() {
    ctx.save();
    if (shake > .1) ctx.translate(rng(-shake, shake), rng(-shake, shake));
    drawLandscape(); drawCastle(); drawWall();
    allies.sort((a,b) => a.x-b.x).forEach(drawAlly);
    enemies.sort((a,b) => a.x-b.x).forEach(drawEnemy);
    drawHero();
    drawArrows(); drawParticles(); drawFloating();
    if (pointer) drawAim();
    ctx.restore();
  }
  function polygon(points, fill) { ctx.fillStyle=fill; ctx.beginPath(); points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.closePath(); ctx.fill(); }
  function drawLandscape() {
    const sky = ctx.createLinearGradient(0,0,0,ground);
    sky.addColorStop(0,'#334856'); sky.addColorStop(.5,'#73817c'); sky.addColorStop(1,'#d29a67');
    ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    const sun=ctx.createRadialGradient(W*.59,H*.28,5,W*.59,H*.28,H*.3);sun.addColorStop(0,'#f6d89c65');sun.addColorStop(1,'#edbd7850');ctx.fillStyle=sun;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#f1ce97';ctx.globalAlpha=.8;ctx.beginPath();ctx.arc(W*.59,H*.3,H*.065,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
    polygon([[0,H*.48],[W*.09,H*.28],[W*.16,H*.42],[W*.28,H*.19],[W*.37,H*.43],[W*.52,H*.25],[W*.65,H*.47],[W*.8,H*.23],[W*.92,H*.4],[W,H*.29],[W,H*.7],[0,H*.7]],'#586b6c');
    polygon([[0,H*.57],[W*.14,H*.38],[W*.22,H*.54],[W*.38,H*.34],[W*.54,H*.56],[W*.7,H*.35],[W*.82,H*.53],[W*.95,H*.39],[W,H*.48],[W,H*.73],[0,H*.73]],'#3c5557');
    polygon([[0,H*.66],[W*.12,H*.49],[W*.2,H*.61],[W*.36,H*.47],[W*.5,H*.66],[W*.67,H*.48],[W*.83,H*.66],[W,H*.5],[W,H*.77],[0,H*.77]],'#34494a');
    // distant firs
    for(let i=0;i<34;i++){const x=(i*71+28)%W, y=ground-H*(.06+(i%4)*.013),s=H*(.08+(i%5)*.012);ctx.fillStyle=i%2?'#283d3e':'#304344';polygon([[x,y-s],[x-s*.38,y],[x+s*.38,y]],ctx.fillStyle);}
    const earth=ctx.createLinearGradient(0,ground,0,H);earth.addColorStop(0,'#5f5747');earth.addColorStop(.18,'#4a483d');earth.addColorStop(1,'#293638');ctx.fillStyle=earth;ctx.fillRect(0,ground,W,H-ground);
    ctx.fillStyle='#b09a69';ctx.fillRect(0,ground,W,3);
    // track and grass flecks
    ctx.fillStyle='#77634725';ctx.fillRect(W*.23,ground+12,W*.62,H*.16);
    for(let i=0;i<60;i++){const x=(i*137+35)%W,y=ground+8+(i*41%(H-ground-8));ctx.strokeStyle=i%3?'#b9a07135':'#d8bf8650';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+((i%2)?3:-3),y-3);ctx.stroke();}
    // a low, distant village tucked into the valley
    for(let i=0;i<8;i++){const x=W*.43+i*19,y=ground-H*(.034+(i%3)*.009);ctx.fillStyle='#354443';ctx.fillRect(x,y,11,ground-y);ctx.fillStyle='#786b54';ctx.beginPath();ctx.moveTo(x-3,y+2);ctx.lineTo(x+5,y-5);ctx.lineTo(x+14,y+2);ctx.fill();}
  }
  function drawCastle() {
    const x=W*.9, base=ground;
    // hazy battlements behind the enemy gate
    ctx.fillStyle='#252f31';ctx.fillRect(x-47,base-H*.34,102,H*.34);
    ctx.fillStyle='#323b3b';ctx.fillRect(x-30,base-H*.45,52,H*.45);
    polygon([[x-40,base-H*.45],[x-4,base-H*.52],[x+31,base-H*.45]],'#3a4140');
    ctx.fillStyle='#252f31';ctx.fillRect(x-37,base-H*.34,82,6);
    for(let i=0;i<5;i++){ctx.fillStyle='#303a39';ctx.fillRect(x-44+i*20,base-H*.37,12,11);}
    ctx.fillStyle='#171f22';ctx.beginPath();ctx.roundRect(x-9,base-51,22,51,11,11);ctx.fill();
    ctx.fillStyle='#dda875';ctx.fillRect(x-25,base-H*.32,5,14);ctx.fillRect(x+26,base-H*.27,4,12);
    ctx.fillStyle='#f4cf96';ctx.globalAlpha=.48;ctx.fillRect(x-24,base-H*.32,3,7);ctx.fillRect(x+27,base-H*.27,2,7);ctx.globalAlpha=1;
    // castle health badge
    ctx.fillStyle='#1a2429db';ctx.beginPath();ctx.roundRect(x-45,base-H*.56,91,23,4);ctx.fill();
    ctx.fillStyle='#d0aa61';ctx.font='700 9px "DM Sans",sans-serif';ctx.textAlign='center';ctx.fillText('ENEMY KEEP',x,base-H*.56+10);
    ctx.fillStyle='#ffffff30';ctx.fillRect(x-34,base-H*.56+15,68,3);ctx.fillStyle='#c78064';ctx.fillRect(x-34,base-H*.56+15,68*castleHp/100,3);
  }
  function drawWall() {
    const x=W*.105, y=ground-H*.15, width=W*.13, height=ground-y;
    ctx.fillStyle='#1a292c';ctx.fillRect(x-8,y-11,width+16,height+13);
    ctx.fillStyle='#68716a';ctx.fillRect(x,y,width,height);
    ctx.fillStyle='#899082';ctx.fillRect(x,y,width,6);
    for(let r=0;r<3;r++)for(let c=0;c<4;c++){
      const bx=x+3+c*width/4+(r%2?width/8:0),by=y+13+r*19;
      ctx.fillStyle=(r+c)%2?'#74796e':'#606a63';ctx.fillRect(bx,by,width/4-3,16);
      ctx.strokeStyle='#a09b83';ctx.globalAlpha=.2;ctx.strokeRect(bx,by,width/4-3,16);ctx.globalAlpha=1;
    }
    // crenellations
    for(let i=0;i<4;i++){ctx.fillStyle='#929486';ctx.fillRect(x+4+i*(width-4)/4,y-8,12,13);}
    // parapet banner
    ctx.strokeStyle='#d6c18b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+width*.8,y-9);ctx.lineTo(x+width*.8,y-61);ctx.stroke();
    polygon([[x+width*.8,y-59],[x+width*.8+24,y-53],[x+width*.8,y-42]],'#a65d49');
    ctx.fillStyle='#e0bc72';ctx.beginPath();ctx.arc(x+width*.8+8,y-52,2,0,Math.PI*2);ctx.fill();
  }
  function drawHero() {
    const h=hero(), bob=Math.sin(performance.now()/220)*1.3;
    // feet and cloak
    ctx.fillStyle='#28343a';ctx.fillRect(h.x-10,h.y+31+bob,12,9);ctx.fillRect(h.x+1,h.y+31+bob,12,9);
    polygon([[h.x-13,h.y-8+bob],[h.x+9,h.y-9+bob],[h.x+17,h.y+31+bob],[h.x-13,h.y+31+bob]],'#364951');
    polygon([[h.x-13,h.y-6+bob],[h.x-25,h.y+27+bob],[h.x-12,h.y+31+bob]],'#9a644c');
    ctx.fillStyle='#b29b73';ctx.fillRect(h.x-6,h.y+6+bob,15,4);
    // head, hood, face
    ctx.fillStyle='#b87858';ctx.beginPath();ctx.arc(h.x+5,h.y-19+bob,11,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#28343a';ctx.beginPath();ctx.arc(h.x+4,h.y-22+bob,12,Math.PI,Math.PI*2);ctx.lineTo(h.x+14,h.y-18+bob);ctx.lineTo(h.x-8,h.y-18+bob);ctx.fill();
    ctx.fillStyle='#d3b58a';ctx.fillRect(h.x+9,h.y-20+bob,3,2);
    // arm and bow
    ctx.strokeStyle='#bd8c68';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(h.x+5,h.y-2+bob);ctx.lineTo(h.x+19,h.y-8+bob);ctx.stroke();
    ctx.strokeStyle='#8c694c';ctx.lineWidth=3;ctx.beginPath();ctx.arc(h.x+21,h.y-6+bob,22,-1.18,1.18);ctx.stroke();
    ctx.strokeStyle='#d7c7a0';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(h.x+12,h.y-25+bob);ctx.lineTo(h.x+12,h.y+13+bob);ctx.stroke();
    ctx.fillStyle='#e7bd6b';ctx.beginPath();ctx.arc(h.x-1,h.y-5+bob,2.5,0,Math.PI*2);ctx.fill();
  }
  function drawEnemy(e) {
    const t=TYPES[e.type],s=t.scale,x=e.x,y=ground+e.lane,bob=Math.sin(e.anim)*1.4;
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);
    if(e.hit>0){ctx.globalAlpha=.55+Math.sin(e.hit*65)*.35;}
    if(e.type==='horse'){
      const run=Math.sin(e.anim)*6;
      // four-legged mount
      polygon([[-21,-45],[-15,-59],[8,-58],[20,-47],[25,-32],[11,-27],[-17,-30]],e.hit?'#f1d5a2':'#805b43');
      ctx.fillStyle='#a37a54';ctx.beginPath();ctx.ellipse(19,-51,11,7,-.5,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#503b33';ctx.lineWidth=5;for(let i=0;i<4;i++){const lx=-14+(i%2)*29,ly=-31+(i>1?3:0);ctx.beginPath();ctx.moveTo(lx,ly);ctx.lineTo(lx+(i%2?4:-4),-6+run*(i%2?1:-1));ctx.stroke();}
      ctx.strokeStyle='#503b32';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-20,-48);ctx.lineTo(-29,-38);ctx.stroke();
      // rider
      drawMiniBody(0,-48,'#8b5649',true);
      ctx.fillStyle='#b8a07a';ctx.fillRect(-6,-78,15,5);
    } else if(e.type==='giant') {
      ctx.fillStyle='#625c49';ctx.fillRect(-23,-94,46,56);
      polygon([[-23,-90],[-32,-72],[-25,-42],[-13,-43],[-13,-65],[-5,-54],[6,-55],[4,-82]],'#727455');
      ctx.fillStyle='#777657';ctx.fillRect(-24,-111,34,26);
      ctx.fillStyle='#936d55';ctx.beginPath();ctx.arc(-5,-121,14,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#bf9868';ctx.beginPath();ctx.moveTo(-17,-129);ctx.lineTo(-10,-145);ctx.lineTo(-5,-130);ctx.fill();ctx.beginPath();ctx.moveTo(1,-129);ctx.lineTo(12,-142);ctx.lineTo(11,-125);ctx.fill();
      ctx.fillStyle='#f0c976';ctx.fillRect(-11,-124,3,3);ctx.fillRect(0,-124,3,3);
      ctx.fillStyle='#4d473e';ctx.fillRect(-16,-42,13,37);ctx.fillRect(5,-42,13,37);
      ctx.fillStyle='#55433c';ctx.beginPath();ctx.ellipse(21,-53,7,24,-.3,0,Math.PI*2);ctx.fill();
    } else {
      const armor=e.type==='knight';
      ctx.fillStyle=armor?'#64777c':'#80574d';ctx.fillRect(-11,-57,23,31);
      polygon([[-12,-55],[-20,-44],[-17,-24],[-10,-25],[-7,-42]],armor?'#687f82':'#9b6c57');
      ctx.fillStyle=armor?'#8b9a96':'#a56f55';ctx.fillRect(-10,-26,8,23);ctx.fillRect(3,-26,8,23);
      ctx.fillStyle='#302e2c';ctx.fillRect(-12,-5,11,5);ctx.fillRect(3,-5,12,5);
      ctx.fillStyle=armor?'#78878a':'#b87858';ctx.beginPath();ctx.arc(0,-67,10,0,Math.PI*2);ctx.fill();
      if(armor){ctx.fillStyle='#839491';ctx.beginPath();ctx.moveTo(-11,-67);ctx.lineTo(-11,-80);ctx.lineTo(0,-88);ctx.lineTo(11,-80);ctx.lineTo(9,-66);ctx.fill();ctx.fillStyle='#313f43';ctx.fillRect(-9,-71,18,4);ctx.fillStyle='#f0c779';ctx.fillRect(-5,-70,3,2);}
      else{ctx.fillStyle='#51453c';ctx.fillRect(-11,-77,22,5);ctx.fillStyle='#bd9b69';ctx.fillRect(-6,-73,12,3);ctx.fillStyle='#e7bd79';ctx.fillRect(-5,-68,2,2);}
      ctx.strokeStyle=armor?'#b7c2ba':'#9e6b4a';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(8,-49);ctx.lineTo(14,-82);ctx.stroke();
      ctx.strokeStyle='#b5a77c';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(14,-82);ctx.lineTo(14,-100);ctx.stroke();
    }
    ctx.restore();
    // health bar, only when injured
    if(e.hp<e.maxHp){const bw=e.type==='giant'?48:32, yy=y-(e.type==='giant'?154:103)*s;ctx.fillStyle='#152025c9';ctx.fillRect(x-bw/2,yy,bw,4);ctx.fillStyle='#cf8066';ctx.fillRect(x-bw/2,yy,bw*clamp(e.hp/e.maxHp,0,1),4);}
  }
  function drawMiniBody(x,y,color,helmet=false){
    ctx.fillStyle=color;ctx.fillRect(x-8,y-10,17,23);ctx.fillStyle='#ad765b';ctx.beginPath();ctx.arc(x,y-21,8,0,Math.PI*2);ctx.fill();
    if(helmet){ctx.fillStyle='#9d8d6d';ctx.fillRect(x-9,y-29,18,4);ctx.fillStyle='#5c5550';ctx.fillRect(x-8,y-25,16,4);}
    ctx.fillStyle='#463f39';ctx.fillRect(x-7,y+12,6,13);ctx.fillRect(x+2,y+12,6,13);
  }
  function drawAlly(a) {
    const t=UNIT_TYPES[a.type], bob=Math.sin(a.anim)*1.2, x=a.x,y=ground;
    ctx.save();ctx.translate(x,y+bob);
    ctx.fillStyle='#192327';ctx.fillRect(-9,-7,9,7);ctx.fillRect(3,-7,9,7);
    if(a.type==='ranger'){
      polygon([[-10,-49],[9,-48],[13,-8],[-12,-8]],'#576e59');
      ctx.fillStyle='#b38567';ctx.beginPath();ctx.arc(0,-61,9,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#3b493e';ctx.beginPath();ctx.arc(0,-64,10,Math.PI,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#c39e67';ctx.lineWidth=2;ctx.beginPath();ctx.arc(14,-44,17,-1.1,1.1);ctx.stroke();
    }else{
      ctx.fillStyle=a.type==='knight'?'#72858a':'#8c7860';ctx.fillRect(-12,-51,24,34);
      ctx.fillStyle=a.type==='knight'?'#9ba9a8':'#b48161';ctx.beginPath();ctx.arc(0,-61,10,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=a.type==='knight'?'#9caaa8':'#978467';ctx.beginPath();ctx.moveTo(-11,-60);ctx.lineTo(-10,-74);ctx.lineTo(0,-82);ctx.lineTo(11,-74);ctx.lineTo(10,-60);ctx.fill();
      ctx.fillStyle='#354145';ctx.fillRect(-9,-65,18,5);ctx.fillStyle='#e1c77d';ctx.fillRect(-4,-64,3,2);
      ctx.fillStyle='#756143';ctx.fillRect(-12,-17,10,11);ctx.fillRect(3,-17,10,11);
      ctx.strokeStyle='#b8aa89';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(8,-46);ctx.lineTo(18,-77);ctx.stroke();
    }
    ctx.restore();
    if(a.hp<a.maxHp){ctx.fillStyle='#17221e';ctx.fillRect(x-13,ground-87,26,3);ctx.fillStyle='#a6c28d';ctx.fillRect(x-13,ground-87,26*clamp(a.hp/a.maxHp,0,1),3);}
  }
  function drawArrows(){
    for(const a of arrows){ctx.save();ctx.translate(a.x,a.y);ctx.rotate(a.angle);ctx.strokeStyle=a.color||'#493a2d';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-13,0);ctx.lineTo(12,0);ctx.stroke();ctx.fillStyle=a.color||'#c7b58c';polygon([[12,0],[6,-3],[6,3]],ctx.fillStyle);ctx.strokeStyle=a.color||'#ded2ad';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-11,-3);ctx.lineTo(-7,0);ctx.lineTo(-11,3);ctx.stroke();ctx.restore();}
  }
  function drawParticles(){for(const p of particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;}
  function drawFloating(){ctx.textAlign='center';ctx.font='800 14px "Barlow Condensed",sans-serif';for(const f of floating){ctx.globalAlpha=clamp(f.life,0,1);ctx.fillStyle='#171d1e';ctx.fillText(f.text,f.x+1,f.y+1);ctx.fillStyle=f.color;ctx.fillText(f.text,f.x,f.y);}ctx.globalAlpha=1;}
  function drawAim(){
    const h=hero(), p=pointer.p;let dx=h.x-p.x,dy=h.y-p.y,len=Math.hypot(dx,dy);if(len<1)return;
    const power=clamp(len,35,180), ux=dx/len,uy=dy/len,angle=Math.atan2(uy,ux);
    ctx.save();ctx.setLineDash([4,7]);ctx.strokeStyle='#f0d59b9a';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(h.x+ux*27,h.y+uy*27);
    const v=330+power*2.45;for(let t=.08;t<.9;t+=.08)ctx.lineTo(h.x+ux*v*t,h.y+uy*v*t+122*t*t);
    ctx.stroke();ctx.setLineDash([]);
    ctx.strokeStyle='#e8c879';ctx.lineWidth=1;ctx.beginPath();ctx.arc(h.x,h.y,31,-angle-.43,-angle+.43);ctx.stroke();
    ctx.fillStyle='#f6d893';ctx.beginPath();ctx.arc(p.x,p.y,4,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.translate(h.x+Math.cos(angle)*24,h.y+Math.sin(angle)*24);ctx.rotate(angle);ctx.strokeStyle='#eed9a8';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-15,0);ctx.lineTo(11,0);ctx.stroke();ctx.fillStyle='#d3b37b';polygon([[11,0],[5,-3],[5,3]],ctx.fillStyle);ctx.restore();
    ctx.restore();
  }
  function frame(now) {
    const dt=Math.min(.035,(now-lastTime)/1000||0);lastTime=now;
    update(dt);draw();requestAnimationFrame(frame);
  }
  startWave(); requestAnimationFrame(frame);
})();
