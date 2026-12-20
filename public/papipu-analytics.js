(function () {
  "use strict";

  var routes = ["/", "/info", "/contact"];
  var ranks = ["normal", "bronze", "silver", "gold", "world-record"];

  function track(eventName, params) {
    if (typeof window.gtag !== "function") return;
    var path = window.location.pathname;
    if (routes.indexOf(path) === -1) return;

    // Never forward arbitrary event properties, URL parameters or referrer data.
    var payload = {
      app_name: "papipu_button",
      page_path: path,
      page_location: window.location.origin + path,
      page_referrer: "",
    };
    if (params && ranks.indexOf(params.rank) !== -1) payload.rank = params.rank;
    window.gtag("event", eventName, payload);
  }

  function trackPageView() {
    track("page_view");
  }

  window.PapipuAnalytics = {
    trackPageView: trackPageView,
    trackMainButtonClick: function (params) {
      track("main_button_click", params);
    },
    trackShareClick: function (params) {
      track("share_click", params);
    },
    trackSaveImageClick: function (params) {
      track("save_image_click", params);
    },
    trackSupportClick: function (params) {
      track("support_click", params);
    },
    trackPwaInstallHintClick: function (params) {
      track("pwa_install_hint_click", params);
    },
    trackPwaInstallHintClose: function (params) {
      track("pwa_install_hint_close", params);
    },
  };

  // The footer is remounted when returning from Info or Contact.
  document.addEventListener("click", function (event) {
    if (event.target instanceof Element && event.target.closest("#papipu-support-link")) {
      window.PapipuAnalytics.trackSupportClick();
    }
  });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", trackPageView, { once: true });
  } else {
    trackPageView();
  }
})();
