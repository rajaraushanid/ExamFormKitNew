const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { isHeicImageFile, isSupportedImageFile } = require("../image-utils.js");

const projectRoot = path.resolve(__dirname, "..");
const htmlFiles = fs.readdirSync(projectRoot).filter((file) => file.endsWith(".html"));

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.listeners = {};
    this.controls = new Map();
    this.children = [];
  }

  addEventListener(name, listener) {
    this.listeners[name] = listener;
  }

  setAttribute(name, value) {
    this[name] = value;
  }

  click() {
    this.listeners.click?.();
  }

  focus() {
    this.focused = true;
  }

  querySelector(selector) {
    if (!this.controls.has(selector)) this.controls.set(selector, new FakeElement("button"));
    return this.controls.get(selector);
  }

  insertAdjacentElement(_position, element) {
    this.insertedElement = element;
  }

  appendChild(element) {
    this.children.push(element);
  }
}

function createConsentHarness(initialCookie = "") {
  const header = new FakeElement("header");
  const footer = new FakeElement("footer");
  const scripts = [];
  const document = {
    _cookie: initialCookie,
    get cookie() {
      return this._cookie;
    },
    set cookie(value) {
      const [entry] = value.split(";");
      const [name, ...parts] = entry.split("=");
      const cookieValue = parts.join("=");
      const existing = this._cookie.split(";").map((part) => part.trim()).filter(Boolean).filter((part) => !part.startsWith(`${name}=`));
      this._cookie = [...existing, `${name}=${cookieValue}`].join("; ");
    },
    querySelector(selector) {
      return selector === "header" ? header : selector === "footer" ? footer : null;
    },
    createElement(tagName) {
      return new FakeElement(tagName);
    },
    head: {
      appendChild(script) {
        scripts.push(script);
      },
    },
    body: {
      prepend() {},
    },
  };
  const window = { location: { protocol: "https:" } };
  const source = fs.readFileSync(path.join(projectRoot, "consent.js"), "utf8");
  vm.runInNewContext(source, { window, document, Date, Promise, encodeURIComponent, decodeURIComponent });
  return { document, window, header, footer, scripts, banner: header.insertedElement };
}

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

test("all HTML pages use the correct primary language and local styles", () => {
  assert.ok(htmlFiles.length > 0);
  for (const file of htmlFiles) {
    const html = fs.readFileSync(path.join(projectRoot, file), "utf8");
    assert.match(html, /<html lang="hi-Latn">/, `${file} should declare Hindi in Latin script`);
    assert.match(html, /href="tailwind\.generated\.css"/, `${file} should use the built stylesheet`);
    assert.match(html, /src="consent\.js" defer/, `${file} should load the consent controls`);
    assert.doesNotMatch(html, /cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com|unpkg\.com|lucide@latest/, `${file} should use local, pinned assets`);
  }
});

test("every photo and PDF tool advertises HEIC and HEIF support", () => {
  const toolPages = htmlFiles.filter((file) => /photo-resizer\.html$/.test(file) || file === "index.html");
  for (const file of toolPages) {
    const html = fs.readFileSync(path.join(projectRoot, file), "utf8");
    assert.match(html, /id="fileInput"[^>]*\.heic[^>]*\.heif/, `${file} photo input should accept HEIC and HEIF`);
    assert.match(html, /id="pdfFileInput"[^>]*\.heic[^>]*\.heif/, `${file} PDF input should accept HEIC and HEIF`);
  }
});

test("analytics is only requested after the user accepts", () => {
  const consent = fs.readFileSync(path.join(projectRoot, "consent.js"), "utf8");
  assert.match(consent, /choice === "accepted"/);
  assert.match(consent, /googletagmanager\.com\/gtag\/js/);
  assert.match(consent, /data-consent-reject/);
  for (const file of htmlFiles) {
    const html = fs.readFileSync(path.join(projectRoot, file), "utf8");
    assert.doesNotMatch(html, /googletagmanager\.com\/gtag\/js/, `${file} must not load GA directly`);
  }
});

test("consent choice persists and only acceptance loads GA", () => {
  const accepted = createConsentHarness();
  assert.equal(accepted.scripts.length, 0);
  accepted.banner.querySelector("[data-consent-accept]").click();
  assert.equal(accepted.scripts.length, 1);
  assert.match(accepted.scripts[0].src, /googletagmanager\.com\/gtag\/js/);
  assert.match(accepted.document.cookie, /examformkit_analytics_consent=accepted/);
  assert.equal(accepted.banner.hidden, true);

  const rejected = createConsentHarness();
  rejected.banner.querySelector("[data-consent-reject]").click();
  assert.equal(rejected.scripts.length, 0);
  assert.match(rejected.document.cookie, /examformkit_analytics_consent=rejected/);
  assert.equal(rejected.banner.hidden, true);
  rejected.footer.children[0].click();
  assert.equal(rejected.banner.hidden, false);
});

test("saved analytics consent is restored on a later visit", () => {
  const returningVisitor = createConsentHarness("examformkit_analytics_consent=accepted");
  assert.equal(returningVisitor.scripts.length, 1);
  assert.equal(returningVisitor.banner.hidden, true);
});
