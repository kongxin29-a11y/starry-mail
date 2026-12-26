import { describe, expect, it } from 'vitest';
import {
  buildSnippet,
  extractOtpCode,
  normalizeThreadKey,
  sanitizeHtmlBasic
} from '@starry-mail/shared';

describe('shared parser utilities', () => {
  it('extracts numeric & alphanumeric verification codes accurately', () => {
    expect(extractOtpCode('验证码', '您的验证码是：628194，10分钟有效。', '')).toBe('628194');
    expect(extractOtpCode('Login OTP', '', '<p>Your verification code is <strong>942015</strong></p>')).toBe('942015');
    expect(extractOtpCode('Year 2026 summary', 'No code here in 2026.', '')).toBeNull();
    expect(extractOtpCode('Token', 'Enter code A7K9P2 to verify.', '')).toBe('A7K9P2');
  });

  it('normalizes reply/forward subject prefixes into a shared thread key', () => {
    expect(normalizeThreadKey('Re: Fwd: 回复：Project Update')).toBe('project update');
    expect(normalizeThreadKey('Project Update')).toBe('project update');
    expect(normalizeThreadKey('')).toBe('(no-subject)');
  });

  it('strips dangerous HTML tags, event handlers, and javascript URIs', () => {
    const clean = sanitizeHtmlBasic(
      '<div onclick="alert(1)"><script>steal()</script><a href="javascript:alert(2)">Hi</a><p>Safe</p></div>'
    );
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<p>Safe</p>');
  });

  it('strips svg, math, srcdoc, and data:image/svg+xml XSS vectors', () => {
    const clean = sanitizeHtmlBasic(
      '<svg onload="alert(1)"><script>x()</script></svg><math>test</math><iframe srcdoc="<script>y()</script>"></iframe><img src="data:image/svg+xml;base64,PHN2Zz4=" /><p>Clean</p>'
    );
    expect(clean).not.toContain('<svg');
    expect(clean).not.toContain('<math');
    expect(clean).not.toContain('srcdoc');
    expect(clean).not.toContain('data:image/svg+xml');
    expect(clean).toContain('<p>Clean</p>');
  });

  it('builds readable plain-text snippets from HTML', () => {
    expect(buildSnippet('', '<style>.a{color:red}</style><p>Hello   <b>RelayMail</b></p>')).toBe('Hello RelayMail');
  });
});
