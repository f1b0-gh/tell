import Lean.Data.Json
import Std

/-! The player-facing inputs to v1 validation. The command constructors use the
same representation as the Rust journal, including ballot calls. -/
namespace Tell
open Lean

inductive Origin where
  | Natural | Accidental | Hostile
  deriving FromJson, ToJson, BEq, Repr, DecidableEq

inductive Command where
  | Deploy : Nat → Nat → Command
  | Move : Nat → Nat → Command
  | Recall : Nat → Command
  | Resupply : Nat → Command
  | Observe : Nat → Command
  | Ranged : Nat → Command
  | Close : Nat → Nat → Nat → Command
  | Prevent : Nat → Command
  | Patrol : Nat → Command
  | Investigate : Nat → Command
  | MovePost : Nat → Command
  | EndHour
  | Ballot (present : Bool) (calls : List (Option Origin))
  deriving FromJson, ToJson, BEq, Repr, DecidableEq

def Command.ballot : Command → Bool
  | .Ballot .. => true
  | _ => false

inductive Rejection where
  | Phase | Budget | Target | Unit | Resource | Away | Ballot
  deriving FromJson, ToJson, BEq, Repr

structure Ground where
  q : Int
  r : Int
  zone : Nat
  walk : Bool
  value : Nat
  near : List Nat
  deriving FromJson

structure Geometry where
  tiles : List Ground
  settlements : List Nat
  deriving FromJson

def Geometry.distance (g : Geometry) (a b : Nat) : Nat :=
  match g.tiles[a]?, g.tiles[b]? with
  | some x, some y =>
    let q := x.q - y.q
    let r := x.r - y.r
    max q.natAbs (max r.natAbs (q+r).natAbs)
  | _, _ => 255

def Geometry.walk (g : Geometry) (id : Nat) := g.tiles[id]?.any (·.walk)

inductive Position where
  | Base | At : Nat → Position | Inbound : Nat → Position | Returning
  deriving FromJson, ToJson, BEq, Repr

structure Scout where
  position : Position
  endurance : Nat
  deriving FromJson, ToJson, BEq, Repr

def Scout.active (u : Scout) : Option Nat :=
  match u.position with
  | .At id => if u.endurance > 0 then some id else none
  | _ => none

structure Crew where
  fit : Bool
  fatigue : Nat
  committed : Bool
  deriving FromJson, ToJson, BEq, Repr

def rested (cs : List Crew) (role : Nat) : Bool :=
  cs[role]?.any fun c => c.fit && c.fatigue < 80

structure Assets where
  crew : List Crew
  units : List Scout
  barriers : List Bool
  watched : List Bool
  post : Nat
  deriving FromJson, ToJson, BEq, Repr

inductive Occupancy where
  | Clear | Fire : Nat → Nat → Occupancy | Lost
  deriving FromJson, ToJson, BEq, Repr

structure Sighting where
  hour : Nat
  state : Occupancy
  deriving FromJson, ToJson, BEq, Repr

structure CaseStatus where
  handled : Bool
  known : Bool
  deriving FromJson, ToJson, BEq, Repr

structure Public where
  hour : Nat
  phase : Nat
  orders : Nat
  ranged : Nat
  close : Nat
  assets : Assets
  seen : List (Option Sighting)
  cases : List CaseStatus

def current (v : Public) (id : Nat) : Option Occupancy := do
  let some sight ← v.seen[id]? | none
  if sight.hour == v.hour then some sight.state else none

def observedFire (v : Public) (id : Nat) : Bool :=
  match current v id with
  | some (.Fire ..) => true
  | _ => false

def rejectOrder (v : Public) (g : Geometry) (cmd : Command) : Option Rejection :=
  let a := v.assets
  let clear := fun id => current v id == some .Clear
  match cmd with
  | .Deploy u id =>
    if a.units[u]?.any (fun s => s.position == .Base && s.endurance > 0)
      && g.walk id && 1 ≤ g.distance a.post id && g.distance a.post id ≤ 3
    then none else some .Unit
  | .Move u id =>
    if (a.units[u]?.bind Scout.active).any (fun atId => g.distance atId id == 1) && g.walk id
    then none else some .Unit
  | .Recall u =>
    if a.units[u]?.any (fun s => s.position matches .At _) then none else some .Unit
  | .Resupply u =>
    if a.units[u]?.any (fun s => s.position == .Base && s.endurance != 8) then none else some .Unit
  | .Observe u => if (a.units[u]?.bind Scout.active).isSome then none else some .Unit
  | .Ranged id =>
    if !observedFire v id then some .Target
    else if v.ranged == 0 then some .Resource else none
  | .Close id role stage =>
    if !observedFire v id || g.distance id stage != 1 || !g.walk stage then some .Target
    else if v.close == 0 || !a.crew[role]?.any (fun c => c.fit && !c.committed)
      then some .Resource else none
  | .Prevent id =>
    if clear id && a.barriers[id]? == some false then none else some .Target
  | .Patrol z => if a.watched[z]? == some false then none else some .Target
  | .Investigate h =>
    if !a.crew[3]?.any (·.fit) then some .Resource
    else if v.cases[h]?.any (fun c => c.handled && !c.known) then none else some .Target
  | .MovePost id =>
    if !g.walk id || !clear id || g.distance id a.post != 1 then some .Target
    else if a.units.any (·.position != .Base) || a.crew.any (·.committed)
      then some .Away else none
  | _ => some .Phase

def validate (v : Public) (g : Geometry) (cmd : Command) : Option Rejection :=
  if v.phase = 1 then
    match cmd with
    | .Ballot _ calls => if calls.length = v.cases.length then none else some .Ballot
    | _ => some .Phase
  else if v.phase ≠ 0 ∨ cmd.ballot then some .Phase
  else if cmd = .EndHour then none
  else if v.orders = 0 then some .Budget
  else rejectOrder v g cmd

-- Enumerate in display order, using only observations. The ballot is submitted
-- separately. Validation filters every candidate, even with no orders left.
def legalActions (v : Public) (g : Geometry) : List Command :=
  if v.phase != 0 then [] else
  let ids := List.range g.tiles.length
  let scouts : List Command := (List.range v.assets.units.length).flatMap fun u =>
    match v.assets.units[u]?.map Scout.position with
    | some .Base => ids.map (.Deploy u ·) ++ [.Resupply u]
    | some (.At id) =>
      ((g.tiles[id]?.map (·.near)).getD []).map (.Move u ·) ++ [.Observe u, .Recall u]
    | _ => []
  let targets : List Command := ids.flatMap fun id =>
    match current v id with
    | some (.Fire ..) =>
      .Ranged id :: (List.range 4).flatMap fun role =>
        ((g.tiles[id]?.map (·.near)).getD []).map (.Close id role ·)
    | some .Clear => [.Prevent id, .MovePost id]
    | _ => []
  let patrols := (List.range 5).map Command.Patrol
  let cases := (List.range v.cases.length).map Command.Investigate
  (scouts ++ targets ++ patrols ++ cases ++ [Command.EndHour]).filter (fun c => (validate v g c).isNone)

end Tell
