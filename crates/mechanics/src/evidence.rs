pub fn lead(first: usize, draw: usize) -> [usize; 2] {
    let second = draw + usize::from(draw >= first);
    [first.min(second), first.max(second)]
}
