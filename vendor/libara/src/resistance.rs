//! Effective resistance of small undirected networks by star–mesh elimination.
//! No allocator is needed. Use a local graph with a bounded vertex count.

use core::fmt;

/// The two ends must be distinct vertices for an edge. A query may use one vertex twice.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ResistanceError {
    Vertex,
    RepeatedTerminal,
    SelfLoop,
    ZeroConductance,
    NumericalRange,
}

impl fmt::Display for ResistanceError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::Vertex => "vertex outside network",
            Self::RepeatedTerminal => "source and drains must be distinct",
            Self::SelfLoop => "self-loop has no voltage drop",
            Self::ZeroConductance => "omit zero-conductance edges",
            Self::NumericalRange => "conductance outside numerical range",
        })
    }
}
impl core::error::Error for ResistanceError {}

/// A fixed number of vertices, numbered from zero. Edges carry conductance,
/// the reciprocal of resistance. Use one unit for each unweighted edge.
///
/// Stores N² doubles. A query consumes the network as scratch, with O(N³)
/// worst-case time. Clone explicitly if several terminal pairs are needed.
#[derive(Clone, Debug)]
pub struct Network<const N: usize> {
    conductance: [[f64; N]; N],
}

impl<const N: usize> Default for Network<N> {
    fn default() -> Self {
        Self {
            conductance: [[0.; N]; N],
        }
    }
}

impl<const N: usize> Network<N> {
    /// Parallel edges add conductance. Reject invalid input before mutating.
    pub fn connect(&mut self, a: usize, b: usize, units: u32) -> Result<(), ResistanceError> {
        if a >= N || b >= N {
            return Err(ResistanceError::Vertex);
        }
        if a == b {
            return Err(ResistanceError::SelfLoop);
        }
        if units == 0 {
            return Err(ResistanceError::ZeroConductance);
        }
        let total = self.conductance[a][b] + f64::from(units);
        if total > 9_007_199_254_740_991.0 {
            return Err(ResistanceError::NumericalRange);
        }
        self.conductance[a][b] = total;
        self.conductance[b][a] = total;
        Ok(())
    }

    /// The voltage drop for one unit of current. Returns zero for identical
    /// terminals and `None` if there is no conducting path between them.
    pub fn effective(mut self, a: usize, b: usize) -> Result<Option<f64>, ResistanceError> {
        if a >= N || b >= N {
            return Err(ResistanceError::Vertex);
        }
        if a == b {
            return Ok(Some(0.));
        }
        self.reduce(&[a, b])?;
        let g = self.conductance[a][b];
        if g == 0. {
            return Ok(None);
        }
        let resistance = 1. / g;
        if !resistance.is_finite() || resistance == 0. {
            return Err(ResistanceError::NumericalRange);
        }
        Ok(Some(resistance))
    }

    /// Set the source to one volt and two distinct drains to zero volts.
    /// Return the current arriving at each drain, in argument order.
    /// A disconnected drain receives no current. With both drains grounded,
    /// the edge between them carries no current.
    pub fn split_current(
        mut self,
        source: usize,
        first: usize,
        second: usize,
    ) -> Result<[f64; 2], ResistanceError> {
        if source >= N || first >= N || second >= N {
            return Err(ResistanceError::Vertex);
        }
        if source == first || source == second || first == second {
            return Err(ResistanceError::RepeatedTerminal);
        }
        self.reduce(&[source, first, second])?;
        let g = self.conductance[source];
        Ok([g[first], g[second]])
    }

    fn reduce(&mut self, terminals: &[usize]) -> Result<(), ResistanceError> {
        for v in 0..N {
            if terminals.contains(&v) {
                continue;
            }
            let arms = self.conductance[v];
            let sum = arms.iter().sum::<f64>();
            if sum == 0. {
                continue;
            }
            // Eliminating v adds g(i,v)*g(v,j)/sum to each surviving edge.
            for (i, &left) in arms.iter().enumerate() {
                if left == 0. {
                    continue;
                }
                self.conductance[i][v] = 0.;
                for (j, &right) in arms.iter().enumerate().skip(i + 1) {
                    if right == 0. {
                        continue;
                    }
                    let extra = left * (right / sum);
                    if !extra.is_finite() || extra == 0. {
                        return Err(ResistanceError::NumericalRange);
                    }
                    let total = self.conductance[i][j] + extra;
                    self.conductance[i][j] = total;
                    self.conductance[j][i] = total;
                }
            }
        }
        Ok(())
    }
}
