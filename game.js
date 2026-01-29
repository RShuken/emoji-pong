(() => {
  /**
   * Emoji Pong
   * - Canvas-based pong with emojis drawn via fillText.
   * - Keyboard + pointer controls.
   * - Simple AI opponent.
   * - Local-only. No network.
   */

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const scoreLeftEl = document.getElementById('scoreLeft');
  const scoreRightEl = document.getElementById('scoreRight');
  const statusEl = document.getElementById('status');

  const ballEmojiSel = document.getElementById('ballEmoji');
  const paddleEmojiSel = document.getElementById('paddleEmoji');
  const difficultySel = document.getElementById('difficulty');
  const soundToggle = document.getElementById('sound');

  // --- Audio (tiny bleeps via WebAudio)
  let audioCtx = null;
  function beep(freq = 440, durationMs = 40, type = 'square', gain = 0.04) {
    if (!soundToggle.checked) return;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();

    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(now);
    o.stop(now + durationMs / 1000);
  }

  // --- Game constants
  const W = canvas.width;
  const H = canvas.height;

  const centerLineDash = [10, 14];

  const paddle = {
    w: 18,
    h: 110,
    speed: 520, // px/sec
    inset: 30,
  };

  const ball = {
    r: 14,
    baseSpeed: 520, // px/sec
    maxSpeed: 980,
    accelOnHit: 1.04,
  };

  // --- State
  let leftScore = 0;
  let rightScore = 0;

  let running = false; // playing vs paused
  let awaitingServe = true;

  const keys = new Set();

  const state = {
    paddleEmoji: paddleEmojiSel.value,
    ballEmoji: ballEmojiSel.value,
    difficulty: difficultySel.value,
  };

  const left = {
    x: paddle.inset,
    y: H / 2,
    vy: 0,
  };

  const right = {
    x: W - paddle.inset,
    y: H / 2,
    vy: 0,
  };

  const b = {
    x: W / 2,
    y: H / 2,
    vx: 0,
    vy: 0,
    speed: ball.baseSpeed,
    lastHitBy: null,
  };

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function resetBall(servingToRight = true) {
    b.x = W / 2;
    b.y = H / 2;
    b.speed = ball.baseSpeed;

    // Random-ish angle, avoid too vertical.
    const angle = (Math.random() * 0.9 - 0.45) * Math.PI; // about -81°..81°
    const dir = servingToRight ? 1 : -1;

    b.vx = Math.cos(angle) * b.speed * dir;
    b.vy = Math.sin(angle) * b.speed;
    b.lastHitBy = null;

    awaitingServe = false;
    running = true;
    setStatus('Playing');

    beep(660, 55, 'square', 0.05);
  }

  function resetMatch() {
    leftScore = 0;
    rightScore = 0;
    scoreLeftEl.textContent = String(leftScore);
    scoreRightEl.textContent = String(rightScore);

    left.y = H / 2;
    right.y = H / 2;

    b.x = W / 2;
    b.y = H / 2;
    b.vx = 0;
    b.vy = 0;
    b.speed = ball.baseSpeed;

    running = false;
    awaitingServe = true;
    setStatus('Press Space to serve');
  }

  function getDifficultyParams() {
    // AI responsiveness + max speed
    switch (state.difficulty) {
      case 'easy':
        return { aiSpeed: 360, aiError: 28, maxBall: 820 };
      case 'hard':
        return { aiSpeed: 760, aiError: 6, maxBall: 1100 };
      default:
        return { aiSpeed: 540, aiError: 14, maxBall: 980 };
    }
  }

  function rectForPaddle(p) {
    return {
      left: p.x - paddle.w / 2,
      right: p.x + paddle.w / 2,
      top: p.y - paddle.h / 2,
      bottom: p.y + paddle.h / 2,
    };
  }

  function collideBallWithPaddle(p, isLeft) {
    const r = rectForPaddle(p);

    // Quick reject
    if (b.y + ball.r < r.top || b.y - ball.r > r.bottom) return false;
    if (b.x + ball.r < r.left || b.x - ball.r > r.right) return false;

    // Resolve collision by pushing ball out and reflecting.
    // Compute hit position (-1..1)
    const hit = clamp((b.y - p.y) / (paddle.h / 2), -1, 1);

    // Bounce angle: -55°..55°
    const maxAngle = (55 * Math.PI) / 180;
    const angle = hit * maxAngle;

    // Increase speed a bit
    b.speed = Math.min(b.speed * ball.accelOnHit, getDifficultyParams().maxBall);

    const dir = isLeft ? 1 : -1;
    b.vx = Math.cos(angle) * b.speed * dir;
    b.vy = Math.sin(angle) * b.speed;

    // Nudge out
    b.x = isLeft ? (r.right + ball.r + 0.5) : (r.left - ball.r - 0.5);

    b.lastHitBy = isLeft ? 'left' : 'right';

    beep(isLeft ? 520 : 420, 35, 'square', 0.045);
    return true;
  }

  function scorePoint(leftScored) {
    if (leftScored) {
      leftScore++;
      scoreLeftEl.textContent = String(leftScore);
      setStatus('Point: You');
      beep(880, 80, 'sine', 0.06);
    } else {
      rightScore++;
      scoreRightEl.textContent = String(rightScore);
      setStatus('Point: Bot');
      beep(220, 120, 'sawtooth', 0.06);
    }

    running = false;
    awaitingServe = true;

    b.vx = 0;
    b.vy = 0;
    b.x = W / 2;
    b.y = H / 2;

    // Small win condition
    const winAt = 7;
    if (leftScore >= winAt || rightScore >= winAt) {
      setStatus(leftScore >= winAt ? 'You win! Press R to reset' : 'Bot wins. Press R to reset');
      beep(leftScore >= winAt ? 990 : 120, 180, 'triangle', 0.06);
      return;
    }

    setStatus('Press Space to serve');
  }

  // --- Input
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') {
      e.preventDefault();
      // Start audio on first gesture (Safari-ish)
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();

      if (awaitingServe) {
        // Serve towards the last scorer (so it alternates fairly)
        const serveToRight = Math.random() < 0.5;
        resetBall(serveToRight);
      } else {
        running = !running;
        setStatus(running ? 'Playing' : 'Paused (Space to resume)');
      }
      return;
    }

    if (e.key.toLowerCase() === 'r') {
      resetMatch();
      return;
    }

    keys.add(e.key);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.key);
  });

  // Pointer controls (mouse/touch): move left paddle
  function pointerYToCanvasY(clientY) {
    const rect = canvas.getBoundingClientRect();
    const y = ((clientY - rect.top) / rect.height) * H;
    return clamp(y, paddle.h / 2, H - paddle.h / 2);
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    left.y = pointerYToCanvasY(e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    left.y = pointerYToCanvasY(e.clientY);
  });

  // UI bindings
  function syncSettings() {
    state.ballEmoji = ballEmojiSel.value;
    state.paddleEmoji = paddleEmojiSel.value;
    state.difficulty = difficultySel.value;
  }
  ballEmojiSel.addEventListener('change', syncSettings);
  paddleEmojiSel.addEventListener('change', syncSettings);
  difficultySel.addEventListener('change', syncSettings);
  syncSettings();

  // --- Loop
  let lastTs = performance.now();

  function step(ts) {
    const dt = Math.min(0.033, (ts - lastTs) / 1000); // cap dt to avoid huge jumps
    lastTs = ts;

    update(dt);
    render();

    requestAnimationFrame(step);
  }

  function update(dt) {
    // left paddle via keys
    let dir = 0;
    if (keys.has('w') || keys.has('W') || keys.has('ArrowUp')) dir -= 1;
    if (keys.has('s') || keys.has('S') || keys.has('ArrowDown')) dir += 1;

    if (dir !== 0) {
      left.y = clamp(left.y + dir * paddle.speed * dt, paddle.h / 2, H - paddle.h / 2);
    }

    // AI paddle
    const { aiSpeed, aiError } = getDifficultyParams();

    // Predict target y (simple): follow ball when it's moving toward AI; otherwise drift to center
    let targetY = H / 2;
    if (b.vx > 0) {
      targetY = b.y + (Math.sin(performance.now() / 400) * aiError);
    }

    const dy = targetY - right.y;
    const move = clamp(dy, -aiSpeed * dt, aiSpeed * dt);
    right.y = clamp(right.y + move, paddle.h / 2, H - paddle.h / 2);

    if (!running) return;

    // Move ball
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // Wall collisions
    if (b.y - ball.r <= 0) {
      b.y = ball.r;
      b.vy *= -1;
      beep(320, 25, 'square', 0.03);
    } else if (b.y + ball.r >= H) {
      b.y = H - ball.r;
      b.vy *= -1;
      beep(320, 25, 'square', 0.03);
    }

    // Paddle collisions
    collideBallWithPaddle(left, true);
    collideBallWithPaddle(right, false);

    // Score
    if (b.x + ball.r < 0) {
      scorePoint(false);
    } else if (b.x - ball.r > W) {
      scorePoint(true);
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Background stars (cheap)
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 90; i++) {
      const x = (i * 97) % W;
      const y = (i * 53) % H;
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.restore();

    // Center dashed line
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.setLineDash(centerLineDash);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W / 2, 18);
    ctx.lineTo(W / 2, H - 18);
    ctx.stroke();
    ctx.restore();

    // Paddles (shadow rectangle + emoji)
    drawPaddle(left);
    drawPaddle(right);

    // Ball
    drawBall();

    // Overlay prompt when paused
    if (!running && awaitingServe) {
      drawOverlay('Press Space to serve');
    } else if (!running && !awaitingServe) {
      drawOverlay('Paused');
    }
  }

  function drawPaddle(p) {
    const r = rectForPaddle(p);

    // glow
    ctx.save();
    ctx.fillStyle = 'rgba(122,162,255,0.10)';
    ctx.fillRect(r.left - 6, r.top - 6, paddle.w + 12, paddle.h + 12);
    ctx.restore();

    // body
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(r.left, r.top, paddle.w, paddle.h);
    ctx.restore();

    // emoji stacked vertically
    const emoji = state.paddleEmoji;
    const lines = 4;
    const fontSize = 28;
    ctx.save();
    ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < lines; i++) {
      const y = r.top + ((i + 0.5) / lines) * paddle.h;
      ctx.fillText(emoji, p.x, y);
    }

    ctx.restore();
  }

  function drawBall() {
    // trail
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = 'rgba(122,162,255,0.65)';
    ctx.beginPath();
    ctx.arc(b.x - b.vx * 0.02, b.y - b.vy * 0.02, ball.r + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // emoji
    const fontSize = 34;
    ctx.save();
    ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.ballEmoji, b.x, b.y + 1);
    ctx.restore();
  }

  function drawOverlay(text) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `700 44px system-ui, -apple-system, Segoe UI, Roboto`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, W / 2, H / 2);

    ctx.restore();
  }

  // Start
  resetMatch();
  requestAnimationFrame(step);
})();
