// Compare the files used by the checks with the immutable commit blobs, not Git's stat cache.
import { createHash } from "node:crypto";
import {
  type BigIntStats,
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  readlinkSync,
  realpathSync,
} from "node:fs";
import { dirname, join } from "node:path";

const TREE_ENTRY = /^(100644|100755|120000) blob ([0-9a-f]{40}|[0-9a-f]{64})\t([\s\S]+)$/u;
const SHA1_LENGTH = 40;
const PATH_GROUP = 3;
const USER_EXECUTABLE = 0o100n;
const NO_MODE_BITS = 0n;

interface TrackedBlob {
  readonly mode: string;
  readonly objectId: string;
  readonly path: string;
}

const parseBlob = (entry: string): TrackedBlob => {
  const match = TREE_ENTRY.exec(entry);
  if (match?.[1] === undefined || match[2] === undefined || match[PATH_GROUP] === undefined) {
    throw new Error("unsupported tracked tree entry; use a complete ordinary checkout");
  }
  return { mode: match[1], objectId: match[2], path: match[PATH_GROUP] };
};

const blobId = (bytes: Buffer, objectId: string): string =>
  createHash(objectId.length === SHA1_LENGTH ? "sha1" : "sha256")
    .update(`blob ${String(bytes.length)}\0`)
    .update(bytes)
    .digest("hex");

const sameSnapshot = (first: BigIntStats, second: BigIntStats): boolean =>
  first.dev === second.dev &&
  first.ino === second.ino &&
  first.mode === second.mode &&
  first.size === second.size &&
  first.mtimeNs === second.mtimeNs &&
  first.ctimeNs === second.ctimeNs;

interface RegularFile {
  readonly bytes: Buffer;
  readonly executable: boolean;
}

const namedSnapshotMatches = (path: string, snapshot: BigIntStats): boolean =>
  sameSnapshot(snapshot, lstatSync(path, { bigint: true })) &&
  realpathSync(dirname(path)) === dirname(path);

const changedFile = (): Error => new Error("file changed while being read");

function readRegularDescriptor(fd: number, path: string): RegularFile | undefined {
  const before = fstatSync(fd, { bigint: true });
  if (!before.isFile()) return undefined;
  if (!namedSnapshotMatches(path, before)) throw changedFile();
  const bytes = readFileSync(fd);
  const after = fstatSync(fd, { bigint: true });
  if (!sameSnapshot(before, after) || !namedSnapshotMatches(path, after)) throw changedFile();
  return { bytes, executable: (before.mode & USER_EXECUTABLE) !== NO_MODE_BITS };
}

function openCandidate(path: string): number | undefined {
  try {
    if (realpathSync(dirname(path)) !== dirname(path)) return undefined;
    return openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      ["ENOENT", "ENOTDIR", "ELOOP"].includes(String(error.code))
    )
      return undefined;
    throw error;
  }
}

/** Read a regular file through one descriptor and reject a changed pathname or snapshot. */
export function readStableRegularFile(path: string): RegularFile | undefined {
  const fd = openCandidate(path);
  if (fd === undefined) return undefined;
  try {
    return readRegularDescriptor(fd, path);
  } finally {
    closeSync(fd);
  }
}

const readLinkBlob = (path: string): Buffer | undefined => {
  const before = lstatSync(path, { bigint: true });
  // readlink itself never follows the final symbolic link.
  const bytes = readlinkSync(path, { encoding: "buffer" });
  return before.isSymbolicLink() && namedSnapshotMatches(path, before) ? bytes : undefined;
};

const readBlob = (path: string, mode: string): Buffer | undefined => {
  if (mode === "120000") return readLinkBlob(path);
  const file = readStableRegularFile(path);
  return file?.executable === (mode === "100755") ? file.bytes : undefined;
};

const blobMatches = (root: string, blob: TrackedBlob): boolean => {
  const path = join(root, blob.path);
  try {
    // Never follow a substituted parent directory when reading tracked content.
    if (realpathSync(dirname(path)) !== dirname(path)) return false;
    const bytes = readBlob(path, blob.mode);
    return bytes !== undefined && blobId(bytes, blob.objectId) === blob.objectId;
  } catch {
    return false;
  }
};

/** Missing, unreadable, type-changed or content-changed blobs are all differences. */
export const compareTrackedContents = (
  root: string,
  entries: readonly string[],
): readonly string[] => {
  const canonical = realpathSync(root);
  return entries
    .map(parseBlob)
    .filter((blob) => !blobMatches(canonical, blob))
    .map((blob) => blob.path);
};
