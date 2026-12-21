import { exampleLink, resolveArticle } from '@astrokjs/okf/browser';
import { bindRuleSearch } from '../search.js';
import { createSignal, onSettled } from 'solid-js';
import { exercises, howItWorks } from './openings.js';
import { defaultDay, featured, experiments, featuredTitle, icon, modes, packs, scenarios } from './display.js';
import { synopsis } from './scenario.js';
import { Records } from './Records.jsx';
import { WatchPage } from './WatchViews.jsx';
import Demonstrator from './Demonstrator.jsx';

const notes = {
  solo: 'One day, twelve hours. Revisit decisions and branch to compare strategies.',
  campaign: 'Three days with a persistent threat. Learn the truth at the end of the campaign.',
  coop: 'Two seats alternate orders and share a budget. Open this site in another tab to join with an invite.',
};

function Experiments(props) {
  const base = import.meta.env.BASE_URL;
  const [pack, setPack] = createSignal(props.data.pack || defaultDay.pack);
  const [mode, setMode] = createSignal(props.data.mode || defaultDay.mode);
  const [scenario, setScenario] = createSignal(props.data.scenario?.toLowerCase() || defaultDay.scenario);
  const chapter = () => synopsis(pack(), mode() === 'campaign' ? 'trail' : scenario());
  return (
    <details class="experiments">
      <summary>Experiments</summary>
      <p>Try other maps and rules, or replay a seed. These setups are still in development.</p>
      {experiments.map(({ id, title, detail }) => (
        <a {...exampleLink(base + 'solo/', id)}>{title} · {detail} ↗</a>
      ))}
      <form id="new">
        <label>
          Map
          <select name="pack" onChange={(e) => setPack(e.currentTarget.value)}>
            {Object.entries(packs).map(([id, name]) => (
              <option value={id} selected={id === pack()}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {props.data.local ? (
          <input type="hidden" name="mode" value="solo" />
        ) : (
          <label>
            Mode
            <select name="mode" id="mode" onChange={(e) => setMode(e.currentTarget.value)}>
              {Object.entries(modes).map(([id, name]) => (
                <option value={id} selected={id === mode()}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Scenario
          <select
            name="scenario"
            id="scenario"
            disabled={mode() === 'campaign'}
            onChange={(e) => setScenario(e.currentTarget.value)}
          >
            {Object.entries(scenarios).map(([id, name]) => (
              <option value={id} selected={id === (mode() === 'campaign' ? 'trail' : scenario())}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div class="hint synopsis" aria-live="polite">
          <strong>{chapter().title}</strong>
          {chapter().story}
        </div>
        <p class="meta" id="mode-note">
          {notes[mode()]}
        </p>
        <details>
          <summary>Practice seed</summary>
          <input
            type="number"
            min="0"
            max="9007199254740991"
            name="seed"
            placeholder="Random"
            aria-label="Practice seed"
          />
        </details>
        <button class="primary">
          Start game <span class="glyph" innerHTML={icon('arrow')} />
        </button>
      </form>
      {!props.data.local && (
        <>
          <h3>Join a local partner</h3>
          <form id="join" class="row">
            <input required name="invite" aria-label="Invite code" placeholder="Invite code" />
            <button>Join</button>
          </form>
        </>
      )}
    </details>
  );
}

function Setup(props) {
  const base = import.meta.env.BASE_URL;
  return (
    <>
      <div class="training">
        <h3>{featuredTitle}</h3>
        {featured.map(({ id, title, detail }) => (
          <a {...exampleLink(base + 'solo/', id)}>
            <strong>{title}</strong>
            <small>{detail}</small>
            <span aria-hidden="true">↗</span>
          </a>
        ))}
      </div>
      {exercises.map(({ id, title }) => (
        <p>Short practice · <a {...exampleLink(base + 'solo/', id)}>{title} ↗</a></p>
      ))}
      <a class="demo-launch" href={base + 'solo/' + howItWorks.hash} target="_blank" rel="noopener">
        <strong>{howItWorks.title} ↗</strong>
        <small>{howItWorks.detail}</small>
      </a>
      <Experiments data={props.data} />
      {props.data.local ? (
        <p>
          Solo games stay in this browser. <a href={base + 'guide/'}>Save Tell for offline play</a>
          {import.meta.env.PUBLIC_TELL_SOLO_ONLY !== '1' && <> or <a href={base}>open the live watch</a></>}.
        </p>
      ) : (
        <a href={base + 'solo/'}>Play solo offline</a>
      )}
      {props.data.seats.length > 0 && (
        <>
          <h3>{props.data.local ? 'Solo games on this device' : 'Recent games in this tab'}</h3>
          <div class="recent">
            {props.data.seats.map((s, i) => (
              <button data-do="resume" data-id={i}>
                {s.title}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function RuleSearch(props) {
  const [results, setResults] = createSignal([]);
  const [message, setMessage] = createSignal('');
  let input;
  onSettled(() => {
    const controller = new AbortController();
    bindRuleSearch(
      input,
      controller.signal,
      (ids) => {
        const hits = ids.map((id) => props.find(id)).filter(Boolean);
        setResults(hits);
        setMessage(hits.length ? '' : 'No matching rules for this watch.');
      },
      (failed) => {
        setResults([]);
        setMessage(failed ? 'Search unavailable. Browse the full guide.' : '');
      },
    );
    return () => controller.abort();
  });
  return (
    <div class="rule-search">
      <label>
        Find a rule for this watch
        <input
          ref={(el) => {
            input = el;
          }}
          type="search"
        />
      </label>
      <span aria-live="polite">{message()}</span>
      {results().map((article) => (
        <a href={article.url} target="_blank" rel="noopener">
          {article.title} ↗
        </a>
      ))}
    </div>
  );
}

function Guide(props) {
  const room = props.data.game;
  const general = props.data.article === 'guide';
  const context = {
    version: room.rulesVersion,
    locale: 'en',
    capabilities: [
      ...(room.pack === 'climate' ? ['climate'] : []),
      ...(room.view.spot_chance ? ['flares'] : []),
      ...(room.view.briefing ? ['watch'] : []),
    ],
  };
  const find = (id) => resolveArticle(props.articles, id, context);
  const article = find(props.data.article);
  if (!article)
    return (
      <p>
        Guidance is unavailable for this rules version. You can continue playing or reviewing the Journal.
      </p>
    );
  const climate = find('climate'),
    flares = find('flares'),
    watch = find('watch');
  return (
    <>
      {general && (
        <label class="row toggle">
          <input type="checkbox" class="aids" checked={props.data.aids} />
          Show tips, probability estimates and risk map
        </label>
      )}
      <div class="rule" innerHTML={article.html} />
      {general && climate && (
        <>
          <div class="rule" innerHTML={climate.html} />
          <p>Current severity is {room.severity} of 3.</p>
        </>
      )}
      {general && flares && (
        <>
          <div class="rule" innerHTML={flares.html} />
          <p>
            The opening flare chance is {props.data.opening}%. Later cases have a {room.view.spot_chance}%
            chance.
          </p>
        </>
      )}
      {general && watch && <div class="rule" innerHTML={watch.html} />}
      <a class="read" href={article.url} target="_blank" rel="noopener">
        Open the full guide ↗
      </a>
      <RuleSearch find={find} />
    </>
  );
}

export default function Dialog(props) {
  if (props.data.kind === 'records' || props.data.kind === 'demonstrator') {
    return (
      <WatchPage data={props.data}>
        {props.data.kind === 'records' ? <Records data={props.data} /> : <Demonstrator data={props.data} />}
      </WatchPage>
    );
  }
  return (
    <>
      <div class="row spread">
        <h2 id="dialog-title">
          {props.data.kind === 'guide'
            ? (props.articles.find((a) => a.topic === props.data.article)?.title ?? 'Field guide')
            : props.data.title}
        </h2>
        <button data-do="dismiss" class="plain" aria-label="Close dialog" innerHTML={icon('x')} />
      </div>
      {props.data.kind === 'setup' && <Setup data={props.data} />}
      {props.data.kind === 'guide' && <Guide data={props.data} articles={props.articles} />}
      {props.data.kind === 'snapshot' && (
        <>
          <p>Save decision {props.data.revision} for a read-only adviser. The file contains your public map,
            clues, available moves and decision history. After the ballot it includes the result.</p>
          <p>Nothing is uploaded. Anyone with the file can keep a copy. Download again after you play
            to share a newer position.</p>
          <button class="primary" data-do="download">Download public snapshot</button>
        </>
      )}
      {props.data.kind === 'grant' && props.data.observer && (
        <>
          <p>Anyone with this token can follow this game through the final result. They cannot spend orders or vote.</p>
          <label>
            Private observer token
            <input readonly value={props.data.grant} />
          </label>
          <p>Set TELL_OBSERVER_TOKEN for the local MCP adapter. Keep the token out of prompts.
            Use Stop sharing to block further reads.</p>
        </>
      )}
      {props.data.kind === 'grant' && !props.data.observer && (
        <>
          <p>Give this token only to your local agent adapter. Anyone who has it can use the grant.</p>
          <label>
            Private investigator token
            <input readonly value={props.data.grant} />
          </label>
          <p>Set TELL_INVESTIGATOR_TOKEN for the adapter. Revoke access from the Agent tab.</p>
        </>
      )}
      {props.data.kind === 'incidents' && (
        <>
          {props.data.incidents.length ? (
            props.data.incidents.map((i) => (
              <button data-do="locate" data-id={i.id}>
                {i.text}
              </button>
            ))
          ) : (
            <p>No sightings.</p>
          )}
          {props.data.reports.map((zone) => (
            <p>Disturbance reported in zone {zone}.</p>
          ))}
          <p>Past sightings are unconfirmed. Scout the area for a current report.</p>
        </>
      )}
    </>
  );
}
