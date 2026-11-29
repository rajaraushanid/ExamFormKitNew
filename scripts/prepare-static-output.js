const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const outputDirectory = path.join(projectRoot, "public");
const sourceFiles = fs.readdirSync(projectRoot, { withFileTypes: true });
const excludedFiles = new Set([
  "package.json",
  "package-lock.json",
  "tailwind.config.js",
  "tailwind.input.css",
]);
const staticExtensions = new Set([
  ".avif",
  ".css",
  ".gif",
  ".html",
  ".ico",
  ".jpeg",
  ".jpg",
  ".js",
  ".json",
  ".mp4",
  ".png",
  ".svg",
  ".txt",
  ".webmanifest",
  ".webp",
  ".woff",
  ".woff2",
  ".xml",
]);

fs.rmSync(outputDirectory, { recursive: true, force: true });
fs.mkdirSync(outputDirectory, { recursive: true });

for (const entry of sourceFiles) {
  if (!entry.isFile() || excludedFiles.has(entry.name)) continue;

  const extension = path.extname(entry.name).toLowerCase();
  if (!staticExtensions.has(extension) && entry.name !== "_redirects") continue;

  fs.copyFileSync(
    path.join(projectRoot, entry.name),
    path.join(outputDirectory, entry.name),
  );
}

const vendorDirectory = path.join(projectRoot, "vendor");
if (fs.existsSync(vendorDirectory)) {
  fs.cpSync(vendorDirectory, path.join(outputDirectory, "vendor"), {
    recursive: true,
  });
}
