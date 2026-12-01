/**
 * Validates and extracts structured JSON outputs from model responses.
 * Detects missing or malformed fields and returns clean, validated data.
 */

/**
 * Extracts raw JSON substring from LLM output, stripping markdown code fences if present.
 *
 * @param {string} text
 * @returns {string}
 */
export function extractJSON(text) {
  if (!text || typeof text !== 'string') return '{}';

  // Check for fenced code block ```json ... ```
  const jsonBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (jsonBlockMatch) {
    return jsonBlockMatch[1].trim();
  }

  // Find opening and closing curly braces
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return text.substring(firstBrace, lastBrace + 1);
  }

  return text.trim();
}

/**
 * Validates an object against a simple field-specification schema.
 *
 * @param {string | Object} input - Raw LLM response string or already parsed object
 * @param {Object} schema - Field specification { fieldName: { type: 'string'|'array'|'object'|'number'|'boolean', required?: boolean, default?: any } }
 * @returns {{ valid: boolean, data: Object, errors: string[] }}
 */
export function validateStructuredOutput(input, schema = {}) {
  const errors = [];
  let parsed = {};

  if (typeof input === 'string') {
    try {
      const cleanJSON = extractJSON(input);
      parsed = JSON.parse(cleanJSON);
    } catch (err) {
      errors.push(`Malformed JSON: ${err.message}`);
      // Build safe fallback using schema defaults
      const fallback = {};
      for (const [key, spec] of Object.entries(schema)) {
        fallback[key] = spec.default !== undefined ? spec.default : null;
      }
      return { valid: false, data: fallback, errors };
    }
  } else if (typeof input === 'object' && input !== null) {
    parsed = input;
  } else {
    return { valid: false, data: {}, errors: ['Input must be a JSON string or object'] };
  }

  const result = {};

  for (const [key, spec] of Object.entries(schema)) {
    const value = parsed[key];

    // Check presence
    if (value === undefined || value === null) {
      if (spec.required) {
        errors.push(`Missing required field: "${key}"`);
      }
      result[key] = spec.default !== undefined ? spec.default : null;
      continue;
    }

    // Check type
    if (spec.type === 'array') {
      if (!Array.isArray(value)) {
        errors.push(`Field "${key}" expected array, received ${typeof value}`);
        result[key] = spec.default !== undefined ? spec.default : [];
      } else {
        result[key] = value;
      }
    } else if (spec.type === 'object') {
      if (typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`Field "${key}" expected object, received ${typeof value}`);
        result[key] = spec.default !== undefined ? spec.default : {};
      } else {
        result[key] = value;
      }
    } else if (spec.type) {
      if (typeof value !== spec.type) {
        errors.push(`Field "${key}" expected ${spec.type}, received ${typeof value}`);
        result[key] = spec.default !== undefined ? spec.default : null;
      } else {
        result[key] = value;
      }
    } else {
      result[key] = value;
    }
  }

  // Include any extra fields that were parsed
  for (const key of Object.keys(parsed)) {
    if (!(key in result)) {
      result[key] = parsed[key];
    }
  }

  return {
    valid: errors.length === 0,
    data: result,
    errors,
  };
}
