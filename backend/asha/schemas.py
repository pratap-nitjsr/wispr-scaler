from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

Programme = Literal["antenatal", "newborn", "immunization", "general"]
Language = Literal["en", "hi", "kn"]
Role = Literal["worker", "supervisor", "clinical", "admin", "technical_admin"]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Preferences(StrictModel):
    interface: Language = "en"
    speech: Language = "en"
    response: Language = "en"
    report: Language = "en"
    tutorial_complete: bool = False
    push_reminders: bool = True
    sms_reminders: bool = False


class BeneficiaryInput(StrictModel):
    name: str = Field(min_length=2, max_length=120)
    household: str = Field(min_length=1, max_length=80)
    village: str = Field(min_length=1, max_length=120)
    programme: Programme
    aliases: list[str] = Field(default_factory=list, max_length=10)
    birth_date: date | None = None
    delivery_setting: Literal["home", "institutional"] | None = None

    @field_validator("birth_date")
    @classmethod
    def valid_birth_date(cls, value):
        from .services import today

        if value and value > today():
            raise ValueError("Date of birth cannot be in the future")
        return value

    @field_validator("aliases")
    @classmethod
    def valid_aliases(cls, value):
        if any(not a.strip() or len(a) > 120 for a in value):
            raise ValueError("Aliases must be 1-120 characters")
        return value


class VisitInput(StrictModel):
    idempotency_key: UUID
    beneficiary_id: str = Field(max_length=36)
    date: date
    programme: Programme
    notes: str = Field(min_length=3, max_length=4000)

    @field_validator("date")
    @classmethod
    def not_future(cls, value):
        from .services import today

        if value > today():
            raise ValueError("Completed visits cannot be in the future")
        return value


class TaskInput(StrictModel):
    idempotency_key: UUID
    beneficiary_id: str = Field(max_length=36)
    title: str = Field(min_length=3, max_length=200)
    due_date: date


class TaskUpdate(StrictModel):
    version: int = Field(ge=1)
    status: Literal["pending", "completed", "resolved"] = "pending"
    due_date: date
    reason: str = Field(default="", max_length=1000)


class VisitUpdate(StrictModel):
    version: int = Field(ge=1)
    notes: str = Field(min_length=3, max_length=4000)
    reason: str = Field(min_length=3, max_length=1000)


class InterpretInput(StrictModel):
    transcript: str = Field(min_length=3, max_length=4000)
    language: Language = "en"
    response_language: Language | None = None
    consent_to_external_ai: bool


class ExtractedAction(StrictModel):
    intent: Literal[
        "record_visit",
        "create_followup",
        "record_referral",
        "list_tasks",
        "check_overdue",
        "beneficiary_history",
        "generate_report",
        "incentive_summary",
        "health_guidance",
        "unknown",
    ]
    beneficiary_name: str | None
    programme: Programme | None
    visit_date: date | None
    due_date: date | None
    notes: str | None = Field(max_length=4000)
    title: str | None = Field(max_length=200)
    clarification: str | None
    referral_facility: str | None = None
    report_start: date | None = None
    report_end: date | None = None


class ConfirmInput(StrictModel):
    beneficiary_id: str = Field(max_length=36)
    programme: Programme
    date: date
    notes: str = Field(min_length=3, max_length=4000)
    title: str = Field(default="Follow-up", min_length=3, max_length=200)
    facility: str = Field(default="", max_length=200)


class AssignmentInput(StrictModel):
    supervisor_id: str = Field(max_length=128)
    worker_id: str = Field(max_length=128)


class PolicyInput(StrictModel):
    kind: Literal["schedule", "guidance", "incentive", "report_template"]
    state: str = Field(min_length=2, max_length=80)
    key: str = Field(min_length=2, max_length=100)
    version: int = Field(ge=1)
    title: dict[Language, str]
    content: dict
    source_url: str = Field(max_length=1000)
    effective_from: date
    effective_to: date | None = None


class ApprovalInput(StrictModel):
    note: str = Field(min_length=10, max_length=2000)


class CarePlanConfirm(StrictModel):
    idempotency_key: UUID
    policy_id: str
    dates: list[date] = Field(min_length=1, max_length=20)


class ReferralInput(StrictModel):
    idempotency_key: UUID
    beneficiary_id: str
    facility: str = Field(min_length=3, max_length=200)
    reason: str = Field(min_length=3, max_length=4000)
    date: date
    visit_id: str | None = None


class ReferralUpdate(StrictModel):
    version: int = Field(ge=1)
    status: Literal["acknowledged", "completed"]
    note: str = Field(min_length=3, max_length=4000)


class ReviewInput(StrictModel):
    version: int = Field(ge=1)
    status: Literal["submitted", "verified", "needs_correction", "approved"]
    note: str = Field(default="", max_length=2000)


class ReportInput(StrictModel):
    idempotency_key: UUID
    start: date
    end: date
    language: Language = "en"


class DeviceInput(StrictModel):
    token: str = Field(min_length=20, max_length=4096)


class SupportInput(StrictModel):
    worker_id: str
    record_id: str | None = None
    message: str = Field(min_length=5, max_length=2000)


class SupportReply(StrictModel):
    response: str = Field(min_length=3, max_length=2000)
    resolved: bool = False


class SyncInput(StrictModel):
    pending_count: int = Field(ge=0, le=10000)
    error_category: Literal["", "network", "conflict", "validation", "auth"] = ""


class ProvisionInput(StrictModel):
    uid: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=2, max_length=120)
    role: Literal["worker", "supervisor", "clinical"]
    state: str = Field(min_length=2, max_length=80)
    district: str = Field(min_length=2, max_length=80)
    area: str = Field(min_length=2, max_length=120)
    facility: str = Field(min_length=2, max_length=120)
