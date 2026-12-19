import Tell
#print axioms Tell.reachable_inv
#print axioms Tell.lost_monotone
#print axioms Tell.lost_stays_lost
#print axioms Tell.resources_monotone
#print axioms Tell.clock_monotone
#print axioms Tell.no_orders
#print axioms Tell.progress
#print axioms Tell.day_bound
#print axioms Tell.adversary_pure
#print axioms Tell.choose_eligible
#print axioms Tell.roots_preserved
#print axioms Tell.no_dusk_starts
#print axioms Tell.replay_unique
#print axioms Tell.trace_bound

open Tell
-- The same shot succeeds at fatigue 79 and misses at 80.
#guard responseChance (rested [⟨true, 79, false⟩] 0) 1 0 > 65
#guard responseChance (rested [⟨true, 80, false⟩] 0) 1 0 ≤ 65
-- A depleted scout can still return. It cannot observe or move again.
#guard (Scout.active ⟨.At 0, 0⟩) == none
#guard (Scout.active ⟨.At 0, 1⟩) == some 0
#print axioms Tell.rejected_unchanged
#print axioms Tell.public_noninterference
#print axioms Tell.admissible_noninterference
#print axioms Tell.offered_is_legal
#print axioms Tell.ranged_requires_current_fire
#print axioms Tell.close_requires_crew_and_kit
#print axioms Tell.endurance_fatigue_bounds
#print axioms Tell.spread_one_hop
#print axioms Tell.no_chain
#print axioms Tell.minimum_winner
#print axioms Tell.start_priority
#print axioms Tell.spread_family
#print axioms Tell.safety_first
#print axioms Tell.hide_step
#print axioms Tell.hide_run
#print axioms Tell.history_noninterference
#print axioms Tell.spread_result
#print axioms Tell.Trail.lead_valid
#print axioms Tell.Trail.lead_ambiguous
#print axioms Tell.Trail.disclosure_iff
#print axioms Tell.Trail.severity_bounds
#print axioms Tell.Trail.mitigation_monotone
#print axioms Tell.Trail.flare_iff
#print axioms Tell.Trail.protected_never_flares
#print axioms Tell.Trail.one_flare_window
#print axioms Tell.Trail.shift_budget
#print axioms Tell.Depth.no_third_barrier
#print axioms Tell.Depth.silence_without_watch
#print axioms Tell.Depth.one_reading
#print axioms Tell.Depth.protected_never_flares
#print axioms Tell.Depth.factor_bounds
#print axioms Tell.Depth.shift_limit
#print axioms Tell.Depth.rejected_unchanged
#print axioms Tell.Hex.member
#print axioms Tell.Hex.distinct
#print axioms Tell.Hex.round_trip
#print axioms Tell.Hex.distance_symm
#print axioms Tell.Hex.distance_zero
#print axioms Tell.Hex.bounded
#print axioms Tell.Hex.layout
#print axioms Tell.Hex.unique_center
#print axioms Tell.Hex.model_distance
#print axioms Tell.Hex.step_size
#print axioms Tell.Hex.depth_size
#print axioms Tell.Hex.neighbor_iff
#print axioms Tell.Hex.neighbor_symm
#print axioms Tell.Hex.no_self_neighbor
#print axioms Tell.Hex.fitDawn_size
#print axioms Tell.Hex.fitDawn_inv
#print axioms Tell.Hex.depth_dawn_inv
#print axioms Tell.Hex.depth_inv
#print axioms Tell.Hex.reachable_inv
#print axioms Tell.Hex.depth_lost_stays_lost
#print axioms Tell.Depth.order_cost
#print axioms Tell.Depth.two_left
