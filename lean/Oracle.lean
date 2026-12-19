import Tell
open Lean Tell
structure Event where
  input : Input
  after : Snapshot
  deriving FromJson
structure Trace where
  opening : Nat
  initial : Snapshot
  events : List Event
  deriving FromJson

def checkTrace (t : Trace) : Except String Nat := do
  let mut s := t.initial
  if t.opening >= 127 || s != dawn t.opening then throw "invalid dawn"
  let mut count := 0
  if t.events.isEmpty then throw "empty trace"
  for e in t.events do
    let actual := step s e.input
    if remaining actual >= remaining s then throw s!"no progress on command {count}"
    if actual != e.after then
      throw s!"command {count} {e.input.kind} differs\nexpected {toJson e.after}\ncomputed {toJson actual}"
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
