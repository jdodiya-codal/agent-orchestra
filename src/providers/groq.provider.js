import Groq from 'groq-sdk';
import { AIProvider } from './ai-provider.js';

/**
 * Groq implementation of AIProvider.
 * Communicates with the Groq API via groq-sdk.
 */
export class GroqProvider extends AIProvider {
  /**
   * @param {Object} options
   * @param {string} options.apiKey
   * @param {string} [options.model]
   * @param {number} [options.temperature]
   * @param {number} [options.maxTokens]
   */
  constructor({ apiKey, model = 'openai/gpt-oss-120b', temperature = 0.2, maxTokens = 4096 }) {
    super('groq');
    if (!apiKey) {
      throw new Error('GroqProvider requires an API key.');
    }
    this.client = new Groq({ apiKey });
    this.model = model;
    this.defaultTemperature = temperature;
    this.defaultMaxTokens = maxTokens;
  }

  /**
   * Discovers the best available text/chat model on the user's Groq account.
   * @private
   */
  async _discoverFallbackModel() {
    try {
      const modelsList = await this.client.models.list();
      const ids = modelsList.data.map((m) => m.id);

      const preferences = [
        'qwen/qwen3.8-27b',
        'openai/gpt-oss-120b',
        'openai/gpt-oss-20b',
        'llama-3.3-70b-versatile',
        'llama-3.1-70b-versatile',
        'llama-3.1-8b-instant',
        'mixtral-8x7b-32768',
      ];

      for (const pref of preferences) {
        if (ids.includes(pref)) {
          return pref;
        }
      }

      const candidates = ids.filter(
        (id) => !id.includes('whisper') && !id.includes('guard') && !id.includes('prompt')
      );

      return candidates[0] || null;
    } catch {
      return null;
    }
  }

  /**
   * Translates unified tool definitions into Groq/OpenAI function format.
   * @private
   */
  _formatTools(tools) {
    if (!tools || !Array.isArray(tools) || tools.length === 0) {
      return undefined;
    }
    return tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    }));
  }

  /**
   * Translates standardized messages into Groq format.
   * @private
   */
  _formatMessages(messages) {
    return messages.map((msg) => {
      const formatted = { role: msg.role };

      if (msg.content !== undefined) {
        formatted.content = msg.content;
      }

      if (msg.toolCalls && msg.toolCalls.length > 0) {
        formatted.tool_calls = msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: {
            name: tc.name,
            arguments: typeof tc.arguments === 'string' ? tc.arguments : JSON.stringify(tc.arguments || {}),
          },
        }));
      }

      if (msg.tool_call_id) {
        formatted.tool_call_id = msg.tool_call_id;
      }

      if (msg.name) {
        formatted.name = msg.name;
      }

      return formatted;
    });
  }

  /**
   * @override
   */
  async generate(messages, options = {}) {
    const groqTools = this._formatTools(options.tools);
    const formattedMessages = this._formatMessages(messages);

    const payload = {
      model: options.model || this.model,
      messages: formattedMessages,
      temperature: options.temperature ?? this.defaultTemperature,
      max_tokens: options.maxTokens ?? this.defaultMaxTokens,
    };

    if (groqTools && groqTools.length > 0) {
      payload.tools = groqTools;
      payload.tool_choice = 'auto';
    }

    if (options.responseFormat) {
      payload.response_format = options.responseFormat;
    }

    let response;
    try {
      response = await this.client.chat.completions.create(payload);
    } catch (err) {
      const isModelNotFound =
        err.status === 404 ||
        err.message?.includes('model_not_found') ||
        err.message?.includes('does not exist');

      const isToolUseFailed =
        err.status === 400 &&
        (err.message?.includes('tool_use_failed') || err.message?.includes('which was not in request.tools'));

      const isRateLimited =
        err.status === 429 ||
        err.message?.includes('Rate limit reached') ||
        err.message?.includes('rate_limit_exceeded');

      if (isRateLimited) {
        const waitMatch = err.message?.match(/try again in ([\d.]+)s/i);
        const waitMs = waitMatch ? Math.ceil(parseFloat(waitMatch[1]) * 1000) + 1500 : 5000;
        console.warn(`⏳ Groq rate limit reached. Waiting ${Math.round(waitMs / 1000)}s before auto-retrying...`);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        return await this.generate(messages, options);
      }

      if (isModelNotFound) {
        const fallback = await this._discoverFallbackModel();
        if (fallback && fallback !== payload.model) {
          console.warn(`\n⚠️ Model "${payload.model}" is not available on your Groq key.`);
          console.warn(`🔄 Automatically switching to available model: "${fallback}"\n`);
          this.model = fallback;
          payload.model = fallback;
          response = await this.client.chat.completions.create(payload);
        } else {
          throw err;
        }
      } else if (isToolUseFailed) {
        console.warn('⚠️ Model attempted to call an unlisted tool. Retrying with strict tool constraint...');
        const strictMessages = [
          ...payload.messages,
          {
            role: 'system',
            content: 'CRITICAL: You attempted to call an unlisted tool. You must ONLY call tools from the provided tool definitions list.',
          },
        ];
        response = await this.client.chat.completions.create({
          ...payload,
          messages: strictMessages,
        });
      } else {
        throw err;
      }
    }

    const choice = response.choices?.[0];

    if (!choice) {
      throw new Error('Received empty response from Groq API');
    }

    const rawMessage = choice.message;
    const parsedToolCalls = [];

    if (rawMessage.tool_calls && Array.isArray(rawMessage.tool_calls)) {
      for (const call of rawMessage.tool_calls) {
        let parsedArgs = {};
        try {
          parsedArgs = call.function.arguments ? JSON.parse(call.function.arguments) : {};
        } catch {
          parsedArgs = { raw: call.function.arguments };
        }

        parsedToolCalls.push({
          id: call.id,
          name: call.function.name,
          arguments: parsedArgs,
        });
      }
    }

    return {
      content: rawMessage.content || null,
      toolCalls: parsedToolCalls,
      finishReason: choice.finish_reason || 'stop',
      raw: response,
    };
  }
}
