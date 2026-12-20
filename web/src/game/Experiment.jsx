import { createSignal, Show } from 'solid-js';
import recorded from './grant-trace.json' with { type: 'json' };

// Both perspectives walk the same seven observations. The authority view
// groups the interrupted investigation and its successful retry into one job.
const labels = {
  grant: ['Grant access', 'The investigator may read and investigate during hours 3–5. The grant allows two investigations.'],
  'deny-register': ['Check register', 'Denied. The watch keeps the courier decision.'],
  'deny-testimony': ['Give testimony', 'Denied. Only the player can testify.'],
  'lose-after-commit': ['Drop the reply', 'The server committed the investigation, then closed the connection. The caller has no reply.'],
  restart: ['Restart server', 'A new room server opened the same SQLite database. The committed receipt is still present.'],
  retry: ['Retry same request', 'The retry returned the saved response without spending a second order. Compare the receipt and debit counts.'],
  revoke: ['Revoke and retry', 'Access revoked. Both the old request and a fresh investigation were refused.'],
};

function matches(trace) {
  // Compare every measured value before attaching the reviewed explanation.
  const equal = (a, b) => a && Object.keys(a).length === Object.keys(b).length &&
    Object.keys(b).every((key) => a[key] === b[key]);
  return trace?.policy === recorded.policy && Object.keys(trace).length === Object.keys(recorded).length && trace.remaining === recorded.remaining &&
    Array.isArray(trace.steps) && trace.steps.length === recorded.steps.length &&
    recorded.steps.every((step, i) => equal(trace.steps[i], step));
}

// A run belongs to this watch. Switching perspectives while the request
// finishes must not start a second experiment or lose the comparison.
function observations() {
  const [trace, setTrace] = createSignal(recorded);
  const [message, report] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const [positions, update] = createSignal({ Authority: -1, Resilience: -1 });
  async function run() {
    if (busy()) return;
    setBusy(true);
    report('Running the isolated grant and lost-reply checks…');
    try {
      const response = await fetch(import.meta.env.BASE_URL + 'demo-run', {
        method: 'POST', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(30000),
        headers: { 'X-Tell-Experiment': 'investigator' },
      });
      if (!response.ok) throw Error();
      const result = await response.json();
      if (!matches(result)) {
        report('The new observations differ from the recording. The results below have not been refreshed.');
        return;
      }
      setTrace(result);
      update({ Authority: 0, Resilience: 0 });
      report('All seven observations matched. Explore this run below.');
    } catch {
      report('Local run unavailable. Start the Tell server with --demo or use the recording.');
    } finally {
      setBusy(false);
    }
  }
  return { trace, busy, message, positions, update, run };
}

export default function Experiment(props) {
  const { topic, demo } = props;
  const authority = topic === 'Authority';
  const loopback = ['localhost', '127.0.0.1'].includes(location.hostname);
  const actions = authority ? ['grant', 'deny-register', 'deny-testimony', 'retry', 'revoke']
    : ['grant', 'lose-after-commit', 'restart', 'retry'];
  const { trace, busy, message, positions, update, run } = demo.runState ??= observations();
  const position = () => positions()[topic];
  const visit = (index) => update((previous) => ({ ...previous, [topic]: index }));
  const label = (id) => authority && id === 'retry' ? 'Investigate' : labels[id][0];
  const step = () => trace().steps.find((s) => s.action === actions[position()]);
  return (
    <>
      <h3>{authority ? 'What can an investigator do?' : 'Did the order happen twice?'}</h3>
      <p>{authority
        ? 'Try the investigator’s permissions, then revoke access. Only successful investigations consume the grant.'
        : 'Follow one investigation through a lost reply. Watch the order count when the caller tries again.'}</p>
      <div class="demo-run">
        <div>
          <strong>{trace() === recorded ? 'Recorded run' : 'Local run · verified'}</strong>
          <small>Replay steps from a separate room. Your watch stays unchanged.</small>
        </div>
        {loopback && <button onClick={run} disabled={busy()}>Run locally</button>}
      </div>
      <div role="status">{message()}</div>
      <div class="demo-steps" aria-label="Explore the trace" role="group">
        {actions.map((action, i) =>
          <button aria-pressed={String(i === position())} onClick={() => visit(i)}
            disabled={busy() || (i > position() + 1 && !(authority && position() >= 0 && action !== 'revoke'))}>
            {label(action)}
          </button>)}
      </div>
      <Show keyed when={step()} fallback={<p>Choose Grant access to begin the replay.</p>}>
        {(row) => (
          <section class="demo-observation" aria-live="polite">
            <h4>{label(row.action)} · {typeof row.status === 'number' ? 'HTTP ' + row.status : row.status}</h4>
            <p>{authority && row.action === 'retry'
              ? 'Allowed. One investigation committed. Remaining allowance · ' + trace().remaining + '. Open Lost reply to see what happened when the investigator tried again.'
              : labels[row.action][1]}</p>
            <dl>
              {['revision', 'orders', 'receipts', 'debits'].map((key) =>
                <div><dt>{key}</dt><dd>{row[key]}</dd></div>)}
            </dl>
            <small>A debit is one investigation charged to the grant.</small>
          </section>
        )}
      </Show>
      <details>
        <summary>How the experiment runs</summary>
        <p>Run locally asks the optional Tell host to repeat the complete trace in a temporary database. It receives no game data. Each button reveals a step from the selected run.</p>
        <p>Dogwood sets the grant window and budget. Tell checks the command type. lo-policy-journal identifies the policy. lo-sim checks the operation sequence.</p>
        <small>Policy digest</small>
        <code>{trace().policy}</code>
      </details>
    </>
  );
}
