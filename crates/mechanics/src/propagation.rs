pub fn spread_chance(
    sensitivity: u8,
    severity: u8,
    [wind, strength]: [u8; 2],
    dir: Option<u8>,
) -> u8 {
    let mut value = 10 * (i16::from(sensitivity) + i16::from(severity));
    if strength > 0 {
        if dir == Some(wind) {
            value += 15 * i16::from(strength)
        } else if dir == Some((wind % 6 + 3) % 6) {
            value -= 10
        }
    }
    value.clamp(0, 100) as u8
}

/// Compute simultaneous one-hop propagation on a directed graph. An arrival
/// cannot act as a source this tick. Ascending source ID breaks collisions.
pub fn propagate<const N: usize, I: IntoIterator<Item = usize>>(
    active: impl Fn(usize) -> Option<usize>,
    outgoing: impl Fn(usize) -> I,
    reaches: impl Fn(usize, usize) -> bool,
) -> [Option<usize>; N] {
    let mut hits = [None; N];
    for source in 0..N {
        let Some(root) = active(source) else { continue };
        for target in outgoing(source) {
            if target < N && reaches(source, target) {
                hits[target].get_or_insert(root);
            }
        }
    }
    hits
}

pub fn climate_severity(base: u8, hour: u8, barriers: usize) -> u8 {
    let warming = hour.saturating_sub(1) / 4;
    let mitigation = barriers.min(8) as u8 / 4;
    base.saturating_add(warming.saturating_sub(mitigation))
        .min(3)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn directed_edges_wait_a_tick_and_lowest_source_wins() {
        let active = [Some(9), None, Some(3), None];
        let outgoing = [&[1][..], &[3], &[1], &[]];
        let hits: [_; 4] = propagate(|i| active[i], |i| outgoing[i].iter().copied(), |_, _| true);
        assert_eq!(hits, [None, Some(9), None, None]);
    }
}
