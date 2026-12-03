import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIREBASE_PROJECT_ID = (
  process.env.VITE_FIREBASE_PROJECT_ID ||
  process.env.FIREBASE_PROJECT_ID ||
  ''
).trim();

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }

  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Google public certs (${response.status})`);
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSeconds = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;

  const certs = (await response.json()) as Record<string, string>;
  certCache = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSeconds - 60) * 1000,
  };
  return certs;
}

function base64UrlToBuffer(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

interface VerifiedUser {
  uid: string;
  email?: string;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8'));
  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8'));

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported JWT algorithm or missing kid');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < nowSec - 30) {
    throw new Error('Token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issued-at time');
  }
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid token audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Invalid token issuer');
  }
  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Invalid token subject');
  }

  let certs = await getFirebasePublicCerts();
  let cert = certs[header.kid];
  if (!cert) {
    certCache = null;
    certs = await getFirebasePublicCerts();
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error('Signing certificate not found');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = base64UrlToBuffer(signatureB64);
  if (!verifier.verify(cert, signature)) {
    throw new Error('Invalid token signature');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
  };
}

interface AuthenticatedRequest extends Request {
  authUser?: VerifiedUser;
  byokApiKey?: string;
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const byok = req.headers['x-gemini-api-key'];
  if (typeof byok === 'string' && byok.trim()) {
    req.byokApiKey = byok.trim();
  }

  if (!FIREBASE_PROJECT_ID) {
    req.authUser = { uid: `anon:${req.ip || 'local'}` };
    next();
    return;
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty Authorization Bearer token.' });
    return;
  }

  try {
    req.authUser = await verifyFirebaseIdToken(token);
    next();
  } catch (err: any) {
    res.status(401).json({ error: 'Authentication expired. Please reload and try again.' });
  }
}

// Per-UID sliding-window rate limiter when using the server's default GEMINI_API_KEY
const WINDOW_MS = 10 * 60 * 1000;
const MAX_STICKER_REQUESTS_PER_WINDOW = 96;
const MAX_PROMPT_REQUESTS_PER_WINDOW = 40;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(key: string, maxRequests: number): boolean {
  const now = Date.now();
  const cutoff = now - WINDOW_MS;
  const existing = (rateBuckets.get(key) || []).filter((ts) => ts > cutoff);
  if (existing.length >= maxRequests) {
    rateBuckets.set(key, existing);
    return false;
  }
  existing.push(now);
  rateBuckets.set(key, existing);

  if (rateBuckets.size > 2000) {
    for (const [k, timestamps] of rateBuckets.entries()) {
      const filtered = timestamps.filter((ts) => ts > cutoff);
      if (filtered.length === 0) {
        rateBuckets.delete(k);
      } else {
        rateBuckets.set(k, filtered);
      }
    }
  }
  return true;
}

function getGenAIClient(req: AuthenticatedRequest): GoogleGenAI {
  const apiKey = req.byokApiKey || process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    const err: any = new Error(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY or enter your own Gemini API key.'
    );
    err.status = 500;
    throw err;
  }
  return new GoogleGenAI({ apiKey });
}

function isUpstreamRateLimitError(err: any): boolean {
  const status = err?.status || err?.code || err?.error?.code;
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('quota')
  );
}

function isModelNotFoundError(err: any): boolean {
  const status = err?.status || err?.code || err?.error?.code;
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 404 ||
    msg.includes('not found') ||
    msg.includes('not supported') ||
    msg.includes('invalid model')
  );
}

// Staged photos cache (avoids uploading the same base64 photo 8x per batch)
interface StagedPhoto {
  base64: string;
  mimeType: string;
  uid: string;
  expiresAt: number;
}

const PHOTO_TTL_MS = 15 * 60 * 1000;
const MAX_STAGED_PHOTOS = 500;
const stagedPhotos = new Map<string, StagedPhoto>();

function cleanupStagedPhotos() {
  const now = Date.now();
  for (const [token, entry] of stagedPhotos.entries()) {
    if (entry.expiresAt <= now) {
      stagedPhotos.delete(token);
    }
  }
  while (stagedPhotos.size > MAX_STAGED_PHOTOS) {
    const oldestKey = stagedPhotos.keys().next().value;
    if (!oldestKey) break;
    stagedPhotos.delete(oldestKey);
  }
}

function parseImageInput(raw: string): { base64: string; mimeType: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (match) {
    return {
      mimeType: match[1],
      base64: match[2].replace(/\s+/g, ''),
    };
  }
  return {
    mimeType: 'image/jpeg',
    base64: trimmed.replace(/\s+/g, ''),
  };
}

const TEXT_MODELS = ['gemini-3-flash-preview', 'gemini-2.5-flash'];
const IMAGE_FALLBACK_MODELS = [
  'gemini-3.1-flash-lite-image',
  'gemini-3.1-flash-image-preview',
  'gemini-3.1-flash-image',
  'gemini-2.5-flash-image',
];

async function generateTextWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: string;
    systemInstruction: string;
    jsonSchema?: any;
  }
): Promise<string> {
  let lastErr: any;
  for (const model of TEXT_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          temperature: 1.0,
          ...(params.jsonSchema
            ? {
                responseMimeType: 'application/json',
                responseSchema: params.jsonSchema,
              }
            : {}),
        },
      });
      return response.text || '';
    } catch (err: any) {
      lastErr = err;
      if (isModelNotFoundError(err)) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '15mb' }));

  // 1. Stage captured/uploaded reference photo in memory
  app.post('/api/stage-photo', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    try {
      const { imageBase64 } = req.body || {};
      if (!imageBase64 || typeof imageBase64 !== 'string' || imageBase64.length < 64) {
        res.status(400).json({ error: 'Invalid photo payload.' });
        return;
      }
      if (imageBase64.length > 14 * 1024 * 1024) {
        res.status(400).json({ error: 'Photo payload is too large.' });
        return;
      }

      cleanupStagedPhotos();
      const { base64, mimeType } = parseImageInput(imageBase64);
      const photoToken = crypto.randomBytes(18).toString('base64url');

      stagedPhotos.set(photoToken, {
        base64,
        mimeType,
        uid: req.authUser!.uid,
        expiresAt: Date.now() + PHOTO_TTL_MS,
      });

      res.json({ photoToken });
    } catch (err: any) {
      console.error('[/api/stage-photo] Error:', err);
      res.status(500).json({ error: 'Failed to stage photo.' });
    }
  });

  // 2. Generate batch of personalized sticker prompt concepts
  app.post('/api/generate-prompts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.byokApiKey) {
        const allowed = checkRateLimit(
          `prompts:${req.authUser!.uid}`,
          MAX_PROMPT_REQUESTS_PER_WINDOW
        );
        if (!allowed) {
          res.status(429).json({
            error: 'Too many sticker batches requested recently. Please wait a few minutes or use your own Gemini API key.',
            limiter: true,
            isRateLimit: true,
          });
          return;
        }
      }

      const {
        userName,
        userPrompt,
        customMode,
        count = 8,
        eventTheme,
        themeEvery,
      } = req.body || {};

      const targetCount = Math.max(1, Math.min(12, Number(count) || 8));
      const cleanTheme = typeof eventTheme === 'string' ? eventTheme.trim().slice(0, 200) : '';
      const cleanUserPrompt = typeof userPrompt === 'string' ? userPrompt.trim().slice(0, 1000) : '';
      const cleanName = typeof userName === 'string' ? userName.trim().slice(0, 40) : '';

      const ai = getGenAIClient(req);

      const systemInstruction = [
        'You are a creative director for gTech Sticker Foundry, a physical die-cut vinyl sticker booth powered by Google Gemini.',
        'Generate vivid, playful, workplace-safe, family-friendly die-cut sticker scene concepts.',
        'RULES FOR EVERY PROMPT:',
        '1. Always include the exact literal token `{subject}` to represent the person(s) from the reference photo.',
        '2. Describe an expressive facial emotion, clear upper-body action/pose, and iconic thematic prop, outfit, or visual effect.',
        '3. End EVERY concept with `, bold caption "SHORT PUNCHY TEXT"` where the caption is 1 to 3 uppercase words (for example: `, bold caption "LET\'S GO"` or `, bold caption "10/10"`).',
        '4. NEVER include bright green / neon green props, outfits, or backgrounds, because `#00FF00` chroma-key green screen extraction is used downstream.',
        '5. Make all concepts distinct from one another in pose, mood, prop, and caption.',
        cleanName
          ? `6. If natural, you may reference the guest's name "${cleanName}" sparingly, or let the downstream renderer attach it.`
          : '6. Do not invent random personal names.',
      ].join('\n');

      let userInstruction = `Generate exactly ${targetCount} distinct sticker concepts.`;
      if (cleanTheme) {
        if (themeEvery !== false) {
          userInstruction += `\nEvent theme: "${cleanTheme}". Every single sticker concept MUST creatively celebrate or tie into "${cleanTheme}".`;
        } else {
          const themedCount = Math.ceil(targetCount / 2);
          const generalCount = targetCount - themedCount;
          userInstruction += `\nEvent theme: "${cleanTheme}". Make ${themedCount} concepts directly themed around "${cleanTheme}", and ${generalCount} concepts fun universal expressive reaction stickers.`;
        }
        if (cleanUserPrompt) {
          userInstruction += `\nAlso incorporate the guest's custom request/ideas: "${cleanUserPrompt}".`;
        }
      } else if (customMode && cleanUserPrompt) {
        userInstruction += `\nBase all ${targetCount} concepts on creative, varied interpretations of the guest's theme/ideas: "${cleanUserPrompt}".`;
      } else {
        userInstruction +=
          '\nCover a lively mix of relatable reactions, hobbies, celebratory wins, tech/creative moments, heroic poses, and playful everyday energy.';
      }

      const rawJson = await generateTextWithFallback(ai, {
        contents: userInstruction,
        systemInstruction,
        jsonSchema: {
          type: Type.OBJECT,
          properties: {
            prompts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['prompts'],
        },
      });

      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed?.prompts) || parsed.prompts.length === 0) {
        throw new Error('Model returned empty prompt list.');
      }

      const prompts = parsed.prompts
        .map((p: unknown) => String(p || '').trim())
        .filter(Boolean)
        .slice(0, targetCount);

      res.json({ prompts });
    } catch (err: any) {
      console.error('[/api/generate-prompts] Error:', err);
      if (isUpstreamRateLimitError(err)) {
        res.status(429).json({
          error: 'Gemini is experiencing high demand. Retrying...',
          isRateLimit: true,
        });
        return;
      }
      const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({
        error: err?.message || 'Failed to generate sticker concepts.',
      });
    }
  });

  // 3. Suggest 4 random custom concepts ("I'm Feeling Lucky" dice button)
  app.post('/api/suggest-prompt', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.byokApiKey) {
        const allowed = checkRateLimit(
          `prompts:${req.authUser!.uid}`,
          MAX_PROMPT_REQUESTS_PER_WINDOW
        );
        if (!allowed) {
          res.status(429).json({
            error: "This booth isn't making stickers right now. Try again shortly.",
            limiter: true,
          });
          return;
        }
      }

      const { eventTheme, themeEvery } = req.body || {};
      const cleanTheme = typeof eventTheme === 'string' ? eventTheme.trim().slice(0, 200) : '';
      const ai = getGenAIClient(req);

      const systemInstruction = [
        'You dream up 4 short, vivid, imaginative costume/persona/scene concepts for a custom portrait sticker generator.',
        'Each concept should be a single concise descriptive phrase (10-16 words), such as:',
        '"Retro 80s arcade champion with pixel art power-ups and glowing neon sunglasses"',
        'Do NOT include numbering, bullet points, quotes, or `{subject}` placeholders.',
        'Avoid neon green outfits or props. Keep everything playful, inclusive, and workplace-safe.',
      ].join('\n');

      let contents = 'Generate 4 wildly different, fun, visually iconic sticker persona concepts.';
      if (cleanTheme) {
        if (themeEvery !== false) {
          contents += ` Tie all 4 concepts creatively into the event theme: "${cleanTheme}".`;
        } else {
          contents += ` Tie 2 concepts into the event theme "${cleanTheme}" and make 2 completely unexpected fun genres.`;
        }
      }

      const rawJson = await generateTextWithFallback(ai, {
        contents,
        systemInstruction,
        jsonSchema: {
          type: Type.OBJECT,
          properties: {
            concepts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['concepts'],
        },
      });

      const parsed = JSON.parse(rawJson);
      const concepts = Array.isArray(parsed?.concepts)
        ? parsed.concepts
            .map((c: unknown) =>
              String(c || '')
                .replace(/^[-*•\d.)\s]+/, '')
                .trim()
            )
            .filter(Boolean)
            .slice(0, 4)
        : [];

      if (concepts.length === 0) {
        throw new Error('Failed to generate prompt suggestions.');
      }

      res.json({ prompt: concepts.join('\n') });
    } catch (err: any) {
      console.error('[/api/suggest-prompt] Error:', err);
      if (isUpstreamRateLimitError(err)) {
        res.status(429).json({
          error: 'Gemini is busy right now. Please try again in a moment.',
          isRateLimit: true,
        });
        return;
      }
      const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({
        error: err?.message || 'Could not suggest sticker prompts.',
      });
    }
  });

  // 4. Generate individual die-cut sticker image on #00FF00 chroma-key green
  app.post('/api/generate-sticker', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.byokApiKey) {
        const allowed = checkRateLimit(
          `stickers:${req.authUser!.uid}`,
          MAX_STICKER_REQUESTS_PER_WINDOW
        );
        if (!allowed) {
          res.status(429).json({
            error: 'Sticker generation limit reached for this session. Wait a few minutes or add your own Gemini API key.',
            limiter: true,
            isRateLimit: true,
          });
          return;
        }
      }

      const {
        prompt,
        model,
        photoToken,
        imageBase64,
        userName,
        includeName,
      } = req.body || {};

      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({ error: 'Missing sticker prompt.' });
        return;
      }

      let resolvedBase64 = '';
      let resolvedMimeType = 'image/jpeg';

      if (typeof photoToken === 'string' && photoToken) {
        cleanupStagedPhotos();
        const staged = stagedPhotos.get(photoToken);
        if (!staged) {
          res.status(400).json({
            error: 'Reference photo expired on server. Please retake or re-upload your photo.',
          });
          return;
        }
        resolvedBase64 = staged.base64;
        resolvedMimeType = staged.mimeType;
      } else if (typeof imageBase64 === 'string' && imageBase64.length > 64) {
        const parsed = parseImageInput(imageBase64);
        resolvedBase64 = parsed.base64;
        resolvedMimeType = parsed.mimeType;
      } else {
        res.status(400).json({ error: 'Missing reference photo.' });
        return;
      }

      const cleanName = typeof userName === 'string' ? userName.trim().slice(0, 30) : '';

      const stickerPrompt = [
        'Create a single, cohesive, print-ready DIE-CUT VINYL STICKER based on the person(s) in the provided reference photo.',
        '',
        `STICKER CONCEPT & STYLE: ${prompt}`,
        '',
        'MANDATORY PRODUCTION SPECIFICATIONS:',
        '1. FACIAL LIKENESS: Accurately preserve the facial features, expression, skin tone, hairstyle, glasses/accessories, and identity of every person visible in the reference photo.',
        '2. SINGLE UNIFIED DIE-CUT OUTLINE: Surround the entire subject, props, and any caption text together as ONE single connected island with a thick, solid, crisp pure-white (#FFFFFF) die-cut vinyl border (~28px wide). Do NOT leave detached floating confetti, stars, or stray dots outside the main white sticker outline.',
        '3. PURE CHROMA-KEY GREEN BACKGROUND: Place the white-bordered sticker centered on a 100% flat, unlit, solid pure chroma-key green (#00FF00, RGB 0,255,0) background.',
        '4. ZERO SHADOWS & FULL MARGIN: Do NOT render any drop shadow, cast shadow, gradient, vignette, or lighting variation on the #00FF00 background. Leave generous #00FF00 padding around all four edges so all 4 corners are pure #00FF00 and the white outline never touches the frame border.',
        '5. NO GREEN SPILL: Do NOT use bright neon green (#00FF00) anywhere inside the character, clothing, props, or text.',
        includeName && cleanName
          ? `6. TEXT: Render any caption cleanly in bold legible typography integrated into the sticker silhouette, including "${cleanName}" as instructed.`
          : '6. TEXT: Only render the short bold caption specified in the concept (if any), cleanly integrated into the single connected white-bordered sticker silhouette. Do not add watermarks or extra names.',
      ].join('\n');

      const ai = getGenAIClient(req);
      const requestedModel = typeof model === 'string' && model.trim() ? model.trim() : IMAGE_FALLBACK_MODELS[0];
      const candidateModels = Array.from(new Set([requestedModel, ...IMAGE_FALLBACK_MODELS]));

      let generatedBase64: string | null = null;
      let lastErr: any = null;

      for (const candidateModel of candidateModels) {
        try {
          const response = await ai.models.generateContent({
            model: candidateModel,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    inlineData: {
                      mimeType: resolvedMimeType,
                      data: resolvedBase64,
                    },
                  },
                  {
                    text: stickerPrompt,
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['IMAGE'],
              imageConfig: {
                aspectRatio: '1:1',
              },
            },
          });

          const parts = response.candidates?.[0]?.content?.parts || [];
          for (const part of parts) {
            if (part.inlineData?.data) {
              generatedBase64 = part.inlineData.data;
              break;
            }
          }

          if (generatedBase64) {
            break;
          }

          const blockReason = response.candidates?.[0]?.finishReason;
          lastErr = new Error(
            blockReason && blockReason !== 'STOP'
              ? `Sticker generation blocked (${blockReason}). Try a different pose or prompt.`
              : 'No image data returned from Gemini.'
          );
          break;
        } catch (err: any) {
          lastErr = err;
          if (isModelNotFoundError(err)) {
            continue;
          }
          throw err;
        }
      }

      if (!generatedBase64) {
        throw lastErr || new Error('Failed to generate sticker image.');
      }

      res.json({ imageBase64: generatedBase64 });
    } catch (err: any) {
      console.error('[/api/generate-sticker] Error:', err);
      if (isUpstreamRateLimitError(err)) {
        res.status(429).json({
          error: 'Gemini is busy generating stickers. Retrying...',
          isRateLimit: true,
        });
        return;
      }
      const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({
        error: err?.message || 'Server sticker generation failed.',
      });
    }
  });

  // Frontend serving: Vite middleware in development, static dist in production
  const isProduction =
    process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`gTech Sticker Foundry server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
