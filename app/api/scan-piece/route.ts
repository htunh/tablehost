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
import type { PieceScanResult, PlayerCount, SupportedLanguage } from '@/types/game';

interface ScanPieceBody {
  gameName?: string;
  playerCount?: PlayerCount;
  language?: SupportedLanguage;
  imageBase64?: string;
  mimeType?: string;
}

const PIECE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    itemName: {
      type: Type.STRING,
      description: 'Name of the board game piece, token, tile, or card.',
    },
    itemType: {
      type: Type.STRING,
      description: 'Short category like "Action Card", "Wooden Token", "Scoring Tile", "Board Module".',
    },
    isExpansion: {
      type: Type.BOOLEAN,
      description: 'True if this piece/card comes from an expansion or promo rather than the base game.',
    },
    expansionName: {
      type: Type.STRING,
      description: 'Name of the expansion if isExpansion is true, otherwise empty string.',
    },
    leaveInBox: {
      type: Type.BOOLEAN,
      description:
        'True if players should leave this in the box for a standard base game or for this player count.',
    },
    leaveInBoxReason: {
      type: Type.STRING,
      description: 'Brief reason if leaveInBox is true, otherwise empty string.',
    },
    originalLanguage: {
      type: Type.STRING,
      description:
        'Detected language of printed card text if different from the output language (empty string if no foreign text).',
    },
    translation: {
      type: Type.STRING,
      description:
        'Clean, natural translation of any printed card/tile text into the requested output language (empty string if no printed text or already in output language).',
    },
    howItWorks: {
      type: Type.STRING,
      description:
        'Exactly 1 clear, jargon-free sentence explaining how this piece or card works in this game.',
    },
  },
  required: ['itemName', 'itemType', 'isExpansion', 'leaveInBox', 'howItWorks'],
};

export async function POST(req: NextRequest) {
  const limited = rateLimitResponse(req);
  if (limited) return limited;

  try {
    const body = (await req.json()) as ScanPieceBody;
    const gameName = body.gameName?.trim();
    const playerCount = body.playerCount ?? '4';
    const language: SupportedLanguage = body.language ?? 'English';
    const imageBase64 = body.imageBase64?.trim();
    const mimeType = body.mimeType?.trim() || 'image/jpeg';

    if (!gameName || !imageBase64) {
      return NextResponse.json(
        { error: 'Game name and a piece/card photo are required.' },
        { status: 400 }
      );
    }

    if (imageBase64.length > 10_000_000) {
      return NextResponse.json(
        { error: 'Image is too large. Please try a closer or smaller photo.' },
        { status: 400 }
      );
    }

    const systemInstruction = `You are TableHost, a sharp-eyed board game cafe host helping players identify mystery components and translate foreign-language cards mid-game.
Use Google Search grounding to verify exact card text, iconography, or whether a component belongs to an expansion for "${gameName}".
Write ALL output fields in ${language}. Keep "howItWorks" to ONE punchy, practical sentence.`;

    const promptText = `The table is playing "${gameName}" with ${playerCount} players.
Inspect this photo of a game piece, token, board tile, or card:
1. Identify exactly what it is and whether it belongs to an expansion (and if it can be left in the box for a base ${playerCount}-player game).
2. If there is text in another language on the card/piece, provide a clear plain-${language} translation.
3. Give a single crisp sentence explaining how it works in "${gameName}".`;

    const contents = {
      parts: [
        { inlineData: { mimeType, data: imageBase64 } },
        { text: promptText },
      ],
    };

    const response = await generateContentReliable({
      contents,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
        responseMimeType: 'application/json',
        responseSchema: PIECE_SCHEMA,
      },
      jsonFallbackInstruction:
        'Return ONLY valid JSON with keys: itemName, itemType, isExpansion (boolean), expansionName, leaveInBox (boolean), leaveInBoxReason, originalLanguage, translation, howItWorks.',
    });

    const parsed = parseJsonResponse<Omit<PieceScanResult, 'sources'>>(
      extractResponseText(response)
    );
    const sources = extractGroundingSources(response);

    const result: PieceScanResult = {
      itemName: parsed.itemName || 'Unidentified component',
      itemType: parsed.itemType || 'Game Component',
      isExpansion: Boolean(parsed.isExpansion),
      expansionName: parsed.expansionName || undefined,
      leaveInBox: Boolean(parsed.leaveInBox),
      leaveInBoxReason: parsed.leaveInBoxReason || undefined,
      originalLanguage: parsed.originalLanguage || undefined,
      translation: parsed.translation || undefined,
      howItWorks: parsed.howItWorks || 'No rules note returned for this item.',
      sources,
    };

    return NextResponse.json({ result });
  } catch (err) {
    const { status, message } = getFriendlyApiError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
