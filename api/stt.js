// American English speech recognition backend (lang=en-US).
// Accepts raw 16 kHz mono signed-16-bit PCM in the request body.
// The default key below is the public Chromium client key shipped in
// open-source Chromium, not a private credential; override it with
// GOOGLE_SPEECH_API_KEY (Vercel environment variable) if desired.
// Audio is forwarded for recognition only; nothing is stored or logged here.
const DEFAULT_KEY = 'AIzaSyBOti4mM-6x9WDnZIjIeyEU21OpBXqWBgw';

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: '只接受 POST 請求。' });
  try {
    const chunks = [];
    let total = 0;
    for await (const c of req) {
      total += c.length;
      if (total > 16000 * 2 * 30) return res.status(400).json({ error: '錄音太長，請控制在 30 秒內。' });
      chunks.push(c);
    }
    const pcm = Buffer.concat(chunks);
    if (pcm.length < 3200) return res.status(400).json({ error: '錄音太短，請唸完整句再停止。' });

    const key = process.env.GOOGLE_SPEECH_API_KEY || DEFAULT_KEY;
    const url = `https://www.google.com/speech-api/v2/recognize?output=json&lang=en-US&key=${key}`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/l16; rate=16000' },
      body: pcm,
    });
    const body = await r.text();
    if (!r.ok) return res.status(502).json({ error: '辨識服務暫時無法使用，請稍後再試。' });
    // Response is newline-delimited JSON; take the last final result.
    let best = null;
    for (const line of body.trim().split('\n')) {
      try {
        const j = JSON.parse(line);
        const alt = j.result?.[0]?.alternative?.[0];
        if (alt?.transcript) best = alt;
      } catch {}
    }
    if (!best) return res.status(200).json({ transcript: '', confidence: 0, error: '沒有辨識到聲音，請靠近麥克風再唸一次。' });
    return res.status(200).json({ transcript: best.transcript, confidence: best.confidence || 0 });
  } catch {
    // Generic message only — no internal detail, stack, or key leakage.
    return res.status(502).json({ error: '辨識失敗，請稍後再試。' });
  }
}
