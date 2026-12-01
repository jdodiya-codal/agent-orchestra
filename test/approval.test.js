import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isApprovedAnswer, ApprovalManager } from '../src/core/approval-manager.js';

describe('Human Approval Flow & Logic', () => {
  it('should only accept exact "yes" and reject "no", empty or other answers', () => {
    // Exact "yes" variations
    assert.equal(isApprovedAnswer('yes'), true);
    assert.equal(isApprovedAnswer('YES'), true);
    assert.equal(isApprovedAnswer('  yes  '), true);

    // Negative, empty, or partial answers must be strictly rejected
    assert.equal(isApprovedAnswer('no'), false);
    assert.equal(isApprovedAnswer('NO'), false);
    assert.equal(isApprovedAnswer(''), false);
    assert.equal(isApprovedAnswer('   '), false);
    assert.equal(isApprovedAnswer('y'), false); // Only exact "yes" proceeds
    assert.equal(isApprovedAnswer('maybe'), false);
    assert.equal(isApprovedAnswer(null), false);
    assert.equal(isApprovedAnswer(undefined), false);
  });

  it('ApprovalManager should proceed when user answers "yes"', async () => {
    const manager = new ApprovalManager({
      prompter: async () => 'yes',
    });
    const approved = await manager.requestPlanApproval('Step 1: Edit file');
    assert.equal(approved, true);
  });

  it('ApprovalManager should reject when user answers "no"', async () => {
    const manager = new ApprovalManager({
      prompter: async () => 'no',
    });
    const approved = await manager.requestPlanApproval('Step 1: Edit file');
    assert.equal(approved, false);
  });

  it('ApprovalManager should reject when user provides an empty answer', async () => {
    const manager = new ApprovalManager({
      prompter: async () => '',
    });
    const approved = await manager.requestPlanApproval('Step 1: Edit file');
    assert.equal(approved, false);
  });

  it('ApprovalManager should proceed automatically when autoApprove is true', async () => {
    const manager = new ApprovalManager({ autoApprove: true });
    const approved = await manager.requestPlanApproval('Step 1: Edit file');
    assert.equal(approved, true);
  });
});
