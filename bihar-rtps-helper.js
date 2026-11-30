(() => {
  const imageUtils = window.ExamFormKitImageUtils;
  const imageState = { front: null, back: null };
  let currentAadhaarPdf = null;
  let currentDeclarationPdf = null;
  let isGenerating = false;
  let cropper = null;
  let cropSide = null;
  let cropFocusTarget = null;

  const cleanScanToggle = document.getElementById("rtpsCleanScan");
  const targetSizeInput = document.getElementById("rtpsTargetKb");
  const makePdfButton = document.getElementById("rtpsMakePdf");
  const pdfResult = document.getElementById("rtpsPdfResult");
  const pdfStatus = document.getElementById("rtpsPdfStatus");
  const pdfDownload = document.getElementById("rtpsPdfDownload");
  const pdfShare = document.getElementById("rtpsPdfShare");
  const cropModal = document.getElementById("rtpsCropModal");
  const cropImage = document.getElementById("rtpsCropImage");
  const saveCropButton = document.getElementById("rtpsSaveCrop");

  function setStatus(element, message, state = "") {
    element.textContent = message;
    element.classList.toggle("is-error", state === "error");
    element.classList.toggle("is-success", state === "success");
    element.classList.toggle("is-warning", state === "warning");
  }

  function revokeBlobUrl(source) {
    if (typeof source === "string" && source.startsWith("blob:")) URL.revokeObjectURL(source);
  }

  function clearAadhaarPdf() {
    if (currentAadhaarPdf) URL.revokeObjectURL(currentAadhaarPdf);
    currentAadhaarPdf = null;
    pdfResult.classList.add("hidden");
    pdfDownload.removeAttribute("href");
    pdfShare.disabled = true;
  }

  function updateUploadControls() {
    makePdfButton.disabled = isGenerating || !imageState.front || !imageState.back;
  }

  function renderPreview(side) {
    const item = imageState[side];
    const preview = document.querySelector(`[data-preview="${side}"]`);
    preview.classList.toggle("hidden", !item);
    if (!item) return;
    const image = document.querySelector(`[data-image="${side}"]`);
    image.src = item.source;
    document.querySelector(`[data-filename="${side}"]`).textContent = item.name;
  }

  async function convertImageFile(file) {
    if (imageUtils?.isHeicImageFile(file)) {
      if (typeof window.heic2any !== "function") throw new Error("HEIC photo convert nahi ho paayi. Gallery se JPG chunein.");
      const converted = await window.heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 });
      return Array.isArray(converted) ? converted[0] : converted;
    }
    if (!imageUtils?.isSupportedImageFile(file)) throw new Error("JPG, PNG, WebP ya HEIC image chunein.");
    return file;
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Image open nahi hui. Dobara chunein."));
      image.src = source;
    });
  }

  async function handleUpload(file, side) {
    if (!file) return;
    setStatus(pdfStatus, "");
    clearAadhaarPdf();
    try {
      const preparedBlob = await convertImageFile(file);
      const source = URL.createObjectURL(preparedBlob);
      try {
        await loadImage(source);
      } catch (error) {
        revokeBlobUrl(source);
        throw error;
      }
      revokeBlobUrl(imageState[side]?.source);
      imageState[side] = { source, name: file.name, type: preparedBlob.type || file.type };
      renderPreview(side);
      setStatus(pdfStatus, `${side === "front" ? "Front" : "Back"} image device par ready hai.`, "success");
    } catch (error) {
      setStatus(pdfStatus, error.message || "Image process nahi hui. Dobara try karein.", "error");
    } finally {
      updateUploadControls();
    }
  }

  document.querySelectorAll(".rtps-file-input").forEach(input => {
    input.addEventListener("change", event => {
      const file = event.currentTarget.files?.[0];
      handleUpload(file, event.currentTarget.dataset.side);
      event.currentTarget.value = "";
    });
  });

  document.querySelectorAll("[data-remove]").forEach(button => {
    button.addEventListener("click", () => {
      const side = button.dataset.remove;
      revokeBlobUrl(imageState[side]?.source);
      imageState[side] = null;
      renderPreview(side);
      clearAadhaarPdf();
      setStatus(pdfStatus, `${side === "front" ? "Front" : "Back"} image hata di gayi hai.`);
      updateUploadControls();
    });
  });

  function openCropEditor(side, trigger) {
    if (!window.Cropper || !imageState[side]) {
      setStatus(pdfStatus, "Crop tool load nahi hua. Image ko dobara chunein.", "error");
      return;
    }
    cropSide = side;
    cropFocusTarget = trigger;
    cropModal.classList.remove("hidden");
    cropModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("rtps-modal-open");
    saveCropButton.disabled = true;

    let cropperInitialized = false;
    const initializeCropper = () => {
      if (cropperInitialized || !cropImage.naturalWidth) return;
      cropperInitialized = true;
      cropImage.onload = null;
      cropper = new window.Cropper(cropImage, {
        viewMode: 1,
        autoCropArea: 0.94,
        responsive: true,
        background: false,
        ready: () => {
          saveCropButton.disabled = false;
          cropModal.querySelector("[data-crop-close]").focus();
        },
      });
    };
    cropImage.onload = initializeCropper;
    cropImage.onerror = () => setStatus(pdfStatus, "Image crop preview open nahi hui.", "error");
    cropImage.src = imageState[side].source;
    if (cropImage.complete && cropImage.naturalWidth) requestAnimationFrame(initializeCropper);
    cropModal.querySelector("[data-crop-close]").focus();
  }

  function closeCropEditor(restoreFocus = true) {
    if (cropper) cropper.destroy();
    cropper = null;
    cropImage.onload = null;
    cropImage.onerror = null;
    cropModal.classList.add("hidden");
    cropModal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("rtps-modal-open");
    if (restoreFocus) requestAnimationFrame(() => cropFocusTarget?.focus());
  }

  document.querySelectorAll("[data-crop]").forEach(button => {
    button.addEventListener("click", () => openCropEditor(button.dataset.crop, button));
  });
  cropModal.querySelectorAll("[data-crop-close]").forEach(button => button.addEventListener("click", () => closeCropEditor()));
  cropModal.addEventListener("click", event => {
    if (event.target === cropModal) closeCropEditor();
  });
  cropModal.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeCropEditor();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...cropModal.querySelectorAll("button:not(:disabled)")];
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
  document.getElementById("rtpsRotateCrop").addEventListener("click", () => cropper?.rotate(90));
  saveCropButton.addEventListener("click", () => {
    if (!cropper || !cropSide) return;
    try {
      const canvas = cropper.getCroppedCanvas({ maxWidth: 2200, maxHeight: 2200, fillColor: "#fff", imageSmoothingEnabled: true, imageSmoothingQuality: "high" });
      if (!canvas) throw new Error("Crop image taiyaar nahi hui.");
      revokeBlobUrl(imageState[cropSide].source);
      imageState[cropSide].source = canvas.toDataURL("image/jpeg", 0.94);
      imageState[cropSide].name = `${imageState[cropSide].name.replace(/\.[^.]+$/, "")} (cropped).jpg`;
      const side = cropSide;
      closeCropEditor(false);
      renderPreview(side);
      clearAadhaarPdf();
      setStatus(pdfStatus, `${side === "front" ? "Front" : "Back"} crop save ho gaya.`, "success");
      requestAnimationFrame(() => cropFocusTarget?.focus());
    } catch {
      setStatus(pdfStatus, "Crop save nahi hua. Dobara try karein.", "error");
    }
  });

  function fitImageInPdf(doc, image, x, y, width, height, maxDimension, quality) {
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("PDF canvas start nahi hua.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const ratio = Math.min(width / canvas.width, height / canvas.height);
    const drawWidth = canvas.width * ratio;
    const drawHeight = canvas.height * ratio;
    doc.addImage(dataUrl, "JPEG", x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight, undefined, "FAST");
  }

  async function buildAadhaarPdf(images, maxDimension, quality) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(30, 41, 59);
    doc.text("ID DOCUMENT - FRONT SIDE", 105, 17, { align: "center" });
    fitImageInPdf(doc, images[0], 12, 23, 186, 119, maxDimension, quality);
    doc.setDrawColor(203, 213, 225);
    doc.line(24, 148, 186, 148);
    doc.text("ID DOCUMENT - BACK SIDE", 105, 158, { align: "center" });
    fitImageInPdf(doc, images[1], 12, 164, 186, 119, maxDimension, quality);
    return doc.output("blob");
  }

  async function generateAadhaarPdf() {
    if (!imageState.front || !imageState.back || isGenerating) return;
    let targetKb = Number.parseInt(targetSizeInput.value, 10);
    if (!Number.isFinite(targetKb)) targetKb = 200;
    targetKb = Math.min(200, Math.max(50, targetKb));
    targetSizeInput.value = String(targetKb);
    isGenerating = true;
    updateUploadControls();
    clearAadhaarPdf();
    setStatus(pdfStatus, "PDF taiyaar ho raha hai. Dono images isi device par process hongi.");

    try {
      if (!window.jspdf?.jsPDF) throw new Error("PDF tool load nahi hua. Page reload karke try karein.");
      let sources = [imageState.front.source, imageState.back.source];
      if (cleanScanToggle.checked) {
        const cleaned = await Promise.all(sources.map(async (source, index) => {
          try {
            return await imageUtils.createCleanScanImage(source);
          } catch {
            setStatus(pdfStatus, `${index === 0 ? "Front" : "Back"} par Clean Scan apply nahi hua; original image use hogi.`, "warning");
            return source;
          }
        }));
        sources = cleaned;
      }
      const images = await Promise.all(sources.map(loadImage));
      const attempts = [[1500, 0.82], [1300, 0.73], [1100, 0.64], [900, 0.52], [760, 0.42], [620, 0.32], [500, 0.23]];
      let bestBlob = null;
      for (const [maxDimension, quality] of attempts) {
        bestBlob = await buildAadhaarPdf(images, maxDimension, quality);
        if (bestBlob.size / 1024 <= targetKb) break;
      }
      currentAadhaarPdf = URL.createObjectURL(bestBlob);
      pdfDownload.href = currentAadhaarPdf;
      const finalKb = bestBlob.size / 1024;
      document.getElementById("rtpsPdfResultSize").textContent = `${finalKb.toFixed(1)} KB · target ${targetKb} KB`;
      document.getElementById("rtpsPdfResultTitle").textContent = finalKb <= targetKb ? "PDF target ke andar hai" : "PDF target se bada hai";
      pdfResult.classList.remove("hidden");
      pdfShare.disabled = false;
      setStatus(pdfStatus, finalKb <= targetKb ? "One-page A4 PDF taiyaar hai." : "PDF ban gaya, lekin selected size target meet nahi hua. Readability ke liye target badha kar try karein.", finalKb <= targetKb ? "success" : "warning");
      requestAnimationFrame(() => pdfResult.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" }));
    } catch (error) {
      setStatus(pdfStatus, error.message || "PDF nahi ban paayi. Dobara try karein.", "error");
    } finally {
      isGenerating = false;
      updateUploadControls();
    }
  }

  makePdfButton.addEventListener("click", generateAadhaarPdf);
  cleanScanToggle.addEventListener("change", clearAadhaarPdf);
  targetSizeInput.addEventListener("change", clearAadhaarPdf);
  pdfShare.addEventListener("click", async () => {
    if (!currentAadhaarPdf) return;
    try {
      const response = await fetch(currentAadhaarPdf);
      const file = new File([await response.blob()], "RTPS_ID_Front_Back.pdf", { type: "application/pdf" });
      if (!navigator.share || (navigator.canShare && !navigator.canShare({ files: [file] }))) {
        setStatus(pdfStatus, "Is browser mein direct file share supported nahi hai. Download PDF karke phone ke Share option se bhejein.", "warning");
        return;
      }
      await navigator.share({ files: [file], title: "RTPS ID PDF" });
      setStatus(pdfStatus, "PDF share menu open ho gaya.", "success");
    } catch (error) {
      if (error.name !== "AbortError") setStatus(pdfStatus, "Share nahi ho saka. PDF download karke share karein.", "warning");
    }
  });

  const certificateType = document.getElementById("rtpsCertificateType");
  const incomeField = document.getElementById("rtpsIncomeField");
  const incomeInput = document.getElementById("rtpsAnnualIncome");
  const casteField = document.getElementById("rtpsCasteField");
  const casteInput = document.getElementById("rtpsCaste");
  const declarationForm = document.getElementById("rtpsDeclarationForm");
  const declarationStatus = document.getElementById("rtpsDeclarationStatus");
  const declarationResult = document.getElementById("rtpsDeclarationResult");
  const declarationDownload = document.getElementById("rtpsDeclarationDownload");

  function updateConditionalFields() {
    const needsIncome = ["income", "ncl"].includes(certificateType.value);
    const needsCaste = ["caste", "ncl"].includes(certificateType.value);
    incomeField.classList.toggle("hidden", !needsIncome);
    incomeInput.required = needsIncome;
    casteField.classList.toggle("hidden", !needsCaste);
    casteInput.required = needsCaste;
  }
  certificateType.addEventListener("change", updateConditionalFields);
  updateConditionalFields();

  function wrapCanvasText(context, text, x, y, maxWidth, lineHeight) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      context.fillText("Not provided", x, y);
      return y + lineHeight;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) {
        context.fillText(line, x, y);
        y += lineHeight;
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) {
      context.fillText(line, x, y);
      y += lineHeight;
    }
    return y;
  }

  function makeDeclarationCanvas(values) {
    const canvas = document.createElement("canvas");
    canvas.width = 1240;
    canvas.height = 1754;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Declaration canvas start nahi hua.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "#cbd5e1";
    context.lineWidth = 3;
    context.strokeRect(45, 45, 1150, 1664);
    context.textBaseline = "top";
    context.textAlign = "center";
    context.fillStyle = "#0f172a";
    context.font = '700 42px "Noto Sans Devanagari", Mangal, Arial, sans-serif';
    context.fillText("SWA-GHOSHNA PATRA", 620, 104);
    context.fillStyle = "#475569";
    context.font = '600 23px Arial, sans-serif';
    context.fillText("SAHAYAK DRAFT - Official RTPS format check karein", 620, 164);
    context.strokeStyle = "#cbd5e1";
    context.beginPath();
    context.moveTo(100, 220);
    context.lineTo(1140, 220);
    context.stroke();

    let y = 270;
    context.textAlign = "left";
    context.fillStyle = "#1e293b";
    context.font = '25px "Noto Sans Devanagari", Mangal, Arial, sans-serif';
    const declaration = `Main ghoshna karta/karti hoon ki is certificate application mein di gayi jaankari meri jaankari aur vishwas ke anusaar sahi hai. Galat jaankari dene par niyamanusar zimmedari meri hogi.`;
    y = wrapCanvasText(context, declaration, 110, y, 1020, 38) + 24;

    const details = [
      ["Certificate type", values.certificate],
      ["Aavedak ka Naam", values.applicant],
      ["Pita / Pati ka Naam", values.guardian],
      ["Village / Mohalla", values.village],
      ["Post Office", values.postOffice],
      ["Thana", values.policeStation],
      ["Block (Prakhand)", values.block],
      ["Jila (District)", values.district],
    ];
    if (values.income) details.push(["Varshik Aay (INR)", values.income]);
    if (values.caste) details.push(["Jati", values.caste]);

    for (const [label, value] of details) {
      context.fillStyle = "#334155";
      context.font = '700 21px Arial, sans-serif';
      context.fillText(label, 110, y);
      context.fillStyle = "#0f172a";
      context.font = '23px "Noto Sans Devanagari", Mangal, Arial, sans-serif';
      const valueEnd = wrapCanvasText(context, value, 350, y, 780, 31);
      y = Math.max(y + 30, valueEnd) + 8;
      context.strokeStyle = "#e2e8f0";
      context.beginPath();
      context.moveTo(110, y);
      context.lineTo(1130, y);
      context.stroke();
      y += 15;
    }

    const signatureY = Math.max(1400, y + 70);
    context.strokeStyle = "#334155";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(720, signatureY);
    context.lineTo(1110, signatureY);
    context.stroke();
    context.fillStyle = "#334155";
    context.textAlign = "center";
    context.font = '24px Arial, sans-serif';
    context.fillText("Aavedak ke hastakshar", 915, signatureY + 18);
    context.textAlign = "left";
    context.font = '23px Arial, sans-serif';
    context.fillText(`Date: ${new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "long", year: "numeric" }).format(new Date())}`, 110, signatureY + 18);
    context.fillStyle = "#64748b";
    context.font = '20px Arial, sans-serif';
    context.fillText("Yeh sahayak draft hai; ServicePlus par diya gaya prescribed form/format follow karein.", 110, 1620);
    return canvas;
  }

  declarationForm.addEventListener("submit", event => {
    event.preventDefault();
    if (!declarationForm.reportValidity()) return;
    try {
      if (!window.jspdf?.jsPDF) throw new Error("PDF tool load nahi hua. Page reload karke try karein.");
      const certificateLabels = {
        income: "Aay Praman Patra (Income)",
        caste: "Jati Praman Patra (Caste)",
        residence: "Niwas Praman Patra (Residence)",
        ncl: "NCL (Non-Creamy Layer)",
      };
      const values = {
        certificate: certificateLabels[certificateType.value],
        applicant: document.getElementById("rtpsApplicantName").value.trim(),
        guardian: document.getElementById("rtpsGuardianName").value.trim(),
        village: document.getElementById("rtpsVillage").value.trim(),
        postOffice: document.getElementById("rtpsPostOffice").value.trim(),
        policeStation: document.getElementById("rtpsPoliceStation").value.trim(),
        block: document.getElementById("rtpsBlock").value.trim(),
        district: document.getElementById("rtpsDistrict").value.trim(),
        income: incomeInput.required ? incomeInput.value.trim() : "",
        caste: casteInput.required ? casteInput.value.trim() : "",
      };
      const canvas = makeDeclarationCanvas(values);
      const doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
      doc.addImage(canvas.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, 210, 297, undefined, "FAST");
      const blob = doc.output("blob");
      if (currentDeclarationPdf) URL.revokeObjectURL(currentDeclarationPdf);
      currentDeclarationPdf = URL.createObjectURL(blob);
      const filename = `Swa-Ghoshna-${certificateType.value}-Draft.pdf`;
      declarationDownload.href = currentDeclarationPdf;
      declarationDownload.download = filename;
      declarationResult.classList.remove("hidden");
      setStatus(declarationStatus, "A4 declaration draft taiyaar hai. Download se pehle details check karein.", "success");
      requestAnimationFrame(() => declarationResult.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" }));
    } catch (error) {
      setStatus(declarationStatus, error.message || "Declaration PDF nahi bani. Dobara try karein.", "error");
    }
  });

  window.addEventListener("pagehide", () => {
    revokeBlobUrl(imageState.front?.source);
    revokeBlobUrl(imageState.back?.source);
    revokeBlobUrl(currentAadhaarPdf);
    revokeBlobUrl(currentDeclarationPdf);
  });
})();
