//! An aid over published observations only. Approximates later case rates by the
//! whole map at first detection. No access to Game, hidden membership or cooldown.
use tell_sim::*;

#[derive(Debug, serde::Serialize)]
pub struct Forecast {
    pub mismatches: Vec<usize>,
    pub origins: Vec<[u16; 3]>,
    pub present: u16,
    pub absent: u16,
    pub wait: u16,
    /// Home conditional on presence, in basis points.
    pub home: [u16; ZONES],
    pub zone: [u16; ZONES],
}
fn hostile_day(v: &PlayerView<'_>) -> bool {
    matches!(v.scenario, Scenario::Mystery | Scenario::Trail)
}

fn likelihood(v: &PlayerView<'_>, case: &CaseView, informed: bool) -> [u64; 3] {
    if !informed {
        return [1; 3];
    }
    let rules = v.pack.rules();
    std::array::from_fn(|i| {
        let paid = case.clue.map_or(1, |c| rules.clues[i][c as usize]);
        let weak = case.weak.map_or(1, |c| rules.tuning.weak[i][c as usize]);
        u64::from(paid) * u64::from(weak)
    })
}
// Units of expected independent starts per 10,000 identical hours.
fn rates(v: &PlayerView<'_>, handle: usize, observed: u8) -> [u64; 3] {
    if handle == 0 {
        return [1, 1, 0];
    }
    let hour = observed.saturating_sub(1).clamp(1, HOURS);
    let strength = v.pack.rules().wind[usize::from(hour - 1)][1];
    let (natural, accident) = v.pack.rules().tuning.incident_rates(v.spot_chance > 0);
    let mut n = 0;
    let mut a = 0;
    for t in v.pack.cells() {
        let terrain = &v.pack.rules().terrain[t.terrain];
        n += u64::from(natural) * u64::from(terrain.sensitivity + strength);
        if (3..=9).contains(&hour) && terrain.access > 0 {
            // Present barriers cannot retroactively change the historical estimate.
            a += u64::from(accident)
        }
    }
    [
        n,
        a,
        if v.scenario == Scenario::Trail {
            v.pack
                .rules()
                .tuning
                .readiness
                .iter()
                .map(|&n| 2500 / u64::from(n))
                .sum()
        } else if v.scenario == Scenario::Mystery {
            2500
        } else {
            0
        },
    ]
}
pub(crate) fn presence(v: &PlayerView<'_>, informed: bool) -> u16 {
    if !hostile_day(v) {
        return 0;
    }
    let mut p = 6667u128;
    if informed {
        for (id, c) in v.cases.iter().enumerate().skip(1) {
            if c.clue.is_none() && c.weak.is_none() {
                continue;
            }
            let [n, a, h] = rates(v, id, c.spotted).map(u128::from);
            let [x, y, z] = likelihood(v, c, true).map(u128::from);
            let innocent = n * x + a * y;
            let yes = p * (innocent + h * z) * (n + a);
            let no = (10000 - p) * innocent * (n + a + h);
            let total = yes + no;
            p = (yes * 10000 + total / 2).checked_div(total).unwrap_or(p);
        }
    }
    p as u16
}
pub fn forecast(v: &PlayerView<'_>) -> Forecast {
    assessment(v, true)
}

pub(crate) fn assessment(v: &PlayerView<'_>, informed: bool) -> Forecast {
    let present = presence(v, informed);
    let mut mismatches = Vec::new();
    let origins: Vec<[u16; 3]> = v
        .cases
        .iter()
        .enumerate()
        .map(|(id, c)| {
            let [n, a, h] = rates(v, id, c.spotted);
            let [x, y, z] = likelihood(v, c, informed);
            // Estimate a case from the published day prior. The posterior for the day
            // separately aggregates all the revealed clues without reusing this one.
            let prior = if hostile_day(v) { 6667 } else { 0 };
            let base = 10000 * (n + a) + (10000 - prior) * h;
            let prior_weights = [n * base, a * base, h * prior * (n + a)];
            normalize([
                x * prior_weights[0],
                y * prior_weights[1],
                z * prior_weights[2],
            ])
            .unwrap_or_else(|| {
                mismatches.push(id);
                normalize(prior_weights).unwrap_or([5000, 5000, 0])
            })
        })
        .collect();
    let mut home = [2000; ZONES];
    if present == 0 {
        home.fill(0);
    } else if informed {
        for (i, (c, &[_, _, hostile])) in v.cases.iter().zip(&origins).enumerate() {
            if hostile == 0 || mismatches.contains(&i) || (c.clue.is_none() && c.weak.is_none()) {
                continue;
            }
            // A spotted descendant can be some distance from its root. Keep
            // some mass even for disconnected zones under this approximation.
            let Some(tile) = v.pack.cells().get(c.first) else {
                continue;
            };
            let z = tile.zone;
            let evidence: [u64; ZONES] = std::array::from_fn(|h| {
                if c.lead.is_some_and(|pair| !pair.contains(&h)) {
                    0
                } else if h == z && v.scenario == Scenario::Trail {
                    16
                } else if v.pack.connected_zones(h, z) {
                    4
                } else {
                    1
                }
            });
            let total = evidence.iter().sum::<u64>();
            let mass = u64::from(hostile);
            home = normalize(std::array::from_fn(|h| {
                u64::from(home[h]) * ((10000 - mass) * total + mass * ZONES as u64 * evidence[h])
            }))
            .unwrap_or(home);
        }
    }
    let (zone, _) = project(v, home, present, &targets(v, &[0; SIZE], 0));
    Forecast {
        mismatches,
        present,
        absent: 10000 - present,
        wait: present - zone.iter().sum::<u16>(),
        home,
        zone,
        origins,
    }
}

// Each zone contributes both targeting weight and weighted exposed value.
#[derive(Clone, Copy, Default)]
struct Target {
    weight: u64,
    damage: u64,
}

fn targets(v: &PlayerView<'_>, damage: &[u64; SIZE], signal: u8) -> [Target; ZONES] {
    let mut weights = [[0u64; SIZE]; ZONES];
    for (id, t) in v.pack.cells().iter().enumerate() {
        if matches!(v.current(id), Some(Occupancy::Lost | Occupancy::Fire(..))) {
            continue;
        }
        let terrain = &v.pack.rules().terrain[t.terrain];
        if terrain.access > 0 {
            let weight = u64::from(
                (terrain.value * 2 + terrain.access)
                    .saturating_sub(v.visibility[t.zone].saturating_add(signal)),
            );
            weights[t.zone][id] = weight;
        }
    }
    std::array::from_fn(|z| {
        // At most 127 weights of 9 and a maximum tactical cost of 94.
        // The dot product fits u64. An empty zone contributes zero.
        match libara::weighted_loss(&weights[z], damage) {
            Ok(raw) => Target {
                weight: raw.denominator() as u64,
                damage: raw.numerator() as u64,
            },
            Err(_) => Target::default(),
        }
    })
}

fn project(
    v: &PlayerView<'_>,
    home: [u16; ZONES],
    present: u16,
    targets: &[Target; ZONES],
) -> ([u16; ZONES], u64) {
    let mut zone = [0u16; ZONES];
    let mut expected = 0;
    if v.hour < HOURS && v.phase == Phase::Playing && present > 0 {
        let tuning = &v.pack.rules().tuning;
        let profiles = if v.scenario == Scenario::Trail { 4 } else { 1 };
        for profile in 0..profiles {
            let period = if profiles == 1 {
                4
            } else {
                tuning.readiness[profile]
            };
            for (h, mass) in home.iter().enumerate() {
                let ready = u64::from(*mass) * u64::from(present);
                let weights: [u64; ZONES] = std::array::from_fn(|z| {
                    if profiles == 1 {
                        u64::from(v.pack.connected_zones(h, z))
                    } else if h == z {
                        u64::from(tuning.home[profile])
                    } else {
                        u64::from(
                            profile != Profile::Targeted as usize && v.pack.connected_zones(h, z),
                        )
                    }
                });
                let total: u64 = targets.iter().zip(weights).map(|(t, m)| t.weight * m).sum();
                if total > 0 {
                    let divisor = 10000 * profiles as u64 * u64::from(period) * total;
                    for (z, t) in targets.iter().enumerate() {
                        let scaled = ready * weights[z];
                        zone[z] += (scaled * t.weight / divisor) as u16;
                        expected += scaled * t.damage / divisor;
                    }
                }
            }
        }
    }
    (zone, expected)
}

/// Net expected avoided damage per 10,000 hours. Re-normalize all remaining
/// targets after the signal, including any risk displaced into other zones.
pub(crate) fn patrol_gains(v: &PlayerView<'_>, f: &Forecast, damage: &[u64; SIZE]) -> [u64; ZONES] {
    let current = targets(v, damage, 0);
    let watched = targets(v, damage, v.pack.rules().tuning.patrol);
    let (_, baseline) = project(v, f.home, f.present, &current);
    std::array::from_fn(|z| {
        let mut after = current;
        after[z] = watched[z];
        let (_, remaining) = project(v, f.home, f.present, &after);
        baseline.saturating_sub(remaining)
    })
}

/// Normalize public weights, distributing ties in stable class order.
pub fn estimate(weights: [u32; 3]) -> Option<[u16; 3]> {
    normalize(weights.map(u64::from))
}
fn normalize<const N: usize>(w: [u64; N]) -> Option<[u16; N]> {
    libara::Forecast::from_weights(w)
        .ok()
        .map(|f| *f.probabilities_bp())
}

/// Public, one-hour intervention comparison. A negative change in the
/// selected zone can coincide with a higher expected loss across the map.
#[derive(serde::Serialize, Debug)]
pub struct PatrolPreview {
    pub before_bp: u16,
    pub after_bp: u16,
    pub change_bp: [i32; ZONES],
    pub risk_before: u64,
    pub risk_after: u64,
}
pub fn patrol_preview(v: &PlayerView<'_>, zone: usize) -> Option<PatrolPreview> {
    let order = v.preview(&Command::Patrol(zone)).ok()?;
    let prior = forecast(v);
    let impact = crate::bots::damage(v);
    let mut projected = v.clone();
    let mut losses = [0u32; ZONES + 2];
    let mut old = [0u16; ZONES + 2];
    old[..2].copy_from_slice(&[prior.absent, prior.wait]);
    old[2..].copy_from_slice(&prior.zone);
    projected.visibility[zone] = (projected.visibility[zone] + order.signal).min(31);
    projected.watched[zone] = true;
    let after = forecast(&projected);
    let mut new = [0u16; ZONES + 2];
    new[..2].copy_from_slice(&[after.absent, after.wait]);
    new[2..].copy_from_slice(&after.zone);
    // Compare probability shifts on a common zone scale. Keep raw target
    // weights for expected damage because guarding changes the mix within a zone.
    let a = libara::Forecast::new(old).ok()?;
    let b = libara::Forecast::new(new).ok()?;
    let current = targets(v, &impact, 0);
    for (z, t) in current.iter().enumerate() {
        losses[z + 2] = t.damage.checked_div(t.weight).unwrap_or(0) as u32;
    }
    let effect = libara::compare(&a, &b, losses, 0, 0);
    let (_, risk_before) = project(v, prior.home, prior.present, &current);
    let (_, risk_after) = project(
        &projected,
        after.home,
        after.present,
        &targets(&projected, &impact, 0),
    );
    Some(PatrolPreview {
        before_bp: prior.zone[zone],
        after_bp: after.zone[zone],
        change_bp: std::array::from_fn(|z| effect.change_bp[z + 2]),
        risk_before,
        risk_after,
    })
}
