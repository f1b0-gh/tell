import Lean.Data.Json
import Std

/-! A deterministic projection of Tell. Random inputs and eligible edges are
supplied explicitly. Codes 0, 1..3 and 4 mean clear, active and lost. -/
namespace Tell
open Lean
structure Root where
  cell : Nat
  origin : String
  hour : Nat
  deriving FromJson, ToJson, BEq, Repr

structure Weather where
  cell : Nat
  sensitivity : Nat
  access : Nat
  barrier : Bool
  natural : Nat
  accident : Nat
  deriving FromJson

structure Snapshot where
  hour : Nat
  phase : Nat
  orders : Nat
  fit : Nat
  ranged : Nat
  close : Nat
  cells : List Nat
  families : List Nat
  roots : List Root
  visibility : List Nat
  reduced : List Nat
  deriving FromJson, ToJson, BEq, Repr

structure Edge where
  source : Nat
  target : Nat
  sensitivity : Nat
  direction : Nat
  roll : Nat
  deriving FromJson
structure Exposure where
  level : Nat
  direction : Nat
  cover : Bool
  contact : Nat
  shift : Nat
  deriving FromJson
structure Candidate where
  cell : Nat
  zone : Nat
  value : Nat
  access : Nat
  deriving FromJson
structure OpponentView where
  ready : Bool
  candidates : List Candidate
  signal : List Nat
  sample : Nat

structure Input where
  kind : String
  cell : Nat
  zone : Nat
  specialist : Bool
  fatigue : Nat
  disruption : Nat
  roll : Nat
  weather : List Weather
  ready : Bool
  candidates : List Candidate
  sample : Nat
  edges : List Edge
  severity : Nat
  wind : Nat
  strength : Nat
  newWind : Nat
  newStrength : Nat
  exposures : List Exposure
  adjacent : List Nat
  alert : List Nat
  settlements : List Nat
  deriving FromJson

def responseChance (rested : Bool) (level disruption : Nat) : Nat :=
  (60 + (if rested then 15 else 0)) - (10 * disruption + 15 * (level - 1))

def spreadChance (e : Edge) (i : Input) : Nat :=
  let base := 10 * (e.sensitivity + i.severity)
  let down := if i.strength > 0 && e.direction == i.wind then 15 * i.strength else 0
  let up := if i.strength > 0 && e.direction == (i.wind + 3) % 6 then 10 else 0
  min 100 (base + down - up)

def exposed (dir wind strength : Nat) : Bool :=
  strength > 0 && [0,1,5].contains ((dir + 6 - wind) % 6)

def risk (e : Exposure) (wind strength : Nat) : Nat :=
  let extra := if exposed e.direction wind strength then strength else 0
  min 100 (10 * (e.level - 1 + extra) - if e.cover then 10 else 0)

def injured (i : Input) (e : Exposure) : Bool :=
  e.contact < risk e i.wind i.strength ||
    (i.wind != i.newWind && exposed e.direction i.newWind i.newStrength &&
      e.shift < risk e i.newWind i.newStrength)

def choose (signal : List Nat) (draw : Nat) : List Candidate → List Nat
  | [] => []
  | c :: cs =>
    let w := 2 * c.value + c.access - signal[c.zone]?.getD 0
    if draw < w then [c.cell] else choose signal (draw - w) cs

def decideAttack (v : OpponentView) : List Nat :=
  if v.ready then choose v.signal v.sample v.candidates else []

-- Weather contains the rolls for each eligible clear cell in cell order.
-- Resolve both hazards before choosing a hostile target from the remaining cells.
def starts (s : Snapshot) (i : Input) : List Root :=
  if s.hour ≥ 12 then [] else
  let natural := (i.weather.filter fun w =>
    w.natural < 2 * (w.sensitivity + i.strength)).map (·.cell)
  let accidents := (i.weather.filter fun w =>
    3 ≤ s.hour && s.hour ≤ 9 && w.access > 0 && !natural.contains w.cell &&
    w.accident < (if w.barrier then 6 else 12)).map (·.cell)
  let available := i.candidates.filter fun c =>
    !natural.contains c.cell && !accidents.contains c.cell
  let attack := decideAttack ⟨i.ready, available, s.visibility, i.sample⟩
  let born := fun (cause : String) (ids : List Nat) => ids.map fun id => Root.mk id cause s.hour
  born "Natural" natural ++ born "Accidental" accidents ++ born "Hostile" attack

def winningEdges (i : Input) : List Edge :=
  (i.edges.filter fun e => e.roll < spreadChance e i).mergeSort (fun a b => a.source ≤ b.source)

def arrivals (s : Snapshot) (i : Input) : List Nat :=
  (starts s i).map (·.cell) ++ (winningEdges i).map (·.target)

-- Zero denotes no active incident. New roots precede all incoming fronts.
def familyMap (s : Snapshot) (cells roots : List Nat) (edges : List Edge) : List Nat :=
  cells.mapIdx fun id level =>
    if level = 0 ∨ level = 4 then 0
    else if roots.contains id then s.roots.length + roots.idxOf id + 1
    else if let some e := edges.find? (fun e => e.target == id) then s.families[e.source]?.getD 0
    else s.families[id]?.getD 0

def resolve (s : Snapshot) (i : Input) (incoming : List Nat) (id level : Nat) : Nat :=
  if i.kind == "EndHour" then
    if level == 0 then if incoming.contains id then 1 else 0
    else if s.reduced.contains id then level else level + 1
  else if id != i.cell then level
  else if i.kind == "Ranged" && i.roll < responseChance (i.specialist && i.fatigue < 80) level i.disruption then 0
  else if i.kind == "Close" then level - 1
  else level

def update (f : Nat → Nat → Nat) (idx : Nat) : List Nat → List Nat
  | [] => []
  | x :: xs =>
    (if x == 4 then 4 else min 4 (f idx x)) :: update f (idx+1) xs

def signalCost : String → Nat
  | "Deploy" | "Move" | "Recall" | "Resupply" | "Prevent" => 3
  | "Observe" => 2
  | "Ranged" => 4
  | "Close" => 5
  | "Patrol" => 8
  | _ => 0

def action (s : Snapshot) (i : Input) : Snapshot :=
  let cells := update (resolve s i []) 0 s.cells
  let reduced := if i.kind == "Close" && cells[i.cell]?.getD 0 > 0
    then (i.cell :: s.reduced).eraseDups.mergeSort else s.reduced
  let visibility := s.visibility.mapIdx fun j v =>
    min 31 (v + if j == i.zone then signalCost i.kind else 0)
  { s with
    cells
    families := familyMap s cells [] []
    reduced
    visibility
    orders := s.orders - 1
    ranged := s.ranged - (if i.kind == "Ranged" then 1 else 0)
    close := s.close - (if i.kind == "Close" then 1 else 0) }

def active (cells : List Nat) (id : Nat) : Bool :=
  let x := cells[id]?.getD 0
  x > 0 && x < 4

def endHour (s : Snapshot) (i : Input) : Snapshot :=
  let cells := update (resolve s i (arrivals s i)) 0 s.cells
  let reached := i.adjacent.any (active cells)
  let alert := i.alert.any (active cells)
  let lost := (i.settlements.filter fun id => cells[id]?.getD 0 == 4).length
  let fit := s.fit - (i.exposures.filter (injured i)).length - reached.toNat
  let done := s.hour >= 12 || fit == 0 || lost > 2
  { hour := if done then s.hour else min 12 (s.hour + 1)
    phase := if done then 1 else 0
    orders := if done then 0 else 1 + fit - alert.toNat
    fit
    cells
    families := familyMap s cells ((starts s i).map (·.cell)) (winningEdges i)
    roots := s.roots ++ starts s i
    reduced := []
    ranged := s.ranged - reached.toNat
    close := s.close - (reached && s.ranged == 0).toNat
    visibility := if done then s.visibility else s.visibility.map (· - 4) }

-- Permission, movement geometry and observations live outside this projection.
def step (s : Snapshot) (i : Input) : Snapshot :=
  if s.phase == 1 && i.kind == "Ballot" then {s with phase := 2}
  else if s.phase != 0 || i.kind == "Ballot" then s
  else if i.kind == "EndHour" then endHour s i
  else if s.orders == 0 then s
  else action s i

end Tell

namespace Tell

def dawn (opening : Nat) (cause : String) : Snapshot :=
  { hour := 1, phase := 0, orders := 5, fit := 4, ranged := 8, close := 4,
    cells := (List.range 127).map fun j => if j == opening then 1 else 0
    families := (List.range 127).map fun j => if j == opening then 1 else 0
    roots := [⟨opening, cause, 1⟩]
    visibility := List.replicate 5 0
    reduced := [] }

def admissible (s : Snapshot) (i : Input) : Prop :=
  (s.phase = 0 ∧ i.kind ≠ "Ballot" ∧ (s.orders > 0 ∨ i.kind = "EndHour")) ∨
  (s.phase = 1 ∧ i.kind = "Ballot")

-- Upper bound on commands remaining, including EndHour and the final ballot.
def remaining (s : Snapshot) : Nat :=
  if s.phase = 0 then (12 - s.hour) * 6 + s.orders + 2
  else if s.phase = 1 then 1 else 0

end Tell
