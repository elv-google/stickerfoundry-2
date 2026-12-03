import { GenerationMode } from '../types';
import { fetchWithAuth } from './firebase';

const trackedObjectUrls = new Set<string>();

export function revokeTrackedObjectUrls(): void {
  if (trackedObjectUrls.size === 0) return;
  console.log(
    `[ObjectURLRegistry] Revoking ${trackedObjectUrls.size} tracked object URLs now to free system memory...`
  );
  trackedObjectUrls.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
      console.log(`[ObjectURLRegistry] Successfully revoked tracked URL: ${url}`);
    } catch (err) {
      console.error(
        `[ObjectURLRegistry] Error revoking tracked URL ${url}:`,
        err
      );
    }
  });
  trackedObjectUrls.clear();
}

export const DEFAULT_INDIVIDUAL_PROMPTS: string[] = [
  '{subject} clutching a giant overflowing coffee mug with wide-eyed caffeine energy, bold caption "NEED COFFEE"',
  '{subject} doing a dramatic mic drop with a confident smirk and celebratory sparkles, bold caption "NAILED IT"',
  '{subject} giving a raised-eyebrow side-eye while holding a giant magnifying glass, bold caption "SUSPICIOUS"',
  '{subject} with an authentic big laugh surrounded by colorful celebration confetti, bold caption "PURE JOY"',
  '{subject} doing a proud grin with double thumbs-up and bright starburst sparkles, bold caption "10/10"',
  '{subject} with a dramatic gasp and hands on cheeks in hilarious comic disbelief, bold caption "NO WAY"',
  '{subject} powering up with a determined grin and glowing electric sparks, bold caption "UNSTOPPABLE"',
  `{subject} relaxing with a peaceful proud smile holding a golden winner trophy, bold caption "CHEF'S KISS"`,
  '{subject} proudly presenting a giant slice of pizza with delicious cheese pull, bold caption "PIZZA TIME"',
  '{subject} popping out of a cardboard delivery box with a delighted surprised expression, bold caption "SPECIAL DELIVERY"',
  '{subject} celebrating high score on a retro arcade cabinet with victory arms, bold caption "NEW RECORD"',
  '{subject} surrounded by floating question marks with an exaggerated puzzled smirk, bold caption "WAIT WHAT"',
  '{subject} striking an epic superhero stance with flowing comic cape and sparkles, bold caption "MAIN CHARACTER"',
  '{subject} holding a giant glowing battery at 100% with high-voltage energized grin, bold caption "FULLY CHARGED"',
  '{subject} wearing a cozy hoodie and holding a steaming cup of tea with a serene smile, bold caption "COZY VIBES"',
  '{subject} playfully flexing bicep muscles with comic action stars and proud smile, bold caption "BEAST MODE"',
  '{subject} riding a tiny rocket with an adventurous joyful laugh, bold caption "TO THE MOON"',
  '{subject} inspecting code on a laptop with an enlightened eureka lightbulb smile, bold caption "IT WORKS"',
  '{subject} wearing an ornate golden victory laurel with an ear-to-ear proud grin, bold caption "CHAMPION"',
  '{subject} tossing confetti in the air with a cheerful festive dance pose, bold caption "CELEBRATE"',
];

export const DEFAULT_TV_PROMPTS: string[] = [
  '{subject} broadcasted on a sleek futuristic monitor in a highly advanced creative laboratory',
  '{subject} displayed on a high-tech augmented reality viewfinder',
  '{subject} starring in an exciting live demonstration',
  '{subject} appearing on a holographic drone display',
];

export const STYLE_GUIDANCE_LIST: string[] = [
  'Vibrant digital portrait illustration, bold comic outlines, rich saturated colors, high-fidelity face with sharp clean edges',
  'Glossy collectible vinyl-sticker illustration, smooth dimensional highlights, rich vivid colors, crisp die-cut outlines',
  'Dynamic pop-art portrait illustration, crisp ink contour outlines, energetic accent colors, fine detailed facial features',
  'Warm studio-lit caricature portrait illustration, slightly oversized head with high-fidelity realistic face and expressive detail',
  'Modern graphic novel sticker art, crisp cel-shaded lighting, bold clean lineart, authentic facial likeness and textures',
  'Classic matte vinyl sticker illustration, clean solid thick white die-cut border, rich flat-color shading, high-detail authentic portrait',
  'Bold streetwear sticker art, clean screenprint vector shading, vibrant studio palette, crisp high-contrast face detail',
  'Retro silkscreen poster sticker art, crisp black contour lines, clean solid thick white die-cut border, vibrant saturated portrait illustration',
];

export const DEFAULT_CUSTOM_CONCEPTS: string[] = [
  'Retro 80s arcade champion with pixel art power-ups and glowing neon sunglasses',
  'Cute kawaii pastry chef proudly holding a giant sparkling strawberry shortcake',
  'Cyberpunk street hacker with glowing holographic visor and futuristic data jacket',
  'Valiant medieval fantasy knight in ornate silver armor with an enchanted crystal sword',
];

export const FALLBACK_LUCKY_CONCEPTS: string[] = [
  ...DEFAULT_CUSTOM_CONCEPTS,
  'Urban skateboarder executing a kickflip over vibrant colorful pop-art graffiti',
  'Steampunk inventor adjusting brass clockwork goggles and mechanical copper wings',
  'Cozy coffee barista pouring intricate latte art with playful steam swirls',
  'Mystical forest alchemist brewing glowing bubble potions surrounded by magical fireflies',
  'Legendary martial arts master posing in a scenic mountain bamboo grove',
  'Dynamic comic book superhero bursting through a bold pop-art action frame',
  'Prehistoric dinosaur ranger befriending a cute miniature baby raptor',
  'Underwater deep-sea explorer discovering a vibrant bioluminescent coral reef',
];

const KEYWORD_META = [
  { key: 'coffee', title: 'Need Coffee', desc: 'Fueled up and buzzing with caffeine energy.', emoji: '☕' },
  { key: 'caffeine', title: 'Caffeine Rush', desc: 'Wide-eyed and ready to conquer the day.', emoji: '⚡' },
  { key: 'mic drop', title: 'Nailed It', desc: 'Confident victory mic drop with sparkles.', emoji: '🎤' },
  { key: 'nailed it', title: 'Nailed It', desc: 'Flawless execution with superstar energy.', emoji: '✨' },
  { key: 'suspicious', title: 'Suspicious', desc: 'Investigating with a sly side-eye.', emoji: '🔍' },
  { key: 'side-eye', title: 'Side Eye', desc: 'Classic skeptical side-eye reaction.', emoji: '👀' },
  { key: 'pure joy', title: 'Pure Joy', desc: 'Hearty authentic laugh with confetti.', emoji: '🎉' },
  { key: 'laugh', title: 'Big Laugh', desc: 'Uncontrollable joyful celebration.', emoji: '😂' },
  { key: '10/10', title: 'Top Tier 10/10', desc: 'Double thumbs-up of ultimate approval.', emoji: '👍' },
  { key: 'thumbs-up', title: 'Thumbs Up', desc: 'Double thumbs-up with starbursts.', emoji: '🌟' },
  { key: 'no way', title: 'No Way', desc: 'Hands on cheeks in comic shock.', emoji: '😱' },
  { key: 'disbelief', title: 'Mind Blown', desc: 'Dramatic gasp in total disbelief.', emoji: '🤯' },
  { key: 'unstoppable', title: 'Unstoppable', desc: 'Glowing electric power-up aura.', emoji: '⚡' },
  { key: "chef's kiss", title: "Chef's Kiss", desc: 'Perfection with a golden trophy.', emoji: '🏆' },
  { key: 'trophy', title: 'Big Winner', desc: 'Holding the trophy high with pride.', emoji: '🥇' },
  { key: 'pizza', title: 'Pizza Time', desc: 'Hot cheesy slice of pure happiness.', emoji: '🍕' },
  { key: 'delivery', title: 'Special Delivery', desc: 'Popping out with a surprise entrance.', emoji: '📦' },
  { key: 'arcade', title: 'High Score', desc: 'Retro gaming champion setting records.', emoji: '🕹️' },
  { key: 'record', title: 'New Record', desc: 'Smashing the all-time high score.', emoji: '👾' },
  { key: 'wait what', title: 'Wait What', desc: 'Surrounded by floating question marks.', emoji: '❓' },
  { key: 'superhero', title: 'Main Character', desc: 'Heroic cape stance with sparkling aura.', emoji: '🦸' },
  { key: 'charged', title: 'Fully Charged', desc: '100% battery and peak performance.', emoji: '🔋' },
  { key: 'cozy', title: 'Cozy Vibes', desc: 'Warm hoodie and peaceful relaxation.', emoji: '☕' },
  { key: 'beast mode', title: 'Beast Mode', desc: 'Flexing muscles with comic action stars.', emoji: '💪' },
  { key: 'rocket', title: 'To The Moon', desc: 'Riding a mini rocket with adventurous joy.', emoji: '🚀' },
  { key: 'it works', title: 'Eureka Moment', desc: 'The code finally compiles and runs!', emoji: '💡' },
  { key: 'champion', title: 'Champion', desc: 'Victory laurel with a radiant grin.', emoji: '👑' },
  { key: 'celebrate', title: 'Celebrate', desc: 'Confetti burst and happy celebration.', emoji: '🎊' },
];

export function extractPromptMeta(prompt: string): {
  title: string;
  description: string;
  emoji: string;
} {
  if (!prompt || typeof prompt !== 'string') {
    return {
      title: 'Sticker Art',
      description: 'Custom sticker creation',
      emoji: '🎨',
    };
  }

  const captionMatch = prompt.match(/(?:caption|banner)\s*(['"])(.+?)\1/i);
  if (captionMatch && captionMatch[2] && captionMatch[2].trim().length > 0) {
    const caption = captionMatch[2].trim();
    return {
      title: caption.length <= 20 ? caption : caption.slice(0, 20),
      description: prompt.replace(/[{}]/g, '').slice(0, 60),
      emoji: '✨',
    };
  }

  const lower = prompt.toLowerCase();
  for (const item of KEYWORD_META) {
    if (lower.includes(item.key)) {
      return { title: item.title, description: item.desc, emoji: item.emoji };
    }
  }

  const cleaned = prompt
    .replace(/{subject}/gi, '')
    .replace(/{name}/gi, '')
    .replace(
      /the exact person in the attached photo, maintaining their exact facial likeness/gi,
      ''
    )
    .replace(
      /the exact person on tv, maintaining their exact facial likeness/gi,
      ''
    )
    .replace(/the exact person[a-z0-9\s,]*/gi, '')
    .replace(/\.\s*Style Guidance:.*$/i, '')
    .replace(/\.\s*VISUAL NAME REQUIREMENT:.*$/i, '')
    .replace(/\.\s*CRITICAL:.*$/i, '')
    .replace(/,\s*bold caption\s*(['"])(.+?)\1/gi, '')
    .replace(/^[-*•\d.)\s]+/, '')
    .replace(/^(as a|as an|featuring|in the world of|embodying)\s+/i, '')
    .trim();

  let title = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

  if (!title || title.length < 2 || title.length > 25) {
    title = 'Custom Sticker';
  }

  return {
    title,
    description: cleaned.length > 30 ? cleaned.slice(0, 60) + '...' : cleaned,
    emoji: '🎨',
  };
}

export function createConcurrencyLimiter(concurrency: number) {
  let active = 0;
  const queue: Array<() => void> = [];

  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= concurrency) {
      await new Promise<void>((resolve) => queue.push(resolve));
    }
    active++;
    try {
      return await fn();
    } finally {
      active--;
      if (queue.length > 0) {
        queue.shift()!();
      }
    }
  };
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 2,
  baseDelayMs = 1500,
  onRetry?: (attempt: number, err: any) => void
): Promise<T> {
  let lastError: any;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      if (
        err?.message === 'Aborted' ||
        err?.limiter ||
        err?.status === 400 ||
        err?.status === 401 ||
        err?.status === 403 ||
        err?.status === 404
      ) {
        throw err;
      }

      if (err?.isRateLimit) {
        if (attempt < retries) {
          onRetry?.(attempt + 1, err);
          const delay =
            baseDelayMs * 2 * Math.pow(1.6, attempt) +
            Math.floor(Math.random() * 600);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw err;
      }

      if (attempt < retries) {
        onRetry?.(attempt + 1, err);
        const delay =
          baseDelayMs * Math.pow(1.5, attempt) +
          Math.floor(Math.random() * 300);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastError;
}

export async function generateStickerPrompts(params: {
  userName?: string;
  userPrompt?: string;
  isCustom?: boolean;
  mode?: GenerationMode;
  count?: number;
  addVerboseLog: (msg: string) => void;
  eventTheme?: string;
  themeEvery?: boolean;
  boothId?: string;
}): Promise<string[]> {
  const {
    userName,
    userPrompt,
    isCustom,
    count = 8,
    addVerboseLog,
    eventTheme,
    themeEvery,
    boothId,
  } = params;

  const trimmedPrompt = userPrompt ? userPrompt.trim() : '';
  const customMode =
    !!isCustom ||
    (trimmedPrompt.length > 0 &&
      trimmedPrompt !== 'Fun, unexpected, colorful, iconic sticker themes');

  return withRetry(
    async () => {
      addVerboseLog(
        customMode && trimmedPrompt
          ? `Generating ${count} sticker concepts for custom theme: "${trimmedPrompt}"...`
          : `Generating ${count} fresh & unique sticker concepts...`
      );

      const res = await fetchWithAuth('/api/generate-prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName,
          userPrompt: customMode && trimmedPrompt ? trimmedPrompt : undefined,
          customMode,
          count,
          eventTheme,
          themeEvery,
          boothId: boothId || undefined,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const err: any = new Error(
          body.error ||
            `Server prompt generation failed with status ${res.status}`
        );
        err.status = res.status;
        err.limiter = !!body.limiter;
        err.isRateLimit = !!body.isRateLimit;
        throw err;
      }

      const data = await res.json();
      if (Array.isArray(data.prompts) && data.prompts.length > 0) {
        return data.prompts.slice(0, count).map(String);
      }

      throw new Error(
        'Received invalid prompt suggestions from server. Please retry.'
      );
    },
    2,
    1000,
    (attempt, err) => {
      addVerboseLog(
        `[Prompt AI Retry] Attempt ${attempt}/3: ${err?.message || err}`
      );
    }
  );
}

export async function suggestLuckyPrompts(
  userName?: string,
  options?: { eventTheme?: string; themeEvery?: boolean },
  boothId?: string | null
): Promise<string> {
  const res = await fetchWithAuth('/api/suggest-prompt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userName,
      eventTheme: options?.eventTheme,
      themeEvery: options?.themeEvery,
      boothId: boothId ?? undefined,
    }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err: any = new Error(
      body.error || `Failed with status ${res.status}`
    );
    err.status = res.status;
    err.limiter = body.limiter;
    throw err;
  }

  return (await res.json()).prompt;
}
