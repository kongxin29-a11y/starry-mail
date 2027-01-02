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

  it('blocks nested tag recombination, slash-delimited handlers, entity URIs, forms, and dangerous CSS', () => {
    const payload = [
      '<scr<script>alert(1)</script>ipt>bad</script>',
      '<img/onerror=alert(1) src="x">',
      '<a href="&#106;avascript:alert(1)">link</a>',
      '<a href="vbscript:msgbox(1)">vb</a>',
      '<a href="data:application/xhtml+xml,<script>alert(1)</script>">xhtml</a>',
      '<form action="https://evil.test"><input name="pw"><button formaction="https://evil.test">Go</button></form>',
      '<video poster="https://tracker.test/p.png" src="https://tracker.test/v.mp4"></video>',
      '<div style="color:red;background:url(http://tracker.test/px);position:fixed" ping="https://tracker.test">Styled</div>',
      '<p>SafeBody</p>'
    ].join('');
    const clean = sanitizeHtmlBasic(payload);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onerror');
    expect(clean.toLowerCase()).not.toContain('javascript:');
    expect(clean.toLowerCase()).not.toContain('vbscript:');
    expect(clean.toLowerCase()).not.toContain('application/xhtml+xml');
    expect(clean).not.toContain('<form');
    expect(clean).not.toContain('<input');
    expect(clean).not.toContain('<button');
    expect(clean).not.toContain('<video');
    expect(clean).not.toContain('poster=');
    expect(clean).not.toContain('ping=');
    expect(clean).not.toContain('url(');
    expect(clean).not.toContain('position:fixed');
    expect(clean).toContain('color:red');
    expect(clean).toContain('<p>SafeBody</p>');
  });

  it('builds readable plain-text snippets from HTML', () => {
    expect(buildSnippet('', '<style>.a{color:red}</style><p>Hello   <b>RelayMail</b></p>')).toBe('Hello RelayMail');
    expect(buildSnippet('From: "Oracle" <oraclehelp_ww@oracle.com&gt; &amp; Support', '')).toBe(
      'From: "Oracle" <oraclehelp_ww@oracle.com> & Support'
    );
  });

  it('handles huge unclosed-tag input in linear time without O(n^2) hang', () => {
    const start = Date.now();
    const evil = '<a '.repeat(170_000);
    const clean = sanitizeHtmlBasic(evil);
    const elapsed = Date.now() - start;
    expect(elapsed).toBeLessThan(1500);
    expect(clean).not.toContain('<script');
  });

  it('does not let self-closing script tag break drop-content mode', () => {
    // Per HTML5 raw-text rules, <script/> must NOT self-close; content stays dropped until </script>
    const unclosed = sanitizeHtmlBasic('<script/><p>DroppedInsideScript</p>');
    expect(unclosed).not.toContain('<script');
    expect(unclosed).not.toContain('DroppedInsideScript');
    const closed = sanitizeHtmlBasic('<script/>alert(1)</script><p>AfterClose</p>');
    expect(closed).not.toContain('alert(1)');
    expect(closed).toContain('<p>AfterClose</p>');
  });

  it('strips opacity:0 and image-set() CSS vectors and unsigned proxy URLs', () => {
    const clean = sanitizeHtmlBasic(
      '<div style="color:blue;opacity:0;opacity:0.005;background-image:image-set(url(https://evil.test/x) 1x)">Hi</div><div style="opacity:0.6">Half</div><img src="/api/proxy/image?url=https://evil.test/p.png" /><img src="/api/proxy/image?url=https://evil.test/?sig=1" />'
    );
    expect(clean.toLowerCase()).not.toMatch(/opacity:0(?:\.0+)?(?=[;"']|$)/);
    expect(clean.toLowerCase()).not.toContain('opacity:0.005');
    expect(clean.toLowerCase()).toContain('opacity:0.6');
    expect(clean.toLowerCase()).not.toContain('image-set(');
    expect(clean).not.toContain('/api/proxy/image');
    expect(clean).toContain('color:blue');
  });

  it('does not let self-closing void tags (<embed/>, <frame/>) or equals inside unquoted attrs drop content', () => {
    const clean = sanitizeHtmlBasic(
      '<embed src="https://evil.test/a.swf" /><frame src="x"/><div data-x==foo>Inside</div><p>AfterEmbed</p>'
    );
    expect(clean).not.toContain('<embed');
    expect(clean).not.toContain('<frame');
    expect(clean).toContain('<p>AfterEmbed</p>');
  });

  it('preserves base64url signed image proxy URLs and handles self-closing/nested drop tags', () => {
    const signedUrl = '/api/proxy/image?url=https%3A%2F%2Fcdn.example%2Fa.png&exp=9999999999&sig=AbCdEf0123456789-_AbCdEf0123456789-_AbCd';
    const clean = sanitizeHtmlBasic(
      `<img src="${signedUrl}" /><svg/><svg><svg></svg><script>bad()</script></svg><p>Survives</p>`
    );
    expect(clean).toContain('/api/proxy/image?');
    expect(clean).toContain('sig=AbCdEf0123456789-_');
    expect(clean).not.toContain('<svg');
    expect(clean).not.toContain('bad()');
    expect(clean).toContain('<p>Survives</p>');
  });

  it('preserves safe layout CSS (float, flex, gap, box-sizing, background color) and signed attachment URLs while blocking unsafe url()', () => {
    const signedAttUrl = '/api/proxy/attachment?emailId=42&attId=abc-123&exp=9999999999&sig=AbCdEf0123456789-_AbCdEf0123456789-_AbCd';
    const clean = sanitizeHtmlBasic(
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;float:right;box-sizing:border-box;background:#ffffff"><img src="${signedAttUrl}" style="max-height:120px;object-fit:contain" /></div>` +
        `<div style="background:url(http://evil.test/track.png)">NoHttp</div>` +
        `<div style="background:url(data:image/svg+xml;base64,PHN2Zz4=)">NoData</div>` +
        `<div aria-hidden="true" style="width:146px;height:146px;margin:0 auto;background:url('https://claude.ai/images/email/hand_wave.gif') center / contain no-repeat, url('https://claude.ai/images/email/hand_wave_poster.png') center / contain no-repeat;border-radius:20px;overflow:hidden"></div>`
    );
    expect(clean).toContain('float:right');
    expect(clean).toContain('justify-content:space-between');
    expect(clean).toContain('gap:12px');
    expect(clean).toContain('background:#ffffff');
    expect(clean).toContain('max-height:120px');
    expect(clean).toContain('/api/proxy/attachment?');
    expect(clean).not.toContain('http://evil.test/track.png');
    expect(clean).not.toContain('data:image/svg+xml');
    expect(clean).toContain('url(&#39;https://claude.ai/images/email/hand_wave.gif&#39;)');
    expect(clean).toContain('url(&#39;https://claude.ai/images/email/hand_wave_poster.png&#39;)');
  });

  it('escapes single quotes in attributes and blocks abusive negative margins', () => {
    const clean = sanitizeHtmlBasic(
      `<div title="it's ok" style="margin-left:-20em;margin-top:-120px;margin-right:-60%;margin-bottom:-2px;color:green">Hi</div>`
    );
    expect(clean).toContain('title="it&#39;s ok"');
    expect(clean).not.toContain('-20em');
    expect(clean).not.toContain('-120px');
    expect(clean).not.toContain('-60%');
    expect(clean).toContain('margin-bottom:-2px');
    expect(clean).toContain('color:green');
  });
});
