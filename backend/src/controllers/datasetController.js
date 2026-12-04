
import prisma from "../config/prisma.js";
import { parseDatasetFile } from "../utils/datasetParser.js";
import { validateDataset } from "../utils/datasetValidator.js";
import {
  saveDatasetFile,
  deleteDatasetFile
} from "../utils/datasetStorage.js";

// Upload and validate a dataset.
export const uploadAndValidateDataset = async (req, res) => {
  let dataset;
  let storagePath;

  try {
    const businessId = req.businessId;
    const file = req.file;

    const datasetType = String(
      req.body.datasetType || ""
    ).trim().toUpperCase();

    const supportedTypes = [
      "PRODUCTS",
      "SALES",
      "INVENTORY"
    ];

    if (!supportedTypes.includes(datasetType)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid datasetType. Use PRODUCTS, SALES, or INVENTORY."
      });
    }

    if (!file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a CSV or XLSX file."
      });
    }

    const extension = file.originalname
      .split(".")
      .pop()
      .toLowerCase();

    // Create the dataset record first.
    dataset = await prisma.dataset.create({
      data: {
        businessId,
        datasetType,
        fileName: `dataset-${Date.now()}.${extension}`,
        originalName: file.originalname,
        fileType: extension,
        status: "PROCESSING",
        importStatus: "PENDING"
      }
    });

    // Save the original file privately.
    storagePath = await saveDatasetFile({
      businessId,
      datasetId: dataset.id,
      extension,
      buffer: file.buffer
    });

    // Record the relative storage path.
    await prisma.dataset.update({
      where: {
        id: dataset.id
      },
      data: {
        storagePath
      }
    });

    let parsedData;
    let validationResult;

    try {
      parsedData = await parseDatasetFile({ ...file, datasetType });

      let existingProductSkus;

      if (
        datasetType === "SALES" ||
        datasetType === "INVENTORY"
      ) {
        const products = await prisma.product.findMany({
          where: {
            businessId,
            isActive: true
          },
          select: {
            sku: true
          }
        });

        existingProductSkus = products.map(
          (product) => product.sku
        );
      }

      validationResult = validateDataset({
        datasetType,
        headers: parsedData.headers,
        rows: parsedData.rows,
        existingProductSkus
      });
    } catch (processingError) {
      throw processingError;
    }

    const updatedDataset = await prisma.$transaction(
      async (tx) => {
        if (validationResult.issues.length > 0) {
          await tx.datasetValidationIssue.createMany({
            data: validationResult.issues.map((issue) => ({
              datasetId: dataset.id,
              rowNumber: issue.rowNumber,
              column: issue.column,
              message: issue.message
            }))
          });
        }

        return tx.dataset.update({
          where: {
            id: dataset.id
          },
          data: {
            status: "COMPLETED",
            totalRows: validationResult.totalRows,
            validRows: validationResult.validRows,
            invalidRows: validationResult.invalidRows,
            errorMessage: null
          },
          include: {
            validationIssues: {
              orderBy: [
                {
                  rowNumber: {
                    sort: "asc",
                    nulls: "first"
                  }
                },
                {
                  column: "asc"
                }
              ]
            }
          }
        });
      }
    );
    const publicDataset = { ...updatedDataset };
    delete publicDataset.storagePath;
    return res.status(201).json({
      success: true,
      message: "Dataset uploaded and validated successfully.",
      dataset: publicDataset,
      validation: {
        datasetType: validationResult.datasetType,
        totalRows: validationResult.totalRows,
        validRows: validationResult.validRows,
        invalidRows: validationResult.invalidRows,
        issueCount: validationResult.issues.length,
        issues: validationResult.issues
      }
    });
  } catch (error) {
    console.error("Dataset upload error:", error);

    if (storagePath) {
      try {
        await deleteDatasetFile(storagePath);
      } catch (cleanupError) {
        console.error(
          "Unable to delete failed dataset file:",
          cleanupError
        );
      }
    }

    if (dataset?.id) {
      try {
        await prisma.dataset.update({
          where: {
            id: dataset.id
          },
          data: {
            status: "FAILED",
            storagePath: null,
            errorMessage:
              "Dataset upload or validation failed."
          }
        });
      } catch (updateError) {
        console.error(
          "Unable to update failed dataset:",
          updateError
        );
      }
    }

    if (
      error.code === "P2002" ||
      error.code === "P2025"
    ) {
      return res.status(500).json({
        success: false,
        message: "Unable to save the dataset."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to upload and process the dataset.",
      error: error.message
    });
  }
};


// Get dataset upload history for the current business.
export const getDatasetHistory = async (req, res) => {
  try {
    const businessId = req.businessId;

    const page = Number.parseInt(req.query.page, 10) || 1;
    const limit = Number.parseInt(req.query.limit, 10) || 10;

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Page must be positive and limit must be between 1 and 100."
      });
    }

    const where = {
      businessId
    };

    if (req.query.datasetType) {
      const datasetType = String(
        req.query.datasetType
      ).trim().toUpperCase();

      if (
        !["PRODUCTS", "SALES", "INVENTORY"].includes(datasetType)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid datasetType filter."
        });
      }

      where.datasetType = datasetType;
    }

    if (req.query.status) {
      const status = String(
        req.query.status
      ).trim().toUpperCase();

      if (
        !["UPLOADED", "PROCESSING", "COMPLETED", "FAILED"].includes(status)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid status filter."
        });
      }

      where.status = status;
    }

    const skip = (page - 1) * limit;

    const [total, datasets] = await prisma.$transaction([
      prisma.dataset.count({
        where
      }),
      prisma.dataset.findMany({
        where,
        select: {
          id: true,
          datasetType: true,
          originalName: true,
          fileType: true,
          status: true,
          totalRows: true,
          validRows: true,
          invalidRows: true,
          errorMessage: true,
          uploadedAt: true,
          importStatus: true,
          importedRows: true,
          skippedRows: true,
          failedRows: true,
          importedAt: true,
          _count: {
            select: {
              validationIssues: true
            }
          }
        },
        orderBy: {
          uploadedAt: "desc"
        },
        skip,
        take: limit
      })
    ]);

    return res.status(200).json({
      success: true,
      message: "Dataset history retrieved successfully.",
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      },
      datasets
    });
  } catch (error) {
    console.error("Dataset history error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve dataset history."
    });
  }
};


// Get one dataset and its validation issues.
export const getDatasetById = async (req, res) => {
  try {
    const businessId = req.businessId;
    const { datasetId } = req.params;

    const dataset = await prisma.dataset.findFirst({
      where: {
        id: datasetId,
        businessId
      },
      select: {
        id: true,
        businessId: true,
        datasetType: true,
        originalName: true,
        fileType: true,
        status: true,
        totalRows: true,
        validRows: true,
        invalidRows: true,
        errorMessage: true,
        uploadedAt: true,
        importStatus: true,
        importedRows: true,
        skippedRows: true,
        failedRows: true,
        importedAt: true,
        validationIssues: {
          orderBy: [
            {
              rowNumber: {
                sort: "asc",
                nulls: "first"
              }
            },
            {
              column: "asc"
            }
          ]
        }
      }
    });

    if (!dataset) {
      return res.status(404).json({
        success: false,
        message: "Dataset not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Dataset details retrieved successfully.",
      dataset
    });
  } catch (error) {
    console.error("Dataset detail error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve dataset details."
    });
  }
};
