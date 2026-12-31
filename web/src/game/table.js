// The table executable gets one request on stdin and returns one JSON line.
// Each request has fresh memory and no access to the host clock.
export function runTable(module, request) {
  const input = new TextEncoder().encode(JSON.stringify(request));
  const output = runWasi(module, input);
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(output));
}

// Both command-line readers use the same bounded, memory-only WASI streams.
export function runWasi(module, input) {
  if (input.length > 2097152) throw Error('Game exceeds the engine input limit.');
  const chunks = [];
  let offset = 0,
    size = 0;
  const memory = () => new DataView(instance.exports.memory.buffer);
  const exited = Symbol();
  function transfer(iov, count, written, copy) {
    const view = memory();
    let total = 0;
    for (let i = 0; i < count; i++, iov += 8) {
      const ptr = view.getUint32(iov, true);
      const length = view.getUint32(iov + 4, true);
      const used = copy(new Uint8Array(view.buffer, ptr, length));
      total += used;
      if (used < length) break;
    }
    view.setUint32(written, total, true);
    return 0;
  }
  const instance = new WebAssembly.Instance(module, {
    wasi_snapshot_preview1: {
      environ_sizes_get(count, bytes) {
        memory().setUint32(count, 0, true);
        memory().setUint32(bytes, 0, true);
        return 0;
      },
      environ_get: () => 0,
      // Rust 1.101 links this WASI import even for a deterministic engine.
      clock_time_get: () => 52, // WASI ENOSYS
      fd_read(fd, iov, count, read) {
        if (fd !== 0) throw Error('Unexpected game input.');
        return transfer(iov, count, read, (buffer) => {
          const part = input.subarray(offset, offset + buffer.length);
          buffer.set(part);
          offset += part.length;
          return part.length;
        });
      },
      fd_write(fd, iov, count, written) {
        if (fd !== 1) throw Error('Game engine failed.');
        return transfer(iov, count, written, (buffer) => {
          size += buffer.length;
          if (size > 8 * 1024 * 1024) throw Error('Game reply exceeds the output limit.');
          chunks.push(buffer.slice());
          return buffer.length;
        });
      },
      proc_exit(status) {
        if (status !== 0) throw Error('Game engine exited early.');
        throw exited;
      },
    },
  });
  try {
    instance.exports._start();
  } catch (error) {
    if (error !== exited) throw error;
  }
  const output = new Uint8Array(size);
  let position = 0;
  for (const chunk of chunks) {
    output.set(chunk, position);
    position += chunk.length;
  }
  return output;
}
