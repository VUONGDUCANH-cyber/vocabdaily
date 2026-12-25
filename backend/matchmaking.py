"""Thread-safe in-memory Matchmaking Queue, Ready Check (15s), Live PvP & Stealth Bot engine.

Designed for single-process ThreadingHTTPServer deployments (Render / local) with zero
external dependencies. Prioritizes real human-vs-human pairing for up to 60 seconds
(progressively widening rank tolerance), then falls back seamlessly to a tier-matched
Stealth Bot whose Ready Check timing and live reading progress mimic a real player.
"""
from __future__ import annotations

import random
import secrets
import threading
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

QUEUE_BOT_FALLBACK_SEC = 60.0
READY_CHECK_TIMEOUT_SEC = 15.0
MATCH_LIMIT_SEC = 1200

# Realistic Vietnamese IELTS learner handles — never contain "bot" or "ghost"
STEALTH_BOT_NAMES = (
    "minhanh_04",
    "huy.ielts7",
    "khanhlinh_hn",
    "tuananh99",
    "ngocmai.rd",
    "duykhanh_sg",
    "phuongthao.le",
    "quangminh02",
    "thanhha_ielts",
    "hoangnam.v",
    "baotram_05",
    "giabao_study",
    "linhchi.eng",
    "ducmanh_01",
    "thaovy.read",
    "anhkhoa_hn",
    "myduyen_03",
    "tiendat.ielts",
    "khanhvy_98",
    "nhatminh_dn",
    "hongnhung_04",
    "trungkiendev",
    "dieulinh.vn",
    "vietanh_00",
)

# Per-tier realistic IELTS score windows (out of 13 questions) and reading durations (sec).
# Lower tiers (1-3) give players a ~75-80% win curve; mid tiers (4-5) ~60%; high tiers (6-8) ~50%.
BOT_TIER_PROFILES: dict[int, dict[str, Any]] = {
    1: {"soft_prob": 0.78, "soft_range": (5, 7), "hard_range": (8, 10), "dur_range": (720, 1110)},
    2: {"soft_prob": 0.76, "soft_range": (6, 8), "hard_range": (9, 10), "dur_range": (690, 1080)},
    3: {"soft_prob": 0.72, "soft_range": (7, 9), "hard_range": (10, 11), "dur_range": (660, 1050)},
    4: {"soft_prob": 0.62, "soft_range": (8, 10), "hard_range": (10, 12), "dur_range": (630, 1020)},
    5: {"soft_prob": 0.58, "soft_range": (9, 10), "hard_range": (11, 12), "dur_range": (600, 990)},
    6: {"soft_prob": 0.50, "soft_range": (9, 11), "hard_range": (11, 12), "dur_range": (560, 960)},
    7: {"soft_prob": 0.50, "soft_range": (10, 11), "hard_range": (12, 13), "dur_range": (520, 920)},
    8: {"soft_prob": 0.48, "soft_range": (10, 12), "hard_range": (12, 13), "dur_range": (480, 880)},
}


def generate_stealth_bot(player_tier: int, total_questions: int = 13, rng: Optional[random.Random] = None) -> dict[str, Any]:
    """Create a realistic tier-matched Stealth Bot profile without any bot/ghost markers."""
    r = rng or random
    tier = max(1, min(8, int(player_tier or 1)))
    prof = BOT_TIER_PROFILES.get(tier, BOT_TIER_PROFILES[1])
    is_soft = r.random() < prof["soft_prob"]
    lo, hi = prof["soft_range"] if is_soft else prof["hard_range"]
    correct = max(1, min(total_questions, int(r.randint(lo, hi))))
    dur_lo, dur_hi = prof["dur_range"]
    duration_sec = max(300, min(MATCH_LIMIT_SEC - 15, int(r.randint(dur_lo, dur_hi))))
    ready_delay = round(r.uniform(2.0, 5.8), 2)
    return {
        "name": r.choice(STEALTH_BOT_NAMES),
        "tier": tier,
        "correctCount": correct,
        "durationSec": duration_sec,
        "readyDelaySec": ready_delay,
        "mode": "soft" if is_soft else "hard",
    }


@dataclass
class QueueEntry:
    ticket_id: str
    actor_key: str
    user_id: Optional[int]
    guest_key: str
    display_name: str
    tier: int
    rp: int
    mode: str
    joined_at: float
    last_seen: float
    state: str = "queued"  # queued | ready_check | active | cancelled
    room_id: Optional[str] = None
    priority_boost: bool = False


@dataclass
class ReadyRoom:
    room_id: str
    is_bot: bool
    created_at: float
    expires_at: float
    exam_id: str
    exam_tier: int
    players: dict[str, dict[str, Any]] = field(default_factory=dict)
    bot_profile: Optional[dict[str, Any]] = None
    bot_ready_at: float = 0.0
    status: str = "ready_check"  # ready_check | launched | cancelled
    launched_matches: dict[str, dict[str, Any]] = field(default_factory=dict)


@dataclass
class LivePvpRoom:
    room_id: str
    exam_id: str
    exam_tier: int
    total_questions: int
    started_at: float
    is_bot: bool
    bot_profile: Optional[dict[str, Any]] = None
    players: dict[str, dict[str, Any]] = field(default_factory=dict)
    finalized: bool = False


class MatchmakingManager:
    """Thread-safe queue + Ready Check + live PvP progress coordinator."""

    def __init__(
        self,
        *,
        bot_fallback_sec: float = QUEUE_BOT_FALLBACK_SEC,
        ready_timeout_sec: float = READY_CHECK_TIMEOUT_SEC,
        clock: Callable[[], float] = time.time,
    ) -> None:
        self._lock = threading.RLock()
        self._bot_fallback_sec = float(bot_fallback_sec)
        self._ready_timeout_sec = float(ready_timeout_sec)
        self._clock = clock
        self._queue: dict[str, QueueEntry] = {}  # actor_key -> QueueEntry
        self._ready_rooms: dict[str, ReadyRoom] = {}
        self._live_rooms: dict[str, LivePvpRoom] = {}
        self._match_to_room: dict[int, str] = {}

    def _now(self) -> float:
        return float(self._clock())

    def _allowed_tier_diff(self, wait_sec: float) -> int:
        if wait_sec < 15.0:
            return 0
        if wait_sec < 35.0:
            return 1
        return 2

    def _cleanup_stale_locked(self, now: float) -> None:
        # Remove disconnected queue entries (no poll for > 25s)
        stale_actors = [
            k for k, e in self._queue.items()
            if e.state == "queued" and (now - e.last_seen) > 25.0
        ]
        for k in stale_actors:
            self._queue.pop(k, None)

        # Expire timed-out ready check rooms
        for room_id, room in list(self._ready_rooms.items()):
            if room.status == "ready_check" and now >= room.expires_at:
                room.status = "cancelled"
                for akey, pinfo in room.players.items():
                    entry = self._queue.get(akey)
                    if not entry or entry.room_id != room_id:
                        continue
                    if pinfo.get("ready") is True:
                        # Ready player returns to front of queue cleanly
                        entry.state = "queued"
                        entry.room_id = None
                        entry.priority_boost = True
                        entry.last_seen = now
                    else:
                        self._queue.pop(akey, None)
            elif room.status != "ready_check" and (now - room.created_at) > 120.0:
                self._ready_rooms.pop(room_id, None)

        # Clean up very old live rooms (> 2 hours)
        for rid, lroom in list(self._live_rooms.items()):
            if (now - lroom.started_at) > 7200.0:
                for p in lroom.players.values():
                    mid = p.get("matchId")
                    if mid:
                        self._match_to_room.pop(int(mid), None)
                self._live_rooms.pop(rid, None)

    def join_queue(
        self,
        *,
        actor_key: str,
        user_id: Optional[int],
        guest_key: str,
        display_name: str,
        tier: int,
        rp: int,
        mode: str = "ranked",
    ) -> dict[str, Any]:
        now = self._now()
        with self._lock:
            self._cleanup_stale_locked(now)
            existing = self._queue.get(actor_key)
            if existing and existing.state in ("queued", "ready_check"):
                existing.last_seen = now
                return self._entry_status_locked(existing, now)

            entry = QueueEntry(
                ticket_id=secrets.token_hex(8),
                actor_key=actor_key,
                user_id=user_id,
                guest_key=guest_key,
                display_name=display_name or "Người chơi",
                tier=max(1, min(8, int(tier or 1))),
                rp=int(rp or 0),
                mode=mode,
                joined_at=now,
                last_seen=now,
                state="queued",
            )
            self._queue[actor_key] = entry
            return self._entry_status_locked(entry, now)

    def cancel_queue(self, actor_key: str) -> dict[str, Any]:
        now = self._now()
        with self._lock:
            entry = self._queue.pop(actor_key, None)
            if entry and entry.room_id and entry.room_id in self._ready_rooms:
                room = self._ready_rooms[entry.room_id]
                if room.status == "ready_check":
                    room.status = "cancelled"
                    for other_key in room.players:
                        if other_key != actor_key and other_key in self._queue:
                            oe = self._queue[other_key]
                            oe.state = "queued"
                            oe.room_id = None
                            oe.priority_boost = True
                            oe.last_seen = now
            return {"ok": True, "state": "idle"}

    def poll_status(
        self,
        actor_key: str,
        *,
        exam_picker: Callable[[int, Optional[int]], dict[str, Any]],
    ) -> dict[str, Any]:
        """Poll queue/ready-check state; pairs humans first, or Stealth Bot after 60s."""
        now = self._now()
        with self._lock:
            self._cleanup_stale_locked(now)
            entry = self._queue.get(actor_key)
            if not entry:
                return {"ok": True, "state": "idle"}
            entry.last_seen = now

            # Check if currently queued -> attempt human pairing first
            if entry.state == "queued":
                wait_sec = max(0.0, now - entry.joined_at)
                max_diff = self._allowed_tier_diff(wait_sec)
                best_other: Optional[QueueEntry] = None
                best_rank_gap = 999
                for other_key, other in self._queue.items():
                    if other_key == actor_key or other.state != "queued":
                        continue
                    if other.mode != entry.mode:
                        continue
                    gap = abs(other.tier - entry.tier)
                    other_diff = self._allowed_tier_diff(max(0.0, now - other.joined_at))
                    if gap <= max(max_diff, other_diff) and gap < best_rank_gap:
                        best_rank_gap = gap
                        best_other = other

                if best_other is not None:
                    avg_tier = max(1, min(8, round((entry.tier + best_other.tier) / 2)))
                    exam = exam_picker(avg_tier, entry.user_id)
                    room_id = f"rc_{secrets.token_hex(6)}"
                    room = ReadyRoom(
                        room_id=room_id,
                        is_bot=False,
                        created_at=now,
                        expires_at=now + self._ready_timeout_sec,
                        exam_id=str(exam["id"]),
                        exam_tier=int(exam.get("rankTier") or avg_tier),
                        players={
                            entry.actor_key: {
                                "actorKey": entry.actor_key,
                                "userId": entry.user_id,
                                "guestKey": entry.guest_key,
                                "displayName": entry.display_name,
                                "tier": entry.tier,
                                "ready": None,
                            },
                            best_other.actor_key: {
                                "actorKey": best_other.actor_key,
                                "userId": best_other.user_id,
                                "guestKey": best_other.guest_key,
                                "displayName": best_other.display_name,
                                "tier": best_other.tier,
                                "ready": None,
                            },
                        },
                    )
                    self._ready_rooms[room_id] = room
                    entry.state = "ready_check"
                    entry.room_id = room_id
                    best_other.state = "ready_check"
                    best_other.room_id = room_id
                elif wait_sec >= self._bot_fallback_sec:
                    # Fallback after 60s: pair with tier-matched Stealth Bot seamlessly
                    exam = exam_picker(entry.tier, entry.user_id)
                    total_q = int(exam.get("totalQuestions") or 13)
                    bot = generate_stealth_bot(entry.tier, total_questions=total_q)
                    room_id = f"rc_{secrets.token_hex(6)}"
                    room = ReadyRoom(
                        room_id=room_id,
                        is_bot=True,
                        created_at=now,
                        expires_at=now + self._ready_timeout_sec,
                        exam_id=str(exam["id"]),
                        exam_tier=int(exam.get("rankTier") or entry.tier),
                        bot_profile=bot,
                        bot_ready_at=now + float(bot["readyDelaySec"]),
                        players={
                            entry.actor_key: {
                                "actorKey": entry.actor_key,
                                "userId": entry.user_id,
                                "guestKey": entry.guest_key,
                                "displayName": entry.display_name,
                                "tier": entry.tier,
                                "ready": None,
                            }
                        },
                    )
                    self._ready_rooms[room_id] = room
                    entry.state = "ready_check"
                    entry.room_id = room_id

            return self._entry_status_locked(entry, now)

    def respond_ready(
        self,
        actor_key: str,
        *,
        room_id: str,
        accept: bool,
        launch_callback: Callable[[ReadyRoom], dict[str, dict[str, Any]]],
    ) -> dict[str, Any]:
        """Handle player clicking Ready or Decline during the 15s Ready Check."""
        now = self._now()
        with self._lock:
            self._cleanup_stale_locked(now)
            room = self._ready_rooms.get(room_id)
            entry = self._queue.get(actor_key)
            if not room or actor_key not in room.players:
                return {"ok": False, "error": "Phòng sẵn sàng đã hết hạn.", "state": "idle"}
            if room.status == "cancelled":
                return {"ok": True, "state": entry.state if entry else "idle"}

            if not accept:
                room.status = "cancelled"
                self._queue.pop(actor_key, None)
                for other_key in room.players:
                    if other_key != actor_key and other_key in self._queue:
                        oe = self._queue[other_key]
                        oe.state = "queued"
                        oe.room_id = None
                        oe.priority_boost = True
                        oe.last_seen = now
                return {"ok": True, "state": "idle", "declined": True}

            room.players[actor_key]["ready"] = True
            if entry:
                entry.last_seen = now

            return self._maybe_launch_locked(room, actor_key, now, launch_callback)

    def maybe_launch_on_poll(
        self,
        actor_key: str,
        *,
        launch_callback: Callable[[ReadyRoom], dict[str, dict[str, Any]]],
    ) -> Optional[dict[str, Any]]:
        """Check if a ReadyRoom (e.g. Stealth Bot just clicked Ready) is now ready to launch."""
        now = self._now()
        with self._lock:
            entry = self._queue.get(actor_key)
            if not entry or entry.state != "ready_check" or not entry.room_id:
                return None
            room = self._ready_rooms.get(entry.room_id)
            if not room:
                return None
            if room.status == "launched" and actor_key in room.launched_matches:
                payload = room.launched_matches[actor_key]
                self._queue.pop(actor_key, None)
                return {"ok": True, "state": "matched", "matchPayload": payload}
            if room.status == "ready_check":
                both_ready = self._is_room_all_ready_locked(room, now)
                if both_ready:
                    return self._maybe_launch_locked(room, actor_key, now, launch_callback)
            return None

    def _is_room_all_ready_locked(self, room: ReadyRoom, now: float) -> bool:
        humans_ready = all(p.get("ready") is True for p in room.players.values())
        if not humans_ready:
            return False
        if room.is_bot:
            return now >= room.bot_ready_at
        return len(room.players) >= 2

    def _maybe_launch_locked(
        self,
        room: ReadyRoom,
        actor_key: str,
        now: float,
        launch_callback: Callable[[ReadyRoom], dict[str, dict[str, Any]]],
    ) -> dict[str, Any]:
        if room.status == "launched" and actor_key in room.launched_matches:
            payload = room.launched_matches[actor_key]
            self._queue.pop(actor_key, None)
            return {"ok": True, "state": "matched", "matchPayload": payload}

        if self._is_room_all_ready_locked(room, now):
            launched_map = launch_callback(room)
            room.status = "launched"
            room.launched_matches = launched_map
            # Register live room for progress tracking
            lroom = LivePvpRoom(
                room_id=room.room_id,
                exam_id=room.exam_id,
                exam_tier=room.exam_tier,
                total_questions=int(next(iter(launched_map.values())).get("exam", {}).get("totalQuestions") or 13),
                started_at=now,
                is_bot=room.is_bot,
                bot_profile=room.bot_profile,
            )
            for akey, mp in launched_map.items():
                mid = int(mp["matchId"])
                pmeta = room.players[akey]
                lroom.players[akey] = {
                    "actorKey": akey,
                    "userId": pmeta["userId"],
                    "displayName": pmeta["displayName"],
                    "tier": pmeta["tier"],
                    "matchId": mid,
                    "answeredCount": 0,
                    "submitted": False,
                    "correctCount": 0,
                    "durationSec": 0,
                    "answers": {},
                    "tabSwitches": 0,
                    "graded": None,
                    "matchBand": 5.0,
                    "finalResult": None,
                    "lastSeen": now,
                }
                self._match_to_room[mid] = room.room_id
            self._live_rooms[room.room_id] = lroom

            payload = launched_map[actor_key]
            self._queue.pop(actor_key, None)
            return {"ok": True, "state": "matched", "matchPayload": payload}

        entry = self._queue.get(actor_key)
        return self._entry_status_locked(entry, now) if entry else {"ok": True, "state": "idle"}

    def _entry_status_locked(self, entry: QueueEntry, now: float) -> dict[str, Any]:
        if entry.state == "queued":
            wait_sec = int(max(0.0, now - entry.joined_at))
            queued_count = sum(1 for e in self._queue.values() if e.state == "queued")
            return {
                "ok": True,
                "state": "queued",
                "ticketId": entry.ticket_id,
                "waitSec": wait_sec,
                "maxWaitSec": int(self._bot_fallback_sec),
                "queuedPlayers": queued_count,
            }
        if entry.state == "ready_check" and entry.room_id:
            room = self._ready_rooms.get(entry.room_id)
            if not room or room.status == "cancelled":
                entry.state = "queued"
                entry.room_id = None
                return self._entry_status_locked(entry, now)
            if room.status == "launched" and entry.actor_key in room.launched_matches:
                payload = room.launched_matches[entry.actor_key]
                self._queue.pop(entry.actor_key, None)
                return {"ok": True, "state": "matched", "matchPayload": payload}

            my_ready = room.players.get(entry.actor_key, {}).get("ready") is True
            if room.is_bot:
                opp_ready = now >= room.bot_ready_at
            else:
                opp_ready = any(
                    p.get("ready") is True
                    for k, p in room.players.items()
                    if k != entry.actor_key
                )
            remaining = max(0, int(round(room.expires_at - now)))
            return {
                "ok": True,
                "state": "ready_check",
                "roomId": room.room_id,
                "remainingSec": remaining,
                "myReady": my_ready,
                "opponentReady": opp_ready,
            }
        return {"ok": True, "state": "idle"}

    # ------------------------------------------------------------------
    # Live Match Progress & Real PvP Coordination
    # ------------------------------------------------------------------
    def get_live_room_for_match(self, match_id: int) -> Optional[LivePvpRoom]:
        with self._lock:
            rid = self._match_to_room.get(int(match_id))
            return self._live_rooms.get(rid) if rid else None

    def update_progress(self, match_id: int, actor_key: str, answered_count: int) -> dict[str, Any]:
        now = self._now()
        with self._lock:
            rid = self._match_to_room.get(int(match_id))
            if not rid or rid not in self._live_rooms:
                return {"ok": True, "tracked": False}
            lroom = self._live_rooms[rid]
            me = lroom.players.get(actor_key)
            if me:
                me["answeredCount"] = max(0, min(lroom.total_questions, int(answered_count or 0)))
                me["lastSeen"] = now

            if lroom.is_bot and lroom.bot_profile:
                elapsed = max(0.0, now - lroom.started_at)
                bot_dur = max(120.0, float(lroom.bot_profile["durationSec"]))
                ratio = min(1.0, elapsed / bot_dur)
                # Natural non-linear reading curve (reads passage for first ~90s, then answers steadily)
                if elapsed < 55.0:
                    bot_answered = 0
                else:
                    adj = min(1.0, (elapsed - 55.0) / max(60.0, bot_dur - 55.0))
                    bot_answered = min(lroom.total_questions, int(round(adj * lroom.total_questions)))
                return {
                    "ok": True,
                    "tracked": True,
                    "opponentName": lroom.bot_profile["name"],
                    "opponentAnswered": bot_answered,
                    "totalQuestions": lroom.total_questions,
                    "opponentSubmitted": elapsed >= bot_dur,
                    "finalized": False,
                }

            # Real PvP opponent
            opp = next((p for k, p in lroom.players.items() if k != actor_key), None)
            if not opp:
                return {"ok": True, "tracked": False}
            return {
                "ok": True,
                "tracked": True,
                "opponentName": opp["displayName"],
                "opponentAnswered": int(opp["answeredCount"]),
                "totalQuestions": lroom.total_questions,
                "opponentSubmitted": bool(opp["submitted"]),
                "finalized": bool(lroom.finalized),
                "finalResult": me.get("finalResult") if (me and lroom.finalized) else None,
            }

    def record_pvp_submission(
        self,
        match_id: int,
        actor_key: str,
        *,
        correct_count: int,
        duration_sec: int,
        answers: dict[str, Any],
        tab_switches: int,
        graded: dict[str, Any],
        match_band: float,
    ) -> tuple[bool, Optional[LivePvpRoom]]:
        """Record a human player's submission in a live PvP room.

        Returns (both_ready_to_finalize, lroom).
        """
        now = self._now()
        with self._lock:
            rid = self._match_to_room.get(int(match_id))
            if not rid or rid not in self._live_rooms:
                return False, None
            lroom = self._live_rooms[rid]
            if lroom.is_bot:
                return False, None
            me = lroom.players.get(actor_key)
            if not me:
                return False, None
            me["submitted"] = True
            me["answeredCount"] = lroom.total_questions
            me["correctCount"] = int(correct_count)
            me["durationSec"] = int(duration_sec)
            me["answers"] = dict(answers)
            me["tabSwitches"] = int(tab_switches)
            me["graded"] = graded
            me["matchBand"] = float(match_band)
            me["lastSeen"] = now

            both_done = all(p["submitted"] for p in lroom.players.values())
            return both_done, lroom

    def should_forfeit_opponent(
        self,
        match_id: int,
        actor_key: str,
        disconnect_sec: float = 180.0,
    ) -> bool:
        """Return True if waiting player submitted and opponent timed out or disconnected."""
        now = self._now()
        with self._lock:
            rid = self._match_to_room.get(int(match_id))
            if not rid or rid not in self._live_rooms:
                return False
            lroom = self._live_rooms[rid]
            if lroom.is_bot or lroom.finalized:
                return False
            me = lroom.players.get(actor_key)
            if not me or not me.get("submitted"):
                return False
            opp = next((p for k, p in lroom.players.items() if k != actor_key), None)
            if not opp or opp.get("submitted"):
                return False
            opp_last_seen = float(opp.get("lastSeen") or lroom.started_at)
            if (now - opp_last_seen) >= float(disconnect_sec):
                return True
            if (now - lroom.started_at) >= float(MATCH_LIMIT_SEC):
                return True
            return False

    def mark_pvp_finalized(self, room_id: str, results_by_actor: dict[str, dict[str, Any]]) -> None:
        with self._lock:
            lroom = self._live_rooms.get(room_id)
            if not lroom:
                return
            lroom.finalized = True
            for akey, res in results_by_actor.items():
                if akey in lroom.players:
                    lroom.players[akey]["finalResult"] = res
