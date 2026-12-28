import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please check the key in Settings > Secrets.'
    ) as Error & { status?: number };
    err.status = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const app = express();
app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'india-business-dcf-intelligence' });
});

// Grounded AI Financial Analyst endpoint
app.post('/api/analyst', async (req, res) => {
  try {
    const body = req.body as {
      question?: string;
      history?: Array<{ role: string; content: string }>;
      snapshot?: unknown;
    };

    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question) {
      res.status(400).json({ error: 'Please enter a financial analysis question.' });
      return;
    }

    const ai = getGeminiClient();

    const snapshotJson = JSON.stringify(body.snapshot ?? {}).slice(0, 140000);
    const historySnippet = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((h) => `${h.role === 'user' ? 'USER' : 'ANALYST'}: ${String(h.content).slice(0, 600)}`)
          .join('\n')
      : '';

    const systemInstruction = `You are a Senior Investment Banking & Corporate Finance Analyst inside the "India Business & DCF Intelligence Dashboard".

CRITICAL GROUNDING RULES:
1. STRICTLY analyze ONLY the data provided in WORKSPACE_SNAPSHOT below. Do NOT invent external company results, stock prices, exchange rates, or macroeconomic news outside the snapshot.
2. Note clearly when records carry dataType "Simulated Benchmark" vs "User Entered" or "Uploaded".
3. Separate every conclusion explicitly into:
   - facts: Quantitative figures directly read from the workspace snapshot (company financials, product costs, trade landed costs, FX rates).
   - assumptions: Model assumptions currently active in the workspace (e.g., WACC, terminal growth, EBIT margin, proposed discount %, GST treatment, FX shock %, demand lift).
   - estimates: Derived calculations from the engine (DCF enterprise value, equity value, intrinsic value/share, upside/downside, contribution margin after discount, required volume lift, landed cost).
   - interpretation: Clear, senior-analyst investment/commercial synthesis directly answering the user's question.
4. Keep numbers exact with proper units (INR Cr, %, INR/unit, etc.). Never contradict the calculated metrics in the snapshot.
5. If a question cannot be answered from the workspace snapshot, state that clearly in "summary" and "interpretation".`;

    const prompt = `WORKSPACE_SNAPSHOT (JSON):
${snapshotJson}

${historySnippet ? `RECENT CONVERSATION:\n${historySnippet}\n` : ''}
USER QUESTION:
${question}

Respond strictly as JSON matching the schema.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: {
              type: 'string',
              description: 'Concise 1-2 sentence executive answer directly addressing the question.',
            },
            facts: {
              type: 'array',
              items: { type: 'string' },
              description: 'Bullet facts read directly from workspace records with exact units and dataType note.',
            },
            assumptions: {
              type: 'array',
              items: { type: 'string' },
              description: 'Active model assumptions used (WACC, terminal g, discounts, FX shock, elasticity, etc.).',
            },
            estimates: {
              type: 'array',
              items: { type: 'string' },
              description: 'Calculated outputs derived by the DCF, discount, simulator, or trade engine.',
            },
            interpretation: {
              type: 'string',
              description: 'Analytical synthesis, risks, trade-offs, and actionable recommendation strictly based on the data.',
            },
            dataPointsReferenced: {
              type: 'array',
              items: { type: 'string' },
              description: 'Short labels of companies, SKUs, or trade lanes cited.',
            },
          },
          required: [
            'summary',
            'facts',
            'assumptions',
            'estimates',
            'interpretation',
            'dataPointsReferenced',
          ],
        },
      },
    });

    const rawText = (interaction.output_text ?? '').trim();
    if (!rawText) {
      res.status(502).json({
        error: 'The AI analyst returned an empty response. Please try again.',
      });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json({ result: parsed });
  } catch (err) {
    const e = err as Error & { status?: number; code?: string };
    const status = typeof e.status === 'number' ? e.status : 500;
    const msg = e.message || 'Failed to run AI financial analysis.';

    let userFriendly = msg;
    if (status === 403 || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
      userFriendly =
        'The Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.';
    } else if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      userFriendly =
        'API rate limit or quota reached. Please wait a moment or check your billing-enabled API key in Settings > Secrets.';
    }

    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: userFriendly,
    });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
