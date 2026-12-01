/**
 * Base abstract AIProvider class.
 * All concrete provider adapters (Groq, OpenAI, Claude, Ollama, etc.)
 * must inherit from this class and implement the `generate` method.
 */
export class AIProvider {
  /**
   * @param {string} providerName
   */
  constructor(providerName = 'base') {
    this.name = providerName;
  }

  /**
   * Generates a completion from the underlying model.
   *
   * @param {Array<{
   *   role: 'system' | 'user' | 'assistant' | 'tool',
   *   content?: string | null,
   *   tool_call_id?: string,
   *   name?: string
   * }>} messages - Standardized conversation history.
   *
   * @param {Object} [options]
   * @param {Array<{
   *   name: string,
   *   description: string,
   *   parameters: Record<string, any>
   * }>} [options.tools] - Standardized tool definitions (JSON Schema format).
   * @param {number} [options.temperature]
   * @param {number} [options.maxTokens]
   * @param {{ type: 'json_object' }} [options.responseFormat]
   *
   * @returns {Promise<{
   *   content: string | null,
   *   toolCalls: Array<{
   *     id: string,
   *     name: string,
   *     arguments: Record<string, any>
   *   }>,
   *   finishReason: string,
   *   raw?: any
   * }>} Standardized response object.
   */
  async generate(messages, options = {}) {
    throw new Error(`generate() is not implemented for ${this.name} provider`);
  }
}
