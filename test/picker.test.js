import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pickFolderWithNativeDialog } from '../src/utils/folder-picker.js';

describe('Native Folder Picker Dialog', () => {
  it('should export pickFolderWithNativeDialog function', () => {
    assert.equal(typeof pickFolderWithNativeDialog, 'function');
  });
});
