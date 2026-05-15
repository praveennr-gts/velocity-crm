/**
 * MockPublisher — no-op publisher used in two specific contexts:
 *
 *   1. Tests. Unit / integration tests that exercise the worker, queue,
 *      or routes shouldn't burn real OAuth credentials or pollute a
 *      real social-media account. The mock records every call and
 *      lets the test assert against it.
 *
 *   2. Dev without platform credentials. When `META_APP_ID` is unset,
 *      the registry substitutes this mock for the real publisher. A
 *      console warning fires on every publish so the operator can't
 *      ship to production by accident — production code paths check
 *      that the mock isn't the resolved publisher.
 *
 * Behaviour:
 *   - Always succeeds (unless `forceFailure` is set on the instance —
 *     useful for tests that exercise the retry path).
 *   - Returns deterministic ids derived from the idempotency key
 *     (mockPostId, mockPermalink) so test assertions don't have to
 *     match against changing values.
 *   - Records every call in a public `calls` array — tests inspect
 *     after the action under test.
 *
 * IMPORTANT — do not ship this as the real publisher in production.
 * The registry refuses to resolve to MockPublisher when
 * `NODE_ENV === 'production'`; the SocialPublisher worker also
 * double-checks via `publisher.name === 'mock'`.
 */

import type {
  PublishInput,
  PublishResult,
  SocialPublisher,
} from './SocialPublisher.js';
import { PublishFatalError, PublishRetryError } from './SocialPublisher.js';

/**
 * Each recorded call. Tests assert against `mockPublisher.calls`.
 */
export interface MockPublishCall {
  postId:         string;
  platform:       string;
  videoUrl:       string;
  idempotencyKey: string;
  account: {
    id:         string;
    platform:   string;
    label:      string;
    expiresAt:  Date | null;
  };
  at: Date;
}

/**
 * Failure modes the mock can simulate. Tests configure one of these
 * before triggering a publish to verify the worker handles each
 * branch correctly.
 */
export type MockFailureMode =
  | 'none'                  // always succeed (default)
  | 'retry-once'            // fail once with PublishRetryError, then succeed
  | 'retry-always'          // always throw PublishRetryError
  | 'fatal'                 // throw PublishFatalError immediately
  | 'fatal-reconnect';      // throw PublishFatalError with requiresReconnect=true

export class MockPublisher implements SocialPublisher {
  public readonly name = 'mock';
  public readonly calls: MockPublishCall[] = [];
  private retryFailuresRemaining = 0;

  constructor(public mode: MockFailureMode = 'none') {
    if (mode === 'retry-once') this.retryFailuresRemaining = 1;
  }

  /** Reset between test cases. */
  reset(mode: MockFailureMode = 'none'): void {
    this.calls.length = 0;
    this.mode = mode;
    this.retryFailuresRemaining = mode === 'retry-once' ? 1 : 0;
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    this.calls.push({
      postId:         input.post.id,
      platform:       input.account.platform,
      videoUrl:       input.videoUrl,
      idempotencyKey: input.idempotencyKey,
      account: {
        id:        input.account.id,
        platform:  input.account.platform,
        label:     input.account.accountLabel,
        expiresAt: input.account.tokenExpiresAt,
      },
      at: new Date(),
    });

    // Loud audit trail — every mock publish is visible in dev logs so
    // an operator running without Meta credentials notices nothing
    // actually posted to the real platform.
    // eslint-disable-next-line no-console
    console.warn(
      `[MockPublisher] simulated publish: post=${input.post.id} ` +
      `platform=${input.account.platform} account=${input.account.accountLabel} ` +
      `mode=${this.mode}`,
    );

    if (this.mode === 'retry-always' || (this.mode === 'retry-once' && this.retryFailuresRemaining > 0)) {
      this.retryFailuresRemaining--;
      throw new PublishRetryError('mock: simulated transient failure', 1000);
    }
    if (this.mode === 'fatal') {
      throw new PublishFatalError('mock: simulated fatal failure', { code: 'mock_fatal' });
    }
    if (this.mode === 'fatal-reconnect') {
      throw new PublishFatalError('mock: simulated auth failure', {
        code: 'mock_auth',
        requiresReconnect: true,
      });
    }

    // Success — deterministic identifiers derived from the
    // idempotency key so test assertions are stable.
    const fakeId = `mock_${input.idempotencyKey.replace(/[^a-zA-Z0-9]/g, '_')}`;
    return {
      externalPostId:    fakeId,
      externalPermalink: `https://mock.local/${input.account.platform}/${fakeId}`,
      raw: {
        mock: true,
        receivedAt: new Date().toISOString(),
        mode: this.mode,
      },
    };
  }
}

/** Singleton used by the registry when real credentials are absent.
 *  Tests should construct their own instance (`new MockPublisher(...)`)
 *  so they can configure failure modes without affecting the singleton. */
export const mockPublisher = new MockPublisher();
