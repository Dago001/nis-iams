(function () {
  "use strict";

  // 1. Strict 5-digit Service No (0-9 only, no letters allowed)
  var usernameInput = document.getElementById("username");
  var loginForm = document.getElementById("kc-form-login");
  var loginBtn = document.getElementById("kc-login");
  var clientErrorBox = document.getElementById("nis-client-error");
  var clientErrorText = document.getElementById("nis-client-error-text");

  function sanitizeServiceNo(value) {
    return String(value || "").replace(/\D/g, "").slice(0, 5);
  }

  function showClientError(msg) {
    if (!clientErrorBox || !clientErrorText) return;
    clientErrorText.textContent = msg;
    clientErrorBox.classList.remove("nis-hidden");
  }

  function hideClientError() {
    if (!clientErrorBox) return;
    clientErrorBox.classList.add("nis-hidden");
  }

  if (usernameInput) {
    if (usernameInput.value) {
      usernameInput.value = sanitizeServiceNo(usernameInput.value);
    }

    usernameInput.addEventListener("input", function () {
      var clean = sanitizeServiceNo(usernameInput.value);
      if (usernameInput.value !== clean) {
        usernameInput.value = clean;
      }
      hideClientError();
    });

    usernameInput.addEventListener("paste", function () {
      setTimeout(function () {
        usernameInput.value = sanitizeServiceNo(usernameInput.value);
      }, 0);
    });
  }

  if (loginForm) {
    loginForm.addEventListener("submit", function (event) {
      hideClientError();
      if (usernameInput) {
        var clean = sanitizeServiceNo(usernameInput.value);
        usernameInput.value = clean;
        if (!/^\d{5}$/.test(clean)) {
          event.preventDefault();
          showClientError("Service No must be exactly 5 digits (0-9, no letters allowed).");
          usernameInput.focus();
          return;
        }
      }
      var passwordInput = document.getElementById("password");
      if (passwordInput && !passwordInput.value) {
        event.preventDefault();
        showClientError("Please enter your password.");
        passwordInput.focus();
        return;
      }
      if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.textContent = "Signing In...";
      }
    });
  }

  // 2. Password visibility toggle
  var toggleBtn = document.getElementById("nis-toggle-password");
  var passwordField = document.getElementById("password");
  var eyeOpen = document.getElementById("nis-eye-open");
  var eyeClosed = document.getElementById("nis-eye-closed");

  if (toggleBtn && passwordField) {
    toggleBtn.addEventListener("click", function () {
      var isHidden = passwordField.type === "password";
      passwordField.type = isHidden ? "text" : "password";
      toggleBtn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
      if (eyeOpen && eyeClosed) {
        eyeOpen.classList.toggle("nis-hidden", isHidden);
        eyeClosed.classList.toggle("nis-hidden", !isHidden);
      }
    });
  }

  // 3. Rotating NIS Technology Building photos on the left hero panel
  var slides = document.querySelectorAll(".nis-hero-slide");
  var dots = document.querySelectorAll(".nis-dot");
  var captionEl = document.getElementById("nis-slide-caption");
  var current = 0;

  function setSlide(idx) {
    if (!slides.length) return;
    current = (idx + slides.length) % slides.length;
    slides.forEach(function (slide, i) {
      slide.classList.toggle("is-active", i === current);
    });
    dots.forEach(function (dot, i) {
      dot.classList.toggle("is-active", i === current);
    });
    if (captionEl && slides[current]) {
      captionEl.textContent = slides[current].getAttribute("data-caption") || "";
    }
  }

  dots.forEach(function (dot) {
    dot.addEventListener("click", function () {
      var idx = Number(dot.getAttribute("data-slide") || "0");
      setSlide(idx);
    });
  });

  if (slides.length > 1) {
    setInterval(function () {
      setSlide(current + 1);
    }, 5500);
  }
})();
