import { GoogleGenAI } from '@google/genai';

function geminiError(code, message, upstreamStatus, status = 502) {
  const error = new Error(message);
  error.name = 'GeminiRequestError';
  error.status = status;
  error.code = code;
  if (Number.isInteger(upstreamStatus)) error.upstreamStatus = upstreamStatus;
  return error;
}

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
          if (status === 429) {
            throw geminiError('gemini_quota', 'Gemini quota or rate limit reached. Check the project and model limits in Google AI Studio.', status, 503);
          }
          if ([401, 403].includes(status)) {
            throw geminiError('gemini_access', 'Gemini access was denied. Check the server API key and its project permissions in Google AI Studio.', status);
          }
          if (status === 404) {
            throw geminiError('gemini_model', 'Gemini could not find the configured model. Check GEMINI_MODEL on the server.', status);
          }
          if (status === 400) {
            throw geminiError('gemini_request', 'Gemini rejected the request. Check that the configured model supports tool calling.', status);
          }
          if (error.name === 'TimeoutError' || error.name === 'AbortError') {
            throw geminiError('gemini_timeout', 'Gemini timed out. Try again.', status, 504);
          }
          if ([500, 502, 503, 504].includes(status)) {
            throw geminiError('gemini_unavailable', 'Gemini is temporarily unavailable. Try again later.', status, 503);
          }
          throw geminiError('gemini_failure', 'Gemini request failed. Check the AI administrator server log for the request ID.', status);
        }
      }
      const parts = response.candidates?.[0]?.content?.parts;
      if (!parts?.length) {
        throw geminiError('gemini_empty', 'Gemini did not return a response. Try a shorter request or another supported model.');
      }
      return { parts, tokens: response.usageMetadata?.totalTokenCount ?? null };
    }
  };
}
