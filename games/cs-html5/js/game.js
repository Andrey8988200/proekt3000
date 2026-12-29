/* Strike Yard: маленький командный шутер от первого лица для браузера.
 * Three.js (MIT) + свои правила. Звуки: CC0 (mascari4615/cc0-game-sfx). Текстуры: сгенерированы для проекта.
 * Управление: WASD, мышь, ЛКМ огонь, ПКМ прицел, R перезарядка, Пробел прыжок, Esc пауза.
 */
(function () {
  'use strict';

  var R = Math.random;
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  // ---------- настройки ----------
  var CFG = {
    walk: 5.6, aim: 3.2, gravity: 22, jump: 7.6,
    playerR: 0.35, playerH: 1.75, eye: 1.6,
    magSize: 30, fireDelay: 0.09, reloadTime: 1.8, damage: 34, headMult: 2.5,
    botCount: 6, botHP: 100, botRespawn: 4, playerRespawn: 3,
    matchTime: 300, killsToWin: 20, sens: 0.0022
  };

  // ---------- звук ----------
  var SFX_FILES = {
    fire: 'assets/sounds/fire.wav', reload: 'assets/sounds/reload.wav', hit: 'assets/sounds/hit.wav',
    kill: 'assets/sounds/kill.wav', hurt: 'assets/sounds/hurt.wav', start: 'assets/sounds/round-start.wav',
    death: 'assets/sounds/death.wav', click: 'assets/sounds/click.wav', jump: 'assets/sounds/jump.wav'
  };
  var sfxCache = {};
  Object.keys(SFX_FILES).forEach(function (k) {
    var a = new Audio(SFX_FILES[k]);
    a.preload = 'auto';
    sfxCache[k] = a;
  });
  function sfx(name, vol) {
    var base = sfxCache[name];
    if (!base) return;
    var a = base.cloneNode();
    a.volume = vol == null ? 0.8 : vol;
    var p = a.play();
    if (p && p.catch) p.catch(function () {});
  }

  // ---------- рендер и сцена ----------
  var renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.getElementById('game').appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bb0c0);
  scene.fog = new THREE.Fog(0x9bb0c0, 45, 120);

  var camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.05, 200);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x5a5040, 1.15));
  var sun = new THREE.DirectionalLight(0xfff4e0, 1.5);
  sun.position.set(20, 40, 12);
  scene.add(sun);

  // ---------- текстуры и материалы ----------
  var loader = new THREE.TextureLoader();
  function tex(src, rx, ry) {
    var t = loader.load(src);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  var matFloor = new THREE.MeshLambertMaterial({ map: tex(TEXTURES.floor, 14, 14) });
  var matWall = new THREE.MeshLambertMaterial({ map: tex(TEXTURES.wall, 1, 1) });
  var matCrate = new THREE.MeshLambertMaterial({ map: tex(TEXTURES.crate, 1, 1) });

  // ---------- карта ----------
  var colliders = [];   // {min:[x,y,z], max:[x,y,z]}
  var mapGroup = new THREE.Group();
  scene.add(mapGroup);

  function addBlock(cx, cz, w, d, h, mat) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(cx, h / 2, cz);
    mapGroup.add(m);
    colliders.push({ min: [cx - w / 2, 0, cz - d / 2], max: [cx + w / 2, h, cz + d / 2] });
  }

  var floor = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), matFloor);
  floor.rotation.x = -Math.PI / 2;
  mapGroup.add(floor);

  // внешние стены 60 x 60
  addBlock(0, -30.5, 62, 1, 5, matWall);
  addBlock(0, 30.5, 62, 1, 5, matWall);
  addBlock(-30.5, 0, 1, 60, 5, matWall);
  addBlock(30.5, 0, 1, 60, 5, matWall);

  // центральный бункер из ящиков
  addBlock(0, 0, 4, 4, 2.2, matCrate);
  addBlock(-2, -2, 1.6, 1.6, 1.1, matCrate);
  addBlock(2.2, 2.4, 1.6, 1.6, 1.1, matCrate);

  // ящики по углам и на линиях
  addBlock(-9, -7, 3, 3, 2.2, matCrate);
  addBlock(-9, -11, 2, 2, 1.2, matCrate);
  addBlock(9, 7, 3, 3, 2.2, matCrate);
  addBlock(10, 11, 2, 2, 1.2, matCrate);
  addBlock(-14, 13, 4, 2, 1.6, matCrate);
  addBlock(14, -13, 4, 2, 1.6, matCrate);
  addBlock(-22, -20, 2.5, 2.5, 2.2, matCrate);
  addBlock(22, 20, 2.5, 2.5, 2.2, matCrate);
  addBlock(20, -18, 3, 1.5, 1.1, matCrate);
  addBlock(-20, 18, 3, 1.5, 1.1, matCrate);

  // стены-укрытия
  addBlock(-17, 0, 1, 14, 2.6, matWall);
  addBlock(17, 0, 1, 14, 2.6, matWall);
  addBlock(0, -18, 16, 1, 2.6, matWall);
  addBlock(0, 18, 16, 1, 2.6, matWall);
  addBlock(-6, 8, 8, 1, 2.2, matWall);
  addBlock(6, -8, 8, 1, 2.2, matWall);

  function overlapsAny(x, y, z, r, h) {
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (x + r > c.min[0] && x - r < c.max[0] && y + h > c.min[1] && y < c.max[1] &&
          z + r > c.min[2] && z - r < c.max[2]) return c;
    }
    return null;
  }

  // свободная точка на карте (подальше от игрока, если задано)
  function freePos(minFromPlayer) {
    for (var i = 0; i < 300; i++) {
      var x = (R() * 2 - 1) * 26, z = (R() * 2 - 1) * 26;
      if (overlapsAny(x, 0, z, 0.6, 1.9)) continue;
      if (minFromPlayer && Math.hypot(x - player.x, z - player.z) < minFromPlayer) continue;
      return { x: x, z: z };
    }
    return { x: 0, z: 0 };
  }

  // движение тела с гравитацией и столкновениями (оси раздельно)
  function moveBody(b, dt, r, h, gravity) {
    b.onGround = false;
    b.x += b.vx * dt;
    if (overlapsAny(b.x, b.y, b.z, r, h)) { b.x -= b.vx * dt; b.vx = 0; }
    b.z += b.vz * dt;
    if (overlapsAny(b.x, b.y, b.z, r, h)) { b.z -= b.vz * dt; b.vz = 0; }
    b.vy -= gravity * dt;
    var ny = b.y + b.vy * dt;
    if (ny <= 0) {
      b.y = 0; b.vy = 0; b.onGround = true;
    } else {
      b.y = ny;
      var c = overlapsAny(b.x, b.y, b.z, r, h);
      if (c) {
        if (b.vy <= 0) { b.y = c.max[1]; b.onGround = true; }
        else { b.y = c.min[1] - h; }
        b.vy = 0;
      }
    }
  }

  // ---------- лучи ----------
  function rayBox(o, d, min, max) {
    var t0 = 0, t1 = Infinity;
    for (var i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) {
        if (o[i] < min[i] || o[i] > max[i]) return -1;
        continue;
      }
      var ta = (min[i] - o[i]) / d[i], tb = (max[i] - o[i]) / d[i];
      if (ta > tb) { var tmp = ta; ta = tb; tb = tmp; }
      t0 = Math.max(t0, ta);
      t1 = Math.min(t1, tb);
      if (t0 > t1) return -1;
    }
    return t0;
  }

  // ближайшее попадание в стены (без ботов)
  function castWorld(o, d, maxT) {
    var best = Infinity;
    for (var i = 0; i < colliders.length; i++) {
      var t = rayBox(o, d, colliders[i].min, colliders[i].max);
      if (t >= 0 && t < best && t <= maxT) best = t;
    }
    return best;
  }

  // ---------- игрок ----------
  var player = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: false,
    yaw: 0, pitch: 0, hp: 100, dead: false, respawn: 0
  };
  var stats = { kills: 0, deaths: 0 };
  var state = 'menu';           // menu | play | pause | end
  var timeLeft = CFG.matchTime;
  var ammo = CFG.magSize, reloadT = 0, fireCd = 0, kick = 0, mouseDown = false, aiming = false;
  var flashT = 0, hitT = 0, dmgT = 0, tracers = [];
  var fov = 78;

  // ---------- оружие (в камере) ----------
  var gun = new THREE.Group();
  function gunPart(w, h, d, c, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c }));
    m.position.set(x, y, z);
    gun.add(m);
    return m;
  }
  gunPart(0.09, 0.12, 0.42, 0x2b2f25, 0, 0, 0);
  gunPart(0.045, 0.05, 0.3, 0x17191a, 0, 0.02, -0.34);
  gunPart(0.07, 0.2, 0.08, 0x1c1c1c, 0, -0.15, 0.08).rotation.x = 0.2;
  gunPart(0.07, 0.14, 0.1, 0x3a2f22, 0, -0.12, 0.2);
  gunPart(0.035, 0.035, 0.22, 0x222222, 0, 0.1, -0.05);
  var muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, -0.52);
  gun.add(muzzle);
  var flash = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd36a }));
  flash.position.copy(muzzle.position);
  flash.visible = false;
  gun.add(flash);
  var gunRest = new THREE.Vector3(0.25, -0.22, -0.45);
  var gunAim = new THREE.Vector3(0.0, -0.17, -0.34);
  gun.position.copy(gunRest);
  camera.add(gun);

  // ---------- боты ----------
  var bots = [];
  function makeBotMesh() {
    var g = new THREE.Group();
    var body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.75, 0.5),
      new THREE.MeshLambertMaterial({ color: 0x8a3b2e }));
    body.position.y = 0.875;
    g.add(body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshLambertMaterial({ color: 0xd9a77d }));
    head.position.y = 1.9;
    g.add(head);
    var vest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.7, 0.54),
      new THREE.MeshLambertMaterial({ color: 0x3e4a2e }));
    vest.position.y = 1.15;
    g.add(vest);
    scene.add(g);
    return g;
  }

  function spawnBot(b) {
    var p = freePos(12);
    b.x = p.x; b.y = 0; b.z = p.z;
    b.vx = 0; b.vy = 0; b.vz = 0;
    b.hp = CFG.botHP; b.alive = true; b.shootCd = 1 + R();
    b.wpX = p.x; b.wpZ = p.z; b.wpTimer = 0; b.face = 0; b.strafe = R() < 0.5 ? 1 : -1; b.strafeT = 0;
    b.mesh.visible = true;
  }

  function makeBots() {
    bots.forEach(function (b) { scene.remove(b.mesh); });
    bots = [];
    for (var i = 0; i < CFG.botCount; i++) {
      var b = { mesh: makeBotMesh(), id: i + 1 };
      bots.push(b);
      spawnBot(b);
    }
  }

  // ---------- выстрелы ----------
  function aimDir(spread) {
    var cp = Math.cos(player.pitch);
    var dx = -Math.sin(player.yaw) * cp, dy = Math.sin(player.pitch), dz = -Math.cos(player.yaw) * cp;
    if (spread) {
      dx += (R() * 2 - 1) * spread; dy += (R() * 2 - 1) * spread; dz += (R() * 2 - 1) * spread;
    }
    var l = Math.hypot(dx, dy, dz);
    return [dx / l, dy / l, dz / l];
  }

  // ближайшая цель: стена или живой бот
  function castAll(o, d, maxT) {
    var best = { t: castWorld(o, d, maxT), bot: null, head: false };
    bots.forEach(function (b) {
      if (!b.alive) return;
      var min = [b.x - 0.3, 0, b.z - 0.25], max = [b.x + 0.3, 2.1, b.z + 0.25];
      var t = rayBox(o, d, min, max);
      if (t >= 0 && t < best.t && t <= maxT) {
        best = { t: t, bot: b, head: (o[1] + d[1] * t) > 1.75 };
      }
    });
    return best;
  }

  function addTracer(a, b) {
    var g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2])]);
    var line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.85 }));
    scene.add(line);
    tracers.push({ line: line, t: 0.06 });
  }

  function reload() {
    if (reloadT > 0 || ammo === CFG.magSize) return;
    reloadT = CFG.reloadTime;
    sfx('reload', 0.7);
  }

  function shoot() {
    if (state !== 'play' || player.dead || reloadT > 0 || fireCd > 0) return;
    if (ammo <= 0) { reload(); return; }
    ammo--;
    fireCd = CFG.fireDelay;
    kick = 1;
    flashT = 0.04;
    flash.visible = true;
    sfx('fire', 0.6);

    var moving = Math.hypot(player.vx, player.vz) > 1;
    var spread = (aiming ? 0.002 : 0.01) + (moving ? 0.012 : 0);
    var o = [camera.position.x, camera.position.y, camera.position.z];
    var d = aimDir(spread);
    var hit = castAll(o, d, 300);
    var mp = new THREE.Vector3();
    muzzle.getWorldPosition(mp);
    var endT = hit.t === Infinity ? 80 : hit.t;
    addTracer([mp.x, mp.y, mp.z], [o[0] + d[0] * endT, o[1] + d[1] * endT, o[2] + d[2] * endT]);

    if (hit.bot) {
      var dmg = CFG.damage * (hit.head ? CFG.headMult : 1);
      hit.bot.hp -= dmg;
      hitT = 0.2;
      sfx('hit', 0.6);
      if (hit.bot.hp <= 0) killBot(hit.bot, 'Ты');
    }
  }

  // ---------- смерть, фраги, лента ----------
  function feed(text) {
    var f = document.getElementById('feed');
    var div = document.createElement('div');
    div.textContent = text;
    f.insertBefore(div, f.firstChild);
    while (f.children.length > 5) f.removeChild(f.lastChild);
    setTimeout(function () { if (div.parentNode) div.parentNode.removeChild(div); }, 5000);
  }

  function killBot(b, by) {
    b.alive = false;
    b.mesh.visible = false;
    b.respawnT = CFG.botRespawn;
    if (by === 'Ты') { stats.kills++; sfx('kill', 0.8); }
    feed(by + ' → бот ' + b.id);
    if (stats.kills >= CFG.killsToWin && state === 'play') endMatch('Победа! ' + stats.kills + ' фрагов');
  }

  function damagePlayer(n, from) {
    if (player.dead || state !== 'play') return;
    player.hp -= n;
    dmgT = 0.35;
    sfx('hurt', 0.6);
    if (player.hp <= 0) {
      player.hp = 0;
      player.dead = true;
      player.respawn = CFG.playerRespawn;
      stats.deaths++;
      sfx('death', 0.8);
      feed('бот ' + from + ' → Ты');
    }
  }

  function respawnPlayer() {
    var p = freePos(14);
    player.x = p.x; player.y = 0; player.z = p.z;
    player.vx = player.vy = player.vz = 0;
    player.hp = 100; player.dead = false;
    ammo = CFG.magSize; reloadT = 0;
  }

  // ---------- ИИ ботов ----------
  function botSeesPlayer(b) {
    if (player.dead) return false;
    var eye = [b.x, 1.7, b.z];
    var tx = player.x, ty = CFG.eye - 0.2, tz = player.z;
    var dx = tx - eye[0], dy = ty - eye[1], dz = tz - eye[2];
    var dist = Math.hypot(dx, dy, dz);
    if (dist > 45) return false;
    var d = [dx / dist, dy / dist, dz / dist];
    return castWorld(eye, d, dist) >= dist;
  }

  function updateBot(b, dt) {
    if (!b.alive) {
      b.respawnT -= dt;
      if (b.respawnT <= 0) spawnBot(b);
      return;
    }
    var dx = player.x - b.x, dz = player.z - b.z;
    var dist = Math.hypot(dx, dz);
    var sees = botSeesPlayer(b);
    var mx = 0, mz = 0, speed = 2.6;

    if (sees) {
      b.face = Math.atan2(dx, dz);
      b.shootCd -= dt;
      if (b.shootCd <= 0) {
        b.shootCd = 0.7 + R() * 0.6;
        sfx('fire', 0.25);
        var acc = clamp(0.75 - dist / 70, 0.2, 0.75);
        if (R() < acc) damagePlayer(dist < 15 ? 14 : 10, b.id);
      }
      b.strafeT -= dt;
      if (b.strafeT <= 0) { b.strafe = -b.strafe; b.strafeT = 1.2 + R() * 1.2; }
      if (dist > 11) { mx = dx / dist * speed; mz = dz / dist * speed; }
      else if (dist < 6) { mx = -dx / dist * speed * 0.7; mz = -dz / dist * speed * 0.7; }
      else { mx = -dz / dist * speed * 0.6 * b.strafe; mz = dx / dist * speed * 0.6 * b.strafe; }
    } else {
      b.wpTimer -= dt;
      var wd = Math.hypot(b.wpX - b.x, b.wpZ - b.z);
      if (b.wpTimer <= 0 || wd < 0.8) {
        var p = freePos(0);
        b.wpX = p.x; b.wpZ = p.z; b.wpTimer = 4 + R() * 4;
      }
      wd = Math.hypot(b.wpX - b.x, b.wpZ - b.z);
      if (wd > 0.01) {
        mx = (b.wpX - b.x) / wd * 2.4;
        mz = (b.wpZ - b.z) / wd * 2.4;
        b.face = Math.atan2(mx, mz);
      }
    }
    b.vx = mx; b.vz = mz;
    moveBody(b, dt, 0.3, 1.9, CFG.gravity);
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.rotation.y = b.face;
  }

  // ---------- игровой цикл ----------
  var keys = {};
  function update(dt) {
    timeLeft -= dt;
    if (timeLeft <= 0) { timeLeft = 0; endMatch('Время вышло: ' + stats.kills + ' : ' + stats.deaths); return; }

    fireCd = Math.max(0, fireCd - dt);
    kick = Math.max(0, kick - dt * 6);
    hitT = Math.max(0, hitT - dt);
    dmgT = Math.max(0, dmgT - dt);
    flashT = Math.max(0, flashT - dt);
    if (flashT === 0) flash.visible = false;

    tracers = tracers.filter(function (t) {
      t.t -= dt;
      if (t.t <= 0) { scene.remove(t.line); t.line.geometry.dispose(); return false; }
      return true;
    });

    if (reloadT > 0) {
      reloadT -= dt;
      if (reloadT <= 0) { reloadT = 0; ammo = CFG.magSize; }
    }

    if (player.dead) {
      player.respawn -= dt;
      if (player.respawn <= 0) respawnPlayer();
    } else {
      var fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
      var st = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
      var fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      var rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
      var wx = fx * fw + rx * st, wz = fz * fw + rz * st;
      var wl = Math.hypot(wx, wz);
      var sp = aiming ? CFG.aim : CFG.walk;
      if (wl > 0) { wx = wx / wl * sp; wz = wz / wl * sp; }
      player.vx = wx; player.vz = wz;
      if (keys.Space && player.onGround) {
        player.vy = CFG.jump;
        sfx('jump', 0.3);
      }
      moveBody(player, dt, CFG.playerR, CFG.playerH, CFG.gravity);
    }

    if (mouseDown) shoot();   // автоогонь: частоту ограничивает fireCd

    bots.forEach(function (b) { updateBot(b, dt); });

    // камера
    camera.position.set(player.x, player.y + CFG.eye, player.z);
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
    var targetFov = aiming ? 55 : 78;
    fov += (targetFov - fov) * Math.min(1, dt * 12);
    camera.fov = fov;
    camera.updateProjectionMatrix();

    // оружие: ADS, отдача, перезарядка
    var target = aiming ? gunAim : gunRest;
    gun.position.lerp(target, Math.min(1, dt * 14));
    gun.position.z += kick * 0.03;
    gun.rotation.x = kick * 0.08;
    if (reloadT > 0) gun.rotation.x += Math.sin((CFG.reloadTime - reloadT) * Math.PI / CFG.reloadTime) * 0.4;

    // HUD
    document.getElementById('hp').textContent = 'HP ' + Math.max(0, Math.round(player.hp));
    document.getElementById('ammo').textContent = (reloadT > 0 ? 'перезарядка' : ammo + ' / ' + CFG.magSize);
    document.getElementById('kills').textContent = 'Фраги: ' + stats.kills + '   Смерти: ' + stats.deaths;
    document.getElementById('timer').textContent = fmtTime(timeLeft);
    document.getElementById('hit').style.opacity = hitT > 0 ? '1' : '0';
    document.getElementById('dmg').style.opacity = dmgT > 0 ? String(Math.min(0.6, dmgT * 2)) : '0';
    var rs = document.getElementById('respawn');
    rs.textContent = player.dead ? 'Возрождение через ' + Math.ceil(player.respawn) : '';
  }

  function fmtTime(t) {
    var s = Math.ceil(t), m = Math.floor(s / 60);
    return m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }

  // ---------- состояния меню ----------
  var menu = document.getElementById('menu');
  var menuTitle = document.getElementById('menu-title');
  var menuText = document.getElementById('menu-text');
  var menuBtn = document.getElementById('menu-btn');

  function showMenu(title, text, btn) {
    menuTitle.textContent = title;
    menuText.innerHTML = text;
    menuBtn.textContent = btn;
    menu.style.display = 'flex';
  }

  function resetMatch() {
    stats.kills = 0; stats.deaths = 0;
    timeLeft = CFG.matchTime;
    ammo = CFG.magSize; reloadT = 0; fireCd = 0;
    respawnPlayer();
    makeBots();
    feed('Раунд начат');
    sfx('start', 0.7);
  }

  function startPlay() {
    if (state === 'end' || state === 'menu') resetMatch();
    state = 'play';
    menu.style.display = 'none';
    renderer.domElement.requestPointerLock();
  }

  function endMatch(text) {
    state = 'end';
    mouseDown = false;
    if (document.pointerLockElement) document.exitPointerLock();
    showMenu('Конец матча', text + '<br><br>Нажми, чтобы сыграть ещё раз', 'Играть снова');
  }

  document.addEventListener('pointerlockchange', function () {
    if (!document.pointerLockElement && state === 'play') {
      state = 'pause';
      mouseDown = false;
      showMenu('Пауза', 'Нажми, чтобы продолжить', 'Продолжить');
    }
  });

  menuBtn.addEventListener('click', function () {
    sfx('click', 0.6);
    if (state === 'pause') {
      state = 'play';
      menu.style.display = 'none';
      renderer.domElement.requestPointerLock();
    } else {
      startPlay();
    }
  });

  // ---------- ввод ----------
  document.addEventListener('mousemove', function (e) {
    if (state !== 'play' || !document.pointerLockElement) return;
    player.yaw -= e.movementX * CFG.sens;
    player.pitch = clamp(player.pitch - e.movementY * CFG.sens, -1.5, 1.5);
  });
  renderer.domElement.addEventListener('mousedown', function (e) {
    if (state !== 'play') return;
    if (e.button === 0) { mouseDown = true; shoot(); }
    if (e.button === 2) aiming = true;
  });
  window.addEventListener('mouseup', function (e) {
    if (e.button === 0) mouseDown = false;
    if (e.button === 2) aiming = false;
  });
  window.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'KeyR' && state === 'play') reload();
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', function () { keys = {}; mouseDown = false; });

  window.addEventListener('resize', function () {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  // ---------- старт ----------
  var p0 = freePos(0);
  player.x = p0.x; player.z = p0.z;
  makeBots();

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state === 'play') update(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  showMenu('Strike Yard', 'Командный шутер от первого лица в браузере.<br>' +
    'WASD — ходьба · мышь — прицел · ЛКМ — огонь · ПКМ — прицел · R — перезарядка · Пробел — прыжок · Esc — пауза<br>' +
    'Цель: 20 фрагов или больше фрагов за 5 минут. Бои с ботами.', 'Играть');
})();
