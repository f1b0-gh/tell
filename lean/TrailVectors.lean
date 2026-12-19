import Tell.Geometry
import Tell.Trail
import Lean.Data.Json
open Tell.Trail

-- Compare every ordered pair, using 6 for non-neighbours.
private def geometryVectors (n : Nat) : Lean.Json :=
  let cells := Tell.Hex.board n
  let offsets : List (Int × Int) := [(1,0), (0,1), (-1,1), (-1,0), (0,-1), (1,-1)]
  let rows := cells.map fun p =>
    let name := String.singleton (Char.ofNat ('A'.toNat + p.1)) ++ toString (p.2+1)
    let bearings := cells.map fun q =>
      offsets.idxOf ((q.1 : Int) - p.1, (q.2 : Int) - p.2)
    Lean.Json.arr #[Lean.toJson (Tell.Hex.axial n p), Lean.toJson name,
      Lean.toJson (cells.idxOf p), Lean.toJson (cells.map (Tell.Hex.distance p)),
      Lean.toJson bearings]
  Lean.Json.arr #[Lean.toJson (cells.idxOf (n,n)), Lean.toJson rows]

def main : IO Unit := do
  let pairs := (List.range 5).flatMap fun first =>
    (List.range 4).map fun draw => lead first draw
  let gates := (List.range 3).flatMap fun d =>
    [none, some false, some true].map (sealed (d+1))
  let heat := (List.range 4).flatMap fun base =>
    (List.range 12).flatMap fun h =>
      (List.range 128).map fun count => severity base (h+1) count
  let flags := [false, true]
  let landings := (List.range 100).flatMap fun r =>
    flags.flatMap fun c => flags.map fun b =>
      match land r c b with
      | .cold => "Cold"
      | .occupied => "Occupied"
      | .blocked => "Blocked"
      | .flared => "Flared"
  let windows := flags.flatMap fun d => (List.range 12).flatMap fun start =>
    (List.range 12).map fun h => scheduled d (start+1) (h+1)
  let budgets := (List.range 5).flatMap fun n => flags.map (budget n)
  IO.println (Lean.Json.mkObj [
    ("geometry", Lean.toJson ((List.range 6).map fun i => geometryVectors (i+1))),
    ("pairs", Lean.toJson pairs), ("gates", Lean.toJson gates), ("heat", Lean.toJson heat),
    ("landings", Lean.toJson landings), ("windows", Lean.toJson windows),
    ("budgets", Lean.toJson budgets)]).compress
