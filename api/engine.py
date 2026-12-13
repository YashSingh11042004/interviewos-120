"""Python port of the TypeScript engine (src/lib/engine): spaced repetition, scheduling, readiness."""
from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import date, timedelta

INTERVALS = (1, 3, 7, 14, 30)
DAILY_CAP_MIN = 240
PRIORITY = {"A": 0, "B": 1, "C": 2, "D": 3}  # hands-on coding first


@dataclass(frozen=True)
class RevisionItem:
    id: str
    stage: int
    next_due: date
    attempts: int = 0
    correct_streak: int = 0
    lapses: int = 0
    confidence: int = 0


def new_item(item_id: str, today: date) -> RevisionItem:
    return RevisionItem(item_id, -1, today + timedelta(days=INTERVALS[0]))


def review(item: RevisionItem, *, correct: bool, confidence: int, on: date) -> RevisionItem:
    """Weak (wrong or confidence<=2): step back one stage, repeat tomorrow. Shaky (3): same interval. Strong: advance."""
    weak = (not correct) or confidence <= 2
    if weak:
        stage, days = max(-1, item.stage - 1), 1
    elif confidence == 3:
        stage = item.stage
        days = INTERVALS[max(0, stage)]
    else:
        stage = min(len(INTERVALS) - 1, item.stage + 1)
        days = INTERVALS[stage]
    return replace(
        item,
        stage=stage,
        next_due=on + timedelta(days=days),
        attempts=item.attempts + 1,
        correct_streak=item.correct_streak + 1 if correct else 0,
        lapses=item.lapses + (1 if weak else 0),
        confidence=confidence,
    )


def plan_today(blocks: list[dict], carry: list[dict], cap: int = DAILY_CAP_MIN) -> dict:
    """Keep highest-priority work within the cap; defer (never drop) the rest."""
    cap = min(cap, DAILY_CAP_MIN)
    items = [{**c, "carried": True} for c in carry] + [{**b, "carried": False} for b in blocks]
    ranked = sorted(items, key=lambda i: (PRIORITY[i["block"]], not i["carried"]))
    used, keep, deferred = 0, set(), []
    for it in ranked:
        if used + it["minutes"] <= cap:
            keep.add(id(it))
            used += it["minutes"]
        else:
            deferred.append({k: v for k, v in it.items() if k != "carried"})
    load = [i for i in items if id(i) in keep]
    return {"load": load, "planned_minutes": used, "deferred": deferred}


def readiness(*, days_completed: int, dsa_solved: int, dsa_target: int, avg_mastery: float,
              mock_scores: list[float], milestones_done: int, milestones_total: int, applications: int) -> dict:
    clamp = lambda x: max(0.0, min(1.0, x))  # noqa: E731
    recent = mock_scores[-3:]
    mock = (sum(recent) / len(recent) / 100) if recent else 0.0
    parts = {
        "plan_completion": (clamp(days_completed / 120), 0.10),
        "dsa_solved": (clamp(dsa_solved / max(1, dsa_target)), 0.20),
        "retention": (clamp(avg_mastery / 4), 0.20),
        "mock_interviews": (mock, 0.30),
        "projects": (clamp(milestones_done / max(1, milestones_total)), 0.15),
        "job_search": (clamp(applications / 40), 0.05),
    }
    score = round(sum(v * w for v, w in parts.values()) * 100)
    return {
        "score": score,
        "evidence": "insufficient" if len(mock_scores) < 3 else "low" if len(mock_scores) < 6 else "moderate",
        "caveat": "A readiness score is a preparation signal, not a prediction of hiring outcomes.",
    }
