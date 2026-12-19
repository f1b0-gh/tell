import Tell.Operations

/-! A deterministic projection of Tell. Random inputs and eligible edges are
supplied explicitly. Codes 0, 1..3 and 4 mean clear, active and lost. -/
namespace Tell
open Lean
structure Root where
  cell : Nat
  origin : Origin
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
  assets : Assets
  memory : Memory
  score : Option Score
  deriving FromJson, ToJson, BEq, Repr

structure Edge where
  source : Nat
  target : Nat
  sensitivity : Nat
  direction : Nat
  roll : Nat
  deriving FromJson
structure Exposure where
  role : Nat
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

structure Draws where
  present : Bool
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
  deriving FromJson

structure Input extends Draws where
  command : Command
  geometry : Geometry

def project (s : Snapshot) : Public :=
  ⟨s.hour, s.phase, s.orders, s.ranged, s.close, s.assets, s.memory.seen, s.memory.cases⟩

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
  let clear := i.weather.filter fun w => s.cells[w.cell]? == some 0
  let natural := (clear.filter fun w =>
    w.natural < 2 * (w.sensitivity + i.strength)).map (·.cell)
  let accidents := (clear.filter fun w =>
    3 ≤ s.hour && s.hour ≤ 9 && w.access > 0 && !natural.contains w.cell &&
    w.accident < (if w.barrier then 6 else 12)).map (·.cell)
  let available := i.candidates.filter fun c =>
    s.cells[c.cell]? == some 0 && !natural.contains c.cell && !accidents.contains c.cell
  let attack := decideAttack ⟨i.ready, available, s.visibility, i.sample⟩
  let born := fun (cause : Origin) (ids : List Nat) => ids.map fun id => Root.mk id cause s.hour
  born .Natural natural ++ born .Accidental accidents ++ born .Hostile attack

def active (cells : List Nat) (id : Nat) : Bool :=
  let x := cells[id]?.getD 0
  x > 0 && x < 4

-- Candidates may be unordered. Neither this hour's starts nor its arrivals
-- are eligible sources. A hit can only claim a previously clear target.
def succeeds (s : Snapshot) (i : Input) (e : Edge) : Bool :=
  active s.cells e.source && s.cells[e.target]? == some 0 &&
    s.assets.barriers[e.target]? == some false && e.roll < spreadChance e i

def winningEdges (s : Snapshot) (i : Input) : List Edge :=
  (i.edges.filter (succeeds s i)).mergeSort (fun a b => a.source ≤ b.source)

def arrivals (s : Snapshot) (i : Input) : List Nat :=
  (starts s i).map (·.cell) ++ (winningEdges s i).map (·.target)

-- Zero denotes no active incident. New roots precede all incoming fronts.
def familyAt (s : Snapshot) (roots : List Nat) (edges : List Edge) (id level : Nat) : Nat :=
  if level = 0 ∨ level = 4 then 0
  else if roots.contains id then s.roots.length + roots.idxOf id + 1
  else if let some e := edges.find? (fun e => e.target == id) then s.families[e.source]?.getD 0
  else s.families[id]?.getD 0

def familyMap (s : Snapshot) (cells roots : List Nat) (edges : List Edge) : List Nat :=
  cells.mapIdx (familyAt s roots edges)

def resolve (s : Snapshot) (i : Input) (incoming : List Nat) (id level : Nat) : Nat :=
  match i.command with
  | .EndHour =>
    if level == 0 then if incoming.contains id then 1 else 0
    else if s.reduced.contains id then level else level + 1
  | .Ranged target =>
    if id == target && i.roll < responseChance (rested s.assets.crew 2) level i.disruption
    then 0 else level
  | .Close target .. => if id == target then level - 1 else level
  | _ => level

def update (f : Nat → Nat → Nat) (idx : Nat) : List Nat → List Nat
  | [] => []
  | x :: xs =>
    (if x == 4 then 4 else min 4 (f idx x)) :: update f (idx+1) xs

def action (s : Snapshot) (i : Input) : Snapshot :=
  let cells := update (resolve s i []) 0 s.cells
  let families := familyMap s cells [] []
  let reduced := match i.command with
    | .Close id .. => if cells[id]?.getD 0 > 0 then (id :: s.reduced).eraseDups.mergeSort else s.reduced
    | _ => s.reduced
  let z := signalZone i.geometry s.assets i.command
  let visibility := s.visibility.mapIdx fun j v =>
    min 31 (v + if j == z then signalCost i.command else 0)
  { s with
    cells, families, reduced, visibility
    assets := actAssets s.assets i.command
    memory := actMemory i.geometry cells families s.hour s.memory s.assets i.command
    orders := s.orders - 1
    ranged := s.ranged - (if i.command matches .Ranged _ then 1 else 0)
    close := s.close - (if i.command matches .Close .. then 1 else 0) }

def lostZones (g : Geometry) (cells : List Nat) : Nat :=
  (g.settlements.filter fun id => cells[id]? == some 4).length

def endHour (s : Snapshot) (i : Input) : Snapshot :=
  let cells := update (resolve s i (arrivals s i)) 0 s.cells
  let nearby := fun (radius : Nat) =>
    (List.range cells.length).any fun id => active cells id && i.geometry.distance s.assets.post id ≤ radius
  let reached := nearby 1
  let hurt := (i.exposures.filter (injured i)).map (·.role)
  let fit := s.fit - hurt.length - reached.toNat
  let done := s.hour >= 12 || fit == 0 || lostZones i.geometry cells > 2
  let hour := if done then s.hour else min 12 (s.hour + 1)
  let families := familyMap s cells ((starts s i).map (·.cell)) (winningEdges s i)
  let assets := tickAssets s.assets hurt reached done
  { s with
    hour, fit, cells, families, assets
    phase := if done then 1 else 0
    orders := if done then 0 else 1 + fit - (nearby 2).toNat
    roots := s.roots ++ starts s i
    reduced := []
    ranged := s.ranged - reached.toNat
    close := s.close - (reached && s.ranged == 0).toNat
    visibility := if done then s.visibility else s.visibility.map (· - 4)
    memory := if done then s.memory else observeBase i.geometry cells families hour s.memory assets }

def tally (s : Snapshot) (i : Input) : Option Score :=
  match i.command with
  | .Ballot present calls =>
    let settlements := lostZones i.geometry s.cells
    let loss := (s.cells.zip i.geometry.tiles).foldl
      (fun total (level,t) => if level = 4 then total + t.value else total) 0
    let correct := ((calls.zip s.memory.handles).filter fun (guess,root) =>
      guess.isSome && guess == s.roots[root]?.map Root.origin).length
    some ⟨4 - s.fit, s.fit > 0 && settlements < 3, settlements, loss, correct, present == i.present⟩
  | _ => none

def admissible (s : Snapshot) (i : Input) : Prop :=
  validate (project s) i.geometry i.command = none

def step (s : Snapshot) (i : Input) : Snapshot :=
  if validate (project s) i.geometry i.command ≠ none then s
  else if i.command.ballot then {s with phase := 2, score := tally s i}
  else if i.command = .EndHour then endHour s i
  else action s i

def dawn (opening : Nat) (cause : Origin) (g : Geometry) : Snapshot :=
  let cells := (List.range 127).map fun j => if j == opening then 1 else 0
  let assets : Assets := ⟨List.replicate 4 ⟨true,0,false⟩, List.replicate 3 ⟨.Base,8⟩,
    List.replicate 127 false, List.replicate 5 false, 63⟩
  let initial : Memory := ⟨List.replicate 127 none, [], []⟩
  let spotted := see cells cells 1 initial opening
  { hour := 1, phase := 0, orders := 5, fit := 4, ranged := 8, close := 4,
    cells, families := cells, assets
    memory := observeBase g cells cells 1 spotted assets
    roots := [⟨opening, cause, 1⟩]
    visibility := List.replicate 5 0
    reduced := []
    score := none }

-- Upper bound on commands remaining, including EndHour and the final ballot.
def remaining (s : Snapshot) : Nat :=
  if s.phase = 0 then (12 - s.hour) * 6 + s.orders + 2
  else if s.phase = 1 then 1 else 0

end Tell
