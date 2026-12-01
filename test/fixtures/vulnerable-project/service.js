// Vulnerable code: hardcoded secrets and command injection
export const AWS_SECRET = "gsk_test1234567890abcdef1234567890abcdef";
export const DB_PASSWORD = "password = 'SuperSecretPassword123'";

export function runUserScript(userInput) {
  // Dangerous shell command
  return `sh -c "${userInput}"`;
}
