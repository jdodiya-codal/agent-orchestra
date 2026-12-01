import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractJSON, validateStructuredOutput } from '../src/utils/schema-validator.js';

describe('Structured Model Output & JSON Validation', () => {
  it('should extract JSON from markdown code blocks and raw text', () => {
    const markdown = 'Here is the response:\n```json\n{"name": "test", "items": [1, 2]}\n```\nHope that helps!';
    const extracted = extractJSON(markdown);
    assert.equal(extracted, '{"name": "test", "items": [1, 2]}');

    const bare = '{"status": "ok"}';
    assert.equal(extractJSON(bare), '{"status": "ok"}');
  });

  it('should validate structured output and detect missing required fields', () => {
    const schema = {
      title: { type: 'string', required: true, default: 'Untitled' },
      count: { type: 'number', required: true, default: 0 },
      tags: { type: 'array', required: false, default: [] },
    };

    // Missing required field "count"
    const result = validateStructuredOutput('{"title": "My Plan"}', schema);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('Missing required field: "count"')));
    assert.equal(result.data.title, 'My Plan');
    assert.equal(result.data.count, 0); // fallback default
    assert.deepEqual(result.data.tags, []);
  });

  it('should detect wrong types and supply schema defaults', () => {
    const schema = {
      tags: { type: 'array', default: [] },
      active: { type: 'boolean', default: false },
    };

    // "tags" passed as a string instead of an array
    const result = validateStructuredOutput('{"tags": "not-an-array", "active": true}', schema);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('expected array')));
    assert.deepEqual(result.data.tags, []);
    assert.equal(result.data.active, true);
  });

  it('should gracefully handle malformed JSON syntax without throwing', () => {
    const schema = {
      intent: { type: 'string', default: 'QUERY' },
    };

    const result = validateStructuredOutput('{"intent": "QUERY", malformed syntax here', schema);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('Malformed JSON')));
    assert.equal(result.data.intent, 'QUERY');
  });
});
