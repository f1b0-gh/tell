//! A draw is a function of its address. Call order never advances a stream.
#[derive(Clone)]
pub struct Dice([u8; 32]);
impl Dice {
    pub fn new(seed: u64) -> Self {
        Self(blake3::derive_key(
            "Tell solo rules v1",
            &seed.to_le_bytes(),
        ))
    }
    pub fn roll(&self, domain: impl Into<u8>, hour: u8, a: usize, b: usize, bound: u32) -> u32 {
        if bound <= 1 {
            return 0;
        }
        let mut input = [0u8; 22];
        input[..2].copy_from_slice(&[domain.into(), hour]);
        input[2..10].copy_from_slice(&(a as u64).to_le_bytes());
        input[10..18].copy_from_slice(&(b as u64).to_le_bytes());
        let mut retry = 0u32;
        loop {
            input[18..].copy_from_slice(&retry.to_le_bytes());
            let hash = blake3::keyed_hash(&self.0, &input);
            let mut bytes = [0; 4];
            bytes.copy_from_slice(&hash.as_bytes()[..4]);
            let n = u32::from_le_bytes(bytes);
            if n >= bound.wrapping_neg() % bound {
                return n % bound;
            }
            retry = retry.wrapping_add(1);
        }
    }
}
