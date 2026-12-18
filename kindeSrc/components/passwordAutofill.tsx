"use server";

import React from "react";
import { getKindeNonce, type KindePageEvent } from "@kinde/infrastructure";

// Kinde asks for the email on one page and the password on the next, so the
// password page has no username field. Without one, password managers
// (iCloud Keychain, Chrome, 1Password, ...) can't tell which saved login the
// page is for, and often treat it as a sign-up and suggest a new password.
//
// This adds a hidden username field holding the email to the Kinde form and
// marks the password box as "current-password" on sign-in pages, or
// "new-password" on pages where a password is being created or reset.

const NEW_PASSWORD_PAGES = ["set_password", "reset_password"];

export const PasswordAutofill = ({
  context,
  request,
}: KindePageEvent): React.JSX.Element => {
  const auth = context.auth;
  const email =
    auth?.providedEmail || auth?.suppliedUsername || auth?.loginHint || "";
  const page = request.route?.context ?? "";
  const isNewPassword =
    request.route?.flow === "register" ||
    NEW_PASSWORD_PAGES.some((p) => page.startsWith(p));

  // JSON.stringify plus escaping "<" keeps the values safe inside a <script>.
  const config = JSON.stringify({ email, isNewPassword }).replace(
    /</g,
    "\\u003c",
  );

  const script = `(function () {
  var cfg = ${config};
  function apply() {
    var root = document.querySelector('[data-kinde-root]') || document;
    var pwds = root.querySelectorAll('input[type="password"]');
    if (!pwds.length) return false;
    pwds.forEach(function (p, i) {
      // Two boxes (password + confirm) only ever appear when creating one.
      var isNew = cfg.isNewPassword || pwds.length > 1;
      p.setAttribute('autocomplete', isNew ? 'new-password' : 'current-password');
      if (i > 0) return;
      var form = p.form || p.closest('form');
      if (!form || !cfg.email) return;
      if (form.querySelector('input[autocomplete="username"]')) return;
      var u = document.createElement('input');
      u.type = 'email';
      u.autocomplete = 'username';
      u.value = cfg.email;
      u.readOnly = true;
      u.tabIndex = -1;
      u.setAttribute('aria-hidden', 'true');
      // No name, so it isn't sent to Kinde. Visually hidden rather than
      // display:none, so password managers still read it.
      u.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;';
      form.insertBefore(u, form.firstChild);
    });
    return true;
  }
  if (apply()) return;
  var obs = new MutationObserver(function () { if (apply()) obs.disconnect(); });
  obs.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(function () { obs.disconnect(); }, 10000);
})();`;

  return (
    <script
      nonce={getKindeNonce()}
      dangerouslySetInnerHTML={{ __html: script }}
    />
  );
};
