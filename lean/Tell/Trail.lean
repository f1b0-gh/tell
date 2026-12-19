import Std

/-! Independent rules used by Trail and Climate. All inputs here are ordinary
numbers or locked ballot results. No random generator or client is modelled. -/
namespace Tell.Trail

-- Sample a distinct partner without retrying. Sort to erase draw order.
def lead (first draw : Nat) : Nat × Nat :=
  let other := if draw < first then draw else draw + 1
  (min first other, max first other)

theorem lead_valid {home draw : Nat} (h : home < 5) (d : draw < 4) :
    (lead home draw).1 < (lead home draw).2 ∧ (lead home draw).2 < 5 ∧
    ((lead home draw).1 = home ∨ (lead home draw).2 = home) := by
  simp only [lead]
  split <;> omega

-- Either member may have been privileged. With an innocent first draw the
-- same pair also has two possible explanations.
theorem lead_ambiguous {a b : Nat} (lt : a < b) (hi : b < 5) :
    b - 1 < 4 ∧ a < 4 ∧ lead a (b-1) = (a,b) ∧ lead b a = (a,b) := by
  simp only [lead, Prod.mk.injEq]
  split <;> omega

-- None covers all earlier phases, including an unlocked ballot on day three.
def sealed (day : Nat) : Option Bool → Bool
  | none => true
  | some survived => decide (day < 3) && survived

theorem disclosure_iff (day : Nat) (result : Option Bool) :
    sealed day result = false ↔ result = some false ∨ (3 ≤ day ∧ result = some true) := by
  cases result with
  | none => simp [sealed]
  | some b => cases b <;> simp [sealed]

-- Each completed set of four barriers offsets one warming increment.
def severity (base hour barriers : Nat) : Nat :=
  min 3 (base + ((hour - 1) / 4 - barriers / 4))

theorem severity_bounds {base : Nat} (valid : base ≤ 3) (hour barriers : Nat) :
    base ≤ severity base hour barriers ∧ severity base hour barriers ≤ 3 := by
  unfold severity
  omega

theorem mitigation_monotone (base hour : Nat) {a b : Nat} (more : a ≤ b) :
    severity base hour b ≤ severity base hour a := by
  unfold severity
  omega

-- v3. A spark checks an unreserved landing cell after independent starts.
inductive Landing where
  | cold | occupied | blocked | flared
  deriving DecidableEq, Repr

def land (roll : Nat) (clear barrier : Bool) : Landing :=
  if roll ≥ 35 then .cold
  else if !clear then .occupied
  else if barrier then .blocked
  else .flared

theorem flare_iff (roll : Nat) (clear barrier : Bool) :
    land roll clear barrier = .flared ↔ roll < 35 ∧ clear = true ∧ barrier = false := by
  cases clear <;> cases barrier <;> by_cases h : roll ≥ 35 <;> simp [land, h] <;> omega

theorem protected_never_flares (roll : Nat) (clear : Bool) :
    land roll clear true ≠ .flared := by
  simp [flare_iff]

def due (dawn : Bool) (start : Nat) : Nat := if dawn then 2 else start + 2

def scheduled (dawn : Bool) (start hour : Nat) : Bool :=
  decide (hour = due dawn start ∧ hour < 12)

theorem one_flare_window (dawn : Bool) (start a b : Nat)
    (ha : scheduled dawn start a) (hb : scheduled dawn start b) :
    a = b ∧ a < 12 := by
  simp [scheduled] at ha hb
  omega

def budget (fit : Nat) (alert : Bool) : Nat :=
  min 4 fit - (if alert then 1 else 0)

theorem shift_budget (fit : Nat) (alert : Bool) :
    budget fit alert ≤ fit ∧ budget fit alert ≤ 4 := by
  unfold budget
  split <;> omega

end Tell.Trail
