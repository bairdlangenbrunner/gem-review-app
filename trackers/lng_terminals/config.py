"""
LNG terminals tracker settings: the vocabulary, the record fields and where the page extension lives. The dataset builder and the store shims are in lng-terminals-researcher/review_app/.
"""
from __future__ import annotations

from pathlib import Path

from review_core.config import TrackerConfig

LINE_KINDS = ("new_terminal", "new_unit", "status", "timeline", "location", "value", "captive", "sources", "checked")
ITEM_KINDS = ("concern", "fsru", "captive", "entity", "wiki", "monitor")
ITEM_CALLS = {
    "concern": ("confirmed", "dismissed", "needs_research"),
    "fsru": ("resolved", "needs_research"),
    "entity": ("create", "use_existing", "needs_research"),
    "wiki": ("use", "skip", "needs_research"),
}
OTHER_CALLS = ("noted", "todo", "dismissed")


def record_fields(card, obj, group):
    """A record names the staged change it is about, and a line record its column."""
    if group == "lines":
        return {"record_id": obj.get("record_id"), "column": obj.get("column") or ""}
    return {"record_id": obj.get("record_id")}


def index_entry(obj, group, entry):
    entry["f"] = record_fields(None, obj, group)
    return entry


CONFIG = TrackerConfig(
    name="lng_terminals",
    title="LNG terminals reviewer",
    cards_key="terminals",
    line_kinds=LINE_KINDS,
    item_kinds=ITEM_KINDS,
    item_calls=ITEM_CALLS,
    other_calls=OTHER_CALLS,
    note_required={("entity", "use_existing")},   # the note names the entity to use instead
    machine_reviewers=set(),
    references=True,
    record_fields=record_fields,
    index_entry=index_entry,
    show_others=True,
    caps={"decide": True},
    web_dir=Path(__file__).resolve().parent / "web",
    port=8768,
)
