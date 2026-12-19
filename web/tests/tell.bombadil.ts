import { always } from '@antithesishq/bombadil';
import { actions, extract, registerCustomAction } from '@antithesishq/bombadil/browser';
export {
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from '@antithesishq/bombadil/browser/defaults/properties';

const state = extract(({ document }) => {
  const available = (selector: string) =>
    !!document.querySelector<HTMLElement>(selector)?.getClientRects().length;
  const data = document.body.dataset;
  return {
    ready: available('#cell-84'),
    selected: !!data.selected && available('#cell-84.selected'),
    dialog: available('dialog[open]'),
    close: available('[data-kind=Close]:enabled'),
    stage: document.querySelector<HTMLSelectElement>('#stage')?.value ?? '',
    preview: document.querySelector('.preview')?.textContent ?? '',
    commit: available('[data-do=commit]:enabled'),
    step: Number(document.querySelector<HTMLElement>('#head')?.dataset.step ?? 0),
    compared: data.compared ?? '',
    failure: data.failure ?? '',
    practiced: !!data.practiced,
    helped: !!data.helped,
    submitted: !!data.submitted,
  };
});
export const oneOrder = always(() => state.current.step <= 1 && state.current.failure !== 'room');
export const noResurrection = always(() => state.current.failure !== 'access');
export const publicPreview = always(() => state.current.failure !== 'preview');
export const isolatedPractice = always(() => state.current.failure !== 'practice');

const act = registerCustomAction('watch', async (document, window, op: string) => {
  const data = document.body.dataset;
  const click = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();
  const api = async (body: object, status = 200) => {
    const response = await window.fetch('/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.status !== status) throw Error('Unexpected room response ' + response.status);
    return response.json();
  };
  const token = window.sessionStorage.getItem('tell-seat');
  if (op === 'select') {
    document.querySelector('#cell-84')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    data.selected = 'yes';
  }
  if (op === 'close') click('[data-kind=Close]');
  if (op === 'explain' || op === 'dismiss') click('[data-do=' + op + ']');
  if (op === 'dismiss') data.helped = 'yes';
  if (op === '72' || op === '83') {
    const stage = document.querySelector<HTMLSelectElement>('#stage')!;
    stage.value = op;
    stage.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const risk = op === '72' ? '10%' : '30%';
    if (!document.querySelector('.preview')?.textContent?.includes(risk + ' injury risk'))
      data.failure = 'preview';
    data.compared = (data.compared ?? '') + op;
  }
  if (op === 'practice') {
    const practice = await api({
      op: 'start',
      pack: 'valley',
      scenario: 'trail',
      seed: 4,
      mode: 'solo',
    });
    if (!practice.token || practice.token === token) {
      data.failure = 'practice';
      return;
    }
    const seat = { token: practice.token, revision: 0 };
    const grant = await api({ op: 'delegate', ...seat });
    const stale = await api({ op: 'view', token: practice.token });
    await api({ op: 'revoke', ...seat });
    const current = await api({ op: 'view', token: practice.token });
    if (stale.delegation !== 'granted' || current.delegation !== 'revoked') data.failure = 'access';
    await api(
      {
        op: 'order',
        token: grant.delegateToken,
        revision: 0,
        requestId: 'denied',
        command: { Investigate: 0 },
      },
      403,
    );
    if (
      (await api({ op: 'view', token })).revision !== 0 ||
      window.sessionStorage.getItem('tell-seat') !== token
    )
      data.failure = 'practice';
    data.practiced = 'yes';
  }
  if (op === 'submit') {
    click('[data-do=commit]');
    for (let n = 0; n < 60 && !document.querySelector('#head[data-step="1"]'); n++)
      await new Promise((resolve) => setTimeout(resolve, 40));
    // A second host effect is injected only in the disposable negative control.
    if (window.performance.getEntriesByType('navigation')[0]?.name.includes('?duplicate=1'))
      await api({
        op: 'order',
        token,
        revision: 1,
        requestId: 'second-effect',
        command: 'EndHour',
      });
    const room = await api({ op: 'view', token });
    if (room.revision !== 1 || room.events.length !== 1) data.failure = 'room';
    await api(
      {
        op: 'order',
        token,
        revision: 0,
        requestId: 'conflict',
        command: 'EndHour',
      },
      409,
    );
    data.submitted = 'yes';
  }
});
export const play = actions(() => {
  const s = state.current;
  if (!s.ready) return ['Wait'];
  if (s.submitted) return ['Wait'];
  if (s.step > 0) return [act('explain')];
  if (s.dialog) return [act('dismiss')];
  if (!s.selected) return [act('select')];
  if (!s.stage && s.close) return [act('close')];
  const options = ['72', '83', 'explain'];
  if (!s.practiced) options.push('practice');
  if (s.practiced && s.helped && s.commit && s.compared.includes('72') && s.compared.includes('83'))
    options.push('submit', 'submit');
  return options.map((op) => act(op));
});
