import Tell
open Lean Tell
structure Event where
  input : Input
  after : Snapshot
  deriving FromJson
structure Trace where
  opening : Nat
  openingOrigin : String
  initial : Snapshot
  events : List Event
  deriving FromJson

def checkTrace (t : Trace) : Except String Nat := do
  let mut s := t.initial
  if !(["Natural", "Accidental"].contains t.openingOrigin) ||
     t.opening >= 127 || s != dawn t.opening t.openingOrigin then throw "invalid dawn"
  let mut count := 0
  if t.events.isEmpty then throw "empty trace"
  for e in t.events do
    if !["Deploy", "Move", "Recall", "Resupply", "Observe", "Ranged", "Close",
         "Prevent", "Patrol", "Investigate", "MovePost", "EndHour", "Ballot"].contains e.input.kind then
      throw s!"command {count} has unknown kind {e.input.kind}"
    let actual := step s e.input
    if remaining actual >= remaining s then throw s!"no progress on command {count}"
    if actual != e.after then
      let expected := toJson e.after
      let computed := toJson actual
      for field in ["hour", "phase", "orders", "fit", "ranged", "close", "cells",
                    "families", "roots", "visibility", "reduced"] do
        let a ← expected.getObjVal? field
        let b ← computed.getObjVal? field
        if a != b then
          throw s!"command {count} {e.input.kind} hour {s.hour} field {field} expected {a} computed {b}"
      throw s!"command {count} differs in an unreported field"
    s := actual
    count := count + 1
  return count

def main : IO Unit := do
  let stdin ← IO.getStdin
  repeat
    let line ← stdin.getLine
    if line.isEmpty then break
    match Json.parse line >>= fromJson? >>= checkTrace with
    | .ok n => IO.println s!"ok {n}"
    | .error msg => throw (IO.userError msg)
