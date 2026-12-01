import { GroqProvider } from './groq.provider.js';

/**
 * Creates an instance of an AIProvider based on application configuration.
 *
 * @param {Object} config
 * @param {string} [config.provider] - 'groq' | 'openai' | 'anthropic' | 'ollama'
 * @param {Object} [config.groq]
 * @param {number} [config.temperature]
 * @param {number} [config.maxTokens]
 * @returns {AIProvider}
 */
export function createProvider(config) {
  const providerType = (config.provider || 'groq').toLowerCase();

  switch (providerType) {
    case 'groq':
      return new GroqProvider({
        apiKey: config.groq.apiKey,
        model: config.groq.model,
        temperature: config.temperature,
        maxTokens: config.maxTokens,
      });

    // Easily pluggable future providers:
    // case 'openai':
    //   return new OpenAIProvider(config.openai);
    // case 'anthropic':
    //   return new AnthropicProvider(config.anthropic);
    // case 'ollama':
    //   return new OllamaProvider(config.ollama);

    default:
      throw new Error(`Unsupported AI provider: "${providerType}". Supported: "groq".`);
  }
}
