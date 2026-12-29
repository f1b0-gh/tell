import { createSignal } from 'solid-js';
import { councilLabels, place, units } from './display.js';
import { exerciseAt } from './openings.js';
import { changedAt } from './inspect.js';

const number = ([n, d], scale = 1) => String(Number((n * scale / d).toFixed(2)));
const percent = (ratio) => number(ratio, 100) + '%';
const names = (choice) => choice?.actions.join(' or ') ?? 'Impossible';
const links = { challenges: 'challenges', corroborates: 'corroborates', qualifies: 'qualifies', cites: 'cites' };

function opportunity(data) {
  const { cells, pack } = data.game;
  const site = (id) => place(pack, cells[id]) || cells[id].label;
  const exercise = exerciseAt(data.game);
  if (exercise && data.actions.some((a) => a.kind === 'Prevent' && a.arg === exercise.protect))
    return 'build a barrier at ' + site(exercise.protect);
  for (const { kind, arg } of data.actions) {
    if (kind === 'Prevent') return 'build a barrier at ' + site(arg);
    if (kind === 'Investigate') return 'investigate at ' + site(data.game.view.cases[arg].first);
    if (kind === 'Ranged') return 'respond at ' + site(arg) + ' from a distance';
    if (kind === 'Patrol') return 'patrol ' + data.zoneTitle(arg);
    if (kind === 'Deploy') return 'deploy ' + units[arg[0]] + ' at ' + site(arg[1]);
  }
}

function recommendation(net) {
  if (!net) return 'Compare the threshold with the value of the order you would give up.';
  if (!net.amount[0]) return 'Either choice has the same expected loss.';
  const saved = number(net.amount);
  return (net.negative ? 'Keep the order' : 'Read the register') + ' · saves ' + saved +
    (saved === '1' ? ' loss unit' : ' loss units') + ' on average.';
}

export function Decision(props) {
  const info = props.data.information;
  const [index, setIndex] = createSignal(0);
  const [price, setPrice] = createSignal('');
  const model = () => info.models[index()];
  const net = () => model().prices.find((p) => String(p.price) === price())?.net;
  const alternative = opportunity(props.data);
  const orders = props.data.game.view.orders;
  return (
    <section class="info-choice">
      <h3>Is the register worth an order?</h3>
      <p>You have <strong>{orders} {orders === 1 ? 'order' : 'orders'}</strong>.
        {alternative && <> You could also {alternative}.</>} The courier leaves this hour.</p>
      <div class="info-settings">
        <label>Evidence model
          <select value={String(index())} onChange={(e) => setIndex(Number(e.currentTarget.value))}>
            {info.models.map((m, i) => <option value={i}>{m.name}</option>)}
          </select>
        </label>
        <label>Cost of one order
          <select value={price()} onChange={(e) => setPrice(e.currentTarget.value)}>
            <option value="">Leave unpriced</option>
            {info.models[0].prices.map(({ price: p }) => <option value={p}>{p} loss {p === 1 ? 'unit' : 'units'}</option>)}
          </select>
        </label>
      </div>
      <div class="info-result" aria-live="polite">
        <p>Without checking, <strong>{names(info.before)}</strong> has the lowest expected loss.</p>
        <p>Possible readings and the preferred response to each</p>
        <div class="info-readings">
          {model().branches.map((row) =>
            <div><strong>{row.name}</strong><span>{percent(row.probability)}</span><span>{names(row.choice)}</span></div>)}
        </div>
        <p>Adapting to the reading changes expected loss from {number(info.before.loss)} to {number(model().after)} before the order cost.</p>
        <strong>Break-even cost · {number(model().breakEven.amount)} loss units</strong>
        <p>{recommendation(net())}</p>
      </div>
      <details>
        <summary>Assumptions · model {info.version}</summary>
        <p>The public estimate of arson is {info.hostileBp / 100}%. With a {info.actorOdds.join(' in ')} chance of responsibility given arson, the prior is {percent(info.prior)}. These are estimates.</p>
        <p>Losses and reading frequencies are listed for {info.states.join(' / ')}, in that order.</p>
        <ul>
          {info.actions.map((action, i) => <li>{action} · {info.losses[i].join(' / ')} loss units</li>)}
          {model().branches.map((row, i) => <li>{row.name} · {model().likelihoods[i].join(' / ')} out of {info.scale}</li>)}
        </ul>
        <p>These assumptions only affect this comparison. The council still requires corroboration. Your orders and safety score stay unchanged.</p>
      </details>
    </section>
  );
}

export function Comparison(props) {
  const comparison = props.game.comparison;
  const cast = councilLabels(props.game.view.council);
  const source = (id) => cast.sources[id] || (id === cast.claim ? 'the charge' : id);
  const line = (label, row) => (
    <div>
      <h4>{label} · Hour {row.hour}</h4>
      <p>{row.text}</p>
      <strong>{row.verdict} · {row.accurate == null ? 'withheld' : row.accurate ? 'accurate' : 'inaccurate'} · {row.warranted ? 'supported' : 'unsupported'}</strong>
      <p>{row.citations.map(source).join(', ') || 'No sources cited'}</p>
      {row.village && <p>{row.village}</p>}
      <p>Crew lost · {row.casualties} · Settlements lost · {row.settlements}</p>
      {row.relief && <p>Relief watch from decision {row.relief.from + 1} to {row.relief.to}</p>}
    </div>
  );
  const account = (label, row) => (
    <div class="comparison-account">
      <strong>{label} · {source(row.id)}</strong>
      <p>{row.text}</p>
      <small>{row.links.map((link) => links[link.relation] + ' ' + source(link.target)).join(', ')}</small>
    </div>
  );
  return (
    <section class="branch-comparison" tabindex="-1">
      <h3>First difference · Decision {comparison.revision}</h3>
      <div class="branch-pair">{line('Original', comparison.original)}{line('This branch', comparison.branch)}</div>
      {comparison.evidenceUnavailable ? (
        <p>Evidence comparison unavailable. You can still review both votes and their citations.</p>
      ) : (
        <>
          {comparison.removed.map((row) => account('Lost on this branch', row))}
          {comparison.added.map((row) => account('Added on this branch', row))}
          {comparison.changed.map(({ before, after }) => (
            <div class="branch-pair">{account('Original account', before)}{account('Changed account', after)}</div>
          ))}
          {!comparison.removed.length && !comparison.added.length && !comparison.changed.length &&
            <p>Both councils heard the same accounts with the same supporting and conflicting evidence.</p>}
        </>
      )}
    </section>
  );
}

export function Verification(props) {
  const check = document.getElementById('watch-verification')?.dataset;
  const repo = 'https://github.com/f1b0-gh/tell/blob/8e6c15360d3246f4a8f3f1330bb0bfe3fdd6ecda/';
  return (
    <details open={!!props.expanded}>
      <summary>What was verified?</summary>
      {check?.status === 'checked' ?
        <p><a href={import.meta.env.BASE_URL + 'guide/#watch-checks'} target="_blank" rel="noopener">Checked examples · Atka</a> · {check.spec.slice(0, 12)}. The courier checks exercise fixed days. Implementation digest · <code>{check.implementation.slice(0, 12)}</code>.</p>
        : <p>{check?.status === 'stale' ? 'The recorded checks are stale.' : 'Verified examples unavailable for this build.'}</p>}
      <p><a href={repo + 'crates/mechanics/src/council.rs'} target="_blank" rel="noopener">Justification rule · 8e6c1536</a>
        {' · '}<a href={repo + 'lean/rust/Refinement.lean#L118-L139'} target="_blank" rel="noopener">Three Lean theorems</a></p>
      <p>These proofs cover which findings and citations support each verdict. The loss assumptions, interface and replay are outside their scope.</p>
    </details>
  );
}

export default function Inspector(props) {
  const { game } = props.data;
  const { current, previous, additions } = changedAt(game);
  const records = game.authority || [];
  const cast = game.view.council && councilLabels(game.view.council);
  const edges = additions.flatMap((n) => n.links.filter((l) => links[l.relation])
    .map((l) => ({ source: n, ...l })));
  const label = (id) => cast?.sources[id] || (id === cast?.claim ? 'the charge' : id);
  return (
    <details class="inspector" open={props.data.inspecting}>
      <summary>Inspect this decision</summary>
      <section>
        <h3>Decision {game.at} · {current?.text || 'Dawn'}</h3>
        <p>Orders remaining · {previous && <>{previous.delta.orders_left} → </>}{game.view.orders}</p>
        {additions.map((n) => <p>{n.text}</p>)}
        {edges.map(({ source, relation, target }) =>
          <button class="plain record-link" onClick={() => props.trace(target)}>
            {label(source.id)} {links[relation]} {label(target)} ↗
          </button>)}
      </section>
      {props.data.information && <Decision data={props.data} />}
      {game.comparison && <Comparison game={game} />}
      {records.length > 0 && (
        <section>
          <h3>Investigator grant · {game.delegation}</h3>
          {records.map((r) =>
            <p>Decision {r.revision} · Investigation {r.decision} · {r.remaining} left after this order.
              <br /><small>Policy <code>{r.policy}</code></small></p>)}
        </section>
      )}
      {cast && <Verification />}
    </details>
  );
}
