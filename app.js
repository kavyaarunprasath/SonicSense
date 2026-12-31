import { AudioClassifier, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@0.10.14";

let audioClassifier = null;
let audioContext = null;
let analyser = null;
let scriptProcessor = null;
let mediaStream = null;
let animationId = null;
let isListening = false;
let lastAlertTime = 0;

const toggleBtn = document.getElementById("toggleBtn");
const statusBadge = document.getElementById("statusBadge");
const alertCard = document.getElementById("alertCard");
const alertIcon = document.getElementById("alertIcon");
const alertTitle = document.getElementById("alertTitle");
const alertDesc = document.getElementById("alertDesc");
const volumeFill = document.getElementById("volumeFill");
const dbValue = document.getElementById("dbValue");
const freqValue = document.getElementById("freqValue");
const historyList = document.getElementById("historyList");
const canvas = document.getElementById("spectrumCanvas");
const ctx = canvas.getContext("2d");

const SOUND_MAP = {
  // Emergency & Danger (Red - siren)
  "Siren": { icon: "🚨", label: "Siren", type: "siren", vib: [400, 100, 400, 100, 400] },
  "Emergency vehicle": { icon: "🚑", label: "Emergency Vehicle", type: "siren", vib: [400, 100, 400] },
  "Police car (siren)": { icon: "🚓", label: "Police Siren", type: "siren", vib: [400, 100, 400] },
  "Ambulance (siren)": { icon: "🚑", label: "Ambulance Siren", type: "siren", vib: [400, 100, 400] },
  "Fire engine, fire truck (siren)": { icon: "🚒", label: "Fire Truck", type: "siren", vib: [500, 100, 500] },
  "Fire alarm": { icon: "🔥", label: "Fire Alarm!", type: "siren", vib: [500, 100, 500, 100, 500] },
  "Smoke detector, smoke alarm": { icon: "🔥", label: "Smoke Alarm!", type: "siren", vib: [500, 100, 500] },
  "Alarm": { icon: "⏰", label: "Alarm Ringing", type: "siren", vib: [300, 100, 300] },
  "Alarm clock": { icon: "⏰", label: "Alarm Clock", type: "siren", vib: [300, 100, 300] },
  "Car alarm": { icon: "🚗", label: "Car Alarm", type: "siren", vib: [350, 100, 350] },
  "Screaming": { icon: "😱", label: "Scream / Shout", type: "siren", vib: [400, 100, 400] },

  // Home & Door Alerts (Blue - bell)
  "Doorbell": { icon: "🔔", label: "Doorbell", type: "bell", vib: [200, 100, 200] },
  "Ding-dong": { icon: "🔔", label: "Doorbell", type: "bell", vib: [200, 100, 200] },
  "Bell": { icon: "🔔", label: "Doorbell / Bell", type: "bell", vib: [200, 100, 200] },
  "Chime": { icon: "🔔", label: "Doorbell / Chime", type: "bell", vib: [200, 100, 200] },
  "Knock": { icon: "🚪", label: "Door Knock", type: "bell", vib: [150, 80, 150, 80, 150] },
  "Door": { icon: "🚪", label: "Door Moving", type: "bell", vib: [150, 80, 150] },
  "Telephone bell ringing": { icon: "☎️", label: "Phone Ringing", type: "bell", vib: [250, 100, 250] },
  "Ringtone": { icon: "📱", label: "Phone Ringtone", type: "bell", vib: [250, 100, 250] },
  "Vehicle horn, car horn, honking": { icon: "📣", label: "Car Horn", type: "bell", vib: [300, 80, 300] },
  "Air horn, truck horn": { icon: "🚛", label: "Truck Horn", type: "bell", vib: [400, 80, 400] },
  "Train horn": { icon: "🚆", label: "Train Horn", type: "bell", vib: [450, 100, 450] },

  // Kitchen, People & High-Pitch (Orange - whistle)
  "Whistle": { icon: "😙", label: "Whistle", type: "whistle", vib: [200, 80, 200] },
  "Steam whistle": { icon: "🍲", label: "Cooker / Steam Whistle", type: "whistle", vib: [250, 80, 250] },
  "Beep, bleep": { icon: "⚠️", label: "Beep Alert", type: "whistle", vib: [150, 80, 150] },
  "Microwave oven": { icon: "♨️", label: "Microwave Beep", type: "whistle", vib: [150, 80, 150] },
  "Baby cry, infant cry": { icon: "👶", label: "Baby Crying", type: "whistle", vib: [300, 120, 300] },
  "Crying, sobbing": { icon: "😢", label: "Crying", type: "whistle", vib: [250, 100, 250] },
  "Water": { icon: "💧", label: "Running Water", type: "whistle", vib: [150, 100] },
  "Applause": { icon: "👏", label: "Clapping / Applause", type: "whistle", vib: [100, 60, 100] },

  // Impacts, Animals & Hazards (Purple - impact)
  "Shatter": { icon: "💥", label: "Shatter / Break!", type: "impact", vib: [400, 80, 400] },
  "Crash": { icon: "💥", label: "Loud Crash!", type: "impact", vib: [500, 100, 500] },
  "Bang": { icon: "💥", label: "Loud Bang!", type: "impact", vib: [350, 100, 350] },
  "Explosion": { icon: "💥", label: "Explosion!", type: "impact", vib: [600, 100, 600] },
  "Dog": { icon: "🐕", label: "Dog Barking", type: "impact", vib: [180, 80, 180] },
  "Bark": { icon: "🐕", label: "Dog Barking", type: "impact", vib: [180, 80, 180] },
  "Cat": { icon: "🐱", label: "Cat Meow", type: "impact", vib: [150, 80] },
  "Thunder": { icon: "⚡", label: "Thunder", type: "impact", vib: [400, 120, 400] }
};

toggleBtn.addEventListener("click", async () => {
  if (!isListening) await startSonicSense();
  else stopSonicSense();
});

async function loadModel() {
  if (audioClassifier) return;
  setAlertUI("idle", "⏳", "Loading AI Model...", "Downloading lightweight sound model once (~4 MB).");
  const audioTasks = await FilesetResolver.forAudioTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@0.10.14/wasm"
  );
  audioClassifier = await AudioClassifier.createFromOptions(audioTasks, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite"
    },
    maxResults: 5,
    scoreThreshold: 0.40
  });
}

async function startSonicSense() {
  try {
    await loadModel();
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;

    const source = audioContext.createMediaStreamSource(mediaStream);
    source.connect(analyser);

    // Faster buffer size (4096 instead of 16384 -> ~4x faster response)
    scriptProcessor = audioContext.createScriptProcessor(4096, 1, 1);
    source.connect(scriptProcessor);
    scriptProcessor.connect(audioContext.destination);

    scriptProcessor.onaudioprocess = (event) => {
      if (!isListening || !audioClassifier) return;
      const inputData = event.inputBuffer.getChannelData(0);
      const results = audioClassifier.classify(inputData, audioContext.sampleRate);
      handleClassification(results);
    };

    isListening = true;
    toggleBtn.textContent = "Stop Listening";
    toggleBtn.classList.add("stop");
    statusBadge.textContent = "LIVE";
    statusBadge.className = "status-badge on";
    setAlertUI("idle", "👂", "Listening...", "Monitoring 30+ sounds on your device.");
    drawLoop();
  } catch (err) {
    setAlertUI("idle", "⚠️", "Error", "Please allow microphone access and check internet for first-time model load.");
    console.error(err);
  }
}

function stopSonicSense() {
  isListening = false;
  if (animationId) cancelAnimationFrame(animationId);
  if (scriptProcessor) scriptProcessor.disconnect();
  if (mediaStream) mediaStream.getTracks().forEach((t) => t.stop());
  if (audioContext) audioContext.close();

  toggleBtn.textContent = "Start Listening";
  toggleBtn.classList.remove("stop");
  statusBadge.textContent = "OFF";
  statusBadge.className = "status-badge off";
  setAlertUI("idle", "🎤", "Ready to Listen", 'Tap "Start Listening" to start detection.');
}

function handleClassification(results) {
  if (!results || !results.length) return;
  const categories = results[0].classifications[0]?.categories || [];
  if (!categories.length) return;

  const matchedItem = categories.find((cat) => SOUND_MAP[cat.categoryName]);
  if (!matchedItem) return;

  const matched = SOUND_MAP[matchedItem.categoryName];
  const confidencePct = Math.round(matchedItem.score * 100);
  volumeFill.style.width = `${confidencePct}%`;
  dbValue.textContent = `${confidencePct}%`;

  const now = Date.now();
  // Faster cooldown (400ms instead of 1200ms)
  if (now - lastAlertTime > 400) {
    triggerAlert(matched.type, matched.icon, matched.label, `Detected (${confidencePct}% match)`, matched.vib);
    lastAlertTime = now;
  }
}

function triggerAlert(type, icon, title, desc, vibrationPattern) {
  setAlertUI(type, icon, title, desc);
  if ("vibrate" in navigator) navigator.vibrate(vibrationPattern);

  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const emptyItem = historyList.querySelector(".empty");
  if (emptyItem) emptyItem.remove();

  const li = document.createElement("li");
  li.innerHTML = `<span>${icon} <strong>${title}</strong></span><span>${timeStr}</span>`;
  historyList.prepend(li);
  if (historyList.children.length > 8) historyList.removeChild(historyList.lastChild);
}

function setAlertUI(type, icon, title, desc) {
  alertCard.className = `alert-card ${type}`;
  alertIcon.textContent = icon;
  alertTitle.textContent = title;
  alertDesc.textContent = desc;
}

function drawLoop() {
  if (!isListening || !analyser) return;
  const freqData = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(freqData);

  let maxVal = 0, maxIdx = 0;
  for (let i = 0; i < freqData.length; i++) {
    if (freqData[i] > maxVal) { maxVal = freqData[i]; maxIdx = i; }
  }
  const peakHz = Math.round((maxIdx * audioContext.sampleRate) / analyser.fftSize);
  freqValue.textContent = `${peakHz} Hz`;

  const width = (canvas.width = canvas.clientWidth);
  const height = (canvas.height = canvas.clientHeight);
  ctx.clearRect(0, 0, width, height);

  const barCount = 56;
  const step = Math.floor(freqData.length / barCount);
  const barWidth = width / barCount;
  for (let i = 0; i < barCount; i++) {
    const val = freqData[i * step] / 255;
    const barHeight = val * height;
    ctx.fillStyle = `hsl(${200 - val * 140}, 85%, 55%)`;
    ctx.fillRect(i * barWidth, height - barHeight, barWidth - 2, barHeight);
  }
  animationId = requestAnimationFrame(drawLoop);
}
