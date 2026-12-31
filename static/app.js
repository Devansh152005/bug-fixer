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
const demoFrame = document.querySelector("#demo-frame");
const textSelectors = JSON.parse(canvas.dataset.textSelectors);
const CAPTURE_SCALE = 2;
let textBoxes = [];
let strokes = [];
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

// Captures what is visible in this tab. The pages are drawn from their own HTML and
// CSS, so the browser never has to ask for screen sharing permission.
async function capturePage() {
  const site = demoFrame.contentDocument;
  if (!site?.body) throw new Error("The demo page has not loaded yet. Try again.");
  const view = document.documentElement;
  const screenshot = document.createElement("canvas");
  screenshot.width = view.clientWidth * CAPTURE_SCALE;
  screenshot.height = view.clientHeight * CAPTURE_SCALE;
  const drawing2d = screenshot.getContext("2d");
  drawing2d.scale(CAPTURE_SCALE, CAPTURE_SCALE);
  drawing2d.drawImage(await renderVisible(document), 0, 0);
  // The drawn page can't contain a live frame, so draw the basket site over its place.
  const frame = demoFrame.getBoundingClientRect();
  drawing2d.save();
  drawing2d.beginPath();
  drawing2d.roundRect(frame.left, frame.top, frame.width, frame.height, 12);
  drawing2d.clip();
  drawing2d.drawImage(await renderVisible(site), frame.left, frame.top);
  drawing2d.restore();
  screenshot.toDataURL(); // Fails here, not on send, if the browser blocks reading it.
  return {
    screenshot,
    boxes: [...findTextBoxes(document, 0, 0), ...findTextBoxes(site, frame.left, frame.top)]
  };
}

// Returns an image of the part of a page that is scrolled into view.
async function renderVisible(page) {
  const view = page.documentElement;
  const { clientWidth: width, clientHeight: height } = view;
  const { scrollX, scrollY } = page.defaultView;
  const copy = view.cloneNode(true);
  copy.querySelectorAll("script, link, dialog, .toast").forEach((node) => node.remove());
  // Frames take up no space inside an SVG, so keep their place with an empty block.
  const frames = page.querySelectorAll("iframe");
  copy.querySelectorAll("iframe").forEach((node, index) => {
    const space = page.createElement("div");
    space.style.height = `${frames[index].offsetHeight}px`;
    node.replaceWith(space);
  });
  copy.querySelector("#capture-button")?.removeAttribute("disabled");
  const style = page.createElement("style");
  style.textContent = [...page.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join("\n");
  copy.querySelector("head").append(style);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<foreignObject x="${-scrollX}" y="${-scrollY}" width="${width}" height="${view.scrollHeight}">` +
    `${new XMLSerializer().serializeToString(copy)}</foreignObject></svg>`;
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error("Could not capture the page. Choose a screenshot instead."));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  return image;
}

// Where each visible piece of text sits on the screenshot, and the selector that
// colors it. Selectors on the Patchwork page itself start with "patchwork:".
function findTextBoxes(page, offsetX, offsetY) {
  const boxes = [];
  const { clientWidth, clientHeight } = page.documentElement;
  const onPatchwork = page === document;
  const known = onPatchwork ? textSelectors.patchwork : textSelectors.demo;
  const walker = page.createTreeWalker(page.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.data.trim()) continue;
    let selector = null;
    for (let element = node.parentElement; element && !selector; element = element.parentElement) {
      // The longest match is the most specific one, such as ".completed .item-copy strong".
      selector = known.filter((item) => element.matches(item))
        .sort((a, b) => b.length - a.length)[0];
    }
    if (!selector) continue;
    const range = page.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (!rect.width || !rect.height || rect.bottom <= 0 || rect.right <= 0 ||
          rect.top >= clientHeight || rect.left >= clientWidth) continue;
      boxes.push({
        selector: onPatchwork ? `patchwork:${selector}` : selector,
        left: (rect.left + offsetX) * CAPTURE_SCALE,
        top: (rect.top + offsetY) * CAPTURE_SCALE,
        right: (rect.right + offsetX) * CAPTURE_SCALE,
        bottom: (rect.bottom + offsetY) * CAPTURE_SCALE
      });
    }
  }
  return boxes;
}

// Text that a stroke mostly surrounds or crosses; otherwise the closest text to it.
function markedSelectors() {
  const marked = new Set();
  for (const stroke of strokes) {
    const covered = (box, margin) => {
      const width = Math.min(box.right, stroke.right + margin) - Math.max(box.left, stroke.left - margin);
      const height = Math.min(box.bottom, stroke.bottom + margin) - Math.max(box.top, stroke.top - margin);
      if (width <= 0 || height <= 0) return 0;
      return width * height / ((box.right - box.left) * (box.bottom - box.top));
    };
    const inside = textBoxes.filter((box) => covered(box, 0) >= 0.5);
    if (inside.length) {
      inside.forEach((box) => marked.add(box.selector));
      continue;
    }
    // An underline or a dot covers little of the text, so allow a small margin.
    const [nearest] = textBoxes
      .map((box) => ({ box, share: covered(box, 8 * CAPTURE_SCALE) }))
      .filter(({ share }) => share > 0)
      .sort((a, b) => b.share - a.share);
    if (nearest) marked.add(nearest.box.selector);
  }
  return [...marked];
}

function openReportDialog(image, boxes = []) {
  textBoxes = boxes;
  strokes = [];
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
    const { screenshot, boxes } = await capturePage();
    openReportDialog(screenshot, boxes);
  } catch (error) {
    uploadButton.hidden = false;
    showToast(error.message || "Could not capture the page.");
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
  strokes.push({ left: point.x, right: point.x, top: point.y, bottom: point.y });
  context.beginPath();
  context.moveTo(point.x, point.y);
  context.strokeStyle = "#ef4e36";
  context.lineWidth = Math.max(4, canvas.width / 450);
  context.lineCap = "round";
  context.lineJoin = "round";
});
canvas.addEventListener("pointermove", (event) => {
  if (!drawing) return;
  const point = pointerPosition(event);
  const stroke = strokes[strokes.length - 1];
  stroke.left = Math.min(stroke.left, point.x);
  stroke.right = Math.max(stroke.right, point.x);
  stroke.top = Math.min(stroke.top, point.y);
  stroke.bottom = Math.max(stroke.bottom, point.y);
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
      body: JSON.stringify({
        note, image: canvas.toDataURL("image/png"), marked: markedSelectors()
      })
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
      reloadStyles();
      showToast("Fix verified. The page now shows the change.");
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

// Shows a finished change on both the basket site and this page.
function reloadStyles() {
  demoFrame.contentWindow.location.reload();
  document.querySelector("#patchwork-colors").href = `/patchwork-colors.css?${Date.now()}`;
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
  reloadStyles();
  await refreshReports();
  showToast("Last fix undone and recorded in Git.");
});

refreshReports()
  .catch(() => showToast("Could not load reports."))
  .finally(startPolling);
