
const DATASET_RULES = {
  PRODUCTS: {
    requiredHeaders: [
      "sku",
      "name",
      "category",
      "selling_price",
      "cost_price",
      "stock_quantity",
      "reorder_level"
    ]
  },

  SALES: {
    requiredHeaders: [
      "order_number",
      "order_date",
      "product_sku",
      "quantity",
      "unit_price"
    ]
  },

  INVENTORY: {
    requiredHeaders: [
      "product_sku",
      "movement_type",
      "quantity",
      "movement_date"
    ]
  }
};

const normalize = (value) => {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value).trim();
};

const normalizeKey = (value) => normalize(value).toLowerCase();

const isEmpty = (value) => normalize(value) === "";

const isValidNumber = (value) => {
  if (typeof value === "string" && value.trim() === "") {
    return false;
  }

  return Number.isFinite(Number(value));
};

const isValidInteger = (value) => {
  return isValidNumber(value) &&
    Number.isInteger(Number(value));
};

const isValidDate = (value) => {
  if (value instanceof Date) {
    return !Number.isNaN(value.getTime());
  }

  if (typeof value !== "string") {
    return false;
  }

  const dateString = value.trim();

  // Accept ISO date or ISO datetime formats.
  const isoPattern =
    /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

  if (!isoPattern.test(dateString)) {
    return false;
  }

  const parsed = new Date(dateString);

  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  // Prevent JavaScript from silently normalizing invalid dates.
  const datePart = dateString.slice(0, 10);
  const [year, month, day] = datePart.split("-").map(Number);

  const check = new Date(Date.UTC(year, month - 1, day));

  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
};

const addIssue = (issues, rowNumber, column, message) => {
  issues.push({
    rowNumber,
    column,
    message
  });
};

const validateRequiredValues = (
  row,
  rowNumber,
  requiredFields,
  issues
) => {
  requiredFields.forEach((field) => {
    if (isEmpty(row[field])) {
      addIssue(
        issues,
        rowNumber,
        field,
        `${field} is required.`
      );
    }
  });
};

const validateProductRow = (row, rowNumber, issues) => {
  validateRequiredValues(
    row,
    rowNumber,
    DATASET_RULES.PRODUCTS.requiredHeaders,
    issues
  );

  if (!isEmpty(row.selling_price)) {
    if (!isValidNumber(row.selling_price)) {
      addIssue(
        issues,
        rowNumber,
        "selling_price",
        "Selling price must be a valid number."
      );
    } else if (Number(row.selling_price) <= 0) {
      addIssue(
        issues,
        rowNumber,
        "selling_price",
        "Selling price must be greater than zero."
      );
    }
  }

  if (!isEmpty(row.cost_price)) {
    if (!isValidNumber(row.cost_price)) {
      addIssue(
        issues,
        rowNumber,
        "cost_price",
        "Cost price must be a valid number."
      );
    } else if (Number(row.cost_price) < 0) {
      addIssue(
        issues,
        rowNumber,
        "cost_price",
        "Cost price cannot be negative."
      );
    }
  }

  ["stock_quantity", "reorder_level"].forEach((field) => {
    if (isEmpty(row[field])) return;

    if (!isValidInteger(row[field])) {
      addIssue(
        issues,
        rowNumber,
        field,
        `${field} must be a whole number.`
      );
    } else if (Number(row[field]) < 0) {
      addIssue(
        issues,
        rowNumber,
        field,
        `${field} cannot be negative.`
      );
    }
  });
};

const validateSalesRow = (row, rowNumber, issues) => {
  validateRequiredValues(
    row,
    rowNumber,
    DATASET_RULES.SALES.requiredHeaders,
    issues
  );

  if (!isEmpty(row.order_date) && !isValidDate(row.order_date)) {
    addIssue(
      issues,
      rowNumber,
      "order_date",
      "Order date must use a valid ISO date format (YYYY-MM-DD)."
    );
  }

  if (!isEmpty(row.quantity)) {
    if (!isValidInteger(row.quantity)) {
      addIssue(
        issues,
        rowNumber,
        "quantity",
        "Sales quantity must be a whole number."
      );
    } else if (Number(row.quantity) <= 0) {
      addIssue(
        issues,
        rowNumber,
        "quantity",
        "Sales quantity must be greater than zero."
      );
    }
  }

    // Optional historical product cost per unit.
  if (!isEmpty(row.unit_cost)) {
    if (!isValidNumber(row.unit_cost)) {
      addIssue(
        issues,
        rowNumber,
        "unit_cost",
        "Unit cost must be a valid number."
      );
    } else if (Number(row.unit_cost) < 0) {
      addIssue(
        issues,
        rowNumber,
        "unit_cost",
        "Unit cost cannot be negative."
      );
    }
  }

  if (!isEmpty(row.discount)) {
    if (!isValidNumber(row.discount)) {
      addIssue(
        issues,
        rowNumber,
        "discount",
        "Discount must be a valid number."
      );
    } else if (Number(row.discount) < 0) {
      addIssue(
        issues,
        rowNumber,
        "discount",
        "Discount cannot be negative."
      );
    }
  }
};


const validateInventoryRow = (row, rowNumber, issues) => {
  validateRequiredValues(
    row,
    rowNumber,
    DATASET_RULES.INVENTORY.requiredHeaders,
    issues
  );

  const allowedMovementTypes = [
    "STOCK_IN",
    "STOCK_OUT",
    "ADJUSTMENT",
    "RETURN"
  ];

  const movementType = normalize(row.movement_type).toUpperCase();

  if (!isEmpty(row.movement_type) &&
      !allowedMovementTypes.includes(movementType)) {
    addIssue(
      issues,
      rowNumber,
      "movement_type",
      `Invalid movement type. Allowed values: ${allowedMovementTypes.join(", ")}.`
    );
  }

  if (!isEmpty(row.movement_date) && !isValidDate(row.movement_date)) {
    addIssue(
      issues,
      rowNumber,
      "movement_date",
      "Movement date must be a valid date."
    );
  }

  if (!isEmpty(row.quantity)) {
    if (!isValidInteger(row.quantity)) {
      addIssue(
        issues,
        rowNumber,
        "quantity",
        "Inventory quantity must be a whole number."
      );
    } else {
      const quantity = Number(row.quantity);

      if (Math.abs(quantity) > 2147483647) {
        addIssue(
          issues,
          rowNumber,
          "quantity",
          "Inventory quantity exceeds the supported integer limit."
        );
      } else if (movementType === "ADJUSTMENT" && quantity === 0) {
        addIssue(
          issues,
          rowNumber,
          "quantity",
          "Adjustment quantity cannot be zero."
        );
      } else if (
        ["STOCK_IN", "STOCK_OUT", "RETURN"].includes(movementType) &&
        quantity <= 0
      ) {
        addIssue(
          issues,
          rowNumber,
          "quantity",
          "Stock IN, Stock OUT, and RETURN quantities must be greater than zero."
        );
      }
    }
  }

  if (
    row.note !== undefined &&
    row.note !== null &&
    String(row.note).length > 500
  ) {
    addIssue(
      issues,
      rowNumber,
      "note",
      "Movement note cannot exceed 500 characters."
    );
  }
};


const getDuplicateKey = (datasetType, row) => {
  if (datasetType === "PRODUCTS") {
    return normalizeKey(row.sku);
  }

  if (datasetType === "SALES") {
    return [
      normalizeKey(row.order_number),
      normalizeKey(row.product_sku)
    ].join("|");
  }

  // Inventory: identify exact duplicate records.
  return JSON.stringify(
    Object.keys(row)
      .sort()
      .map((key) => [key, normalizeKey(row[key])])
  );
};

export const validateDataset = ({
  datasetType,
  headers,
  rows,
  existingProductSkus
}) => {
  const type = normalize(datasetType).toUpperCase();

  const rules = DATASET_RULES[type];

  if (!rules) {
    throw new Error(
      "Unsupported dataset type. Use PRODUCTS, SALES, or INVENTORY."
    );
  }

  if (!Array.isArray(headers) || !Array.isArray(rows)) {
    throw new Error("Dataset headers and rows must be arrays.");
  }

  const normalizedHeaders = headers.map(normalizeKey);

  const missingHeaders = rules.requiredHeaders.filter(
    (header) => !normalizedHeaders.includes(header)
  );

  if (missingHeaders.length > 0) {
    return {
      datasetType: type,
      totalRows: rows.length,
      validRows: 0,
      invalidRows: rows.length,
      issues: missingHeaders.map((header) => ({
        rowNumber: null,
        column: header,
        message: `Required column '${header}' is missing from the file.`
      }))
    };
  }

  const issues = [];
  const seenRecords = new Map();

  const knownProductSkus =
    existingProductSkus === undefined
      ? null
      : new Set(
          [...existingProductSkus].map(normalizeKey)
        );

  rows.forEach(({ rowNumber, data }) => {
    const rowIssues = [];

    if (type === "PRODUCTS") {
      validateProductRow(data, rowNumber, rowIssues);
    }

    if (type === "SALES") {
      validateSalesRow(data, rowNumber, rowIssues);
    }

    if (type === "INVENTORY") {
      validateInventoryRow(data, rowNumber, rowIssues);
    }

    // Detect duplicate records.
    const duplicateKey = getDuplicateKey(type, data);

    if (
      duplicateKey &&
      duplicateKey !== "[]" &&
      seenRecords.has(duplicateKey)
    ) {
      addIssue(
        rowIssues,
        rowNumber,
        type === "PRODUCTS"
          ? "sku"
          : type === "SALES"
            ? "order_number"
            : "record",
        `Duplicate record detected. It matches row ${seenRecords.get(duplicateKey)}.`
      );
    } else if (duplicateKey && duplicateKey !== "[]") {
      seenRecords.set(duplicateKey, rowNumber);
    }

    // Check product references when the caller supplies known SKUs.
    if (
      type !== "PRODUCTS" &&
      knownProductSkus !== null &&
      !isEmpty(data.product_sku) &&
      !knownProductSkus.has(normalizeKey(data.product_sku))
    ) {
      addIssue(
        rowIssues,
        rowNumber,
        "product_sku",
        `Product SKU '${normalize(data.product_sku)}' does not exist in this business.`
      );
    }

    issues.push(...rowIssues);
  });

  const invalidRowNumbers = new Set(
    issues
      .filter((issue) => issue.rowNumber !== null)
      .map((issue) => issue.rowNumber)
  );

  const invalidRows = invalidRowNumbers.size;

  return {
    datasetType: type,
    totalRows: rows.length,
    validRows: rows.length - invalidRows,
    invalidRows,
    issues
  };
};
