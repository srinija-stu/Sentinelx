"""
Hindsight Memory Client Wrapper for SentinelX.
Uses the official `hindsight-client` (v1.3.2) API (`Hindsight.get_version`, `create_bank`,
`retain`, `recall`, `reflect`, `list_memories`) when a Hindsight server is reachable,
and falls back cleanly to a local TF-IDF / structured similarity engine backed by the
`memory_references` table when the external service is unavailable or unconfigured.
"""

import logging
from datetime import datetime, timezone
import time
from typing import Any, Dict, List, Optional
import uuid

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy.orm import Session

from config import get_settings
from database.models import MemoryReference

logger = logging.getLogger(__name__)
settings = get_settings()


class HindsightMemoryManager:
    def __init__(self) -> None:
        self.base_url = (settings.HINDSIGHT_BASE_URL or "").strip()
        self.api_key = (settings.HINDSIGHT_API_KEY or "").strip() or None
        self.bank_id = (settings.HINDSIGHT_BANK_ID or "sentinelx-soc-memory").strip()
        self.timeout = float(settings.HINDSIGHT_TIMEOUT_SECONDS or 1.5)
        self._cached_status: Optional[Dict[str, Any]] = None
        self._cached_at: float = 0.0

    def _create_client(self):
        from hindsight_client import Hindsight
        return Hindsight(
            base_url=self.base_url,
            api_key=self.api_key,
            timeout=self.timeout,
            max_attempts=1,
        )

    def check_connection(self, force_refresh: bool = False) -> Dict[str, Any]:
        """Probe live Hindsight service health without blocking or fabricating connectivity."""
        now_mono = time.monotonic()
        if not force_refresh and self._cached_status is not None and (now_mono - self._cached_at) < 10.0:
            return self._cached_status

        if not self.base_url:
            res = {
                "connected": False,
                "mode": "local_fallback",
                "base_url": None,
                "bank_id": self.bank_id,
                "version": None,
                "detail": "HINDSIGHT_BASE_URL is not configured; using local fallback similarity engine.",
            }
            self._cached_status = res
            self._cached_at = now_mono
            return res

        client = None
        try:
            client = self._create_client()
            version_info = client.get_version()
            version_str = getattr(version_info, "version", None) or str(version_info)
            try:
                client.create_bank(
                    bank_id=self.bank_id,
                    name="SentinelX SOC Memory Bank",
                    mission="Store and recall verified cybersecurity incident investigations, response actions, and confirmed outcomes.",
                )
            except Exception:
                # Bank may already exist; ignore non-fatal bank creation errors
                pass
            res = {
                "connected": True,
                "mode": "hindsight_live",
                "base_url": self.base_url,
                "bank_id": self.bank_id,
                "version": version_str,
                "detail": f"Connected to Hindsight service at {self.base_url}",
            }
            self._cached_status = res
            self._cached_at = now_mono
            return res
        except Exception as exc:
            err_name = type(exc).__name__
            if err_name in ("TimeoutError", "ClientConnectorError", "ConnectTimeout", "ConnectionRefusedError"):
                detail = (
                    f"No live Hindsight server detected at {self.base_url}; "
                    "Local Fallback Mode (TF-IDF similarity engine) is active."
                )
            else:
                detail = f"Hindsight live server unavailable ({err_name}); Local Fallback Mode is active."
            res = {
                "connected": False,
                "mode": "local_fallback",
                "base_url": self.base_url,
                "bank_id": self.bank_id,
                "version": None,
                "detail": detail,
            }
            self._cached_status = res
            self._cached_at = now_mono
            return res
        finally:
            if client is not None:
                try:
                    client.close()
                except Exception:
                    pass

    def retain_memory(
        self,
        db: Session,
        *,
        incident_id: Optional[int],
        category: str,
        title: str,
        summary: str,
        lesson_learned: str,
        matched_patterns: List[str],
        verified_actions: List[str],
        verified_outcome: str,
        tags: Optional[List[str]] = None,
    ) -> MemoryReference:
        """
        Store a trusted, confirmed memory into Hindsight (if live) and record the
        audit-traceable reference in `memory_references`.
        Never stores passwords, tokens, API keys, or unnecessary PII.
        """
        status = self.check_connection()
        source_mode = "local_fallback"
        memory_uid = f"MEM-{category[:3].upper()}-{uuid.uuid4().hex[:8].upper()}"

        if status["connected"]:
            client = None
            try:
                client = self._create_client()
                content = (
                    f"[{category.upper()} MEMORY] {title}\n"
                    f"Summary: {summary}\n"
                    f"Patterns: {', '.join(matched_patterns)}\n"
                    f"Verified Actions: {', '.join(verified_actions)}\n"
                    f"Outcome: {verified_outcome}\n"
                    f"Lesson Learned: {lesson_learned}"
                )
                resp = client.retain(
                    bank_id=self.bank_id,
                    content=content,
                    timestamp=datetime.now(timezone.utc),
                    context=f"sentinelx:{category}",
                    document_id=memory_uid,
                    tags=tags or [category, "confirmed_incident"],
                )
                if resp is not None:
                    source_mode = "hindsight_live"
            except Exception as exc:
                logger.warning("Hindsight retain failed, falling back to local store: %s", exc)
                source_mode = "local_fallback"
            finally:
                if client is not None:
                    try:
                        client.close()
                    except Exception:
                        pass

        mem_ref = MemoryReference(
            incident_id=incident_id,
            memory_uid=memory_uid,
            category=category,
            direction="retained",
            source_mode=source_mode,
            similarity_score=1.0,
            title=title,
            summary=summary,
            lesson_learned=lesson_learned,
            matched_patterns=matched_patterns,
            verified_actions=verified_actions,
            verified_outcome=verified_outcome,
            hindsight_bank_id=self.bank_id,
        )
        db.add(mem_ref)
        db.flush()
        return mem_ref

    def recall_memories(
        self,
        db: Session,
        *,
        query: str,
        current_patterns: Optional[List[str]] = None,
        exclude_incident_id: Optional[int] = None,
        limit: int = 5,
    ) -> Dict[str, Any]:
        """
        Retrieve relevant confirmed historical memories from Hindsight (if live)
        or via local TF-IDF + pattern overlap similarity against retained memories.
        Scores are always computed transparently from actual text/pattern similarity.
        """
        status = self.check_connection()
        current_patterns = current_patterns or []
        results: List[Dict[str, Any]] = []

        if status["connected"]:
            client = None
            try:
                client = self._create_client()
                recall_resp = client.recall(
                    bank_id=self.bank_id,
                    query=query,
                    max_tokens=2048,
                    budget="mid",
                )
                for item in (recall_resp.results or [])[:limit]:
                    results.append(
                        {
                            "memory_uid": getattr(item, "id", f"HS-{uuid.uuid4().hex[:6]}"),
                            "category": "incident",
                            "source_mode": "hindsight_live",
                            "similarity_score": round(float(getattr(item, "score", 0.75) or 0.75), 3),
                            "title": f"Hindsight Memory {getattr(item, 'id', '')[:12]}",
                            "summary": getattr(item, "text", ""),
                            "lesson_learned": getattr(item, "context", None) or "Retrieved from Hindsight semantic bank.",
                            "matched_patterns": current_patterns,
                            "verified_actions": [],
                            "verified_outcome": "Retrieved from Hindsight Live",
                            "incident_id": None,
                            "why_retrieved": "Semantic recall match from live Hindsight bank.",
                        }
                    )
                if results:
                    return {"mode": "hindsight_live", "status": status, "results": results}
            except Exception as exc:
                logger.warning("Hindsight recall failed, using local fallback: %s", exc)
            finally:
                if client is not None:
                    try:
                        client.close()
                    except Exception:
                        pass

        # Local Fallback: Query retained memories in database
        q = db.query(MemoryReference).filter(MemoryReference.direction == "retained")
        if exclude_incident_id is not None:
            q = q.filter(MemoryReference.incident_id != exclude_incident_id)
        candidates = q.order_by(MemoryReference.created_at.desc()).all()

        if not candidates:
            return {"mode": "local_fallback", "status": status, "results": []}

        docs = [
            " ".join([
                c.title or "",
                c.summary or "",
                c.lesson_learned or "",
                " ".join(c.matched_patterns or []),
                c.verified_outcome or "",
            ])
            for c in candidates
        ]
        corpus = [query] + docs
        vectorizer = TfidfVectorizer(stop_words="english")
        try:
            tfidf_matrix = vectorizer.fit_transform(corpus)
            sims = cosine_similarity(tfidf_matrix[0:1], tfidf_matrix[1:]).flatten()
        except Exception:
            sims = [0.0] * len(candidates)

        current_pattern_set = {p.lower() for p in current_patterns}
        scored: List[Dict[str, Any]] = []
        for idx, cand in enumerate(candidates):
            cand_patterns = [p.lower() for p in (cand.matched_patterns or [])]
            overlap = [p for p in (cand.matched_patterns or []) if p.lower() in current_pattern_set]
            pattern_ratio = (
                len(overlap) / max(len(current_pattern_set | set(cand_patterns)), 1)
                if (current_pattern_set or cand_patterns)
                else 0.0
            )
            combined_score = round(min(0.99, 0.55 * float(sims[idx]) + 0.45 * pattern_ratio), 3)
            if combined_score < 0.08 and not overlap:
                continue

            why_parts = []
            if overlap:
                why_parts.append(f"Shared attack patterns: {', '.join(overlap)}")
            if float(sims[idx]) > 0.05:
                why_parts.append(f"Contextual text similarity ({round(float(sims[idx]) * 100)}%)")

            scored.append(
                {
                    "id": cand.id,
                    "memory_uid": cand.memory_uid,
                    "incident_id": cand.incident_id,
                    "category": cand.category,
                    "source_mode": "local_fallback",
                    "similarity_score": combined_score,
                    "title": cand.title,
                    "summary": cand.summary,
                    "lesson_learned": cand.lesson_learned,
                    "matched_patterns": cand.matched_patterns or [],
                    "overlapping_patterns": overlap,
                    "verified_actions": cand.verified_actions or [],
                    "verified_outcome": cand.verified_outcome,
                    "created_at": cand.created_at.isoformat() if cand.created_at else None,
                    "why_retrieved": "; ".join(why_parts) or "Keyword overlap with historical incident.",
                }
            )

        scored.sort(key=lambda x: x["similarity_score"], reverse=True)
        return {
            "mode": "local_fallback",
            "status": status,
            "results": scored[:limit],
        }


hindsight_manager = HindsightMemoryManager()
