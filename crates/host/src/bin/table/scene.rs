//! An OKF scene can react to disclosed facts. It has no access to the game or its seed.
use super::{Kind, Node, Relation};
use serde::Deserialize;
use std::collections::{BTreeMap, BTreeSet};
use tell_sim::{Cell, Citation, CouncilCase, Finding, Testimony, Verdict};

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum When {
    Reported,
    Finding(String),
    Verdict(Verdict),
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Place {
    Site,
    Mill,
    Gate,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Rule {
    id: String,
    when: When,
    kind: Kind,
    at: Place,
    paragraph: Option<String>,
    links: Vec<(Relation, String)>,
}

struct Scene<'a>(Vec<(Rule, &'a str)>);

fn name(value: impl serde::Serialize) -> Result<String, &'static str> {
    serde_json::from_value(serde_json::json!(value)).map_err(|_| "invalid public identifier")
}

impl<'a> Scene<'a> {
    fn compile(source: &'a str) -> Result<Self, &'static str> {
        let mut sections = source.split("\n## ");
        let mut header = sections
            .next()
            .unwrap_or_default()
            .split("```story-graph\n");
        header.next();
        let (graph, _) = header
            .next()
            .and_then(|s| s.split_once("\n```"))
            .ok_or("missing story graph")?;
        if header.next().is_some() {
            return Err("duplicate story graph");
        }
        let rules: Vec<Rule> = serde_json::from_str(graph).map_err(|_| "invalid story graph")?;
        let mut paragraphs = BTreeMap::new();
        for section in sections {
            let (id, body) = section.split_once('\n').ok_or("missing paragraph")?;
            let body = body.trim();
            if body.is_empty()
                || body.chars().count() > 128
                || paragraphs.insert(id, body).is_some()
            {
                return Err("invalid or duplicate paragraph");
            }
        }
        let mut public = BTreeSet::from(["$case".to_owned()]);
        let mut findings = [Finding::Alibi, Finding::Identification, Finding::Passage]
            .into_iter()
            .map(name)
            .collect::<Result<BTreeSet<_>, _>>()?;
        let mut verdicts = vec![Verdict::Clear, Verdict::Inquire, Verdict::Charge];
        let register = name(Citation::Register)?;
        let mut nodes: Vec<(Rule, &str)> = Vec::new();
        for rule in rules {
            let key = rule.paragraph.as_deref().unwrap_or(&rule.id);
            let text = paragraphs
                .remove(key)
                .ok_or("unknown or reused paragraph")?;
            if rule.id.is_empty()
                || rule.id.len() > 128
                || !rule.id.bytes().all(|b| b.is_ascii_lowercase() || b == b'-')
                || nodes
                    .iter()
                    .any(|(prior, _)| prior.id == rule.id && !exclusive(&prior.when, &rule.when))
            {
                return Err("invalid or duplicate node");
            }
            // Only the engine can attach a command or a citation. An authored
            // link must already have a target on every branch reaching this node.
            for (relation, target) in &rule.links {
                if matches!(relation, Relation::RevealedBy | Relation::Cites)
                    || !public.contains(target)
                {
                    return Err("unavailable link");
                }
            }
            match (&rule.when, rule.kind) {
                (When::Reported, Kind::Allegation) => {
                    public.insert(rule.id.clone());
                }
                (When::Reported, Kind::Evidence)
                    if rule.id != register
                        && serde_json::from_value::<Citation>(serde_json::json!(rule.id))
                            .is_ok() =>
                {
                    public.insert(rule.id.clone());
                }
                (When::Finding(key), Kind::Evidence)
                    if rule.id == register && findings.remove(key) => {}
                (When::Verdict(key), Kind::Disclosure) if verdicts.contains(key) => {
                    verdicts.retain(|v| v != key);
                }
                _ => return Err("unsupported disclosure"),
            }
            nodes.push((rule, text));
        }
        if !findings.is_empty()
            || !verdicts.is_empty()
            || !paragraphs.is_empty()
            || nodes
                .iter()
                .filter(|(r, _)| matches!(r.kind, Kind::Allegation))
                .count()
                != 1
        {
            return Err("incomplete story graph");
        }
        Ok(Self(nodes))
    }

    fn render(&self, context: Context<'_>) -> Result<Vec<Node>, &'static str> {
        let mut nodes = vec![];
        let finding = context.case.finding.map(name).transpose()?;
        for (rule, text) in &self.0 {
            let revision = match &rule.when {
                When::Reported => context.seen,
                When::Finding(key) => match (context.checked, &finding) {
                    (Some(rev), Some(f)) if f == key => rev,
                    _ => continue,
                },
                When::Verdict(key) => match context.disclosed {
                    Some((rev, statement)) if statement.verdict == *key => rev,
                    _ => continue,
                },
            };
            let cell = match rule.at {
                Place::Site => context.site,
                Place::Mill => context.case.mill,
                Place::Gate => context.case.gate,
            };
            let mut node = Node::new(&rule.id, revision, rule.kind, Some(cell), *text);
            if rule.when != When::Reported {
                node = node.link(Relation::RevealedBy, format!("decision-{revision}"));
            }
            for (relation, target) in &rule.links {
                node = node.link(
                    *relation,
                    if target == "$case" {
                        context.incident
                    } else {
                        target
                    },
                );
            }
            if let (When::Verdict(_), Some((_, statement))) = (&rule.when, context.disclosed) {
                for citation in &statement.citations {
                    let target = name(citation)?;
                    if !nodes.iter().any(|source: &Node| {
                        source.id == target
                            && source.revision <= revision
                            && matches!(source.kind, Kind::Evidence)
                    }) {
                        return Err("unavailable citation");
                    }
                    node = node.link(Relation::Cites, target);
                }
            }
            nodes.push(node);
        }
        Ok(nodes)
    }
}

fn exclusive(left: &When, right: &When) -> bool {
    match (left, right) {
        (When::Finding(a), When::Finding(b)) => a != b,
        (When::Verdict(a), When::Verdict(b)) => a != b,
        _ => false,
    }
}

pub(super) struct Context<'a> {
    pub incident: &'a str,
    pub site: Cell,
    pub case: CouncilCase,
    pub seen: usize,
    pub checked: Option<usize>,
    pub disclosed: Option<(usize, &'a Testimony)>,
}

const SOURCE: &str = include_str!("../../../../../packs/glen/story.md");

pub(super) fn project(context: Context<'_>) -> Result<Vec<Node>, &'static str> {
    static SCENE: std::sync::OnceLock<Result<Scene<'static>, &'static str>> =
        std::sync::OnceLock::new();
    SCENE
        .get_or_init(|| Scene::compile(SOURCE))
        .as_ref()
        .map_err(|err| *err)?
        .render(context)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn all_public_findings_and_verdicts_have_a_branch() -> Result<(), &'static str> {
        let scene = Scene::compile(SOURCE)?;
        for finding in [Finding::Alibi, Finding::Identification, Finding::Passage] {
            let key = name(finding)?;
            assert!(
                scene
                    .0
                    .iter()
                    .any(|(n, _)| n.when == When::Finding(key.clone()))
            );
        }
        for verdict in [Verdict::Clear, Verdict::Inquire, Verdict::Charge] {
            assert!(
                scene
                    .0
                    .iter()
                    .any(|(n, _)| n.when == When::Verdict(verdict))
            );
        }
        Ok(())
    }

    #[test]
    fn invalid_links_and_disclosures_fail_closed() {
        for (from, to) in [
            ("corroborates", "cites"),
            ("qualifies", "revealed_by"),
            ("\"challenges\",\"konrad\"", "\"challenges\",\"register\""),
            ("\"id\":\"elsi\"", "\"id\":\"konrad\""),
            ("\"kind\":\"allegation\"", "\"kind\":\"disclosure\""),
            ("\"kind\":\"allegation\"", "\"kind\":\"evidence\""),
            ("\"Alibi\"", "\"Missing\""),
            ("## charge", "## unknown"),
        ] {
            assert!(
                Scene::compile(&SOURCE.replacen(from, to, 1)).is_err(),
                "{from}"
            );
        }
    }

    #[test]
    fn testimony_can_only_link_to_an_earlier_public_source() -> Result<(), &'static str> {
        let vote = Testimony {
            subject: tell_sim::Subject::Marta,
            citations: vec![Citation::Register],
            verdict: Verdict::Inquire,
        };
        let report = Scene::compile(SOURCE)?.render(Context {
            incident: "case-1",
            site: 9,
            case: CouncilCase {
                subject: vote.subject,
                case: 1,
                gate: 13,
                mill: 14,
                deadline: 3,
                finding: None,
            },
            seen: 3,
            checked: None,
            disclosed: Some((7, &vote)),
        });
        assert!(matches!(report, Err("unavailable citation")));
        Ok(())
    }

    #[test]
    fn editing_an_authored_link_changes_its_projection() -> Result<(), &'static str> {
        let edited = SOURCE.replacen("qualifies", "challenges", 1);
        let case = CouncilCase {
            subject: tell_sim::Subject::Marta,
            case: 1,
            gate: 13,
            mill: 14,
            deadline: 3,
            finding: None,
        };
        let report = Scene::compile(&edited)?.render(Context {
            incident: "case-1",
            site: 9,
            case,
            seen: 3,
            checked: None,
            disclosed: None,
        })?;
        assert_eq!(report.len(), 3);
        assert!(matches!(report[1].links[0].relation, Relation::Challenges));
        Ok(())
    }
}
