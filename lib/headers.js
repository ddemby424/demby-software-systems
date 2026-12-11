'use strict';

/*
 * Security headers for HTML, API, and static responses.
 *
 * Google's documented AdSense CSP is a per-request nonce plus
 * 'strict-dynamic'. That requires a nonce on every script tag, including
 * the Aetherium preview document, which the IDE builds in the browser.
 * Nonces would break that preview and the inline handlers already on the
 * pages. This policy keeps those pages working and still allows the ad
 * hosts AdSense uses, including the EEA/UK consent message
 * (fundingchoicesmessages.google.com). https: is included on the resource
 * directives because Google changes ad hosts and does not support a fixed
 * allowlist.
 */
const GOOGLE_AD_HOSTS = [
  'https://pagead2.googlesyndication.com',
  'https://tpc.googlesyndication.com',
  'https://*.googlesyndication.com',
  'https://googleads.g.doubleclick.net',
  'https://*.doubleclick.net',
  'https://adservice.google.com',
  'https://www.google.com',
  'https://www.googletagservices.com',
  'https://www.googletagmanager.com',
  'https://www.gstatic.com',
  'https://*.gstatic.com',
  'https://*.google.com',
  'https://*.googleapis.com',
  'https://partner.googleadservices.com',
  'https://pagead2.googleadservices.com',
  'https://*.googleadservices.com',
  'https://*.googletagservices.com',
  'https://fundingchoicesmessages.google.com',
  'https://ep1.adtrafficquality.google',
  'https://ep2.adtrafficquality.google',
  'https://*.adtrafficquality.google'
];

function unique(list) {
  const seen = new Set();
  const out = [];
  list.forEach(function (item) {
    if (!item || seen.has(item)) return;
    seen.add(item);
    out.push(item);
  });
  return out;
}

function buildContentSecurityPolicy() {
  const ads = GOOGLE_AD_HOSTS;
  const directives = [
    ["default-src", ["'self'"]],
    ["base-uri", ["'self'"]],
    ["object-src", ["'none'"]],
    ["form-action", ["'self'"]],
    // SAMEORIGIN equivalent: the hub frames ide.html on this origin.
    ["frame-ancestors", ["'self'"]],
    ["script-src", [
      "'self'", "'unsafe-inline'", "'unsafe-eval'",
      'https://cdnjs.cloudflare.com',
      'https://cdn.jsdelivr.net',
      'https://ddemby424.github.io',
      ...ads,
      'https:'
    ]],
    ["style-src", [
      "'self'", "'unsafe-inline'",
      'https://cdnjs.cloudflare.com',
      'https://fonts.googleapis.com',
      ...ads,
      'https:'
    ]],
    ["img-src", ["'self'", 'data:', 'blob:', ...ads, 'https:']],
    ["font-src", [
      "'self'", 'data:',
      'https://cdnjs.cloudflare.com',
      'https://fonts.gstatic.com',
      ...ads,
      'https:'
    ]],
    ["connect-src", [
      "'self'",
      'https://cdn.jsdelivr.net',
      'https://ddemby424.github.io',
      ...ads,
      'https:', 'wss:', 'ws:'
    ]],
    ["frame-src", [
      "'self'",
      'https://ddemby424.github.io',
      'https://www5.cbox.ws',
      'https://*.cbox.ws',
      ...ads,
      'https:'
    ]],
    ["media-src", ["'self'", 'data:', 'blob:', 'https:']],
    ["worker-src", ["'self'", 'blob:']]
  ];

  return directives.map(function (pair) {
    return pair[0] + ' ' + unique(pair[1]).join(' ');
  }).join('; ');
}

const CONTENT_SECURITY_POLICY = buildContentSecurityPolicy();

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  // Leave fullscreen, gamepad, and pointer-lock at the browser default.
  // The games iframe and the IDE preview request those.
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  next();
}

module.exports = {
  GOOGLE_AD_HOSTS,
  CONTENT_SECURITY_POLICY,
  buildContentSecurityPolicy,
  securityHeaders
};
