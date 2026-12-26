"""PostgreSQL storage backend matching backend.db.Database API.

Activated automatically when DATABASE_URL (postgres:// or postgresql://) is set,
preventing ephemeral disk data loss on Render Free Plan.
"""

import datetime
import json
import threading
import time
from typing import Any, Optional

from backend.db import (
    DEFAULT_DAILY_GOAL,
    DEFAULT_LEARNING_PREFS,
    AccountConflictError,
    DuplicateEmailError,
    _sanitize_course_progress,
    _sanitize_learning_prefs,
    sanitize_vocab_state,
)


class PostgresDatabase:
    def __init__(self, dsn: str):
        try:
            import psycopg
            from psycopg.rows import dict_row
        except ImportError as exc:
            raise RuntimeError(
                "DATABASE_URL được cấu hình nhưng chưa cài gói 'psycopg[binary]'. "
                "Hãy chạy: pip install -r requirements.txt"
            ) from exc

        self._psycopg = psycopg
        self._dict_row = dict_row
        self.dsn = dsn
        self._lock = threading.RLock()
        self._conn = self._connect()
        with self._lock:
            self._init_schema()

    def _connect(self):
        return self._psycopg.connect(
            self.dsn,
            autocommit=True,
            row_factory=self._dict_row,
            connect_timeout=10,
        )

    def _ensure_conn(self):
        if self._conn is None or self._conn.closed:
            self._conn = self._connect()
        return self._conn

    def _exec(self, sql: str, params: tuple = ()):
        conn = self._ensure_conn()
        try:
            return conn.execute(sql, params)
        except self._psycopg.OperationalError:
            self._conn = self._connect()
            return self._conn.execute(sql, params)

    def close(self) -> None:
        with self._lock:
            if self._conn and not self._conn.closed:
                self._conn.close()

    def _init_schema(self) -> None:
        stmts = [
            """
            CREATE TABLE IF NOT EXISTS users (
                id BIGSERIAL PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT,
                display_name TEXT NOT NULL,
                google_sub TEXT UNIQUE,
                avatar_url TEXT NOT NULL DEFAULT '',
                role TEXT NOT NULL DEFAULT 'user',
                plan TEXT NOT NULL DEFAULT 'free',
                is_banned INTEGER NOT NULL DEFAULT 0,
                created_at BIGINT NOT NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at BIGINT NOT NULL,
                created_at BIGINT NOT NULL
            )
            """,
            "CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)",
            """
            CREATE TABLE IF NOT EXISTS user_states (
                user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                deck_json TEXT NOT NULL,
                streak_count INTEGER NOT NULL DEFAULT 0,
                writing_history_json TEXT NOT NULL,
                daily_goal INTEGER NOT NULL DEFAULT 15,
                daily_log_json TEXT NOT NULL DEFAULT '{}',
                course_progress_json TEXT NOT NULL DEFAULT '{}',
                learning_prefs_json TEXT NOT NULL DEFAULT '{}',
                updated_at TEXT NOT NULL
            )
            """,
            "ALTER TABLE user_states ADD COLUMN IF NOT EXISTS course_progress_json TEXT NOT NULL DEFAULT '{}'",
            "ALTER TABLE user_states ADD COLUMN IF NOT EXISTS learning_prefs_json TEXT NOT NULL DEFAULT '{}'",
            """
            CREATE TABLE IF NOT EXISTS ai_usage (
                actor_key TEXT NOT NULL,
                day_utc TEXT NOT NULL,
                used_count INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (actor_key, day_utc)
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS support_tickets (
                id BIGSERIAL PRIMARY KEY,
                user_id BIGINT,
                guest_key TEXT NOT NULL DEFAULT '',
                contact_email TEXT NOT NULL DEFAULT '',
                user_name TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL DEFAULT 'general',
                subject TEXT NOT NULL,
                message TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'open',
                admin_reply TEXT NOT NULL DEFAULT '',
                created_at BIGINT NOT NULL,
                updated_at BIGINT NOT NULL
            )
            """,
            "CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id)",
            "CREATE INDEX IF NOT EXISTS idx_support_tickets_guest ON support_tickets(guest_key)",
            "CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status)",
            """
            CREATE TABLE IF NOT EXISTS ielts_rank_profiles (
                user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                rp INTEGER NOT NULL DEFAULT 0,
                band_estimate DOUBLE PRECISION NOT NULL DEFAULT 5.0,
                matches_played INTEGER NOT NULL DEFAULT 0,
                wins INTEGER NOT NULL DEFAULT 0,
                win_streak INTEGER NOT NULL DEFAULT 0,
                best_rp INTEGER NOT NULL DEFAULT 0,
                updated_at BIGINT NOT NULL DEFAULT 0
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS friendships (
                id BIGSERIAL PRIMARY KEY,
                requester_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                addressee_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at BIGINT NOT NULL,
                updated_at BIGINT NOT NULL,
                UNIQUE(requester_id, addressee_id)
            )
            """,
            "CREATE INDEX IF NOT EXISTS idx_friendships_req ON friendships(requester_id)",
            "CREATE INDEX IF NOT EXISTS idx_friendships_add ON friendships(addressee_id)",
            """
            CREATE TABLE IF NOT EXISTS ielts_matches (
                id BIGSERIAL PRIMARY KEY,
                user_id BIGINT,
                guest_key TEXT NOT NULL DEFAULT '',
                exam_id TEXT NOT NULL,
                exam_tier INTEGER NOT NULL DEFAULT 1,
                is_ranked INTEGER NOT NULL DEFAULT 0,
                started_at BIGINT NOT NULL,
                submitted_at BIGINT NOT NULL DEFAULT 0,
                duration_sec INTEGER NOT NULL DEFAULT 0,
                correct_count INTEGER NOT NULL DEFAULT 0,
                total_questions INTEGER NOT NULL DEFAULT 13,
                score_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
                ghost_name TEXT NOT NULL DEFAULT '',
                ghost_correct INTEGER NOT NULL DEFAULT 0,
                ghost_duration_sec INTEGER NOT NULL DEFAULT 900,
                outcome TEXT NOT NULL DEFAULT '',
                rp_delta INTEGER NOT NULL DEFAULT 0,
                tab_switches INTEGER NOT NULL DEFAULT 0,
                answers_json TEXT NOT NULL DEFAULT '{}'
            )
            """,
            "CREATE INDEX IF NOT EXISTS idx_ielts_matches_user ON ielts_matches(user_id, exam_id)",
            "CREATE INDEX IF NOT EXISTS idx_ielts_matches_exam ON ielts_matches(exam_id, submitted_at)",
            """
            CREATE TABLE IF NOT EXISTS password_resets (
                id BIGSERIAL PRIMARY KEY,
                user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                code_hash TEXT NOT NULL,
                expires_at BIGINT NOT NULL,
                used INTEGER NOT NULL DEFAULT 0,
                created_at BIGINT NOT NULL
            )
            """,
        ]
        for stmt in stmts:
            self._exec(stmt)

    @staticmethod
    def _row_to_user(row: Optional[dict]) -> Optional[dict]:
        if not row:
            return None
        return {
            "id": int(row["id"]),
            "email": str(row["email"]),
            "passwordHash": row.get("password_hash"),
            "displayName": str(row["display_name"]),
            "googleSub": row.get("google_sub"),
            "avatarUrl": str(row.get("avatar_url") or ""),
            "role": str(row.get("role") or "user"),
            "plan": str(row.get("plan") or "free"),
            "isBanned": bool(row.get("is_banned")),
            "createdAt": int(row.get("created_at") or 0),
        }

    def create_user(
        self,
        email: str,
        password_hash: Optional[str],
        display_name: str,
        google_sub: Optional[str] = None,
    ) -> dict:
        norm_email = email.strip().lower()
        clean_name = (display_name or norm_email.split("@")[0]).strip()[:80]
        now_ts = int(time.time())
        with self._lock:
            try:
                row = self._exec(
                    """
                    INSERT INTO users (email, password_hash, display_name, google_sub, created_at)
                    VALUES (%s, %s, %s, %s, %s)
                    RETURNING *
                    """,
                    (norm_email, password_hash, clean_name, google_sub, now_ts),
                ).fetchone()
            except self._psycopg.errors.UniqueViolation as exc:
                raise DuplicateEmailError("Email này đã được đăng ký.") from exc
            return self._row_to_user(row)

    def ensure_admin_user(
        self,
        email: str,
        password_hash: Optional[str],
        display_name: str = "Quản trị viên",
        *,
        force_password: bool = False,
    ) -> dict:
        norm_email = email.strip().lower()
        clean_name = (display_name or norm_email.split("@")[0]).strip()[:80]
        now_ts = int(time.time())
        with self._lock:
            existing = self._exec("SELECT * FROM users WHERE email = %s", (norm_email,)).fetchone()
            if existing:
                if password_hash and (force_password or not existing.get("password_hash")):
                    row = self._exec(
                        "UPDATE users SET role = 'admin', plan = 'pro', is_banned = 0, password_hash = %s WHERE id = %s RETURNING *",
                        (password_hash, existing["id"]),
                    ).fetchone()
                else:
                    row = self._exec(
                        "UPDATE users SET role = 'admin', plan = 'pro', is_banned = 0 WHERE id = %s RETURNING *",
                        (existing["id"],),
                    ).fetchone()
                return self._row_to_user(row)
            row = self._exec(
                """
                INSERT INTO users (email, password_hash, display_name, google_sub, role, plan, is_banned, created_at)
                VALUES (%s, %s, %s, NULL, 'admin', 'pro', 0, %s)
                RETURNING *
                """,
                (norm_email, password_hash or None, clean_name, now_ts),
            ).fetchone()
            return self._row_to_user(row)

    def get_user_by_email(self, email: str) -> Optional[dict]:
        with self._lock:
            row = self._exec("SELECT * FROM users WHERE email = %s", (email.strip().lower(),)).fetchone()
            return self._row_to_user(row)

    def get_user_by_id(self, user_id: int) -> Optional[dict]:
        with self._lock:
            row = self._exec("SELECT * FROM users WHERE id = %s", (int(user_id),)).fetchone()
            return self._row_to_user(row)

    def create_password_reset_code(self, user_id: int, code_hash: str, ttl_sec: int = 900) -> None:
        now = int(time.time())
        with self._lock:
            self._exec("DELETE FROM password_resets WHERE user_id = %s OR expires_at < %s", (int(user_id), now))
            self._exec(
                "INSERT INTO password_resets (user_id, code_hash, expires_at, used, created_at) VALUES (%s, %s, %s, 0, %s)",
                (int(user_id), str(code_hash), now + max(60, int(ttl_sec)), now),
            )

    def consume_password_reset_code(self, email: str, code_hash: str, new_password_hash: str) -> bool:
        now = int(time.time())
        norm_email = email.strip().lower()
        with self._lock:
            u = self._exec("SELECT id FROM users WHERE email = %s", (norm_email,)).fetchone()
            if not u:
                return False
            uid = int(u["id"])
            row = self._exec(
                """
                SELECT id FROM password_resets
                WHERE user_id = %s AND code_hash = %s AND used = 0 AND expires_at >= %s
                ORDER BY id DESC LIMIT 1
                """,
                (uid, str(code_hash), now),
            ).fetchone()
            if not row:
                return False
            self._exec("UPDATE password_resets SET used = 1 WHERE id = %s", (int(row["id"]),))
            self._exec("UPDATE users SET password_hash = %s WHERE id = %s", (str(new_password_hash), uid))
            self._exec("DELETE FROM sessions WHERE user_id = %s", (uid,))
            return True

    def update_user_profile(
        self,
        user_id: int,
        display_name: Optional[str] = None,
        avatar_url: Optional[str] = None,
    ) -> Optional[dict]:
        with self._lock:
            current = self._exec("SELECT * FROM users WHERE id = %s", (int(user_id),)).fetchone()
            if not current:
                return None
            new_name = str(display_name).strip()[:60] if display_name is not None and str(display_name).strip() else current["display_name"]
            new_avatar = str(avatar_url).strip()[:65536] if avatar_url is not None else str(current.get("avatar_url") or "")
            row = self._exec(
                "UPDATE users SET display_name = %s, avatar_url = %s WHERE id = %s RETURNING *",
                (new_name, new_avatar, int(user_id)),
            ).fetchone()
            return self._row_to_user(row)

    def list_users_for_admin(
        self,
        day_utc: str,
        *,
        search: str = "",
        plan_filter: str = "",
        status_filter: str = "",
    ) -> dict:
        needle = (search or "").strip().lower()
        p_filter = (plan_filter or "").strip().lower()
        s_filter = (status_filter or "").strip().lower()
        with self._lock:
            rows = self._exec(
                """
                SELECT u.id, u.email, u.display_name, u.avatar_url, u.role, u.plan,
                       u.is_banned, u.created_at,
                       s.deck_json, s.updated_at AS state_updated_at,
                       COALESCE(a.used_count, 0) AS ai_used_today
                FROM users u
                LEFT JOIN user_states s ON s.user_id = u.id
                LEFT JOIN ai_usage a ON a.actor_key = ('user:' || CAST(u.id AS TEXT)) AND a.day_utc = %s
                ORDER BY (CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END), u.created_at DESC, u.id DESC
                """,
                (day_utc,),
            ).fetchall()
            t_row = self._exec("SELECT COUNT(*) AS cnt FROM support_tickets WHERE status = 'open'").fetchone()
            open_tickets = int(t_row["cnt"]) if t_row else 0

        all_users: list[dict] = []
        total_words = 0
        total_ai_today = 0
        pro_users = 0
        banned_users = 0

        for r in rows:
            word_count = 0
            raw_deck = r.get("deck_json")
            if raw_deck:
                try:
                    parsed = json.loads(raw_deck)
                    if isinstance(parsed, list):
                        word_count = len(parsed)
                except ValueError:
                    word_count = 0
            ai_used = int(r.get("ai_used_today") or 0)
            plan = str(r.get("plan") or "free")
            is_banned = bool(r.get("is_banned"))
            total_words += word_count
            total_ai_today += ai_used
            if plan == "pro":
                pro_users += 1
            if is_banned:
                banned_users += 1
            all_users.append({
                "id": int(r["id"]),
                "email": str(r["email"]),
                "displayName": str(r["display_name"]),
                "role": str(r.get("role") or "user"),
                "plan": plan,
                "isBanned": is_banned,
                "createdAt": int(r.get("created_at") or 0),
                "wordCount": word_count,
                "aiUsedToday": ai_used,
                "lastActiveAt": str(r.get("state_updated_at") or ""),
            })

        filtered = []
        for u in all_users:
            if needle and needle not in u["email"].lower() and needle not in u["displayName"].lower():
                continue
            if p_filter in ("free", "pro") and u["plan"] != p_filter:
                continue
            if s_filter == "active" and u["isBanned"]:
                continue
            if s_filter == "banned" and not u["isBanned"]:
                continue
            filtered.append(u)

        return {
            "summary": {
                "totalUsers": len(all_users),
                "proUsers": pro_users,
                "bannedUsers": banned_users,
                "totalWords": total_words,
                "totalAiUsedToday": total_ai_today,
                "openTickets": open_tickets,
            },
            "users": filtered,
        }

    def set_user_plan(self, user_id: int, plan: str) -> Optional[dict]:
        clean = "pro" if str(plan).strip().lower() == "pro" else "free"
        with self._lock:
            row = self._exec("UPDATE users SET plan = %s WHERE id = %s RETURNING *", (clean, int(user_id))).fetchone()
            return self._row_to_user(row)

    def set_user_banned(self, user_id: int, is_banned: bool) -> Optional[dict]:
        flag = 1 if is_banned else 0
        with self._lock:
            row = self._exec("UPDATE users SET is_banned = %s WHERE id = %s RETURNING *", (flag, int(user_id))).fetchone()
            if not row:
                return None
            if flag:
                self._exec("DELETE FROM sessions WHERE user_id = %s", (int(user_id),))
            return self._row_to_user(row)

    def delete_user_account(self, user_id: int) -> bool:
        uid = int(user_id)
        with self._lock:
            self._exec("DELETE FROM ai_usage WHERE actor_key = %s", (f"user:{uid}",))
            cur = self._exec("DELETE FROM users WHERE id = %s", (uid,))
            return cur.rowcount == 1

    def get_user_by_google_sub(self, google_sub: str) -> Optional[dict]:
        with self._lock:
            row = self._exec("SELECT * FROM users WHERE google_sub = %s", (google_sub,)).fetchone()
            return self._row_to_user(row)

    def upsert_google_user(self, google_sub: str, email: str, display_name: str) -> dict:
        norm_email = email.strip().lower()
        clean_name = (display_name or norm_email.split("@")[0]).strip()[:80]
        with self._lock:
            by_sub = self.get_user_by_google_sub(google_sub)
            if by_sub:
                return by_sub
            by_email = self.get_user_by_email(norm_email)
            if by_email:
                existing_sub = (by_email.get("googleSub") or "").strip()
                if existing_sub and existing_sub != google_sub:
                    raise AccountConflictError("Email này đã được liên kết với một tài khoản Google khác.")
                row = self._exec(
                    "UPDATE users SET google_sub = %s WHERE id = %s RETURNING *",
                    (google_sub, by_email["id"]),
                ).fetchone()
                return self._row_to_user(row)
            return self.create_user(norm_email, None, clean_name, google_sub=google_sub)

    def create_session(self, user_id: int, token_hash: str, expires_at: int) -> None:
        now_ts = int(time.time())
        with self._lock:
            self._exec(
                """
                INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (token_hash) DO UPDATE SET
                    user_id = EXCLUDED.user_id,
                    expires_at = EXCLUDED.expires_at,
                    created_at = EXCLUDED.created_at
                """,
                (token_hash, int(user_id), int(expires_at), now_ts),
            )

    def get_user_by_session_hash(self, token_hash: str, now_ts: Optional[int] = None) -> Optional[dict]:
        if not token_hash:
            return None
        check_ts = int(time.time()) if now_ts is None else int(now_ts)
        with self._lock:
            row = self._exec(
                """
                SELECT u.* FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token_hash = %s AND s.expires_at > %s
                """,
                (token_hash, check_ts),
            ).fetchone()
            return self._row_to_user(row)

    def delete_session(self, token_hash: str) -> None:
        with self._lock:
            self._exec("DELETE FROM sessions WHERE token_hash = %s", (token_hash,))

    def get_vocab_state(self, user_id: int) -> dict:
        with self._lock:
            row = self._exec("SELECT * FROM user_states WHERE user_id = %s", (int(user_id),)).fetchone()
        if not row:
            return {
                "deck": [],
                "streakCount": 0,
                "writingHistory": [],
                "dailyGoal": DEFAULT_DAILY_GOAL,
                "dailyLog": {},
                "courseProgress": {},
                "learningPrefs": dict(DEFAULT_LEARNING_PREFS),
                "updatedAt": None,
            }
        try:
            deck = json.loads(row["deck_json"])
        except ValueError:
            deck = []
        try:
            hist = json.loads(row["writing_history_json"])
        except ValueError:
            hist = []
        try:
            daily_log = json.loads(row.get("daily_log_json") or "{}")
        except ValueError:
            daily_log = {}
        try:
            course_progress = json.loads(row.get("course_progress_json") or "{}")
        except ValueError:
            course_progress = {}
        try:
            learning_prefs = json.loads(row.get("learning_prefs_json") or "{}")
        except ValueError:
            learning_prefs = {}
        return sanitize_vocab_state({
            "deck": deck,
            "streakCount": int(row.get("streak_count") or 0),
            "writingHistory": hist,
            "dailyGoal": row.get("daily_goal") if row.get("daily_goal") is not None else DEFAULT_DAILY_GOAL,
            "dailyLog": daily_log,
            "courseProgress": course_progress,
            "learningPrefs": learning_prefs,
            "updatedAt": row.get("updated_at"),
        })

    def save_vocab_state(self, user_id: int, state: Any) -> dict:
        has_course_progress = isinstance(state, dict) and "courseProgress" in state and state.get("courseProgress") is not None
        has_learning_prefs = isinstance(state, dict) and "learningPrefs" in state and state.get("learningPrefs") is not None
        clean = sanitize_vocab_state(state)
        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        clean["updatedAt"] = now_iso
        with self._lock:
            if not has_course_progress or not has_learning_prefs:
                existing = self._exec(
                    "SELECT course_progress_json, learning_prefs_json FROM user_states WHERE user_id = %s",
                    (int(user_id),),
                ).fetchone()
                if existing:
                    if not has_course_progress and existing.get("course_progress_json"):
                        try:
                            clean["courseProgress"] = _sanitize_course_progress(json.loads(existing["course_progress_json"]))
                        except (TypeError, ValueError):
                            pass
                    if not has_learning_prefs and existing.get("learning_prefs_json"):
                        try:
                            clean["learningPrefs"] = _sanitize_learning_prefs(json.loads(existing["learning_prefs_json"]))
                        except (TypeError, ValueError):
                            pass
            self._exec(
                """
                INSERT INTO user_states (
                    user_id, deck_json, streak_count, writing_history_json,
                    daily_goal, daily_log_json, course_progress_json, learning_prefs_json, updated_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (user_id) DO UPDATE SET
                    deck_json = EXCLUDED.deck_json,
                    streak_count = EXCLUDED.streak_count,
                    writing_history_json = EXCLUDED.writing_history_json,
                    daily_goal = EXCLUDED.daily_goal,
                    daily_log_json = EXCLUDED.daily_log_json,
                    course_progress_json = EXCLUDED.course_progress_json,
                    learning_prefs_json = EXCLUDED.learning_prefs_json,
                    updated_at = EXCLUDED.updated_at
                """,
                (
                    int(user_id),
                    json.dumps(clean["deck"], ensure_ascii=False),
                    clean["streakCount"],
                    json.dumps(clean["writingHistory"], ensure_ascii=False),
                    clean["dailyGoal"],
                    json.dumps(clean["dailyLog"], ensure_ascii=False),
                    json.dumps(clean["courseProgress"], ensure_ascii=False),
                    json.dumps(clean["learningPrefs"], ensure_ascii=False),
                    now_iso,
                ),
            )
        return clean

    def get_ai_usage(self, actor_key: str, day_utc: str) -> int:
        with self._lock:
            row = self._exec(
                "SELECT used_count FROM ai_usage WHERE actor_key = %s AND day_utc = %s",
                (actor_key, day_utc),
            ).fetchone()
            return int(row["used_count"]) if row else 0

    def try_reserve_ai_quota(self, actor_key: str, day_utc: str, limit: int) -> tuple[bool, int]:
        max_limit = max(0, int(limit))
        with self._lock:
            self._exec(
                "INSERT INTO ai_usage (actor_key, day_utc, used_count) VALUES (%s, %s, 0) ON CONFLICT DO NOTHING",
                (actor_key, day_utc),
            )
            cur = self._exec(
                """
                UPDATE ai_usage
                SET used_count = used_count + 1
                WHERE actor_key = %s AND day_utc = %s AND used_count < %s
                """,
                (actor_key, day_utc, max_limit),
            )
            updated = cur.rowcount == 1
            row = self._exec(
                "SELECT used_count FROM ai_usage WHERE actor_key = %s AND day_utc = %s",
                (actor_key, day_utc),
            ).fetchone()
            return updated, int(row["used_count"]) if row else 0

    def release_ai_quota(self, actor_key: str, day_utc: str) -> int:
        with self._lock:
            self._exec(
                """
                UPDATE ai_usage
                SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END
                WHERE actor_key = %s AND day_utc = %s
                """,
                (actor_key, day_utc),
            )
            row = self._exec(
                "SELECT used_count FROM ai_usage WHERE actor_key = %s AND day_utc = %s",
                (actor_key, day_utc),
            ).fetchone()
            return int(row["used_count"]) if row else 0

    @staticmethod
    def _row_to_ticket(row: dict) -> dict:
        return {
            "id": int(row["id"]),
            "userId": int(row["user_id"]) if row.get("user_id") is not None else None,
            "contactEmail": str(row.get("contact_email") or ""),
            "userName": str(row.get("user_name") or ""),
            "category": str(row.get("category") or "general"),
            "subject": str(row.get("subject") or ""),
            "message": str(row.get("message") or ""),
            "status": str(row.get("status") or "open"),
            "adminReply": str(row.get("admin_reply") or ""),
            "createdAt": int(row.get("created_at") or 0),
            "updatedAt": int(row.get("updated_at") or 0),
        }

    def create_support_ticket(
        self,
        *,
        user_id: Optional[int],
        guest_key: str,
        contact_email: str,
        user_name: str,
        category: str,
        subject: str,
        message: str,
    ) -> dict:
        now = int(time.time())
        clean_cat = category if category in ("bug", "account", "feature", "billing", "general") else "general"
        with self._lock:
            row = self._exec(
                """
                INSERT INTO support_tickets (
                    user_id, guest_key, contact_email, user_name, category,
                    subject, message, status, admin_reply, created_at, updated_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, 'open', '', %s, %s)
                RETURNING *
                """,
                (user_id, guest_key[:120], contact_email[:160], user_name[:80], clean_cat, subject[:160], message[:3000], now, now),
            ).fetchone()
            return self._row_to_ticket(row)

    def list_user_support_tickets(
        self,
        *,
        user_id: Optional[int],
        guest_key: str,
        status: Optional[str] = None,
    ) -> list[dict]:
        valid_status = status if status in ("open", "resolved", "closed") else None
        with self._lock:
            clauses: list[str] = []
            params: list[Any] = []
            if user_id is not None and guest_key:
                clauses.append("(user_id = %s OR guest_key = %s)")
                params.extend([user_id, guest_key])
            elif user_id is not None:
                clauses.append("user_id = %s")
                params.append(user_id)
            elif guest_key:
                clauses.append("guest_key = %s")
                params.append(guest_key)
            else:
                return []
            if valid_status:
                clauses.append("status = %s")
                params.append(valid_status)
            sql = f"SELECT * FROM support_tickets WHERE {' AND '.join(clauses)} ORDER BY created_at DESC, id DESC LIMIT 100"
            rows = self._exec(sql, tuple(params)).fetchall()
            return [self._row_to_ticket(r) for r in rows]

    def list_all_support_tickets(self, status: Optional[str] = None, limit: int = 200) -> list[dict]:
        valid_status = status if status in ("open", "resolved", "closed") else None
        max_rows = max(1, min(500, int(limit)))
        with self._lock:
            if valid_status:
                rows = self._exec(
                    "SELECT * FROM support_tickets WHERE status = %s ORDER BY created_at DESC, id DESC LIMIT %s",
                    (valid_status, max_rows),
                ).fetchall()
            else:
                rows = self._exec(
                    "SELECT * FROM support_tickets ORDER BY created_at DESC, id DESC LIMIT %s",
                    (max_rows,),
                ).fetchall()
            return [self._row_to_ticket(r) for r in rows]

    def update_support_ticket_admin(
        self,
        ticket_id: int,
        *,
        status: Optional[str] = None,
        admin_reply: Optional[str] = None,
    ) -> Optional[dict]:
        with self._lock:
            row = self._exec("SELECT * FROM support_tickets WHERE id = %s", (int(ticket_id),)).fetchone()
            if not row:
                return None
            new_status = status if status in ("open", "resolved", "closed") else str(row["status"])
            new_reply = str(admin_reply)[:3000] if admin_reply is not None else str(row.get("admin_reply") or "")
            now = int(time.time())
            updated = self._exec(
                "UPDATE support_tickets SET status = %s, admin_reply = %s, updated_at = %s WHERE id = %s RETURNING *",
                (new_status, new_reply, now, int(ticket_id)),
            ).fetchone()
            return self._row_to_ticket(updated) if updated else None

    def get_arena_global_rank(self, user_id: int) -> Optional[int]:
        with self._lock:
            row = self._exec("SELECT rp, band_estimate, wins FROM ielts_rank_profiles WHERE user_id = %s", (int(user_id),)).fetchone()
            if not row:
                return None
            higher = self._exec(
                """
                SELECT COUNT(*) AS cnt FROM ielts_rank_profiles p
                JOIN users u ON u.id = p.user_id
                WHERE u.is_banned = 0
                  AND (
                    p.rp > %s
                    OR (p.rp = %s AND p.band_estimate > %s)
                    OR (p.rp = %s AND p.band_estimate = %s AND p.wins > %s)
                  )
                """,
                (row["rp"], row["rp"], row["band_estimate"], row["rp"], row["band_estimate"], row["wins"]),
            ).fetchone()
            return int(higher["cnt"]) + 1 if higher else 1

    def get_arena_profile(self, user_id: int) -> dict:
        uid = int(user_id)
        with self._lock:
            row = self._exec("SELECT * FROM ielts_rank_profiles WHERE user_id = %s", (uid,)).fetchone()
            played_rows = self._exec(
                "SELECT DISTINCT exam_id FROM ielts_matches WHERE user_id = %s AND is_ranked = 1 AND submitted_at > 0",
                (uid,),
            ).fetchall()
            recent_rows = self._exec(
                """
                SELECT id, exam_id, exam_tier, is_ranked, submitted_at, duration_sec,
                       correct_count, total_questions, score_pct, ghost_name,
                       ghost_correct, ghost_duration_sec, outcome, rp_delta
                FROM ielts_matches
                WHERE user_id = %s AND submitted_at > 0
                ORDER BY submitted_at DESC, id DESC
                LIMIT 25
                """,
                (uid,),
            ).fetchall()
        global_rank = self.get_arena_global_rank(uid) if row else None
        return {
            "rp": int(row["rp"]) if row else 0,
            "bandEstimate": float(row["band_estimate"]) if row else 5.0,
            "matchesPlayed": int(row["matches_played"]) if row else 0,
            "wins": int(row["wins"]) if row else 0,
            "winStreak": int(row["win_streak"]) if row else 0,
            "bestRp": int(row["best_rp"]) if row else 0,
            "globalRank": global_rank,
            "playedRankedIds": [str(r["exam_id"]) for r in played_rows],
            "recentMatches": [
                {
                    "id": int(r["id"]),
                    "examId": str(r["exam_id"]),
                    "examTier": int(r["exam_tier"]),
                    "isRanked": bool(r["is_ranked"]),
                    "submittedAt": int(r["submitted_at"]),
                    "durationSec": int(r["duration_sec"]),
                    "correctCount": int(r["correct_count"]),
                    "totalQuestions": int(r["total_questions"]),
                    "scorePct": float(r["score_pct"]),
                    "ghostName": str(r["ghost_name"] or ""),
                    "ghostCorrect": int(r["ghost_correct"]),
                    "ghostDurationSec": int(r["ghost_duration_sec"]),
                    "outcome": str(r["outcome"] or ""),
                    "rpDelta": int(r["rp_delta"]),
                }
                for r in recent_rows
            ],
        }

    def pick_real_ghost_match(self, exam_id: str, exclude_user_id: Optional[int] = None) -> Optional[dict]:
        with self._lock:
            if exclude_user_id is not None:
                row = self._exec(
                    """
                    SELECT m.correct_count, m.duration_sec, u.display_name
                    FROM ielts_matches m
                    JOIN users u ON u.id = m.user_id
                    WHERE m.exam_id = %s AND m.submitted_at > 0 AND m.duration_sec >= 120
                      AND m.user_id != %s AND u.is_banned = 0
                    ORDER BY RANDOM()
                    LIMIT 1
                    """,
                    (exam_id, int(exclude_user_id)),
                ).fetchone()
            else:
                row = self._exec(
                    """
                    SELECT m.correct_count, m.duration_sec, u.display_name
                    FROM ielts_matches m
                    JOIN users u ON u.id = m.user_id
                    WHERE m.exam_id = %s AND m.submitted_at > 0 AND m.duration_sec >= 120
                      AND u.is_banned = 0
                    ORDER BY RANDOM()
                    LIMIT 1
                    """,
                    (exam_id,),
                ).fetchone()
            if not row:
                return None
            return {
                "name": str(row["display_name"] or "Học viên"),
                "correct": int(row["correct_count"]),
                "durationSec": int(row["duration_sec"]),
                "isBenchmark": False,
            }

    def create_arena_match(
        self,
        *,
        user_id: Optional[int],
        guest_key: str,
        exam_id: str,
        exam_tier: int,
        is_ranked: bool,
        total_questions: int,
        ghost_name: str,
        ghost_correct: int,
        ghost_duration_sec: int,
    ) -> dict:
        now = int(time.time())
        with self._lock:
            row = self._exec(
                """
                INSERT INTO ielts_matches (
                    user_id, guest_key, exam_id, exam_tier, is_ranked, started_at,
                    submitted_at, total_questions, ghost_name, ghost_correct, ghost_duration_sec
                )
                VALUES (%s, %s, %s, %s, %s, %s, 0, %s, %s, %s, %s)
                RETURNING id
                """,
                (user_id, guest_key[:120], exam_id[:40], int(exam_tier), 1 if is_ranked else 0, now, int(total_questions), ghost_name[:80], int(ghost_correct), int(ghost_duration_sec)),
            ).fetchone()
            return self.get_arena_match(int(row["id"]))

    def get_arena_match(self, match_id: int) -> Optional[dict]:
        with self._lock:
            row = self._exec("SELECT * FROM ielts_matches WHERE id = %s", (int(match_id),)).fetchone()
            if not row:
                return None
            raw_answers_json = row.get("answers_json") or "{}"
            try:
                parsed_answers = json.loads(raw_answers_json) if isinstance(raw_answers_json, str) else raw_answers_json
                if not isinstance(parsed_answers, dict):
                    parsed_answers = {}
            except Exception:
                parsed_answers = {}
            return {
                "id": int(row["id"]),
                "userId": int(row["user_id"]) if row.get("user_id") is not None else None,
                "guestKey": str(row.get("guest_key") or ""),
                "examId": str(row["exam_id"]),
                "examTier": int(row["exam_tier"]),
                "isRanked": bool(row["is_ranked"]),
                "startedAt": int(row["started_at"]),
                "submittedAt": int(row["submitted_at"]),
                "durationSec": int(row["duration_sec"]),
                "correctCount": int(row["correct_count"]),
                "totalQuestions": int(row["total_questions"]),
                "scorePct": float(row["score_pct"]),
                "ghostName": str(row.get("ghost_name") or ""),
                "ghostCorrect": int(row["ghost_correct"]),
                "ghostDurationSec": int(row["ghost_duration_sec"]),
                "outcome": str(row.get("outcome") or ""),
                "rpDelta": int(row["rp_delta"]),
                "tabSwitches": int(row["tab_switches"]),
                "answers": parsed_answers,
            }

    def complete_arena_match(
        self,
        match_id: int,
        *,
        duration_sec: int,
        correct_count: int,
        score_pct: float,
        outcome: str,
        rp_delta: int,
        match_band: float,
        tab_switches: int,
        answers_obj: dict,
    ) -> Optional[dict]:
        now = int(time.time())
        with self._lock:
            cur = self._exec(
                """
                UPDATE ielts_matches
                SET submitted_at = %s, duration_sec = %s, correct_count = %s, score_pct = %s,
                    outcome = %s, rp_delta = %s, tab_switches = %s, answers_json = %s
                WHERE id = %s AND submitted_at = 0
                """,
                (now, int(duration_sec), int(correct_count), float(score_pct), str(outcome), int(rp_delta), int(tab_switches), json.dumps(answers_obj, ensure_ascii=False)[:20000], int(match_id)),
            )
            if cur.rowcount != 1:
                return None
            m_row = self._exec("SELECT * FROM ielts_matches WHERE id = %s", (int(match_id),)).fetchone()
            uid = m_row.get("user_id")
            if uid is not None and bool(m_row["is_ranked"]):
                prof = self._exec("SELECT * FROM ielts_rank_profiles WHERE user_id = %s", (int(uid),)).fetchone()
                old_rp = int(prof["rp"]) if prof else 0
                old_band = float(prof["band_estimate"]) if prof else 5.0
                old_played = int(prof["matches_played"]) if prof else 0
                old_wins = int(prof["wins"]) if prof else 0
                old_streak = int(prof["win_streak"]) if prof else 0
                old_best = int(prof["best_rp"]) if prof else 0
                new_rp = max(0, old_rp + int(rp_delta))
                new_played = old_played + 1
                is_win = outcome in ("win", "tie_win")
                new_wins = old_wins + (1 if is_win else 0)
                new_streak = (old_streak + 1) if is_win else 0
                new_best = max(old_best, new_rp)
                new_band = float(match_band) if old_played == 0 else round(((old_band * 0.7 + float(match_band) * 0.3) * 2)) / 2
                self._exec(
                    """
                    INSERT INTO ielts_rank_profiles (
                        user_id, rp, band_estimate, matches_played, wins, win_streak, best_rp, updated_at
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (user_id) DO UPDATE SET
                        rp = EXCLUDED.rp,
                        band_estimate = EXCLUDED.band_estimate,
                        matches_played = EXCLUDED.matches_played,
                        wins = EXCLUDED.wins,
                        win_streak = EXCLUDED.win_streak,
                        best_rp = EXCLUDED.best_rp,
                        updated_at = EXCLUDED.updated_at
                    """,
                    (int(uid), new_rp, new_band, new_played, new_wins, new_streak, new_best, now),
                )
        return self.get_arena_match(match_id)

    def get_arena_leaderboard(self, limit: int = 100) -> list[dict]:
        max_rows = max(1, min(100, int(limit)))
        with self._lock:
            rows = self._exec(
                """
                SELECT p.user_id, u.display_name, p.rp, p.band_estimate, p.matches_played, p.wins, p.win_streak
                FROM ielts_rank_profiles p
                JOIN users u ON u.id = p.user_id
                WHERE u.is_banned = 0 AND p.matches_played > 0
                ORDER BY p.rp DESC, p.band_estimate DESC, p.wins DESC, p.updated_at ASC
                LIMIT %s
                """,
                (max_rows,),
            ).fetchall()
        return [
            {
                "rankPos": idx,
                "userId": int(r["user_id"]),
                "displayName": str(r["display_name"] or "Học viên"),
                "rp": int(r["rp"]),
                "bandEstimate": float(r["band_estimate"]),
                "matchesPlayed": int(r["matches_played"]),
                "wins": int(r["wins"]),
                "winStreak": int(r["win_streak"]),
            }
            for idx, r in enumerate(rows, start=1)
        ]

    def send_friend_request(self, requester_id: int, target_user_id: int) -> tuple[bool, str]:
        req_id = int(requester_id)
        tgt_id = int(target_user_id)
        if req_id == tgt_id:
            return False, "Bạn không thể tự kết bạn với chính mình."
        now = int(time.time())
        with self._lock:
            target = self._exec("SELECT id, display_name, is_banned FROM users WHERE id = %s", (tgt_id,)).fetchone()
            if not target or int(target["is_banned"] or 0):
                return False, f"Không tìm thấy người chơi với mã ID #{tgt_id}."
            existing = self._exec(
                """
                SELECT id, requester_id, status FROM friendships
                WHERE (requester_id = %s AND addressee_id = %s) OR (requester_id = %s AND addressee_id = %s)
                """,
                (req_id, tgt_id, tgt_id, req_id),
            ).fetchone()
            if existing:
                if existing["status"] == "accepted":
                    return False, f"Bạn và {target['display_name']} đã là bạn bè."
                if int(existing["requester_id"]) == tgt_id:
                    self._exec("UPDATE friendships SET status = 'accepted', updated_at = %s WHERE id = %s", (now, existing["id"]))
                    return True, f"Đã chấp nhận lời mời từ {target['display_name']}!"
                return False, f"Bạn đã gửi lời mời kết bạn tới #{tgt_id} trước đó."
            self._exec(
                "INSERT INTO friendships (requester_id, addressee_id, status, created_at, updated_at) VALUES (%s, %s, 'pending', %s, %s)",
                (req_id, tgt_id, now, now),
            )
            return True, f"Đã gửi lời mời kết bạn tới {target['display_name']} (#{tgt_id})."

    def respond_friend_request(self, user_id: int, requester_id: int, accept: bool) -> tuple[bool, str]:
        uid = int(user_id)
        rid = int(requester_id)
        now = int(time.time())
        with self._lock:
            row = self._exec(
                "SELECT id FROM friendships WHERE requester_id = %s AND addressee_id = %s AND status = 'pending'",
                (rid, uid),
            ).fetchone()
            if not row:
                return False, "Không tìm thấy lời mời kết bạn."
            if accept:
                self._exec("UPDATE friendships SET status = 'accepted', updated_at = %s WHERE id = %s", (now, row["id"]))
                return True, "Đã chấp nhận lời mời kết bạn."
            self._exec("DELETE FROM friendships WHERE id = %s", (row["id"],))
            return True, "Đã từ chối lời mời kết bạn."

    def remove_friend(self, user_id: int, friend_id: int) -> bool:
        uid = int(user_id)
        fid = int(friend_id)
        with self._lock:
            cur = self._exec(
                "DELETE FROM friendships WHERE (requester_id = %s AND addressee_id = %s) OR (requester_id = %s AND addressee_id = %s)",
                (uid, fid, fid, uid),
            )
            return cur.rowcount > 0

    def list_friends_and_requests(self, user_id: int) -> dict:
        uid = int(user_id)
        with self._lock:
            rows = self._exec(
                """
                SELECT f.requester_id, f.addressee_id, f.status,
                       u.id AS peer_id, u.display_name,
                       COALESCE(p.rp, 0) AS rp,
                       COALESCE(p.band_estimate, 5.0) AS band_estimate,
                       COALESCE(p.wins, 0) AS wins
                FROM friendships f
                JOIN users u ON u.id = CASE WHEN f.requester_id = %s THEN f.addressee_id ELSE f.requester_id END
                LEFT JOIN ielts_rank_profiles p ON p.user_id = u.id
                WHERE (f.requester_id = %s OR f.addressee_id = %s) AND u.is_banned = 0
                ORDER BY f.updated_at DESC
                """,
                (uid, uid, uid),
            ).fetchall()
        friends, incoming, outgoing = [], [], []
        for r in rows:
            item = {
                "userId": int(r["peer_id"]),
                "displayName": str(r["display_name"] or "Học viên"),
                "rp": int(r["rp"]),
                "bandEstimate": float(r["band_estimate"]),
                "wins": int(r["wins"]),
            }
            if r["status"] == "accepted":
                friends.append(item)
            elif int(r["addressee_id"]) == uid:
                incoming.append(item)
            else:
                outgoing.append(item)
        return {"friends": friends, "incoming": incoming, "outgoing": outgoing}
