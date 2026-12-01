import { GoogleGenAI } from '@google/genai';

export function createGeminiProvider({
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL,
  timeoutMs = 15_000,
  client
} = {}) {
  if (!model || (!client && !apiKey)) {
    throw new Error('Configure GEMINI_MODEL and GEMINI_API_KEY on the server.');
  }
  const sdk = client ?? new GoogleGenAI({ apiKey, httpOptions: { timeout: timeoutMs } });

  return {
    async generate({ messages, instructions, tools }) {
      const contents = messages.map(({ role, parts }) => ({
        role: role === 'assistant' ? 'model' : 'user', parts
      }));
      let response;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          response = await sdk.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction: instructions,
              tools: [{ functionDeclarations: tools }],
              maxOutputTokens: 4096,
              abortSignal: AbortSignal.timeout(timeoutMs)
            }
          });
          break;
        } catch (error) {
          const status = Number(error.status);
          if (attempt === 0 && [502, 503, 504].includes(status)) {
            await new Promise(resolve => setTimeout(resolve, 300));
            continue;
          }
          if (status === 429) throw new Error('Gemini rate limit reached. Try again later.');
          if ([401, 403].includes(status)) throw new Error('Gemini rejected the configured API key.');
          if (status === 404) throw new Error('The configured Gemini model is unavailable.');
          if (error.name === 'TimeoutError' || error.name === 'AbortError') {
            throw new Error('Gemini timed out. Try again.');
          }
          throw new Error('Gemini could not complete the request.');
        }
      }
      const parts = response.candidates?.[0]?.content?.parts;
      if (!parts?.length) throw new Error('Gemini returned no usable response.');
      return { parts, tokens: response.usageMetadata?.totalTokenCount ?? null };
    }
  };
}
