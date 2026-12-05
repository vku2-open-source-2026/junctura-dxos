<#-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<#-- SPDX-License-Identifier: Apache-2.0 -->
<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=false; section>
  <#if section = "header">
    ${msg("errorTitle")}
  <#elseif section = "form">
    <#assign accessDenied = message.summary == msg("not_assigned_to_app")>
    <#assign activeSession = message.summary == msg("differentUserAuthenticated") || message.summary == msg("alreadyLoggedIn")>
    <#if accessDenied>
      <p role="alert" data-error-code="not_assigned_to_app">${msg("not_assigned_to_app")}</p>
    <#else>
      <p role="alert">${kcSanitize(message.summary)?no_esc}</p>
    </#if>
    <#if (accessDenied || activeSession) && client?? && url.loginUrl?? && url.loginUrl?contains("/login-actions/")>
      <p><a class="${properties.kcButtonPrimaryClass!} ${properties.kcButtonBlockClass!}" data-action="switch-account"
        href="${url.loginUrl?keep_before("/login-actions/")}/protocol/openid-connect/logout?client_id=${client.clientId?url('UTF-8')}<#if client.baseUrl?has_content>&amp;post_logout_redirect_uri=${client.baseUrl?url('UTF-8')}</#if>">${msg("switchAccount")}</a></p>
    </#if>
    <#if client?? && client.baseUrl?has_content>
      <a href="${client.baseUrl}">${msg("backToApplication")}</a>
    </#if>
  </#if>
</@layout.registrationLayout>
