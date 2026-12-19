//! Draw addresses isolate information, environment and tactical decisions.
#[derive(Clone, Copy)]
#[repr(u8)]
pub(crate) enum Domain {
    Presence = 1,
    Home = 2,
    Opening = 3,
    Response = 4,
    Clue = 5,
    Natural = 6,
    Accident = 7,
    Ready = 8,
    Attack = 9,
    Spread = 10,
    Contact = 11,
    Shift = 12,
    Profile = 13,
    Weak = 14,
    Lead = 15,
    Partner = 16,
    Landing = 17,
    Spark = 18,
    Dawn = 19,
    Watch = 20,
    Council = 21,
}
pub(crate) use tell_core::Dice;
impl From<Domain> for u8 {
    fn from(domain: Domain) -> Self {
        domain as u8
    }
}
