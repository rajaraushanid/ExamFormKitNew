const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const vendorDirectory = path.join(projectRoot, "vendor");
const assets = [
  ["cropperjs/dist/cropper.min.css", "cropper.min.css"],
  ["cropperjs/dist/cropper.min.js", "cropper.min.js"],
  ["heic2any/dist/heic2any.min.js", "heic2any.min.js"],
  ["jszip/dist/jszip.min.js", "jszip.min.js"],
  ["jspdf/dist/jspdf.umd.min.js", "jspdf.umd.min.js"],
  ["lucide/dist/umd/lucide.min.js", "lucide.min.js"],
];

fs.mkdirSync(vendorDirectory, { recursive: true });

for (const [packagePath, outputName] of assets) {
  const source = path.join(projectRoot, "node_modules", packagePath);
  const destination = path.join(vendorDirectory, outputName);
  fs.copyFileSync(source, destination);
}
