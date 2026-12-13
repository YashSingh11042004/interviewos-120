"""InterviewOS 120 API: the scheduling/revision/readiness engine as a small FastAPI service. Run: uvicorn api.main:app --reload"""
from __future__ import annotations

from datetime import date
from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel, Field

from . import engine

app = FastAPI(title="InterviewOS 120 engine", version="0.1.0")
Block = Literal["A", "B", "C", "D"]


class ReviewIn(BaseModel):
    id: str
    stage: int = Field(-1, ge=-1, le=4)
    attempts: int = Field(0, ge=0)
    lapses: int = Field(0, ge=0)
    correct_streak: int = Field(0, ge=0)
    correct: bool
    confidence: int = Field(ge=1, le=5)
    on: date


class WorkItem(BaseModel):
    block: Block
    title: str
    minutes: int = Field(gt=0, le=240)


class PlanIn(BaseModel):
    blocks: list[WorkItem]
    carry: list[WorkItem] = []
    available_minutes: int = Field(240, gt=0, le=240)


class ReadinessIn(BaseModel):
    days_completed: int = Field(0, ge=0, le=120)
    dsa_solved: int = Field(0, ge=0)
    dsa_target: int = Field(140, gt=0)
    avg_mastery: float = Field(0, ge=0, le=4)
    mock_scores: list[float] = []
    milestones_done: int = Field(0, ge=0)
    milestones_total: int = Field(36, gt=0)
    applications: int = Field(0, ge=0)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/revision/review")
def revision_review(body: ReviewIn) -> dict:
    item = engine.RevisionItem(body.id, body.stage, body.on, body.attempts, body.correct_streak, body.lapses)
    out = engine.review(item, correct=body.correct, confidence=body.confidence, on=body.on)
    return {"id": out.id, "stage": out.stage, "next_due": out.next_due.isoformat(), "attempts": out.attempts, "lapses": out.lapses}


@app.post("/schedule/plan")
def schedule_plan(body: PlanIn) -> dict:
    return engine.plan_today([b.model_dump() for b in body.blocks], [c.model_dump() for c in body.carry], body.available_minutes)


@app.post("/readiness")
def readiness(body: ReadinessIn) -> dict:
    return engine.readiness(**body.model_dump())
