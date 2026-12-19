use std::error::Error;
use tell_sim::{cell, label};
fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<_> = std::env::args().skip(1).collect();
    let value = |flag: &str| {
        args.windows(2)
            .find(|a| a[0] == flag)
            .map(|a| a[1].as_str())
    };
    let pack = tell_host::builtin(value("--pack").unwrap_or("valley"))?;
    let id = cell(value("--cell").unwrap_or("G7")).ok_or("invalid coordinate")?;
    println!(
        "{} {} {} zone {}",
        pack.rules().name,
        label(id),
        pack.terrain(id).ok_or("invalid tile")?.name,
        pack.cells()[id].zone
    );
    Ok(())
}
