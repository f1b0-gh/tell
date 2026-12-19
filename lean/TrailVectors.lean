import Tell.Trail
import Lean.Data.Json
open Tell.Trail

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
    ("pairs", Lean.toJson pairs), ("gates", Lean.toJson gates), ("heat", Lean.toJson heat),
    ("landings", Lean.toJson landings), ("windows", Lean.toJson windows),
    ("budgets", Lean.toJson budgets)]).compress
