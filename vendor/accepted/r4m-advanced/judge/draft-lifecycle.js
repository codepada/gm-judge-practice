// Compare scoring inputs, never client-calculated totals. Key order and the
// existing null/omitted time, weight and signature defaults are insignificant.
export function r4mDraftContent(payload) {
  const raw = structuredClone(payload?.rawInput || {});
  raw.missions ||= {};
  raw.penalties = { platformExtensionCount: 0, unauthorizedRobotHandlingViolations: 0, fieldDamageCount: 0,
    accessRestriction: false, interference: false, propertyViolation: false, ...raw.penalties };
  raw.completionTimeSeconds ??= 0;
  raw.totalRobotWeight ??= 0;
  raw.studentSignature ??= null;
  const canonical = value => Array.isArray(value) ? value.map(canonical)
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => [key, canonical(value[key])]))
      : value;
  return JSON.stringify(canonical({ rawInput: raw, correctionReason: (payload?.correctionReason || '').trim(),
    correctionBaseSubmissionId: payload?.correctionBaseSubmissionId || null,
    ...(payload?.correctionReview ? { correctionReview: payload.correctionReview } : {}) }));
}

export class R4MDraftLifecycle {
  constructor(scope) {
    this.scope = { ...scope };
    this.revision = 0;
    this.verified = false;
    this.serverContent = null;
    this.conflict = false;
  }

  observe(draft) {
    if (draft && (!Object.entries(this.scope).every(([key, value]) => draft[key] === value)
      || !Number.isSafeInteger(draft.revision) || draft.revision < 1 || !draft.payload?.rawInput)) {
      throw new Error('DRAFT_SCOPE_INVALID');
    }
    const revision = draft?.revision || 0;
    if (revision < this.revision) throw new Error('DRAFT_REVISION_REGRESSED');
    const content = draft ? r4mDraftContent(draft.payload) : null;
    if (this.verified && revision === this.revision && content !== this.serverContent) throw new Error('DRAFT_REVISION_INCONSISTENT');
    this.revision = revision;
    this.serverContent = content;
    this.verified = true;
  }

  restore(local) {
    if (!local) return 'server';
    if (Number.isSafeInteger(local.verifiedServerRevision) && local.verifiedServerRevision > this.revision) {
      throw new Error('DRAFT_REVISION_REGRESSED');
    }
    const content = r4mDraftContent({ ...local.payload, correctionReason: local.correctionReason,
      correctionBaseSubmissionId: local.correctionBaseSubmissionId });
    if (content === this.serverContent) return 'synced';
    if (local.serverConflict || (local.serverSyncError?.includes('DRAFT_REVISION_CONFLICT')
      && local.serverBaseContent === undefined)) { this.conflict = true; return 'conflict'; }
    if (local.serverSyncStatus === 'synced') return 'server';
    // A verified matching base permits unsent local edits. A legacy stale
    // record without its base snapshot is ambiguous and must remain blocked.
    if ((local.serverRevision === this.revision && (local.serverBaseContent === undefined || local.serverBaseContent === this.serverContent))
      || (local.serverBaseContent !== undefined && local.serverBaseContent === this.serverContent)) return 'local';
    this.conflict = true;
    return 'conflict';
  }

  canWrite(previousContent, candidate) {
    if (candidate === this.serverContent) { this.conflict = false; return false; }
    if (this.conflict || previousContent !== this.serverContent) {
      this.conflict = true;
      throw new Error('DRAFT_CONTENT_CONFLICT: local and server drafts differ; both preserved');
    }
    return true;
  }
}
