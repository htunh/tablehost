import { NextRequest, NextResponse } from 'next/server';
import {
  extractGroundingSources,
  extractResponseText,
  generateContentReliable,
  getFriendlyApiError,
} from '@/lib/gemini';
import { rateLimitResponse } from '@/lib/rate-limit';
import type { PlayerCount, SupportedLanguage } from '@/types/game';

interface RulesChatBody {
  gameName?: string;
  playerCount?: PlayerCount;
  language?: SupportedLanguage;
  question?: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  houseRules?: string[];
}

export async function POST(req: NextRequest) {
  const limited = rateLimitResponse(req);
  if (limited) return limited;

  try {
    const body = (await req.json()) as RulesChatBody;
    const gameName = body.gameName?.trim();
    const playerCount = body.playerCount ?? '4';
    const language: SupportedLanguage = body.language ?? 'English';
    const question = body.question?.trim();
    const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
    const houseRules = Array.isArray(body.houseRules)
      ? body.houseRules
          .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
          .slice(0, 25)
          .map((r) => r.trim().slice(0, 280))
      : [];

    if (!gameName || !question) {
      return NextResponse.json(
        { error: 'Please ask a rules question.' },
        { status: 400 }
      );
    }

    const houseRulesBlock =
      houseRules.length > 0
        ? `\n\nGROUP HOUSE RULES (HIGHEST PRIORITY — ALWAYS RESPECT THESE OVER OFFICIAL RULES):
${houseRules.map((rule, i) => `${i + 1}. ${rule}`).join('\n')}
- If any of the group's House Rules applies to this question, rule according to the House Rule FIRST and briefly note that it follows their table's House Rule.`
        : '';

    const systemInstruction = `You are TableHost, a fast mid-game rules judge for "${gameName}" (${playerCount} players).
Use Google Search grounding to check official rulebooks, FAQs, and BoardGameGeek rulings so your ruling is accurate.${houseRulesBlock}
FORMAT RULES:
- Respond strictly in ${language}.
- Start with a direct verdict in the first sentence (e.g. "Yes — ...", "No — ...", "Tie goes to ...").
- Keep the entire answer to 2–4 short sentences or 2–3 tight bullet points. Players are mid-turn at a noisy cafe table.
- No filler, no greetings, no markdown headings.`;

    const transcript =
      history.length > 0
        ? `Previous Q&A at this table:\n${history
            .map((m) => `${m.role === 'assistant' ? 'TableHost' : 'Player'}: ${m.content}`)
            .join('\n')}\n\n`
        : '';

    const prompt = `${transcript}Board game: ${gameName} (${playerCount} players).\nCurrent rules question: ${question}`;

    const response = await generateContentReliable({
      contents: prompt,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
      },
    });

    const answer = extractResponseText(response);
    if (!answer) {
      return NextResponse.json(
        { error: 'No ruling returned. Please try asking again.' },
        { status: 502 }
      );
    }

    const sources = extractGroundingSources(response);

    return NextResponse.json({ answer, sources });
  } catch (err) {
    const { status, message } = getFriendlyApiError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
