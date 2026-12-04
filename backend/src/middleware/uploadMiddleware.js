
import multer from "multer";
import path from "path";

// Maximum upload size: 10 MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Only allow CSV and XLSX files
const ALLOWED_EXTENSIONS = [".csv", ".xlsx"];

const ALLOWED_MIME_TYPES = [
  "text/csv",
  "application/csv",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/octet-stream"
];

// Store uploaded files temporarily in memory.
// Files will be processed by the dataset controller.
const storage = multer.memoryStorage();

const fileFilter = (req, file, callback) => {
  const extension = path.extname(file.originalname).toLowerCase();

  const isAllowedExtension =
    ALLOWED_EXTENSIONS.includes(extension);

  const isAllowedMimeType =
    ALLOWED_MIME_TYPES.includes(file.mimetype);

  if (!isAllowedExtension || !isAllowedMimeType) {
    return callback(
      new Error("Only CSV and XLSX files are allowed.")
    );
  }

  callback(null, true);
};

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1
  },
  fileFilter
});

// Middleware for a single dataset file.
export const uploadDataset = (req, res, next) => {
  upload.single("file")(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          success: false,
          message: "File size must not exceed 10 MB."
        });
      }

      if (error.code === "LIMIT_FILE_COUNT") {
        return res.status(400).json({
          success: false,
          message: "Only one file can be uploaded at a time."
        });
      }

      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a CSV or XLSX file."
      });
    }

    next();
  });
};
