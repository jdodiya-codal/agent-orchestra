import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { classifyIntent, INTENT_TYPES } from '../src/core/intent-router.js';

describe('Intent Classifier & Heuristic Routing', () => {
  it('should categorize informational questions as QUERY on mock provider', async () => {
    const mockProvider = {
      async generate() {
        return {
          content: JSON.stringify({
            type: 'QUERY',
            reasoning: 'User is asking how authentication works without asking for changes.',
            suggestedScope: ['src/auth.js'],
          }),
        };
      },
    };

    const result = await classifyIntent({
      task: 'Explain how authentication works in this project',
      projectScan: { files: ['src/auth.js', 'package.json'] },
      provider: mockProvider,
    });

    assert.equal(result.type, INTENT_TYPES.QUERY);
  });

  it('should fallback to keyword heuristics if provider fails', async () => {
    const failingProvider = {
      async generate() {
        throw new Error('Network error');
      },
    };

    const queryResult = await classifyIntent({
      task: 'Where is the database configured?',
      projectScan: { files: ['src/db.js'] },
      provider: failingProvider,
    });
    assert.equal(queryResult.type, INTENT_TYPES.QUERY);

    const mutationResult = await classifyIntent({
      task: 'Fix the bug in src/db.js connection error handling',
      projectScan: { files: ['src/db.js'] },
      provider: failingProvider,
    });
    assert.equal(mutationResult.type, INTENT_TYPES.MUTATION);
  });
});
