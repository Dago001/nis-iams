<#macro username>
  <div class="nis-field">
    <label for="kc-attempted-username" class="nis-label">${msg("username")}</label>
    <div class="nis-input-row">
      <input id="kc-attempted-username" class="nis-input nis-input-mono" value="${auth.attemptedUsername!''}" readonly />
      <#if url.loginRestartFlowUrl??>
        <a id="reset-login" class="nis-reset-link" href="${url.loginRestartFlowUrl}" title="${msg('restartLoginTooltip')}">Change</a>
      </#if>
    </div>
  </div>
</#macro>

<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false>
<!DOCTYPE html>
<html lang="en" class="nis-html">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="robots" content="noindex, nofollow" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${msg("loginTitle", (realm.displayName!''))}</title>
  <link rel="icon" type="image/png" href="${url.resourcesPath}/img/nis-logo.png" />
  <#if properties.styles?has_content>
    <#list properties.styles?split(' ') as style>
      <#if style?has_content>
        <link href="${url.resourcesPath}/${style}" rel="stylesheet" />
      </#if>
    </#list>
  </#if>
  <#if scripts??>
    <#list scripts as script>
      <script src="${script}" type="text/javascript"></script>
    </#list>
  </#if>
</head>
<body class="nis-body">
  <div class="nis-shell">
    <!-- Left Institutional Hero Panel (Matches NIS-IAMS Portal) -->
    <aside class="nis-hero" aria-label="Nigeria Immigration Service Identity Banner" data-resources="${url.resourcesPath}">
      <div class="nis-hero-slides" id="nis-hero-slides">
        <div class="nis-hero-slide is-active" data-caption="NIS Technology Building — Service Headquarters, Abuja" style="background-image:url('${url.resourcesPath}/img/nis-tech-building.jpg')"></div>
        <div class="nis-hero-slide" data-caption="Nigeria Immigration Service — Technology Complex" style="background-image:url('${url.resourcesPath}/img/nis-1.jpeg')"></div>
        <div class="nis-hero-slide" data-caption="NIS Digital Operations &amp; Access Centre" style="background-image:url('${url.resourcesPath}/img/nis-2.jpeg')"></div>
        <div class="nis-hero-slide" data-caption="NIS Enterprise Technology Wing — Abuja" style="background-image:url('${url.resourcesPath}/img/nis-3.jpeg')"></div>
        <div class="nis-hero-slide" data-caption="Service Headquarters — Institutional Architecture" style="background-image:url('${url.resourcesPath}/img/nis-4.jpeg')"></div>
        <div class="nis-hero-slide" data-caption="NIS Central ICT Infrastructure Hub" style="background-image:url('${url.resourcesPath}/img/nis-5.jpeg')"></div>
        <div class="nis-hero-slide" data-caption="Nigeria Immigration Service — Modern Operations" style="background-image:url('${url.resourcesPath}/img/nis-6.jpeg')"></div>
      </div>
      <div class="nis-hero-overlay"></div>

      <div class="nis-hero-content">
        <div class="nis-hero-brand">
          <div class="nis-emblem-pill">
            <img src="${url.resourcesPath}/img/nis-logo-white.png" alt="Nigeria Immigration Service Official Logo" />
          </div>
          <div>
            <p class="nis-hero-republic">Federal Republic of Nigeria</p>
            <h1 class="nis-hero-agency">Nigeria Immigration Service</h1>
          </div>
        </div>

        <div class="nis-hero-copy">
          <h2>Integrated Administrative<br />Management System</h2>
          <p>
            Unified, role-governed Single Sign-On access to authorised Nigeria Immigration Service
            operational, administrative and intelligence applications.
          </p>
        </div>

        <div class="nis-hero-footer">
          <span id="nis-slide-caption">NIS Technology Building — Service Headquarters, Abuja</span>
          <div class="nis-slide-dots" id="nis-slide-dots" role="tablist" aria-label="NIS Technology Building photos">
            <button type="button" class="nis-dot is-active" data-slide="0" aria-label="Show photo 1"></button>
            <button type="button" class="nis-dot" data-slide="1" aria-label="Show photo 2"></button>
            <button type="button" class="nis-dot" data-slide="2" aria-label="Show photo 3"></button>
            <button type="button" class="nis-dot" data-slide="3" aria-label="Show photo 4"></button>
            <button type="button" class="nis-dot" data-slide="4" aria-label="Show photo 5"></button>
            <button type="button" class="nis-dot" data-slide="5" aria-label="Show photo 6"></button>
            <button type="button" class="nis-dot" data-slide="6" aria-label="Show photo 7"></button>
          </div>
        </div>
      </div>
    </aside>

    <!-- Right Authentication Panel -->
    <main class="nis-main">
      <div class="nis-mobile-brand">
        <img src="${url.resourcesPath}/img/nis-logo.png" alt="Nigeria Immigration Service Logo" />
        <div>
          <p class="nis-mobile-agency">Nigeria Immigration Service</p>
          <p class="nis-mobile-title">NIS-IAMS Central Identity SSO</p>
        </div>
      </div>

      <div class="nis-card-wrap">
        <div class="nis-card">
          <div class="nis-card-header">
            <div class="nis-card-emblem-row">
              <img src="${url.resourcesPath}/img/nis-logo.png" alt="Nigeria Immigration Service Coat of Arms" class="nis-card-logo" />
              <div>
                <div class="nis-card-kicker">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                  <span>Authorised Officer SSO</span>
                </div>
                <p class="nis-card-subagency">Nigeria Immigration Service</p>
              </div>
            </div>

            <h2 class="nis-card-title"><#nested "header"></h2>
            <p class="nis-card-subtitle">
              Authenticate using your 5-digit Service No and institutional credentials.
            </p>
          </div>

          <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
            <div role="alert" class="nis-alert nis-alert-${message.type}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span>${kcSanitize(message.summary)?no_esc}</span>
            </div>
          </#if>

          <#nested "form">

          <#if displayInfo>
            <div class="nis-info-box">
              <#nested "info">
            </div>
          </#if>
        </div>
      </div>

      <footer class="nis-footer">
        Official System of the Nigeria Immigration Service &bull; Unauthorised access is strictly
        prohibited and monitored under Nigerian law.
      </footer>
    </main>
  </div>

  <#if properties.scripts?has_content>
    <#list properties.scripts?split(' ') as script>
      <#if script?has_content>
        <script src="${url.resourcesPath}/${script}" defer></script>
      </#if>
    </#list>
  </#if>
</body>
</html>
</#macro>
