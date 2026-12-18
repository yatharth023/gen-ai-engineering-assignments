import { GoogleGenAI } from '@google/genai';
import { config, validateGeminiConfig } from './config.js';
import { buildSupportPrompt } from './promptBuilder.js';

let geminiClient = null;

export function getGeminiClient() {
  if (!geminiClient) {
    validateGeminiConfig();
    geminiClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return geminiClient;
}

export async function generateSupportReply({ customerName, complaint, tone }) {
  const ai = getGeminiClient();
  const prompt = buildSupportPrompt({ customerName, complaint, tone });

  const result = await ai.models.generateContent({
    model: config.geminiModel,
    contents: prompt,
  });

  const text = typeof result?.text === 'string' ? result.text.trim() : '';

  if (!text) {
    throw new Error('Empty response received from Gemini.');
  }

  return text;
}
