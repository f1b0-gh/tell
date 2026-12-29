// The same public paragraphs and stable IDs drive the Journal and the ballot.
import { exerciseAt, villageOutcome } from './openings.js';
import { councilLabels, place } from './display.js';

const options = (name) => [
  ['Clear', 'Clear ' + name, 'Drop the charge and allow a return home.'],
  ['Inquire', 'Keep the inquiry open', 'Name no culprit. Reserve an officer for a hearing.'],
  ['Charge', 'Support the charge', 'Hand ' + name + ' over to the bailiff for trial.'],
];

export function Sources(props) {
  const { game } = props;
  const locked = game.outcome?.council?.testimony;
  const { sources: sourceNames } = councilLabels(game.view.council);
  const entries = game.story.filter((n) => Object.hasOwn(sourceNames, n.id));
  return (
    <fieldset class="council-sources">
      <legend>{locked ? 'Sources on record' : 'Cite sources for the council'}</legend>
      {entries.map(({ id, text }) => (
        <label>
          <input type="checkbox" name="citations" value={id} disabled={props.readOnly || !!locked}
            checked={(locked?.citations || props.citations || []).includes(id)} />
          <span><strong>{sourceNames[id]}</strong>{text}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Inquiry(props) {
  const { game, readOnly } = props.data;
  const { council, phase, hour, orders } = game.view;
  const { claim, decision } = councilLabels(council);
  const gate = game.cells[council.gate];
  const playing = phase === 'Playing';
  const open = playing && hour === council.deadline && orders > 0;
  return (
    <section class="dispute council-inquiry" tabindex="-1">
      <h3>Disputed charge · Case {council.case}</h3>
      <p>{game.story.find((n) => n.id === claim).text}</p>
      <Sources game={game} citations={props.data.citations} readOnly={readOnly} />
      {!council.finding && (
        <div class="courier">
          <strong>{place(game.pack, gate)} · {gate.label}</strong>
          {playing && hour < council.deadline ?
            <p>The register arrives in hour {council.deadline}. Spend one order that hour to check the accounts.</p> :
            open ? <>
              <p>The courier leaves at the end of this hour. Reading the register costs one order.</p>
              {!readOnly && <button data-do="register">Preview register · 1 order</button>}
            </> :
            <p>You have no copy of the register. The two accounts still conflict.</p>}
        </div>
      )}
      {game.outcome?.council && <p>{game.story.find((n) => n.id === decision).text}</p>}
      <button class="plain follow-evidence" onClick={() => props.trace(claim)}>Trace the charge →</button>
    </section>
  );
}

export function Testimony(props) {
  const { game } = props;
  const { name, claim } = councilLabels(game.view.council);
  return (
    <section class="testimony">
      <h3>What should the council do about {name}?</h3>
      <p>{game.story.find((n) => n.id === claim).text}</p>
      <p>Which accounts do you trust? Mark any sources you want the council to consider.</p>
      <Sources game={game} readOnly={props.readOnly} />
      <fieldset class="verdict">
        <legend>Your recommendation</legend>
        {options(name).map(([id, title, detail]) => (
          <label>
            <input type="radio" name="verdict" value={id} required disabled={props.readOnly} />
            <span><strong>{title}</strong>{detail}</span>
          </label>
        ))}
      </fieldset>
    </section>
  );
}

export function CouncilResult(props) {
  const { game } = props;
  const { testimony, warranted, accurate, responsible } = game.outcome.council;
  const { deadline, mill, case: handle } = game.view.council;
  const { name, decision, sources: sourceNames } = councilLabels(game.view.council);
  const fire = game.cells[game.view.cases[handle].first];
  const record = game.story.find((n) => n.id === 'register');
  const exercise = exerciseAt(game);
  const comparison = game.comparison;
  const sharedHandoff = comparison?.original.relief && comparison.branch.relief &&
    comparison.original.relief.from === comparison.branch.relief.from &&
    comparison.original.relief.from === comparison.revision;
  const reason = record?.text ?? 'The witnesses disagreed and you had no independent record.';
  const hour = game.view.hour >= deadline && game.events.find((e) => e.command === 'EndHour' && e.hour === deadline - 1);
  return (
    <section class="council-result">
      <h3>The council at {place(game.pack, game.cells[mill])}</h3>
      <p>{game.story.find((n) => n.id === decision).text}</p>
      <p><strong>{accurate == null ? 'Judgment withheld' : accurate ? 'Factually correct' : 'Factually incorrect'}</strong>
        {' '}{name} {responsible ? 'set' : 'did not start'} the {place(game.pack, fire) || fire.label} fire.</p>
      <p><strong>{warranted ? 'Evidence supported your decision.' : 'Your decision was unsupported.'}</strong> {reason}</p>
      <p>To clear or charge {name}, cite a witness and an independent record that confirms their account.
        A hearing is supported when the register is missing or shows passage alone.</p>
      <p class="meta">Cited · {testimony.citations.map((id) => sourceNames[id]).join(', ') || 'No sources'}</p>
      {exercise ? (
        <div class="practice-result">
          {comparison ? (
            <>
              <h4>What changed?</h4>
              {sharedHandoff && <p>The relief watch followed the same policy after each order.</p>}
              {comparison.original.village && comparison.branch.village && (
                <p>First watch · {comparison.original.village} This watch · {comparison.branch.village}</p>
              )}
            </>
          ) : <strong>{villageOutcome(game)}</strong>}
          <p>On another day, the barrier might not have mattered.</p>
          {comparison ? (
            <>
              <p>Which recommendation could you defend with independent evidence?</p>
              <button data-do="compare-endings">Compare both endings →</button>
            </>
          ) : (
            <>
              <p>Try the other order and give the same recommendation. Can you still defend it? This ending stays saved.</p>
              <button data-do="try-order" data-id={exercise.at}>Try another order · Decision {exercise.at} →</button>
            </>
          )}
        </div>
      ) : hour && <button data-do="replay" data-id={hour.revision}>Revisit the courier’s hour →</button>}
    </section>
  );
}
