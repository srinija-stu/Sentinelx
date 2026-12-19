"""Google Gemini integration wrapper with transparent fallback when API key is absent."""

import json
import logging
from typing import Any, Dict, Optional

from config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class GeminiService:
    """Provides structured AI synthesis via google-genai when GEMINI_API_KEY is configured."""

    def __init__(self) -> None:
        self.api_key = (settings.GEMINI_API_KEY or "").strip()
        self.model = settings.GEMINI_MODEL
        self._client = None

        if self.api_key:
            try:
                from google import genai
                self._client = genai.Client(api_key=self.api_key)
            except Exception as exc:
                logger.warning("Failed to initialize Google GenAI client: %s", exc)
                self._client = None

    @property
    def is_configured(self) -> bool:
        return bool(self._client and self.api_key)

    def status_info(self) -> Dict[str, Any]:
        return {
            "configured": self.is_configured,
            "model": self.model if self.is_configured else "deterministic-soc-engine",
            "mode": "gemini_live" if self.is_configured else "deterministic_fallback",
        }

    def generate_structured_summary(
        self,
        prompt: str,
        fallback_payload: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Call Gemini for SOC narrative synthesis; fall back deterministically if unconfigured or errored."""
        if not self.is_configured:
            return {
                "used_llm": False,
                "model": "deterministic-soc-engine",
                "data": fallback_payload,
            }

        try:
            response = self._client.models.generate_content(
                model=self.model,
                contents=(
                    "You are a senior SOC AI Analyst assistant. Respond ONLY with valid JSON "
                    "matching the requested keys, grounded strictly in the provided evidence. "
                    "Never invent external lookups or claim actions were executed.\n\n"
                    f"{prompt}"
                ),
            )
            raw_text = (response.text or "").strip()
            if raw_text.startswith("```"):
                raw_text = raw_text.strip("`")
                if raw_text.startswith("json"):
                    raw_text = raw_text[4:].strip()
            parsed = json.loads(raw_text)
            if isinstance(parsed, dict):
                merged = {**fallback_payload, **parsed}
                return {
                    "used_llm": True,
                    "model": self.model,
                    "data": merged,
                }
        except Exception as exc:
            logger.warning("Gemini synthesis failed, using deterministic fallback: %s", exc)

        return {
            "used_llm": False,
            "model": "deterministic-soc-engine",
            "data": fallback_payload,
        }


gemini_service = GeminiService()
