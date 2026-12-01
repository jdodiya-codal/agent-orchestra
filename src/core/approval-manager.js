import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

/**
 * Validates approval input: ONLY an exact "yes" (case-insensitive) proceeds.
 * "no", empty string, or any other response is rejected.
 *
 * @param {string} answer
 * @returns {boolean}
 */
export function isApprovedAnswer(answer) {
  if (!answer || typeof answer !== 'string') return false;
  const trimmed = answer.trim().toLowerCase();
  return trimmed === 'yes';
}

/**
 * Manages user approvals for implementation plans and critical operations.
 */
export class ApprovalManager {
  /**
   * @param {Object} [options]
   * @param {boolean} [options.autoApprove=false] - For non-interactive or CI execution
   * @param {Function} [options.prompter=null] - Custom async prompt function (question) => Promise<string>
   */
  constructor(options = {}) {
    this.autoApprove = Boolean(options.autoApprove);
    this.prompter = options.prompter || null;
  }

  /**
   * Presents an implementation plan and asks for user confirmation.
   * Only an exact "yes" proceeds.
   *
   * @param {string} planText
   * @returns {Promise<boolean>}
   */
  async requestPlanApproval(planText) {
    console.log('\n' + '='.repeat(60));
    console.log('📋 PROPOSED IMPLEMENTATION PLAN');
    console.log('='.repeat(60));
    console.log(planText);
    console.log('='.repeat(60) + '\n');

    if (this.autoApprove) {
      console.log('⚡ Auto-approve flag detected. Proceeding with implementation...\n');
      return true;
    }

    let answer = '';

    if (this.prompter) {
      answer = await this.prompter('👉 Type "yes" to approve this plan and proceed with changes: ');
    } else {
      const rl = readline.createInterface({ input, output });
      try {
        answer = await rl.question('👉 Type "yes" to approve this plan and proceed with changes: ');
      } finally {
        rl.close();
      }
    }

    const approved = isApprovedAnswer(answer);

    if (approved) {
      console.log('✅ Plan approved by user. Starting implementation...\n');
    } else {
      console.log(`❌ Plan not approved (received "${answer.trim() || '<empty>'}"). No files were modified.\n`);
    }

    return approved;
  }

  /**
   * Requests a simple confirmation prompt. Only exact "yes" proceeds.
   *
   * @param {string} promptMessage
   * @returns {Promise<boolean>}
   */
  async confirm(promptMessage) {
    if (this.autoApprove) return true;

    let answer = '';
    if (this.prompter) {
      answer = await this.prompter(`${promptMessage} [type "yes" to confirm]: `);
    } else {
      const rl = readline.createInterface({ input, output });
      try {
        answer = await rl.question(`${promptMessage} [type "yes" to confirm]: `);
      } finally {
        rl.close();
      }
    }

    return isApprovedAnswer(answer);
  }
}
