//! Private practice journal. Do not send this to a player in a hosted game.
use crate::*;
use serde::{Deserialize, Serialize};
use thiserror::Error;

const VERSION: u16 = 1;
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Journal {
    pub version: u16,
    pub pack: String,
    pub setup: Setup,
    pub entries: Vec<Entry>,
    pub head: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Entry {
    pub command: Command,
    pub after: String,
}
pub struct Session<'a> {
    game: Game<'a>,
    journal: Journal,
}
#[derive(Debug, Error)]
pub enum ReplayError {
    #[error("unsupported replay rules version")]
    Version,
    #[error("scenario pack mismatch")]
    Pack,
    #[error("replay diverged at command {0} (zero based)")]
    Step(usize),
    #[error("journal head mismatch")]
    Head,
    #[error("journal encoding: {0}")]
    Encode(#[from] serde_json::Error),
    #[error(transparent)]
    Rejected(#[from] Rejection),
}
fn fingerprint(
    game: &Game<'_>,
    prev: &str,
    cmd: Option<&Command>,
) -> Result<String, serde_json::Error> {
    let bytes = serde_json::to_vec(&(VERSION, game.pack.digest(), prev, cmd, &game.s))?;
    Ok(blake3::hash(&bytes).to_hex().to_string())
}
impl<'a> Session<'a> {
    pub fn new(pack: &'a Pack, setup: Setup) -> Result<Self, ReplayError> {
        let game = Game::new(pack, setup);
        let head = fingerprint(&game, "", None)?;
        Ok(Self {
            game,
            journal: Journal {
                version: VERSION,
                pack: pack.digest().to_owned(),
                setup,
                entries: vec![],
                head,
            },
        })
    }
    pub fn view(&self) -> PlayerView<'a> {
        self.game.view()
    }
    pub fn game(&self) -> &Game<'a> {
        &self.game
    }
    pub fn journal(&self) -> &Journal {
        &self.journal
    }
    pub fn submit(&mut self, command: Command) -> Result<(), ReplayError> {
        let next = self.game.step(&command)?;
        let after = fingerprint(&next, &self.journal.head, Some(&command))?;
        self.journal.entries.push(Entry {
            command,
            after: after.clone(),
        });
        self.journal.head = after;
        self.game = next;
        Ok(())
    }
}
pub fn replay<'a>(pack: &'a Pack, j: &Journal) -> Result<Session<'a>, ReplayError> {
    if j.version != VERSION {
        return Err(ReplayError::Version);
    }
    if j.pack != pack.digest() {
        return Err(ReplayError::Pack);
    }
    let mut session = Session::new(pack, j.setup)?;
    for (i, entry) in j.entries.iter().enumerate() {
        session
            .submit(entry.command.clone())
            .map_err(|_| ReplayError::Step(i))?;
        if entry.after != session.journal.head {
            return Err(ReplayError::Step(i));
        }
    }
    if j.head != session.journal.head {
        return Err(ReplayError::Head);
    }
    Ok(session)
}
