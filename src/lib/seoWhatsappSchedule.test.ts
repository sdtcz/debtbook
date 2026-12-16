import { describe, expect, it } from 'vitest';
import html from '../../public/whatsapp-payment-reminder.html?raw';

// WhatsApp scheduled messages (Nov 25 2026): hold Send, pick date/time, up to two weeks ahead,
// not yet in WhatsApp Business (faq.whatsapp.com/26520821867570209).
const Q = 'Can I schedule the reminder for the day they promised to pay?';

describe('/whatsapp-payment-reminder: schedule-on-WhatsApp answer', () => {
  const faq = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1]))
    .find((b) => b['@type'] === 'FAQPage');

  it('is in the visible FAQ and in FAQPage JSON-LD word for word', () => {
    const q = faq.mainEntity.find((x: { name: string }) => x.name === Q);
    expect(q).toBeTruthy();
    const visible = html.split(`<h3>${Q}</h3>`)[1].split('</p>')[0].replace(/^\s*<p>/, '');
    expect(visible).toBe(q.acceptedAnswer.text);
  });

  it('states the limits honestly: rollout, two weeks ahead, not WhatsApp Business', () => {
    const a = faq.mainEntity.find((x: { name: string }) => x.name === Q).acceptedAnswer.text;
    expect(a).toContain('still rolling it out');
    expect(a).toContain('up to two weeks ahead');
    expect(a).toContain('not yet available in WhatsApp Business');
    expect(a).toContain('press and hold the send button');
    expect(html.split('<section id="faq"')[1]).toContain(`<h3>${Q}</h3>`);
  });
});
