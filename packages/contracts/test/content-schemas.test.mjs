import assert from 'node:assert/strict';
import test from 'node:test';
import { frontMatterSchema } from '../src/runtime/content-schemas.ts';

const approved = { id: 'recognise-1', title: 'Recognise', status: 'approved', provenance: 'reviewed-source', reviewer: 'editor', clinical_review: 'reviewer', release_eligible: true };

test('content validation preserves approved metadata and strips unknown fields', () => {
  assert.deepEqual(frontMatterSchema.parse({ ...approved, unexpected: 'ignored' }), approved);
});

test('content validation rejects unknown status, missing provenance and coerced eligibility', () => {
  for (const change of [{ status: 'aproved' }, { provenance: '' }, { release_eligible: 'true' }, { id: '' }, { title: '' }, { clinical_review: undefined }]) {
    assert.equal(frontMatterSchema.safeParse({ ...approved, ...change }).success, false);
  }
});

test('draft and deferred remain valid metadata without becoming approved', () => {
  for (const status of ['draft', 'deferred']) {
    assert.equal(frontMatterSchema.parse({ ...approved, status, release_eligible: false }).status, status);
  }
});
