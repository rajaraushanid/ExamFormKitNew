const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { isHeicImageFile, isSupportedImageFile } = require("../image-utils.js");

const projectRoot = path.resolve(__dirname, "..");
const htmlFiles = fs.readdirSync(projectRoot).filter((file) => file.endsWith(".html"));

test("accepts HEIC and HEIF by MIME type or filename extension", () => {
  assert.equal(isHeicImageFile({ name: "portrait.HEIC", type: "" }), true);
  assert.equal(isHeicImageFile({ name: "portrait.heif", type: "application/octet-stream" }), true);
  assert.equal(isHeicImageFile({ name: "portrait.jpg", type: "image/heic" }), true);
  assert.equal(isHeicImageFile({ name: "portrait.jpg", type: "image/jpeg" }), false);
});

test("accepts supported image formats and rejects documents", () => {
  for (const file of [
    { name: "photo.jpg", type: "image/jpeg" },
    { name: "photo.png", type: "image/png" },
    { name: "photo.webp", type: "image/webp" },
    { name: "photo.heic", type: "" },
    { name: "photo.heif", type: "application/octet-stream" },
  ]) {
    assert.equal(isSupportedImageFile(file), true);
  }
  assert.equal(isSupportedImageFile({ name: "document.pdf", type: "application/pdf" }), false);
  assert.equal(isSupportedImageFile(null), false);
});

test("homepage first-impression banner explains both document tools", () => {
  const homepage = fs.readFileSync(path.join(projectRoot, "index.html"), "utf8");
  const heroPosition = homepage.indexOf('class="first-impression"');
  const toolPosition = homepage.indexOf('id="photoModeSection"');

  assert.match(homepage, /Exam Form Photo, Sign &amp; RTPS PDF — 1 Minute Mein Ready Karein/);
  assert.match(homepage, /BPSC, SSC, Railway, BSSC aur Bihar Jati-Aay-Niwas \(RTPS\) ke exact KB\/Size documents apne phone se banayein\./);
  assert.match(homepage, /href="#photoModeSection">Exam Photo &amp; Sign Banayein/);
  assert.match(homepage, /href="bihar-rtps-helper\.html">Bihar RTPS 1-Page PDF Kit/);
  assert.match(homepage, /100% Free[\s\S]*No Login[\s\S]*100% Private \(Files never leave your phone\)/);
  assert.ok(heroPosition >= 0 && heroPosition < toolPosition, "hero should appear before the photo tool");
});

test("all HTML pages use the correct primary language and local styles", () => {
  assert.ok(htmlFiles.length > 0);
  for (const file of htmlFiles) {
    const html = fs.readFileSync(path.join(projectRoot, file), "utf8");
    assert.match(html, /<html lang="hi-Latn">/, `${file} should declare Hindi in Latin script`);
    assert.match(html, /href="tailwind\.generated\.css"/, `${file} should use the built stylesheet`);
    const mobileLabels = [...html.matchAll(/class="nav-label-compact">([^<]+)<\/span>/g)].map(([, label]) => label);
    const hasRtpsNavigation = file === "index.html" || file.endsWith("-photo-resizer.html") || file === "bihar-rtps-helper.html";
    assert.deepEqual(mobileLabels, hasRtpsNavigation ? ["About", "Privacy", "Contact", "RTPS"] : ["About", "Privacy", "Contact"], `${file} should provide compact mobile navigation`);
    const head = html.match(/<head>([\s\S]*?)<\/head>/)?.[1];
    assert.ok(head, `${file} should define a head section`);
    assert.match(head, /<script async src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-Q8ZLRFFMSR"><\/script>/, `${file} should load the configured GA4 tag in its head`);
    assert.match(head, /window\.dataLayer = window\.dataLayer \|\| \[\];/);
    assert.match(head, /function gtag\(\)\{dataLayer\.push\(arguments\);\}/);
    assert.match(head, /gtag\('config', 'G-Q8ZLRFFMSR'\);/);
    assert.doesNotMatch(html, /consent\.js|Allow analytics|Cookie settings/i, `${file} should not add an analytics consent UI`);
    if (file === "index.html") {
      assert.match(head, /<meta name="google-site-verification" content="jiHMhXgkHz4bTCEFaHEXHnw3itE4OOgHt7sPEc8ce_4" \/>/);
    }
    assert.doesNotMatch(html, /cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com|unpkg\.com|lucide@latest/, `${file} should use local, pinned assets`);
  }
});

test("every photo and PDF tool advertises HEIC and HEIF support", () => {
  const toolPages = htmlFiles.filter((file) => /photo-resizer\.html$/.test(file) || file === "index.html");
  for (const file of toolPages) {
    const html = fs.readFileSync(path.join(projectRoot, file), "utf8");
    assert.match(html, /id="fileInput"[^>]*\.heic[^>]*\.heif/, `${file} photo input should accept HEIC and HEIF`);
    assert.match(html, /id="pdfFileInput"[^>]*\.heic[^>]*\.heif/, `${file} PDF input should accept HEIC and HEIF`);
    assert.match(html, /href="style\.css"/, `${file} should use the shared feature styles`);
    assert.match(html, /src="script\.js"/, `${file} should use the shared feature logic`);
  }
});

test("all exam tool pages show the compact official notice link and mobile controls", () => {
  const toolPages = htmlFiles.filter((file) => file.endsWith("-photo-resizer.html") || file === "index.html");
  for (const file of toolPages) {
    const html = fs.readFileSync(path.join(projectRoot, file), "utf8");
    assert.ok(html.includes('class="preset-inline-note"'), `${file} should show the compact notice`);
    assert.ok(html.includes("Latest notice ke hisaab se zaroorat ho to 'Size badlein' use karein."), `${file} should show the latest-notice copy`);
    assert.ok(html.includes('id="examOfficialSite"'), `${file} should link to an official source`);
    assert.ok(html.includes('id="docTabRail"') && html.includes('id="docTabScroller"'), `${file} should provide scrollable document tabs`);
    assert.ok(html.includes('id="mobileDownloadBar"') && html.includes('id="mobileDownloadBtn"'), `${file} should provide the mobile download action`);
    assert.doesNotMatch(html, /preset-notice|not independently verified/i, `${file} should not show the old warning banner`);
  }
});

test("route presets, honest JPEG sizing, and offline caching stay aligned", () => {
  const script = fs.readFileSync(path.join(projectRoot, "script.js"), "utf8");
  const serviceWorker = fs.readFileSync(path.join(projectRoot, "sw.js"), "utf8");
  const sscPage = fs.readFileSync(path.join(projectRoot, "ssc-photo-resizer.html"), "utf8");

  assert.ok(script.includes("requestedExamId || document.body.dataset.exam"));
  assert.ok(script.includes('navigator.serviceWorker.register("./sw.js")'));
  assert.doesNotMatch(script, /padJpegWithComSegment|not independently verified/i);
  assert.ok(serviceWorker.includes("./vendor/heic2any.min.js"));
  assert.equal(sscPage.includes("serviceWorker.register"), false);
});

test("PWA install assets and entry pages are configured consistently", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, "manifest.json"), "utf8"));
  const installScript = fs.readFileSync(path.join(projectRoot, "pwa-install.js"), "utf8");
  const serviceWorker = fs.readFileSync(path.join(projectRoot, "sw.js"), "utf8");
  const pwaPages = [
    "index.html",
    "bihar-rtps-helper.html",
    "ssc-photo-resizer.html",
    "bpsc-photo-resizer.html",
    "bssc-photo-resizer.html",
    "bihar-police-photo-resizer.html",
    "rrb-photo-resizer.html",
  ];

  assert.equal(manifest.name, "ExamFormKit - Photo, Sign & RTPS PDF Tool");
  assert.equal(manifest.short_name, "ExamFormKit");
  assert.equal(manifest.start_url, "/index.html");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.background_color, "#ffffff");
  assert.equal(manifest.theme_color, "#2563eb");
  assert.deepEqual(manifest.icons.map(({ src, sizes, type }) => ({ src, sizes, type })), [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
  ]);

  for (const file of pwaPages) {
    const html = fs.readFileSync(path.join(projectRoot, file), "utf8");
    assert.match(html, /href="\/manifest\.json"/, `${file} should link to the root manifest`);
    assert.match(html, /name="theme-color" content="#2563eb"/, `${file} should use the app theme color`);
    assert.match(html, /rel="apple-touch-icon" href="\/icon-192\.png"/, `${file} should provide an Apple touch icon`);
    assert.match(html, /pwa-install\.js/, `${file} should load the install prompt`);
  }

  assert.match(installScript, /beforeinstallprompt/);
  assert.match(installScript, /appinstalled/);
  assert.match(installScript, /display-mode: standalone/);
  assert.match(serviceWorker, /examformkit-v23/);
  assert.match(serviceWorker, /\.\/icon-192\.png/);
  assert.match(serviceWorker, /\.\/icon-512\.png/);
  assert.match(serviceWorker, /\.\/pwa-install\.js/);
  assert.ok(fs.existsSync(path.join(projectRoot, "icon-192.png")));
  assert.ok(fs.existsSync(path.join(projectRoot, "icon-512.png")));
});

test("shared photo and PDF logic includes the requested enhancements", () => {
  const script = fs.readFileSync(path.join(projectRoot, "script.js"), "utf8");
  const styles = fs.readFileSync(path.join(projectRoot, "style.css"), "utf8");

  assert.match(script, /White BG/);
  assert.match(script, /Could not detect subject, please try a different photo\./);
  assert.match(script, /Clean Scan/);
  assert.match(script, /pdf-page-crop-button/);
  assert.match(script, /getCroppedCanvas/);
  assert.match(styles, /pdf-crop-modal/);
  assert.match(styles, /pdf-clean-scan-control/);
});

test("Bihar RTPS helper is linked, offline-ready, and keeps the document workflows client-side", () => {
  const helper = fs.readFileSync(path.join(projectRoot, "bihar-rtps-helper.html"), "utf8");
  const helperScript = fs.readFileSync(path.join(projectRoot, "bihar-rtps-helper.js"), "utf8");
  const serviceWorker = fs.readFileSync(path.join(projectRoot, "sw.js"), "utf8");
  const sitemap = fs.readFileSync(path.join(projectRoot, "sitemap.xml"), "utf8");
  const toolPages = ["index.html", "ssc-photo-resizer.html", "bpsc-photo-resizer.html", "bssc-photo-resizer.html", "bihar-police-photo-resizer.html", "rrb-photo-resizer.html"];

  for (const file of toolPages) {
    const html = fs.readFileSync(path.join(projectRoot, file), "utf8");
    assert.match(html, /href="bihar-rtps-helper\.html"[^>]*>[\s\S]*?Bihar RTPS Kit|href="bihar-rtps-helper\.html"[^>]*>[\s\S]*?RTPS/);
    assert.match(html, /<footer[\s\S]*?href="bihar-rtps-helper\.html"[\s\S]*?Bihar RTPS Kit[\s\S]*?<\/footer>/, `${file} should link to the helper in its footer`);
  }
  assert.match(helper, /rel="canonical" href="https:\/\/examformkit\.vercel\.app\/bihar-rtps-helper\.html"/);
  assert.match(helper, /id="rtpsCleanScan" type="checkbox" checked/);
  assert.match(helper, /id="rtpsTargetKb"[^>]*value="200"/);
  assert.match(helper, /id="rtpsAnnualIncome"/);
  assert.match(helper, /id="rtpsCaste"/);
  assert.match(helperScript, /createCleanScanImage/);
  assert.match(helperScript, /buildAadhaarPdf/);
  assert.match(helperScript, /makeDeclarationCanvas/);
  assert.match(helperScript, /navigator\.share/);
  assert.match(serviceWorker, /\.\/bihar-rtps-helper\.html/);
  assert.match(serviceWorker, /\.\/bihar-rtps-helper\.js/);
  assert.match(sitemap, /https:\/\/examformkit\.vercel\.app\/bihar-rtps-helper\.html/);
});

test("GA4 tracking is disclosed without adding a consent UI", () => {
  const consentScript = path.join(projectRoot, "consent.js");
  const serviceWorker = fs.readFileSync(path.join(projectRoot, "sw.js"), "utf8");
  const privacyPolicy = fs.readFileSync(path.join(projectRoot, "privacy-policy.html"), "utf8");

  assert.equal(fs.existsSync(consentScript), false);
  assert.doesNotMatch(serviceWorker, /consent\.js|googletagmanager\.com/i);
  assert.match(privacyPolicy, /Google Analytics 4 \(GA4\)/);
  assert.match(privacyPolicy, /Google Analytics Opt-out Browser Add-on/);
  assert.doesNotMatch(privacyPolicy, /Allow analytics|Cookie settings/i);
});
