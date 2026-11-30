// ============================================================
// ExamFormKit - App Logic (extracted + improved from inline <script>)
// ============================================================

const DEFAULT_THUMB = { w: 240, h: 240, minKb: 20, maxKb: 50, dpi: 200 };
const DEFAULT_DECL  = { w: 800, h: 400, minKb: 50, maxKb: 100, dpi: 200 };

const DOC_LABELS = {
  photo: "Photo",
  enSign: "English Signature",
  hiSign: "Hindi Signature",
  thumb: "Left Thumb",
  decl: "Declaration"
};

let activeExam = null;
let activeDoc = "photo";
let cropper = null;
let faceDetectionRunId = 0;
let mediaPipeFaceDetectorPromise = null;
let mediaPipeImageSegmenterPromise = null;
let currentPhotoOriginalSrc = "";
let currentPhotoWhiteBgSrc = "";
let whiteBgApplied = false;
let whiteBgProcessing = false;
let whiteBgRunId = 0;
let finalBlobUrl = null;
let origFileText = "";
let currentUnit = "px";
const readyKit = {};

const processingOverlay = document.createElement("div");
processingOverlay.className = "processing-overlay";
processingOverlay.innerHTML = `
  <div class="processing-spinner"></div>
  <div id="processingMsg" class="text-sm font-medium">Process ho raha hai...</div>
`;
document.body.appendChild(processingOverlay);

const whiteBgButton = document.createElement("button");
whiteBgButton.type = "button";
whiteBgButton.className = "hidden white-bg-button";
whiteBgButton.textContent = "White BG";
whiteBgButton.setAttribute("aria-pressed", "false");
document.getElementById("autoFaceFitBtn").after(whiteBgButton);

const whiteBgStatus = document.createElement("p");
whiteBgStatus.className = "hidden white-bg-status";
whiteBgStatus.setAttribute("role", "status");
whiteBgStatus.setAttribute("aria-live", "polite");
document.getElementById("faceAutoStatus").after(whiteBgStatus);

function showProcessing(msg = "Process ho raha hai...") {
  document.getElementById("processingMsg").textContent = msg;
  processingOverlay.style.display = "flex";
}
function hideProcessing() {
  processingOverlay.style.display = "none";
}

function scrollBehavior() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  return (bytes / 1024).toFixed(1) + " KB";
}

function toPixels(val, unit, dpi) {
  const n = parseFloat(val) || 0;
  if (unit === "cm") return Math.round((n * dpi) / 2.54);
  if (unit === "mm") return Math.round((n * dpi) / 25.4);
  if (unit === "in") return Math.round(n * dpi);
  return Math.round(n);
}

function fromPixels(px, unit, dpi) {
  if (unit === "cm") return +((px * 2.54) / dpi).toFixed(2);
  if (unit === "mm") return +((px * 25.4) / dpi).toFixed(1);
  if (unit === "in") return +(px / dpi).toFixed(2);
  return Math.round(px);
}

function getTargetPixels() {
  const dpi = parseInt(document.getElementById("inDpi").value) || 200;
  const w = Math.max(10, toPixels(document.getElementById("inW").value, currentUnit, dpi));
  const h = Math.max(10, toPixels(document.getElementById("inH").value, currentUnit, dpi));
  return { w, h, dpi };
}

const EXAMS = [
  { id: "bpsc", name: "BPSC (CCE / TRE / AE)", tags: "bihar bpsc teacher tre 71st 72nd", photo: { w: 250, h: 250, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 220, h: 100, minKb: 10, maxKb: 20, dpi: 200 }, hiSign: { w: 220, h: 100, minKb: 10, maxKb: 20, dpi: 200 } },
  { id: "bssc", name: "BSSC (Inter / CGL / Steno)", tags: "bihar bssc steno cgl inter level", photo: { w: 200, h: 230, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 }, hiSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 } },
  { id: "csbc", name: "CSBC Bihar Police Constable", tags: "bihar police constable special branch driver", photo: { w: 350, h: 450, minKb: 15, maxKb: 100, dpi: 200 }, enSign: { w: 350, h: 100, minKb: 15, maxKb: 50, dpi: 200 }, hiSign: { w: 350, h: 100, minKb: 15, maxKb: 50, dpi: 200 } },
  { id: "bpssc", name: "BPSSC Bihar Police SI (Daroga)", tags: "bihar daroga si asi sub inspector", photo: { w: 200, h: 230, minKb: 15, maxKb: 25, dpi: 200 }, enSign: { w: 220, h: 100, minKb: 10, maxKb: 25, dpi: 200 }, hiSign: { w: 220, h: 100, minKb: 10, maxKb: 25, dpi: 200 } },
  { id: "btsc", name: "BTSC (ANM / JE / Pharmacist)", tags: "bihar btsc anm dresser dentist je", photo: { w: 200, h: 230, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 }, hiSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 } },
  { id: "bihar-civil-court", name: "Bihar Civil Court (Clerk / Peon)", tags: "bihar civil court clerk peon steno", photo: { w: 200, h: 230, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 }, hiSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 } },
  { id: "bseb", name: "Bihar Board (STET / D.El.Ed / BSEB)", tags: "bihar board bseb stet deled matric inter", photo: { w: 200, h: 230, minKb: 20, maxKb: 100, dpi: 200 }, enSign: { w: 200, h: 60, minKb: 10, maxKb: 50, dpi: 200 }, hiSign: { w: 200, h: 60, minKb: 10, maxKb: 50, dpi: 200 } },
  { id: "beltron", name: "Bihar BELTRON (DEO / Steno)", tags: "bihar beltron bsedc deo programmer", photo: { w: 200, h: 230, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 }, hiSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 } },
  { id: "patna-hc", name: "Patna High Court (Assistant / Mazdoor)", tags: "bihar patna high court assistant", photo: { w: 200, h: 230, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 }, hiSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 } },
  { id: "ssc", name: "SSC (CGL / CHSL / GD / MTS)", tags: "central ssc gd mts cgl chsl cpo", photo: { w: 276, h: 354, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 472, h: 157, minKb: 10, maxKb: 20, dpi: 200 }, hiSign: { w: 472, h: 157, minKb: 10, maxKb: 20, dpi: 200 } },
  { id: "rrb", name: "Railway (RRB NTPC / Group D / ALP)", tags: "railway rrb ntpc alp technician group d", photo: { w: 276, h: 354, minKb: 30, maxKb: 70, dpi: 200 }, enSign: { w: 140, h: 60, minKb: 30, maxKb: 70, dpi: 200 }, hiSign: { w: 140, h: 60, minKb: 30, maxKb: 70, dpi: 200 } },
  { id: "upsc", name: "UPSC (CSE / NDA / CDS)", tags: "ias ips upsc nda cds capf", photo: { w: 350, h: 350, minKb: 20, maxKb: 300, dpi: 200 }, enSign: { w: 350, h: 350, minKb: 20, maxKb: 300, dpi: 200 }, hiSign: { w: 350, h: 350, minKb: 20, maxKb: 300, dpi: 200 } },
  { id: "ibps", name: "Banking (IBPS / SBI PO & Clerk)", tags: "bank sbi ibps rrb po clerk rbi", photo: { w: 200, h: 230, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 140, h: 60, minKb: 10, maxKb: 20, dpi: 200 }, hiSign: { w: 140, h: 60, minKb: 10, maxKb: 20, dpi: 200 } },
  { id: "ctet", name: "CTET / KVS / NVS", tags: "teacher ctet kvs nvs cbse", photo: { w: 276, h: 354, minKb: 10, maxKb: 100, dpi: 200 }, enSign: { w: 276, h: 118, minKb: 3, maxKb: 30, dpi: 200 }, hiSign: { w: 276, h: 118, minKb: 3, maxKb: 30, dpi: 200 } },
  { id: "dsssb", name: "DSSSB (Delhi PRT / TGT / MTS)", tags: "delhi dsssb mts clerk teacher", photo: { w: 480, h: 672, minKb: 50, maxKb: 300, dpi: 200 }, enSign: { w: 140, h: 110, minKb: 10, maxKb: 40, dpi: 200 }, hiSign: { w: 140, h: 110, minKb: 10, maxKb: 40, dpi: 200 } },
  { id: "up-police", name: "UP Police (Constable / SI)", tags: "up police constable daroga si upprpb", photo: { w: 276, h: 354, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 276, h: 118, minKb: 5, maxKb: 20, dpi: 200 }, hiSign: { w: 276, h: 118, minKb: 5, maxKb: 20, dpi: 200 } },
  { id: "uppsc", name: "UPPSC / UPSSSC PET", tags: "up uppsc upsssc pet ro aro pcs", photo: { w: 276, h: 354, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 276, h: 118, minKb: 10, maxKb: 30, dpi: 200 }, hiSign: { w: 276, h: 118, minKb: 10, maxKb: 30, dpi: 200 } },
  { id: "jssc", name: "JSSC / JPSC (Jharkhand)", tags: "jharkhand jssc jpsc cgl police", photo: { w: 200, h: 230, minKb: 20, maxKb: 50, dpi: 200 }, enSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 }, hiSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 } },
  { id: "agniveer-army", name: "Indian Army Agniveer", tags: "army agniveer gd clerk rally", photo: { w: 200, h: 230, minKb: 5, maxKb: 20, dpi: 200 }, enSign: { w: 140, h: 60, minKb: 5, maxKb: 10, dpi: 200 }, hiSign: { w: 140, h: 60, minKb: 5, maxKb: 10, dpi: 200 } },
  { id: "agniveer-af", name: "Airforce Agniveer Vayu / AFCAT", tags: "airforce agniveer vayu afcat navy", photo: { w: 276, h: 354, minKb: 10, maxKb: 50, dpi: 200 }, enSign: { w: 276, h: 118, minKb: 10, maxKb: 50, dpi: 200 }, hiSign: { w: 276, h: 118, minKb: 10, maxKb: 50, dpi: 200 } },
  { id: "neet", name: "NEET UG / JEE Main (NTA)", tags: "nta neet jee main entrance", photo: { w: 276, h: 354, minKb: 10, maxKb: 200, dpi: 200 }, enSign: { w: 275, h: 118, minKb: 4, maxKb: 30, dpi: 200 }, hiSign: { w: 275, h: 118, minKb: 4, maxKb: 30, dpi: 200 } },
  { id: "cuet", name: "CUET UG / PG & GATE", tags: "cuet gate nta iit university", photo: { w: 276, h: 354, minKb: 10, maxKb: 200, dpi: 200 }, enSign: { w: 275, h: 118, minKb: 4, maxKb: 30, dpi: 200 }, hiSign: { w: 275, h: 118, minKb: 4, maxKb: 30, dpi: 200 } },
  { id: "ignou", name: "IGNOU Admission / Exam", tags: "ignou distance mba ba ma admission", photo: { w: 200, h: 230, minKb: 10, maxKb: 100, dpi: 200 }, enSign: { w: 200, h: 60, minKb: 10, maxKb: 100, dpi: 200 }, hiSign: { w: 200, h: 60, minKb: 10, maxKb: 100, dpi: 200 } },
  { id: "pan", name: "PAN Card (NSDL / UTIITSL)", tags: "pan nsdl uti card income tax", photo: { w: 213, h: 213, minKb: 10, maxKb: 30, dpi: 300 }, enSign: { w: 444, h: 205, minKb: 10, maxKb: 60, dpi: 300 }, hiSign: { w: 444, h: 205, minKb: 10, maxKb: 60, dpi: 300 } },
  { id: "parivahan", name: "Driving Licence (Parivahan / Sarathi)", tags: "dl driving licence sarathi parivahan passport", photo: { w: 200, h: 230, minKb: 10, maxKb: 20, dpi: 200 }, enSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 }, hiSign: { w: 200, h: 60, minKb: 10, maxKb: 20, dpi: 200 } }
];

const EXAM_OFFICIAL_SOURCES = {
  bpsc: { links: [{ label: "BPSC official site", url: "https://bpsc.bihar.gov.in/" }] },
  bssc: { links: [{ label: "BSSC official site", url: "https://bssc.bihar.gov.in/" }] },
  csbc: { links: [{ label: "CSBC official site", url: "https://csbc.bihar.gov.in/" }] },
  bpssc: { links: [{ label: "BPSSC official site", url: "https://bpssc.bihar.gov.in/" }] },
  btsc: { links: [{ label: "BTSC official site", url: "https://btsc.bihar.gov.in/" }] },
  "bihar-civil-court": { links: [{ label: "Patna High Court / Civil Court notices", url: "https://patnahighcourt.gov.in/" }] },
  bseb: { links: [{ label: "Bihar Board official portal", url: "https://biharboardonline.bihar.gov.in/" }] },
  beltron: { links: [{ label: "BELTRON official site", url: "https://www.bsedc.bihar.gov.in/" }] },
  "patna-hc": { links: [{ label: "Patna High Court official site", url: "https://patnahighcourt.gov.in/" }] },
  ssc: { links: [{ label: "SSC official site", url: "https://ssc.gov.in/" }] },
  rrb: { links: [{ label: "RRB application portal", url: "https://www.rrbapply.gov.in/" }] },
  upsc: { links: [{ label: "UPSC official site", url: "https://upsc.gov.in/" }] },
  ibps: { links: [{ label: "IBPS official site", url: "https://www.ibps.in/" }] },
  ctet: { links: [{ label: "CTET official site", url: "https://ctet.nic.in/" }] },
  dsssb: { links: [{ label: "DSSSB official site", url: "https://dsssb.delhi.gov.in/" }] },
  "up-police": { links: [{ label: "UP Police Recruitment Board", url: "https://uppbpb.gov.in/" }] },
  uppsc: { links: [
    { label: "UPPSC official site", url: "https://uppsc.up.nic.in/" },
    { label: "UPSSSC PET official site", url: "https://upsssc.gov.in/" }
  ] },
  jssc: { links: [
    { label: "JSSC official site", url: "https://jssc.nic.in/" },
    { label: "JPSC official site", url: "https://jpsc.gov.in/" }
  ] },
  "agniveer-army": { links: [{ label: "Indian Army recruitment portal", url: "https://joinindianarmy.nic.in/" }] },
  "agniveer-af": { links: [{ label: "Agniveer Vayu official portal", url: "https://agnipathvayu.cdac.in/" }] },
  neet: { links: [{ label: "NTA official site", url: "https://nta.ac.in/" }] },
  cuet: { links: [{ label: "CUET official site", url: "https://cuet.nta.nic.in/" }] },
  ignou: { links: [{ label: "IGNOU official site", url: "https://ignou.ac.in/" }] },
  pan: { links: [{ label: "Income Tax Department", url: "https://www.incometax.gov.in/iec/foportal/" }] },
  parivahan: { links: [{ label: "Parivahan official portal", url: "https://parivahan.gov.in/" }] }
};

function updatePresetSource() {
  const link = document.getElementById("examOfficialSite");
  const officialSource = activeExam && EXAM_OFFICIAL_SOURCES[activeExam.id]?.links?.[0];
  if (!link || !officialSource) return;

  const shortName = officialSource.label
    .split("/")[0]
    .replace(/\b(?:official|application|recruitment)\b/gi, "")
    .replace(/\b(?:portal|site)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  link.href = officialSource.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = `${shortName || "Official"} site ↗`;
}

function renderExamList(filter = "") {
  const q = filter.trim().toLowerCase();
  const examGrid = document.getElementById("examGrid");
  const examNoMatch = document.getElementById("examNoMatch");
  examGrid.innerHTML = "";
  const matches = EXAMS.filter(e => (e.name + " " + e.tags).toLowerCase().includes(q));
  examNoMatch.classList.toggle("hidden", matches.length > 0);
  matches.forEach(exam => {
    const btn = document.createElement("button");
    btn.type = "button";
    const isSel = exam.id === (activeExam ? activeExam.id : null);
    btn.className = `px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${isSel ? "bg-blue-600 text-white border-blue-600 shadow-sm" : "bg-white text-slate-700 border-slate-200 hover:bg-blue-50"}`;
    btn.textContent = exam.name;
    btn.onclick = () => {
      document.getElementById("examSearch").value = "";
      selectExam(exam.id);
      document.getElementById("examDrawer").classList.add("hidden");
      document.getElementById("toggleExamDrawer").setAttribute("aria-expanded", "false");
      document.getElementById("examToggleLabel").textContent = "Exam badlein";
    };
    examGrid.appendChild(btn);
  });
}

function selectExam(id) {
  const nextExam = EXAMS.find(e => e.id === id) || EXAMS[0];
  if (activeExam && activeExam.id !== nextExam.id) resetWorkspace();
  activeExam = nextExam;
  try { window.history.replaceState({}, "", `${window.location.pathname}?exam=${activeExam.id}`); } catch (e) {}
  if (!document.body.dataset.exam) {
    document.title = `${activeExam.name} Photo & Signature Resizer - ExamFormKit`;
  }
  document.getElementById("activeExamTitle").textContent = activeExam.name;
  updatePresetSource();
  loadPresetToInputs();
  renderExamList(document.getElementById("examSearch").value);
  updateZipBar();
}

function loadPresetToInputs() {
  const spec = activeExam[activeDoc] || (activeDoc === "thumb" ? DEFAULT_THUMB : DEFAULT_DECL);
  currentUnit = "px";
  document.getElementById("inUnit").value = "px";
  document.querySelectorAll(".unit-lbl").forEach(el => el.textContent = "px");
  document.getElementById("inW").value = spec.w;
  document.getElementById("inH").value = spec.h;
  document.getElementById("inMinKb").value = spec.minKb;
  document.getElementById("inMaxKb").value = spec.maxKb;
  document.getElementById("inDpi").value = spec.dpi;
  updateSpecDisplay();
  updateCropperRatio();
}

function updateSpecDisplay() {
  const { w, h, dpi } = getTargetPixels();
  const fmtText = document.getElementById("inFormat").value === "image/png" ? "PNG" : "JPG";
  document.getElementById("specDim").textContent = `${w} × ${h} px`;
  document.getElementById("specKb").textContent = `${document.getElementById("inMinKb").value}–${document.getElementById("inMaxKb").value} KB`;
  document.getElementById("specDpi").textContent = `${dpi}`;
  document.getElementById("specFormat").textContent = fmtText;
  document.getElementById("dopBox").classList.toggle("hidden", activeDoc !== "photo");
  document.getElementById("scanBox").classList.toggle("hidden", activeDoc === "photo");
}

function showMobileDownloadBar() {
  const bar = document.getElementById("mobileDownloadBar");
  if (!bar) return;
  bar.classList.remove("hidden");
  document.body.classList.add("has-mobile-download-bar");
}

function hideMobileDownloadBar() {
  document.getElementById("mobileDownloadBar")?.classList.add("hidden");
  document.body.classList.remove("has-mobile-download-bar");
}

function resetWorkspace() {
  faceDetectionRunId += 1;
  if (cropper) { cropper.destroy(); cropper = null; }
  document.getElementById("fileInput").value = "";
  document.getElementById("uploadBox").classList.remove("hidden");
  document.getElementById("cropSection").classList.add("hidden");
  document.getElementById("resultArea").classList.add("hidden");
  hideMobileDownloadBar();
  document.getElementById("uploadPromptText").textContent = `${DOC_LABELS[activeDoc]} Upload Karein`;
  document.getElementById("faceAutoStatus").classList.add("hidden");
  updateAutoFaceControlsVisibility();
}

function updateZipBar() {
  const currentExamId = activeExam?.id;
  const entries = Object.entries(readyKit).filter(([, item]) => item.examId === currentExamId);
  const bar = document.getElementById("zipKitBar");
  const shareButton = document.getElementById("shareZipBtn");
  if (shareButton) {
    shareButton.classList.add("hidden");
    shareButton.onclick = null;
  }
  if (entries.length === 0) { bar.classList.add("hidden"); return; }

  bar.classList.remove("hidden");
  document.getElementById("zipCount").textContent = entries.length;
  const readyDocs = new Set(entries.map(([, item]) => item.docKey));
  const tagsEl = document.getElementById("zipItemTags");
  tagsEl.replaceChildren();
  Object.entries(DOC_LABELS).forEach(([docKey, label]) => {
    const span = document.createElement("span");
    const isReady = readyDocs.has(docKey);
    span.className = `kit-progress-item ${isReady ? "is-ready" : "is-pending"}`;
    span.setAttribute("role", "listitem");
    span.textContent = `${label} · ${isReady ? "ready" : "baaki"}`;
    tagsEl.appendChild(span);
  });
}

document.getElementById("clearKitBtn").onclick = () => {
  const currentExamId = activeExam?.id;
  Object.entries(readyKit).forEach(([key, item]) => {
    if (item.examId === currentExamId) delete readyKit[key];
  });
  updateZipBar();
};

document.getElementById("downloadZipBtn").onclick = async () => {
  showProcessing("ZIP taiyar ho raha hai...");
  const zip = new JSZip();
  Object.values(readyKit)
    .filter(item => item.examId === activeExam?.id)
    .forEach(item => zip.file(item.filename, item.blob));
  try {
    const content = await zip.generateAsync({ type: "blob" });
    const filename = `${(activeExam ? activeExam.id : "exam")}_Form_Kit_ExamFormKit.zip`;
    const url = URL.createObjectURL(content);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    configureFileShare("shareZipBtn", () => content, () => filename);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } finally {
    hideProcessing();
  }
};


function updateCropperRatio() {
  if (!cropper) return;
  const { w, h } = getTargetPixels();
  const useDop = shouldUseDopStrip();
  const drawH = useDop ? h - Math.round(h * 0.18) : h;
  cropper.setAspectRatio(w / drawH);
}

function updateAutoFaceControlsVisibility() {
  const button = document.getElementById("autoFaceFitBtn");
  const status = document.getElementById("faceAutoStatus");
  button.classList.toggle("hidden", activeDoc !== "photo");
  whiteBgButton.classList.toggle("hidden", activeDoc !== "photo");
  whiteBgButton.disabled = whiteBgProcessing;
  if (activeDoc !== "photo") {
    status.classList.add("hidden");
    whiteBgStatus.classList.add("hidden");
    whiteBgRunId += 1;
    whiteBgProcessing = false;
  }
}

function normalizeFaceBox(face, image) {
  const box = face && face.boundingBox ? face.boundingBox : face;
  if (!box) return null;

  const x = Number(box.x ?? box.originX);
  const y = Number(box.y ?? box.originY);
  const width = Number(box.width);
  const height = Number(box.height);
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;

  const left = Math.max(0, x);
  const top = Math.max(0, y);
  const right = Math.min(image.naturalWidth, x + width);
  const bottom = Math.min(image.naturalHeight, y + height);
  return right > left && bottom > top ? { x: left, y: top, width: right - left, height: bottom - top } : null;
}

async function loadMediaPipeFaceDetector() {
  if (!mediaPipeFaceDetectorPromise) {
    mediaPipeFaceDetectorPromise = (async () => {
      const vision = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs");
      const files = await vision.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm");
      return vision.FaceDetector.createFromOptions(files, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
          delegate: "CPU"
        },
        runningMode: "IMAGE",
        minDetectionConfidence: 0.5
      });
    })().catch(error => {
      mediaPipeFaceDetectorPromise = null;
      throw error;
    });
  }
  return mediaPipeFaceDetectorPromise;
}

async function loadMediaPipeImageSegmenter() {
  if (!mediaPipeImageSegmenterPromise) {
    mediaPipeImageSegmenterPromise = (async () => {
      const vision = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs");
      const files = await vision.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm");
      return vision.ImageSegmenter.createFromOptions(files, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite",
          delegate: "CPU"
        },
        runningMode: "IMAGE",
        outputCategoryMask: false,
        outputConfidenceMasks: true
      });
    })().catch(error => {
      mediaPipeImageSegmenterPromise = null;
      throw error;
    });
  }
  return mediaPipeImageSegmenterPromise;
}

function withTimeout(promise, timeoutMs) {
  let timeoutId;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timeoutId = window.setTimeout(() => reject(new Error("Background model timeout")), timeoutMs);
    })
  ]).finally(() => window.clearTimeout(timeoutId));
}

async function createWhiteBackgroundSource(source) {
  const image = await loadImageObj(source);
  if (!image) throw new Error("Photo could not be loaded for segmentation.");

  const segmenter = await withTimeout(loadMediaPipeImageSegmenter(), 25000);
  const result = segmenter.segment(image);
  try {
    const masks = result.confidenceMasks || [];
    const labels = segmenter.getLabels?.() || [];
    const personLabelIndex = labels.findIndex(label => /person|foreground/i.test(label));
    const maskIndex = personLabelIndex >= 0 ? personLabelIndex : (masks.length > 1 ? 1 : 0);
    const personMask = masks[maskIndex];
    if (!personMask) throw new Error("No foreground mask returned.");

    const maskWidth = personMask.width;
    const maskHeight = personMask.height;
    const confidence = personMask.getAsFloat32Array();
    if (!maskWidth || !maskHeight || confidence.length !== maskWidth * maskHeight) {
      throw new Error("Invalid foreground mask returned.");
    }

    let peakConfidence = 0;
    for (let index = 0; index < confidence.length; index += 1) {
      if (confidence[index] > peakConfidence) peakConfidence = confidence[index];
    }
    if (peakConfidence < 0.2) throw new Error("No clear foreground detected.");

    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = maskWidth;
    maskCanvas.height = maskHeight;
    const maskContext = maskCanvas.getContext("2d");
    if (!maskContext) throw new Error("Foreground mask canvas is unavailable.");
    const maskPixels = maskContext.createImageData(maskWidth, maskHeight);
    for (let index = 0; index < confidence.length; index += 1) {
      const probability = Math.min(1, Math.max(0, confidence[index] || 0));
      const normalized = Math.min(1, Math.max(0, (probability - 0.2) / 0.58));
      const alpha = normalized * normalized * (3 - 2 * normalized);
      const pixelOffset = index * 4;
      maskPixels.data[pixelOffset] = 255;
      maskPixels.data[pixelOffset + 1] = 255;
      maskPixels.data[pixelOffset + 2] = 255;
      maskPixels.data[pixelOffset + 3] = Math.round(alpha * 255);
    }
    maskContext.putImageData(maskPixels, 0, 0);

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo canvas is unavailable.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = "destination-in";
    context.drawImage(maskCanvas, 0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = "source-over";
    return canvas.toDataURL("image/jpeg", 0.95);
  } finally {
    result.close?.();
  }
}

function updateWhiteBgButton() {
  whiteBgButton.textContent = whiteBgApplied ? "Original BG" : "White BG";
  whiteBgButton.setAttribute("aria-pressed", String(whiteBgApplied));
  whiteBgButton.setAttribute(
    "aria-label",
    whiteBgApplied ? "Original background restore karein" : "Photo ka background safed karein"
  );
  whiteBgButton.disabled = whiteBgProcessing;
}

async function handleWhiteBackgroundClick() {
  if (activeDoc !== "photo" || !cropper || !currentPhotoOriginalSrc || whiteBgProcessing) return;

  if (whiteBgApplied) {
    const cropData = cropper.getData(true);
    whiteBgApplied = false;
    initializeMainPhotoCropper(currentPhotoOriginalSrc, { cropData });
    updateWhiteBgButton();
    whiteBgStatus.textContent = "Original background restore kar diya.";
    whiteBgStatus.classList.remove("hidden");
    return;
  }

  if (currentPhotoWhiteBgSrc) {
    const cropData = cropper.getData(true);
    whiteBgApplied = true;
    initializeMainPhotoCropper(currentPhotoWhiteBgSrc, { cropData });
    updateWhiteBgButton();
    whiteBgStatus.textContent = "Background white ho gaya. Original BG par click karke undo karein.";
    whiteBgStatus.classList.remove("hidden");
    return;
  }

  const runId = ++whiteBgRunId;
  const originalSource = currentPhotoOriginalSrc;
  whiteBgProcessing = true;
  updateWhiteBgButton();
  whiteBgStatus.textContent = "Background white ho raha hai...";
  whiteBgStatus.classList.remove("hidden");

  try {
    const resultSource = await withTimeout(createWhiteBackgroundSource(originalSource), 30000);
    if (runId !== whiteBgRunId || activeDoc !== "photo" || currentPhotoOriginalSrc !== originalSource) return;

    const cropData = cropper?.getData(true);
    currentPhotoWhiteBgSrc = resultSource;
    whiteBgApplied = true;
    initializeMainPhotoCropper(resultSource, { cropData });
    updateWhiteBgButton();
    whiteBgStatus.textContent = "Background white ho gaya. Original BG par click karke undo karein.";
  } catch (error) {
    console.warn("White background removal failed:", error);
    if (runId === whiteBgRunId) {
      whiteBgStatus.textContent = "White BG apply nahi ho saka. Could not detect subject, please try a different photo.";
    }
  } finally {
    if (runId === whiteBgRunId) {
      whiteBgProcessing = false;
      updateWhiteBgButton();
    }
  }
}

whiteBgButton.addEventListener("click", handleWhiteBackgroundClick);

async function detectPhotoFace(image) {
  if (typeof window.FaceDetector === "function") {
    try {
      const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      const faces = await detector.detect(image);
      return faces.length ? normalizeFaceBox(faces[0], image) : null;
    } catch (error) {
      // Unsupported native implementations fall through to the lazy-loaded detector.
    }
  }

  try {
    const detector = await loadMediaPipeFaceDetector();
    const result = detector.detect(image);
    return result.detections.length ? normalizeFaceBox(result.detections[0], image) : null;
  } catch (error) {
    return null;
  }
}

function rotateFacePoint(point, width, height, rotation) {
  if (rotation === 90) return { x: height - point.y, y: point.x };
  if (rotation === 180) return { x: width - point.x, y: height - point.y };
  if (rotation === 270) return { x: point.y, y: width - point.x };
  return point;
}

function applyAutoFaceCrop(face, image) {
  if (!cropper || activeDoc !== "photo") return false;

  const imageData = cropper.getImageData();
  const canvasData = cropper.getCanvasData();
  const naturalWidth = imageData.naturalWidth || image.naturalWidth;
  const naturalHeight = imageData.naturalHeight || image.naturalHeight;
  const rotation = ((Math.round((imageData.rotate || 0) / 90) * 90) % 360 + 360) % 360;
  const corners = [
    { x: face.x, y: face.y },
    { x: face.x + face.width, y: face.y },
    { x: face.x, y: face.y + face.height },
    { x: face.x + face.width, y: face.y + face.height }
  ].map(point => rotateFacePoint(point, naturalWidth, naturalHeight, rotation));
  const faceLeft = Math.min(...corners.map(point => point.x));
  const faceTop = Math.min(...corners.map(point => point.y));
  const faceRight = Math.max(...corners.map(point => point.x));
  const faceBottom = Math.max(...corners.map(point => point.y));
  const rotatedWidth = rotation % 180 ? naturalHeight : naturalWidth;
  const rotatedHeight = rotation % 180 ? naturalWidth : naturalHeight;
  const scaleX = canvasData.width / rotatedWidth;
  const scaleY = canvasData.height / rotatedHeight;
  const faceX = canvasData.left + faceLeft * scaleX;
  const faceY = canvasData.top + faceTop * scaleY;
  const faceWidth = (faceRight - faceLeft) * scaleX;
  const faceHeight = (faceBottom - faceTop) * scaleY;
  const { w, h } = getTargetPixels();
  const drawH = shouldUseDopStrip() ? h - Math.round(h * 0.18) : h;
  const aspectRatio = w / drawH;

  cropper.setAspectRatio(aspectRatio);
  let cropHeight = faceHeight / 0.27;
  let cropWidth = cropHeight * aspectRatio;
  const fitScale = Math.min(1, canvasData.width / cropWidth, canvasData.height / cropHeight);
  cropWidth *= fitScale;
  cropHeight *= fitScale;

  const left = Math.max(canvasData.left, Math.min(faceX + faceWidth / 2 - cropWidth / 2, canvasData.left + canvasData.width - cropWidth));
  const top = Math.max(canvasData.top, Math.min(faceY - cropHeight * 0.28, canvasData.top + canvasData.height - cropHeight));
  cropper.setCropBoxData({ left, top, width: cropWidth, height: cropHeight });
  const cropBox = cropper.getCropBoxData();
  return cropBox.width > 0 && cropBox.height > 0;
}

async function runAutoFaceFit(runId) {
  const status = document.getElementById("faceAutoStatus");
  status.classList.add("hidden");
  if (activeDoc !== "photo" || !cropper) return;

  const image = document.getElementById("cropImage");
  let timeoutId;
  const timeout = new Promise(resolve => {
    timeoutId = window.setTimeout(() => resolve(null), 3000);
  });
  const face = await Promise.race([detectPhotoFace(image), timeout]).catch(() => null);
  window.clearTimeout(timeoutId);

  if (!face || runId !== faceDetectionRunId || activeDoc !== "photo" || !cropper) return;
  try {
    if (applyAutoFaceCrop(face, image)) status.classList.remove("hidden");
  } catch (error) {
    status.classList.add("hidden");
  }
}


document.getElementById("toggleExamDrawer").onclick = () => {
  const drawer = document.getElementById("examDrawer");
  const isHidden = drawer.classList.toggle("hidden");
  document.getElementById("toggleExamDrawer").setAttribute("aria-expanded", String(!isHidden));
  document.getElementById("examToggleLabel").textContent = isHidden ? "Exam badlein" : "Band karein";
  if (!isHidden) document.getElementById("examSearch").focus();
};

document.getElementById("examSearch").addEventListener("input", (event) => {
  renderExamList(event.currentTarget.value);
});

document.getElementById("heroChooseExamBtn")?.addEventListener("click", () => {
  const drawer = document.getElementById("examDrawer");
  if (drawer.classList.contains("hidden")) document.getElementById("toggleExamDrawer").click();
  document.getElementById("activeExamTitle").scrollIntoView({ behavior: scrollBehavior(), block: "center" });
  document.getElementById("examSearch").focus({ preventScroll: true });
});

const modePhotoBtn = document.getElementById("modePhotoBtn");
const modePdfBtn = document.getElementById("modePdfBtn");
const photoModeSection = document.getElementById("photoModeSection");
document.getElementById("mobileDownloadBtn").onclick = () => document.getElementById("downloadBtn").click();
const pdfModeSection = document.getElementById("pdfModeSection");

modePhotoBtn.onclick = () => {
  photoModeSection.classList.remove("hidden");
  pdfModeSection.classList.add("hidden");
  modePhotoBtn.setAttribute("aria-pressed", "true");
  modePdfBtn.setAttribute("aria-pressed", "false");
  modePhotoBtn.className = "min-h-[42px] py-2 px-3 rounded-lg text-xs sm:text-sm font-bold bg-blue-600 text-white shadow-sm transition inline-flex items-center justify-center gap-1.5";
  modePdfBtn.className = "min-h-[42px] py-2 px-3 rounded-lg text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100 transition inline-flex items-center justify-center gap-1.5";
  if (!document.getElementById("resultArea").classList.contains("hidden")) showMobileDownloadBar();
};
modePdfBtn.onclick = () => {
  pdfModeSection.classList.remove("hidden");
  photoModeSection.classList.add("hidden");
  modePdfBtn.setAttribute("aria-pressed", "true");
  modePhotoBtn.setAttribute("aria-pressed", "false");
  modePdfBtn.className = "min-h-[42px] py-2 px-3 rounded-lg text-xs sm:text-sm font-bold bg-indigo-600 text-white shadow-sm transition inline-flex items-center justify-center gap-1.5";
  modePhotoBtn.className = "min-h-[42px] py-2 px-3 rounded-lg text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100 transition inline-flex items-center justify-center gap-1.5";
  hideMobileDownloadBar();
};

document.getElementById("heroPdfBtn")?.addEventListener("click", () => {
  modePdfBtn.click();
  pdfModeSection.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
});

const docTabRail = document.getElementById("docTabRail");
const docTabScroller = document.getElementById("docTabScroller");

function updateDocTabScrollCue() {
  if (!docTabRail || !docTabScroller) return;
  const maxScroll = Math.max(0, docTabScroller.scrollWidth - docTabScroller.clientWidth);
  docTabRail.dataset.overflow = String(maxScroll > 1);
  docTabRail.dataset.atStart = String(docTabScroller.scrollLeft <= 1);
  docTabRail.dataset.atEnd = String(docTabScroller.scrollLeft >= maxScroll - 1);
}

docTabScroller?.addEventListener("scroll", updateDocTabScrollCue, { passive: true });
window.addEventListener("resize", updateDocTabScrollCue);
requestAnimationFrame(updateDocTabScrollCue);

document.querySelectorAll(".doc-tab").forEach(btn => {
  btn.onclick = () => {
    if (activeDoc === btn.dataset.doc) return;
    activeDoc = btn.dataset.doc;
    document.querySelectorAll(".doc-tab").forEach(b => {
      b.className = b === btn
        ? "doc-tab min-h-[40px] shrink-0 px-3 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white shadow-sm inline-flex items-center gap-1.5"
        : "doc-tab min-h-[40px] shrink-0 px-3 py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 inline-flex items-center gap-1.5";
    });
    resetWorkspace();
    loadPresetToInputs();
    btn.scrollIntoView({ behavior: scrollBehavior(), block: "nearest", inline: "nearest" });
    requestAnimationFrame(updateDocTabScrollCue);
  };
});

document.getElementById("inUnit")?.addEventListener("change", function () {
  const dpi = parseInt(document.getElementById("inDpi").value) || 200;
  const pxW = toPixels(document.getElementById("inW").value, currentUnit, dpi);
  const pxH = toPixels(document.getElementById("inH").value, currentUnit, dpi);
  currentUnit = this.value;
  document.querySelectorAll(".unit-lbl").forEach(el => el.textContent = currentUnit);
  document.getElementById("inW").value = fromPixels(pxW, currentUnit, dpi);
  document.getElementById("inH").value = fromPixels(pxH, currentUnit, dpi);
  updateSpecDisplay();
});

[document.getElementById("inW"), document.getElementById("inH"), document.getElementById("inMinKb"), document.getElementById("inMaxKb"), document.getElementById("inDpi"), document.getElementById("inFormat")].forEach(el => {
  el.oninput = () => { updateSpecDisplay(); updateCropperRatio(); };
});

document.getElementById("enableDop")?.addEventListener("change", function () {
  document.getElementById("dopInputs").classList.toggle("hidden", !this.checked);
  updateCropperRatio();
});
document.getElementById("dopName")?.addEventListener("input", updateCropperRatio);
["dopDate", "includeDopDate"].forEach(id => {
  document.getElementById(id)?.addEventListener("change", updateCropperRatio);
});

document.getElementById("enableScan")?.addEventListener("change", function () {
  document.getElementById("scanSliderWrap").classList.toggle("hidden", !this.checked);
});
document.getElementById("scanThreshold").oninput = function () {
  document.getElementById("scanThresholdVal").textContent = this.value;
};
document.getElementById("toggleManualBtn").onclick = () => {
  document.getElementById("manualBox").classList.toggle("hidden");
};
document.getElementById("dopDate").value = new Date().toISOString().split("T")[0];

(function initUrlParam() {
  const urlParams = new URLSearchParams(window.location.search);
  const requestedExam = urlParams.get("exam") || document.body.dataset.exam;
  const paramExam = EXAMS.find(e => e.id === requestedExam);
  if (paramExam) { activeExam = paramExam; }
})();

function triggerFileSelect() {
  document.getElementById("fileInput").value = "";
  document.getElementById("fileInput").click();
}

const { isHeicImageFile, isSupportedImageFile } = window.ExamFormKitImageUtils;
let heicConverterPromise = null;

function loadHeicConverter() {
  if (typeof window.heic2any === "function") return Promise.resolve(window.heic2any);
  if (!heicConverterPromise) {
    heicConverterPromise = new Promise((resolve, reject) => {
      const converterScript = document.createElement("script");
      converterScript.src = "vendor/heic2any.min.js";
      converterScript.onload = () => {
        if (typeof window.heic2any === "function") resolve(window.heic2any);
        else reject(new Error("HEIC converter did not initialize"));
      };
      converterScript.onerror = () => {
        heicConverterPromise = null;
        reject(new Error("HEIC converter could not be loaded"));
      };
      document.head.appendChild(converterScript);
    });
  }
  return heicConverterPromise;
}

async function prepareImageFile(file) {
  if (!isHeicImageFile(file)) return file;
  const convertHeic = await loadHeicConverter();
  const converted = await convertHeic({ blob: file, toType: "image/jpeg", quality: 0.92 });
  const jpegBlob = Array.isArray(converted) ? converted[0] : converted;
  const filename = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([jpegBlob], `${filename}.jpg`, {
    type: "image/jpeg",
    lastModified: file.lastModified || Date.now(),
  });
}

function setFileMessage(id, message) {
  const messageEl = document.getElementById(id);
  if (!messageEl) return;
  messageEl.textContent = message;
  messageEl.classList.toggle("hidden", !message);
}

function createShareFile(blob, filename) {
  if (!blob || typeof File !== "function") return null;
  try {
    return new File([blob], filename, { type: blob.type || "application/octet-stream" });
  } catch (error) {
    return null;
  }
}

function canShareFile(file) {
  if (!file || typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [file] });
  } catch (error) {
    return false;
  }
}

function configureFileShare(buttonId, getBlob, getFilename) {
  const button = document.getElementById(buttonId);
  if (!button) return;

  const makeFile = () => createShareFile(getBlob(), getFilename());
  const supported = canShareFile(makeFile());
  button.classList.toggle("hidden", !supported);
  if (!supported) {
    button.onclick = null;
    return;
  }

  button.onclick = async () => {
    const file = makeFile();
    if (!canShareFile(file)) {
      button.classList.add("hidden");
      return;
    }
    try {
      await navigator.share({ files: [file], title: "ExamFormKit Document" });
    } catch (error) {
      if (error && error.name === "AbortError") return;
      console.error("File share failed:", error);
    }
  };
}


document.getElementById("uploadTriggerBtn").onclick = triggerFileSelect;
document.getElementById("changePhotoBtn").onclick = triggerFileSelect;
document.getElementById("uploadNewBtn").onclick = triggerFileSelect;

function initializeMainPhotoCropper(source, options = {}) {
  const cropImg = document.getElementById("cropImage");
  if (cropper) cropper.destroy();
  cropImg.src = source;

  const { w, h } = getTargetPixels();
  const useDop = shouldUseDopStrip();
  const drawH = useDop ? h - Math.round(h * 0.18) : h;
  let nextCropper;

  nextCropper = new Cropper(cropImg, {
    aspectRatio: w / drawH,
    viewMode: 1,
    autoCropArea: 0.9,
    ready: () => {
      if (cropper !== nextCropper) return;
      if (options.cropData) nextCropper.setData(options.cropData);
      if (Number.isInteger(options.faceDetectionRunId) && activeDoc === "photo") {
        runAutoFaceFit(options.faceDetectionRunId);
      }
    }
  });
  cropper = nextCropper;
  return nextCropper;
}

async function handleImageFile(file) {
  if (!file) return;
  const runId = ++faceDetectionRunId;
  if (!isSupportedImageFile(file)) {
    setFileMessage("imageUploadError", "JPG, PNG, WebP, HEIC ya HEIF image select karein.");
    return;
  }
  setFileMessage("imageUploadError", "");
  if (isHeicImageFile(file)) {
    showProcessing("HEIC photo JPG mein convert ho rahi hai...");
    try {
      file = await prepareImageFile(file);
      if (runId !== faceDetectionRunId) return;
    } catch (error) {
      console.error("HEIC conversion failed:", error);
      setFileMessage("imageUploadError", "HEIC/HEIF convert nahi ho paayi. JPG ya PNG mein save karke dobara try karein.");
      return;
    } finally {
      hideProcessing();
    }
  }
  const reader = new FileReader();
  reader.onerror = () => setFileMessage("imageUploadError", "Image read nahi ho saki. Doosri file try karein.");
  reader.onload = (ev) => {
    const tempImg = new Image();
    tempImg.onload = () => {
      origFileText = `${formatSize(file.size)} (${tempImg.naturalWidth} × ${tempImg.naturalHeight} px)`;
      document.getElementById("origInfoBadge").textContent = origFileText;
    };
    tempImg.src = ev.target.result;

    const cropImg = document.getElementById("cropImage");
    cropImg.onerror = () => setFileMessage("imageUploadError", "Image open nahi ho saki. JPG, PNG, WebP, HEIC ya HEIF file dobara try karein.");
    currentPhotoOriginalSrc = ev.target.result;
    currentPhotoWhiteBgSrc = "";
    whiteBgApplied = false;
    whiteBgProcessing = false;
    whiteBgRunId += 1;
    whiteBgButton.textContent = "White BG";
    whiteBgButton.setAttribute("aria-pressed", "false");
    whiteBgButton.disabled = false;
    whiteBgStatus.classList.add("hidden");
    whiteBgStatus.textContent = "";
    document.getElementById("uploadBox").classList.add("hidden");
    document.getElementById("cropSection").classList.remove("hidden");
    document.getElementById("resultArea").classList.add("hidden");
    hideMobileDownloadBar();
    document.getElementById("faceAutoStatus").classList.add("hidden");
    updateAutoFaceControlsVisibility();

    initializeMainPhotoCropper(ev.target.result, { faceDetectionRunId: runId });
    document.getElementById("cropSection").focus({ preventScroll: true });
    document.getElementById("cropSection").scrollIntoView({ behavior: scrollBehavior(), block: "center" });
  };
  reader.readAsDataURL(file);
}

document.getElementById("fileInput").onchange = (e) => handleImageFile(e.target.files[0]);

const uploadBox = document.getElementById("uploadBox");
["dragenter", "dragover"].forEach(evt => {
  uploadBox.addEventListener(evt, (e) => {
    e.preventDefault();
    uploadBox.classList.add("border-blue-600", "bg-blue-100/50");
  });
});
["dragleave", "drop"].forEach(evt => {
  uploadBox.addEventListener(evt, (e) => {
    e.preventDefault();
    uploadBox.classList.remove("border-blue-600", "bg-blue-100/50");
  });
});
uploadBox.addEventListener("drop", (e) => {
  if (e.dataTransfer.files && e.dataTransfer.files[0]) handleImageFile(e.dataTransfer.files[0]);
});

function isTypingTarget(target) {
  const selector = "input, textarea, [contenteditable]:not([contenteditable='false'])";
  return target instanceof Element && Boolean(target.closest(selector));
}

window.addEventListener("paste", (event) => {
  if (isTypingTarget(event.target) || isTypingTarget(document.activeElement)) return;
  const items = event.clipboardData && event.clipboardData.items;
  if (!items) return;

  for (const item of items) {
    if (item.kind !== "file" || !item.type.startsWith("image/")) continue;
    const file = item.getAsFile();
    if (!file) continue;

    event.preventDefault();
    if (!document.getElementById("pdfModeSection").classList.contains("hidden")) {
      addPdfImages([file]);
    } else if (!document.getElementById("photoModeSection").classList.contains("hidden")) {
      handleImageFile(file);
    }
    return;
  }
});


document.getElementById("rotLeft").onclick = () => cropper && cropper.rotate(-90);
document.getElementById("rotRight").onclick = () => cropper && cropper.rotate(90);
document.getElementById("zoomIn").onclick = () => cropper && cropper.zoom(0.1);
document.getElementById("zoomOut").onclick = () => cropper && cropper.zoom(-0.1);
document.getElementById("resetCrop").onclick = () => cropper && cropper.reset();
document.getElementById("autoFaceFitBtn").onclick = () => {
  if (activeDoc !== "photo" || !cropper) return;
  runAutoFaceFit(++faceDetectionRunId);
};

function setJpegDpi(uint8, dpi) {
  if (uint8[0] === 0xFF && uint8[1] === 0xD8 && uint8[2] === 0xFF && uint8[3] === 0xE0) {
    uint8[13] = 1;
    uint8[14] = (dpi >> 8) & 0xFF;
    uint8[15] = dpi & 0xFF;
    uint8[16] = (dpi >> 8) & 0xFF;
    uint8[17] = dpi & 0xFF;
  }
  return uint8;
}


function formatDopDate(isoDate) {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  return parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : isoDate;
}

function shouldUseDopStrip() {
  const name = document.getElementById("dopName").value.trim();
  const includeDate = document.getElementById("includeDopDate").checked;
  const date = includeDate ? document.getElementById("dopDate").value : "";
  return activeDoc === "photo" && document.getElementById("enableDop").checked && Boolean(name || date);
}

function fitDopFontSize(ctx, text, maxWidth, maxHeight, weight) {
  let fontSize = Math.max(8, Math.floor(maxHeight * 0.72));
  ctx.font = `${weight} ${fontSize}px Arial`;
  while (fontSize > 8 && ctx.measureText(text).width > maxWidth) {
    fontSize -= 1;
    ctx.font = `${weight} ${fontSize}px Arial`;
  }
  return fontSize;
}


document.getElementById("applyCropBtn").onclick = async () => {
  if (!cropper) return;
  showProcessing("Image process ho raha hai...");
  try {
    const { w, h, dpi } = getTargetPixels();
    const minKb = parseInt(document.getElementById("inMinKb").value) || 5;
    const maxKb = parseInt(document.getElementById("inMaxKb").value) || 50;
    const mimeType = document.getElementById("inFormat").value;
    const ext = mimeType === "image/png" ? "png" : "jpg";
    const fmtLabel = ext.toUpperCase();

    const outCanvas = document.getElementById("outCanvas");
    outCanvas.width = w;
    outCanvas.height = h;
    const ctx = outCanvas.getContext("2d");

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);

    const useDop = shouldUseDopStrip();
    const stripH = useDop ? Math.round(h * 0.18) : 0;
    const drawH = h - stripH;

    const croppedCanvas = cropper.getCroppedCanvas({ width: w, height: drawH, fillColor: "#FFFFFF" });
    ctx.drawImage(croppedCanvas, 0, 0, w, drawH);

    if (activeDoc !== "photo" && document.getElementById("enableScan").checked) {
      const thresh = parseInt(document.getElementById("scanThreshold").value) || 165;
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const val = gray > thresh ? 255 : Math.max(0, gray * 0.5);
        d[i] = d[i + 1] = d[i + 2] = val;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    if (useDop) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, drawH, w, stripH);
      ctx.fillStyle = "#000000";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const dopLines = [];
      const nameText = document.getElementById("dopName").value.trim().toUpperCase();
      const dateText = document.getElementById("includeDopDate").checked
        ? formatDopDate(document.getElementById("dopDate").value)
        : "";
      if (nameText) dopLines.push({ text: nameText, weight: "bold" });
      if (dateText) dopLines.push({ text: dateText, weight: "normal" });

      const maxTextWidth = w * 0.92;
      const maxLineHeight = dopLines.length === 1 ? stripH * 0.72 : stripH * 0.42;
      dopLines.forEach((line, index) => {
        const fontSize = fitDopFontSize(ctx, line.text, maxTextWidth, maxLineHeight, line.weight);
        ctx.font = `${line.weight} ${fontSize}px Arial`;
        const y = dopLines.length === 1
          ? drawH + stripH / 2
          : drawH + stripH * (index === 0 ? 0.29 : 0.72);
        ctx.fillText(line.text, w / 2, y, maxTextWidth);
      });
    }

    let finalBlob = null;
    if (mimeType === "image/png") {
      finalBlob = await new Promise(res => outCanvas.toBlob(res, "image/png"));
    } else {
      let low = 0.05, high = 0.98, bestBlob = null;
      for (let i = 0; i < 12; i++) {
        const mid = (low + high) / 2;
        const b = await new Promise(res => outCanvas.toBlob(res, "image/jpeg", mid));
        if (b.size / 1024 <= maxKb) { bestBlob = b; low = mid; } else { high = mid; }
      }
      if (!bestBlob) bestBlob = await new Promise(res => outCanvas.toBlob(res, "image/jpeg", 0.05));

      let bytes = new Uint8Array(await bestBlob.arrayBuffer());
      bytes = setJpegDpi(bytes, dpi);
      finalBlob = new Blob([bytes], { type: "image/jpeg" });
    }
    if (finalBlobUrl) URL.revokeObjectURL(finalBlobUrl);
    finalBlobUrl = URL.createObjectURL(finalBlob);

    const finalKb = finalBlob.size / 1024;
    const inRange = finalKb >= minKb && finalKb <= maxKb;
    const customName = document.getElementById("customFileName").value.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
    const examId = activeExam ? activeExam.id : "exam";
    const kitKey = `${examId}:${activeDoc}`;
    const kitFileName = customName ? `${customName}.${ext}` : `${examId}_${activeDoc}.${ext}`;
    if (inRange) {
      readyKit[kitKey] = { blob: finalBlob, filename: kitFileName, examId, docKey: activeDoc, label: DOC_LABELS[activeDoc] };
    } else {
      delete readyKit[kitKey];
    }
    updateZipBar();

    const resultArea = document.getElementById("resultArea");
    const statusBadge = document.getElementById("statusBadge");
    const sizeIcon = document.getElementById("sizeIcon");
    const outSize = document.getElementById("outSize");
    const sizeWarningMsg = document.getElementById("sizeWarningMsg");

    if (inRange) {
      resultArea.className = "border-2 border-green-300 bg-green-50/70 rounded-xl p-4 space-y-3.5";
      statusBadge.className = "inline-block bg-green-600 text-white text-xs font-bold px-3 py-0.5 rounded-full";
      statusBadge.textContent = "Size check pass ho gaya";
      sizeIcon.textContent = "OK";
      sizeIcon.className = "font-bold text-green-700";
      outSize.className = "text-green-700 font-bold";
      sizeWarningMsg.classList.add("hidden");
    } else {
      resultArea.className = "border-2 border-amber-400 bg-amber-50/80 rounded-xl p-4 space-y-3.5";
      statusBadge.className = "inline-block bg-amber-600 text-white text-xs font-bold px-3 py-0.5 rounded-full";
      statusBadge.textContent = "Size Range se Bahar Hai";
      sizeIcon.textContent = "Check:";
      sizeIcon.className = "font-bold text-amber-700";
      outSize.className = "text-red-600 font-bold";
      sizeWarningMsg.textContent = finalKb > maxKb
        ? `Note: Image ${maxKb} KB se badi hai. Format JPG rakhein ya dimensions thoda kam karein.`
        : `Note: Image ${minKb} KB se chhoti hai. Agar notice mein minimum zaroori hai, size settings badal kar try karein.`;
      sizeWarningMsg.classList.remove("hidden");
    }

    document.getElementById("previewImg").src = finalBlobUrl;
    document.getElementById("outOrigInfo").textContent = origFileText;
    outSize.textContent = finalKb.toFixed(1) + " KB";
    document.getElementById("outRangeNote").textContent = `(Target: ${minKb}–${maxKb} KB)`;
    document.getElementById("outDim").textContent = `${w} × ${h} px`;
    document.getElementById("outDpi").textContent = `${dpi} DPI`;
    document.getElementById("outFmt").textContent = fmtLabel;
    document.getElementById("dlFmtLabel").textContent = fmtLabel;
    document.getElementById("mobileDownloadStatus").textContent = `${finalKb.toFixed(1)} KB · ${inRange ? "Range pass" : "Range se bahar"}`;
    document.querySelector("#mobileDownloadBtn span").textContent = `Download ${fmtLabel}`;

    resultArea.classList.remove("hidden");
    showMobileDownloadBar();
    resultArea.scrollIntoView({ behavior: scrollBehavior(), block: "center" });

    const getOutputFilename = () => {
      const cName = document.getElementById("customFileName").value.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
      return cName ? `${cName}.${ext}` : `${(activeExam ? activeExam.id : "exam")}_${activeDoc}_ExamFormKit.${ext}`;
    };
    document.getElementById("downloadBtn").onclick = () => {
      const a = document.createElement("a");
      a.href = finalBlobUrl;
      a.download = getOutputFilename();
      a.click();
    };
    configureFileShare("shareBtn", () => finalBlob, getOutputFilename);

  } catch (err) {
    console.error(err);
    alert("Image processing mein koi error aaya. Kripya dobara koshish karein.");
  } finally {
    hideProcessing();
  }
};
// ==================== MODE 2: IMAGE TO PDF LOGIC ====================
let pdfImages = [];
let pdfImageNames = [];
const pdfCleanScanCache = new Map();
const pdfCleanScanPending = new Map();
let pdfCleanScanGeneration = 0;
let pdfCleanScanRunId = 0;
let finalPdfBlobUrl = null;
let finalPdfZipBlobUrl = null;
let finalPdfZipFilename = "";
let pdfGeneratedBlobUrls = [];
let pdfOutputMode = "merge";
const pdfFileInput = document.getElementById("pdfFileInput");
const pdfTargetKbInput = document.getElementById("pdfTargetKb");
const pdfPreviewList = document.getElementById("pdfPreviewList");
const pdfGenerateActions = pdfPreviewList?.lastElementChild ?? null;
const pdfControls = pdfPreviewList?.previousElementSibling ?? null;
const pdfUploadBox = pdfFileInput?.parentElement ?? null;
const compactPdfPresetLabels = {
  Caste_Certificate: "Caste 200KB",
  Income_Certificate: "Income 200KB",
  Domicile_Certificate: "Domicile 200KB",
  Aadhaar_Card: "Aadhaar 100KB",
  "10th_12th_Marksheet": "Marksheet 300KB"
};
const pdfPresetButtons = document.querySelectorAll(".pdf-preset-btn");

pdfPresetButtons.forEach(button => {
  const fullLabel = button.textContent.trim();
  const compactLabel = compactPdfPresetLabels[button.dataset.pdfname];
  if (!compactLabel) return;

  const fullLabelElement = document.createElement("span");
  fullLabelElement.className = "pdf-preset-label-full";
  fullLabelElement.textContent = fullLabel;
  fullLabelElement.setAttribute("aria-hidden", "true");

  const compactLabelElement = document.createElement("span");
  compactLabelElement.className = "pdf-preset-label-compact";
  compactLabelElement.textContent = compactLabel;
  compactLabelElement.setAttribute("aria-hidden", "true");

  button.setAttribute("aria-label", fullLabel);
  button.replaceChildren(fullLabelElement, compactLabelElement);
});

pdfPresetButtons[0]?.parentElement?.classList.add("pdf-preset-list");
if (pdfGenerateActions && pdfControls) {
  pdfGenerateActions.classList.add("pdf-generate-actions", "hidden");
  pdfControls.after(pdfGenerateActions);
}
if (pdfUploadBox && pdfPreviewList) pdfUploadBox.after(pdfPreviewList);

const pdfFileNameInput = document.getElementById("pdfFileName");
const generatePdfBtn = document.getElementById("generatePdfBtn");
const pdfResultBox = document.getElementById("pdfResultBox");
const pdfCleanScanToggle = document.createElement("input");
pdfCleanScanToggle.type = "checkbox";
pdfCleanScanToggle.id = "pdfCleanScanToggle";
pdfCleanScanToggle.className = "pdf-clean-scan-checkbox";
const pdfCleanScanLabel = document.createElement("label");
pdfCleanScanLabel.className = "pdf-clean-scan-label";
pdfCleanScanLabel.htmlFor = pdfCleanScanToggle.id;
const pdfCleanScanCopy = document.createElement("span");
pdfCleanScanCopy.className = "pdf-clean-scan-copy";
const pdfCleanScanTitle = document.createElement("strong");
pdfCleanScanTitle.textContent = "Clean Scan";
const pdfCleanScanHelp = document.createElement("span");
pdfCleanScanHelp.textContent = "Paper ko halka sa bright karein; color seals aur photos ko bachaye rakhein.";
pdfCleanScanCopy.append(pdfCleanScanTitle, pdfCleanScanHelp);
pdfCleanScanLabel.append(pdfCleanScanToggle, pdfCleanScanCopy);
const pdfCleanScanStatus = document.createElement("p");
pdfCleanScanStatus.className = "hidden pdf-clean-scan-status";
pdfCleanScanStatus.setAttribute("role", "status");
pdfCleanScanStatus.setAttribute("aria-live", "polite");
const pdfCleanScanControl = document.createElement("div");
pdfCleanScanControl.className = "pdf-clean-scan-control";
pdfCleanScanControl.append(pdfCleanScanLabel, pdfCleanScanStatus);
const pdfTargetGroup = pdfTargetKbInput?.parentElement?.parentElement?.parentElement;
pdfTargetGroup?.appendChild(pdfCleanScanControl);
const pdfResultSummary = pdfResultBox?.firstElementChild ?? null;
const pdfMergedActions = document.getElementById("downloadPdfBtn")?.parentElement ?? null;
const pdfOutputModeToggle = document.createElement("div");
pdfOutputModeToggle.className = "pdf-output-toggle hidden";
pdfOutputModeToggle.setAttribute("role", "group");
pdfOutputModeToggle.setAttribute("aria-label", "PDF banane ka tareeka");
const pdfOutputModeButtons = new Map();

function updatePdfOutputModeButtons() {
  pdfOutputModeButtons.forEach((button, mode) => {
    button.setAttribute("aria-pressed", String(mode === pdfOutputMode));
  });
}

function setPdfOutputMode(mode) {
  pdfOutputMode = mode;
  updatePdfOutputModeButtons();
  pdfResultBox.classList.add("hidden");
}

[
  { mode: "merge", label: "Ek hi PDF banayein" },
  { mode: "separate", label: "Har photo ka alag PDF" }
].forEach(({ mode, label }) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pdf-output-mode-btn";
  button.dataset.pdfmode = mode;
  button.textContent = label;
  button.setAttribute("aria-pressed", String(mode === pdfOutputMode));
  button.addEventListener("click", () => setPdfOutputMode(mode));
  pdfOutputModeButtons.set(mode, button);
  pdfOutputModeToggle.appendChild(button);
});

const pdfBatchResults = document.createElement("div");
pdfBatchResults.className = "pdf-batch-results hidden";
pdfBatchResults.setAttribute("aria-live", "polite");
const pdfBatchHelp = document.createElement("p");
pdfBatchHelp.className = "pdf-batch-help";
pdfBatchHelp.textContent = "Har PDF ka size alag se selected target ke hisaab se compress hua hai.";
const pdfBatchZipButton = document.createElement("button");
pdfBatchZipButton.type = "button";
pdfBatchZipButton.className = "pdf-batch-download-btn";
pdfBatchZipButton.textContent = "Sabhi PDFs Download karein (.ZIP)";
const pdfBatchFiles = document.createElement("ul");
pdfBatchFiles.className = "pdf-batch-files";
pdfBatchResults.append(pdfBatchHelp, pdfBatchZipButton, pdfBatchFiles);
pdfResultSummary?.appendChild(pdfBatchResults);

pdfBatchZipButton.addEventListener("click", () => {
  if (finalPdfZipBlobUrl) downloadPdfFile(finalPdfZipBlobUrl, finalPdfZipFilename);
});

if (pdfGenerateActions && pdfFileNameInput && generatePdfBtn) {
  const pdfFileNameField = document.createElement("div");
  pdfFileNameField.className = "pdf-file-name-field";
  pdfFileNameField.appendChild(pdfFileNameInput);
  const pdfGenerateControls = document.createElement("div");
  pdfGenerateControls.className = "pdf-generate-controls";
  pdfGenerateControls.append(pdfOutputModeToggle, generatePdfBtn);
  pdfGenerateActions.classList.remove("grid", "grid-cols-1", "sm:grid-cols-2", "gap-2.5", "pt-1");
  pdfGenerateActions.classList.add("pdf-generate-layout");
  pdfGenerateActions.replaceChildren(pdfFileNameField, pdfGenerateControls);
}

document.getElementById("pdfUploadTriggerBtn").onclick = () => {
  pdfFileInput.value = "";
  pdfFileInput.click();
};

function selectPdfTargetKb(targetKb) {
  pdfTargetKbInput.value = targetKb;
  document.querySelectorAll(".pdf-kb-btn").forEach(button => {
    const isSelected = button.dataset.pdfkb === String(targetKb);
    button.className = isSelected
      ? "pdf-kb-btn min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white shadow-sm"
      : "pdf-kb-btn min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100";
  });
}

document.querySelectorAll(".pdf-kb-btn").forEach(button => {
  button.onclick = () => selectPdfTargetKb(button.dataset.pdfkb);
});

document.querySelectorAll(".pdf-preset-btn").forEach(button => {
  button.onclick = () => {
    selectPdfTargetKb(button.dataset.pdfkb);
    document.getElementById("pdfFileName").value = button.dataset.pdfname;
  };
});

async function addPdfImages(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;

  pdfResultBox.classList.add("hidden");
  const errors = [];
  const supportedFiles = files.filter(isSupportedImageFile);
  const rejectedCount = files.length - supportedFiles.length;
  if (rejectedCount) errors.push(`${rejectedCount} file(s) skip hui. JPG, PNG, WebP, HEIC ya HEIF use karein.`);

  const convertedFiles = await Promise.all(supportedFiles.map(async (file) => {
    try {
      return { file: await prepareImageFile(file), name: file.name || "" };
    } catch (error) {
      console.error("PDF image conversion failed:", error);
      errors.push(`${file.name || "Ek HEIC/HEIF file"} convert nahi ho paayi.`);
      return null;
    }
  }));
  const readableFiles = convertedFiles.filter(Boolean);
  const loadedImages = await Promise.all(readableFiles.map(({ file }) => new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  })));
  const readableImages = loadedImages.filter(Boolean);
  if (readableImages.length !== readableFiles.length) {
    errors.push("Kuch images read nahi ho sakin. Un files ko dobara select karein.");
  }

  setFileMessage("pdfUploadError", errors.join(" "));
  pdfImages.push(...readableImages);
  pdfImageNames.push(...readableFiles.flatMap((entry, index) => loadedImages[index] ? [entry.name] : []));
  renderPdfThumbs();
  if (readableImages.length) {
    requestAnimationFrame(() => {
      pdfPreviewList.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" });
    });
  }
}

pdfFileInput?.addEventListener("change", async (event) => {
  await addPdfImages(event.target.files);
  event.target.value = "";
});

function clearPdfGeneratedFiles() {
  if (finalPdfBlobUrl) URL.revokeObjectURL(finalPdfBlobUrl);
  finalPdfBlobUrl = null;
  pdfGeneratedBlobUrls.forEach(url => URL.revokeObjectURL(url));
  pdfGeneratedBlobUrls = [];
  finalPdfZipBlobUrl = null;
  finalPdfZipFilename = "";
}

function downloadPdfFile(url, filename) {
  if (!url || !filename) return;
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
}

function getUniquePdfFilename(sourceName, index, usedNames) {
  const baseName = String(sourceName || "")
    .replace(/\.[^.]*$/, "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase() || `document_${index + 1}`;
  let filename = `${baseName}.pdf`;
  let suffix = 2;
  while (usedNames.has(filename.toLowerCase())) {
    filename = `${baseName}_${suffix}.pdf`;
    suffix += 1;
  }
  usedNames.add(filename.toLowerCase());
  return filename;
}

function smoothStep(edge0, edge1, value) {
  const amount = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return amount * amount * (3 - 2 * amount);
}

async function createCleanScanImage(source) {
  const image = await loadImageObj(source);
  if (!image) throw new Error("Document page could not be loaded.");

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Clean Scan canvas is unavailable.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = imageData.data;
  for (let index = 0; index < pixels.length; index += 4) {
    const red = pixels[index];
    const green = pixels[index + 1];
    const blue = pixels[index + 2];
    const luminance = 0.299 * red + 0.587 * green + 0.114 * blue;
    const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
    const neutralPaper = 1 - smoothStep(18, 82, chroma);
    const paperLikelihood = smoothStep(88, 226, luminance) * neutralPaper;
    const inkLikelihood = 1 - smoothStep(42, 142, luminance);
    const contrast = 1.035 + inkLikelihood * 0.045;
    const whiten = paperLikelihood * 0.24;

    pixels[index] = Math.min(255, Math.max(0, (128 + (red - 128) * contrast) * (1 - whiten) + 255 * whiten));
    pixels[index + 1] = Math.min(255, Math.max(0, (128 + (green - 128) * contrast) * (1 - whiten) + 255 * whiten));
    pixels[index + 2] = Math.min(255, Math.max(0, (128 + (blue - 128) * contrast) * (1 - whiten) + 255 * whiten));
  }
  context.putImageData(imageData, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.94);
}

function getPdfCleanScanImage(source) {
  if (pdfCleanScanCache.has(source)) return Promise.resolve(pdfCleanScanCache.get(source));
  if (pdfCleanScanPending.has(source)) return pdfCleanScanPending.get(source);

  const generation = pdfCleanScanGeneration;
  const task = createCleanScanImage(source)
    .then(cleanedSource => {
      if (generation === pdfCleanScanGeneration) pdfCleanScanCache.set(source, cleanedSource);
      return cleanedSource;
    })
    .finally(() => pdfCleanScanPending.delete(source));
  pdfCleanScanPending.set(source, task);
  return task;
}

pdfCleanScanToggle.addEventListener("change", () => {
  pdfResultBox.classList.add("hidden");
  clearPdfGeneratedFiles();
  renderPdfThumbs();
});

const pdfCropModal = document.createElement("div");
pdfCropModal.className = "pdf-crop-modal hidden";
pdfCropModal.setAttribute("aria-label", "Document page crop editor");
pdfCropModal.innerHTML = `
  <section class="pdf-crop-dialog" role="dialog" aria-modal="true" aria-labelledby="pdfCropTitle" tabindex="-1">
    <header class="pdf-crop-header">
      <h2 id="pdfCropTitle" class="pdf-crop-title">Document page crop karein</h2>
      <button type="button" class="pdf-crop-close" data-crop-close aria-label="Crop editor band karein">×</button>
    </header>
    <div class="pdf-crop-stage"><img data-crop-image alt="Selected document page crop preview" /></div>
    <p class="pdf-crop-status" data-crop-status role="status" aria-live="polite">Crop area select karein; image move aur zoom bhi kar sakte hain.</p>
    <div class="pdf-crop-actions">
      <button type="button" data-crop-rotate>90° ghumayein</button>
      <button type="button" data-crop-reset>Reset</button>
      <button type="button" data-crop-close>Cancel</button>
      <button type="button" class="pdf-crop-save" data-crop-save disabled>Save Crop</button>
    </div>
  </section>
`;
document.body.appendChild(pdfCropModal);
const pdfCropImage = pdfCropModal.querySelector("[data-crop-image]");
const pdfCropStatus = pdfCropModal.querySelector("[data-crop-status]");
const pdfCropSaveButton = pdfCropModal.querySelector("[data-crop-save]");
let pdfPageCropper = null;
let pdfCropPageIndex = -1;
let pdfCropFocusTarget = null;
let pdfCropRunId = 0;

function focusPdfCropTrigger(index) {
  const cropButton = document.querySelector(`#pdfThumbGrid [data-crop-index="${index}"]`);
  const target = pdfCropFocusTarget?.isConnected ? pdfCropFocusTarget : cropButton;
  target?.focus();
  pdfCropFocusTarget = null;
}

function closePdfCropModal(restoreFocus = true) {
  const pageIndex = pdfCropPageIndex;
  pdfCropRunId += 1;
  if (pdfPageCropper) pdfPageCropper.destroy();
  pdfPageCropper = null;
  pdfCropImage.onload = null;
  pdfCropImage.onerror = null;
  pdfCropModal.classList.add("hidden");
  document.body.classList.remove("pdf-crop-open");
  if (restoreFocus) requestAnimationFrame(() => focusPdfCropTrigger(pageIndex));
}

function openPdfCropModal(index, trigger) {
  if (!window.Cropper || !pdfImages[index]) return;
  pdfCropPageIndex = index;
  pdfCropFocusTarget = trigger;
  const runId = ++pdfCropRunId;
  pdfCropStatus.textContent = "Crop area select karein; image move aur zoom bhi kar sakte hain.";
  pdfCropSaveButton.disabled = true;
  pdfCropModal.classList.remove("hidden");
  document.body.classList.add("pdf-crop-open");
  pdfCropModal.querySelector("[data-crop-close]").focus();

  let initialized = false;
  const initializeCropper = () => {
    if (initialized || runId !== pdfCropRunId || !pdfCropImage.naturalWidth) return;
    initialized = true;
    pdfPageCropper = new Cropper(pdfCropImage, {
      viewMode: 1,
      autoCropArea: 0.92,
      responsive: true,
      background: false,
      ready: () => {
        if (runId !== pdfCropRunId) return;
        pdfCropSaveButton.disabled = false;
        pdfCropModal.querySelector("[data-crop-close]").focus();
      }
    });
  };

  pdfCropImage.onload = initializeCropper;
  pdfCropImage.onerror = () => {
    if (runId === pdfCropRunId) pdfCropStatus.textContent = "Page open nahi ho paaya. Dobara upload karke try karein.";
  };
  pdfCropImage.src = pdfImages[index];
  if (pdfCropImage.complete && pdfCropImage.naturalWidth) requestAnimationFrame(initializeCropper);
}

pdfCropModal.addEventListener("click", event => {
  if (event.target === pdfCropModal) closePdfCropModal();
});
pdfCropModal.querySelectorAll("[data-crop-close]").forEach(button => {
  button.addEventListener("click", () => closePdfCropModal());
});
pdfCropModal.querySelector("[data-crop-rotate]").addEventListener("click", () => pdfPageCropper?.rotate(90));
pdfCropModal.querySelector("[data-crop-reset]").addEventListener("click", () => pdfPageCropper?.reset());
pdfCropModal.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    closePdfCropModal();
    return;
  }
  if (event.key !== "Tab") return;

  const focusable = [...pdfCropModal.querySelectorAll("button:not(:disabled)")];
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
pdfCropSaveButton.addEventListener("click", () => {
  if (!pdfPageCropper || pdfCropPageIndex < 0) return;
  try {
    const canvas = pdfPageCropper.getCroppedCanvas({ imageSmoothingEnabled: true, imageSmoothingQuality: "high", fillColor: "#fff" });
    if (!canvas) throw new Error("Crop canvas could not be created.");
    const oldSource = pdfImages[pdfCropPageIndex];
    pdfImages[pdfCropPageIndex] = canvas.toDataURL("image/jpeg", 0.96);
    pdfCleanScanCache.delete(oldSource);
    pdfResultBox.classList.add("hidden");
    clearPdfGeneratedFiles();
    const pageIndex = pdfCropPageIndex;
    closePdfCropModal(false);
    renderPdfThumbs();
    requestAnimationFrame(() => focusPdfCropTrigger(pageIndex));
  } catch (error) {
    console.error("PDF page crop failed:", error);
    pdfCropStatus.textContent = "Crop save nahi ho saka. Dobara try karein.";
  }
});

function renderPdfThumbs() {
  const list = document.getElementById("pdfPreviewList");
  const grid = document.getElementById("pdfThumbGrid");
  const cleanScanRunId = ++pdfCleanScanRunId;
  const cleanScanPromises = [];
  const cleanScanEnabled = pdfCleanScanToggle.checked;
  pdfResultBox.classList.add("hidden");
  clearPdfGeneratedFiles();
  document.getElementById("pdfPageCount").textContent = pdfImages.length;
  if (pdfImages.length === 0) {
    list.classList.add("hidden");
    pdfGenerateActions?.classList.add("hidden");
    pdfOutputModeToggle.classList.add("hidden");
    pdfOutputMode = "merge";
    updatePdfOutputModeButtons();
    pdfCleanScanStatus.classList.add("hidden");
    pdfCleanScanStatus.textContent = "";
    clearPdfGeneratedFiles();
    return;
  }
  list.classList.remove("hidden");
  pdfGenerateActions?.classList.remove("hidden");
  pdfOutputModeToggle.classList.toggle("hidden", pdfImages.length < 2);
  if (pdfImages.length < 2) pdfOutputMode = "merge";
  updatePdfOutputModeButtons();
  pdfCleanScanStatus.classList.toggle("hidden", !cleanScanEnabled);
  if (cleanScanEnabled) pdfCleanScanStatus.textContent = "Clean Scan preview taiyar ho raha hai...";
  else pdfCleanScanStatus.textContent = "";
  grid.replaceChildren();
  pdfImages.forEach((src, idx) => {
    const card = document.createElement("article");
    card.className = "pdf-page-card";
    const imageWrap = document.createElement("div");
    imageWrap.className = "pdf-page-image-wrap";
    const image = document.createElement("img");
    image.src = cleanScanEnabled ? (pdfCleanScanCache.get(src) || src) : src;
    image.alt = `Document page ${idx + 1} ka preview`;
    image.className = "pdf-page-image";
    if (cleanScanEnabled) {
      const cleanPromise = getPdfCleanScanImage(src).then(cleanedSource => {
        if (cleanScanRunId === pdfCleanScanRunId && pdfCleanScanToggle.checked && image.isConnected && pdfImages[idx] === src) {
          image.src = cleanedSource;
        }
        return true;
      }).catch(error => {
        console.warn("Clean Scan preview fallback used:", error);
        return false;
      });
      cleanScanPromises.push(cleanPromise);
    }
    const pageNumber = document.createElement("span");
    pageNumber.className = "pdf-page-number";
    pageNumber.textContent = `P${idx + 1}`;
    const actions = document.createElement("div");
    actions.className = "pdf-page-actions";
    const moveEarlier = document.createElement("button");
    moveEarlier.type = "button";
    moveEarlier.textContent = "↑";
    moveEarlier.setAttribute("aria-label", `Page ${idx + 1} ko pehle karein`);
    moveEarlier.disabled = idx === 0;
    moveEarlier.onclick = () => {
      const [page] = pdfImages.splice(idx, 1);
      pdfImages.splice(idx - 1, 0, page);
      const [name] = pdfImageNames.splice(idx, 1);
      pdfImageNames.splice(idx - 1, 0, name);
      renderPdfThumbs();
    };
    const moveLater = document.createElement("button");
    moveLater.type = "button";
    moveLater.textContent = "↓";
    moveLater.setAttribute("aria-label", `Page ${idx + 1} ko baad mein karein`);
    moveLater.disabled = idx === pdfImages.length - 1;
    moveLater.onclick = () => {
      const [page] = pdfImages.splice(idx, 1);
      pdfImages.splice(idx + 1, 0, page);
      const [name] = pdfImageNames.splice(idx, 1);
      pdfImageNames.splice(idx + 1, 0, name);
      renderPdfThumbs();
    };
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Page ${idx + 1} hataayein`);
    remove.onclick = () => {
      pdfImages.splice(idx, 1);
      pdfImageNames.splice(idx, 1);
      renderPdfThumbs();
    };
    const cropButton = document.createElement("button");
    cropButton.type = "button";
    cropButton.className = "pdf-page-crop-button";
    cropButton.dataset.cropIndex = String(idx);
    cropButton.textContent = "Crop";
    cropButton.setAttribute("aria-label", `Page ${idx + 1} ko crop karein`);
    cropButton.onclick = () => openPdfCropModal(idx, cropButton);
    imageWrap.append(image, pageNumber);
    actions.append(moveEarlier, moveLater, cropButton, remove);
    card.append(imageWrap, actions);
    grid.appendChild(card);
  });

  if (cleanScanEnabled) {
    Promise.all(cleanScanPromises).then(results => {
      if (cleanScanRunId !== pdfCleanScanRunId || !pdfCleanScanToggle.checked) return;
      pdfCleanScanStatus.textContent = results.every(Boolean)
        ? "Clean Scan preview taiyar hai. PDF isi saaf version se banega."
        : "Kuch pages par Clean Scan nahi lag saka; unki original image use hogi.";
    });
  }
}

document.getElementById("clearPdfBtn").onclick = () => {
  pdfImages = [];
  pdfImageNames = [];
  pdfCleanScanGeneration += 1;
  pdfCleanScanCache.clear();
  pdfCleanScanPending.clear();
  renderPdfThumbs();
};

async function loadImageObj(src) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}
generatePdfBtn.onclick = async () => {
  if (!pdfImages.length) return;
  const btn = generatePdfBtn;
  btn.disabled = true;
  btn.textContent = "PDF compress ho raha hai...";

  const requestedTargetKb = parseInt(pdfTargetKbInput.value, 10) || 100;
  const targetKb = Math.min(2000, Math.max(20, requestedTargetKb));
  pdfTargetKbInput.value = targetKb;
  const badge = document.getElementById("pdfStatusBadge");
  const finalSize = document.getElementById("pdfFinalSize");
  const warning = document.getElementById("pdfSizeWarningMsg");
  const downloadButton = document.getElementById("downloadPdfBtn");
  const shareButton = document.getElementById("sharePdfBtn");

  clearPdfGeneratedFiles();
  pdfBatchFiles.replaceChildren();
  pdfBatchResults.classList.add("hidden");
  pdfMergedActions?.classList.remove("hidden");
  shareButton?.classList.add("hidden");
  pdfResultBox.classList.add("hidden");

  try {
    if (!window.jspdf?.jsPDF) throw new Error("jsPDF load nahi hua.");
    if (pdfOutputMode === "separate" && typeof window.JSZip !== "function") {
      throw new Error("JSZip load nahi hua.");
    }

    const { jsPDF } = window.jspdf;
    const cleanScanEnabled = pdfCleanScanToggle.checked;
    pdfCleanScanToggle.disabled = true;
    let imageSources = pdfImages.slice();
    if (cleanScanEnabled) {
      const cleanScanFailures = [];
      pdfCleanScanStatus.classList.remove("hidden");
      pdfCleanScanStatus.textContent = "Clean Scan PDF mein apply ho raha hai...";
      imageSources = await Promise.all(pdfImages.map(async (source, index) => {
        try {
          return await getPdfCleanScanImage(source);
        } catch (error) {
          console.warn("Clean Scan fallback used for a PDF page:", error);
          cleanScanFailures.push(index);
          return source;
        }
      }));
      pdfCleanScanStatus.textContent = cleanScanFailures.length
        ? `${cleanScanFailures.length} page par Clean Scan nahi lag saka; original page use hui.`
        : "Clean Scan PDF ke sabhi pages par apply ho gaya.";
    }
    const loadedImgs = await Promise.all(imageSources.map(loadImageObj));
    if (loadedImgs.some(image => !image)) throw new Error("Kuch images load nahi ho sakin.");

    async function buildPdf(images, maxDim, quality) {
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas start nahi ho paaya.");

      for (let i = 0; i < images.length; i++) {
        if (i > 0) doc.addPage();
        const img = images[i];
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        const pageW = 210, pageH = 297, margin = 8;
        const availW = pageW - margin * 2, availH = pageH - margin * 2;
        const ratio = Math.min(availW / canvas.width, availH / canvas.height);
        const drawW = canvas.width * ratio, drawH = canvas.height * ratio;
        const x = (pageW - drawW) / 2, y = (pageH - drawH) / 2;
        doc.addImage(dataUrl, "JPEG", x, y, drawW, drawH, undefined, "FAST");
      }
      return doc.output("blob");
    }

    const attempts = [
      [1400, 0.78], [1200, 0.65], [1000, 0.55],
      [850, 0.45], [720, 0.38], [600, 0.30], [500, 0.22]
    ];
    async function compressToTarget(images, onAttempt) {
      let bestBlob = null;
      for (const [dimension, quality] of attempts) {
        bestBlob = await buildPdf(images, dimension, quality);
        if (onAttempt) onAttempt(bestBlob);
        if (bestBlob.size / 1024 <= targetKb) break;
      }
      return bestBlob;
    }

    const setResultStatus = (isWithinTarget, successText, warningText) => {
      pdfResultBox.className = isWithinTarget
        ? "border-2 border-green-300 bg-green-50/70 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3"
        : "border-2 border-amber-400 bg-amber-50/80 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3";
      badge.className = isWithinTarget
        ? "inline-block bg-green-600 text-white text-xs font-bold px-3 py-0.5 rounded-full"
        : "inline-block bg-amber-600 text-white text-xs font-bold px-3 py-0.5 rounded-full";
      badge.textContent = isWithinTarget ? successText : "Target size meet nahi hua";
      warning.textContent = warningText;
      warning.classList.toggle("hidden", !warningText);
    };

    if (pdfOutputMode === "separate") {
      const zip = new window.JSZip();
      const usedNames = new Set();
      const generatedFiles = [];

      for (let index = 0; index < loadedImgs.length; index++) {
        btn.textContent = `Photo ${index + 1}/${loadedImgs.length} compress ho rahi hai...`;
        const blob = await compressToTarget([loadedImgs[index]]);
        const filename = getUniquePdfFilename(pdfImageNames[index], index, usedNames);
        generatedFiles.push({ blob, filename });
        zip.file(filename, blob, { compression: "STORE" });
      }

      btn.textContent = "ZIP file taiyar ho rahi hai...";
      const zipBlob = await zip.generateAsync({ type: "blob" });
      const cleanBundleName = (pdfFileNameInput.value || "").trim().replace(/[^a-zA-Z0-9_-]/g, "_");
      finalPdfZipFilename = cleanBundleName
        ? `${cleanBundleName}_PDFs.zip`
        : `Documents_${targetKb}KB_ExamFormKit.zip`;
      finalPdfZipBlobUrl = URL.createObjectURL(zipBlob);
      pdfGeneratedBlobUrls.push(finalPdfZipBlobUrl);

      const oversizedFiles = generatedFiles.filter(file => file.blob.size / 1024 > targetKb);
      generatedFiles.forEach(({ blob, filename }, index) => {
        const row = document.createElement("li");
        row.className = "pdf-batch-file";
        const label = document.createElement("span");
        label.className = "pdf-batch-file-name";
        label.textContent = `Page ${index + 1} — ${(blob.size / 1024).toFixed(1)} KB`;
        const link = document.createElement("a");
        link.className = "pdf-batch-file-download";
        link.href = URL.createObjectURL(blob);
        pdfGeneratedBlobUrls.push(link.href);
        link.download = filename;
        link.textContent = "Download";
        row.append(label, link);
        pdfBatchFiles.appendChild(row);
      });

      const isWithinTarget = oversizedFiles.length === 0;
      finalSize.textContent = `${generatedFiles.length} alag PDFs taiyar · har PDF target ≤ ${targetKb} KB`;
      const warningText = isWithinTarget
        ? ""
        : `${oversizedFiles.length} PDF(s) target se badi rahi. Har file ka final size neeche diya hai.`;
      setResultStatus(isWithinTarget, "Sabhi PDFs target ke andar hain", warningText);
      pdfBatchResults.classList.remove("hidden");
      pdfMergedActions?.classList.add("hidden");
    } else {
      const bestBlob = await compressToTarget(loadedImgs);
      finalPdfBlobUrl = URL.createObjectURL(bestBlob);
      const finalKb = bestBlob.size / 1024;
      const isWithinTarget = finalKb <= targetKb;
      finalSize.textContent = `${finalKb.toFixed(1)} KB (Target: ≤ ${targetKb} KB)`;
      const warningText = isWithinTarget
        ? ""
        : targetKb < 100
          ? `Target size bahut kam hai (Current: ${finalKb.toFixed(1)} KB). Zyada pages ke liye 100 KB ya 200 KB target chunein.`
          : `PDF target size meet nahi hua (Current: ${finalKb.toFixed(1)} KB). Pages kam karein ya target size badhayein.`;
      setResultStatus(isWithinTarget, "PDF target size meet ho gaya", warningText);

      downloadButton.onclick = () => downloadPdfFile(finalPdfBlobUrl, getPdfFilename(targetKb));
      configureFileShare("sharePdfBtn", () => bestBlob, () => getPdfFilename(targetKb));
    }

    pdfResultBox.classList.remove("hidden");
    requestAnimationFrame(() => pdfResultBox.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" }));
  } catch (error) {
    console.error("PDF generation failed:", error);
    setFileMessage("pdfUploadError", "PDF nahi ban paayi. Dobara koshish karein ya image ka format check karein.");
  } finally {
    pdfCleanScanToggle.disabled = false;
    btn.textContent = "Compress karein aur PDF banayein";
    btn.disabled = false;
  }
};

function getPdfFilename(targetKb) {
  const name = pdfFileNameInput.value.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
  return name ? `${name}.pdf` : `Document_${targetKb}KB_ExamFormKit.pdf`;
}
const requestedExamId = new URLSearchParams(window.location.search).get("exam");
selectExam(requestedExamId || document.body.dataset.exam || EXAMS[0].id);
resetWorkspace();
if (window.lucide) lucide.createIcons();

if ("serviceWorker" in navigator) {
  const registerServiceWorker = () => {
    navigator.serviceWorker.register("./sw.js").catch(error => {
      console.warn("Service worker registration failed:", error);
    });
  };
  if (document.readyState === "complete") registerServiceWorker();
  else window.addEventListener("load", registerServiceWorker, { once: true });
}
