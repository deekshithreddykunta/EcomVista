import { parse } from "csv-parse/sync";
import ExcelJS from "exceljs";
import path from "path";

const normalizeHeader = (header) =>
  String(header ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

const COLUMN_ALIASES = {
  PRODUCTS: {
    sku: ["product_sku", "product_id", "item_code", "item_sku", "product_code", "stock_code"],
    name: ["product_name", "item_name"],
    category: ["product_category", "item_category"],
    selling_price: ["sale_price", "sell_price", "unit_price", "retail_price", "price"],
    cost_price: ["purchase_cost", "purchase_price", "buying_price", "unit_cost"],
    stock_quantity: ["quantity_in_stock", "current_stock", "stock", "on_hand", "opening_stock", "available_quantity"],
    reorder_level: ["reorder_point", "minimum_stock", "min_stock", "minimum_quantity"]
  },

  SALES: {
    order_number: ["invoice_number", "invoice_no", "invoice_id", "order_id", "transaction_id", "receipt_number"],
    order_date: ["date", "invoice_date", "sale_date", "transaction_date"],
    product_sku: ["sku", "product_id", "item_code", "item_sku", "product_code"],
    quantity: ["qty", "units_sold", "quantity_sold", "units"],
    unit_price: ["selling_price", "sale_price", "sell_price", "price"],
    unit_cost: ["cost_price", "purchase_cost", "purchase_price"],
    discount: ["discount_amount", "order_discount"]
  },

  INVENTORY: {
    product_sku: ["sku", "product_id", "item_code", "item_sku", "product_code"],
    movement_type: ["transaction_type", "stock_movement", "movement", "adjustment_type"],
    quantity: ["qty", "units", "change_quantity", "stock_change"],
    movement_date: ["date", "transaction_date", "stock_date"],
    note: ["remarks", "comments", "reason", "notes", "description"]
  }
};

const canonicalizeHeaders = (headers, datasetType) => {
  const aliases = COLUMN_ALIASES[String(datasetType ?? "").toUpperCase()];

  const aliasMap = new Map();

  if (aliases) {
    for (const [canonical, alternatives] of Object.entries(aliases)) {
      aliasMap.set(normalizeHeader(canonical), canonical);

      for (const alternative of alternatives) {
        aliasMap.set(normalizeHeader(alternative), canonical);
      }
    }
  }

  const normalizedHeaders = headers.map((header) => {
    const normalized = normalizeHeader(header);
    return aliasMap.get(normalized) ?? normalized;
  });

  if (!normalizedHeaders.length) {
    throw new Error("The uploaded file does not contain column headers.");
  }

  if (normalizedHeaders.some((header) => !header)) {
    throw new Error("The file contains an empty column header.");
  }

  if (new Set(normalizedHeaders).size !== normalizedHeaders.length) {
    throw new Error(
      "Two or more columns match the same field. Please remove the duplicate or ambiguous columns."
    );
  }

  return normalizedHeaders;
};

const normalizeValue = (value) => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value;

  if (typeof value === "object") {
    if (value.text !== undefined) return String(value.text).trim();
    if (value.result !== undefined) return value.result;

    if (Array.isArray(value.richText)) {
      return value.richText
        .map((item) => item.text || "")
        .join("")
        .trim();
    }

    return String(value);
  }

  return typeof value === "string" ? value.trim() : value;
};

const parseCsv = (buffer, datasetType) => {
  let records;

  try {
    records = parse(buffer, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: false,
      trim: true
    });
  } catch (error) {
    throw new Error(`Invalid CSV file: ${error.message}`);
  }

  if (!records.length) {
    throw new Error("The CSV file is empty.");
  }

  const headers = canonicalizeHeaders(records[0], datasetType);

  const rows = records.slice(1).map((record, index) => {
    const data = {};

    headers.forEach((header, columnIndex) => {
      data[header] = normalizeValue(record[columnIndex]);
    });

    return {
      rowNumber: index + 2,
      data
    };
  });

  return { headers, rows };
};

const parseExcel = async (buffer, datasetType) => {
  const workbook = new ExcelJS.Workbook();

  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new Error("Invalid or corrupted Excel file.");
  }

  const worksheet = workbook.worksheets[0];

  if (!worksheet) {
    throw new Error("The Excel file does not contain a worksheet.");
  }

  if (worksheet.rowCount === 0) {
    throw new Error("The Excel worksheet is empty.");
  }

  const headerRow = worksheet.getRow(1);
  const rawHeaders = [];

  headerRow.eachCell(
    { includeEmpty: true },
    (cell, columnNumber) => {
      rawHeaders[columnNumber - 1] = normalizeValue(cell.value);
    }
  );

  const headers = canonicalizeHeaders(
    rawHeaders.map((header) => header ?? ""),
    datasetType
  );

  const rows = [];

  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const excelRow = worksheet.getRow(rowNumber);
    const data = {};

    headers.forEach((header, index) => {
      data[header] = normalizeValue(
        excelRow.getCell(index + 1).value
      );
    });

    const hasData = Object.values(data).some(
      (value) => value !== null && value !== ""
    );

    if (hasData) {
      rows.push({ rowNumber, data });
    }
  }

  return { headers, rows };
};

export const parseDatasetFile = async (file) => {
  if (!file || !file.buffer || !file.originalname) {
    throw new Error("A valid uploaded file is required.");
  }

  const datasetType = String(file.datasetType ?? "").toUpperCase();

  if (!COLUMN_ALIASES[datasetType]) {
    throw new Error("A valid dataset type is required for column matching.");
  }

  const extension = path.extname(file.originalname).toLowerCase();

  if (extension === ".csv") {
    return parseCsv(file.buffer, datasetType);
  }

  if (extension === ".xlsx") {
    return parseExcel(file.buffer, datasetType);
  }

  throw new Error("Only CSV and XLSX files are supported.");
};