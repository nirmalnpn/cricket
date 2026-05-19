const MAX_WICKETS = 5;
const GAME_TIME = 60;

let score = 0, wickets = 0, ballsFaced = 0, timeLeft = GAME_TIME;
let combo = 0, bestCombo = 0;
let totalHits = 0, totalMisses = 0;
let highScore = 0;
let gameActive = false, ballInFlight = false, canHit = false;
let timerInterval = null, cursorAnimId = null, ballTimeout = null;
let cursorPos = 0, cursorDir = 1, cursorSpeed = 2;
let ballHistory = [];
let deliveryDur = 700; // ms, speeds up over time
let isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
let soundEnabled = localStorage.getItem('cricketSoundEnabled') !== 'false';
let audioContext = null;

// Initialize Audio Context
function initAudio() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
}

// Stop audio on user interaction
document.addEventListener('click', initAudio);
document.addEventListener('touchstart', initAudio);

// Sound generation functions
function playBeep(frequency, duration, volume = 0.3, type = 'sine') {
  if (!soundEnabled || !audioContext) return;
  try {
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.connect(gain);
    gain.connect(audioContext.destination);
    
    osc.frequency.value = frequency;
    osc.type = type;
    gain.gain.setValueAtTime(volume, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);
    
    osc.start(audioContext.currentTime);
    osc.stop(audioContext.currentTime + duration);
  } catch (e) {}
}

function playSoundHit(quality) {
  if (!soundEnabled) return;
  initAudio();
  if (quality > 0.85) {
    // Six - high pitch
    playBeep(880, 0.3, 0.4);
    setTimeout(() => playBeep(1046, 0.2, 0.4), 100);
  } else if (quality > 0.65) {
    // Four - medium pitch
    playBeep(659, 0.25, 0.35);
    setTimeout(() => playBeep(784, 0.15, 0.35), 80);
  } else {
    // Single/double - low pitch
    playBeep(440, 0.2, 0.3);
  }
}

function playSoundWicket() {
  if (!soundEnabled) return;
  initAudio();
  playBeep(200, 0.4, 0.4, 'square');
  setTimeout(() => playBeep(150, 0.3, 0.4, 'square'), 200);
}

function playSoundMiss() {
  if (!soundEnabled) return;
  initAudio();
  playBeep(300, 0.15, 0.2);
  setTimeout(() => playBeep(250, 0.15, 0.2), 100);
}

function playSoundGameStart() {
  if (!soundEnabled) return;
  initAudio();
  playBeep(523, 0.15, 0.3);
  setTimeout(() => playBeep(659, 0.15, 0.3), 120);
  setTimeout(() => playBeep(784, 0.3, 0.3), 240);
}

function playSoundGameOver() {
  if (!soundEnabled) return;
  initAudio();
  playBeep(784, 0.2, 0.4);
  setTimeout(() => playBeep(659, 0.2, 0.4), 150);
  setTimeout(() => playBeep(523, 0.4, 0.4), 300);
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  localStorage.setItem('cricketSoundEnabled', soundEnabled);
  const btn = document.getElementById('soundToggle');
  if (btn) {
    btn.classList.toggle('muted', !soundEnabled);
    btn.title = soundEnabled ? 'Mute' : 'Unmute';
  }
}

function goHome() {
  showScreen('homeScreen');
  document.getElementById('hud').classList.remove('active');
  document.getElementById('pitchArea').classList.remove('active');
}

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function startGame() {
  score = 0; wickets = 0; ballsFaced = 0; timeLeft = GAME_TIME; combo = 0; bestCombo = 0;
  totalHits = 0; totalMisses = 0;
  ballHistory = []; canHit = false; ballInFlight = false;
  deliveryDur = 700;
  clearInterval(timerInterval);
  cancelAnimationFrame(cursorAnimId);
  clearTimeout(ballTimeout);

  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('hud').classList.add('active');
  document.getElementById('pitchArea').classList.add('active');

  playSoundGameStart();
  updateHUD();
  buildWickets();
  buildBallRow();
  setResult('', '');

  gameActive = true;
  timerInterval = setInterval(tickTimer, 1000);
  cursorAnimId = requestAnimationFrame(moveCursor);
  setTimeout(deliverBall, 600);
}

function tickTimer() {
  timeLeft--;
  updateHUD();
  if (timeLeft <= 10) {
    document.getElementById('timerVal').classList.add('urgent');
    if (timeLeft > 0 && timeLeft <= 10) playBeep(400, 0.1, 0.15);
  }
  if (timeLeft <= 0) { endGame('TIME UP!'); }
  // speed up as time runs out
  deliveryDur = Math.max(300, 700 - (GAME_TIME - timeLeft) * 5);
  cursorSpeed = 2 + (GAME_TIME - timeLeft) * 0.05;
}

function moveCursor() {
  if (!gameActive) return;
  cursorPos += cursorDir * cursorSpeed;
  if (cursorPos >= 100) { cursorPos = 100; cursorDir = -1; }
  if (cursorPos <= 0) { cursorPos = 0; cursorDir = 1; }
  document.getElementById('cursor').style.left = cursorPos + '%';
  cursorAnimId = requestAnimationFrame(moveCursor);
}

function updateHUD() {
  document.getElementById('scoreVal').textContent = score;
  document.getElementById('timerVal').textContent = timeLeft;
  document.getElementById('ballsVal').textContent = ballsFaced;
  const comboEl = document.getElementById('comboVal');
  if (comboEl) {
    comboEl.textContent = combo;
    if (combo > 1) comboEl.parentElement.classList.add('active');
    else comboEl.parentElement.classList.remove('active');
  }
}

function buildWickets() {
  const row = document.getElementById('wicketsRow');
  row.innerHTML = '';
  for (let i = 0; i < MAX_WICKETS; i++) {
    const d = document.createElement('div');
    d.className = 'wicket-dot ' + (i < (MAX_WICKETS - wickets) ? 'alive' : 'out');
    row.appendChild(d);
  }
}

function buildBallRow() {
  const row = document.getElementById('ballsRow');
  row.innerHTML = '';
  const last = ballHistory.slice(-6);
  last.forEach(b => {
    const d = document.createElement('div');
    d.className = 'ball-dot ' + b.type;
    d.textContent = b.label;
    row.appendChild(d);
  });
}

function setResult(text, color) {
  const el = document.getElementById('resultDisplay');
  el.classList.remove('show');
  el.style.color = color || '#fff';
  el.textContent = text;
  if (text) { setTimeout(() => el.classList.add('show'), 10); }
}

function deliverBall() {
  if (!gameActive) return;
  canHit = false;
  ballInFlight = true;
  setResult('', '');

  // Reset ball position
  const ball = document.getElementById('gameBall');
  const ball2 = document.getElementById('gameBall2');
  ball.setAttribute('cy', '95');
  ball2.setAttribute('cy', '95');

  // Randomize hit zone width & position
  const zoneW = Math.max(15, 35 - ballsFaced * 0.3);
  const zoneStart = 10 + Math.random() * (70 - zoneW);
  const hz = document.getElementById('hitZone');
  hz.style.left = zoneStart + '%';
  hz.style.width = zoneW + '%';
  hz.style.background = 'linear-gradient(90deg, #00ff0030, #00ff0080, #00ff0030)';
  hz.style.border = 'none';
  hz.style.boxShadow = '0 0 10px #00ff0060';

  // Animate ball
  const anim = document.getElementById('ballAnim');
  const anim2 = document.getElementById('ballAnim2');
  anim.setAttribute('dur', (deliveryDur / 1000) + 's');
  anim2.setAttribute('dur', (deliveryDur / 1000) + 's');
  anim.beginElement();
  anim2.beginElement();

  // Enable hitting after short delay (ball in play zone)
  setTimeout(() => { canHit = true; }, deliveryDur * 0.2);
  // Auto-result if not hit
  ballTimeout = setTimeout(() => {
    if (ballInFlight && gameActive) autoResult();
  }, deliveryDur + 200);
}

function onHit() {
  if (!gameActive || !canHit || !ballInFlight) return;
  clearTimeout(ballTimeout);
  ballInFlight = false;
  canHit = false;

  const hz = document.getElementById('hitZone');
  const hzLeft = parseFloat(hz.style.left);
  const hzRight = hzLeft + parseFloat(hz.style.width);
  const inZone = cursorPos >= hzLeft && cursorPos <= hzRight;

  // How well centered?
  const center = (hzLeft + hzRight) / 2;
  const dist = Math.abs(cursorPos - center);
  const zoneW = hzRight - hzLeft;
  const quality = 1 - (dist / (zoneW / 2));

  processShot(inZone, quality);
}

function autoResult() {
  ballInFlight = false;
  canHit = false;
  combo = 0;
  // Miss — could be dot or wicket
  const r = Math.random();
  if (r < 0.4) { recordBall('wicket', 'W'); addWicket(); }
  else { recordBall('dot', '0'); setResult('DOT BALL ⚫', '#aaa'); nextBall(); }
  updateHUD();
}

function processShot(inZone, quality) {
  if (!inZone) {
    // Edge / miss
    combo = 0;
    totalMisses++;
    playSoundMiss();
    const r = Math.random();
    if (r < 0.5) { recordBall('wicket', 'W'); addWicket(); }
    else { recordBall('dot', '0'); setResult('MISSED! 😬', '#ff8888'); nextBall(); }
    updateHUD();
    return;
  }
  // In zone — quality determines runs
  let runs, label, color, emoji;
  if (quality > 0.85) { runs = 6; label = '6'; color = '#f5c518'; emoji = 'SIX! 🏏💥'; }
  else if (quality > 0.65) { runs = 4; label = '4'; color = '#00bcd4'; emoji = 'FOUR! 🏏'; }
  else if (quality > 0.4) { runs = Math.random() < 0.5 ? 3 : 2; label = String(runs); color = '#4caf50'; emoji = runs + '  RUNS! 🏃'; }
  else { runs = 1; label = '1'; color = '#81c784'; emoji = '1 RUN 🏃'; }

  playSoundHit(quality);
  combo++;
  totalHits++;
  if (combo > bestCombo) bestCombo = combo;
  const multiplier = combo > 0 ? combo : 1;
  const totalRuns = runs * multiplier;
  score += totalRuns;
  
  if (combo > 1) emoji += ` [${combo}x COMBO! 🔥]`;
  
  ballsFaced++;
  recordBall(runs >= 6 ? 'six' : runs >= 4 ? 'four' : 'run', label);
  setResult(emoji, color);
  flashScreen(color);
  updateHUD();
  buildWickets();
  buildBallRow();
  nextBall();
}

function addWicket() {
  ballsFaced++;
  wickets++;
  combo = 0;
  playSoundWicket();
  setResult('OUT! 🚨', '#ff4444');
  flashScreen('#ff444460');
  updateHUD();
  buildWickets();
  buildBallRow();
  if (wickets >= MAX_WICKETS) { setTimeout(() => endGame('ALL OUT!'), 700); }
  else { nextBall(); }
}

function recordBall(type, label) {
  ballHistory.push({ type, label });
  buildBallRow();
}

function nextBall() {
  if (!gameActive) return;
  setTimeout(deliverBall, 900);
}

function flashScreen(color) {
  const el = document.getElementById('flashOverlay');
  el.style.background = color;
  el.style.opacity = '0.35';
  setTimeout(() => el.style.opacity = '0', 200);
}

function endGame(reason) {
  gameActive = false;
  clearInterval(timerInterval);
  cancelAnimationFrame(cursorAnimId);
  clearTimeout(ballTimeout);
  document.getElementById('hud').classList.remove('active');
  document.getElementById('pitchArea').classList.remove('active');

  playSoundGameOver();
  const isPersonalBest = score > highScore;
  if (isPersonalBest) highScore = score;
  document.getElementById('hsHome').textContent = 'Best: ' + highScore;

  // Save to leaderboard
  saveLeaderboard(score);
  displayLeaderboard();

  // Calculate stats
  const accuracy = ballsFaced > 0 ? Math.round((totalHits / ballsFaced) * 100) : 0;
  const sr = ballsFaced > 0 ? Math.round((score / ballsFaced) * 100) : 0;

  // Display on game over screen
  document.getElementById('goTitle').textContent = reason;
  document.getElementById('goScore').textContent = score;
  document.getElementById('goWickets').textContent = wickets;
  document.getElementById('goBalls').textContent = ballsFaced;
  document.getElementById('goSR').textContent = sr;
  document.getElementById('goBestCombo').textContent = bestCombo + 'x';
  document.getElementById('goAccuracy').textContent = accuracy + '%';
  document.getElementById('goHS').innerHTML = 'High Score: <span>' + highScore + '</span>';
  
  // Personal Record badge
  const prBadge = document.getElementById('prBadge');
  if (isPersonalBest) {
    prBadge.classList.add('show');
    prBadge.textContent = '🌟 PERSONAL BEST!';
  } else {
    prBadge.classList.remove('show');
  }

  showScreen('gameOverScreen');
}

// LEADERBOARD FUNCTIONS
function loadLeaderboard() {
  const scores = localStorage.getItem('cricketScores');
  return scores ? JSON.parse(scores) : [];
}

function saveLeaderboard(newScore) {
  const leaderboard = loadLeaderboard();
  const now = new Date().toLocaleDateString();
  leaderboard.push({ score: newScore, date: now });
  leaderboard.sort((a, b) => b.score - a.score);
  leaderboard.splice(10); // Keep only top 10
  localStorage.setItem('cricketScores', JSON.stringify(leaderboard));
  return leaderboard;
}

function displayLeaderboard() {
  const leaderboard = loadLeaderboard();
  const tbody = document.getElementById('leaderboardBody');
  tbody.innerHTML = '';

  if (leaderboard.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:#aaa;">No scores yet. Play to get on the leaderboard!</td></tr>';
    return;
  }

  leaderboard.forEach((entry, index) => {
    const row = document.createElement('tr');
    const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : (index + 1);
    row.innerHTML = `
      <td>${medal}</td>
      <td>${entry.score}</td>
      <td>${entry.date}</td>
    `;
    tbody.appendChild(row);
  });
}

function clearLeaderboard() {
  if (confirm('Are you sure you want to clear all scores?')) {
    localStorage.removeItem('cricketScores');
    displayLeaderboard();
    alert('Leaderboard cleared!');
  }
}

// Load leaderboard on page load
window.addEventListener('DOMContentLoaded', () => {
  displayLeaderboard();
});

// Space bar support for desktop
document.addEventListener('keydown', e => {
  if (e.code === 'Space') { e.preventDefault(); onHit(); }
});

// Share score functionality
function shareScore() {
  const text = `🏏 Cricket Blitz: ${score} RUNS | ${bestCombo}x Combo | ${totalHits}/${ballsFaced} Hits | Strike Rate: ${ballsFaced > 0 ? Math.round((score/ballsFaced)*100) : 0}%`;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => {
      alert('✅ Score copied to clipboard!');
    }).catch(() => copyFallback(text));
  } else {
    copyFallback(text);
  }
}

function copyFallback(text) {
  const el = document.createElement('textarea');
  el.value = text;
  document.body.appendChild(el);
  el.select();
  document.execCommand('copy');
  document.body.removeChild(el);
  alert('✅ Score copied to clipboard!');
}
