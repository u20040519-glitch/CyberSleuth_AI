# =============================================================================
# CYBERSLEUTH AI - Gemini explanation layer (Phase 5)
# =============================================================================
# Gemini explains findings that the deterministic pipeline already produced.
# It is never the detection mechanism: every call receives a structured set of
# findings and must summarise them. If no API key is configured, or the call
# fails, the caller receives `available: false` with a reason and the UI keeps
# showing the structured findings without an AI narrative.
# =============================================================================

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any, Optional

from app.core.config import settings

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "You are a forensic analyst assistant for a digital evidence platform. "
    "You are given structured findings that were produced by deterministic "
    "analysis code. Explain them for an investigator in plain language. "
    "Rules: never invent a finding that is not in the input, never claim a "
    "conclusion that the data does not support, state uncertainty explicitly, "
    "and clearly separate what the data shows from what it might suggest. "
    "Respond with JSON only."
)


class GeminiClient:
    """Thin wrapper around the Gemini API with graceful degradation."""

    def __init__(self) -> None:
        self._configured = bool(settings.GEMINI_API_KEY)
        self._model_name = settings.GEMINI_MODEL

    @property
    def is_configured(self) -> bool:
        return self._configured

    @property
    def model_name(self) -> str:
        return self._model_name

    async def explain(
        self,
        *,
        prompt: str,
        context: Optional[dict[str, Any]] = None,
    ) -> dict[str, Any]:
        """Ask Gemini to explain a set of structured findings.

        Returns a dict with `available`, `text` and, when unavailable, a
        `reason` explaining why no explanation could be produced.
        """
        if not self._configured:
            return {
                "available": False,
                "reason": "GEMINI_API_KEY is not configured on this deployment.",
                "text": None,
                "model": self._model_name,
            }

        payload = {
            "prompt": prompt,
            "context": context or {},
        }

        try:
            text = await asyncio.to_thread(self._call_sync, payload)
        except Exception as exc:  # pragma: no cover - network dependent
            logger.warning("Gemini call failed: %s", exc)
            return {
                "available": False,
                "reason": f"The Gemini request failed: {exc}",
                "text": None,
                "model": self._model_name,
            }

        if not text:
            return {
                "available": False,
                "reason": "The Gemini model returned an empty response.",
                "text": None,
                "model": self._model_name,
            }

        return {
            "available": True,
            "reason": None,
            "text": text,
            "model": self._model_name,
        }

    def _call_sync(self, payload: dict[str, Any]) -> Optional[str]:
        import google.generativeai as genai

        genai.configure(api_key=settings.GEMINI_API_KEY)
        model = genai.GenerativeModel(self._model_name, system_instruction=SYSTEM_PROMPT)

        body = json.dumps(payload, default=str)[:12000]
        response = model.generate_content(
            f"{payload['prompt']}\n\nFindings (JSON):\n{body}",
            generation_config={
                "temperature": 0.2,
                "max_output_tokens": 900,
                "response_mime_type": "application/json",
            },
        )
        return getattr(response, "text", None)


# -----------------------------------------------------------------------------
# Process-wide client factory. `forensic_review`, the correlation engine and the
# health endpoint all import `get_gemini`; it must exist even when no API key
# is configured (the client then reports `available: false` gracefully).
# -----------------------------------------------------------------------------
_client: Optional[GeminiClient] = None


def get_gemini() -> GeminiClient:
    """Return the shared GeminiClient instance (lazy singleton)."""
    global _client
    if _client is None:
        _client = GeminiClient()
    return _client


async def forensic_review(
    *,
    findings: list[dict[str, Any]],
    timeline: list[dict[str, Any]],
    metadata: dict[str, Any],
    investigation_info: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Generate a structured AI forensic review for a set of analysis findings.

    This is the canonical entry point for AI explanation in the CyberSleuth AI
    platform. It receives the deterministic pipeline output and produces a
    structured narrative that the investigator can review, edit, or ignore.

    The output strictly separates:
    - Algorithm-generated findings (never invented)
    - AI-generated observations (clearly marked as AI)
    - Investigator's final conclusion (to be filled in by the human)

    Returns a dict with `available`, `text` and, when unavailable, a
    `reason` explaining why no explanation could be produced.
    """
    from app.services.gemini import GeminiClient, get_gemini

    client = get_gemini()

    if not client.is_configured:
        return {
            "available": False,
            "reason": "GEMINI_API_KEY is not configured on this deployment.",
            "text": None,
        }

    # Build a concise context summary for the LLM
    context: dict[str, Any] = {
        "findings_summary": _summarize_findings(findings),
        "timeline_summary": _summarize_timeline(timeline),
        "metadata": metadata,
        "investigation": investigation_info or {},
    }

    prompt = (
        "You are reviewing deterministic forensic analysis results for a digital "
        "investigation. The pipeline has already produced structured findings. Your "
        "job is to help the investigator by:\n"
        "1. Summarising the key observations from the algorithmic findings.\n"
        "2. Highlighting potential manipulation indicators that need human attention.\n"
        "3. Noting any gaps or limitations in the current analysis.\n"
        "4. Suggesting next examinations that would be most informative.\n"
        "5. Clearly separating what the data shows from what is still unknown.\n\n"
        "CRITICAL RULES:\n"
        "- Never invent a finding that is not in the input findings.\n"
        "- Never claim a conclusion the data does not support.\n"
        "- State uncertainty explicitly.\n"
        "- Clearly separate algorithmic findings from AI-generated observations.\n"
        "- Output JSON only with the following schema:\n"
        '{\n'
        '  "algorithm_findings": "<brief summary of what the pipeline found>",\n'
        '  "ai_observations": "<AI-generated observations, clearly marked as interpretation>",\n'
        '  "limitations": "<known limitations of the current analysis>",\n'
        '  "recommended_examinations": ["<examination 1>", "<examination 2>"],\n'
        '  "investigator_note": "<blank for the investigator to fill in>",\n'
        '}\n\n'
        "Findings input: " + json.dumps(findings, default=str)[:8000] +
        "\n\nTimeline: " + json.dumps(timeline, default=str)[:2000] +
        "\n\nMetadata: " + json.dumps(metadata, default=str)[:1000]
    )

    try:
        text = await asyncio.to_thread(client._call_sync, {"prompt": prompt, "context": context})
    except Exception as exc:
        logger.warning("Forensic review Gemini call failed: %s", exc)
        return {
            "available": False,
            "reason": f"The Gemini request failed: {exc}",
            "text": None,
        }

    if not text:
        return {
            "available": False,
            "reason": "The Gemini model returned an empty response.",
            "text": None,
        }

    # Attempt to parse the JSON response; if it fails, fall back to raw text
    parsed = None
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        parsed = None

    if parsed and isinstance(parsed, dict):
        # Ensure required keys exist
        parsed.setdefault("algorithm_findings", "")
        parsed.setdefault("ai_observations", "")
        parsed.setdefault("limitations", "")
        parsed.setdefault("recommended_examinations", [])
        parsed.setdefault("investigator_note", "")
        return {"available": True, "reason": None, "text": parsed}
    else:
        # Return raw text if JSON parsing failed, wrapped in a structured format
        return {
            "available": True,
            "reason": None,
            "text": {
                "algorithm_findings": str(parsed) if parsed else "",
                "ai_observations": "",
                "limitations": "Could not parse Gemini response as JSON; showing raw text.",
                "recommended_examinations": [],
                "investigator_note": "",
            },
        }


def _summarize_findings(findings: list[dict[str, Any]]) -> str:
    """Create a concise summary of algorithmic findings for the AI context."""
    if not findings:
        return "No algorithmic findings provided."

    summary_parts: list[str] = []
    method_counts: dict[str, int] = {"measured": 0, "heuristic": 0, "model": 0}

    for f in findings:
        method = f.get("method", "measured")
        if method in method_counts:
            method_counts[method] += 1
        label = f.get("label", "unknown")
        detail = f.get("detail", "")[:80]
        summary_parts.append(f"{label} ({method}): {detail}")

    return (
        f"Total findings: {len(findings)}. "
        f"Measured: {method_counts.get('measured', 0)}, "
        f"Heuristic: {method_counts.get('heuristic', 0)}, "
        f"Model: {method_counts.get('model', 0)}. "
        f"{'. '.join(summary_parts[:5])}"
    )


def _summarize_timeline(timeline: list[dict[str, Any]]) -> str:
    """Create a concise summary of the timeline for the AI context."""
    if not timeline:
        return "No timeline events provided."

    # Take the first 5 events and format them
    events = timeline[:5]
    formatted: list[str] = []
    for event in events:
        label = event.get("label", "event")
        timestamp = event.get("timestamp", "")[:19] if event.get("timestamp") else "unknown"
        source = event.get("source", "unknown")
        formatted.append(f"{timestamp}: {label} (source: {source})")

    return "; ".join(formatted) + " (showing first 5 events)"