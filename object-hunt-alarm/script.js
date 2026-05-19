const MODEL_URL = "https://teachablemachine.withgoogle.com/models/tMp8YZJlX/";
const OBJECTS = ["Pen", "Water Bottle", "Lock", "Drinking Cup", "Watch", "Spoon"];
const DETECTION_THRESHOLD = 0.6;
const REQUIRED_MATCH_FRAMES = 4;

const alarmForm = document.querySelector("#alarmForm");
const alarmTimeInput = document.querySelector("#alarmTime");
const setAlarmButton = document.querySelector("#setAlarmButton");
const testAlarmButton = document.querySelector("#testAlarmButton");
const resetButton = document.querySelector("#resetButton");
const currentTime = document.querySelector("#currentTime");
const currentDate = document.querySelector("#currentDate");
const statusMessage = document.querySelector("#statusMessage");
const targetHeading = document.querySelector("#targetHeading");
const modelStatus = document.querySelector("#modelStatus");
const scanState = document.querySelector("#scanState");
const webcamContainer = document.querySelector("#webcamContainer");
const predictionSummary = document.querySelector("#predictionSummary");
const predictionList = document.querySelector("#predictionList");
const alarmSound = document.querySelector("#alarmSound");

let model;
let webcam;
let alarmTimeout;
let selectedObject = "";
let isRinging = false;
let matchFrames = 0;
let audioContext;
let fallbackOscillator;
let fallbackGain;
let fallbackToneInterval;

function setText(element, text) {
  element.textContent = text;
}

function setBadge(element, text, state = "") {
  element.textContent = text;
  element.className = `${element.classList[0]} ${state}`.trim();
}

function normalizeLabel(label) {
  return label.trim().toLowerCase();
}

function updateClock() {
  const now = new Date();
  setText(
    currentTime,
    now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
  );
  setText(
    currentDate,
    now.toLocaleDateString([], {
      weekday: "long",
      month: "long",
      day: "numeric",
    }),
  );
}

async function loadModel() {
  try {
    setBadge(modelStatus, "Loading model");
    setText(statusMessage, "Loading your Teachable Machine model...");

    model = await tmImage.load(`${MODEL_URL}model.json`, `${MODEL_URL}metadata.json`);

    setBadge(modelStatus, "Model ready", "ready");
    setText(statusMessage, "Ready. Set an alarm time, then scan the chosen object when it rings.");
    setAlarmButton.disabled = false;
    testAlarmButton.disabled = false;
  } catch (error) {
    console.error("Model load failed:", error);
    setBadge(modelStatus, "Model error", "error");
    setText(statusMessage, "Could not load the Teachable Machine model. Check the model URL and internet access.");
  }
}

function getRandomObject() {
  return OBJECTS[Math.floor(Math.random() * OBJECTS.length)];
}

function getNextAlarmDate(timeValue) {
  const [hours, minutes] = timeValue.split(":").map(Number);
  const now = new Date();
  const alarmDate = new Date();

  alarmDate.setHours(hours, minutes, 0, 0);
  if (alarmDate <= now) {
    alarmDate.setDate(alarmDate.getDate() + 1);
  }

  return alarmDate;
}

async function unlockAudio() {
  audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === "suspended") {
    await audioContext.resume();
  }

  try {
    alarmSound.muted = true;
    await alarmSound.play();
    alarmSound.pause();
    alarmSound.currentTime = 0;
    alarmSound.muted = false;
  } catch (error) {
    alarmSound.muted = false;
  }
}

function scheduleAlarm(timeValue) {
  clearTimeout(alarmTimeout);

  const alarmDate = getNextAlarmDate(timeValue);
  alarmTimeout = window.setTimeout(startAlarm, alarmDate.getTime() - Date.now());

  setText(
    statusMessage,
    `Alarm set for ${alarmDate.toLocaleString([], {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    })}.`,
  );
  setText(targetHeading, "Armed");
  setBadge(scanState, "Waiting");
}

async function startAlarm() {
  if (isRinging || !model) {
    return;
  }

  isRinging = true;
  matchFrames = 0;
  selectedObject = getRandomObject();
  document.body.classList.add("ringing");

  setText(targetHeading, selectedObject);
  setBadge(scanState, "Scanning", "alert");
  setText(statusMessage, `Alarm ringing. Show this object to the camera: ${selectedObject}.`);
  setText(predictionSummary, "Looking for the target object...");

  await startAlarmAudio();
  await startWebcam();
  window.requestAnimationFrame(predictionLoop);
}

async function startAlarmAudio() {
  try {
    alarmSound.currentTime = 0;
    alarmSound.volume = 1;
    await alarmSound.play();
  } catch (error) {
    startFallbackTone();
  }
}

function startFallbackTone() {
  audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
  fallbackOscillator = audioContext.createOscillator();
  fallbackGain = audioContext.createGain();

  fallbackOscillator.type = "square";
  fallbackOscillator.frequency.setValueAtTime(740, audioContext.currentTime);
  fallbackGain.gain.setValueAtTime(0.001, audioContext.currentTime);
  fallbackGain.gain.exponentialRampToValueAtTime(0.22, audioContext.currentTime + 0.08);

  fallbackOscillator.connect(fallbackGain);
  fallbackGain.connect(audioContext.destination);
  fallbackOscillator.start();

  fallbackToneInterval = window.setInterval(() => {
    if (!fallbackOscillator) {
      return;
    }
    const nextTone = fallbackOscillator.frequency.value === 740 ? 520 : 740;
    fallbackOscillator.frequency.setValueAtTime(nextTone, audioContext.currentTime);
  }, 420);
}

function stopAlarmAudio() {
  alarmSound.pause();
  alarmSound.currentTime = 0;

  window.clearInterval(fallbackToneInterval);
  fallbackToneInterval = undefined;

  if (fallbackOscillator && fallbackGain) {
    fallbackGain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.08);
    fallbackOscillator.stop(audioContext.currentTime + 0.1);
  }

  fallbackOscillator = undefined;
  fallbackGain = undefined;
}

async function startWebcam() {
  if (webcam) {
    return;
  }

  try {
    webcam = new tmImage.Webcam(480, 360, true);
    await webcam.setup();
    await webcam.play();
    webcamContainer.replaceChildren(webcam.canvas);
  } catch (error) {
    console.error("Webcam start failed:", error);
    setBadge(scanState, "Camera blocked", "alert");
    setText(statusMessage, "Camera access is required. Allow webcam permission, then press Test now or reset the alarm.");
  }
}

async function predictionLoop() {
  if (!isRinging || !webcam) {
    return;
  }

  webcam.update();
  const predictions = await model.predict(webcam.canvas);
  const sorted = [...predictions].sort((a, b) => b.probability - a.probability);
  const best = sorted[0];

  renderPredictions(sorted);
  updateMatchState(best, sorted);

  if (matchFrames >= REQUIRED_MATCH_FRAMES) {
    completeChallenge();
    return;
  }

  window.requestAnimationFrame(predictionLoop);
}

function updateMatchState(bestPrediction, predictions) {
  const targetPrediction = predictions.find(
    (prediction) => normalizeLabel(prediction.className) === normalizeLabel(selectedObject),
  );
  const targetConfidence = targetPrediction ? targetPrediction.probability : 0;
  const confidentEnough = targetConfidence >= DETECTION_THRESHOLD;

  if (confidentEnough) {
    matchFrames += 1;
    setBadge(scanState, `Match ${matchFrames}/${REQUIRED_MATCH_FRAMES}`, "success");
    setText(predictionSummary, `Correct: ${selectedObject} at ${Math.round(targetConfidence * 100)}%. Keep it steady.`);
    return;
  }

  matchFrames = 0;
  setBadge(scanState, `Seeing ${bestPrediction.className}`, "alert");
  setText(
    predictionSummary,
    `Seeing ${bestPrediction.className} at ${Math.round(bestPrediction.probability * 100)}%. ${selectedObject} is ${Math.round(targetConfidence * 100)}%.`,
  );
}

function renderPredictions(predictions) {
  predictionList.replaceChildren(
    ...predictions.map((prediction) => {
      const row = document.createElement("div");
      const confidence = Math.round(prediction.probability * 100);
      const isTarget = normalizeLabel(prediction.className) === normalizeLabel(selectedObject);

      row.className = `prediction-row${isTarget ? " target" : ""}`;
      row.innerHTML = `
        <span>${prediction.className}</span>
        <span class="prediction-bar">
          <span class="prediction-fill" style="width: ${confidence}%"></span>
        </span>
        <span>${confidence}%</span>
      `;

      return row;
    }),
  );
}

function completeChallenge() {
  isRinging = false;
  selectedObject = "";
  matchFrames = 0;
  document.body.classList.remove("ringing");
  stopAlarmAudio();
  stopWebcam();
  clearTimeout(alarmTimeout);

  setText(targetHeading, "Complete");
  setBadge(scanState, "Stopped", "success");
  setText(statusMessage, "Correct object detected. Alarm stopped.");
  setText(predictionSummary, "Challenge complete.");
}

function stopWebcam() {
  if (!webcam) {
    return;
  }

  webcam.stop();
  webcam = undefined;
  webcamContainer.innerHTML = `
    <div class="camera-placeholder">
      <div class="camera-symbol" aria-hidden="true"></div>
      <strong>Camera preview</strong>
      <span>The webcam opens when the alarm starts.</span>
    </div>
  `;
}

function resetApp() {
  clearTimeout(alarmTimeout);
  alarmTimeout = undefined;
  isRinging = false;
  selectedObject = "";
  matchFrames = 0;
  document.body.classList.remove("ringing");
  stopAlarmAudio();
  stopWebcam();
  predictionList.replaceChildren();

  setText(targetHeading, "Waiting");
  setBadge(scanState, "Idle");
  setText(predictionSummary, "Predictions will appear while scanning.");
  setText(statusMessage, model ? "Ready. Set an alarm time, then scan the chosen object when it rings." : "Loading your Teachable Machine model...");
}

alarmForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!alarmTimeInput.value) {
    setText(statusMessage, "Choose an alarm time first.");
    return;
  }

  await unlockAudio();
  scheduleAlarm(alarmTimeInput.value);
});

testAlarmButton.addEventListener("click", async () => {
  await unlockAudio();
  startAlarm();
});

resetButton.addEventListener("click", resetApp);

setAlarmButton.disabled = true;
testAlarmButton.disabled = true;
updateClock();
window.setInterval(updateClock, 1000);
loadModel();
