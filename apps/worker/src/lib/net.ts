export function isBlockedSsrfHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (
    !h ||
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  if (
    h === '0.0.0.0' ||
    h === '127.0.0.1' ||
    h.startsWith('127.') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
    /^198\.(1[89])\./.test(h) ||
    /^2(2[4-9]|3\d|4\d|5[0-5])\./.test(h) ||
    /^0\d*\./.test(h) ||
    /^0x/i.test(h) ||
    /^\d+$/.test(h) ||
    /^\d+\.\d+$/.test(h) ||
    /^\d+\.\d+\.\d+$/.test(h)
  ) {
    return true;
  }
  // Apply IPv6 literal checks only when the host contains colons
  if (
    h.includes(':') &&
    (h === '::1' ||
      h === '::' ||
      /^(?:0+:){7}0*[01]?$/i.test(h) ||
      h.includes('::ffff:') ||
      /^(?:0+:){5}ffff:/i.test(h) ||
      /^(?:0+:){6}(?:\d{1,3}\.){3}\d{1,3}$/i.test(h) ||
      /^::(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4})?|(?:\d{1,3}\.){3}\d{1,3})?$/i.test(h) ||
      /^(fc|fd|fe[89ab]|ff|64:ff9b:|2002:|2001:0?:)/i.test(h))
  ) {
    return true;
  }
  return false;
}

export function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;
  return !isBlockedSsrfHost(parsed.hostname);
}
