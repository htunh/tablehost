import { NextRequest, NextResponse } from 'next/server';
import { Type, type Schema } from '@google/genai';
import {
  extractResponseText,
  generateContentReliable,
  getFriendlyApiError,
  parseJsonResponse,
} from '@/lib/gemini';
import { rateLimitResponse } from '@/lib/rate-limit';

interface IdentifyBoxBody {
  imageBase64?: string;
  mimeType?: string;
}

interface IdentifyBoxPayload {
  gameName?: string;
  reason?: string;
}

const IDENTIFY_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    gameName: {
      type: Type.STRING,
      description:
        'Official English/recognized board game title shown on the box cover, or "UNRECOGNIZED" if not a board game.',
    },
    reason: {
      type: Type.STRING,
      description:
        'Short explanation ONLY if gameName is UNRECOGNIZED; otherwise empty string.',
    },
  },
  required: ['gameName'],
};

export async function POST(req: NextRequest) {
  const limited = rateLimitResponse(req);
  if (limited) return limited;

  try {
    const body = (await req.json()) as IdentifyBoxBody;
    const imageBase64 = body.imageBase64?.trim();
    const mimeType = body.mimeType?.trim() || 'image/jpeg';

    if (!imageBase64) {
      return NextResponse.json(
        { error: 'Missing box image.' },
        { status: 400 }
      );
    }

    if (imageBase64.length > 10_000_000) {
      return NextResponse.json(
        { error: 'Image is too large. Please try a smaller photo.' },
        { status: 400 }
      );
    }

    const response = await generateContentReliable({
      contents: {
        parts: [
          { inlineData: { mimeType, data: imageBase64 } },
          {
            text: 'Identify the board game shown on this box cover (even if angled or in a foreign language). Return its canonical official English title in gameName. If this is not a board game box or cannot be recognized, set gameName to "UNRECOGNIZED" and give a 1-sentence reason.',
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: IDENTIFY_SCHEMA,
      },
      jsonFallbackInstruction:
        'Return ONLY valid JSON: {"gameName": "Official Title or UNRECOGNIZED", "reason": ""}',
    });

    const parsed = parseJsonResponse<IdentifyBoxPayload>(
      extractResponseText(response)
    );
    const gameName = parsed?.gameName?.trim() || '';

    if (!gameName || gameName.toUpperCase() === 'UNRECOGNIZED') {
      return NextResponse.json(
        {
          error:
            parsed?.reason?.trim() ||
            'Could not recognize a board game box in that photo. Try a clearer shot of the front cover or type the game name.',
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ gameName });
  } catch (err) {
    const { status, message } = getFriendlyApiError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
