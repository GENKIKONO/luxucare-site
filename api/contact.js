// お問い合わせフォームの内容を info@luxucare.co.jp へメールで届ける（Vercel Functions）
// 送信には Cloudflare Email Service の REST API を使う
// 必要な環境変数:
//   CLOUDFLARE_ACCOUNT_ID  … Cloudflare のアカウント ID
//   CLOUDFLARE_EMAIL_TOKEN … 権限「Email Sending: Edit」の API トークン
// 差出人は送信専用のサブドメイン。luxucare.co.jp 本体のメール設定には触れない
const FROM = { address: 'contact@form.luxucare.co.jp', name: 'LuxuCare ホームページ' };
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

  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_EMAIL_TOKEN } = process.env;
  if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_EMAIL_TOKEN) return res.status(503).json({ error: 'not_configured' });

  try {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/email/sending/send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${CLOUDFLARE_EMAIL_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: TO,
        reply_to: email,
        subject: `【ホームページ】${name}様からのお問い合わせ`,
        text: `お名前: ${name}\n会社名: ${company || '（未記入）'}\nメール: ${email}\n\n${message}`,
      }),
    });
    const data = await r.json().catch(() => ({}));
    const result = data.result || {};
    const undelivered = (result.permanent_bounces || []).length + (result.suppressed_recipients || []).length;
    if (!r.ok || !data.success || undelivered) {
      console.error('cloudflare email error', r.status, (data.errors || []).map((e) => e.code), undelivered);
      return res.status(502).json({ error: 'send_failed' });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('contact error', e.name);
    return res.status(502).json({ error: 'send_failed' });
  }
};
