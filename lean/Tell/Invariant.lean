import Tell.Step
namespace Tell
def lostCount : List Nat → Nat
  | [] => 0
  | x :: xs => (if x == 4 then 1 else 0) + lostCount xs

theorem update_lost (f : Nat → Nat → Nat) (idx : Nat) (xs : List Nat) :
    lostCount xs ≤ lostCount (update f idx xs) := by
  induction xs generalizing idx with
  | nil => simp [update]
  | cons x xs ih =>
    specialize ih (idx+1)
    by_cases h : x = 4
    · simp [h, update, lostCount, ih]
    · simp [update, lostCount, h]
      omega

theorem lost_monotone (s : Snapshot) (i : Input) :
    lostCount s.cells ≤ lostCount (step s i).cells := by
  unfold step
  split
  · exact Nat.le_refl _
  split
  · exact Nat.le_refl _
  split <;> apply update_lost
end Tell

namespace Tell

theorem update_length (f : Nat → Nat → Nat) (i : Nat) (xs : List Nat) :
    (update f i xs).length = xs.length := by
  induction xs generalizing i <;> simp_all [update]

theorem update_bound (f : Nat → Nat → Nat) (i : Nat) (xs : List Nat) :
    ∀ x ∈ update f i xs, x ≤ 4 := by
  induction xs generalizing i with
  | nil => simp [update]
  | cons x xs ih =>
    simp only [update, List.forall_mem_cons]
    exact ⟨by split <;> omega, ih _⟩

def Serviceable (a : Assets) : Prop :=
  (∀ u ∈ a.units, u.endurance ≤ 8) ∧ (∀ c ∈ a.crew, c.fatigue ≤ 100)

theorem act_serviceable (a : Assets) (cmd : Command) (h : Serviceable a) :
    Serviceable (actAssets a cmd) := by
  constructor
  · intro s hs
    obtain ⟨j, hj, rfl⟩ := List.mem_mapIdx.mp hs
    have hu := h.1 _ (List.getElem_mem hj)
    cases cmd <;> simp only [actScout] <;> (try split) <;> simp_all only [Nat.le_refl] <;> omega
  · intro c hc
    obtain ⟨j, hj, rfl⟩ := List.mem_mapIdx.mp hc
    exact Nat.min_le_left ..

theorem tick_serviceable (a : Assets) (hurt : List Nat) (reached done : Bool)
    (h : Serviceable a) : Serviceable (tickAssets a hurt reached done) := by
  constructor
  · intro s hs
    simp only [tickAssets] at hs
    split at hs
    · exact h.1 s hs
    · obtain ⟨u, hu, rfl⟩ := List.mem_map.mp hs
      have bound := h.1 u hu
      simp only [tickScout]
      split <;> omega
  · intro c hc
    obtain ⟨j, hj, rfl⟩ := List.mem_mapIdx.mp hc
    exact h.2 a.crew[j] (List.getElem_mem hj)

structure Inv (s : Snapshot) (count : Nat) : Prop where
  turn : 1 ≤ s.hour ∧ s.hour ≤ 12
  phase : s.phase ≤ 2
  budget : s.orders ≤ 5
  fit : s.fit ≤ 4
  shots : s.ranged ≤ 8
  kits : s.close ≤ 4
  size : s.cells.length = count
  board : ∀ x ∈ s.cells, x ≤ 4
  zones : s.visibility.length = 5
  signal : ∀ v ∈ s.visibility, v ≤ 31
  serviceable : Serviceable s.assets

theorem action_inv {count : Nat} (s : Snapshot) (i : Input) (h : Inv s count) : Inv (action s i) count := by
  constructor
  · exact h.turn
  · exact h.phase
  · exact Nat.le_trans (Nat.sub_le ..) h.budget
  · exact h.fit
  · exact Nat.le_trans (Nat.sub_le ..) h.shots
  · exact Nat.le_trans (Nat.sub_le ..) h.kits
  · simp [action, update_length, h.size]
  · apply update_bound
  · simp [action, h.zones]
  · intro v hv
    obtain ⟨j, hj, rfl⟩ := List.mem_mapIdx.mp hv
    exact Nat.min_le_left ..
  · exact act_serviceable _ _ h.serviceable

theorem end_inv {count : Nat} (s : Snapshot) (i : Input) (h : Inv s count) : Inv (endHour s i) count := by
  have fit : (endHour s i).fit ≤ s.fit := Nat.le_trans (Nat.sub_le ..) (Nat.sub_le ..)
  have f := h.fit
  have t := h.turn
  constructor
  · simp only [endHour]; split <;> omega
  · simp only [endHour]; split <;> omega
  · simp only [endHour] at fit ⊢
    split <;> omega
  · omega
  · exact Nat.le_trans (Nat.sub_le ..) h.shots
  · exact Nat.le_trans (Nat.sub_le ..) h.kits
  · simp [endHour, update_length, h.size]
  · apply update_bound
  · simp only [endHour]; split <;> simp [h.zones]
  · simp only [endHour]
    split
    · exact h.signal
    · intro v hv
      obtain ⟨w, hw, rfl⟩ := List.mem_map.mp hv
      exact Nat.le_trans (Nat.sub_le ..) (h.signal _ hw)
  · exact tick_serviceable _ _ _ _ h.serviceable

theorem step_inv {count : Nat} (s : Snapshot) (i : Input) (h : Inv s count) : Inv (step s i) count := by
  unfold step
  split
  · exact h
  split
  · exact ⟨h.turn, Nat.le_refl _, h.budget, h.fit, h.shots, h.kits,
           h.size, h.board, h.zones, h.signal, h.serviceable⟩
  split
  · exact end_inv _ _ h
  · exact action_inv _ _ h

theorem dawn_inv (opening : Nat) (cause : Origin) (g : Geometry) : Inv (dawn opening cause g) 127 := by
  constructor
  · simp [dawn]
  · simp [dawn]
  · simp [dawn]
  · simp [dawn]
  · simp [dawn]
  · simp [dawn]
  · simp [dawn]
  · intro x hx
    obtain ⟨j, _, rfl⟩ := List.mem_map.mp hx
    split <;> omega
  · simp [dawn]
  · intro x hx
    simp [dawn] at hx
    omega
  · simp [Serviceable, dawn]

inductive Reachable : Snapshot → Prop
  | init (opening : Nat) (cause : Origin) (g : Geometry) : Reachable (dawn opening cause g)
  | next {s : Snapshot} (prior : Reachable s) (i : Input) : Reachable (step s i)

theorem reachable_inv {s : Snapshot} (h : Reachable s) : Inv s 127 := by
  induction h with
  | init opening cause g => exact dawn_inv opening cause g
  | next _ i ih => exact step_inv _ i ih

theorem resources_monotone (s : Snapshot) (i : Input) :
    (step s i).ranged ≤ s.ranged ∧ (step s i).close ≤ s.close ∧ (step s i).fit ≤ s.fit := by
  unfold step
  split
  · simp
  split
  · simp
  split
  · exact ⟨Nat.sub_le .., Nat.sub_le .., Nat.le_trans (Nat.sub_le ..) (Nat.sub_le ..)⟩
  · exact ⟨Nat.sub_le .., Nat.sub_le .., Nat.le_refl _⟩

theorem clock_monotone {count : Nat} (s : Snapshot) (i : Input) (h : Inv s count) :
    s.hour ≤ (step s i).hour ∧ (step s i).hour ≤ s.hour + 1 := by
  have t := h.turn
  unfold step
  split
  · simp
  split
  · simp
  split
  · simp only [endHour]; split <;> omega
  · simp [action]

-- Beliefs belong to a different principal. The action distribution is a
-- function of the opponent's projection including the same private draw.
structure World where
  visible : OpponentView
  defenderBeliefs : List Nat
  hiddenOrigin : Nat

def opponent (w : World) := decideAttack w.visible

theorem adversary_pure (a b : World) (h : a.visible = b.visible) :
    opponent a = opponent b := by simp [opponent, h]

theorem choose_eligible (signal : List Nat) (draw id : Nat) (cs : List Candidate)
    (h : id ∈ choose signal draw cs) :
    ∃ c ∈ cs, c.cell = id ∧ signal[c.zone]?.getD 0 < 2 * c.value + c.access := by
  induction cs generalizing draw with
  | nil => simp [choose] at h
  | cons c cs ih =>
    simp only [choose] at h
    split at h
    · simp only [List.mem_singleton] at h
      exact ⟨c, List.mem_cons_self, h.symm, by omega⟩
    · obtain ⟨d,hd,he,hg⟩ := ih _ h
      exact ⟨d, List.mem_cons_of_mem _ hd, he, hg⟩

theorem rejected_unchanged (s : Snapshot) (i : Input) (reason : Rejection)
    (h : validate (project s) i.geometry i.command = some reason) : step s i = s := by
  simp [step, h]

theorem no_orders (s : Snapshot) (i : Input) (a : s.phase = 0)
    (b : s.orders = 0) (c : i.command ≠ .EndHour) : step s i = s := by
  simp [step, validate, project, a, b, c]
  split <;> simp

end Tell

namespace Tell
theorem update_preserves_loss (f : Nat → Nat → Nat) (idx j : Nat) (xs : List Nat)
    (h : xs[j]? = some 4) : (update f idx xs)[j]? = some 4 := by
  induction xs generalizing idx j with
  | nil => simp at h
  | cons x xs ih =>
    cases j with
    | zero =>
      simp at h
      simp [update, h]
    | succ j =>
      simp [update]
      exact ih (idx+1) j (by simpa using h)

theorem lost_stays_lost (s : Snapshot) (i : Input) (j : Nat)
    (h : s.cells[j]? = some 4) : (step s i).cells[j]? = some 4 := by
  unfold step
  split
  · exact h
  split
  · exact h
  split <;> exact update_preserves_loss _ _ _ _ h

theorem end_progress {count : Nat} (s : Snapshot) (i : Input) (h : Inv s count) (p : s.phase = 0) :
    remaining (endHour s i) < remaining s := by
  have t := h.turn
  have f := h.fit
  simp only [remaining, p, ite_true, endHour]
  split <;> simp_all only [Bool.or_eq_true, decide_eq_true_eq, beq_iff_eq,
    not_or, Nat.one_ne_zero, ↓reduceIte] <;> omega

theorem progress {count : Nat} (s : Snapshot) (i : Input) (h : Inv s count) (a : admissible s i) :
    remaining (step s i) < remaining s := by
  unfold admissible at a
  unfold step
  simp only [a, ne_eq, not_true_eq_false, ↓reduceIte]
  by_cases ballot : s.phase = 1
  · cases cmd : i.command <;> simp [validate, project, ballot, cmd, Command.ballot, remaining] at a ⊢
  by_cases playing : s.phase ≠ 0 ∨ i.command.ballot = true
  · simp [validate, project, ballot, playing] at a
  have p : s.phase = 0 := by omega
  have k : i.command.ballot ≠ true := fun h => playing (Or.inr h)
  rw [ite_eq_right k]
  split
  · exact end_progress s i h p
  · rename_i order
    have budget : s.orders ≠ 0 := by
      intro b
      simp [validate, project, p, k, b, order] at a
    simp [remaining, action, p]
    omega

theorem day_bound (opening : Nat) (cause : Origin) (g : Geometry) : remaining (dawn opening cause g) = 73 := by rfl

end Tell

namespace Tell

-- Historical causes, locations and hours survive every later order.
theorem roots_preserved (s : Snapshot) (i : Input) :
    ∃ more, (step s i).roots = s.roots ++ more := by
  unfold step
  split
  · exact ⟨[], (List.append_nil _).symm⟩
  split
  · exact ⟨[], (List.append_nil _).symm⟩
  split
  · exact ⟨starts s i, rfl⟩
  · exact ⟨[], (List.append_nil _).symm⟩

theorem no_dusk_starts (s : Snapshot) (i : Input) (h : s.hour = 12) :
    (endHour s i).roots = s.roots := by
  change s.roots ++ starts s i = s.roots
  simp [starts, h]

-- Only accepted commands count towards the finite run bound.
inductive Run : Snapshot → List Input → Snapshot → Prop
  | nil (s : Snapshot) : Run s [] s
  | cons {s last : Snapshot} {i : Input} {tail : List Input}
      (allowed : admissible s i) (rest : Run (step s i) tail last) :
      Run s (i :: tail) last

theorem Run.result {s last : Snapshot} {xs : List Input} (r : Run s xs last) :
    xs.foldl step s = last := by
  induction r with
  | nil => rfl
  | cons _ _ ih => exact ih

theorem replay_unique {s a b : Snapshot} {xs : List Input}
    (ra : Run s xs a) (rb : Run s xs b) : a = b :=
  ra.result.symm.trans rb.result

theorem Run.length_le {count : Nat} {s last : Snapshot} {xs : List Input}
    (r : Run s xs last) (h : Inv s count) : xs.length ≤ remaining s := by
  induction r with
  | nil => exact Nat.zero_le _
  | cons allowed _ ih =>
    exact Nat.succ_le_of_lt (Nat.lt_of_le_of_lt (ih (step_inv _ _ h)) (progress _ _ h allowed))

theorem trace_bound {opening : Nat} {cause : Origin} {g : Geometry} {last : Snapshot} {xs : List Input}
    (r : Run (dawn opening cause g) xs last) : xs.length ≤ 73 :=
  r.length_le (dawn_inv _ _ _)

end Tell
