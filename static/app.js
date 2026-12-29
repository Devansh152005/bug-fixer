const captureButton = document.querySelector("#capture-button");
const uploadButton = document.querySelector("#upload-button");
const screenshotFile = document.querySelector("#screenshot-file");
const dialog = document.querySelector("#report-dialog");
const canvas = document.querySelector("#mark-canvas");
const context = canvas.getContext("2d");
const noteInput = document.querySelector("#report-note");
const errorText = document.querySelector("#modal-error");
const reportList = document.querySelector("#report-list");
const reportCount = document.querySelector("#report-count");
const undoButton = document.querySelector("#undo-button");
const log = document.querySelector("#activity-log");
const toast = document.querySelector("#toast");
let capturedImage = null;
let drawing = false;
let pollTimer = null;
let lastStatuses = new Map();
let lastRendered = "";

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2800);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

async function captureScreen() {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error("Direct screen capture is not supported in this browser.");
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { displaySurface: "browser" },
    audio: false
  });
  try {
    const video = document.createElement("video");
    video.srcObject = stream;
    await video.play();
    await new Promise((resolve) => {
      if (video.readyState >= 2) resolve();
      else video.addEventListener("loadeddata", resolve, { once: true });
    });
    const screenshot = document.createElement("canvas");
    screenshot.width = video.videoWidth;
    screenshot.height = video.videoHeight;
    screenshot.getContext("2d").drawImage(video, 0, 0);
    return screenshot;
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}

function openReportDialog(image) {
  capturedImage = image;
  canvas.width = image.width;
  canvas.height = image.height;
  context.drawImage(image, 0, 0);
  errorText.textContent = "";
  noteInput.value = "";
  dialog.showModal();
}

captureButton.addEventListener("click", async () => {
  captureButton.disabled = true;
  try {
    openReportDialog(await captureScreen());
  } catch (error) {
    uploadButton.hidden = false;
    showToast(error.message || "Could not capture the screen.");
  } finally {
    captureButton.disabled = false;
  }
});

uploadButton.addEventListener("click", () => screenshotFile.click());
screenshotFile.addEventListener("change", async () => {
  const file = screenshotFile.files[0];
  screenshotFile.value = "";
  if (!file) return;
  if (!["image/png", "image/jpeg"].includes(file.type)) {
    showToast("Choose a PNG or JPEG screenshot.");
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showToast("Screenshots must be 5 MB or smaller.");
    return;
  }
  const image = new Image();
  const objectUrl = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("The selected file is not a valid image."));
      image.src = objectUrl;
    });
    const screenshot = document.createElement("canvas");
    screenshot.width = image.naturalWidth;
    screenshot.height = image.naturalHeight;
    screenshot.getContext("2d").drawImage(image, 0, 0);
    openReportDialog(screenshot);
  } catch (error) {
    showToast(error.message || "Could not load the screenshot.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
});

function pointerPosition(event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - bounds.left) * canvas.width / bounds.width,
    y: (event.clientY - bounds.top) * canvas.height / bounds.height
  };
}

canvas.addEventListener("pointerdown", (event) => {
  drawing = true;
  canvas.setPointerCapture(event.pointerId);
  const point = pointerPosition(event);
  context.beginPath();
  context.moveTo(point.x, point.y);
  context.strokeStyle = "#ef4e36";
  context.lineWidth = Math.max(4, canvas.width / 180);
  context.lineCap = "round";
  context.lineJoin = "round";
});
canvas.addEventListener("pointermove", (event) => {
  if (!drawing) return;
  const point = pointerPosition(event);
  context.lineTo(point.x, point.y);
  context.stroke();
});
canvas.addEventListener("pointerup", () => { drawing = false; });
canvas.addEventListener("pointercancel", () => { drawing = false; });

document.querySelector("#cancel-report").addEventListener("click", () => dialog.close());
document.querySelector(".close-button").addEventListener("click", (event) => {
  event.preventDefault();
  dialog.close();
});

document.querySelector("#send-report").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const note = noteInput.value.trim();
  if (!note) {
    errorText.textContent = "Add a short note so the agent knows what to look for.";
    return;
  }
  button.disabled = true;
  button.textContent = "Sending…";
  try {
    const response = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note, image: canvas.toDataURL("image/png") })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not send this report.");
    dialog.close();
    await refreshReports();
    if (result.status === "not_fixed") showToast("The report needs one more detail.");
    else showToast("Report sent. Watching the agent work.");
    startPolling();
  } catch (error) {
    errorText.textContent = error.message;
  } finally {
    button.disabled = false;
    button.innerHTML = 'Send to agent <span>→</span>';
  }
});

function statusName(status) {
  return ({
    waiting: "waiting", working: "working", fixed: "fixed",
    not_fixed: "not fixed", failed: "failed", undone: "undone"
  })[status] || status;
}

async function refreshReports() {
  const response = await fetch("/api/reports");
  if (!response.ok) throw new Error("Could not load reports.");
  const reports = await response.json();
  lastStatuses = new Map(reports.map((report) => [report.id, report.status]));
  const rendered = JSON.stringify(reports);
  if (rendered === lastRendered) return reports;
  lastRendered = rendered;
  reportCount.textContent = reports.length;
  const latestFix = reports.find((report) => report.status === "fixed" && report.commit_sha);
  undoButton.disabled = !latestFix;
  reportList.innerHTML = reports.length ? reports.map((report) => `
    <article class="report-item">
      <span class="report-note">${escapeHtml(report.note)}</span>
      <span class="status-tag status-${escapeHtml(report.status)}">${escapeHtml(statusName(report.status))}</span>
      ${report.explanation ? `<span class="report-explanation">${escapeHtml(report.explanation)}</span>` : ""}
      ${report.agent_output ? `<span class="report-explanation"><b>Agent:</b> ${escapeHtml(report.agent_output)}</span>` : ""}
    </article>`).join("") : '<p class="empty-state">No bug reports yet. Try one of the demo cases below.</p>';
  log.innerHTML = reports.some((report) => report.status !== "not_fixed" || report.agent_output)
    ? reports.map((report) => `
      <article class="log-entry">
        <b>Report:</b> ${escapeHtml(report.note)}<br>
        ${report.prompt ? `<b>Prompt sent:</b><pre>${escapeHtml(report.prompt)}</pre>` : ""}
        <span>${escapeHtml(statusName(report.status))} · ${escapeHtml(report.created_at)}</span>
        ${report.agent_output ? `<b>Agent response / diagnostics:</b><pre>${escapeHtml(report.agent_output)}</pre>` : ""}
        ${report.explanation ? `<p>${escapeHtml(report.explanation)}</p>` : ""}
      </article>`).join("")
    : '<p class="empty-state">Agent exchanges will appear here.</p>';
  return reports;
}

// Watches every unfinished report, so it also resumes after a page reload.
async function pollReports() {
  pollTimer = null;
  let active = true;
  try {
    const before = lastStatuses;
    const reports = await refreshReports();
    active = reports.some((report) => ["waiting", "working"].includes(report.status));
    const finished = reports.filter((report) =>
      ["waiting", "working"].includes(before.get(report.id)) &&
      !["waiting", "working"].includes(report.status));
    if (finished.some((report) => report.status === "fixed")) {
      document.querySelector("#demo-frame").contentWindow.location.reload();
      showToast("Fix verified. The demo page has reloaded.");
    } else if (finished.length) {
      showToast("Not fixed. See the report for the reason.");
    }
  } catch {
    // The server may be briefly unavailable; keep trying.
  }
  if (active) startPolling();
}

function startPolling() {
  if (!pollTimer) pollTimer = window.setTimeout(pollReports, 1500);
}

undoButton.addEventListener("click", async () => {
  undoButton.disabled = true;
  const response = await fetch("/api/undo", { method: "POST" });
  const result = await response.json();
  if (!response.ok) {
    showToast(result.error || "Undo failed.");
    lastRendered = "";
    await refreshReports();
    return;
  }
  document.querySelector("#demo-frame").contentWindow.location.reload();
  await refreshReports();
  showToast("Last fix undone and recorded in Git.");
});

refreshReports()
  .catch(() => showToast("Could not load reports."))
  .finally(startPolling);
