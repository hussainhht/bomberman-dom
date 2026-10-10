# Rel3c state, capture, and replay boundary

**Decision status:** Basic replay scope and state boundary are Approved; capture budget/schema and framework integration details remain Open.
**Implementation status:** Not started; offline/browser/performance checks pending.
**Owner:** Bader. **Reviewers:** Qasim and Hussain.

Start with [INTERFACES.md](INTERFACES.md). [POST_MATCH.md](../product/POST_MATCH.md)
owns replay access/results lifetime; [MATCH_SYNC.md](MATCH_SYNC.md#replay-and-publication-limits)
owns missing-history handling and publication completeness.

Contents:

- [8. Rel3c application and replay boundary](#8-rel3c-application-and-replay-boundary)

## 8. Rel3c application and replay boundary

Hussain's network adapter parses/validates messages and supplies plain data to
Bader's shared client state/actions. Rel3c actions synchronously apply normalized
inputs; sockets, native events, responses, Promises, and DOM nodes stay outside
recorded state. Screen modules use the coordinated application lifecycle.
Use stable keys and property bindings for map/entities and public Rel3c APIs;
inspect the chosen version's guide/exports before naming or implementing APIs.

Bader's confirmed basic replay captures initial match data plus authoritative
updates and the final state with their match times/order. Keep chat, local screen
controls, socket effects, and connection errors outside the match recording.
Record protocol/rules versions, the pinned framework version, and capture status
(`complete` or `incomplete`, with a reason). A complete capture needs the start,
contiguous update order, final result, and no recording-limit loss; also verify
the [transition-publication condition](MATCH_SYNC.md#network-publication-recommendation).

Playback uses a separate app/view without network effects, reusing arena display.
Apply records in bounded steps paced by `matchTimeMs`, retaining `seq` order when
times are equal. Put Play/Pause, Restart, and Back to results controls outside
the replay app's suppressed handlers. Check recording limits explicitly; the
default rolling history can evict the beginning. Preserve only the latest
completed match in the current browser session. Storage/sharing, seeking, speed
controls, replay libraries, and chat playback are outside initial scope.
