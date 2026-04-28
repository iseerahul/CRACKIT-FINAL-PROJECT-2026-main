import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import OpenAI from 'openai';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // AI Clients (Lazy initialization)
  let genAI: GoogleGenAI | null = null;
  const getGemini = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    if (!genAI) genAI = new GoogleGenAI({ apiKey });
    return genAI;
  };

  // API Route for Skill Gap Analysis (OpenAI Fallback Only)
  app.post('/api/skill-gap', async (req, res) => {
    const { role, skills } = req.body;
    
    try {
      // Stage 2: Try OpenAI Fallback
      const openAiKey = process.env.OPENAI_API_KEY;
      if (openAiKey && !openAiKey.startsWith('TODO') && openAiKey.length > 20) {
        try {
          const client = new OpenAI({ apiKey: openAiKey });
          const completion = await client.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
              {
                role: "system",
                content: "You are an expert career coach and technical recruiter. Analyze the gap between a user's current skills and their target role. Return a JSON object with: match_score (number), matched_skills (string[]), missing_skills (string[]), and roadmap (array of objects with phase, focus string[], and duration)."
              },
              {
                role: "user",
                content: `Target Role: ${role}\nCurrent Skills: ${skills}`
              }
            ],
            response_format: { type: "json_object" }
          });

          const result = JSON.parse(completion.choices[0].message.content || '{}');
          return res.json({ ...result, _engine: 'openai' });
        } catch (openAiErr: any) {
          console.error('OpenAI fallback failed:', openAiErr.message || openAiErr);
          if (openAiErr.status === 401) {
            return res.status(401).json({ error: 'Invalid OpenAI API Key. Please verify your OPENAI_API_KEY in Settings > Secrets.' });
          }
          throw openAiErr;
        }
      }

      throw new Error('OpenAI API key missing or invalid. Please check OPENAI_API_KEY in Settings > Secrets.');

    } catch (err: any) {
      console.error('Skill Gap API Error:', err);
      res.status(err.status === 401 ? 401 : 500).json({ error: err.message || 'Failed to analyze skill gap via fallback' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
