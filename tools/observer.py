"""The versioned, read-only exchange between the browser, room server and MCP."""

import json
from typing import Annotated, Literal

from protocol import Empty, Text, UInt, unique
from pydantic import Field, TypeAdapter
from typing_extensions import NotRequired

OBSERVER = "observer."
LIMIT = 2 * 1024 * 1024
Pair = Annotated[list[UInt], Field(min_length=2, max_length=2)]
Origin = Literal["Natural", "Accidental", "Hostile"]
Clue = Literal["Weather", "Workshop", "Trace"]


class Warning(Empty):
    cell: UInt
    due: UInt


class Case(Empty):
    first: UInt
    spotted: UInt
    handled: bool
    clue: Clue | None
    weak: NotRequired[Clue]
    lead: NotRequired[Pair]
    warning: NotRequired[Warning]


class Reading(Empty):
    hour: UInt
    heard: bool


class Briefing(Empty):
    intensity: UInt
    opening_chance: UInt
    watch: list[Reading]


class Crew(Empty):
    fit: bool
    fatigue: UInt
    committed: bool


class Unit(Empty):
    position: Literal["Base", "Returning"] | dict[Literal["At", "Inbound"], UInt]
    endurance: UInt


class Sighting(Empty):
    hour: UInt
    state: Literal["Clear", "Lost"] | dict[Literal["Fire"], Pair]


class Council(Empty):
    subject: Literal["marta-millford"]
    case: UInt
    gate: UInt
    mill: UInt
    deadline: UInt
    finding: Literal["Alibi", "Identification", "Passage"] | None


class View(Empty):
    council: NotRequired[Council]
    phase: Literal["Playing", "Ballot", "Revealed"]
    scenario: Literal["Quiet", "Rescue", "Mystery", "Trail"]
    hour: UInt
    orders: UInt
    order_limit: UInt
    post: UInt
    wind: Pair
    forecast: Pair  # Next wind, distinct from the host's attribution forecast.
    ranged: UInt
    close: UInt
    barriers_left: UInt | None
    barriers: list[bool]
    seen: list[Sighting | None]
    visibility: list[UInt]
    watched: list[bool]
    reports: list[bool]
    crew: list[Crew]
    units: list[Unit]
    cases: list[Case]
    briefing: Briefing | None
    spot_chance: UInt


class Cell(Empty):
    label: Text
    terrain: Text
    settlement: bool
    zone: UInt
    near: list[UInt]
    links: list[UInt]


class Preview(Empty):
    signal: UInt
    zone: UInt
    success: UInt | None
    injury: UInt | None
    shift: UInt | None


Command = (
    Literal["EndHour"]
    | dict[
        Literal[
            "Observe",
            "Recall",
            "Resupply",
            "MovePost",
            "Prevent",
            "Patrol",
            "Investigate",
            "CheckRegister",
            "Ranged",
        ],
        UInt,
    ]
    | dict[Literal["Move", "Deploy"], Pair]
    | dict[Literal["Close"], Annotated[list[UInt], Field(min_length=3, max_length=3)]]
)


class Action(Empty):
    command: Command
    preview: Preview | None


class Ballot(Empty):
    present: bool
    calls: list[Origin | None]


class Testimony(Empty):
    subject: Literal["marta-millford"]
    verdict: Literal["Clear", "Inquire", "Charge"]
    citations: Annotated[list[Literal["konrad", "elsi", "register"]], Field(max_length=3)]


class Vote(Ballot):
    testimony: Testimony


class Event(Empty):
    revision: UInt
    hour: UInt
    text: Text
    command: Command | dict[Literal["Ballot"], Ballot] | dict[Literal["Testify"], Vote]
    ordersLeft: UInt
    casualties: UInt
    casesFound: UInt


class Root(Empty):
    cell: UInt
    origin: Origin
    hour: UInt


class Score(Empty):
    casualties: UInt
    survived: bool
    settlements: UInt
    loss: UInt
    correct: UInt
    presence_correct: bool


class Judgment(Empty):
    testimony: Testimony
    consequence: Literal["Released", "Hearing", "Tribunal"]
    warranted: bool
    responsible: bool
    accurate: bool | None


class Outcome(Empty):
    council: NotRequired[Judgment]
    score: Score
    home: UInt | None
    roots: list[Root]
    observed: list[UInt]
    unresolved: UInt


class Link(Empty):
    relation: Literal[
        "follows",
        "revealed_by",
        "same_case_as",
        "supported_by",
        "corroborates",
        "cites",
        "challenges",
        "qualifies",
    ]
    target: Text


class Node(Empty):
    id: Text
    revision: UInt
    kind: Literal[
        "decision", "observation", "allegation", "hypothesis", "evidence", "disclosure"
    ]
    text: Text
    cell: UInt | None
    links: list[Link]


class Snapshot(Empty):
    format: Literal["tell-observer-v1"]
    pack: Text
    revision: UInt
    rulesVersion: UInt
    severity: UInt
    cells: list[Cell]
    view: View
    actions: list[Action]
    events: list[Event]
    story: list[Node]
    outcome: Outcome | None


SCHEMA = TypeAdapter(Snapshot)


def valid_action(action, size):
    command, preview = action["command"], action["preview"]
    if command == "EndHour":
        return preview is None
    if len(command) != 1 or preview is None:
        return False
    if "Close" in command:
        target, responder, approach = command["Close"]
        return (
            target < size
            and approach < size
            and responder < 4
            and preview["injury"] is not None
        )
    return True


def validate(data):
    day = SCHEMA.validate_python(data)
    view = day["view"]
    cells = day["cells"]
    if (
        (view["phase"] == "Revealed") != (day["outcome"] is not None)
        or (view["phase"] != "Playing" and day["actions"])
        or len(view["seen"]) != len(cells)
        or len(view["barriers"]) != len(cells)
        or any(e["revision"] > day["revision"] for e in day["events"])
        or not all(valid_action(a, len(cells)) for a in day["actions"])
    ):
        raise ValueError("Invalid observer position")
    seen = set()
    revision = 0
    for node in day["story"]:
        if (
            node["id"] in seen
            or not revision <= node["revision"] <= day["revision"]
            or (node["cell"] is not None and node["cell"] >= len(cells))
            or (node["kind"] == "disclosure" and not day["outcome"])
            or any(link["target"] not in seen for link in node["links"])
        ):
            raise ValueError("Invalid story prefix")
        seen.add(node["id"])
        revision = node["revision"]
    return day


def load_snapshot(path):
    # Only the operator can select a file. No path or reload tool is exposed.
    if not path.is_file():
        raise ValueError("Expected a file")
    with path.open("rb") as source:
        raw = source.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError("Snapshot too large")
    return validate(json.loads(raw, object_pairs_hook=unique))


def snapshot(public):
    """Match web/src/game/snapshot.js. Never serialize the room or a seat reply."""
    if public["mode"] != "solo" or public["at"] != public["revision"]:
        raise ValueError("Expected latest solo state")
    result = public["outcome"]
    return validate(
        {
            "format": "tell-observer-v1",
            **{
                k: public[k]
                for k in (
                    "pack",
                    "rulesVersion",
                    "revision",
                    "severity",
                    "view",
                    "story",
                )
            },
            "cells": [{k: c[k] for k in Cell.__annotations__} for c in public["cells"]],
            "actions": [
                {
                    "command": a["command"],
                    "preview": (
                        {k: a["preview"][k] for k in Preview.__annotations__}
                        if a["preview"]
                        else None
                    ),
                }
                for a in public["actions"]
            ],
            "events": [
                {
                    "revision": e["revision"],
                    "hour": e["hour"],
                    "text": e["text"],
                    "command": e["command"],
                    "ordersLeft": e["delta"]["orders_left"],
                    "casualties": e["delta"]["casualties"],
                    "casesFound": e["delta"]["cases_found"],
                }
                for e in public["events"]
            ],
            "outcome": {k: result[k] for k in Outcome.__annotations__ if k in result}
            if result and not result.get("sealed")
            else None,
        }
    )
