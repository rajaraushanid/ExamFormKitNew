(() => {
  const analyticsId = "G-Q8ZLRFFMSR";
  const consentCookieName = "examformkit_analytics_consent";
  const consentMaxAge = 60 * 60 * 24 * 180;
  let banner;

  function getConsentChoice() {
    const entry = document.cookie
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(`${consentCookieName}=`));
    return entry ? decodeURIComponent(entry.slice(consentCookieName.length + 1)) : null;
  }

  function saveConsentChoice(choice) {
    const secureAttribute = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${consentCookieName}=${encodeURIComponent(choice)}; Path=/; Max-Age=${consentMaxAge}; SameSite=Lax${secureAttribute}`;
  }

  function loadAnalytics() {
    if (window.examFormKitAnalyticsLoaded) return;
    window.examFormKitAnalyticsLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("config", analyticsId, { anonymize_ip: true });

    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${analyticsId}`;
    script.referrerPolicy = "strict-origin-when-cross-origin";
    document.head.appendChild(script);
  }

  function closeBanner() {
    if (banner) banner.hidden = true;
  }

  function chooseConsent(choice) {
    saveConsentChoice(choice);
    if (choice === "accepted") {
      loadAnalytics();
    } else if (typeof window.gtag === "function") {
      window.gtag("consent", "update", { analytics_storage: "denied" });
    }
    closeBanner();
  }

  function openPreferences() {
    if (!banner) return;
    banner.hidden = false;
    banner.querySelector("[data-consent-accept]").focus();
  }

  function createBanner() {
    banner = document.createElement("aside");
    banner.className = "consent-banner";
    banner.setAttribute("aria-label", "Privacy and analytics choices");
    banner.innerHTML = `
      <div class="consent-banner-inner">
        <p class="consent-banner-copy"><strong>Optional analytics:</strong> GA4 sirf aapki permission ke baad chalega. Photos aur documents browser mein hi process hote hain. <a href="privacy-policy.html">Privacy details</a></p>
        <div class="consent-banner-actions">
          <button type="button" class="consent-button consent-button-primary" data-consent-accept>Allow analytics</button>
          <button type="button" class="consent-button" data-consent-reject>Reject</button>
        </div>
      </div>
    `;
    banner.querySelector("[data-consent-accept]").addEventListener("click", () => chooseConsent("accepted"));
    banner.querySelector("[data-consent-reject]").addEventListener("click", () => chooseConsent("rejected"));

    const header = document.querySelector("header");
    if (header) {
      header.insertAdjacentElement("afterend", banner);
    } else {
      document.body.prepend(banner);
    }
  }

  function addPreferencesButton() {
    const footer = document.querySelector("footer");
    if (!footer) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "consent-settings-button";
    button.textContent = "Cookie settings";
    button.addEventListener("click", openPreferences);
    footer.appendChild(button);
  }

  createBanner();
  addPreferencesButton();

  if (getConsentChoice() === "accepted") {
    loadAnalytics();
    closeBanner();
  } else if (getConsentChoice() === "rejected") {
    closeBanner();
  }

  window.ExamFormKitConsent = {
    getChoice: getConsentChoice,
    openPreferences,
  };
})();
