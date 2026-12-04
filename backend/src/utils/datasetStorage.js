
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

// Resolve storage relative to the backend project,
// not the terminal's current working directory.
const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

const STORAGE_ROOT = path.resolve(
  currentDirectory,
  "../../storage/datasets"
);

const ALLOWED_EXTENSIONS = ["csv", "xlsx"];

const getSafeStoragePath = (storagePath) => {
  if (
    typeof storagePath !== "string" ||
    !storagePath.trim() ||
    path.isAbsolute(storagePath)
  ) {
    throw new Error("Invalid dataset storage path.");
  }

  const resolvedPath = path.resolve(STORAGE_ROOT, storagePath);
  const relativePath = path.relative(STORAGE_ROOT, resolvedPath);

  if (
    !relativePath ||
    relativePath.startsWith("..") ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error("Dataset storage path is outside the storage directory.");
  }

  return resolvedPath;
};

// Save an uploaded dataset file privately.
export const saveDatasetFile = async ({
  businessId,
  datasetId,
  extension,
  buffer
}) => {
  if (!businessId || !datasetId || !Buffer.isBuffer(buffer)) {
    throw new Error("Invalid dataset storage input.");
  }

  const normalizedExtension = String(extension)
    .replace(/^\./, "")
    .toLowerCase();

  if (!ALLOWED_EXTENSIONS.includes(normalizedExtension)) {
    throw new Error("Unsupported dataset file extension.");
  }

  const relativeStoragePath = path.join(
    businessId,
    `${datasetId}.${normalizedExtension}`
  );

  const absolutePath = getSafeStoragePath(relativeStoragePath);

  await fs.mkdir(path.dirname(absolutePath), {
    recursive: true
  });

  await fs.writeFile(absolutePath, buffer, {
    flag: "wx",
    mode: 0o600
  });

  return relativeStoragePath;
};

// Read a previously stored dataset file.
export const readDatasetFile = async (storagePath) => {
  const absolutePath = getSafeStoragePath(storagePath);
  return fs.readFile(absolutePath);
};

// Delete a stored dataset file.
export const deleteDatasetFile = async (storagePath) => {
  if (!storagePath) {
    return;
  }

  const absolutePath = getSafeStoragePath(storagePath);

  await fs.rm(absolutePath, {
    force: true
  });
};
