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
  rolls : Option Depth.Rolls := none
  extra : Option Depth.Extra := none
  deriving FromJson
structure Comparison where
  other : Score
  better : Bool
  deriving FromJson
structure Trace where
  opening : Nat
  openingOrigin : Origin
  initial : Snapshot
  day : Option Depth.Day := none
  initial_extra : Option Depth.Extra := none
  geometry : Geometry
  events : List Event
  ranking : List Comparison
  deriving FromJson

def checkTrace (t : Trace) : Except String Nat := do
  let mut s := dawn t.opening t.openingOrigin t.geometry
  let mut extra : Option Depth.Extra := none
  if let some d := t.day then
    if ![3,4].contains d.version then throw "unsupported depth version"
    let (initial, state) := Depth.dawn t.opening t.openingOrigin t.geometry d
    s := initial
    extra := some state
  if extra != t.initial_extra then throw "invalid initial depth state"
  let size := t.geometry.tiles.length
  if t.openingOrigin == .Hostile || t.opening >= size then throw "invalid opening"
  if size != 127 then
    let some n := [1,2,3,4,5].find? (fun n => (Tell.Hex.board n).length == size)
      | throw "unsupported board size"
    if t.geometry.tiles.map (fun p => (p.q,p.r)) != (Tell.Hex.board n).map (Tell.Hex.axial n) then
      throw "invalid axial layout"
    let cells := Tell.Hex.board n
    if t.geometry.tiles.map (·.near) != cells.map (Tell.Hex.neighbors n) then
      throw "invalid neighbors"
    s := Tell.Hex.fitDawn t.geometry s t.opening
  if s != t.initial then throw "invalid dawn"
  let mut count := 0
  if t.events.isEmpty then throw "empty trace"
  for e in t.events do
    let v := project s
    let built := (extra.map Depth.Extra.built).getD 0
    let choices := (legalActions v t.geometry).filter fun c => !Depth.exhausted built c
    if choices != e.choices then
      throw s!"command {count} field choices expected {repr e.choices} computed {repr choices}"
    for p in e.probes do
      let result := Depth.check v t.geometry built p.command
      if result != some p.reason then
        throw s!"command {count} field rejection for {repr p.command} expected {repr p.reason} computed {repr result}"
    if let some reason := Depth.check v t.geometry built e.command then
      throw s!"command {count} field legality rejected {repr e.command} with {repr reason}"
    let input : Input := ⟨e.draws, e.command, t.geometry⟩
    let actual ← match t.day, extra, e.rolls with
      | none, none, none => pure (step s input, none)
      | some d, some x, some r =>
        let (next, y) := Depth.step d s x input r
        pure (next, some y)
      | _, _, _ => throw s!"command {count} field depth missing inputs"
    extra := actual.2
    if extra != e.extra then
      throw s!"command {count} field depth expected {repr e.extra} computed {repr extra}"
    let actual := actual.1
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
