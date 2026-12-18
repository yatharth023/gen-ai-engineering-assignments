import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT) || 3000,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
};

export function validateGeminiConfig() {
  const missing = [];

  if (!config.geminiApiKey) {
    missing.push('GEMINI_API_KEY');
  }

  if (!config.geminiModel) {
    missing.push('GEMINI_MODEL');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}. Copy .env.example to .env and configure them.`
    );
  }
}
