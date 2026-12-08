import { eyeAspectRatio, createEyeMonitor, LEFT, RIGHT } from "./detection.mjs";

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 2) => n.toFixed(d).replace(".", ",");
const video = $("video"), overlay = $("overlay"), octx = overlay.getContext("2d");
const chart = $("chart"), cctx = chart.getContext("2d");

let landmarker = null, running = false, simMode = false, simClosed = false, soundOn = true;
let thr = 0.20, dur = 1.5, alarm = false, history = [];
const monitor = createEyeMonitor();
let calibrating = null, audio = null, beepTimer = null, lastVideoTime = -1, cameraFrame = null;

// ---------- Son d'alarme ----------
function beepStart() {
  if (!soundOn || beepTimer) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const beep = () => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = "square"; o.frequency.value = 880; g.gain.value = 0.15;
      o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.2);
    };
    beep(); beepTimer = setInterval(beep, 400);
  } catch (e) { /* pas de son disponible */ }
}
function beepStop() { clearInterval(beepTimer); beepTimer = null; }

// ---------- Logique de décision ----------
function update(value, now) {
  history.push({ t: now, v: value });
  while (history.length && now - history[0].t > 10000) history.shift();
  if (calibrating) {
    calibrating.vals.push(value);
    if (now - calibrating.t0 > 2000) {
      const vals = calibrating.vals.slice().sort((a, b) => a - b);
      const open = vals[Math.floor(vals.length / 2)];
      thr = Math.max(0.10, Math.min(0.35, +(open * 0.7).toFixed(2)));
      $("thr").value = thr; $("thrV").textContent = fmt(thr);
      $("hint").textContent = `Calibré : vos yeux ouverts ≈ ${fmt(open)}, seuil réglé à ${fmt(thr)} (70 %).`;
      calibrating = null;
    }
  }
  const result = monitor.update(value, now, thr, dur);
  const { closed, closedFor, blinks } = result;
  if (result.alarm !== alarm) {
    alarm = result.alarm;
    if (alarm) beepStart(); else beepStop();
  }
  $("ear").textContent = fmt(value);
  $("closed").textContent = fmt(closedFor, 1) + " s";
  $("blinks").textContent = blinks;
  const st = $("state"), sub = $("stateSub");
  st.className = "state " + (alarm ? "alarm" : closed ? "blink" : "ok");
  st.firstChild.nodeValue = alarm ? "RÉVEILLEZ-VOUS !" : closed ? "Yeux fermés…" : "Éveillé";
  sub.textContent = alarm ? `Yeux fermés depuis ${fmt(closedFor, 1)} s : faites une pause.`
    : closed ? `EAR sous le seuil depuis ${fmt(closedFor, 1)} s (alarme à ${fmt(dur, 1)} s)` : "EAR au-dessus du seuil : yeux ouverts";
  $("flash").classList.toggle("on", alarm);
  drawChart(now);
}

// ---------- Courbe EAR (10 dernières secondes) ----------
function drawChart(now) {
  const W = chart.clientWidth, H = chart.clientHeight, dpr = devicePixelRatio || 1;
  if (chart.width !== W * dpr) { chart.width = W * dpr; chart.height = H * dpr; }
  cctx.setTransform(dpr, 0, 0, dpr, 0, 0); cctx.clearRect(0, 0, W, H);
  const top = 36, bot = H - 24, maxV = 0.4;
  const X = (t) => W - ((now - t) / 10000) * (W - 50) - 10;
  const Y = (v) => bot - (Math.min(v, maxV) / maxV) * (bot - top);
  cctx.font = "500 12px 'JetBrains Mono', monospace"; cctx.fillStyle = "#6E665A"; cctx.lineWidth = 1.5;
  for (const v of [0, 0.1, 0.2, 0.3, 0.4]) {
    cctx.fillText(fmt(v, 1), 8, Y(v) + 4);
    cctx.strokeStyle = "#D8CBB3"; cctx.beginPath(); cctx.moveTo(40, Y(v)); cctx.lineTo(W - 10, Y(v)); cctx.stroke();
  }
  // Barres : une barre tous les 100 ms (valeur moyenne), orange sous le seuil
  const slot = 100, gap = 2, bw = Math.max(2, ((W - 50) / (10000 / slot)) - gap);
  const buckets = new Map();
  for (const p of history) {
    const k = Math.floor(p.t / slot), b = buckets.get(k) || { s: 0, n: 0 };
    b.s += p.v; b.n++; buckets.set(k, b);
  }
  for (const [k, b] of buckets) {
    const v = b.s / b.n, x = X((k + 1) * slot) - bw;
    if (x < 40) continue;
    cctx.fillStyle = v < thr ? "#FF5B1F" : "#1B1A17";
    cctx.fillRect(x, Y(v), bw, bot - Y(v));
  }
  cctx.setLineDash([8, 6]); cctx.strokeStyle = "#FF5B1F"; cctx.lineWidth = 3;
  cctx.beginPath(); cctx.moveTo(40, Y(thr)); cctx.lineTo(W - 10, Y(thr)); cctx.stroke(); cctx.setLineDash([]);
}

function clearClosure() {
  monitor.clearClosure();
  alarm = false;
  beepStop();
  $("flash").classList.remove("on");
  $("ear").textContent = "–";
  $("closed").textContent = "0,0 s";
}

// ---------- Boucle caméra ----------
function loop() {
  if (!running || simMode) return;
  if (video.currentTime !== lastVideoTime && video.videoWidth) {
    lastVideoTime = video.currentTime;
    const W = video.videoWidth, H = video.videoHeight;
    if (overlay.width !== W) { overlay.width = W; overlay.height = H; }
    const now = performance.now();
    const res = landmarker.detectForVideo(video, now);
    octx.clearRect(0, 0, W, H);
    const face = res.faceLandmarks && res.faceLandmarks[0];
    if (face) {
      const px = (i) => ({ x: face[i].x * W, y: face[i].y * H });
      const L = LEFT.map(px), R = RIGHT.map(px);
      const value = (eyeAspectRatio(L) + eyeAspectRatio(R)) / 2;
      const col = value < thr ? "#FF5B1F" : "#F3EBDD";
      octx.fillStyle = "rgba(243,235,221,.35)";
      for (let i = 0; i < face.length; i += 3) octx.fillRect(face[i].x * W - 1, face[i].y * H - 1, 2, 2);
      for (const eye of [L, R]) {
        octx.strokeStyle = col; octx.lineWidth = 3; octx.beginPath();
        [0, 1, 2, 3, 4, 5, 0].forEach((k, j) => j ? octx.lineTo(eye[k].x, eye[k].y) : octx.moveTo(eye[k].x, eye[k].y));
        octx.stroke(); octx.fillStyle = col;
        for (const p of eye) { octx.beginPath(); octx.arc(p.x, p.y, 4, 0, 7); octx.fill(); }
      }
      update(value, now);
    } else {
      clearClosure();
      $("state").className = "state"; $("state").firstChild.nodeValue = "Visage non détecté";
      $("stateSub").textContent = "Placez-vous face à la caméra, bien éclairé.";
    }
  }
  cameraFrame = requestAnimationFrame(loop);
}

async function startCamera() {
  const msg = $("msg");
  $("start").disabled = true;
  msg.style.display = "grid";
  let stream;
  try {
    if (!landmarker) {
      msg.textContent = "Chargement du réseau de neurones (environ 4 Mo)…";
      const { FaceLandmarker, FilesetResolver } = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs");
      const files = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
      const model = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
      try {
        landmarker = await FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: model, delegate: "GPU" }, runningMode: "VIDEO", numFaces: 1 });
      } catch (e) {
        landmarker = await FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: model, delegate: "CPU" }, runningMode: "VIDEO", numFaces: 1 });
      }
    }
    msg.textContent = "Autorisez l'accès à la caméra…";
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
    video.srcObject = stream; await video.play();
    msg.style.display = "none"; running = true; $("calib").disabled = false;
    $("start").textContent = "Arrêter la caméra"; $("start").disabled = false;
    setSim(false);
  } catch (e) {
    stream?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    landmarker?.close();
    landmarker = null;
    $("start").disabled = false;
    msg.style.display = 'grid';
    msg.innerHTML = "";
    msg.append("Impossible de démarrer : " + (e && e.message ? e.message : e),
      document.createElement("br"), "Vérifiez Internet et l'autorisation caméra, ou utilisez le mode simulation.");
  }
}

function stopCamera() {
  running = false;
  cancelAnimationFrame(cameraFrame);
  video.srcObject?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
  lastVideoTime = -1;
  calibrating = null;
  octx.clearRect(0, 0, overlay.width, overlay.height);
  $("calib").disabled = true;
  $("start").textContent = "Démarrer la caméra";
  if (!simMode) {
    setSim(false);
    $("msg").style.display = "grid";
    $("msg").textContent = "Caméra arrêtée. Redémarrez-la ou utilisez le mode simulation.";
  }
}

// ---------- Mode simulation (plan B sans caméra) ----------
let simTimer = null, nextBlink = 0;
function setSim(on) {
  clearClosure();
  simClosed = false;
  nextBlink = 0;
  simMode = on; $("sim").setAttribute("aria-pressed", on); $("hold").hidden = !on;
  clearInterval(simTimer);
  cancelAnimationFrame(cameraFrame);
  if (on) {
    $("hint").innerHTML = "Simulation : maintenez <kbd>Espace</kbd> ou le bouton « Maintenir : fermer les yeux » pour simuler des yeux fermés.";
    $("msg").style.display = "grid"; $("msg").textContent = "Mode simulation : analyse vidéo en pause.";
    video.pause();
    octx.clearRect(0, 0, overlay.width, overlay.height);
    simTimer = setInterval(() => {
      const now = performance.now();
      let v = 0.29 + 0.012 * Math.sin(now / 300) + (Math.random() - 0.5) * 0.01;
      if (!nextBlink) nextBlink = now + 2500 + Math.random() * 2000;
      if (now > nextBlink && now < nextBlink + 180) v = 0.07;
      if (now > nextBlink + 180) nextBlink = 0;
      if (simClosed) v = 0.05 + Math.random() * 0.01;
      update(v, now);
    }, 33);
  } else if (running) {
    $("msg").style.display = "none";
    if (video.paused) void video.play().catch(() => {});
    $("hint").textContent = `Fermez les yeux plus de ${fmt(dur, 1)} s : l'alarme se déclenche. Un clignement normal ne la déclenche pas.`;
    loop();
  } else {
    $("msg").textContent = "Démarrez la caméra ou activez le mode simulation.";
    $("state").className = "state";
    $("state").firstChild.nodeValue = "En attente";
    $("stateSub").textContent = "Aucune mesure pour l'instant";
  }
}

// ---------- Événements ----------
$("start").addEventListener("click", () => (running ? stopCamera() : startCamera()));
$("sim").addEventListener("click", () => setSim(!simMode));
$("calib").addEventListener("click", () => { calibrating = { t0: performance.now(), vals: [] }; $("hint").textContent = "Calibrage : gardez les yeux ouverts 2 secondes…"; });
$("sound").addEventListener("click", () => {
  soundOn = !soundOn; $("sound").setAttribute("aria-pressed", soundOn); $("sound").textContent = "Son : " + (soundOn ? "oui" : "non");
  if (!soundOn) beepStop(); else if (alarm) beepStart();
});
$("thr").addEventListener("input", (e) => { thr = +e.target.value; $("thrV").textContent = fmt(thr); });
$("dur").addEventListener("input", (e) => { dur = +e.target.value; $("durV").textContent = fmt(dur, 1) + " s"; });
addEventListener("keydown", (e) => { if (e.code === "Space" && simMode) { e.preventDefault(); simClosed = true; } });
addEventListener("keyup", (e) => { if (e.code === "Space") simClosed = false; });
$("hold").addEventListener("pointerdown", (e) => { e.preventDefault(); simClosed = true; });
addEventListener("pointerup", () => { simClosed = false; });
addEventListener("pointercancel", () => { simClosed = false; });
addEventListener("blur", () => { simClosed = false; });
new ResizeObserver(() => drawChart(performance.now())).observe(chart);
