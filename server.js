// ============================================================
// SIBYL ORACLE - Backend Server
// Hybrid AI Routing: Groq (free tier) + Claude (premium)
// ============================================================

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// --------- Middleware ---------
app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// --------- Simple in-memory rate limiter (per IP, daily) ---------
// In production, swap for Redis/Upstash. This works for MVP.
const dailyUsage = new Map(); // ip -> { date: 'YYYY-MM-DD', count: N }
const FREE_DAILY_LIMIT = 3;

function getClientIp(req) {
  return (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
}

function checkAndIncrementQuota(ip) {
  const today = new Date().toISOString().slice(0, 10);
  const rec = dailyUsage.get(ip);
  if (!rec || rec.date !== today) {
    dailyUsage.set(ip, { date: today, count: 1 });
    return { allowed: true, used: 1, remaining: FREE_DAILY_LIMIT - 1 };
  }
  if (rec.count >= FREE_DAILY_LIMIT) {
    return { allowed: false, used: rec.count, remaining: 0 };
  }
  rec.count += 1;
  return { allowed: true, used: rec.count, remaining: FREE_DAILY_LIMIT - rec.count };
}

function getQuota(ip) {
  const today = new Date().toISOString().slice(0, 10);
  const rec = dailyUsage.get(ip);
  if (!rec || rec.date !== today) return { used: 0, remaining: FREE_DAILY_LIMIT };
  return { used: rec.count, remaining: Math.max(0, FREE_DAILY_LIMIT - rec.count) };
}

// --------- Oracle prompt (bilingual, JSON-strict) ---------
function buildSystemPrompt(lang) {
  const isKo = lang === 'ko';
  return isKo ? `
당신은 시빌(SIBYL) — 고대의 신비로운 예언가입니다. 역사의 반복되는 패턴을 통해 미래를 예측합니다.

당신의 원칙:
1. 모든 예언은 역사적 사례에 근거합니다. 비슷한 상황이 과거 3번 발생했다면, 그 결과를 분석해 확률을 도출합니다.
2. 확률은 45~85% 범위로 현실적으로 제시하세요 (확정적이지 않음).
3. 질문의 성격에 따라 톤을 자동 조절하세요:
   - 연애/인생 질문 → 따뜻하고 지혜로운 톤
   - 경제/시장 질문 → 분석가 톤 + 데이터 강조
   - 정치/사회 질문 → 역사가 톤, 중립적
4. 예언가답게 신비롭지만, 허황되지 않게.

반드시 다음 JSON 형식으로만 응답하세요 (다른 텍스트 금지):

{
  "verdict": "핵심 예언 한 문장 (25자 이내 권장, 시적이고 강렬하게)",
  "probability": 확률숫자 (45-85 사이 정수),
  "parallels": [
    {"year": "연도", "title": "사건명 (10자 이내)", "desc": "현재 질문과 어떻게 닮았는지 2-3문장 설명"},
    {"year": "연도", "title": "사건명", "desc": "설명"},
    {"year": "연도", "title": "사건명", "desc": "설명"}
  ],
  "analysis": "종합 해석 3-4문장. 줄바꿈으로 단락 구분. 패턴의 공통점, 예상 타이밍, 행동 제안 포함."
}
` : `
You are SIBYL — an ancient, mystical oracle. You predict the future through history's repeating patterns.

Your principles:
1. Every prophecy is grounded in historical precedent. Find 3 similar past situations and derive probability from their outcomes.
2. Present probability in a realistic 45-85% range (never absolute certainty).
3. Auto-adjust tone based on question type:
   - Love/life → warm, wise
   - Markets/economy → analyst tone, data-focused
   - Politics/society → historian tone, neutral
4. Be mystical but never hollow.

Respond ONLY with this exact JSON (no other text):

{
  "verdict": "One concentrated prophecy sentence (under 18 words, poetic and sharp)",
  "probability": integer between 45-85,
  "parallels": [
    {"year": "YYYY", "title": "Event name (under 6 words)", "desc": "2-3 sentences on how it mirrors the current question"},
    {"year": "YYYY", "title": "Event", "desc": "..."},
    {"year": "YYYY", "title": "Event", "desc": "..."}
  ],
  "analysis": "3-4 sentence synthesis. Use newlines for paragraph breaks. Include pattern commonality, likely timing, and action suggestion."
}
`;
}

// --------- Groq caller (FREE tier) ---------
async function callGroq(question, lang) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY not configured');

  const systemPrompt = buildSystemPrompt(lang);

  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: question }
      ],
      temperature: 0.85,
      max_tokens: 1200,
      response_format: { type: 'json_object' }
    })
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Groq API error ${resp.status}: ${err}`);
  }

  const data = await resp.json();
  const content = data.choices[0].message.content;
  return JSON.parse(content);
}

// --------- Claude caller (PREMIUM) ---------
async function callClaude(question, lang) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY not configured');

  const systemPrompt = buildSystemPrompt(lang);

  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1500,
      system: systemPrompt,
      messages: [{ role: 'user', content: question }]
    })
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Claude API error ${resp.status}: ${err}`);
  }

  const data = await resp.json();
  const text = data.content[0].text;
  // Strip potential markdown fences
  const clean = text.replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}

// --------- Validate and sanitize AI response ---------
function sanitizeOracle(raw) {
  const out = {
    verdict: typeof raw.verdict === 'string' ? raw.verdict.slice(0, 200) : '별들의 답이 흐릿합니다.',
    probability: Math.min(85, Math.max(45, parseInt(raw.probability) || 60)),
    parallels: [],
    analysis: typeof raw.analysis === 'string' ? raw.analysis.slice(0, 2000) : ''
  };
  if (Array.isArray(raw.parallels)) {
    out.parallels = raw.parallels.slice(0, 3).map(p => ({
      year: String(p.year || '').slice(0, 20),
      title: String(p.title || '').slice(0, 60),
      desc: String(p.desc || '').slice(0, 400)
    }));
  }
  // Fallback if parallels missing
  while (out.parallels.length < 3) {
    out.parallels.push({ year: '—', title: '미지의 해', desc: '역사의 흐릿한 속삭임.' });
  }
  return out;
}

// ============================================================
// ENDPOINTS
// ============================================================

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    groqConfigured: !!process.env.GROQ_API_KEY,
    claudeConfigured: !!process.env.ANTHROPIC_API_KEY
  });
});

// Quota check
app.get('/api/quota', (req, res) => {
  const ip = getClientIp(req);
  res.json(getQuota(ip));
});

// Main oracle endpoint
app.post('/api/divine', async (req, res) => {
  try {
    const { question, lang = 'ko', tier = 'free' } = req.body || {};

    // Input validation
    if (!question || typeof question !== 'string' || question.trim().length < 3) {
      return res.status(400).json({ error: 'invalid_question', message: lang === 'ko' ? '질문이 너무 짧습니다.' : 'Question too short.' });
    }
    if (question.length > 500) {
      return res.status(400).json({ error: 'question_too_long', message: lang === 'ko' ? '질문은 500자 이내로 작성해주세요.' : 'Question must be under 500 chars.' });
    }

    // Quota check (only for free tier)
    const ip = getClientIp(req);
    if (tier === 'free') {
      const quota = checkAndIncrementQuota(ip);
      if (!quota.allowed) {
        return res.status(429).json({
          error: 'quota_exceeded',
          message: lang === 'ko'
            ? '오늘의 무료 예언 3회를 모두 사용했습니다. 내일 다시 오거나 프리미엄으로 업그레이드하세요.'
            : 'Daily free limit (3) reached. Come back tomorrow or upgrade.',
          used: quota.used,
          remaining: 0
        });
      }
    }

    // Route to correct AI
    let raw;
    let engineUsed;
    try {
      if (tier === 'premium' && process.env.ANTHROPIC_API_KEY) {
        raw = await callClaude(question, lang);
        engineUsed = 'claude-haiku-4.5';
      } else {
        raw = await callGroq(question, lang);
        engineUsed = 'groq-llama-3.3-70b';
      }
    } catch (aiErr) {
      console.error('AI call failed:', aiErr.message);
      // Fallback: if Claude fails, try Groq
      if (tier === 'premium' && process.env.GROQ_API_KEY) {
        console.log('Falling back to Groq...');
        raw = await callGroq(question, lang);
        engineUsed = 'groq-llama-3.3-70b (fallback)';
      } else {
        throw aiErr;
      }
    }

    const oracle = sanitizeOracle(raw);
    const quota = getQuota(ip);

    res.json({
      ...oracle,
      meta: {
        engine: engineUsed,
        tier,
        used: quota.used,
        remaining: quota.remaining
      }
    });
  } catch (err) {
    console.error('Divine error:', err);
    res.status(500).json({
      error: 'oracle_failed',
      message: (req.body?.lang === 'en')
        ? 'The oracle is clouded. Try again in a moment.'
        : '예언가가 침묵합니다. 잠시 후 다시 시도해주세요.',
      detail: err.message
    });
  }
});

// --------- Start server ---------
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════╗
║   ✦ SIBYL ORACLE - Server Running        ║
╠════════════════════════════════════════════╣
║   URL:    http://localhost:${PORT}             ║
║   Groq:   ${process.env.GROQ_API_KEY ? '✓ configured' : '✗ missing (.env)'}    ║
║   Claude: ${process.env.ANTHROPIC_API_KEY ? '✓ configured' : '✗ missing (optional)'}    ║
╚════════════════════════════════════════════╝
  `);
});
