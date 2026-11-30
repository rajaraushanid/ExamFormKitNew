(() => {
  const installButtonHost = document.querySelector(
    ".privacy-strip > div, .rtps-privacy-inner",
  );

  if (!installButtonHost) return;

  const installButton = document.createElement("button");
  installButton.className = "install-app-button";
  installButton.type = "button";
  installButton.hidden = true;
  installButton.setAttribute("aria-label", "Install ExamFormKit app");
  installButton.title = "Install ExamFormKit";
  installButton.innerHTML = `<svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="M10 2.75v9m0 0 3.25-3.25M10 11.75 6.75 8.5M4 13.25v2A1.75 1.75 0 0 0 5.75 17h8.5A1.75 1.75 0 0 0 16 15.25v-2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Install App</span>`;
  installButtonHost.append(installButton);

  const isInstalled = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    navigator.standalone === true;

  let installPromptEvent = null;

  const syncInstallButton = () => {
    installButton.hidden = isInstalled() || !installPromptEvent;
  };

  syncInstallButton();

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPromptEvent = event;
    syncInstallButton();
  });

  installButton.addEventListener("click", async () => {
    if (!installPromptEvent) return;

    const promptEvent = installPromptEvent;
    installPromptEvent = null;
    installButton.disabled = true;

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === "accepted") installButton.hidden = true;
    } catch (error) {
      console.warn("App installation prompt could not be opened:", error);
    } finally {
      installButton.disabled = false;
      syncInstallButton();
    }
  });

  window.addEventListener("appinstalled", () => {
    installPromptEvent = null;
    syncInstallButton();
  });
})();
