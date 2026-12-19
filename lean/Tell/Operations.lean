import Tell.Public

namespace Tell
open Lean

def actScout (cmd : Command) (u : Nat) (s : Scout) : Scout :=
  match cmd with
  | .Deploy j id | .Move j id =>
    if u = j then ⟨if u = 2 then .Inbound id else .At id, s.endurance - 1⟩ else s
  | .Recall j => if u = j then ⟨.Returning, s.endurance - 1⟩ else s
  | .Resupply j => if u = j then { s with endurance := 8 } else s
  | .Observe j => if u = j then { s with endurance := s.endurance - 1 } else s
  | _ => s

def tickScout (s : Scout) : Scout :=
  let fuel := if s.position == .Base then s.endurance else s.endurance - 1
  let next := if fuel == 0 then Position.Base else
    match s.position with
    | .Returning => .Base
    | .Inbound id => .At id
    | pos => pos
  ⟨next, fuel⟩

def specialist : Command → Nat
  | .Observe .. | .Patrol .. => 1
  | .Ranged .. | .Prevent .. => 2
  | .Close _ r _ => r
  | .Investigate .. => 3
  | _ => 0

def actCrew (cmd : Command) (cs : List Crew) (role : Nat) (c : Crew) : Crew :=
  let chosen := if cs[specialist cmd]?.any (·.fit) then specialist cmd else cs.findIdx (·.fit)
  let work := match cmd with
    | .MovePost .. => if c.fit then 15 else 0
    | _ => if role = chosen then 5 else 0
  let committed := match cmd with
    | .Close _ r _ => c.committed || r == role
    | _ => c.committed
  { c with fatigue := min 100 (c.fatigue + work), committed }

def actAssets (a : Assets) (cmd : Command) : Assets :=
  { crew := a.crew.mapIdx (actCrew cmd a.crew)
    units := a.units.mapIdx (actScout cmd)
    barriers := match cmd with | .Prevent id => a.barriers.set id true | _ => a.barriers
    watched := match cmd with | .Patrol z => a.watched.set z true | _ => a.watched
    post := match cmd with | .MovePost id => id | _ => a.post }

def tickAssets (a : Assets) (hurt : List Nat) (reached done : Bool) : Assets :=
  let safe := a.crew.mapIdx fun role c => c.fit && !hurt.contains role
  let first := safe.idxOf true
  { a with
    crew := a.crew.mapIdx fun role c =>
      { c with fit := safe[role]?.getD false && !(reached && role == first), committed := false }
    units := if done then a.units else a.units.map tickScout
    watched := if done then a.watched else List.replicate 5 false }

def signalCost : Command → Nat
  | .Deploy .. | .Move .. | .Recall .. | .Resupply .. | .Prevent .. => 3
  | .Observe .. => 2
  | .Ranged .. => 4
  | .Close .. => 5
  | .Patrol .. => 8
  | _ => 0

def signalZone (g : Geometry) (a : Assets) (cmd : Command) : Nat :=
  match cmd with
  | .Patrol z => z
  | _ =>
    let id := match cmd with
      | .Deploy _ id | .Move _ id | .Ranged id | .Close id .. | .Prevent id => id
      | .Recall j | .Observe j =>
        match a.units[j]?.map Scout.position with | some (.At id) => id | _ => a.post
      | _ => a.post
    (g.tiles[id]?.map Ground.zone).getD 0

-- Only a newly spotted family gets a fresh local number. Root numbers stay
-- private, even when an incident spreads to several observed cells.
structure Memory where
  seen : List (Option Sighting)
  handles : List Nat
  cases : List CaseStatus
  deriving FromJson, ToJson, BEq, Repr

def see (cells families : List Nat) (hour : Nat) (m : Memory) (id : Nat) : Memory :=
  let level := cells[id]?.getD 0
  let root := families[id]?.getD 0 - 1
  let state := match level with
    | 0 => Occupancy.Clear
    | 4 => .Lost
    | n => .Fire (m.handles.idxOf root) n
  let fresh := 0 < level && level < 4 && !m.handles.contains root
  { seen := m.seen.set id (some ⟨hour, state⟩)
    handles := if fresh then m.handles ++ [root] else m.handles
    cases := if fresh then m.cases ++ [⟨false,false⟩] else m.cases }

def survey (g : Geometry) (cells families : List Nat) (hour : Nat)
    (m : Memory) (center radius : Nat) : Memory :=
  let ids := (List.range g.tiles.length).filter fun id => g.distance center id ≤ radius
  ids.foldl (see cells families hour) m

def observeBase (g : Geometry) (cells families : List Nat) (hour : Nat)
    (m : Memory) (a : Assets) : Memory :=
  let base := survey g cells families hour m a.post 1
  let scouts := match a.units[2]?.bind Scout.active with
    | some id => survey g cells families hour base id 2
    | none => base
  (g.settlements.filter (fun id => cells[id]?.getD 0 != 0)).foldl (see cells families hour) scouts

def actMemory (g : Geometry) (cells families : List Nat) (hour : Nat)
    (m : Memory) (a : Assets) (cmd : Command) : Memory :=
  match cmd with
  | .MovePost id => survey g cells families hour m id 1
  | .Observe u => survey g cells families hour m ((a.units[u]?.bind Scout.active).getD 0)
      (if u = 2 then 2 else 1)
  | .Ranged id | .Close id .. =>
    let handled := match m.seen[id]?.join.map Sighting.state with
      | some (.Fire h _) =>
        if cells[id]? == some 0 then m.cases.modify h (fun c => {c with handled := true})
        else m.cases
      | _ => m.cases
    see cells families hour {m with cases := handled} id
  | .Investigate h => {m with cases := m.cases.modify h (fun c => {c with known := true})}
  | _ => m

structure Score where
  casualties : Nat
  survived : Bool
  settlements : Nat
  loss : Nat
  correct : Nat
  presence_correct : Bool
  deriving FromJson, ToJson, BEq, Repr

def better (a b : Score) : Bool :=
  if a.casualties ≠ b.casualties then a.casualties < b.casualties
  else if a.survived ≠ b.survived then a.survived
  else if a.settlements ≠ b.settlements then a.settlements < b.settlements
  else if a.loss ≠ b.loss then a.loss < b.loss
  else if a.correct ≠ b.correct then a.correct > b.correct
  else a.presence_correct && !b.presence_correct

end Tell
