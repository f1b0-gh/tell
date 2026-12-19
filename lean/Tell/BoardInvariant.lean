import Tell.Geometry

/-! The invariant uses the actual number of cells. Both versions of the
    transition system preserve it, including on rejected commands. -/
namespace Tell.Hex

theorem fitDawn_inv (g : Geometry) (s : Snapshot) (opening : Nat)
    (h : Inv s 127) (bound : g.tiles.length ≤ 127) :
    Inv (fitDawn g s opening) g.tiles.length := by
  refine ⟨h.turn, h.phase, h.budget, h.fit, h.shots, h.kits, ?_, ?_,
    h.zones, h.signal, h.serviceable⟩
  · simp [fitDawn, h.size, Nat.min_eq_left bound]
  · exact fun x hx => h.board x (List.mem_of_mem_take hx)

theorem depth_dawn_inv (opening : Nat) (cause : Origin) (g : Geometry) (d : Depth.Day) :
    Inv (Depth.dawn opening cause g d).1 127 := by
  have h := dawn_inv opening cause g
  refine ⟨h.turn, h.phase, by change 4 ≤ 5; decide, h.fit, by change 4 ≤ 8; decide, h.kits, ?_, ?_,
    h.zones, h.signal, h.serviceable⟩
  · simp [Depth.dawn, h.size]
  · intro x hx
    simp only [Depth.dawn] at hx
    rcases List.mem_or_eq_of_mem_set hx with old | rfl
    · exact h.board x old
    · simp only [Depth.intensity]
      split <;> (try split) <;> decide

theorem investigate_inv {n : Nat} (d : Depth.Day) (s : Snapshot) (e : Depth.Extra)
    (r : Depth.Rolls) (k : Nat) (h : Inv s n) :
    Inv (Depth.investigate d s e r k).1 n := by
  simp only [Depth.investigate, Id.run, pure, Pure.pure]
  split <;> try exact h
  split <;> try exact h
  split
  · exact ⟨h.turn, h.phase, h.budget, h.fit, h.shots, h.kits,
      h.size, h.board, h.zones, h.signal, h.serviceable⟩
  · exact h

theorem end_inv {n : Nat} (d : Depth.Day) (s : Snapshot) (e : Depth.Extra)
    (i : Input) (r : Depth.Rolls) (h : Inv s n) :
    Inv (Depth.endHour d s e i r).1 n := by
  have t := h.turn
  constructor
  · simp only [Depth.endHour]; split <;> omega
  · simp only [Depth.endHour]; split <;> omega
  · exact Nat.le_trans (Depth.shift_limit ..) (by decide)
  · exact Nat.le_trans (Nat.sub_le ..) (Nat.le_trans (Nat.sub_le ..) h.fit)
  · exact Nat.le_trans (Nat.sub_le ..) h.shots
  · exact Nat.le_trans (Nat.sub_le ..) h.kits
  · simp only [Depth.endHour, update_length, h.size]
  · apply update_bound
  · simp only [Depth.endHour]; split <;> simp [h.zones]
  · simp only [Depth.endHour]
    split
    · exact h.signal
    · intro v hv
      obtain ⟨w, hw, rfl⟩ := List.mem_map.mp hv
      exact Nat.le_trans (Nat.sub_le ..) (h.signal _ hw)
  · exact tick_serviceable _ _ _ _ h.serviceable

theorem depth_inv {n : Nat} (d : Depth.Day) (s : Snapshot) (e : Depth.Extra)
    (i : Input) (r : Depth.Rolls) (h : Inv s n) :
    Inv (Depth.step d s e i r).1 n := by
  unfold Depth.step
  split
  · exact h
  split
  · exact ⟨h.turn, Nat.le_refl _, h.budget, h.fit, h.shots, h.kits,
      h.size, h.board, h.zones, h.signal, h.serviceable⟩
  split
  · exact end_inv _ _ _ _ _ h
  · have act := action_inv s i h
    unfold Depth.order
    split
    · exact act
    · exact investigate_inv _ _ _ _ _ act
    · exact act

-- A lost hex remains lost even when a delayed fire lands on the same cell.
theorem depth_lost_stays_lost (d : Depth.Day) (s : Snapshot) (e : Depth.Extra)
    (i : Input) (r : Depth.Rolls) (j : Nat) (lost : s.cells[j]? = some 4) :
    (Depth.step d s e i r).1.cells[j]? = some 4 := by
  unfold Depth.step
  split
  · exact lost
  split
  · exact lost
  split
  · exact update_preserves_loss _ _ _ _ lost
  · have kept : (action s i).cells[j]? = some 4 := update_preserves_loss _ _ _ _ lost
    unfold Depth.order
    split <;> simp only [investigate_cells, kept]

-- Include every input and roll, so the bound does not depend on a bot or seed.
inductive Reachable (g : Geometry) : Snapshot → Prop
  | classic (opening : Nat) (cause : Origin) :
      Reachable g (fitDawn g (dawn opening cause g) opening)
  | timed (opening : Nat) (cause : Origin) (d : Depth.Day) :
      Reachable g (fitDawn g (Depth.dawn opening cause g d).1 opening)
  | move {s} (prior : Reachable g s) (i : Input) : Reachable g (step s i)
  | timedMove {s} (prior : Reachable g s) (d : Depth.Day) (e : Depth.Extra)
      (i : Input) (r : Depth.Rolls) : Reachable g (Depth.step d s e i r).1

theorem reachable_inv {g : Geometry} {s : Snapshot} (bound : g.tiles.length ≤ 127)
    (reachable : Reachable g s) : Inv s g.tiles.length := by
  induction reachable with
  | classic _ _ => exact fitDawn_inv _ _ _ (dawn_inv ..) bound
  | timed _ _ _ => exact fitDawn_inv _ _ _ (depth_dawn_inv ..) bound
  | move _ _ ih => exact step_inv _ _ ih
  | timedMove _ _ _ _ _ ih => exact depth_inv _ _ _ _ _ ih

end Tell.Hex
