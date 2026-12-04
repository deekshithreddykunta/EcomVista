import prisma from "../config/prisma.js";

// Check whether the user can manage customers.
const canManageCustomers = (req) => {
  const roles = req.membership?.roles || [];
  return roles.includes("OWNER") || roles.includes("SALES_MANAGER");
};

// Orders that count as valid purchases.
const validPurchaseStatuses = {
  notIn: ["CANCELLED", "RETURNED"]
};

// Validate and normalize customer input.
const validateCustomerInput = (body, isUpdate = false) => {
  const data = {};

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "A valid request body is required." };
  }

  const allowedFields = ["name", "email", "phone"];
  const suppliedFields = Object.keys(body);

  if (isUpdate && suppliedFields.length === 0) {
    return { error: "Provide at least one customer field to update." };
  }

  const unknownFields = suppliedFields.filter(
    (field) => !allowedFields.includes(field)
  );

  if (unknownFields.length > 0) {
    return {
      error: `Unsupported customer field: ${unknownFields[0]}.`
    };
  }

  if (!isUpdate || Object.prototype.hasOwnProperty.call(body, "name")) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return { error: "Customer name is required and must be valid text." };
    }

    data.name = body.name.trim();
  }

  if (Object.prototype.hasOwnProperty.call(body, "email")) {
    if (body.email !== null && typeof body.email !== "string") {
      return { error: "Customer email must be text or null." };
    }

    const email = body.email?.trim().toLowerCase() || null;

    if (
      email &&
      (email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    ) {
      return { error: "Please provide a valid email address." };
    }

    data.email = email;
  }

  if (Object.prototype.hasOwnProperty.call(body, "phone")) {
    if (body.phone !== null && typeof body.phone !== "string") {
      return { error: "Customer phone must be text or null." };
    }

    const phone = body.phone?.trim() || null;

    if (phone && phone.length > 30) {
      return { error: "Customer phone cannot exceed 30 characters." };
    }

    data.phone = phone;
  }

  return { data };
};

// CREATE CUSTOMER
export const createCustomer = async (req, res) => {
  try {
    if (!canManageCustomers(req)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to add customers."
      });
    }

    const validation = validateCustomerInput(req.body);

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error
      });
    }

    const customer = await prisma.customer.create({
      data: {
        businessId: req.businessId,
        ...validation.data
      }
    });

    return res.status(201).json({
      success: true,
      message: "Customer created successfully.",
      customer
    });
  } catch (error) {
    console.error("Create customer error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create customer."
    });
  }
};

// GET ALL CUSTOMERS + SEARCH
export const getCustomers = async (req, res) => {
  try {
    const search = req.query.search;

    if (search !== undefined && typeof search !== "string") {
      return res.status(400).json({
        success: false,
        message: "Search must be valid text."
      });
    }

    const normalizedSearch = search?.trim();

    const customers = await prisma.customer.findMany({
      where: {
        businessId: req.businessId,
        isActive: true,
        ...(normalizedSearch
          ? {
              OR: [
                {
                  name: {
                    contains: normalizedSearch,
                    mode: "insensitive"
                  }
                },
                {
                  email: {
                    contains: normalizedSearch,
                    mode: "insensitive"
                  }
                },
                {
                  phone: {
                    contains: normalizedSearch
                  }
                }
              ]
            }
          : {})
      },
      include: {
        orders: {
          where: {
            businessId: req.businessId,
            status: validPurchaseStatuses
          },
          select: {
            id: true,
            total: true
          }
        }
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    const formattedCustomers = customers.map((customer) => {
      const totalOrders = customer.orders.length;

      const totalSpent = customer.orders.reduce(
        (sum, order) => sum + Number(order.total),
        0
      );

      const { orders, ...customerDetails } = customer;

      return {
        ...customerDetails,
        totalOrders,
        totalSpent: Number(totalSpent.toFixed(2))
      };
    });

    return res.status(200).json({
      success: true,
      count: formattedCustomers.length,
      customers: formattedCustomers
    });
  } catch (error) {
    console.error("Get customers error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve customers."
    });
  }
};

// GET INDIVIDUAL CUSTOMER + PURCHASE HISTORY
export const getCustomerById = async (req, res) => {
  try {
    const customer = await prisma.customer.findFirst({
      where: {
        id: req.params.customerId,
        businessId: req.businessId,
        isActive: true
      },
      include: {
        orders: {
          where: {
            businessId: req.businessId,
            status: validPurchaseStatuses
          },
          include: {
            items: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    sku: true
                  }
                }
              }
            }
          },
          orderBy: {
            orderDate: "desc"
          }
        }
      }
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found."
      });
    }

    const totalOrders = customer.orders.length;

    const totalSpent = customer.orders.reduce(
      (sum, order) => sum + Number(order.total),
      0
    );

    return res.status(200).json({
      success: true,
      customer: {
        ...customer,
        totalOrders,
        totalSpent: Number(totalSpent.toFixed(2))
      }
    });
  } catch (error) {
    console.error("Get customer error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve customer details."
    });
  }
};

// UPDATE CUSTOMER
export const updateCustomer = async (req, res) => {
  try {
    if (!canManageCustomers(req)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update customers."
      });
    }

    const validation = validateCustomerInput(req.body, true);

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error
      });
    }

    const existingCustomer = await prisma.customer.findFirst({
      where: {
        id: req.params.customerId,
        businessId: req.businessId,
        isActive: true
      },
      select: {
        id: true
      }
    });

    if (!existingCustomer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found."
      });
    }

    const result = await prisma.customer.updateMany({
      where: {
        id: existingCustomer.id,
        businessId: req.businessId,
        isActive: true
      },
      data: validation.data
    });

    if (result.count !== 1) {
      return res.status(409).json({
        success: false,
        message: "Customer could not be updated because the record changed."
      });
    }

    const customer = await prisma.customer.findFirst({
      where: {
        id: existingCustomer.id,
        businessId: req.businessId,
        isActive: true
      }
    });

    return res.status(200).json({
      success: true,
      message: "Customer updated successfully.",
      customer
    });
  } catch (error) {
    console.error("Update customer error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update customer."
    });
  }
};

// DEACTIVATE CUSTOMER (SOFT DELETE)
export const deactivateCustomer = async (req, res) => {
  try {
    if (!canManageCustomers(req)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to deactivate customers."
      });
    }

    const result = await prisma.customer.updateMany({
      where: {
        id: req.params.customerId,
        businessId: req.businessId,
        isActive: true
      },
      data: {
        isActive: false
      }
    });

    if (result.count !== 1) {
      return res.status(404).json({
        success: false,
        message: "Customer not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Customer deactivated successfully. Purchase history has been preserved."
    });
  } catch (error) {
    console.error("Deactivate customer error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to deactivate customer."
    });
  }
};