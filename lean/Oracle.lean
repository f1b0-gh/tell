import Tell
open Lean Tell
structure Probe where
  command : Tell.Command
  reason : Rejection
  deriving FromJson
structure Event where
  command : Tell.Command
  draws : Draws
  probes : List Probe
  choices : List Tell.Command
  after : Snapshot
  deriving FromJson
structure Comparison where
  other : Score
  better : Bool
  deriving FromJson
structure Trace where
  opening : Nat
  openingOrigin : Origin
  initial : Snapshot
  geometry : Geometry
  events : List Event
  ranking : List Comparison
  deriving FromJson

def checkTrace (t : Trace) : Except String Nat := do
  let mut s := dawn t.opening t.openingOrigin t.geometry
  if t.openingOrigin == .Hostile || t.opening >= 127 || s != t.initial then throw "invalid dawn"
  let mut count := 0
  if t.events.isEmpty then throw "empty trace"
  for e in t.events do
    let v := project s
    let choices := legalActions v t.geometry
    if choices != e.choices then
      throw s!"command {count} field choices expected {repr e.choices} computed {repr choices}"
    for p in e.probes do
      let result := validate v t.geometry p.command
      if result != some p.reason then
        throw s!"command {count} field rejection for {repr p.command} expected {repr p.reason} computed {repr result}"
    if let some reason := validate v t.geometry e.command then
      throw s!"command {count} field legality rejected {repr e.command} with {repr reason}"
    let actual := step s ⟨e.draws, e.command, t.geometry⟩
    if remaining actual >= remaining s then throw s!"no progress on command {count}"
    if actual != e.after then
      let expected := toJson e.after
      let computed := toJson actual
      for field in ["hour", "phase", "orders", "fit", "ranged", "close", "cells",
                    "families", "roots", "visibility", "reduced", "assets", "memory", "score"] do
        let a ← expected.getObjVal? field
        let b ← computed.getObjVal? field
        if a != b then
          throw s!"command {count} {repr e.command} hour {s.hour} field {field} expected {a} computed {b}"
      throw s!"command {count} differs in an unreported field"
    s := actual
    count := count + 1
  for sample in t.ranking do
    let some score := s.score | throw "ranking without a ballot"
    if better score sample.other != sample.better then
      throw s!"command {count - 1} field ranking disagrees with Rust"
  return count

def main : IO Unit := do
  let stdin ← IO.getStdin
  repeat
    let line ← stdin.getLine
    if line.isEmpty then break
    match Json.parse line >>= fromJson? >>= checkTrace with
    | .ok n => IO.println s!"ok {n}"
    | .error msg => throw (IO.userError msg)
