import Tell.Depth

namespace Tell.Depth

-- Ending an hour refreshes the budget. A ballot ends the day.
def IsOrder (i : Input) : Prop := i.command.ballot = false ∧ i.command ≠ .EndHour

private theorem survey_budget (d : Day) (s : Snapshot) (e : Extra) (r : Rolls) (k : Nat) :
    let next := (investigate d s e r k).1
    next.orders = s.orders ∧ next.phase = s.phase := by
  simp only [investigate, Id.run, pure, Pure.pure]
  split <;> try exact ⟨rfl, rfl⟩
  split <;> try exact ⟨rfl, rfl⟩
  split <;> exact ⟨rfl, rfl⟩

theorem order_cost (d : Day) (s : Snapshot) (e : Extra) (i : Input) (r : Rolls)
    (ordinary : IsOrder i) (legal : check (project s) i.geometry e.built i.command = none) :
    let next := (step d s e i r).1
    next.orders = s.orders - 1 ∧ next.phase = s.phase := by
  simp [step, legal, ordinary.1, ordinary.2]
  unfold order
  split
  · exact ⟨rfl, rfl⟩
  · exact survey_budget _ (action s i) _ _ _
  · exact ⟨rfl, rfl⟩

-- For every pair of accepted orders the alternative is unavailable until
-- the clock advances. The rejected third attempt cannot change hidden state.
theorem two_left (d : Day) (s : Snapshot) (e : Extra) (a b c : Input) (x y z : Rolls)
    (playing : s.phase = 0) (two : s.orders = 2)
    (ha : IsOrder a) (hb : IsOrder b) (hc : IsOrder c)
    (first : check (project s) a.geometry e.built a.command = none) :
    let u := step d s e a x
    check (project u.1) b.geometry u.2.built b.command = none →
    let v := step d u.1 u.2 b y
    check (project v.1) c.geometry v.2.built c.command = some .Budget ∧
      step d v.1 v.2 c z = v := by
  intro u second v
  obtain ⟨h₁, p₁⟩ := order_cost d s e a x ha first
  obtain ⟨h₂, p₂⟩ := order_cost d u.1 u.2 b y hb second
  have zero : v.1.orders = 0 := h₂.trans (by rw [show u.1.orders = s.orders - 1 from h₁, two])
  have openDay : v.1.phase = 0 := p₂.trans (p₁.trans playing)
  have rejected : check (project v.1) c.geometry v.2.built c.command = some .Budget := by
    simp [check, validate, project, zero, openDay, hc.1, hc.2]
  exact ⟨rejected, rejected_unchanged _ _ _ _ _ (by rw [rejected]; simp)⟩

end Tell.Depth
