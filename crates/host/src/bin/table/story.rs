//! Interpret only the public prefix. No seed, private journal or command authority.
#[path = "scene.rs"]
mod scene;
use serde::{Deserialize, Serialize};
use tell_sim::{CaseTimes, Cell, Clue, Command, Event, Origin, PlayerView, Scenario};

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Observation,
    Allegation,
    Decision,
    Evidence,
    Hypothesis,
    Disclosure,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Relation {
    Follows,
    RevealedBy,
    SameCaseAs,
    SupportedBy,
    Corroborates,
    Cites,
    Challenges,
    Qualifies,
}

#[derive(Serialize)]
struct Link {
    relation: Relation,
    target: String,
}

#[derive(Serialize)]
pub(super) struct Node {
    id: String,
    revision: usize,
    kind: Kind,
    cell: Option<Cell>,
    text: String,
    links: Vec<Link>,
}

impl Node {
    fn new(
        id: impl Into<String>,
        revision: usize,
        kind: Kind,
        cell: Option<Cell>,
        text: impl Into<String>,
    ) -> Self {
        Self {
            id: id.into(),
            revision,
            kind,
            cell,
            text: text.into(),
            links: vec![],
        }
    }
    fn link(mut self, relation: Relation, target: impl Into<String>) -> Self {
        self.links.push(Link {
            relation,
            target: target.into(),
        });
        self
    }
}

fn evidence(sign: Clue, alpine: bool) -> &'static str {
    match sign {
        Clue::Trace if alpine => {
            "Boot prints show someone passed through. They do not identify who started the fire."
        }
        Clue::Trace => "A trace of human activity was found. It identifies no one.",
        Clue::Workshop => "The watch found signs of workshop activity.",
        Clue::Weather => "The watch found weather signs at the site.",
    }
}

/// The host supplies causes only after disclosure. Stable order puts decisions
/// before the observations they reveal at the same revision.
pub(super) fn project<'a>(
    pack: &str,
    view: &PlayerView<'_>,
    times: &[CaseTimes],
    events: impl Iterator<Item = (usize, &'a Command, &'a Event)>,
    revealed: Option<&[Origin]>,
    at: usize,
) -> Result<Vec<Node>, &'static str> {
    use Kind::*;
    use Relation::*;
    let alpine = matches!(pack, "glen" | "ridge" | "valley");
    let mut nodes = vec![];
    let mut checked = None;
    let mut vote = None;
    for (revision, command, event) in events {
        let cell = match command {
            Command::Close(id, ..)
            | Command::Ranged(id)
            | Command::Prevent(id)
            | Command::Deploy(_, id)
            | Command::Move(_, id)
            | Command::MovePost(id) => Some(*id),
            Command::CheckRegister(gate) => {
                checked = Some(revision);
                Some(*gate)
            }
            Command::Testify { testimony, .. } => {
                vote = Some(testimony);
                None
            }
            Command::Investigate(i) => view.cases.get(*i).map(|c| c.first),
            _ => None,
        };
        nodes.push(Node::new(
            format!("decision-{revision}"),
            revision,
            Decision,
            cell,
            &event.text,
        ));
    }
    for (i, (case, time)) in view.cases.iter().zip(times).enumerate() {
        let site = Some(case.first);
        let id = format!("case-{i}");
        let mut incident = Node::new(
            &id,
            time.seen,
            Observation,
            site,
            format!(
                "The watch first reported case {i} in hour {}.",
                case.spotted
            ),
        );
        if time.seen > 0 {
            incident = incident.link(RevealedBy, format!("decision-{}", time.seen));
        }
        nodes.push(incident);
        if let Some(inquiry) = view.council.filter(|c| c.case == i) {
            nodes.extend(scene::project(scene::Context {
                incident: &id,
                site: case.first,
                case: inquiry,
                seen: time.seen,
                checked,
                disclosed: revealed.and(vote).map(|testimony| (at, testimony)),
            })?);
        }
        let disputed = alpine && view.scenario == Scenario::Trail && i == 0;
        if disputed {
            nodes.push(Node::new("accusation", time.seen, Allegation, site,
                "Gessler’s men blame Tell’s friends for arson. No one has identified a culprit.")
                .link(Follows, &id));
            nodes.push(Node::new("opening-rule", time.seen, Observation, site,
                "The first fire can only be natural or accidental. A later fire could still be deliberate.")
                .link(Challenges, "accusation"));
        }
        if let (Some(sign), Some(revision)) = (case.weak, time.handled) {
            let name = if sign == Clue::Trace { "trace" } else { "sign" };
            let mut weak = Node::new(
                format!("{name}-{i}"),
                revision,
                Evidence,
                site,
                evidence(sign, alpine),
            )
            .link(RevealedBy, format!("decision-{revision}"))
            .link(SameCaseAs, &id);
            if disputed {
                weak = weak.link(Qualifies, "accusation");
            }
            nodes.push(weak);
        }
        if let (Some(sign), Some(revision)) = (case.clue, time.investigated) {
            let clue = format!("clue-{i}");
            nodes.push(
                Node::new(&clue, revision, Evidence, site, evidence(sign, alpine))
                    .link(RevealedBy, format!("decision-{revision}"))
                    .link(SameCaseAs, &id),
            );
            let reading = match sign {
                Clue::Weather if alpine => {
                    "Lightning fits the weather signs. An accidental spark is still possible."
                }
                Clue::Weather => "Weather signs support a natural cause.",
                Clue::Workshop => {
                    "Workshop activity suggests an accident. It does not establish intent."
                }
                Clue::Trace => "A passerby could explain the trace. It cannot establish intent.",
            };
            let mut hypothesis =
                Node::new(format!("cause-{i}"), revision, Hypothesis, site, reading)
                    .link(SupportedBy, clue);
            if disputed {
                hypothesis = hypothesis.link(Challenges, "accusation");
            }
            nodes.push(hypothesis);
            if let Some(w) = case.warning {
                nodes.push(
                    Node::new(
                        format!("warning-{i}"),
                        revision,
                        Evidence,
                        Some(w.cell),
                        format!(
                            "The survey flagged a possible flare at the end of hour {}.",
                            w.due
                        ),
                    )
                    .link(RevealedBy, format!("decision-{revision}"))
                    .link(SameCaseAs, &id),
                );
            }
        }
        if let Some(origin) = revealed.and_then(|causes| causes.get(i)) {
            nodes.push(
                Node::new(
                    format!("result-{i}"),
                    at,
                    Disclosure,
                    site,
                    format!("Case {i} · confirmed cause · {origin:?}"),
                )
                .link(SameCaseAs, id),
            );
        }
    }
    nodes.sort_by_key(|n| n.revision);
    Ok(nodes)
}
