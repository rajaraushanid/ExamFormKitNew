(function (root, createImageUtils) {
  const imageUtils = createImageUtils();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = imageUtils;
  }

  root.ExamFormKitImageUtils = imageUtils;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const supportedImageTypes = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
  ]);
  const heicExtensions = new Set(["heic", "heif"]);
  const supportedExtensions = new Set(["jpg", "jpeg", "png", "webp", ...heicExtensions]);

  function getExtension(file) {
    const name = typeof file?.name === "string" ? file.name : "";
    const dotIndex = name.lastIndexOf(".");
    return dotIndex === -1 ? "" : name.slice(dotIndex + 1).toLowerCase();
  }

  function isHeicImageFile(file) {
    if (!file) return false;
    const type = typeof file.type === "string" ? file.type.toLowerCase() : "";
    return type === "image/heic" || type === "image/heif" || heicExtensions.has(getExtension(file));
  }

  function isSupportedImageFile(file) {
    if (!file) return false;
    const type = typeof file.type === "string" ? file.type.toLowerCase() : "";
    const extension = getExtension(file);
    const typeIsGeneric = !type || type === "application/octet-stream";
    return supportedImageTypes.has(type) || (typeIsGeneric && supportedExtensions.has(extension));
  }

  return { isHeicImageFile, isSupportedImageFile };
});
