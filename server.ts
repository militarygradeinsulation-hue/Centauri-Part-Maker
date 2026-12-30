import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  getOrCreateUser,
  getUserParts,
  saveUserPart,
  deleteUserPart,
} from './src/db/queries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function handleGeminiError(
  res: express.Response,
  err: unknown,
  fallbackMessage: string
) {
  const msg = err instanceof Error ? err.message : String(err);
  console.warn('Gemini API request failed:', msg);

  if (/402|prepayment|credits?\s+(are\s+)?depleted|billing/i.test(msg)) {
    res.status(402).json({
      code: 'credits_depleted',
      error:
        'Your Gemini API prepayment credits are depleted. Please top up credits in AI Studio (ai.studio/projects) or select another funded API key in Settings > Secrets.',
    });
    return;
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    res.status(429).json({
      code: 'rate_limited',
      error:
        'Rate limit or quota reached. Wait a minute, or select a billing-enabled API key in Settings > Secrets.',
    });
    return;
  }
  if (/403|401|PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
    res.status(403).json({
      code: 'not_granted',
      error: 'Check your Gemini API key in the Settings > Secrets panel.',
    });
    return;
  }
  if (/SAFETY|blocked|refused/i.test(msg)) {
    res.status(400).json({
      code: 'refused',
      error: 'The model declined that request. Change the description and try again.',
    });
    return;
  }
  res.status(500).json({
    code: 'server_error',
    error: msg || fallbackMessage,
  });
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '25mb' }));

  // 1. AI Part Design & Refinement (supports optional Google Search grounding)
  app.post('/api/sample', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(401).json({
          code: 'not_granted',
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        });
        return;
      }

      const { prompt, image, useSearch } = req.body as {
        prompt?: string;
        image?: { mimeType: string; data: string };
        useSearch?: boolean;
      };

      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({
          code: 'empty_completion',
          error: 'Prompt is required.',
        });
        return;
      }

      if (prompt.length > 250000) {
        res.status(400).json({
          code: 'prompt_too_large',
          error: 'That description is too long. Shorten it and try again.',
        });
        return;
      }

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (image && image.data && image.mimeType) {
        parts.push({
          inlineData: {
            mimeType: image.mimeType,
            data: image.data,
          },
        });
      }
      parts.push({ text: prompt });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          ...(useSearch ? {} : { responseMimeType: 'application/json' }),
          ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          code: 'empty_completion',
          error: 'No design came back. Try a simpler description.',
        });
        return;
      }

      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        const firstBrace = cleaned.indexOf('{');
        const lastBrace = cleaned.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          try {
            parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
          } catch {
            res.status(502).json({
              code: 'invalid_json',
              error:
                'The design came back in a form this page could not read. Try again.',
            });
            return;
          }
        } else {
          res.status(502).json({
            code: 'invalid_json',
            error:
              'The design came back in a form this page could not read. Try again.',
          });
          return;
        }
      }

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const sources: Array<{ uri: string; title: string }> = [];
      if (Array.isArray(chunks)) {
        chunks.forEach((c) => {
          if (c.web?.uri) {
            sources.push({
              uri: c.web.uri,
              title: c.web.title || c.web.uri,
            });
          }
        });
      }
      if (sources.length > 0 && parsed && typeof parsed === 'object') {
        parsed._sources = sources;
      }

      res.json(parsed);
    } catch (err: unknown) {
      handleGeminiError(
        res,
        err,
        'Something went wrong while generating the design.'
      );
    }
  });

  // 2. Google Search Grounding Spec Lookup (gemini-4-hydrogen with googleSearch)
  app.post('/api/search-specs', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(401).json({
          code: 'not_granted',
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        });
        return;
      }

      const { query } = req.body as { query?: string };
      if (!query || typeof query !== 'string' || !query.trim()) {
        res.status(400).json({ error: 'Search query is required.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents:
          `Find exact real-world mechanical dimensions, mounting hole spacings, thread sizes, ` +
          `and outer dimensions in millimetres (mm) for 3D-printing a mating or replacement part for: "${query.trim()}". ` +
          `Provide a clear, concise summary listing each critical measurement in mm.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const text = (response.text ?? '').trim();
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const sources: Array<{ uri: string; title: string }> = [];
      if (Array.isArray(chunks)) {
        chunks.forEach((c) => {
          if (c.web?.uri) {
            sources.push({
              uri: c.web.uri,
              title: c.web.title || c.web.uri,
            });
          }
        });
      }

      res.json({ text, sources });
    } catch (err: unknown) {
      handleGeminiError(
        res,
        err,
        'Could not look up real-world dimensions via Google Search.'
      );
    }
  });

  // 3. Create & Edit Images with gemini-nano-banana-2.1
  app.post('/api/image-gen', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(401).json({
          code: 'not_granted',
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        });
        return;
      }

      const { prompt, image, aspectRatio, imageSize } = req.body as {
        prompt?: string;
        image?: { mimeType: string; data: string };
        aspectRatio?: string;
        imageSize?: string;
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Image prompt is required.' });
        return;
      }

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (image && image.data && image.mimeType) {
        parts.push({
          inlineData: {
            data: image.data,
            mimeType: image.mimeType,
          },
        });
      }
      parts.push({ text: prompt.trim() });

      const response = await ai.models.generateContent({
        model: 'gemini-nano-banana-2.1',
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: aspectRatio || '1:1',
            imageSize: imageSize || '1K',
          },
        },
      });

      let imageUrl: string | null = null;
      let imageBase64: string | null = null;
      let imageMimeType = 'image/png';
      let caption = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          imageBase64 = part.inlineData.data;
          imageMimeType = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${imageMimeType};base64,${imageBase64}`;
        } else if (part.text) {
          caption += part.text;
        }
      }

      if (!imageUrl || !imageBase64) {
        res.status(502).json({
          error: caption || 'No image was generated. Try adjusting your prompt.',
        });
        return;
      }

      res.json({
        imageUrl,
        imageBase64,
        mimeType: imageMimeType,
        caption: caption.trim(),
      });
    } catch (err: unknown) {
      handleGeminiError(
        res,
        err,
        'Failed to generate or edit image with gemini-nano-banana-2.1.'
      );
    }
  });

  // 4. Cloud SQL + Firebase Auth Protected Endpoints for User Part History
  app.get('/api/parts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      await getOrCreateUser(
        user.uid,
        user.email || 'user@example.com',
        user.name
      );
      const rows = await getUserParts(user.uid);
      res.json({ parts: rows });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load parts';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/parts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      await getOrCreateUser(
        user.uid,
        user.email || 'user@example.com',
        user.name
      );
      const { name, summary, dimensionsText, spec } = req.body as {
        name?: string;
        summary?: string;
        dimensionsText?: string;
        spec?: unknown;
      };
      if (!spec || typeof spec !== 'object') {
        res.status(400).json({ error: 'Valid part specification is required.' });
        return;
      }
      const saved = await saveUserPart(
        user.uid,
        String(name || 'Part'),
        String(summary || ''),
        String(dimensionsText || ''),
        JSON.stringify(spec)
      );
      res.json({ part: saved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to save part';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/parts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      const partId = Number(req.params.id);
      if (!isFinite(partId)) {
        res.status(400).json({ error: 'Invalid part ID' });
        return;
      }
      await deleteUserPart(user.uid, partId);
      res.json({ deleted: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to delete part';
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Centauri Part Maker server running on http://localhost:${PORT}`);
  });
}

startServer();
