import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT) || 3000,
  googleApiKey:
    process.env.GOOGLE_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
};

/**
 * Validates required environment variables before initializing the Gemini client.
 */
export function validateEnvConfig() {
  const missing = [];

  if (!config.googleApiKey) {
    missing.push('GOOGLE_API_KEY (or GEMINI_API_KEY)');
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
