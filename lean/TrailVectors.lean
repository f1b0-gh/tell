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
  IO.println (Lean.toJson (pairs, gates, heat)).compress
