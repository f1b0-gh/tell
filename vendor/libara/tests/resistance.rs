use libara::resistance::{Network, ResistanceError};

#[test]
fn current_splits_and_is_conserved_at_internal_vertices() -> Result<(), ResistanceError> {
    let mut g = Network::<5>::default();
    g.connect(0, 3, 4)?;
    g.connect(3, 1, 1)?;
    g.connect(3, 2, 3)?;
    g.connect(1, 2, 90)?;
    let currents = g.clone().split_current(0, 1, 2)?;
    assert_eq!(currents, [0.5, 1.5]);
    assert_eq!(currents.iter().sum::<f64>(), 2.);
    assert_eq!(g.clone().split_current(4, 1, 2)?, [0., 0.]);
    assert_eq!(
        g.clone().split_current(0, 1, 1),
        Err(ResistanceError::RepeatedTerminal)
    );
    assert_eq!(g.split_current(0, 1, 5), Err(ResistanceError::Vertex));
    Ok(())
}

#[test]
fn series_parallel_isolates_and_disconnected_pairs() -> Result<(), ResistanceError> {
    let mut g = Network::<6>::default();
    g.connect(0, 1, 1)?;
    g.connect(1, 2, 1)?;
    assert_eq!(g.clone().effective(0, 2)?, Some(2.));
    assert_eq!(g.clone().effective(2, 2)?, Some(0.));
    assert_eq!(g.clone().effective(2, 4)?, None);
    g.connect(0, 3, 1)?;
    g.connect(3, 2, 1)?;
    g.connect(1, 3, 10)?;
    assert_eq!(g.clone().effective(0, 2)?, Some(1.));
    g.connect(2, 0, 1)?;
    assert_eq!(g.effective(2, 0)?, Some(0.5));
    Ok(())
}

#[test]
fn weighted_edges_and_nonterminal_order() -> Result<(), ResistanceError> {
    let mut g = Network::<5>::default();
    g.connect(4, 3, 2)?;
    g.connect(3, 4, 2)?;
    g.connect(3, 1, 1)?;
    g.connect(1, 0, 1)?;
    assert_eq!(g.effective(4, 0)?, Some(2.25));
    let mut complete = Network::<8>::default();
    for i in 0..8 {
        for j in 0..i {
            complete.connect(i, j, 1)?;
        }
    }
    for i in 0..8 {
        for j in 0..i {
            let r = complete
                .clone()
                .effective(i, j)?
                .ok_or(ResistanceError::NumericalRange)?;
            assert!((r - 0.25).abs() < 1e-12);
        }
    }
    Ok(())
}

#[test]
fn invalid_edges_cannot_modify_a_network() -> Result<(), ResistanceError> {
    let mut g = Network::<2>::default();
    g.connect(0, 1, 1)?;
    assert_eq!(g.connect(0, 0, 1), Err(ResistanceError::SelfLoop));
    assert_eq!(g.connect(0, 1, 0), Err(ResistanceError::ZeroConductance));
    assert_eq!(g.connect(1, 2, 1), Err(ResistanceError::Vertex));
    assert_eq!(
        Network::<0>::default().effective(0, 0),
        Err(ResistanceError::Vertex)
    );
    assert_eq!(g.effective(1, 0)?, Some(1.));
    Ok(())
}

// Independently solve the three interior node equations with integer determinants.
// Node 0 supplies one volt. Node 1 is grounded, and node 2 is the optional second drain.
fn reference_currents(edge: &[[i32; 5]; 5], split: bool) -> [f64; 2] {
    fn det([[a, b, c], [d, e, f], [g, h, i]]: [[i32; 3]; 3]) -> i32 {
        a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
    }

    // Components disconnected from the supply may all be held at zero.
    let mut live = [true, false, false, false, false];
    for _ in 0..4 {
        for i in 0..5 {
            if live[i] {
                for (j, value) in live.iter_mut().enumerate() {
                    *value |= edge[i][j] > 0;
                }
            }
        }
    }
    let mut matrix = [[0; 3]; 3];
    let mut rhs = [0; 3];
    for (i, row) in matrix.iter_mut().enumerate() {
        let v = i + 2;
        if !live[v] || (split && v == 2) {
            row[i] = 1;
            continue;
        }
        for (j, entry) in row.iter_mut().enumerate() {
            *entry = -edge[v][j + 2];
        }
        row[i] = edge[v].iter().sum();
        rhs[i] = edge[v][0];
    }
    let denominator = det(matrix);
    assert!(denominator > 0);
    let mut voltage = [denominator, 0, 0, 0, 0];
    for col in 0..3 {
        let mut replaced = matrix;
        for row in 0..3 {
            replaced[row][col] = rhs[row];
        }
        voltage[col + 2] = det(replaced);
    }
    [1, 2].map(|drain| {
        let current: i32 = (0..5)
            .map(|v| edge[drain][v] * (voltage[v] - voltage[drain]))
            .sum();
        f64::from(current) / f64::from(denominator)
    })
}

#[test]
fn all_five_vertex_unit_graphs_match_independent_node_equations() -> Result<(), ResistanceError> {
    for mask in 0..1024 {
        let mut g = Network::<5>::default();
        let mut edge = [[0; 5]; 5];
        let pairs = (0..5).flat_map(|v| (0..v).map(move |u| (u, v)));
        for (i, (u, v)) in pairs.enumerate() {
            if mask & (1 << i) != 0 {
                g.connect(u, v, 1)?;
                edge[u][v] = 1;
                edge[v][u] = 1;
            }
        }
        let currents = g.clone().split_current(0, 1, 2)?;
        for (actual, expected) in currents.into_iter().zip(reference_currents(&edge, true)) {
            assert!((actual - expected).abs() < 1e-12, "graph {mask}");
        }
        let conductance = reference_currents(&edge, false)[0];
        let resistance = g.effective(0, 1)?;
        match resistance {
            Some(r) => assert!((r * conductance - 1.).abs() < 1e-12, "graph {mask}"),
            None => assert_eq!(conductance, 0., "graph {mask}"),
        }
    }
    Ok(())
}
