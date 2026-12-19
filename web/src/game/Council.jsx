// The same public paragraphs and stable IDs drive the Journal and the ballot.
const sourceNames = { konrad: 'Konrad · Watchtower', elsi: 'Elsi · Millford', register: 'North Gate · Register' };
const options = [
  ['Clear', 'Clear Marta', 'Drop the charge and let her go home.'],
  ['Inquire', 'Keep the inquiry open', 'Name no culprit. Reserve an officer for a hearing.'],
  ['Charge', 'Support the charge', 'Hand Marta over to the bailiff for trial.'],
];

export function Sources(props) {
  const { game } = props;
  const locked = game.outcome?.council?.testimony;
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
  const playing = phase === 'Playing';
  const open = playing && hour === council.deadline && orders > 0;
  return (
    <section class="dispute millford" tabindex="-1">
      <h3>Disputed charge · Case {council.case}</h3>
      <p>{game.story.find((n) => n.id === 'charge').text}</p>
      <Sources game={game} citations={props.data.citations} readOnly={readOnly} />
      {!council.finding && (
        <div class="courier">
          <strong>North Gate · D2</strong>
          {playing && hour < council.deadline ?
            <p>The register arrives in hour {council.deadline}. Spend one order that hour to check the accounts.</p> :
            open ? <>
              <p>The courier leaves at the end of this hour. Reading the register costs one order.</p>
              {!readOnly && <button data-do="register">Preview register · 1 order</button>}
            </> :
            <p>You have no copy of the register. The two accounts still conflict.</p>}
        </div>
      )}
      {game.outcome?.council && <p>{game.story.find((n) => n.id === 'council').text}</p>}
      <button class="plain follow-evidence" onClick={() => props.trace('charge')}>Trace the charge →</button>
    </section>
  );
}

export function Testimony(props) {
  const { game } = props;
  return (
    <section class="testimony">
      <h3>What should the council do about Marta?</h3>
      <p>{game.story.find((n) => n.id === 'charge').text}</p>
      <p>To clear or charge her, cite a witness and an independent record that confirms their account. You may withhold judgment without citing anyone.</p>
      <Sources game={game} readOnly={props.readOnly} />
      <fieldset class="verdict">
        <legend>Your recommendation</legend>
        {options.map(([id, title, detail]) => (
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
  const { finding, deadline } = game.view.council;
  const decisive = finding === 'Alibi' || finding === 'Identification';
  const reason = !decisive
    ? (finding ? 'The register showed passage alone.' : 'The witnesses disagreed and you had no independent record.')
    : finding === 'Alibi' ? 'The register confirmed Elsi’s alibi for Marta.'
    : 'The gate guard confirmed Konrad’s account and ruled out Elsi’s alibi.';
  const hour = game.view.hour >= deadline && game.events.find((e) => e.command === 'EndHour' && e.hour === deadline - 1);
  return (
    <section class="council-result">
      <h3>The council at Millford</h3>
      <p>{game.story.find((n) => n.id === 'council').text}</p>
      <p><strong>{accurate == null ? 'Judgment withheld' : accurate ? 'Factually correct' : 'Factually incorrect'}</strong>
        {' '}{responsible ? 'Marta set the Watchtower fire.' : 'Marta did not start the Watchtower fire.'}</p>
      <p><strong>{warranted ? 'Evidence supported your decision.' : 'Your decision was unsupported.'}</strong> {reason}
        {!warranted && decisive && accurate && ' Your testimony needed both sources.'}</p>
      <p class="meta">Cited · {testimony.citations.map((id) => sourceNames[id]).join(', ') || 'No sources'}</p>
      {hour && <button data-do="replay" data-id={hour.revision}>Revisit the courier’s hour →</button>}
    </section>
  );
}
