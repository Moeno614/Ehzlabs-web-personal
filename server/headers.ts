// Security headers for every answer: pages, files, errors and the form.
// The site has no inline code and loads nothing from outside, so the policy
// starts from "nothing" and has no exceptions. Structured data is not a script.
const policy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

export function securityHeaders(siteUrl: string | undefined): Record<string, string> {
  return {
    'Content-Security-Policy': policy,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    // Not "no-referrer": browsers would then hide the origin of our own form.
    'Referrer-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), geolocation=(), microphone=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    // One year, for this name only. Add includeSubDomains and preload by hand once
    // every subdomain is known to use HTTPS: browsers remember it.
    ...(siteUrl?.startsWith('https://') ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
  };
}
