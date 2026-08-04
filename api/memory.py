import os
import json
import sqlite3
import struct
import logging
import time
import asyncio
import numpy as np
from datetime import datetime, timezone
from typing import Optional, Tuple, List, Dict, Any

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "memory.db")
_model = None

logger = logging.getLogger(__name__)

# Filler and noise patterns that should NEVER enter L3 vector memory
NOISE_PATTERNS = frozenset([
    "hello", "hi", "hey", "good morning", "good evening", "good afternoon",
    "status report", "create task", "complete task", "who are you",
    "thanks", "thank you", "thanks friday", "ok", "okay", "got it", "cool", "sure"
])


def get_embedding_model():
    global _model
    if _model is None:
        try:
            from fastembed import TextEmbedding
            # BAAI/bge-small-en-v1.5 is 384-dimensional, highly optimized, runs purely on ONNX CPU
            _model = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")
            logger.info("Loaded fastembed BAAI/bge-small-en-v1.5 model for vector embeddings.")
        except Exception as e:
            logger.error(f"Failed to load fastembed: {e}")
    return _model


def get_db_connection():
    conn = sqlite3.connect(DB_PATH, timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA busy_timeout=10000;")
    try:
        import sqlite_vec
        conn.enable_load_extension(True)
        sqlite_vec.load(conn)
    except Exception:
        pass  # Fallback to in-memory Python vector similarity search if loading fails
    return conn


def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS conversations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            role TEXT NOT NULL,
            content TEXT NOT NULL
        );
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            category TEXT NOT NULL,
            content TEXT NOT NULL,
            importance INT DEFAULT 1,
            access_count INT DEFAULT 0,
            last_accessed DATETIME,
            embedding BLOB
        );
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            title TEXT NOT NULL,
            description TEXT,
            status TEXT DEFAULT 'pending',
            priority INT DEFAULT 1,
            due_date TEXT,
            completed_at DATETIME,
            plan_json TEXT,
            checklist_json TEXT,
            current_step_id INT,
            checkpoint_json TEXT
        );
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS tool_calls (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            tool_name TEXT NOT NULL,
            input_json TEXT,
            output_json TEXT,
            status TEXT DEFAULT 'success',
            duration_ms INT,
            triggered_by TEXT
        );
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS cron_jobs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            name TEXT NOT NULL,
            schedule TEXT NOT NULL,
            tool_name TEXT NOT NULL,
            input_json TEXT,
            enabled INT DEFAULT 1,
            last_run DATETIME,
            next_run DATETIME,
            run_count INT DEFAULT 0,
            consecutive_failures INT DEFAULT 0
        );
    """)

    # Migration for consecutive_failures column if upgrading existing DB
    try:
        cursor.execute("ALTER TABLE cron_jobs ADD COLUMN consecutive_failures INT DEFAULT 0;")
    except Exception:
        pass

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS pending_alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            alert_type TEXT NOT NULL DEFAULT 'task_reminder',
            message TEXT NOT NULL,
            due_at TEXT NOT NULL,
            created_at TEXT NOT NULL,
            delivered_at TEXT,
            status TEXT NOT NULL DEFAULT 'pending',
            source_id INTEGER,
            source_type TEXT DEFAULT 'task',
            priority INT DEFAULT 1,
            proactive INT DEFAULT 0
        );
    """)

    # Migration for proactive column if upgrading existing DB
    try:
        cursor.execute("ALTER TABLE pending_alerts ADD COLUMN proactive INT DEFAULT 0;")
    except Exception:
        pass

    # Index for fast pending alert lookup
    try:
        cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_pending_alerts_status_due_at 
            ON pending_alerts(status, due_at, priority DESC)
        """)
    except Exception:
        pass

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS archived_conversations (
            id INTEGER PRIMARY KEY,
            timestamp DATETIME,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            archived_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS archived_tool_calls (
            id INTEGER PRIMARY KEY,
            created_at DATETIME,
            tool_name TEXT NOT NULL,
            input_json TEXT,
            output_json TEXT,
            status TEXT,
            duration_ms INT,
            triggered_by TEXT,
            archived_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS archived_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            original_id INT,
            archived_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            category TEXT NOT NULL,
            content TEXT NOT NULL,
            importance INT DEFAULT 1,
            access_count INT DEFAULT 0
        );
    """)

    # Create FTS5 Virtual Table for Notes
    cursor.execute("""
        CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
            content,
            category,
            content='notes',
            content_rowid='id'
        );
    """)

    # Create Triggers for Automatic FTS Index Updates
    cursor.execute("""
        CREATE TRIGGER IF NOT EXISTS notes_ai AFTER INSERT ON notes BEGIN
            INSERT INTO notes_fts(rowid, content, category) VALUES (new.id, new.content, new.category);
        END;
    """)
    cursor.execute("""
        CREATE TRIGGER IF NOT EXISTS notes_ad AFTER DELETE ON notes BEGIN
            INSERT INTO notes_fts(notes_fts, rowid, content, category) VALUES('delete', old.id, old.content, old.category);
        END;
    """)
    cursor.execute("""
        CREATE TRIGGER IF NOT EXISTS notes_au AFTER UPDATE ON notes BEGIN
            INSERT INTO notes_fts(notes_fts, rowid, content, category) VALUES('delete', old.id, old.content, old.category);
            INSERT INTO notes_fts(rowid, content, category) VALUES (new.id, new.content, new.category);
        END;
    """)

    # Migrate old 'memories' table if it exists
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='memories';")
    if cursor.fetchone():
        logger.info("[DB Migration] Found old 'memories' table. Migrating to 'notes'...")
        try:
            cursor.execute("SELECT id, timestamp, category, fact, importance, access_count, last_recalled, embedding FROM memories;")
            rows = cursor.fetchall()
            for r in rows:
                created_at = str(r["timestamp"]) if r["timestamp"] else datetime.now(timezone.utc).isoformat()
                last_acc = str(r["last_recalled"]) if r["last_recalled"] else None
                cursor.execute("""
                    INSERT OR IGNORE INTO notes (id, created_at, updated_at, category, content, importance, access_count, last_accessed, embedding)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (r["id"], created_at, created_at, r["category"], r["fact"], r["importance"] or 1, r["access_count"] or 0, last_acc, r["embedding"]))
            cursor.execute("INSERT INTO notes_fts(notes_fts) VALUES('rebuild');")
            cursor.execute("DROP TABLE memories;")
            logger.info("[DB Migration] Migration complete. Dropped old 'memories' table.")
        except Exception as e:
            logger.error(f"[DB Migration] Migration error: {e}")

    # Recreate vec_memories virtual table for sqlite-vec targeting notes.id
    try:
        cursor.execute("DROP TABLE IF EXISTS vec_memories;")
        cursor.execute("CREATE VIRTUAL TABLE IF NOT EXISTS vec_memories USING vec0(note_id INTEGER PRIMARY KEY, embedding float[384]);")
        cursor.execute("SELECT id, embedding FROM notes WHERE embedding IS NOT NULL;")
        n_rows = cursor.fetchall()
        for nr in n_rows:
            if nr["embedding"]:
                try:
                    cursor.execute("INSERT OR REPLACE INTO vec_memories(note_id, embedding) VALUES (?, ?)", (nr["id"], nr["embedding"]))
                except Exception:
                    pass
    except Exception as e:
        logger.warning(f"sqlite-vec table setup notice: {e}")

    # Schema migration helper for tasks table columns
    for col, col_type in [
        ("description", "TEXT"), ("updated_at", "DATETIME"), ("completed_at", "DATETIME"), ("created_at", "DATETIME"),
        ("plan_json", "TEXT"), ("checklist_json", "TEXT"), ("current_step_id", "INT"), ("checkpoint_json", "TEXT")
    ]:
        try:
            cursor.execute(f"ALTER TABLE tasks ADD COLUMN {col} {col_type};")
        except Exception:
            pass

    conn.commit()
    conn.close()


# ── L1: SEMANTIC QUERY CACHE (In-Memory Vector LRU Cache) ───────────────────

class SemanticCache:
    """
    In-memory semantic cache using vector embeddings.
    If a user prompt is semantically similar (>0.90 cosine similarity) to a 
    previously answered prompt, serves the cached text/audio in < 3ms.
    """
    def __init__(self, max_size: int = 100, similarity_threshold: float = 0.90):
        self.max_size = max_size
        self.threshold = similarity_threshold
        self.entries: List[Dict[str, Any]] = []

    def get(self, query_text: str) -> Tuple[bool, str, bytes]:
        if not query_text.strip() or not self.entries:
            return False, "", b""

        q_vec_list = get_embedding(query_text)
        q_vec = np.array(q_vec_list, dtype=np.float32)
        q_norm = np.linalg.norm(q_vec)
        if q_norm == 0:
            return False, "", b""

        best_score = 0.0
        best_entry = None

        for entry in self.entries:
            db_vec = entry['vector']
            db_norm = entry['norm']
            if db_norm == 0:
                continue
            sim = float(np.dot(q_vec, db_vec) / (q_norm * db_norm))
            if sim > best_score:
                best_score = sim
                best_entry = entry

        if best_entry and best_score >= self.threshold:
            logger.info(f"[L1 Semantic Cache Hit] Similarity: {best_score:.3f} for query: '{query_text[:40]}'")
            return True, best_entry['reply'], best_entry['audio']

        return False, "", b""

    def put(self, query_text: str, reply_text: str, audio_bytes: bytes = b""):
        if not query_text.strip() or not reply_text.strip():
            return
        
        q_vec_list = get_embedding(query_text)
        q_vec = np.array(q_vec_list, dtype=np.float32)
        q_norm = float(np.linalg.norm(q_vec))

        if len(self.entries) >= self.max_size:
            self.entries.pop(0)

        self.entries.append({
            'query': query_text,
            'vector': q_vec,
            'norm': q_norm,
            'reply': reply_text,
            'audio': audio_bytes,
            'timestamp': time.time()
        })


# Global L1 Semantic Cache Instance
semantic_cache = SemanticCache(max_size=100, similarity_threshold=0.90)


# ── L2: WORKING MEMORY (Sliding Window Buffer) ──────────────────────────────

class WorkingMemory:
    """In-memory sliding window buffer of recent conversation turns for instant context."""
    def __init__(self, capacity: int = 10):
        self.capacity = capacity
        self.turns: List[Dict[str, str]] = []

    def add(self, role: str, content: str):
        if len(self.turns) >= self.capacity * 2:
            self.turns.pop(0)
        self.turns.append({"role": role, "content": content})

    def get_context_window(self) -> str:
        if not self.turns:
            return ""
        lines = [f"{t['role'].capitalize()}: {t['content']}" for t in self.turns[-6:]]
        return "Recent Conversation History:\n" + "\n".join(lines)


# Global L2 Working Memory Instance
working_memory = WorkingMemory(capacity=10)


# ── EMBEDDINGS & NOISE FILTERING ──────────────────────────────────────────

def get_embedding(text: str) -> list[float]:
    if not text.strip():
        return [0.0] * 384
    try:
        model = get_embedding_model()
        if model is None:
            return [0.0] * 384
        embeddings = list(model.embed([text]))
        return embeddings[0].tolist()
    except Exception as e:
        logger.error(f"Embedding generation failed: {e}")
        return [0.0] * 384


def is_noise_or_filler(text: str) -> bool:
    """Check if the text is trivial noise, greeting, or command that should be excluded from memory."""
    clean = text.lower().strip(" \t\n\r!?.")
    if not clean or len(clean) < 8:
        return True
    if clean in NOISE_PATTERNS:
        return True
    return False


# ── SEARCH LAYER (FTS5, VECTOR & HYBRID SEARCH) ─────────────────────────

def sanitize_fts_query(query: str) -> str:
    query = query.strip()
    if not query:
        return ""
    tokens = query.split()
    quoted_tokens = []
    for token in tokens:
        t = token.strip('\'"?,.!')
        if t:
            t_escaped = t.replace('"', '""')
            quoted_tokens.append(f'"{t_escaped}"')
    return " ".join(quoted_tokens)


def search_fts(query: str, limit: int = 5) -> List[Dict[str, Any]]:
    """Exact keyword matching (IPs, filenames, CVE IDs, error codes) using SQLite FTS5."""
    clean_q = sanitize_fts_query(query)
    if not clean_q:
        return []

    conn = get_db_connection()
    cursor = conn.cursor()
    rows = []

    try:
        cursor.execute("""
            SELECT n.id, n.created_at, n.updated_at, n.category, n.content, n.importance, n.access_count, n.last_accessed
            FROM notes_fts f
            JOIN notes n ON f.rowid = n.id
            WHERE notes_fts MATCH ?
            ORDER BY rank
            LIMIT ?
        """, (clean_q, limit))
        rows = cursor.fetchall()
    except Exception as e:
        logger.warning(f"FTS search error for query '{query}': {e}")

    # Fallback to OR matching if AND/phrase yielded 0 results
    if not rows:
        tokens = clean_q.split()
        if len(tokens) > 1:
            or_q = " OR ".join(tokens)
            try:
                cursor.execute("""
                    SELECT n.id, n.created_at, n.updated_at, n.category, n.content, n.importance, n.access_count, n.last_accessed
                    FROM notes_fts f
                    JOIN notes n ON f.rowid = n.id
                    WHERE notes_fts MATCH ?
                    ORDER BY rank
                    LIMIT ?
                """, (or_q, limit))
                rows = cursor.fetchall()
            except Exception as e:
                logger.warning(f"FTS OR fallback search error for query '{query}': {e}")

    conn.close()

    return [
        {
            "id": r["id"],
            "created_at": str(r["created_at"]),
            "updated_at": str(r["updated_at"]),
            "category": r["category"],
            "content": r["content"],
            "importance": r["importance"],
            "access_count": r["access_count"],
            "last_accessed": str(r["last_accessed"]) if r["last_accessed"] else None
        }
        for r in rows
    ]


def search_vector(query_text: str, limit: int = 10) -> List[Dict[str, Any]]:
    """Vector similarity search using fastembed 384d vectors."""
    query_vector = get_embedding(query_text)
    if not query_vector:
        return []

    conn = get_db_connection()
    cursor = conn.cursor()
    matched_notes = []

    # 1. Try sqlite-vec
    try:
        packed_query = struct.pack("384f", *query_vector)
        cursor.execute("""
            SELECT n.id, n.created_at, n.updated_at, n.category, n.content, n.importance, n.access_count, n.last_accessed
            FROM vec_memories v
            JOIN notes n ON v.note_id = n.id
            WHERE v.embedding MATCH ? AND k = ?
            ORDER BY distance
        """, (packed_query, limit))
        rows = cursor.fetchall()
        if rows:
            matched_notes = [
                {
                    "id": r["id"],
                    "created_at": str(r["created_at"]),
                    "updated_at": str(r["updated_at"]),
                    "category": r["category"],
                    "content": r["content"],
                    "importance": r["importance"],
                    "access_count": r["access_count"],
                    "last_accessed": str(r["last_accessed"]) if r["last_accessed"] else None
                }
                for r in rows
            ]
    except Exception:
        pass

    # 2. Fallback to NumPy Cosine Similarity
    if not matched_notes:
        cursor.execute("SELECT id, created_at, updated_at, category, content, importance, access_count, last_accessed, embedding FROM notes")
        rows = cursor.fetchall()

        if rows:
            scored = []
            q_vec = np.array(query_vector, dtype=np.float32)
            q_norm = np.linalg.norm(q_vec)

            if q_norm > 0:
                for r in rows:
                    blob = r["embedding"]
                    if not blob:
                        continue
                    try:
                        db_vec = np.frombuffer(blob, dtype=np.float32)
                        if len(db_vec) != 384:
                            continue
                        db_norm = np.linalg.norm(db_vec)
                        if db_norm == 0:
                            continue
                        sim = float(np.dot(q_vec, db_vec) / (q_norm * db_norm))
                        scored.append((sim, r))
                    except Exception:
                        continue

                scored.sort(key=lambda x: x[0], reverse=True)
                for score, r in scored[:limit]:
                    if score >= 0.35:
                        matched_notes.append({
                            "id": r["id"],
                            "created_at": str(r["created_at"]),
                            "updated_at": str(r["updated_at"]),
                            "category": r["category"],
                            "content": r["content"],
                            "importance": r["importance"],
                            "access_count": r["access_count"],
                            "last_accessed": str(r["last_accessed"]) if r["last_accessed"] else None
                        })

    conn.close()
    return matched_notes


def hybrid_search(query_text: str, limit: int = 5) -> List[Dict[str, Any]]:
    """Hybrid search combining FTS5 exact matching and vector similarity using Reciprocal Rank Fusion (RRF)."""
    fts_results = search_fts(query_text, limit=limit * 2)
    vec_results = search_vector(query_text, limit=limit * 2)

    rrf_scores = {}
    note_objects = {}

    for rank, item in enumerate(fts_results):
        nid = item["id"]
        rrf_scores[nid] = rrf_scores.get(nid, 0.0) + (1.0 / (60.0 + rank))
        note_objects[nid] = item

    for rank, item in enumerate(vec_results):
        nid = item["id"]
        rrf_scores[nid] = rrf_scores.get(nid, 0.0) + (1.0 / (60.0 + rank))
        note_objects[nid] = item

    sorted_ids = sorted(rrf_scores.keys(), key=lambda x: rrf_scores[x], reverse=True)
    top_ids = sorted_ids[:limit]

    if top_ids:
        now = datetime.now(timezone.utc).isoformat()
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            placeholders = ",".join(["?"] * len(top_ids))
            cursor.execute(
                f"UPDATE notes SET access_count = access_count + 1, last_accessed = ? WHERE id IN ({placeholders})",
                [now] + top_ids
            )
            conn.commit()
            conn.close()
        except Exception as e:
            logger.warning(f"Failed to update access count in hybrid_search: {e}")

    return [note_objects[nid] for nid in top_ids]


def search_relevant_memories(query_text: str, limit: int = 3) -> list[str]:
    """Return matching note contents for query context string generation."""
    notes = hybrid_search(query_text, limit=limit)
    return [n["content"] for n in notes]


def upsert_semantic_memory(content: str = None, category: str = "user_fact", importance: int = 1, fact: str = None):
    """
    Deduplicated Note Upsert:
    If a semantically similar note exists (>0.85 similarity), overwrites/updates existing row.
    Otherwise, inserts a new row into `notes`.
    """
    target_content = content or fact
    if not target_content or is_noise_or_filler(target_content):
        return

    embedding = get_embedding(target_content)
    blob_data = struct.pack(f"{len(embedding)}f", *embedding)
    now = datetime.now(timezone.utc).isoformat()

    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT id, content, embedding, access_count FROM notes")
    rows = cursor.fetchall()

    q_vec = np.array(embedding, dtype=np.float32)
    q_norm = np.linalg.norm(q_vec)

    best_match_id = None
    best_similarity = 0.0

    if q_norm > 0 and rows:
        for r in rows:
            db_blob = r["embedding"]
            if not db_blob:
                continue
            try:
                db_vec = np.frombuffer(db_blob, dtype=np.float32)
                if len(db_vec) != 384:
                    continue
                db_norm = np.linalg.norm(db_vec)
                if db_norm == 0:
                    continue
                sim = float(np.dot(q_vec, db_vec) / (q_norm * db_norm))
                if sim > best_similarity:
                    best_similarity = sim
                    best_match_id = r["id"]
            except Exception:
                continue

    if best_match_id and best_similarity >= 0.85:
        logger.info(f"[Note Deduplication] Overwriting note #{best_match_id} (Similarity: {best_similarity:.3f}) with: '{target_content}'")
        cursor.execute("""
            UPDATE notes 
            SET content = ?, updated_at = ?, category = ?, importance = ?, embedding = ?, access_count = access_count + 1 
            WHERE id = ?
        """, (target_content, now, category, importance, blob_data, best_match_id))
        try:
            cursor.execute("INSERT OR REPLACE INTO vec_memories(note_id, embedding) VALUES (?, ?)", (best_match_id, blob_data))
        except Exception:
            pass
    else:
        cursor.execute("""
            INSERT INTO notes (created_at, updated_at, category, content, importance, access_count, embedding) 
            VALUES (?, ?, ?, ?, ?, 1, ?)
        """, (now, now, category, target_content, importance, blob_data))
        row_id = cursor.lastrowid
        try:
            cursor.execute("INSERT OR REPLACE INTO vec_memories(note_id, embedding) VALUES (?, ?)", (row_id, blob_data))
        except Exception:
            pass
        logger.info(f"[Note Inserted] ID #{row_id}: '{target_content}'")

    conn.commit()
    conn.close()


def auto_extract_user_facts(user_text: str):
    """Simple rule-based pattern extractor to automatically save user facts into vector memory."""
    text_lower = user_text.lower()
    patterns = ["my name is ", "i am a ", "i like ", "i work at ", "i prefer ", "my favorite "]
    for pat in patterns:
        if pat in text_lower:
            upsert_semantic_memory(content=user_text, category="user_preference", importance=2)
            break


def prune_and_archive_stale_memories(days_unused: int = 30) -> int:
    """
    Garbage Collector / Archival Job:
    Moves low-importance (importance=1) notes with 0 accesses older than days_unused into archived_notes table.
    """
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
        INSERT INTO archived_notes (original_id, category, content, importance, access_count)
        SELECT id, category, content, importance, access_count
        FROM notes
        WHERE importance = 1 AND access_count = 0 
          AND julianday('now') - julianday(created_at) > ?
    """, (days_unused,))

    archived_count = cursor.rowcount

    if archived_count > 0:
        cursor.execute("""
            DELETE FROM notes
            WHERE importance = 1 AND access_count = 0 
              AND julianday('now') - julianday(created_at) > ?
        """, (days_unused,))
        conn.commit()
        logger.info(f"[Memory Archival GC] Archived {archived_count} stale notes.")

    conn.close()
    return archived_count


# ── NON-BLOCKING BACKGROUND MAINTENANCE ──────────────────────────────────

async def background_memory_maintenance(user_text: str, assistant_reply: str):
    try:
        if user_text:
            working_memory.add("user", user_text)
            auto_extract_user_facts(user_text)
        if assistant_reply:
            working_memory.add("assistant", assistant_reply)

        conn = get_db_connection()
        cursor = conn.cursor()
        now = datetime.now(timezone.utc).isoformat()
        if user_text:
            cursor.execute(
                "INSERT INTO conversations (timestamp, role, content) VALUES (?, ?, ?)",
                (now, "user", user_text)
            )
        if assistant_reply:
            cursor.execute(
                "INSERT INTO conversations (timestamp, role, content) VALUES (?, ?, ?)",
                (now, "assistant", assistant_reply)
            )
        conn.commit()
        conn.close()
    except Exception as e:
        logger.error(f"Background memory maintenance error: {e}")


def get_memory_context_string(query_text: str) -> str:
    sections = []

    wm_context = working_memory.get_context_window()
    if wm_context:
        sections.append(wm_context)

    relevant_notes = hybrid_search(query_text, limit=3)
    if relevant_notes:
        mem_lines = "\n".join([f"- {n['content']}" for n in relevant_notes])
        sections.append(f"Relevant Notes & User Memory:\n{mem_lines}")

    active_tasks = get_active_tasks()
    if active_tasks:
        task_lines = []
        for t in active_tasks:
            due = f" (Due: {t['due_date']})" if t.get('due_date') else ""
            task_lines.append(f"- [{t['id']}] {t['title']} (Priority: {t['priority']}{due})")
        sections.append("Pending Tasks:\n" + "\n".join(task_lines))

    if not sections:
        return ""
    return "System Memory Context:\n" + "\n\n".join(sections)


# ── L4: PERSISTENT DATABASE STORAGE, TASKS, TOOL CALLS & CRON JOBS ───────

def add_task(title: str, description: str = None, priority: int = 1, due_date: str = None) -> int:
    conn = get_db_connection()
    cursor = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    cursor.execute("""
        INSERT INTO tasks (created_at, updated_at, title, description, status, priority, due_date)
        VALUES (?, ?, ?, ?, 'pending', ?, ?)
    """, (now, now, title, description, priority, due_date))
    task_id = cursor.lastrowid

    # Auto-create pending alert if due_date is set and in the future
    if due_date:
        try:
            due_dt = datetime.fromisoformat(due_date)
            if due_dt > datetime.now(timezone.utc):
                alert_message = f"Task '{title}' is due on {due_dt.strftime('%A, %B %d at %I:%M %p')}"
                cursor.execute("""
                    INSERT INTO pending_alerts (alert_type, message, due_at, created_at, source_id, source_type, priority, status, proactive)
                    VALUES (?, ?, ?, ?, ?, 'task', ?, 'pending', 1)
                """, ('task_reminder', alert_message, due_date, now, task_id, priority))
        except Exception:
            pass

    conn.commit()
    conn.close()
    return task_id


def create_plan_task(title: str, steps: list, priority: int = 1, checkpoint_json: str = None) -> dict:
    """
    Inserts a task row with initial checklist_json and optional checkpoint_json.
    Returns created task dict with task_id.
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    
    checklist = []
    for idx, s in enumerate(steps, start=1):
        if isinstance(s, dict):
            step_id = s.get("step_id", idx)
            step_title = s.get("title") or s.get("description") or f"Step {step_id}"
            step_status = s.get("status", "pending")
            entry = {
                "step_id": step_id,
                "title": step_title,
                "status": step_status,
            }
            if s.get("action_type"):
                entry["action_type"] = s["action_type"]
            checklist.append(entry)
        else:
            checklist.append({
                "step_id": idx,
                "title": str(s),
                "status": "pending"
            })

    plan_json = json.dumps(steps if isinstance(steps, list) else checklist)
    checklist_json = json.dumps(checklist)
    current_step_id = checklist[0]["step_id"] if checklist else None

    cursor.execute("""
        INSERT INTO tasks (created_at, updated_at, title, description, status, priority, plan_json, checklist_json, current_step_id, checkpoint_json)
        VALUES (?, ?, ?, ?, 'in_progress', ?, ?, ?, ?, ?)
    """, (now, now, title, title, priority, plan_json, checklist_json, current_step_id, checkpoint_json))
    
    task_id = cursor.lastrowid
    conn.commit()
    conn.close()

    parsed_checkpoint = None
    if checkpoint_json:
        try:
            parsed_checkpoint = json.loads(checkpoint_json)
        except Exception:
            parsed_checkpoint = checkpoint_json

    return {
        "task_id": task_id,
        "id": task_id,
        "title": title,
        "description": title,
        "status": "in_progress",
        "priority": priority,
        "plan_json": plan_json,
        "checklist_json": checklist_json,
        "checkpoint_json": checkpoint_json,
        "checkpoint": parsed_checkpoint,
        "current_step_id": current_step_id,
        "checklist": checklist,
        "created_at": now,
        "updated_at": now
    }


def update_task_checkpoint(task_id: int, checkpoint_json: str):
    """Updates checkpoint_json column for a given task ID."""
    conn = get_db_connection()
    cursor = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    cursor.execute("""
        UPDATE tasks
        SET checkpoint_json = ?, updated_at = ?
        WHERE id = ?
    """, (checkpoint_json, now, task_id))
    conn.commit()
    conn.close()


def update_task_checklist(task_id: int, checklist: list, current_step_id: int = None, status: str = None):
    """
    Updates checklist_json, current_step_id, status, and updated_at.
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    checklist_json = json.dumps(checklist)
    
    if status is None:
        if checklist and all(step.get("status") == "completed" for step in checklist):
            status = "completed"
        else:
            status = "in_progress"
    
    completed_at = now if status == "completed" else None

    if completed_at:
        cursor.execute("""
            UPDATE tasks
            SET checklist_json = ?, current_step_id = ?, status = ?, updated_at = ?, completed_at = ?
            WHERE id = ?
        """, (checklist_json, current_step_id, status, now, completed_at, task_id))
    else:
        cursor.execute("""
            UPDATE tasks
            SET checklist_json = ?, current_step_id = ?, status = ?, updated_at = ?
            WHERE id = ?
        """, (checklist_json, current_step_id, status, now, task_id))
    
    conn.commit()
    conn.close()


def pop_completed_task_notifications() -> list[dict]:
    """Retrieves tasks completed recently and marks them as notified."""
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        # Migration for notified column
        cursor.execute("ALTER TABLE tasks ADD COLUMN notified INT DEFAULT 0;")
    except Exception:
        pass

    cursor.execute("""
        SELECT id, title, completed_at FROM tasks
        WHERE status = 'completed' AND (notified IS NULL OR notified = 0)
        ORDER BY id DESC LIMIT 5
    """)
    rows = cursor.fetchall()
    completed = []
    for r in rows:
        completed.append({"id": r["id"], "title": r["title"], "completed_at": r["completed_at"]})
        cursor.execute("UPDATE tasks SET notified = 1 WHERE id = ?", (r["id"],))
    
    conn.commit()
    conn.close()
    return completed


def get_task_status_by_query(query: str) -> Optional[dict]:
    """
    Searches tasks table for matching task title/description.
    Returns task dict formatted with active checklist status.
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM tasks ORDER BY updated_at DESC, id DESC")
    rows = cursor.fetchall()
    conn.close()

    if not rows:
        return None

    query_lower = query.lower()
    stop_words = {"where", "are", "we", "on", "the", "task", "tasks", "for", "status", "of", "what", "is", "about", "a", "an", "in", "to", "my", "show", "check", "get", "me"}
    tokens = [w.strip("?,.!") for w in query_lower.split() if w.strip("?,.!") and w.strip("?,.!") not in stop_words]

    best_row = None
    best_score = 0

    for r in rows:
        title_desc = f"{r['title'] or ''} {r['description'] or ''}".lower()
        score = sum(1 for token in tokens if token in title_desc)
        if score > best_score:
            best_score = score
            best_row = r

    if best_row is None and rows:
        best_row = rows[0]

    checklist = []
    if best_row["checklist_json"]:
        try:
            checklist = json.loads(best_row["checklist_json"])
        except Exception:
            checklist = []

    plan = []
    if best_row["plan_json"]:
        try:
            plan = json.loads(best_row["plan_json"])
        except Exception:
            plan = []

    checkpoint = None
    if best_row["checkpoint_json"]:
        try:
            checkpoint = json.loads(best_row["checkpoint_json"])
        except Exception:
            checkpoint = best_row["checkpoint_json"]

    return {
        "id": best_row["id"],
        "task_id": best_row["id"],
        "title": best_row["title"],
        "description": best_row["description"],
        "status": best_row["status"],
        "priority": best_row["priority"],
        "current_step_id": best_row["current_step_id"],
        "checklist_json": best_row["checklist_json"],
        "plan_json": best_row["plan_json"],
        "checkpoint_json": best_row["checkpoint_json"],
        "checklist": checklist,
        "plan": plan,
        "checkpoint": checkpoint,
        "created_at": str(best_row["created_at"]),
        "updated_at": str(best_row["updated_at"]) if best_row["updated_at"] else None,
    }


def get_task_by_id(task_id: int) -> Optional[dict]:
    """Fetch task dictionary by ID."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM tasks WHERE id = ?", (task_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    return dict(row)


def get_active_tasks() -> list[dict]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, created_at, updated_at, title, description, status, priority, due_date, completed_at, plan_json, checklist_json, current_step_id, checkpoint_json
        FROM tasks 
        WHERE status != 'completed' 
        ORDER BY priority DESC, id ASC
    """)
    rows = cursor.fetchall()
    conn.close()
    result = []
    for row in rows:
        checklist = []
        if row["checklist_json"]:
            try:
                checklist = json.loads(row["checklist_json"])
            except Exception:
                pass
        result.append({
            "id": row["id"],
            "task_id": row["id"],
            "created_at": str(row["created_at"]),
            "updated_at": str(row["updated_at"]) if row["updated_at"] else None,
            "title": row["title"],
            "description": row["description"],
            "status": row["status"],
            "priority": row["priority"],
            "due_date": row["due_date"],
            "completed_at": str(row["completed_at"]) if row["completed_at"] else None,
            "plan_json": row["plan_json"],
            "checklist_json": row["checklist_json"],
            "current_step_id": row["current_step_id"],
            "checkpoint_json": row["checkpoint_json"],
            "checklist": checklist
        })
    return result


def complete_task(task_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    cursor.execute("""
        UPDATE tasks 
        SET status = 'completed', completed_at = ?, updated_at = ? 
        WHERE id = ?
    """, (now, now, task_id))
    conn.commit()
    conn.close()


def cancel_task(task_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    cursor.execute("""
        UPDATE tasks 
        SET status = 'cancelled', updated_at = ? 
        WHERE id = ?
    """, (now, task_id))
    conn.commit()
    conn.close()


def get_pending_alerts(limit: int = 2, proactive_only: bool = False) -> list[dict]:
    """
    Returns pending alerts that are due now or overdue.
    Ordered by priority DESC, then due_at ASC (most urgent first).
    If proactive_only=True, only returns alerts with proactive=1.
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    try:
        if proactive_only:
            cursor.execute("""
                SELECT id, alert_type, message, due_at, source_id, source_type, priority
                FROM pending_alerts
                WHERE status = 'pending' AND due_at <= ? AND proactive = 1
                ORDER BY priority DESC, due_at ASC
                LIMIT ?
            """, (now, limit))
        else:
            cursor.execute("""
                SELECT id, alert_type, message, due_at, source_id, source_type, priority
                FROM pending_alerts
                WHERE status = 'pending' AND due_at <= ?
                ORDER BY priority DESC, due_at ASC
                LIMIT ?
            """, (now, limit))
        rows = cursor.fetchall()
    except Exception:
        rows = []
    conn.close()
    return [dict(r) for r in rows]


def mark_alert_delivered(alert_id: int) -> None:
    """Marks an alert as delivered with the current timestamp."""
    conn = get_db_connection()
    cursor = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    cursor.execute("""
        UPDATE pending_alerts 
        SET status = 'delivered', delivered_at = ? 
        WHERE id = ? AND status = 'pending'
    """, (now, alert_id))
    conn.commit()
    conn.close()


def create_pending_alert(alert_type: str, message: str, due_at: str, source_id: int | None = None, source_type: str = 'task', priority: int = 1, proactive: int = 0) -> int:
    """Creates a new pending alert row. Returns the alert ID."""
    conn = get_db_connection()
    cursor = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    cursor.execute("""
        INSERT INTO pending_alerts (alert_type, message, due_at, created_at, source_id, source_type, priority, status, proactive)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    """, (alert_type, message, due_at, now, source_id, source_type, priority, proactive))
    alert_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return alert_id


def delete_task(task_id: int) -> bool:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM tasks WHERE id = ?;", (task_id,))
    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted


def clear_all_tasks(completed_only: bool = False) -> int:
    conn = get_db_connection()
    cursor = conn.cursor()
    if completed_only:
        cursor.execute("DELETE FROM tasks WHERE status IN ('completed', 'cancelled');")
    else:
        cursor.execute("DELETE FROM tasks;")
    count = cursor.rowcount
    conn.commit()
    conn.close()
    return count


def get_recent_memories(limit: int = 10) -> list[dict]:
    """Returns recent notes."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, created_at, updated_at, category, content, importance, access_count, last_accessed 
        FROM notes 
        ORDER BY id DESC 
        LIMIT ?
    """, (limit,))
    rows = cursor.fetchall()
    conn.close()
    return [
        {
            "id": row["id"],
            "created_at": str(row["created_at"]),
            "updated_at": str(row["updated_at"]),
            "category": row["category"],
            "content": row["content"],
            "importance": row["importance"],
            "access_count": row["access_count"],
            "last_accessed": str(row["last_accessed"]) if row["last_accessed"] else None
        }
        for row in rows
    ]


def get_recent_conversations(limit: int = 20) -> list[dict]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, timestamp, role, content 
        FROM conversations 
        ORDER BY id DESC 
        LIMIT ?
    """, (limit,))
    rows = cursor.fetchall()
    conn.close()
    return [
        {
            "id": row["id"],
            "timestamp": str(row["timestamp"]),
            "role": row["role"],
            "content": row["content"]
        }
        for row in rows
    ]


def log_tool_call(tool_name: str, input_json: str = None, output_json: str = None, status: str = "success", duration_ms: int = 0, triggered_by: str = None) -> int:
    conn = get_db_connection()
    cursor = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    cursor.execute("""
        INSERT INTO tool_calls (created_at, tool_name, input_json, output_json, status, duration_ms, triggered_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (now, tool_name, input_json, output_json, status, duration_ms, triggered_by))
    tc_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return tc_id


def prune_and_archive_old_logs(days: int = 90) -> dict:
    """
    Archives conversations and tool_calls older than `days` into cold storage tables
    (archived_conversations, archived_tool_calls) and purges active tables.
    """
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        days_str = f"-{days} days"
        
        # Archive conversations
        cursor.execute("""
            INSERT INTO archived_conversations (id, timestamp, role, content)
            SELECT id, timestamp, role, content FROM conversations
            WHERE timestamp < datetime('now', ?)
        """, (days_str,))
        conv_archived = cursor.rowcount
        
        cursor.execute("DELETE FROM conversations WHERE timestamp < datetime('now', ?)", (days_str,))
        
        # Archive tool_calls
        cursor.execute("""
            INSERT INTO archived_tool_calls (id, created_at, tool_name, input_json, output_json, status, duration_ms, triggered_by)
            SELECT id, created_at, tool_name, input_json, output_json, status, duration_ms, triggered_by FROM tool_calls
            WHERE created_at < datetime('now', ?)
        """, (days_str,))
        tool_archived = cursor.rowcount
        
        cursor.execute("DELETE FROM tool_calls WHERE created_at < datetime('now', ?)", (days_str,))
        
        conn.commit()
        
        try:
            cursor.execute("VACUUM")
        except Exception:
            pass
            
        logger.info(f"Log Pruning: Archived {conv_archived} conversations and {tool_archived} tool calls older than {days} days.")
        return {
            "archived_conversations": conv_archived,
            "archived_tool_calls": tool_archived
        }
    finally:
        conn.close()
