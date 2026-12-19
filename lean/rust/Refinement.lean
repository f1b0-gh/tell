import TellSim
import Tell.Depth

/-! Connect Aeneas's translation of tell-sim to the executable game model.
Every postcondition requires a successful Rust return. -/
namespace Tell.Rust
open Aeneas Aeneas.Std Result tell_sim

def encode : Depth.Result → spot.SpotResult
  | .Cold => .Cold
  | .Occupied => .Occupied
  | .Blocked => .Blocked
  | .Flared => .Flared

theorem landing (roll : U32) (chance : U8) (clear barrier : Bool) :
    spot.landing roll chance clear barrier =
      ok (encode (Depth.landing roll.val chance.val clear barrier)) := by
  cases clear <;> cases barrier <;>
    simp [spot.landing, Depth.landing, encode, lift, ge_iff_le] <;> split <;> rfl

theorem protected_never_flares (roll : U32) (chance : U8) (clear : Bool) :
    spot.landing roll chance clear true ≠ ok .Flared := by
  rw [landing]
  have h := Depth.protected_never_flares roll.val chance.val clear
  cases h' : Depth.landing roll.val chance.val clear true <;> simp_all [encode]

theorem intensity (roll : U32) :
    ∃ n, briefing.opening_intensity roll = ok n ∧ n.val = Depth.intensity roll.val := by
  simp [briefing.opening_intensity, Depth.intensity, UScalar.eq_equiv]
  split <;> simp_all

theorem chance (roll : U32) (valid : roll.val < 3) :
    ∃ n, briefing.opening_chance roll = ok n ∧ n.val = Depth.chance roll.val := by
  have cases' : roll = 0#u32 ∨ roll = 1#u32 ∨ roll = 2#u32 := by
    simp [UScalar.eq_equiv]
    omega
  rcases cases' with h|h|h <;> subst roll <;>
    unfold briefing.opening_chance
  · exact ⟨5#u8, rfl, rfl⟩
  · exact ⟨spot.SPOT_CHANCE, rfl, by simp [spot.SPOT_CHANCE, Depth.chance]⟩
  · exact ⟨65#u8, rfl, rfl⟩

theorem watch (hour : U8) (lookout patrol attempted : Bool) (roll : U32) :
    briefing.reading hour lookout patrol attempted roll =
      ok ((Depth.listen hour.val (lookout || patrol) attempted roll.val).head?.map Depth.Reading.heard) := by
  cases lookout <;> cases patrol <;> cases attempted <;>
    simp [briefing.reading, map.HOURS, briefing.DETECTION, briefing.FALSE_ALARM,
      lift, Depth.listen, ge_iff_le] <;> split <;> simp_all

theorem priority_agrees (post guarded settlement approach : Bool) :
    ∃ n, opponent.priority post guarded settlement approach = ok n ∧
      n.val = Depth.priority post guarded settlement approach := by
  cases post <;> cases guarded <;> cases settlement <;> cases approach <;>
    simp [opponent.priority, Depth.priority]

theorem budget (fit : U8) (alert : Bool) :
    ∃ n, spot.shift_budget fit alert = ok n ∧ n.val = Trail.budget fit.val alert := by
  simp [spot.shift_budget, spot.ORDER_LIMIT, lift, core.convert.num.FromU8Bool.from,
    core.num.U8.saturating_sub, UScalar.saturating_sub, Trail.budget]
  cases alert <;> simp
  · change (BitVec.ofNat 8 (min 4 fit.val)).toNat = min 4 fit.val
    rw [BitVec.toNat_ofNat, Nat.mod_eq_of_lt (by omega)]
  · change (BitVec.ofNat 8 (min 4 fit.val - 1)).toNat = min 4 fit.val - 1
    rw [BitVec.toNat_ofNat, Nat.mod_eq_of_lt (by omega)]

@[step] theorem due (dawn : Bool) (start : U8) (valid : start.val ≤ 12) :
    spot.due dawn start ⦃ n => n.val = Trail.due dawn start.val ⦄ := by
  unfold spot.due Trail.due
  cases dawn <;> simp
  step
  assumption

theorem scheduled (dawn : Bool) (start hour : U8) (valid : start.val ≤ 12) :
    spot.scheduled dawn start hour ⦃ r => r = Trail.scheduled dawn start.val hour.val ⦄ := by
  simp [spot.scheduled, map.HOURS, Trail.scheduled]
  split
  · step
    simp_all [UScalar.eq_equiv, eq_comm]
  · simp
    omega

theorem lead (first draw : Usize) (valid : draw.val < 4) :
    orders.lead first draw ⦃ pair =>
      pair.val.map UScalar.val = [(Trail.lead first.val draw.val).1, (Trail.lead first.val draw.val).2] ⦄ := by
  simp [orders.lead, lift, core.convert.num.FromUsizeBool.from, Trail.lead]
  split <;> step <;> simp_all
  split <;> omega

theorem budget_limit (fit : U8) (alert : Bool) :
    ∃ n, spot.shift_budget fit alert = ok n ∧ n.val ≤ fit.val ∧ n.val ≤ 4 := by
  obtain ⟨n, okBudget, h⟩ := budget fit alert
  exact ⟨n, okBudget, by rw [h]; exact Trail.shift_budget _ _⟩

end Tell.Rust
