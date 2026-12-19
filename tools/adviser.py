"""Read-only questions over one validated public position. No simulation calls."""

import json
from pathlib import Path
from typing import Annotated

from observer import Command
from protocol import Empty, Text, UInt
from pydantic import Field
from typing_extensions import NotRequired


class Explain(Empty):
    article: NotRequired[Text]
    claim: NotRequired[Text]


class Compare(Empty):
    revision: UInt
    commands: Annotated[list[Command], Field(min_length=2, max_length=6)]


class Review(Empty):
    hour: NotRequired[Annotated[int, Field(ge=1, le=12)]]


TOOLS = {
    "observe": (
        Empty,
        "Read the public board and available commands at the current revision.",
    ),
    "explain": (
        Explain,
        "Trace a claim ID from observe through disclosed relationships, or look up an applicable Astrok article by ID. Omit both for the guide.",
    ),
    "compare": (
        Compare,
        "Compare 2–6 distinct commands copied from observe at its revision. No orders are spent.",
    ),
    "review": (
        Review,
        "Review decisions, unused orders and revealed results after the ballot. Optionally select an hour.",
    ),
}

GUIDE = Path(__file__).resolve().parents[1] / "web/dist/okf"
ARTICLES = {
    "guide",
    "actions/close",
    "actions/ranged",
    "actions/investigate",
    "flares",
    "watch",
    "climate",
}


def grounds(day, claim):
    """Include responses to the claim and their dependencies in public order."""
    nodes = day["story"]
    if not any(n["id"] == claim for n in nodes):
        raise ValueError("No such claim in the current watch")
    keep = {claim}
    for node in reversed(nodes):
        if node["id"] in keep or any(link["target"] == claim for link in node["links"]):
            keep.add(node["id"])
            keep.update(link["target"] for link in node["links"])
    return {
        "claim": claim,
        "revision": day["revision"],
        "nodes": [n for n in nodes if n["id"] in keep],
    }


def explain(day, article=None, claim=None):
    if claim is not None:
        if article is not None:
            raise ValueError("Choose a claim or an article")
        return grounds(day, claim)
    article = article or "guide"
    view = day["view"]
    capabilities = set()
    if view["spot_chance"]:
        capabilities.add("flares")
    if view["briefing"]:
        capabilities.add("watch")
    if day["pack"] == "climate":
        capabilities.add("climate")
    try:
        manifest = json.loads((GUIDE / "manifest.json").read_text(encoding="utf-8"))
        available = {
            doc["id"]: doc
            for doc in manifest["documents"]
            if doc["id"] in ARTICLES
            and doc["metadata"]["locale"] == "en"
            and day["rulesVersion"] in doc["metadata"]["rules_versions"]
            and capabilities.issuperset(doc["metadata"].get("requires", []))
        }
        if article not in available:
            raise ValueError("No matching article for this watch and rules version")
        source = (GUIDE / (article + ".md")).read_text(encoding="utf-8")
        markdown = source.split("\n---\n", 1)[1].strip()
    except (OSError, KeyError, TypeError, IndexError, json.JSONDecodeError) as error:
        raise ValueError(
            "Build the Astrok guide with npm --prefix web run build"
        ) from error
    # Keep worked examples separate from evidence in a live investigation.
    if article == "guide":
        before, _, after = markdown.partition("## The second hour in Kessel Glen")
        markdown = (
            before + "## Read the signs" + after.partition("## Read the signs")[2]
        )
    if article == "actions/investigate":
        markdown = markdown.partition("In the Kessel Glen lesson")[0].strip()
    return {
        "id": article,
        "type": available[article]["type"],
        "url": available[article]["url"],
        "rulesVersion": day["rulesVersion"],
        "available": sorted(available),
        "markdown": markdown,
        "pack": day["pack"],
        "revision": day["revision"],
        "hour": view["hour"],
        "orders": view["orders"],
        "cases": view["cases"],
        "briefing": view["briefing"],
        "severity": day["severity"],
    }


def compare(day, revision, commands):
    if revision != day["revision"]:
        raise ValueError("Position changed. Observe again before comparing.")
    choices = []
    for command in commands:
        action = next((a for a in day["actions"] if a["command"] == command), None)
        if not action or any(c["command"] == command for c in choices):
            raise ValueError("Copy distinct legal commands from observe")
        choice = {**action, "orderCost": 1}
        if command == "EndHour":
            choice.update(orderCost=0, unusedOrders=day["view"]["orders"])
        elif "Close" in command:
            target, _, approach = command["Close"]
            choice.update(
                target=day["cells"][target]["label"],
                approach=day["cells"][approach]["label"],
            )
        choices.append(choice)
    return {"revision": revision, "orders": day["view"]["orders"], "choices": choices}


def review(day, hour=None):
    if not day["outcome"]:
        raise ValueError("Review opens when the ballot is locked")
    events = []
    # Dawn starts at the rules limit. Each recorded delta carries the next
    # budget, including when two successive decisions both end an hour.
    remaining = day["view"]["order_limit"]
    for event in day["events"]:
        if hour is None or event["hour"] == hour:
            if event["command"] == "EndHour" and remaining is not None:
                event = dict(event, unusedOrders=remaining)
            events.append(event)
        remaining = event["ordersLeft"]
    return {"revision": day["revision"], "events": events, "outcome": day["outcome"]}


def observe(day):
    return {
        **{
            k: day[k]
            for k in ("revision", "pack", "rulesVersion", "severity", "view", "cells")
        },
        "commands": [a["command"] for a in day["actions"]],
        "claims": [n for n in day["story"] if n["kind"] != "decision"],
    }


QUESTIONS = {
    "observe": observe,
    "explain": explain,
    "compare": compare,
    "review": review,
}
