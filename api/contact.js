// お問合せフォームの内容を info@luxucare.co.jp へメールで届ける（Vercel Functions）
// 必要な環境変数:
//   RESEND_API_KEY … Resend の API キー
//   CONTACT_FROM   … 差出人。Resend で認証済みのドメインのアドレス
const TO = 'info@luxucare.co.jp';
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  let body;
  try { body = req.body || {}; } catch { return res.status(400).json({ error: 'invalid_body' }); }

  if (clean(body.website, 100)) return res.status(200).json({ ok: true }); // 自動送信よけ

  const name = clean(body.name, 100).replace(/[\r\n]+/g, ' ');
  const company = clean(body.company, 100).replace(/[\r\n]+/g, ' ');
  const email = clean(body.email, 200);
  const message = clean(body.message, 5000);
  if (!name || !message || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) {
    return res.status(400).json({ error: 'invalid_input' });
  }

  const { RESEND_API_KEY, CONTACT_FROM } = process.env;
  if (!RESEND_API_KEY || !CONTACT_FROM) return res.status(503).json({ error: 'not_configured' });

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: CONTACT_FROM,
        to: [TO],
        reply_to: email,
        subject: `【ホームページ】${name}様からのお問合せ`,
        text: `お名前: ${name}\n会社名: ${company || '（未記入）'}\nメール: ${email}\n\n${message}`,
      }),
    });
    if (!r.ok) {
      console.error('resend error', r.status);
      return res.status(502).json({ error: 'send_failed' });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('contact error', e.name);
    return res.status(502).json({ error: 'send_failed' });
  }
};
