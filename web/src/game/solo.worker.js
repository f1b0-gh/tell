import { taskHandler } from '@astrokjs/worker';
import { soloTask } from './solo-task.js';
import { runTable } from './table.js';
import { compareEndings } from './comparison.js';
import { openingOrders, exercises, matchingExercise } from './openings.js';

const base = import.meta.env.BASE_URL;
const writes = new Set(['start', 'order', 'advance', 'auto', 'branch', 'relief']);
const reads = new Set(['list', 'view', 'seek']);
const reject = (message) => ({ status: 'rejected', message });
const conflict = () => ({
  status: 'conflict',
  message: 'This game changed in another tab. Reload to see the latest orders.',
});

async function compile(file, signal) {
  const response = await fetch(base + file, { credentials: 'omit', redirect: 'error', signal });
  if (!response.ok) throw Error('Missing engine');
  return WebAssembly.compile(await response.arrayBuffer());
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('tell-solo:' + base, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('games');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

// Read, replay, compare the revision and save the receipt in one transaction.
// WASM is ready before the transaction opens. No awaits inside its callbacks.
function deliver(db, module, raw, body) {
  const { op, token, requestId, revision, pack, scenario, command, policy, at } = body;
  const create = op === 'start' || op === 'branch';
  const write = writes.has(op);
  const target = create ? 'local-' + requestId : token;
  const remember = write || (op === 'view' && body.resume);
  return new Promise((resolve) => {
    const tx = remember
      ? db.transaction('games', 'readwrite', { durability: 'strict' })
      : db.transaction('games', 'readonly');
    const games = tx.objectStore('games');
    const source = token && games.get(token);
    const destination = create ? games.get(target) : source;
    const recent = games.get('recent');
    let reply, endings;
    tx.onabort = () => resolve({ reply: reject('Could not access the save. Check available browser storage.') });
    tx.oncomplete = () => resolve({ reply, endings });
    recent.onsuccess = () => {
      const seats = recent.result ?? [];
      if (op === 'list') {
        reply = { status: 'accepted', value: { seats } };
        return;
      }
      const current = source?.result;
      const prior = destination?.result;
      const retry = write && prior?.requestId === requestId;
      if ((retry && prior.raw !== raw) || (create && prior && !retry)) {
        reply = conflict();
        return;
      }
      if (!retry && op !== 'start') {
        if (current?.room.mode !== 'solo') {
          reply = reject('This game is unavailable on this device.');
          return;
        }
        if (write && revision !== current.room.journal.entries.length) {
          reply = conflict();
          return;
        }
      }
      const exercise = retry ? prior.exercise : op === 'start'
        ? exercises.find((item) => item.id === body.opening)?.id : current?.exercise;
      if (op === 'relief' && !retry) {
        const opening = matchingExercise(exercise, current.room.journal.entries);
        if (!opening || revision !== opening.orders.length + 1) {
          reply = reject('Hand over just after the last order in this exercise.');
          return;
        }
      }
      const request = retry
        ? { op: 'view', room: prior.room }
        : op === 'start'
          ? { op, mode: 'solo', pack, scenario, seed: body.seed }
          : { op, room: current.room, command, policy, at };
      let result = runTable(module, request);
      // Replay ordinary orders once in the transaction. A retry reads the saved journal.
      if (!retry && op === 'start' && body.opening !== undefined) {
        for (const command of openingOrders(body)) {
          if (result.error) break;
          result = runTable(module, { op: 'order', room: result.room, command });
        }
      }
      if (result.error) {
        reply = reject(result.error);
        return;
      }
      const state = result.public;
      const parent = retry ? prior.parent : op === 'branch' ? token : current?.parent;
      // Keep the handover boundary beside the save, never in the command journal.
      const relief = retry ? prior.relief : op === 'relief'
        ? { from: revision, to: state.at }
        : op === 'branch' || op === 'start' ? undefined : current?.relief;
      if (write && !retry) games.put({ requestId, raw, room: result.room, parent, exercise, relief }, target);
      if (remember && !retry) {
        const index = seats.findIndex((s) => s.token === target);
        if (index >= 0) seats.splice(index, 1);
        seats.unshift({
          token: target,
          pack: state.pack,
          scenario: state.view.scenario,
          hour: state.view.hour,
          revision: state.revision,
        });
        games.put(seats, 'recent');
      }
      reply = { status: 'accepted', value: { ...state, token: target, local: true, seats } };
      if (exercise) reply.value.exercise = exercise;
      if (relief && state.at >= relief.to) reply.value.relief = relief;
      // Only a completed council can compare with another completed council.
      // No extra read on seek. The parent ID never leaves IndexedDB.
      if (parent && op !== 'seek' && state.outcome?.council) {
        const original = games.get(parent);
        original.onsuccess = () => {
          if (!original.result?.room) return;
          try {
            const other = runTable(module, { op: 'view', room: original.result.room }).public;
            if (other) endings = [
              { ...other, exercise: original.result.exercise, relief: original.result.relief },
              { ...state, exercise, relief },
            ];
          } catch { /* An older or damaged comparison must not block a vote. */ }
        };
      }
    };
  });
}

function permitted(body) {
  const { op, mode, seed, token, requestId, opening } = body;
  if (!reads.has(op) && !writes.has(op)) return false;
  if (mode !== undefined && mode !== 'solo') return false;
  if (op === 'start' && (!Number.isSafeInteger(seed) || seed < 0)) return false;
  if (writes.has(op) && (typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(requestId))) return false;
  if (op === 'start' && opening !== undefined && !openingOrders(body)) return false;
  if (op === 'start' || op === 'list') return token === undefined;
  return typeof token === 'string' && /^local-[a-f0-9-]{36}$/.test(token);
}

let engine, semantic;
async function loadSemantic() {
  return semantic ??= await compile('semantic.wasm', AbortSignal.timeout(4000));
}

const handle = taskHandler(soloTask, async (raw) => {
  const body = JSON.parse(raw);
  if (!permitted(body)) return reject('Only local solo games are available here.');
  let db;
  try {
    engine ??= await compile('table.wasm');
    db = await openDatabase();
    const { reply, endings } = await deliver(db, engine, raw, body);
    // Compare only after commit. No engine failure can roll back a recorded ballot.
    if (endings) {
      try {
        const comparison = await compareEndings(endings[0], endings[1], loadSemantic);
        if (comparison) reply.value.comparison = comparison;
      } catch { /* An unreadable older ending must not cancel the accepted reply. */ }
    }
    return reply;
  } catch {
    return reject('Cannot open solo play. Check browser storage and save the guide again while online.');
  } finally {
    db?.close();
  }
});
self.onmessage = async ({ data }) => self.postMessage(await handle(data));
