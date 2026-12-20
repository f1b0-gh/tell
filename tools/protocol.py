"""Strict, shared Pydantic contracts for HTTP requests and MCP tool arguments."""

from typing import Annotated, Any, Literal

from pydantic import AfterValidator, ConfigDict, Field, TypeAdapter, with_config
from typing_extensions import NotRequired, TypedDict

UInt = Annotated[int, Field(ge=0, lt=2**64)]
Text = Annotated[str, Field(min_length=1, max_length=128)]


@with_config(ConfigDict(strict=True, extra="forbid", hide_input_in_errors=True))
class Empty(TypedDict):
    pass


class GrantDecision(Empty):
    decision: Literal["deny", "read", "investigate"]
    policy: Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]
    remaining: UInt


GRANT_DECISION = TypeAdapter(GrantDecision)


class NewGame(Empty):
    pack: NotRequired[Text]
    scenario: NotRequired[Text]
    seed: NotRequired[UInt]


class Join(Empty):
    invite: Text


class ActionRequest(Empty):
    revision: UInt
    requestId: NotRequired[Text]


class Act(ActionRequest):
    command: Text | dict[str, Any]


class Investigation(Empty):
    Investigate: UInt


class DelegatedAct(ActionRequest):
    command: Investigation


def distribution(values: list[int]) -> list[int]:
    if sum(values) != 10000:
        raise ValueError("Expected 10000 basis points")
    return values


Weights = Annotated[list[UInt], AfterValidator(distribution)]
Presence = Annotated[Weights, Field(min_length=2, max_length=2)]
Origin = Annotated[Weights, Field(min_length=3, max_length=3)]
Profile = Annotated[Weights, Field(min_length=5, max_length=5)]


class Beliefs(Empty):
    revision: UInt
    presence: Presence
    origins: list[Origin]
    profile: NotRequired[Profile]


class Envelope(Empty):
    requestId: NotRequired[Text]


class StartRequest(NewGame, Envelope):
    op: Literal["start"]
    mode: NotRequired[Literal["solo", "coop", "campaign"]]


class JoinRequest(Join, Envelope):
    op: Literal["join"]


class SeatRequest(Envelope):
    token: Text
    revision: NotRequired[UInt]


class OrderRequest(Act):
    op: Literal["order"]
    token: Text


class SimpleRequest(SeatRequest):
    op: Literal["view", "delegate", "revoke", "share", "unshare", "advance", "next"]


class ReplayRequest(SeatRequest):
    op: Literal["seek", "branch"]
    at: UInt


class AutoRequest(SeatRequest):
    op: Literal["auto"]
    policy: NotRequired[Text]


REQUEST = TypeAdapter(
    Annotated[
        StartRequest
        | JoinRequest
        | OrderRequest
        | SimpleRequest
        | ReplayRequest
        | AutoRequest,
        Field(discriminator="op"),
    ]
)
INVESTIGATION = TypeAdapter(Investigation)


def unique(items):
    """Reject duplicate JSON keys before validation can lose their meaning."""
    result = dict(items)
    if len(result) != len(items):
        raise ValueError("Duplicate field")
    return result
