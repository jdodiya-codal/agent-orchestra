import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AIProvider } from '../src/providers/ai-provider.js';
import { GroqProvider } from '../src/providers/groq.provider.js';
import { createProvider } from '../src/providers/index.js';

describe('AI Provider Abstraction', () => {
  it('base AIProvider should throw if generate() is not implemented', async () => {
    const provider = new AIProvider('test');
    await assert.rejects(async () => {
      await provider.generate([]);
    }, /not implemented/);
  });

  it('createProvider should initialize GroqProvider with config', () => {
    const provider = createProvider({
      provider: 'groq',
      groq: {
        apiKey: 'gsk_dummy_test_key_12345678901234567890',
        model: 'llama-3.3-70b-versatile',
      },
      temperature: 0.2,
      maxTokens: 2048,
    });

    assert.ok(provider instanceof GroqProvider);
    assert.equal(provider.name, 'groq');
    assert.equal(provider.model, 'llama-3.3-70b-versatile');
  });

  it('createProvider should throw on unknown provider type', () => {
    assert.throws(() => {
      createProvider({ provider: 'unsupported_ai' });
    }, /Unsupported AI provider/);
  });
});
