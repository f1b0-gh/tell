//! Optional paired finite sampling. SplitMix64 is used only for simulation.
use crate::Error;
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Sample {
    pub seed: u64,
    pub draws: u32,
    pub mean_saved: f64,
    pub variance_of_mean: f64,
}
fn draw(seed: &mut u64, total: u64) -> u64 {
    let threshold = total.wrapping_neg() % total;
    loop {
        *seed = seed.wrapping_add(0x9e3779b97f4a7c15);
        let mut z = *seed;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
        z ^= z >> 31;
        if z >= threshold {
            return z % total;
        }
    }
}
pub fn paired<const N: usize>(
    weights: [u64; N],
    before: [u64; N],
    after: [u64; N],
    seed: u64,
    draws: u32,
) -> Result<Sample, Error> {
    if draws < 2 {
        return Err(Error::InvalidScale);
    }
    let total = weights
        .iter()
        .try_fold(0u64, |a, &w| a.checked_add(w).ok_or(Error::Overflow))?;
    if total == 0 {
        return Err(Error::EmptyPrior);
    }
    let mut state = seed;
    let mut mean = 0.;
    let mut m2 = 0.;
    for i in 1..=draws {
        let mut index = draw(&mut state, total);
        for (k, &w) in weights.iter().enumerate() {
            if index < w {
                let x = (i128::from(before[k]) - i128::from(after[k])) as f64;
                let delta = x - mean;
                mean += delta / f64::from(i);
                m2 += delta * (x - mean);
                break;
            }
            index -= w;
        }
    }
    Ok(Sample {
        seed,
        draws,
        mean_saved: mean,
        variance_of_mean: m2 / (f64::from(draws) * f64::from(draws - 1)),
    })
}
