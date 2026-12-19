//! An aid over published observations only. Approximates later case rates by the
//! whole map at first detection. No access to Game, hidden membership or cooldown.
use tell_sim::*;

#[derive(Debug)]
pub struct Forecast {
    pub mismatches: Vec<usize>,
    pub origins: Vec<[u16; 3]>,
    pub present: u16,
    pub absent: u16,
    pub wait: u16,
    pub zone: [u16; ZONES],
}
pub(crate) fn likelihood(v: &PlayerView<'_>, handle: usize, clue: Option<Clue>) -> [u64; 3] {
    let mut w = v
        .pack
        .rules()
        .clues
        .map(|row| clue.map_or(1, |c| u64::from(row[c as usize])));
    if handle == 0 || v.scenario != Scenario::Mystery {
        w[2] = 0
    }
    w
}
// Units of expected independent starts per 10,000 identical hours.
fn rates(v: &PlayerView<'_>, handle: usize, observed: u8) -> [u64; 3] {
    if handle == 0 {
        return [1, 1, 0];
    }
    let hour = observed.saturating_sub(1).clamp(1, HOURS);
    let strength = v.pack.rules().wind[usize::from(hour - 1)][1];
    let mut n = 0;
    let mut a = 0;
    for t in v.pack.cells() {
        let terrain = &v.pack.rules().terrain[t.terrain];
        n += 2 * u64::from(terrain.sensitivity + strength);
        if (3..=9).contains(&hour) && terrain.access > 0 {
            // Present barriers cannot retroactively change the historical estimate.
            a += 12
        }
    }
    [
        n,
        a,
        if v.scenario == Scenario::Mystery {
            2500
        } else {
            0
        },
    ]
}
pub(crate) fn presence(v: &PlayerView<'_>, informed: bool) -> u16 {
    if v.scenario != Scenario::Mystery {
        return 0;
    }
    let mut p = 6667;
    if informed {
        for (id, c) in v.cases.iter().enumerate().skip(1) {
            if c.clue.is_none() {
                continue;
            }
            let [n, a, h] = rates(v, id, c.spotted);
            let [x, y, z] = likelihood(v, id, c.clue);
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
    let present = presence(v, true);
    let p = u64::from(present);
    let mut mismatches = Vec::new();
    let origins = v
        .cases
        .iter()
        .enumerate()
        .map(|(id, c)| {
            let [n, a, h] = rates(v, id, c.spotted);
            let [x, y, z] = likelihood(v, id, c.clue);
            // Estimate a case from the published day prior. The posterior for the day
            // separately aggregates all the revealed clues without reusing this one.
            let prior = if v.scenario == Scenario::Mystery {
                6667
            } else {
                0
            };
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
    let mut zone = [0u16; ZONES];
    if v.hour < HOURS && v.phase == Phase::Playing && p > 0 {
        let mut weights = [0u64; ZONES];
        for (id, t) in v.pack.cells().iter().enumerate() {
            if matches!(v.current(id), Some(Occupancy::Lost | Occupancy::Fire(..))) {
                continue;
            }
            let terrain = &v.pack.rules().terrain[t.terrain];
            if terrain.access > 0 {
                weights[t.zone] += u64::from(
                    (terrain.value * 2 + terrain.access).saturating_sub(v.visibility[t.zone]),
                )
            }
        }
        for home in 0..ZONES {
            let allowed = std::array::from_fn::<_, ZONES, _>(|z| {
                if v.pack.connected_zones(home, z) {
                    weights[z]
                } else {
                    0
                }
            });
            let total = allowed.iter().sum::<u64>();
            if total > 0 {
                for (z, w) in allowed.iter().enumerate() {
                    zone[z] += (p * w / (4 * ZONES as u64 * total)) as u16;
                }
            }
        }
    }
    Forecast {
        mismatches,
        present,
        absent: 10000 - present,
        wait: present - zone.iter().sum::<u16>(),
        zone,
        origins,
    }
}

/// Normalize public weights, distributing ties in stable class order.
pub fn estimate(weights: [u32; 3]) -> Option<[u16; 3]> {
    normalize(weights.map(u64::from))
}
fn normalize(w: [u64; 3]) -> Option<[u16; 3]> {
    let total = w.iter().sum::<u64>();
    if total == 0 {
        return None;
    }
    let mut out = w.map(|n| ((n * 10000) / total) as u16);
    let left = 10000 - out.iter().sum::<u16>();
    let mut ids = [0, 1, 2];
    ids.sort_by_key(|&i| std::cmp::Reverse(w[i] * 10000 % total));
    for &i in ids.iter().take(usize::from(left)) {
        out[i] += 1
    }
    Some(out)
}
