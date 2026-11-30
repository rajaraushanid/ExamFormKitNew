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

  function smoothStep(edge0, edge1, value) {
    const amount = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
    return amount * amount * (3 - 2 * amount);
  }

  function createCleanScanImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        try {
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
          resolve(canvas.toDataURL("image/jpeg", 0.94));
        } catch (error) {
          reject(error);
        }
      };
      image.onerror = () => reject(new Error("Document image could not be loaded."));
      image.src = source;
    });
  }

  return { isHeicImageFile, isSupportedImageFile, createCleanScanImage };
});
