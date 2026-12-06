<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('username','password') displayInfo=false; section>
  <#if section = "header">
    ${msg("loginAccountTitle")}
  <#elseif section = "form">
    <div id="kc-form">
      <div id="kc-form-wrapper">
        <#if realm.password>
          <form id="kc-form-login" class="nis-form" action="${url.loginAction}" method="post" novalidate>
            <#if messagesPerField.existsError('username','password')>
              <div role="alert" class="nis-alert nis-alert-error" id="input-error" aria-live="polite">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="8" x2="12" y2="12"></line>
                  <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                <span>${kcSanitize(messagesPerField.getFirstError('username','password'))?no_esc}</span>
              </div>
            </#if>

            <div id="nis-client-error" role="alert" class="nis-alert nis-alert-error nis-hidden" aria-live="polite">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span id="nis-client-error-text"></span>
            </div>

            <#if !usernameHidden??>
              <div class="nis-field">
                <label for="username" class="nis-label">${msg("username")}</label>
                <input
                  tabindex="1"
                  id="username"
                  name="username"
                  value="${(login.username!'')}"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]{5}"
                  maxlength="5"
                  autocomplete="off"
                  placeholder="e.g. 00412"
                  autofocus
                  dir="ltr"
                  class="nis-input nis-input-mono"
                  aria-invalid="<#if messagesPerField.existsError('username','password')>true<#else>false</#if>"
                />
              </div>
            </#if>

            <div class="nis-field">
              <label for="password" class="nis-label">${msg("password")}</label>
              <div class="nis-password-wrap" dir="ltr">
                <input
                  tabindex="2"
                  id="password"
                  name="password"
                  type="password"
                  autocomplete="current-password"
                  placeholder="Enter your password"
                  class="nis-input nis-input-password"
                  aria-invalid="<#if messagesPerField.existsError('username','password')>true<#else>false</#if>"
                />
                <button
                  type="button"
                  id="nis-toggle-password"
                  class="nis-eye-btn"
                  aria-label="${msg('showPassword')}"
                  aria-controls="password"
                >
                  <svg id="nis-eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                  </svg>
                  <svg id="nis-eye-closed" class="nis-hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"></path>
                    <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"></path>
                    <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"></path>
                    <path d="m2 2 20 20"></path>
                  </svg>
                </button>
              </div>
            </div>

            <input type="hidden" id="id-hidden-input" name="credentialId" <#if auth.selectedCredential?has_content>value="${auth.selectedCredential}"</#if> />

            <button tabindex="3" id="kc-login" name="login" type="submit" class="nis-btn nis-btn-primary nis-btn-block">
              ${msg("doLogIn")}
            </button>
          </form>
        </#if>
      </div>
    </div>
  </#if>
</@layout.registrationLayout>
