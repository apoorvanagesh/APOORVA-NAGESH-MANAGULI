import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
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

function handleGeminiError(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  if (message === 'GEMINI_API_KEY_MISSING') {
    return res.status(503).json({
      error: 'Gemini AI service is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
    });
  }
  if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID') || message.includes('403') || message.includes('400')) {
    return res.status(400).json({
      error: 'Gemini API key rejected or invalid. Verify GEMINI_API_KEY in Settings > Secrets.',
    });
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return res.status(429).json({
      error: 'Gemini AI rate limit reached. Please wait a moment and try again.',
    });
  }
  console.error('Gemini API error:', message);
  return res.status(500).json({
    error: 'Unable to complete AI analysis right now. Please try again.',
  });
}

function clampScore(val: unknown, max = 100): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : 0;
  return Math.max(0, Math.min(max, num));
}

function sanitizeStringArray(val: unknown, maxItems = 15, maxLen = 180): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, maxItems)
    .map((item) => item.trim().slice(0, maxLen));
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'placement-bridge' });
  });

  // ---------------------------------------------------------------------------
  // 1. Gemini AI Resume Scorer
  // ---------------------------------------------------------------------------
  app.post('/api/ai/resume-score', async (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const resumeText = typeof body.resumeText === 'string' ? body.resumeText.trim() : '';
      const targetRole = typeof body.targetRole === 'string' ? body.targetRole.trim() : '';
      const requiredSkills = sanitizeStringArray(body.requiredSkills, 15, 60);
      const studentSkills = sanitizeStringArray(body.studentSkills, 20, 60);

      if (resumeText.length < 30 || resumeText.length > 12000) {
        return res.status(400).json({ error: 'Resume text must be between 30 and 12,000 characters.' });
      }
      if (targetRole.length < 2 || targetRole.length > 120) {
        return res.status(400).json({ error: 'Target role must be between 2 and 120 characters.' });
      }

      const ai = getGeminiClient();
      const prompt = [
        `Target Role: ${targetRole}`,
        requiredSkills.length ? `Drive / Role Required Skills: ${requiredSkills.join(', ')}` : '',
        studentSkills.length ? `Student Listed Skills: ${studentSkills.join(', ')}` : '',
        'Candidate Resume Content:',
        resumeText,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a strict university campus placement technical recruiter and ATS reviewer. Evaluate the student resume strictly for the target engineering role. Return realistic, concrete integer scores (0-100), exact matched and missing keywords, specific technical strengths, and actionable resume rewrites.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallScore: { type: Type.INTEGER },
              technicalDepthScore: { type: Type.INTEGER },
              clarityScore: { type: Type.INTEGER },
              atsCompatibilityScore: { type: Type.INTEGER },
              matchedKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              missingKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
              summary: { type: Type.STRING },
            },
            required: [
              'overallScore',
              'technicalDepthScore',
              'clarityScore',
              'atsCompatibilityScore',
              'matchedKeywords',
              'missingKeywords',
              'strengths',
              'improvements',
              'summary',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        overallScore: clampScore(parsed.overallScore),
        technicalDepthScore: clampScore(parsed.technicalDepthScore),
        clarityScore: clampScore(parsed.clarityScore),
        atsCompatibilityScore: clampScore(parsed.atsCompatibilityScore),
        matchedKeywords: sanitizeStringArray(parsed.matchedKeywords, 25, 60),
        missingKeywords: sanitizeStringArray(parsed.missingKeywords, 25, 60),
        strengths: sanitizeStringArray(parsed.strengths, 10, 240),
        improvements: sanitizeStringArray(parsed.improvements, 10, 240),
        summary: typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 1400) : '',
      });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 2. Gemini AI Mock Interview Turn
  // ---------------------------------------------------------------------------
  app.post('/api/ai/interview/turn', async (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const targetRole = typeof body.targetRole === 'string' ? body.targetRole.trim() : '';
      const roundType = typeof body.roundType === 'string' ? body.roundType.trim() : '';
      const candidateAnswer = typeof body.candidateAnswer === 'string' ? body.candidateAnswer.trim() : '';
      const studentSkills = sanitizeStringArray(body.studentSkills, 20, 60);
      const historyRaw = Array.isArray(body.history) ? body.history.slice(-16) : [];

      if (targetRole.length < 2 || targetRole.length > 120) {
        return res.status(400).json({ error: 'Target role is required.' });
      }
      if (roundType.length < 2 || roundType.length > 64) {
        return res.status(400).json({ error: 'Interview round type is required.' });
      }
      if (candidateAnswer.length > 4000) {
        return res.status(400).json({ error: 'Answer exceeds maximum 4,000 characters.' });
      }

      const historyText = historyRaw
        .filter(
          (m: unknown): m is { role: string; text: string } =>
            typeof m === 'object' && m !== null && typeof (m as { text?: unknown }).text === 'string',
        )
        .map((m: { role: string; text: string }) => `${m.role === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${m.text.slice(0, 1200)}`)
        .join('\n');

      const ai = getGeminiClient();
      const isOpening = historyRaw.length === 0 && candidateAnswer.length === 0;
      const prompt = isOpening
        ? `Start a campus placement mock interview for the role "${targetRole}" (${roundType}). Candidate listed skills: ${studentSkills.join(', ') || 'General CS Core'}. Greet briefly in one sentence and ask your first focused interview question. Leave answerFeedback empty and set ratings to 0.`
        : `Role: ${targetRole} | Round: ${roundType}\n\nConversation so far:\n${historyText}\n\nLatest Candidate Answer:\n${candidateAnswer}\n\nEvaluate the candidate's latest answer for technical depth (0-10) and clarity (0-10), give concise constructive feedback (2-3 sentences), and ask the next logical follow-up or new question.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a senior campus placement technical interviewer. Ask one clear, rigorous question at a time tailored to university engineering graduates. Keep feedback objective, specific, and concise.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nextQuestion: { type: Type.STRING },
              answerFeedback: { type: Type.STRING },
              technicalDepthRating: { type: Type.INTEGER },
              clarityRating: { type: Type.INTEGER },
              followUpHint: { type: Type.STRING },
            },
            required: ['nextQuestion', 'answerFeedback', 'technicalDepthRating', 'clarityRating', 'followUpHint'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        nextQuestion: typeof parsed.nextQuestion === 'string' ? parsed.nextQuestion.trim().slice(0, 1200) : '',
        answerFeedback: typeof parsed.answerFeedback === 'string' ? parsed.answerFeedback.trim().slice(0, 900) : '',
        technicalDepthRating: clampScore(parsed.technicalDepthRating, 10),
        clarityRating: clampScore(parsed.clarityRating, 10),
        followUpHint: typeof parsed.followUpHint === 'string' ? parsed.followUpHint.trim().slice(0, 300) : '',
      });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 3. Gemini AI Mock Interview Final Evaluation
  // ---------------------------------------------------------------------------
  app.post('/api/ai/interview/evaluate', async (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const targetRole = typeof body.targetRole === 'string' ? body.targetRole.trim() : '';
      const roundType = typeof body.roundType === 'string' ? body.roundType.trim() : '';
      const transcriptRaw = Array.isArray(body.transcript) ? body.transcript.slice(0, 30) : [];

      if (targetRole.length < 2 || transcriptRaw.length < 2) {
        return res.status(400).json({ error: 'Complete at least one interview Q&A turn before grading.' });
      }

      const transcriptText = transcriptRaw
        .filter(
          (m: unknown): m is { role: string; text: string } =>
            typeof m === 'object' && m !== null && typeof (m as { text?: unknown }).text === 'string',
        )
        .map((m: { role: string; text: string }) => `${m.role === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${m.text.slice(0, 1200)}`)
        .join('\n');

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Evaluate this completed campus placement mock interview for "${targetRole}" (${roundType}):\n\n${transcriptText}`,
        config: {
          systemInstruction:
            'You are a placement panel hiring manager. Grade the full mock interview transcript strictly on technical depth, problem-solving clarity, and communication. Return realistic integer scores (0-100).',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallScore: { type: Type.INTEGER },
              technicalDepthScore: { type: Type.INTEGER },
              clarityScore: { type: Type.INTEGER },
              communicationFeedback: { type: Type.STRING },
              keyStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              focusAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'overallScore',
              'technicalDepthScore',
              'clarityScore',
              'communicationFeedback',
              'keyStrengths',
              'focusAreas',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        overallScore: clampScore(parsed.overallScore),
        technicalDepthScore: clampScore(parsed.technicalDepthScore),
        clarityScore: clampScore(parsed.clarityScore),
        communicationFeedback:
          typeof parsed.communicationFeedback === 'string'
            ? parsed.communicationFeedback.trim().slice(0, 1400)
            : '',
        keyStrengths: sanitizeStringArray(parsed.keyStrengths, 8, 220),
        focusAreas: sanitizeStringArray(parsed.focusAreas, 8, 220),
      });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 4. Gemini AI Skill-Gap Roadmap
  // ---------------------------------------------------------------------------
  app.post('/api/ai/skill-gap', async (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const targetRole = typeof body.targetRole === 'string' ? body.targetRole.trim() : '';
      const currentSkills = sanitizeStringArray(body.currentSkills, 20, 60);
      const requiredSkills = sanitizeStringArray(body.requiredSkills, 20, 60);
      const branch = typeof body.branch === 'string' ? body.branch.trim().slice(0, 20) : 'CSE';
      const cgpa = typeof body.cgpa === 'number' ? body.cgpa : 0;

      if (targetRole.length < 2) {
        return res.status(400).json({ error: 'Target role is required.' });
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Student Branch: ${branch}, CGPA: ${cgpa}\nCurrent Skills: ${currentSkills.join(', ') || 'None listed'}\nTarget Role: ${targetRole}\nRequired Industry/Drive Skills: ${requiredSkills.join(', ') || 'Standard engineering stack'}\nGenerate a focused 3-item skill-gap diagnostic and action plan.`,
        config: {
          systemInstruction:
            'You are an engineering placement advisor. Provide a concise, practical skill-gap diagnostic and 3 prioritized preparation tasks.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              gapSummary: { type: Type.STRING },
              priorityTopics: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    topic: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    practiceTask: { type: Type.STRING },
                  },
                  required: ['topic', 'reason', 'practiceTask'],
                },
              },
            },
            required: ['gapSummary', 'priorityTopics'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const topics = Array.isArray(parsed.priorityTopics)
        ? parsed.priorityTopics.slice(0, 5).map((t: Record<string, unknown>) => ({
            topic: typeof t?.topic === 'string' ? t.topic.trim().slice(0, 100) : '',
            reason: typeof t?.reason === 'string' ? t.reason.trim().slice(0, 240) : '',
            practiceTask: typeof t?.practiceTask === 'string' ? t.practiceTask.trim().slice(0, 240) : '',
          }))
        : [];

      return res.json({
        gapSummary: typeof parsed.gapSummary === 'string' ? parsed.gapSummary.trim().slice(0, 800) : '',
        priorityTopics: topics,
      });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // Vite / Static Frontend Serving
  // ---------------------------------------------------------------------------
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'Not found' });
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Placement Bridge server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
