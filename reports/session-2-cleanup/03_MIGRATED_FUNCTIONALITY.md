# 03 · Behaviour moved from the first server

**Seven Approved rules were followed only by the retired server. The live server follows
them now.** Each has a test that fails when the rule is taken out again (7 of 7 checked).

| Rule | Live server before | Now |
| --- | --- | --- |
| Someone who joins sees the room's kept chat | Only a returning player got it | The kept lines follow the accepted join |
| Leaving the results gives up the kept rematch place and name | The place stayed reserved for up to a minute | Freed at once |
| A kept name belongs to the player it is kept for | Another arrival could take it | Refused with `NICKNAME_TAKEN` |
| A rematch keeps the player's name | The name sent with the request was used | The name from the match is used. Someone who comes after the reservation, when another person has that name, can send a new one |
| A rematch that gets no free room code is refused | The player landed in some other public room | `CODE_ALLOCATION_FAILED`, and the results stay open |
| Binary frames are refused | Read as if they were text | `INVALID_MESSAGE` |
| Another protocol version is refused | Refused, but called a malformed message | `UNSUPPORTED_VERSION`, with advice to refresh |

These are the only intended changes a player or client can notice. With the join history
taken out, the order and content of everything the server sends in the differential
scenario is byte for byte what `beb2931` sends.

## Not moved, and written down as not implemented

The retired server also followed these. The live game never did, the browser client does not
need them, and adopting them would change live behaviour, so the documents now say plainly
that they are not implemented.

| Rule | Live behaviour |
| --- | --- |
| A repeated request ID returns the first answer | Only the pause controls do this. The client never sends a request twice |
| Request IDs must look like `req_12` | Not checked for join, chat, bomb and ability |
| A player must leave a room before joining another | Joining from a waiting room moves the player |
| A player ID is given at connection | It is given with the first seat |
| Chat history arrives as one `chat:history` message | The kept lines arrive one by one |

One contradiction needs the owner's decision: the Approved rule says a lost connection
forfeits the match, while the game keeps the seat and lets a bot play until the person returns.
That is how it worked before this branch too.

## Retired on purpose

The rooms expiring 60 s after a match (changed on 2026-12-24), the supplied-time countdown
passes, `room:create`, `room:join`, `room:play-again`, `player:joined`, `player:connected`
and `room:expired`. Current requests replace them; see
[MESSAGES.md](../../docs/technical/MESSAGES.md#implemented-lobby-entry-paths).
