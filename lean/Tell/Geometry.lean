import Tell.Invariant
import Tell.Depth

/-! A board in display coordinates, with zero-based columns and rows.
    Rust constructs the same board by clipping signed axial coordinates. -/
namespace Tell.Hex

abbrev Point := Nat × Nat

def board (n : Nat) : List Point :=
  let axis := List.range (2*n+1)
  (axis.flatMap fun x => axis.map (fun y => (x,y))).filter fun p =>
    n ≤ p.1 + p.2 && p.1 + p.2 ≤ 3*n

def axial (n : Nat) (p : Point) : Int × Int :=
  ((p.1 : Int) - n, (p.2 : Int) - n)

def distance (p q : Point) : Nat :=
  let a := (p.1 : Int) - q.1
  let b := (p.2 : Int) - q.2
  max (max a.natAbs b.natAbs) (a+b).natAbs

theorem member (n : Nat) (x y : Nat) :
    (x,y) ∈ board n ↔ x ≤ 2*n ∧ y ≤ 2*n ∧ n ≤ x+y ∧ x+y ≤ 3*n := by
  simp [board, List.mem_flatMap, List.mem_map]
  omega

theorem distinct (n : Nat) : (board n).Nodup := by
  unfold board List.Nodup
  apply List.Pairwise.filter
  apply List.pairwise_flatMap.mpr
  constructor
  · intro x _
    apply List.pairwise_map.mpr
    simp only [ne_eq, Prod.mk.injEq, true_and]
    exact List.nodup_range
  · apply List.Pairwise.imp _ List.nodup_range
    intro x y ne p hp q hq h
    obtain ⟨_, _, rfl⟩ := List.mem_map.mp hp
    obtain ⟨_, _, rfl⟩ := List.mem_map.mp hq
    exact ne (Prod.mk.inj h).1

theorem round_trip (n i : Nat) (h : i < (board n).length) :
    (board n).idxOf (board n)[i] = i :=
  (distinct n).idxOf_getElem i h

theorem distance_symm (p q : Point) : distance p q = distance q p := by
  simp only [distance]
  omega

theorem distance_zero (p q : Point) : distance p q = 0 ↔ p = q := by
  cases p
  cases q
  simp only [distance, Prod.mk.injEq]
  omega

theorem bounded (n : Nat) (p : Point) (h : p ∈ board n) : distance p (n,n) ≤ n := by
  obtain ⟨x,y⟩ := p
  have := (member n x y).mp h
  simp only [distance]
  omega

-- These two facts are checked by kernel reduction for every supported radius.
set_option maxRecDepth 8192 in
set_option maxHeartbeats 4000000 in
theorem layout : ∀ i : Fin 6, let n := i.val + 1
    (board n).length = 1 + 3*n*(n+1) ∧ (board n)[(board n).length / 2]? = some (n,n) := by
  decide +kernel

theorem unique_center (i : Fin 6) (j : Nat) (h : j < (board (i.val+1)).length)
    (center : (board (i.val+1))[j] = (i.val+1,i.val+1)) :
    j = (board (i.val+1)).length / 2 := by
  let n := i.val + 1
  have k : (board n).length / 2 < (board n).length := by
    have length : (board n).length = 1 + 3*n*(n+1) := (layout i).1
    omega
  have atCenter : (board n)[(board n).length / 2]? = some (n,n) := (layout i).2
  rw [List.getElem?_eq_getElem k] at atCenter
  have same : (board n)[j] = (board n)[(board n).length / 2] := center.trans (Option.some.inj atCenter).symm
  exact (round_trip n j h).symm.trans ((congrArg (board n).idxOf same).trans (round_trip n _ k))

-- This is the distance used by the command checker in Tell.Public.
theorem model_distance (g : Geometry) (a b n : Nat) (p q : Point) (x y : Ground)
    (ha : g.tiles[a]? = some x) (hb : g.tiles[b]? = some y)
    (hx : (x.q, x.r) = axial n p) (hy : (y.q, y.r) = axial n q) :
    g.distance a b = distance p q := by
  simp only [axial, Prod.mk.injEq] at hx hy
  simp only [Geometry.distance, ha, hb, distance, hx.1, hx.2, hy.1, hy.2]
  omega

def neighbors (n : Nat) (p : Point) : List Nat :=
  ((board n).zipIdx.filter (fun (q,_) => distance p q == 1)).map Prod.snd

theorem neighbor_iff (n : Nat) (p : Point) (i : Nat) :
    i ∈ neighbors n p ↔ ∃ h : i < (board n).length, distance p (board n)[i] = 1 := by
  constructor
  · intro h
    obtain ⟨⟨q,j⟩, hq, rfl⟩ := List.mem_map.mp h
    obtain ⟨inBoard, near⟩ := List.mem_filter.mp hq
    obtain ⟨hi, rfl⟩ := List.getElem?_eq_some_iff.mp
      (List.mk_mem_zipIdx_iff_getElem?.mp inBoard)
    exact ⟨hi, eq_of_beq near⟩
  · rintro ⟨hi, near⟩
    apply List.mem_map.mpr
    refine ⟨((board n)[i],i), List.mem_filter.mpr ⟨?_, ?_⟩, rfl⟩
    · exact List.mk_mem_zipIdx_iff_getElem?.mpr (List.getElem?_eq_getElem hi)
    · exact beq_iff_eq.mpr near

theorem neighbor_symm (n i j : Nat) (hi : i < (board n).length) (hj : j < (board n).length) :
    i ∈ neighbors n (board n)[j] ↔ j ∈ neighbors n (board n)[i] := by
  simp [neighbor_iff, hi, hj, distance_symm (board n)[j] (board n)[i]]

theorem no_self_neighbor (n i : Nat) (hi : i < (board n).length) :
    i ∉ neighbors n (board n)[i] := by
  have zero := (distance_zero (board n)[i] (board n)[i]).mpr rfl
  simp [neighbor_iff, zero]

-- Reuse the classic or timed stocks, opening and hidden setup. Rebuild the
-- board-sized fields before the first move, without reading the Rust snapshot.
def fitDawn (g : Geometry) (s : Snapshot) (opening : Nat) : Snapshot :=
  let size := g.tiles.length
  let cells := s.cells.take size
  let families := s.families.take size
  let assets := { s.assets with post := size / 2, barriers := List.replicate size false }
  let memory := see cells families 1 ⟨List.replicate size none, [], []⟩ opening
  { s with cells, families, assets, memory := observeBase g cells families 1 memory assets }

theorem fitDawn_size (g : Geometry) (s : Snapshot) (opening : Nat)
    (hc : g.tiles.length ≤ s.cells.length) (hf : g.tiles.length ≤ s.families.length) :
    let start := fitDawn g s opening
    start.cells.length = g.tiles.length ∧ start.families.length = g.tiles.length ∧
      start.assets.barriers.length = g.tiles.length ∧ start.assets.post = g.tiles.length / 2 := by
  simp [fitDawn, Nat.min_eq_left hc, Nat.min_eq_left hf]

-- These transition lemmas have no radius or initial-state precondition.
theorem step_size (s : Snapshot) (i : Input) : (step s i).cells.length = s.cells.length := by
  unfold step
  split
  · rfl
  split
  · rfl
  split <;> apply update_length

theorem investigate_cells (d : Depth.Day) (s : Snapshot) (e : Depth.Extra)
    (r : Depth.Rolls) (h : Nat) : (Depth.investigate d s e r h).1.cells = s.cells := by
  simp only [Depth.investigate, Id.run, pure, Pure.pure]
  split <;> try rfl
  split <;> try rfl
  split <;> rfl

theorem depth_size (d : Depth.Day) (s : Snapshot) (e : Depth.Extra)
    (i : Input) (r : Depth.Rolls) :
    (Depth.step d s e i r).1.cells.length = s.cells.length := by
  unfold Depth.step
  split
  · rfl
  split
  · rfl
  split
  · apply update_length
  · unfold Depth.order
    split <;> simp only [investigate_cells, action, update_length]

end Tell.Hex
