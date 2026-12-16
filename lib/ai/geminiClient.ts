/**
 * Gemini Client API Key Provider
 * Reads strictly from server environment variables (never hardcoded).
 */

export function getGeminiApiKey(): string {
  const envKey =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY;

  if (envKey && envKey.trim().length > 10) {
    return envKey.trim();
  }

  return '';
}
