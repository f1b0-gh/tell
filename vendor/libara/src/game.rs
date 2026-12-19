//! Finite loss-minimizing games. Policies only see their own information-set indices.
use crate::{Belief, Choice, Error, Ratio};

/// Pure strategies for up to 64 information sets per player. Bit i selects the
/// right branch at set i. Assign the same index to indistinguishable histories.
pub type Policy = u64;
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Player {
    First,
    Second,
}
impl Player {
    fn index(self) -> usize {
        match self {
            Self::First => 0,
            Self::Second => 1,
        }
    }
}
#[derive(Clone, Copy, Debug)]
pub enum Node {
    End([u64; 2]),
    Chance {
        left: Ratio,
        next: [usize; 2],
    },
    Act {
        player: Player,
        info: u8,
        next: [usize; 2],
    },
}
#[derive(Clone, Copy, Debug)]
pub struct Limits {
    pub nodes: usize,
    pub depth: usize,
    pub policies: usize,
}
impl Default for Limits {
    fn default() -> Self {
        Self {
            nodes: 256,
            depth: 16,
            policies: 4096,
        }
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Response {
    pub example: Policy,
    pub loss: Ratio,
    pub ties: usize,
    pub examined: usize,
}
#[derive(Default, Clone, Copy, PartialEq, Eq)]
struct History {
    visited: u64,
    right: u64,
}

/// A rooted binary tree in topological order. Only legal moves are represented.
/// Forced actions can be folded into the following node by the caller.
pub struct Tree<'a> {
    nodes: &'a [Node],
    sets: [u64; 2],
    limit: usize,
}
impl<'a> Tree<'a> {
    pub fn new(nodes: &'a [Node], limits: Limits) -> Result<Self, Error> {
        if nodes.is_empty() {
            return Err(Error::InvalidTree);
        }
        if nodes.len() > limits.nodes || nodes.len() > 1024 {
            return Err(Error::Limit);
        }
        let mut parents = [false; 1024];
        for (i, node) in nodes.iter().enumerate() {
            if i != 0 && !parents[i] {
                return Err(Error::InvalidTree);
            }
            let edges = match node {
                Node::End(_) => continue,
                Node::Chance { left, next } => {
                    if *left >= Ratio::whole(1) || left.numerator() == 0 {
                        return Err(Error::InvalidTree);
                    }
                    next
                }
                Node::Act { info, next, .. } => {
                    if *info >= 64 {
                        return Err(Error::InvalidTree);
                    }
                    next
                }
            };
            for &j in edges {
                if j <= i || j >= nodes.len() || parents[j] {
                    return Err(Error::InvalidTree);
                }
                parents[j] = true;
            }
        }
        let mut tree = Self {
            nodes,
            sets: [0; 2],
            limit: limits.policies,
        };
        tree.validate(
            0,
            limits.depth.min(32),
            [History::default(); 2],
            &mut [[None; 64]; 2],
        )?;
        Ok(tree)
    }
    fn validate(
        &mut self,
        i: usize,
        depth: usize,
        h: [History; 2],
        seen: &mut [[Option<History>; 64]; 2],
    ) -> Result<(), Error> {
        let mut paths = [h, h];
        let edges = match self.nodes[i] {
            Node::End(_) => return Ok(()),
            Node::Chance { next, .. } => next,
            Node::Act { player, info, next } => {
                let actor = player.index();
                let bit = 1u64 << info;
                let slot = &mut seen[actor][usize::from(info)];
                if h[actor].visited & bit != 0 || slot.is_some_and(|p| p != h[actor]) {
                    return Err(Error::InvalidTree);
                }
                *slot = Some(h[actor]);
                self.sets[actor] |= bit;
                for path in &mut paths {
                    path[actor].visited |= bit;
                }
                paths[1][actor].right |= bit;
                next
            }
        };
        let left = depth.checked_sub(1).ok_or(Error::Limit)?;
        for (next, path) in edges.into_iter().zip(paths) {
            self.validate(next, left, path, seen)?;
        }
        Ok(())
    }
    fn value(&self, i: usize, policies: [Policy; 2]) -> Result<[Ratio; 2], Error> {
        match self.nodes[i] {
            Node::End(v) => Ok(v.map(Ratio::whole)),
            Node::Act { player, info, next } => self.value(
                next[((policies[player.index()] >> info) & 1) as usize],
                policies,
            ),
            Node::Chance { left, next } => {
                let right = Ratio::new(left.denominator() - left.numerator(), left.denominator())?;
                let x = self.value(next[0], policies)?;
                let y = self.value(next[1], policies)?;
                let mut out = [Ratio::whole(0); 2];
                for j in 0..2 {
                    out[j] = x[j]
                        .checked_mul(left)?
                        .checked_add(y[j].checked_mul(right)?)?;
                }
                Ok(out)
            }
        }
    }
    pub fn evaluate(&self, policies: [Policy; 2]) -> Result<[Ratio; 2], Error> {
        self.value(0, policies)
    }
    /// Expected terminal losses conditional on reaching a node. Include costs
    /// already paid in every terminal loss, or subtract them in the host.
    pub fn continuation(&self, node: usize, policies: [Policy; 2]) -> Result<[Ratio; 2], Error> {
        if node >= self.nodes.len() {
            return Err(Error::InvalidTree);
        }
        self.value(node, policies)
    }
    /// Visit both realized chance branches, recording their unconditional masses.
    pub fn trace(
        &self,
        policies: [Policy; 2],
        mut record: impl FnMut(usize, Ratio),
    ) -> Result<(), Error> {
        self.walk(0, Ratio::whole(1), policies, &mut record)
    }
    fn walk(
        &self,
        i: usize,
        p: Ratio,
        policies: [Policy; 2],
        record: &mut impl FnMut(usize, Ratio),
    ) -> Result<(), Error> {
        record(i, p);
        match self.nodes[i] {
            Node::End(_) => Ok(()),
            Node::Act { player, info, next } => self.walk(
                next[((policies[player.index()] >> info) & 1) as usize],
                p,
                policies,
                record,
            ),
            Node::Chance { left, next } => {
                let right = Ratio::new(left.denominator() - left.numerator(), left.denominator())?;
                self.walk(next[0], p.checked_mul(left)?, policies, record)?;
                self.walk(next[1], p.checked_mul(right)?, policies, record)
            }
        }
    }
    /// Exhaustively evaluate a player's contingent plans against a fixed opponent.
    /// The callback also allows a host to retain the full cost table, including ties.
    pub fn respond(
        &self,
        player: Player,
        opponent: Policy,
        mut record: impl FnMut(Policy, Ratio),
    ) -> Result<Response, Error> {
        let actor = player.index();
        let mask = self.sets[actor];
        let count = 1usize.checked_shl(mask.count_ones()).ok_or(Error::Limit)?;
        if count > self.limit {
            return Err(Error::Limit);
        }
        let mut best = None::<Response>;
        let mut policy = 0u64;
        for _ in 0..count {
            let mut plans = [opponent; 2];
            plans[actor] = policy;
            let loss = self.evaluate(plans)?[actor];
            record(policy, loss);
            match &mut best {
                Some(r) if loss == r.loss => r.ties += 1,
                Some(r) if loss > r.loss => (),
                _ => {
                    best = Some(Response {
                        example: policy,
                        loss,
                        ties: 1,
                        examined: count,
                    })
                }
            }
            policy = policy.wrapping_sub(mask) & mask;
        }
        best.ok_or(Error::NoAction)
    }
}
/// Owner loss by action and opponent model. Each column's regret is measured
/// against its own best feasible action, independently of prior mass.
#[derive(Clone, Copy, Debug)]
pub struct Robust<const A: usize> {
    pub expected: Choice<A>,
    pub worst_regret: [Option<u64>; A],
    pub minimax: [bool; A],
}
pub fn robust<const N: usize, const A: usize>(
    prior: Belief<N>,
    loss: [Option<[u64; N]>; A],
) -> Result<Robust<A>, Error> {
    let expected = prior.choose(loss)?;
    let mut ideal = [u64::MAX; N];
    for values in loss.iter().flatten() {
        for (x, &v) in ideal.iter_mut().zip(values) {
            *x = (*x).min(v);
        }
    }
    let worst_regret = loss
        .map(|row| row.and_then(|values| values.into_iter().zip(ideal).map(|(x, m)| x - m).max()));
    let best = worst_regret.iter().flatten().min().ok_or(Error::NoAction)?;
    Ok(Robust {
        expected,
        worst_regret,
        minimax: worst_regret.map(|r| r == Some(*best)),
    })
}

/// Evaluate a commitment for a finite set of opponent types. Supply subjective
/// beliefs over owner choices after each signal. Column zero can encode abstention.
/// Owner losses are conditional on the actual choice, type and response.
pub struct Strategic<const C: usize, const T: usize, const A: usize> {
    pub types: Belief<T>,
    pub perceptions: [[Belief<C>; T]; C],
    pub opponent_loss: [[Option<[u64; C]>; A]; T],
    pub owner_loss: [[[u64; A]; T]; C],
    pub eligible: [bool; C],
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tie {
    LowestIndex,
    FavorOwner,
    AgainstOwner,
}
pub struct StrategicReport<const C: usize, const T: usize, const A: usize> {
    pub replies: [[usize; T]; C],
    pub tied: [[[bool; A]; T]; C],
    pub owner: Choice<C>,
    /// Unconditional mass of each (type, response) combination. Ineligible
    /// owner actions have no distribution. Hosts can model absence as a type.
    pub joint: [Option<[[Ratio; A]; T]>; C],
}
impl<const C: usize, const T: usize, const A: usize> StrategicReport<C, T, A> {
    /// Mix host-provided consequence distributions conditional on each type
    /// and response. Use a separate distribution for each actual owner choice.
    pub fn consequences<const N: usize>(
        &self,
        choice: usize,
        model: &[[Belief<N>; A]; T],
    ) -> Result<[Ratio; N], Error> {
        let joint = self
            .joint
            .get(choice)
            .and_then(Option::as_ref)
            .ok_or(Error::NoAction)?;
        let mut out = [Ratio::whole(0); N];
        for (row, mass) in model.iter().zip(joint) {
            for (p, &probability) in row.iter().zip(mass) {
                if probability.numerator() == 0 {
                    continue;
                }
                for (sum, &w) in out.iter_mut().zip(p.weights()) {
                    *sum = sum.checked_add(probability.checked_mul(Ratio::new(w, p.total())?)?)?;
                }
            }
        }
        Ok(out)
    }
}
impl<const C: usize, const T: usize, const A: usize> Strategic<C, T, A> {
    pub fn solve(&self, tie: Tie) -> Result<StrategicReport<C, T, A>, Error> {
        let mut losses = [None; C];
        let mut replies = [[0; T]; C];
        let mut tied = [[[false; A]; T]; C];
        let mut joint = [None; C];
        for c in 0..C {
            if !self.eligible[c] {
                continue;
            }
            let mut row = [0; T];
            let mut probabilities = [[Ratio::whole(0); A]; T];
            for (t, x) in row.iter_mut().enumerate() {
                let set = self.perceptions[c][t]
                    .choose(self.opponent_loss[t])?
                    .minimizers;
                tied[c][t] = set;
                let costs = self.owner_loss[c][t];
                // Resolve ties on perceived consequences, never the hidden owner choice.
                let mut best = None::<(usize, Ratio)>;
                for (a, &yes) in set.iter().enumerate() {
                    if !yes {
                        continue;
                    }
                    let value = self.perceptions[c][t]
                        .loss(core::array::from_fn(|k| self.owner_loss[k][t][a]))?;
                    if best.is_none_or(|(_, b)| match tie {
                        Tie::LowestIndex => false,
                        Tie::FavorOwner => value < b,
                        Tie::AgainstOwner => value > b,
                    }) {
                        best = Some((a, value));
                    }
                }
                let (a, _) = best.ok_or(Error::NoAction)?;
                replies[c][t] = a;
                probabilities[t][a] = Ratio::new(self.types.weights()[t], self.types.total())?;
                *x = costs[a];
            }
            joint[c] = Some(probabilities);
            losses[c] = Some(row);
        }
        Ok(StrategicReport {
            joint,
            replies,
            tied,
            owner: self.types.choose(losses)?,
        })
    }
}
