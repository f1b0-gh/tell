import Tell.Invariant

namespace Tell

-- Hidden incident data can vary arbitrarily behind a fixed observation history.
-- Commands inspect local case numbers. Only resolution uses the private map.
def replaceSecrets (s other : Snapshot) : Snapshot :=
  { s with
    cells := other.cells
    families := other.families
    roots := other.roots
    reduced := other.reduced
    memory := {s.memory with handles := other.memory.handles}
    score := other.score }

theorem public_noninterference (s other : Snapshot) (g : Geometry) :
    project (replaceSecrets s other) = project s ∧
    legalActions (project (replaceSecrets s other)) g = legalActions (project s) g ∧
    ∀ cmd, validate (project (replaceSecrets s other)) g cmd = validate (project s) g cmd :=
  ⟨rfl, rfl, fun _ => rfl⟩

theorem admissible_noninterference (s other : Snapshot) (i : Input) (d : Draws) :
    admissible (replaceSecrets s other) {i with toDraws := d} ↔ admissible s i := Iff.rfl

theorem offered_is_legal (v : Public) (g : Geometry) (cmd : Command)
    (h : cmd ∈ legalActions v g) : validate v g cmd = none := by
  unfold legalActions at h
  split at h
  · contradiction
  · exact Option.isNone_iff_eq_none.mp (List.mem_filter.mp h).2

theorem ranged_requires_current_fire (v : Public) (g : Geometry) (id : Nat)
    (h : validate v g (.Ranged id) = none) :
    v.ranged > 0 ∧ ∃ handle level, v.seen[id]? = some (some ⟨v.hour, .Fire handle level⟩) := by
  by_cases seen : observedFire v id = true
  · have stock : v.ranged > 0 := by
      by_cases zero : v.ranged = 0
      · simp [validate, Command.ballot, rejectOrder, seen, zero] at h
        repeat' first | contradiction | split at h
      · omega
    refine ⟨stock, ?_⟩
    unfold observedFire current at seen
    cases sight : v.seen[id]? with
    | none => simp [sight] at seen
    | some x =>
      cases x with
      | none => simp [sight] at seen
      | some x =>
        obtain ⟨hour,state⟩ := x
        by_cases time : hour = v.hour
        · cases state <;> simp_all
        · simp [sight, time] at seen
  · simp [validate, Command.ballot, rejectOrder, seen] at h
    repeat' first | contradiction | split at h

theorem close_requires_crew_and_kit (v : Public) (g : Geometry) (id r stage : Nat)
    (h : validate v g (.Close id r stage) = none) :
    v.close > 0 ∧ ∃ c, v.assets.crew[r]? = some c ∧ c.fit = true ∧ c.committed = false := by
  simp [validate, Command.ballot, rejectOrder] at h
  repeat' first | contradiction | split at h
  rename_i stocked
  simp at stocked
  refine ⟨by omega, ?_⟩
  cases crew : v.assets.crew[r]? <;> simp [crew] at stocked ⊢
  exact stocked.2

theorem safety_first (a b : Score) (h : a.casualties < b.casualties) :
    better a b = true ∧ better b a = false := by
  simp [better, Nat.ne_of_lt h, Nat.ne_of_gt h, h, Nat.not_lt_of_ge (Nat.le_of_lt h)]

theorem endurance_fatigue_bounds {s : Snapshot} (h : Reachable s) :
    (∀ u ∈ s.assets.units, u.endurance ≤ 8) ∧ (∀ c ∈ s.assets.crew, c.fatigue ≤ 100) :=
  (reachable_inv h).serviceable

-- Every successful edge leaves an active old source and enters a clear,
-- unprotected old target. This checks even adversarially supplied edges.
theorem spread_one_hop (s : Snapshot) (i : Input) (e : Edge)
    (h : e ∈ winningEdges s i) :
    active s.cells e.source = true ∧ s.cells[e.target]? = some 0 ∧
    s.assets.barriers[e.target]? = some false ∧ e.roll < spreadChance e i := by
  simp [winningEdges, succeeds] at h
  exact ⟨h.2.1.1.1, h.2.1.1.2, h.2.1.2, h.2.2⟩

theorem no_chain (s : Snapshot) (i : Input) (a b : Edge)
    (ha : a ∈ winningEdges s i) (hb : b ∈ winningEdges s i) :
    a.target ≠ b.source := by
  intro eq
  have clear := (spread_one_hop s i a ha).2.1
  have burning := (spread_one_hop s i b hb).1
  simp [active, ← eq, clear] at burning

theorem start_priority (s : Snapshot) (cells roots : List Nat) (edges : List Edge)
    (id level : Nat) (h : cells[id]? = some level) (burning : level ≠ 0 ∧ level ≠ 4)
    (start : id ∈ roots) :
    (familyMap s cells roots edges)[id]? = some (s.roots.length + roots.idxOf id + 1) := by
  simp [familyMap, List.getElem?_mapIdx, h, familyAt, burning.1, burning.2, start]

-- A first hit in the sorted list has no competing hit with a smaller source.
theorem minimum_winner (s : Snapshot) (i : Input) (id : Nat) (winner other : Edge)
    (chosen : (winningEdges s i).find? (fun e => e.target == id) = some winner)
    (hit : other ∈ i.edges) (success : succeeds s i other = true) (target : other.target = id) :
    winner.source ≤ other.source := by
  have member : other ∈ winningEdges s i := by simp [winningEdges, hit, success]
  have sorted : (winningEdges s i).Pairwise (fun a b => decide (a.source ≤ b.source) = true) :=
    List.pairwise_mergeSort (le := fun a b : Edge => a.source ≤ b.source)
      (by intros; simp_all; omega) (by intros; simp; omega) _
  obtain ⟨_, pre, post, eq, skipped⟩ := List.find?_eq_some_iff_append.mp chosen
  rw [eq] at member sorted
  rcases List.mem_append.mp member with before | here
  · have miss := skipped other before
    simp [target] at miss
  · rcases List.mem_cons.mp here with eq | later
    · simp [eq]
    · exact of_decide_eq_true ((List.pairwise_cons.mp
        (List.pairwise_append.mp sorted).2.1).1 _ later)

theorem spread_family (s : Snapshot) (i : Input) (id level : Nat) (winner : Edge)
    (h : (endHour s i).cells[id]? = some level) (burning : level ≠ 0 ∧ level ≠ 4)
    (noStart : id ∉ (starts s i).map (·.cell))
    (chosen : (winningEdges s i).find? (fun e => e.target == id) = some winner) :
    (endHour s i).families[id]? = some (s.families[winner.source]?.getD 0) := by
  change (familyMap s (endHour s i).cells ((starts s i).map (·.cell)) (winningEdges s i))[id]? = _
  simp [familyMap, List.getElem?_mapIdx, h, familyAt, burning.1, burning.2, noStart, chosen]


-- Historical metadata and the eventual reveal may differ. The length of the
-- root table must agree so that later incidents use the same private numbers.
def hideOrigins (s : Snapshot) : Snapshot :=
  { s with roots := s.roots.map (fun _ => ⟨0, .Natural, 0⟩), score := none }

private theorem hide_family (s : Snapshot) (roots : List Nat) (edges : List Edge) :
    familyAt (hideOrigins s) roots edges = familyAt s roots edges := by
  funext id level
  simp [familyAt, hideOrigins]

private theorem hide_resolve (s : Snapshot) (i : Input) (ids : List Nat) :
    resolve (hideOrigins s) i ids = resolve s i ids := rfl

private theorem hide_edges (s : Snapshot) (i : Input) :
    winningEdges (hideOrigins s) i = winningEdges s i := rfl

private theorem hide_arrivals (s : Snapshot) (i : Input) :
    arrivals (hideOrigins s) i = arrivals s i := rfl

private theorem hide_starts (s : Snapshot) (i : Input) :
    starts (hideOrigins s) i = starts s i := rfl

private theorem hide_action (s : Snapshot) (i : Input) :
    hideOrigins (action (hideOrigins s) i) = hideOrigins (action s i) := by
  simp only [action, familyMap, hide_family, hide_resolve]
  simp [hideOrigins, Function.comp_def]

private theorem hide_hour (s : Snapshot) (i : Input) :
    hideOrigins (endHour (hideOrigins s) i) = hideOrigins (endHour s i) := by
  simp only [endHour, familyMap, hide_family, hide_resolve, hide_edges, hide_arrivals, hide_starts]
  simp only [hideOrigins, List.map_append, List.map_map, Function.comp_def]
  rfl

theorem hide_step (s : Snapshot) (i : Input) :
    hideOrigins (step (hideOrigins s) i) = hideOrigins (step s i) := by
  have publicSame : project (hideOrigins s) = project s := rfl
  unfold step
  rw [publicSame]
  split
  · simp [hideOrigins, Function.comp_def]
  split
  · simp [hideOrigins, Function.comp_def]
  split
  · exact hide_hour _ _
  · exact hide_action _ _

theorem hide_run (s t : Snapshot) (same : hideOrigins s = hideOrigins t) (xs : List Input) :
    hideOrigins (xs.foldl step s) = hideOrigins (xs.foldl step t) := by
  induction xs generalizing s t with
  | nil => exact same
  | cons i xs ih =>
    apply ih
    rw [← hide_step s i, ← hide_step t i, same]

-- A whole shared sequence may include observation, investigation or a ballot.
-- The result concerns the public inputs to legal choices. Clue contents and
-- the final score are deliberately outside that projection.
theorem history_noninterference (s t : Snapshot) (same : hideOrigins s = hideOrigins t)
    (xs : List Input) (g : Geometry) :
    legalActions (project (xs.foldl step s)) g = legalActions (project (xs.foldl step t)) g ∧
    ∀ c, validate (project (xs.foldl step s)) g c = validate (project (xs.foldl step t)) g c := by
  have agree := congrArg project (hide_run s t same xs)
  have projected : project (xs.foldl step s) = project (xs.foldl step t) := agree
  rw [projected]
  exact ⟨rfl, fun _ => rfl⟩


private theorem update_clear (f : Nat → Nat → Nat) (xs : List Nat) (idx j : Nat)
    (clear : xs[j]? = some 0) :
    (update f idx xs)[j]? = some (min 4 (f (idx + j) 0)) := by
  induction xs generalizing idx j with
  | nil => simp at clear
  | cons x xs ih =>
    cases j with
    | zero =>
      simp at clear
      simp [update, clear]
    | succ j =>
      simp only [update, List.getElem?_cons_succ]
      rw [ih (idx+1) j (by simpa using clear)]
      rw [show idx + 1 + j = idx + (j + 1) by omega]

-- A successful spread to an unreserved target actually creates a level-one
-- cell, with the old family of a minimum successful source.
theorem spread_result (s : Snapshot) (i : Input) (e : Edge) (hour : i.command = .EndHour)
    (edge : e ∈ i.edges) (success : succeeds s i e = true)
    (noStart : e.target ∉ (starts s i).map (·.cell)) :
    (endHour s i).cells[e.target]? = some 1 ∧
    ∃ winner ∈ winningEdges s i, winner.target = e.target ∧
      (endHour s i).families[e.target]? = some (s.families[winner.source]?.getD 0) ∧
      ∀ other ∈ i.edges, succeeds s i other = true → other.target = e.target →
        winner.source ≤ other.source := by
  have hit : e ∈ winningEdges s i := by simp [winningEdges, edge, success]
  have clear := (spread_one_hop s i e hit).2.1
  have arrival : e.target ∈ arrivals s i :=
    List.mem_append.mpr (Or.inr (List.mem_map.mpr ⟨e, hit, rfl⟩))
  have lit : (endHour s i).cells[e.target]? = some 1 := by
    change (update (resolve s i (arrivals s i)) 0 s.cells)[e.target]? = some 1
    rw [update_clear _ _ _ _ clear]
    simp [resolve, hour, arrival]
  have found : ((winningEdges s i).find? fun a => a.target == e.target).isSome :=
    List.find?_isSome.mpr ⟨e, hit, by simp⟩
  obtain ⟨winner,chosen⟩ := Option.isSome_iff_exists.mp found
  have selected := List.find?_some chosen
  exact ⟨lit, winner, List.mem_of_find?_eq_some chosen, eq_of_beq selected,
    spread_family s i _ _ _ lit (by decide) noStart chosen,
    fun other => minimum_winner s i _ _ other chosen⟩

end Tell
