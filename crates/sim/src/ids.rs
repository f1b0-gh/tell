//! Numeric ids on the wire become disjoint checked types before mutation.
use crate::*;
macro_rules! id {
    ($name:ident,$limit:expr) => {
        #[derive(Clone, Copy, PartialEq, Eq, Debug)]
        pub struct $name(usize);
        impl $name {
            pub fn new(value: usize) -> Option<Self> {
                (value < $limit).then_some(Self(value))
            }
            pub fn index(self) -> usize {
                self.0
            }
        }
    };
}
id!(CellId, SIZE);
id!(RoleId, 4);
id!(UnitId, 3);
id!(ZoneId, ZONES);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CaseId(usize);
impl CaseId {
    pub fn index(self) -> usize {
        self.0
    }
}
#[derive(Clone, Copy, Debug)]
pub(crate) enum Order {
    Deploy(UnitId, CellId),
    Move(UnitId, CellId),
    Recall(UnitId),
    Resupply(UnitId),
    Observe(UnitId),
    Ranged(CellId),
    Close(CellId, RoleId, Exposure),
    Prevent(CellId),
    Patrol(ZoneId),
    Investigate(CaseId),
    CheckRegister,
    MovePost(CellId),
}
impl PlayerView<'_> {
    pub fn case_id(&self, id: usize) -> Option<CaseId> {
        self.cases.get(id).map(|_| CaseId(id))
    }
    pub(crate) fn order(&self, cmd: &Command) -> Result<(Order, Preview), Rejection> {
        use Rejection::{Target, Unit};
        let (preview, exposure) = self.evaluate(cmd)?;
        let cell = |i| CellId::new(i).ok_or(Target);
        let unit = |u| UnitId::new(u).ok_or(Unit);
        let order = match *cmd {
            Command::Deploy(u, id) => Order::Deploy(unit(u)?, cell(id)?),
            Command::Move(u, id) => Order::Move(unit(u)?, cell(id)?),
            Command::Recall(u) => Order::Recall(unit(u)?),
            Command::Resupply(u) => Order::Resupply(unit(u)?),
            Command::Observe(u) => Order::Observe(unit(u)?),
            Command::Ranged(id) => Order::Ranged(cell(id)?),
            Command::Close(id, r, _) => Order::Close(
                cell(id)?,
                RoleId::new(r).ok_or(Rejection::Resource)?,
                exposure.ok_or(Target)?,
            ),
            Command::Prevent(id) => Order::Prevent(cell(id)?),
            Command::Patrol(z) => Order::Patrol(ZoneId::new(z).ok_or(Target)?),
            Command::Investigate(h) => Order::Investigate(self.case_id(h).ok_or(Target)?),
            Command::CheckRegister(_) => Order::CheckRegister,
            Command::MovePost(id) => Order::MovePost(cell(id)?),
            Command::EndHour | Command::Ballot { .. } | Command::Testify { .. } => {
                return Err(Rejection::Phase);
            }
        };
        Ok((order, preview))
    }
}
