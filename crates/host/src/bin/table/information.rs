//! A hypothetical decision problem over a public estimate. No game, journal,
//! dice, score or actual reading can be passed to this calculation.
use libara::{Belief, Choice, Difference, Ratio, Reading};
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Example {
    version: u8,
    actor_odds: [u64; 2],
    states: [String; 2],
    actions: [String; 3],
    readings: [String; 3],
    losses: [[u64; 2]; 3],
    scale: u64,
    models: Vec<Model>,
    prices: Vec<u64>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Model {
    name: String,
    likelihoods: [[u64; 2]; 3],
}

fn fraction(r: Ratio) -> Value {
    json!([r.numerator(), r.denominator()])
}

fn signed(d: Difference) -> Value {
    json!({"negative": d.negative, "amount": fraction(d.magnitude)})
}

fn choice(c: Choice<3>, names: &[String; 3]) -> Value {
    let best: Vec<_> = names
        .iter()
        .zip(c.minimizers)
        .filter_map(|(name, keep)| keep.then_some(name))
        .collect();
    json!({"actions": best, "loss": fraction(c.best)})
}

impl Example {
    fn inspect(&self, hostile_bp: u16) -> Result<Value, libara::Error> {
        let [n, d] = self.actor_odds;
        if self.version != 1 || n > d || d == 0 || d > 10_000 || hostile_bp > libara::TOTAL_BP {
            return Err(libara::Error::InvalidScale);
        }
        let total = u64::from(libara::TOTAL_BP) * d;
        let responsible = u64::from(hostile_bp) * n;
        let prior = Belief::new([total - responsible, responsible])?;
        let actions = self.losses.map(Some);
        let mut models = vec![];
        for model in &self.models {
            let readings = model.likelihoods.map(|likelihood| Reading {
                likelihood,
                actions,
            });
            let result = prior.inspect(actions, readings, self.scale, 0)?;
            let branches: Vec<_> = self
                .readings
                .iter()
                .zip(result.branches)
                .map(|(name, branch)| match branch {
                    Some((update, c)) => {
                        json!({"name": name, "probability": fraction(update.probability),
                        "choice": choice(c, &self.actions)})
                    }
                    None => json!({"name": name, "probability": [0, 1], "choice": null}),
                })
                .collect();
            let mut prices = vec![];
            for &price in &self.prices {
                let priced = prior.inspect(actions, readings, self.scale, price)?;
                prices.push(json!({"price": price, "net": signed(priced.saved)}));
            }
            models.push(json!({
                "name":model.name, "likelihoods":model.likelihoods, "branches":branches,
                "after":fraction(result.cost), "breakEven":signed(result.break_even), "prices":prices,
            }));
        }
        Ok(json!({
            "version":self.version, "hostileBp":hostile_bp, "actorOdds":self.actor_odds,
            "prior":fraction(Ratio::new(responsible.into(),total.into())?),
            "before":choice(prior.choose(actions)?, &self.actions),
            "states":self.states, "actions":self.actions, "losses":self.losses, "scale":self.scale,
            "models":models,
        }))
    }
}

/// A missing or malformed optional teaching model must never block a move.
pub(super) fn estimate(hostile_bp: u16) -> Option<Value> {
    static MODEL: std::sync::OnceLock<Option<Example>> = std::sync::OnceLock::new();
    MODEL
        .get_or_init(|| {
            serde_json::from_str(include_str!("../../../../../packs/glen/information.json")).ok()
        })
        .as_ref()?
        .inspect(hostile_bp)
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn costs_change_the_decision_but_not_the_experiment() -> Result<(), &'static str> {
        let v = estimate(8096).ok_or("example")?;
        assert_eq!(v["prior"], json!([253, 625]));
        assert_eq!(v["before"]["loss"], json!([3, 1]));
        let register = &v["models"][0];
        assert_eq!(register["after"], json!([1, 1]));
        assert_eq!(register["breakEven"]["amount"], json!([2, 1]));
        assert_eq!(register["prices"][1]["net"]["negative"], false);
        assert_eq!(register["prices"][2]["net"]["amount"], json!([0, 1]));
        assert_eq!(register["prices"][3]["net"]["negative"], true);
        assert_eq!(v["models"][1]["breakEven"]["amount"], json!([0, 1]));
        assert_eq!(register["branches"][2]["probability"], json!([1, 3]));
        assert_eq!(
            estimate(0).ok_or("prior")?["models"][0]["branches"][1]["choice"],
            Value::Null
        );
        assert!(estimate(10_001).is_none());
        Ok(())
    }
}
