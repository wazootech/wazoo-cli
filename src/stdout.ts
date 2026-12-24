const CHUNK_BYTES = 16 * 1024 * 1024;

/**
 * writeStdout writes to standard output and throws when a write fails, for
 * example on a full disk, which console.log ignores. A reader that stops early,
 * such as `head`, is not a failure.
 */
export async function writeStdout(data: Buffer): Promise<void> {
  const { stdout } = process;
  try {
    await new Promise<void>((resolve, reject) => {
      stdout.on("error", reject);
      const writeFrom = (start: number) => {
        if (start >= data.length) return resolve();
        const end = start + CHUNK_BYTES;
        stdout.write(data.subarray(start, end), (err) =>
          err ? reject(err) : writeFrom(end),
        );
      };
      writeFrom(0);
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EPIPE") throw err;
  }
}
