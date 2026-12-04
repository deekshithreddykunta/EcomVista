
import prisma from "../config/prisma.js";

const ALLOWED_TYPES = ["PRICING", "DISCOUNT"];

const isPlainObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value);

const MAX_JSON_SIZE = 50000;

export const saveSimulationScenario = async (req, res) => {
  try {
    const {
      name,
      simulationType,
      productId,
      productName,
      productSku,
      inputs,
      result
    } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Scenario name is required and must not exceed 100 characters."
      });
    }

    if (!ALLOWED_TYPES.includes(simulationType)) {
      return res.status(400).json({
        success: false,
        message: "Simulation type must be PRICING or DISCOUNT."
      });
    }

    if (
      typeof productName !== "string" ||
      !productName.trim() ||
      productName.trim().length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid product name is required."
      });
    }

    if (
      productSku !== undefined &&
      productSku !== null &&
      (typeof productSku !== "string" || productSku.length > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid product SKU."
      });
    }

    if (productId !== undefined && productId !== null) {
      if (typeof productId !== "string" || !productId.trim()) {
        return res.status(400).json({
          success: false,
          message: "Invalid product ID."
        });
      }

      const product = await prisma.product.findFirst({
        where: {
          id: productId,
          businessId: req.businessId
        },
        select: {
          id: true
        }
      });

      if (!product) {
        return res.status(404).json({
          success: false,
          message: "Product not found in this business."
        });
      }
    }

    if (!isPlainObject(inputs) || !isPlainObject(result)) {
      return res.status(400).json({
        success: false,
        message: "Valid simulation inputs and results are required."
      });
    }

    const jsonSize = Buffer.byteLength(
      JSON.stringify({ inputs, result }),
      "utf8"
    );

    if (jsonSize > MAX_JSON_SIZE) {
      return res.status(400).json({
        success: false,
        message: "Simulation data is too large to save."
      });
    }

    const scenario = await prisma.simulationScenario.create({
      data: {
        businessId: req.businessId,
        productId: productId || null,
        name: name.trim(),
        simulationType,
        productName: productName.trim(),
        productSku: productSku || null,
        inputs,
        result
      }
    });

    return res.status(201).json({
      success: true,
      message: "Simulation scenario saved successfully.",
      scenario
    });
  } catch (error) {
    console.error("Save simulation scenario error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save simulation scenario."
    });
  }
};

export const getSimulationScenarios = async (req, res) => {
  try {
    const { simulationType } = req.query;

    if (
      simulationType &&
      !ALLOWED_TYPES.includes(simulationType)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid simulation type filter."
      });
    }

    const scenarios = await prisma.simulationScenario.findMany({
      where: {
        businessId: req.businessId,
        ...(simulationType ? { simulationType } : {})
      },
      orderBy: {
        createdAt: "desc"
      },
      take: 100
    });

    return res.status(200).json({
      success: true,
      count: scenarios.length,
      scenarios
    });
  } catch (error) {
    console.error("Get simulation scenarios error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve saved simulation scenarios."
    });
  }
};

export const deleteSimulationScenario = async (req, res) => {
  try {
    const { scenarioId } = req.params;

    if (!scenarioId || typeof scenarioId !== "string") {
      return res.status(400).json({
        success: false,
        message: "A valid scenario ID is required."
      });
    }

    const deletion = await prisma.simulationScenario.deleteMany({
      where: {
        id: scenarioId,
        businessId: req.businessId
      }
    });

    if (deletion.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Saved scenario not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Simulation scenario deleted successfully."
    });
  } catch (error) {
    console.error("Delete simulation scenario error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete simulation scenario."
    });
  }
};
