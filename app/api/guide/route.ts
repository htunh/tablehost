import { NextRequest, NextResponse } from 'next/server';
import { Type, type Schema } from '@google/genai';
import {
  extractGroundingSources,
  extractResponseText,
  generateContentReliable,
  getFriendlyApiError,
  parseJsonResponse,
} from '@/lib/gemini';
import { rateLimitResponse } from '@/lib/rate-limit';
import { buildGuideCacheKey, normalizeGameSlug } from '@/lib/game-slug';
import type { GameGuide, PlayerCount, SupportedLanguage } from '@/types/game';

interface GuideRequestBody {
  gameName?: string;
  imageBase64?: string;
  mimeType?: string;
  playerCount?: PlayerCount;
  language?: SupportedLanguage;
}

interface RawGuidePayload {
  gameName: string;
  subtitle: string;
  estimatedPlayTime: string;
  playerCountNote?: string;
  expansionWarning?: string;
  setupChecklist: {
    id: string;
    step: string;
    quantityNote?: string;
    leaveInBox?: boolean;
  }[];
  turnOneWalkthrough: {
    stepNumber: number;
    title: string;
    instruction: string;
    example: string;
    tableTip?: string;
  }[];
  quickRules: {
    goal: string;
    onYourTurn: string[];
    keyEdgeCases: string[];
    howToWin: string[];
  };
  suggestedQuestions: string[];
}

const GUIDE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    gameName: {
      type: Type.STRING,
      description: 'Official English/recognized title of the board game.',
    },
    subtitle: {
      type: Type.STRING,
      description: 'Ultra-short 5-8 word hook describing the game vibe.',
    },
    estimatedPlayTime: {
      type: Type.STRING,
      description: 'Typical play time, e.g. "30–45 min".',
    },
    playerCountNote: {
      type: Type.STRING,
      description:
        'Brief note ONLY if the selected player count is outside official range or needs a special variant (otherwise empty string).',
    },
    expansionWarning: {
      type: Type.STRING,
      description:
        'One-sentence heads-up about common expansion pieces or promo tiles often mixed into cafe copies that should stay in the box for a first game (empty string if not applicable).',
    },
    setupChecklist: {
      type: Type.ARRAY,
      description:
        '5 to 8 concise, actionable setup steps filtered strictly for the exact chosen player count.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          step: {
            type: Type.STRING,
            description: 'Short, punchy instruction readable at a glance.',
          },
          quantityNote: {
            type: Type.STRING,
            description:
              'Exact count for this player count (e.g., "4 cards each", "5 gems per color", "Remove 2–3 player cards").',
          },
          leaveInBox: {
            type: Type.BOOLEAN,
            description:
              'True if this step tells players what to leave in the box or remove for this player count.',
          },
        },
        required: ['id', 'step'],
      },
    },
    turnOneWalkthrough: {
      type: Type.ARRAY,
      description:
        'Exactly 4 sequential cards walking Player 1 through their very first turn in plain, jargon-free language.',
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.INTEGER },
          title: { type: Type.STRING },
          instruction: {
            type: Type.STRING,
            description: '2–3 short sentences in plain conversational language suitable to read aloud.',
          },
          example: {
            type: Type.STRING,
            description: 'One concrete example of what Player 1 physically does on the table.',
          },
          tableTip: {
            type: Type.STRING,
            description: 'Optional 1-sentence tip for the rest of the table.',
          },
        },
        required: ['stepNumber', 'title', 'instruction', 'example'],
      },
    },
    quickRules: {
      type: Type.OBJECT,
      properties: {
        goal: {
          type: Type.STRING,
          description: '1–2 sentences explaining the core objective.',
        },
        onYourTurn: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '3–5 concise bullet points of what you can do on a turn.',
        },
        keyEdgeCases: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            '3–5 real rules mistakes first-time players actually make in this specific game.',
        },
        howToWin: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '2–4 concise bullet points covering end-game trigger, scoring, and tie-breaker.',
        },
      },
      required: ['goal', 'onYourTurn', 'keyEdgeCases', 'howToWin'],
    },
    suggestedQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '3 short, realistic mid-game rules questions players frequently ask in this game.',
    },
  },
  required: [
    'gameName',
    'subtitle',
    'estimatedPlayTime',
    'setupChecklist',
    'turnOneWalkthrough',
    'quickRules',
    'suggestedQuestions',
  ],
};

export async function POST(req: NextRequest) {
  const limited = rateLimitResponse(req);
  if (limited) return limited;

  try {
    const body = (await req.json()) as GuideRequestBody;
    const playerCount: PlayerCount = body.playerCount ?? '4';
    const language: SupportedLanguage = body.language ?? 'English';
    const gameName = body.gameName?.trim();
    const imageBase64 = body.imageBase64?.trim();
    const mimeType = body.mimeType?.trim() || 'image/jpeg';

    if (!gameName && !imageBase64) {
      return NextResponse.json(
        { error: 'Please scan a game box photo or enter a board game name.' },
        { status: 400 }
      );
    }

    if (imageBase64 && imageBase64.length > 10_000_000) {
      return NextResponse.json(
        { error: 'Image is too large. Please try a smaller photo.' },
        { status: 400 }
      );
    }

    const systemInstruction = `You are TableHost, an expert board game cafe game-master who teaches any board game in under 3 minutes at a noisy table.
Use Google Search grounding to verify exact official rules, exact component counts for ${playerCount} players, tie-breakers, and common first-play edge cases.
RULES:
1. Write ALL user-facing text strictly in ${language} (except keep the official game title recognizable; you may include the localized name in parentheses if helpful).
2. Filter every setup step strictly for ${playerCount} players. Give exact numbers (e.g., exact starting cards, exact coins/gems/tokens removed for ${playerCount} players, exact tiles used). Never list numbers for other player counts unless noting what to leave in the box.
3. Explicitly note components or expansions to leave in the box if expansions or higher-player-count pieces are commonly mixed into cafe boxes.
4. Make the Turn 1 Walkthrough exactly 4 plain-language, jargon-free steps that Player 1 can read aloud to the table while taking their first turn.
5. Keep every bullet and step crisp, scannable, and mobile-friendly for glancing at a phone in a dim cafe.`;

    const promptText = imageBase64
      ? `Identify the board game shown in this box photo (even if the box is in another language or angled), verify its exact official rules via Google Search, and produce a complete ${playerCount}-player TableHost guide in ${language}. If the box photo is NOT a board game or completely unrecognizable, set gameName to "UNRECOGNIZED" and explain briefly in subtitle.`
      : `Look up the official board game "${gameName}" via Google Search and produce a complete ${playerCount}-player TableHost guide in ${language}.`;

    const contents = imageBase64
      ? {
          parts: [
            { inlineData: { mimeType, data: imageBase64 } },
            { text: promptText },
          ],
        }
      : promptText;

    const response = await generateContentReliable({
      contents,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
        responseMimeType: 'application/json',
        responseSchema: GUIDE_RESPONSE_SCHEMA,
      },
      jsonFallbackInstruction:
        'Return ONLY valid JSON matching keys: gameName, subtitle, estimatedPlayTime, playerCountNote, expansionWarning, setupChecklist ([{id, step, quantityNote, leaveInBox}]), turnOneWalkthrough ([{stepNumber, title, instruction, example, tableTip}]), quickRules ({goal, onYourTurn, keyEdgeCases, howToWin}), suggestedQuestions (string[]).',
    });

    const rawParsed = parseJsonResponse<
      RawGuidePayload & { guide?: RawGuidePayload; game_name?: string }
    >(extractResponseText(response));

    const parsed: Partial<RawGuidePayload> =
      rawParsed && typeof rawParsed === 'object'
        ? rawParsed.guide && typeof rawParsed.guide === 'object'
          ? rawParsed.guide
          : rawParsed
        : {};

    const resolvedName =
      (typeof parsed.gameName === 'string' && parsed.gameName.trim()) ||
      (typeof rawParsed?.game_name === 'string' && rawParsed.game_name.trim()) ||
      gameName ||
      '';

    if (!resolvedName || resolvedName.toUpperCase() === 'UNRECOGNIZED') {
      return NextResponse.json(
        {
          error:
            parsed.subtitle ||
            'Could not recognize a board game box in that photo. Try a clearer shot of the front cover or type the game name.',
        },
        { status: 422 }
      );
    }

    const sources = extractGroundingSources(response);

    const gameSlug = normalizeGameSlug(resolvedName);
    const cacheKey = buildGuideCacheKey(gameSlug, playerCount, language);

    const guide: GameGuide = {
      id: cacheKey,
      gameSlug,
      gameName: resolvedName,
      subtitle: parsed.subtitle || '',
      estimatedPlayTime: parsed.estimatedPlayTime || '30–45 min',
      detectedFromPhoto: Boolean(imageBase64),
      playerCount,
      playerCountNote: parsed.playerCountNote || undefined,
      language,
      expansionWarning: parsed.expansionWarning || undefined,
      setupChecklist: (parsed.setupChecklist ?? []).map((item, idx) => ({
        id: item.id || `step-${idx + 1}`,
        step: item.step,
        quantityNote: item.quantityNote || undefined,
        leaveInBox: Boolean(item.leaveInBox),
      })),
      turnOneWalkthrough: (parsed.turnOneWalkthrough ?? []).map((s, idx) => ({
        stepNumber: s.stepNumber || idx + 1,
        title: s.title,
        instruction: s.instruction,
        example: s.example,
        tableTip: s.tableTip || undefined,
      })),
      quickRules: {
        goal: parsed.quickRules?.goal ?? '',
        onYourTurn: parsed.quickRules?.onYourTurn ?? [],
        keyEdgeCases: parsed.quickRules?.keyEdgeCases ?? [],
        howToWin: parsed.quickRules?.howToWin ?? [],
      },
      suggestedQuestions: parsed.suggestedQuestions ?? [],
      sources,
      createdAt: Date.now(),
    };

    return NextResponse.json({ guide });
  } catch (err) {
    const { status, message } = getFriendlyApiError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
