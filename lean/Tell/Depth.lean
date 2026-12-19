import Tell.Step
import Tell.Trail

/-! Mechanics for first-day, default-tuning v3 and v4 games. As for the
classic projection, geometry, eligible candidates, edge and contact inputs
and bounded random draws come from the private trace. -/
namespace Tell.Depth
open Lean

inductive Profile where
  | Opportunist | Demonstrative | Targeted | Infiltrated
  deriving FromJson, BEq

structure Day where
  version : Nat
  intensity : Nat
  chance : Nat
  home : Option Nat
  profile : Option Profile
  clues : List (List Nat)
  deriving FromJson

structure Plan where
  ring : List Nat
  offset : Nat
  clue : Nat
  weak : Nat
  lead : Nat
  partner : Nat
  spark : Nat
  deriving FromJson

structure Rolls where
  ready : Nat
  watch : Nat
  plans : List Plan
  deriving FromJson

structure Reading where
  hour : Nat
  heard : Bool
  deriving FromJson, BEq, Repr

structure Warning where
  cell : Nat
  due : Nat
  deriving FromJson, BEq, Repr

structure Evidence where
  weak : Option Nat := none
  clue : Option Nat := none
  lead : Option (List Nat) := none
  warning : Option Warning := none
  deriving FromJson, BEq, Repr

inductive Result where
  | Cold | Occupied | Blocked | Flared
  deriving FromJson, BEq, Repr, DecidableEq

structure Spot where
  root : Nat
  warning : Warning
  result : Result
  deriving FromJson, BEq, Repr

structure Extra where
  built : Nat := 0
  chance : Nat
  watch : List Reading := []
  cooldown : Bool := false
  attention : List Nat := List.replicate 5 0
  reports : List Bool := List.replicate 5 false
  evidence : List Evidence := [{}]
  spots : List Spot := []
  deriving FromJson, BEq, Repr

def intensity (roll : Nat) : Nat := if roll == 2 then 2 else 1

def chance (roll : Nat) : Nat := 5 + roll * 30

def dawn (opening : Nat) (cause : Origin) (g : Geometry) (d : Day) : Snapshot × Extra :=
  let s := Tell.dawn opening cause g
  let cells := s.cells.set opening (if d.version == 4 then intensity d.intensity else 1)
  let chance := if d.version == 4 then chance d.chance else 35
  ({ s with orders := 4, ranged := 4, cells
            memory := see cells s.families 1 s.memory opening }, { chance })

def exhausted (built : Nat) (cmd : Command) : Bool :=
  (cmd matches .Prevent _) && built ≥ 2

def check (v : Public) (g : Geometry) (built : Nat) (cmd : Command) : Option Rejection :=
  if v.phase == 0 && v.orders > 0 && exhausted built cmd then some .Resource
  else validate v g cmd

theorem no_third_barrier (v : Public) (g : Geometry) (id : Nat)
    (openDay : v.phase = 0) (hasOrders : 0 < v.orders) :
    check v g 2 (.Prevent id) = some .Resource := by
  simp [check, exhausted, openDay, hasOrders]

def listen (hour : Nat) (monitor attempt : Bool) (roll : Nat) : List Reading :=
  if hour < 12 && monitor then [⟨hour, decide (roll < (if attempt then 80 else 5))⟩] else []

theorem silence_without_watch (hour : Nat) (attempt : Bool) (roll : Nat) :
    listen hour false attempt roll = [] := by simp [listen]

theorem one_reading (hour : Nat) (monitor attempt : Bool) (roll : Nat) :
    (listen hour monitor attempt roll).length ≤ 1 := by
  unfold listen
  split <;> simp

def landing (roll chance : Nat) (clear barrier : Bool) : Result :=
  if roll ≥ chance then .Cold
  else if !clear then .Occupied
  else if barrier then .Blocked else .Flared

theorem protected_never_flares (roll chance : Nat) (clear : Bool) :
    landing roll chance clear true ≠ .Flared := by
  cases clear <;> unfold landing <;> split <;> simp

def sign (rows : List (List Nat)) (o : Origin) (roll : Nat) : Nat :=
  let index := match o with | .Natural => 0 | .Accidental => 1 | .Hostile => 2
  let row := rows[index]?.getD []
  let first := row[0]?.getD 0
  if roll < first then 0 else if roll < first + row[1]?.getD 0 then 1 else 2

def sites (p : Plan) : List Nat :=
  if p.ring.length < 3 then [] else
  [0,1,2].filterMap fun n => p.ring[(p.offset + n * p.ring.length / 3) % p.ring.length]?

def warning (id : Nat) (r : Root) (hour : Nat) (p : Plan) (clue : Nat) : Option Warning :=
  let due := Trail.due (id == 0) r.hour
  if due ≥ 12 || due < hour then none else (sites p)[clue]?.map (⟨·, due⟩)

def resize (m : Memory) (e : Extra) : Extra :=
  { e with evidence := m.handles.mapIdx fun h _ => e.evidence[h]?.getD {} }

def investigate (d : Day) (s : Snapshot) (e : Extra) (rolls : Rolls) (h : Nat) :
    Snapshot × Extra := Id.run do
  let some root := s.memory.handles[h]? | return (s,e)
  let some r := s.roots[root]? | return (s,e)
  let some p := rolls.plans[root]? | return (s,e)
  let clue := sign d.clues r.origin p.clue
  let alert := warning root r s.hour p clue
  let first := if r.origin == .Hostile then d.home.getD 0 else p.lead
  let pair := Trail.lead first p.partner
  let lead := if d.profile.isSome then some [pair.1, pair.2] else none
  let memory := if alert.isSome then
      (sites p).foldl (see s.cells s.families s.hour) s.memory else s.memory
  let evidence := e.evidence.modify h fun old =>
    {old with clue := some clue, lead, warning := alert}
  return ({s with memory}, resize memory {e with evidence})

def order (d : Day) (s : Snapshot) (e : Extra) (i : Input) (rolls : Rolls) :
    Snapshot × Extra :=
  let next := action s i
  match i.command with
  | .Prevent _ => (next, {e with built := e.built + 1})
  | .Investigate h => investigate d next e rolls h
  | _ =>
    let evidence := e.evidence.mapIdx fun h old =>
      let root := s.memory.handles[h]?.getD s.roots.length
      if d.profile.isSome && !s.memory.cases[h]?.any (·.handled) &&
          next.memory.cases[h]?.any (·.handled) then
        match s.roots[root]?, rolls.plans[root]? with
        | some r, some p =>
          { old with weak := some (sign [[46,33,21],[25,50,25],[20,25,55]] r.origin p.weak) }
        | _, _ => old
      else old
    (next, resize next.memory {e with evidence})

def priority (nearPost guarded settlement approach : Bool) : Nat :=
  if nearPost then (if guarded then 3 else 12)
  else if guarded then 1
  else if settlement then 6
  else if approach then 2
  else 1

def factor (g : Geometry) (a : Assets) (id : Nat) : Nat :=
  priority (decide (g.distance id a.post ≤ 1)) (a.barriers[id]?.getD true)
    (g.settlements.contains id)
    (g.settlements.any fun v => g.distance id v == 1 && a.barriers[v]? == some false)

theorem factor_bounds (g : Geometry) (a : Assets) (id : Nat) :
    1 ≤ factor g a id ∧ factor g a id ≤ 12 := by
  simp only [factor, priority]
  repeat' (first | decide | split)

def weight (d : Day) (s : Snapshot) (e : Extra) (g : Geometry) (c : Candidate) : Nat :=
  let base := 2 * c.value + c.access - s.visibility[c.zone]?.getD 0
  let attention := e.attention[c.zone]?.getD 0
  let home := d.home == some c.zone
  let localBoost := if home then 3 else 1
  let strong := if home then 5 else 1
  let profile := match d.profile with
    | none => base
    | some .Opportunist => (base - attention) * localBoost
    | some .Demonstrative =>
      base * strong * (1 + (g.settlements.contains c.cell).toNat + (attention > 0 : Bool).toNat)
    | some .Targeted => if home then base * strong else 0
    | some .Infiltrated => base * localBoost * (if g.distance s.assets.post c.cell ≤ 2 then 2 else 1)
  min 255 (profile * (if d.version == 4 then factor g s.assets c.cell else 1))

def pick (f : Candidate → Nat) (draw : Nat) : List Candidate → Option Candidate
  | [] => none
  | c :: cs => if draw < f c then some c else pick f (draw - f c) cs

def starts (d : Day) (s : Snapshot) (e : Extra) (i : Input) (r : Rolls) :
    List Root × Extra :=
  if s.hour ≥ 12 then ([],e) else
  let clear := i.weather.filter fun w => s.cells[w.cell]? == some 0
  let natural := (clear.filter fun w =>
    w.natural < 6 * (w.sensitivity + i.strength)).map (·.cell)
  let accidents := (clear.filter fun w =>
    3 ≤ s.hour && s.hour ≤ 9 && w.access > 0 && !natural.contains w.cell &&
    w.accident < (if s.assets.barriers[w.cell]? == some true then 18 else 36)).map (·.cell)
  let available := i.candidates.filter fun c =>
    s.cells[c.cell]? == some 0 && !natural.contains c.cell && !accidents.contains c.cell
  let attempt := d.home.isSome && !e.cooldown && r.ready == 0
  let hit := if attempt then pick (weight d s e i.geometry) i.sample available else none
  let attention := match hit with
    | some c => if d.profile.isSome then e.attention.modify c.zone (fun n => min 3 (n+1)) else e.attention
    | none => e.attention
  let monitor := d.version == 4 && (s.assets.watched.contains true ||
      (s.assets.units[2]?.bind Scout.active).isSome)
  let watch := e.watch ++ listen s.hour monitor attempt r.watch
  let born := fun (cause : Origin) (ids : List Nat) => ids.map fun id => Root.mk id cause s.hour
  (born .Natural natural ++ born .Accidental accidents ++ born .Hostile (hit.toList.map (·.cell)),
    {e with attention, watch, cooldown := hit.isSome})

def flares (d : Day) (s : Snapshot) (e : Extra) (r : Rolls) (reserved : List Nat) :
    List Spot := Id.run do
  let mut busy := reserved
  let mut records := []
  for (root, id) in s.roots.zipIdx do
    if !Trail.scheduled (id == 0) root.hour s.hour then continue
    let some p := r.plans[id]? | continue
    let some w := warning id root s.hour p (sign d.clues root.origin p.clue) | continue
    let clear := s.cells[w.cell]? == some 0 && !busy.contains w.cell
    let result := landing p.spark (if id == 0 then e.chance else 35) clear
      (s.assets.barriers[w.cell]?.getD true)
    if result == .Flared then busy := w.cell :: busy
    records := records ++ [Spot.mk id w result]
  return records

def endHour (d : Day) (s : Snapshot) (e : Extra) (i : Input) (r : Rolls) :
    Snapshot × Extra :=
  let (born, activity) := starts d s e i r
  let roots := born.map (·.cell)
  let spots := flares d s e r roots
  let lit := spots.filter (·.result == .Flared)
  let edges := winningEdges s i
  let incoming := roots ++ lit.map (·.warning.cell) ++ edges.map (·.target)
  let cells := update (resolve s i incoming) 0 s.cells
  let nearby := fun (radius : Nat) =>
    (List.range cells.length).any fun id => active cells id && i.geometry.distance s.assets.post id ≤ radius
  let reached := nearby 1
  let hurt := (i.exposures.filter (injured i)).map (·.role)
  let fit := s.fit - hurt.length - reached.toNat
  let done := s.hour >= 12 || fit == 0 || lostZones i.geometry cells > 2
  let hour := if done then s.hour else min 12 (s.hour + 1)
  let families := lit.foldl (fun acc spot => acc.set spot.warning.cell (spot.root + 1))
    (familyMap s cells roots edges)
  let assets := tickAssets s.assets hurt reached done
  let memory := if done then s.memory else observeBase i.geometry cells families hour s.memory assets
  let reports := if done then e.reports else (List.range 5).map fun z =>
    incoming.any fun id => i.geometry.tiles[id]?.any (·.zone == z) &&
      i.geometry.settlements.any (fun v => i.geometry.distance v id ≤ 2)
  let next := { s with
    hour, fit, cells, families, assets, memory
    phase := if done then 1 else 0
    orders := if done then 0 else Trail.budget fit (nearby 2)
    roots := s.roots ++ born
    reduced := []
    ranged := s.ranged - reached.toNat
    close := s.close - (reached && s.ranged == 0).toNat
    visibility := if done then s.visibility else s.visibility.map (· - 4) }
  (next, resize memory {activity with reports, built := if done then e.built else 0
                                      spots := e.spots ++ spots})

theorem shift_limit (d : Day) (s : Snapshot) (e : Extra) (i : Input) (r : Rolls) :
    (endHour d s e i r).1.orders ≤ 4 := by
  simp only [endHour]
  split
  · decide
  · exact (Trail.shift_budget _ _).2

def step (d : Day) (s : Snapshot) (e : Extra) (i : Input) (r : Rolls) :
    Snapshot × Extra :=
  if check (project s) i.geometry e.built i.command ≠ none then (s,e)
  else if i.command.ballot then ({s with phase := 2, score := tally s i}, e)
  else if i.command = .EndHour then endHour d s e i r
  else order d s e i r

theorem rejected_unchanged (d : Day) (s : Snapshot) (e : Extra) (i : Input) (r : Rolls)
    (bad : check (project s) i.geometry e.built i.command ≠ none) :
    step d s e i r = (s,e) := by simp [step, bad]

end Tell.Depth
