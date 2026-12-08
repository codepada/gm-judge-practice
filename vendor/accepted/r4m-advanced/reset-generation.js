export const STALE_RESET = 'R4M_ADVANCED_STALE_RESET_REAUTHORIZE';
const protectedPath = path => /^\/api\/(?:session\/assignment$|locks(?:\/|$)|drafts(?:\/|$)|submissions(?:\?|$)|inspections(?:\?|$)|r4m-advanced\/|teams\/[^/]+\/r4m-mission2-|competitions\/[^/]+\/r4m-advanced\/)/.test(path);
/** An authorization is immutable. A stale response blocks this instance until fresh authorization. */
export class R4MResetClient {
  identity = null;
  boundSessionId = null;
  blocked = false;
  serial = 0;
  async authorize(competitionId, sessionId, transport) {
    // A fresh login uses a fresh document, so old action continuations cannot inherit its authorization.
    if (this.boundSessionId && this.boundSessionId !== sessionId) { this.blocked = true; throw this.stale(); }
    const serial = ++this.serial;
    this.identity = null;
    this.blocked = true;
    const identity = await transport(`/api/competitions/${encodeURIComponent(competitionId)}/r4m-advanced/reset-generation`, { cache: 'no-store' });
    if (serial !== this.serial || identity?.competitionId !== competitionId || identity?.sessionId !== sessionId
      || typeof identity.generation !== 'string' || !identity.generation || typeof identity.enabled !== 'boolean') throw this.stale();
    this.boundSessionId = sessionId;
    this.identity = Object.freeze({ ...identity });
    this.blocked = false;
    return this.identity;
  }
  stale() {
    const error = new Error(STALE_RESET);
    error.status = 409;
    error.details = 'Competition was reset. Sign in again and reload. Previous device data is retained and will not be submitted automatically.';
    return error;
  }
  namespace() {
    if (!this.identity) throw this.stale();
    return `reset-session:v2:${encodeURIComponent(this.identity.sessionId)}:${encodeURIComponent(this.identity.generation)}`;
  }
  async request(path, options, transport) {
    if (!protectedPath(path)) return transport(path, options);
    const identity = this.identity, serial = this.serial;
    if (!identity || this.blocked) throw this.stale();
    const current = () => serial === this.serial && identity === this.identity && !this.blocked;
    try {
      const value = await transport(path, { ...options, headers: { ...options?.headers,
        'x-r4m-competition-id': identity.competitionId, 'x-r4m-reset-generation': identity.generation } });
      if (!current()) throw this.stale();
      // A delayed/lost response is never authoritative across a reset, even when it arrived with HTTP 200.
      const latest = await transport(`/api/competitions/${encodeURIComponent(identity.competitionId)}/r4m-advanced/reset-generation`, { cache: 'no-store' });
      if (!current() || latest?.generation !== identity.generation || latest?.sessionId !== identity.sessionId) throw this.stale();
      return value;
    } catch (error) {
      if (error.message === STALE_RESET) {
        if (serial === this.serial) this.blocked = true;
        throw this.stale();
      }
      throw error; // Lost responses retain the original operation key in the scoped journal.
    }
  }
}
