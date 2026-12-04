
import { randomBytes } from "node:crypto";
import prisma from "../config/prisma.js";

const validStatuses = [
  "PENDING",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURNED"
];

const money = (value) => Number(Number(value).toFixed(2));

// CREATE ORDER
export const createOrder = async (req, res) => {
  try {
    const { customerId, customer, items, discount = 0 } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one product is required."
      });
    }

    if (!Number.isFinite(Number(discount)) || Number(discount) < 0) {
      return res.status(400).json({
        success: false,
        message: "Discount must be a valid non-negative amount."
      });
    }

    for (const item of items) {
      if (
        !item.productId ||
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Each order item needs a product ID and a positive whole-number quantity."
        });
      }
    }

    const order = await prisma.$transaction(async (tx) => {
      // Find or create the customer.
      let selectedCustomer = null;

      if (customerId) {
        selectedCustomer = await tx.customer.findFirst({
          where: {
            id: customerId,
            businessId: req.businessId,
            isActive: true
          }
        });

        if (!selectedCustomer) {
          const error = new Error("Customer not found or inactive.");
          error.statusCode = 404;
          throw error;
        }
      } else if (customer?.name?.trim()) {
        selectedCustomer = await tx.customer.create({
          data: {
            businessId: req.businessId,
            name: customer.name.trim(),
            email: customer.email?.trim().toLowerCase() || null,
            phone: customer.phone?.trim() || null
          }
        });
      } else {
        const error = new Error(
          "Select an existing customer or provide a new customer's name."
        );
        error.statusCode = 400;
        throw error;
      }

      const productIds = [...new Set(items.map(item => item.productId))];

      const products = await tx.product.findMany({
        where: {
          id: { in: productIds },
          businessId: req.businessId,
          isActive: true
        }
      });

      if (products.length !== productIds.length) {
        const error = new Error(
          "One or more products were not found or are inactive."
        );
        error.statusCode = 404;
        throw error;
      }

      const productMap = new Map(
        products.map(product => [product.id, product])
      );

      let subtotal = 0;
      const orderItems = [];

      // Calculate order amounts using the product's selling price.
      for (const item of items) {
        const product = productMap.get(item.productId);
        const quantity = Number(item.quantity);
        const unitPrice = Number(product.sellingPrice);

        subtotal += unitPrice * quantity;

       orderItems.push({
  productId: product.id,
  quantity,
  unitPrice: money(unitPrice),
  unitCost: money(Number(product.costPrice)),
  lineTotal: money(unitPrice * quantity)
});
      }

      subtotal = money(subtotal);

      if (Number(discount) > subtotal) {
        const error = new Error("Discount cannot exceed the order subtotal.");
        error.statusCode = 400;
        throw error;
      }

      const finalDiscount = money(Number(discount));
      const total = money(subtotal - finalDiscount);

      // Reduce stock and record inventory movements.
      for (const item of orderItems) {
        const stockUpdate = await tx.product.updateMany({
          where: {
            id: item.productId,
            businessId: req.businessId,
            isActive: true,
            stockQuantity: {
              gte: item.quantity
            }
          },
          data: {
            stockQuantity: {
              decrement: item.quantity
            }
          }
        });

        if (stockUpdate.count !== 1) {
          const error = new Error(
            `Insufficient stock for ${productMap.get(item.productId).name}.`
          );
          error.statusCode = 409;
          throw error;
        }
      }

      const createdOrder = await tx.order.create({
        data: {
          businessId: req.businessId,
          customerId: selectedCustomer.id,
          orderNumber: `EV-${Date.now()}-${randomBytes(2).toString("hex").toUpperCase()}`,
          subtotal,
          discount: finalDiscount,
          total,
          status: "PENDING",
          items: {
            create: orderItems
          }
        },
        include: {
          customer: true,
          items: {
            include: {
              product: true
            }
          }
        }
      });

      for (const item of orderItems) {
        await tx.inventoryMovement.create({
          data: {
            businessId: req.businessId,
            productId: item.productId,
            type: "STOCK_OUT",
            quantity: item.quantity,
            note: `Order ${createdOrder.orderNumber}`
          }
        });
      }

      return createdOrder;
    });

    return res.status(201).json({
      success: true,
      message: "Order created successfully. Inventory has been updated.",
      order
    });
  } catch (error) {
    console.error("Create order error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Unable to create order."
    });
  }
};

// GET ALL ORDERS
export const getOrders = async (req, res) => {
  try {
    const { search, status } = req.query;

    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order status."
      });
    }

    const orders = await prisma.order.findMany({
      where: {
        businessId: req.businessId,
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                {
                  orderNumber: {
                    contains: search,
                    mode: "insensitive"
                  }
                },
                {
                  customer: {
                    is: {
                      name: {
                        contains: search,
                        mode: "insensitive"
                      }
                    }
                  }
                },
                {
                  customer: {
                    is: {
                      email: {
                        contains: search,
                        mode: "insensitive"
                      }
                    }
                  }
                }
              ]
            }
          : {})
      },
      include: {
        customer: true,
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
    });

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders
    });
  } catch (error) {
    console.error("Get orders error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve orders."
    });
  }
};

// GET SINGLE ORDER
export const getOrderById = async (req, res) => {
  try {
    const order = await prisma.order.findFirst({
      where: {
        id: req.params.orderId,
        businessId: req.businessId
      },
      include: {
        customer: true,
        items: {
          include: {
            product: true
          }
        }
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found."
      });
    }

    return res.status(200).json({
      success: true,
      order
    });
  } catch (error) {
    console.error("Get order error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve order details."
    });
  }
};

// UPDATE ORDER STATUS
export const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "A valid order status is required."
      });
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id: req.params.orderId,
          businessId: req.businessId
        },
        include: {
          items: true
        }
      });

      if (!order) {
        const error = new Error("Order not found.");
        error.statusCode = 404;
        throw error;
      }

      if (
        order.status === "CANCELLED" ||
        order.status === "RETURNED"
      ) {
        const error = new Error(
          "Cancelled or returned orders cannot be changed again."
        );
        error.statusCode = 400;
        throw error;
      }

      const transitions = {
        PENDING: ["PROCESSING", "CANCELLED"],
        PROCESSING: ["SHIPPED", "CANCELLED"],
        SHIPPED: ["DELIVERED", "RETURNED"],
        DELIVERED: ["RETURNED"]
      };

      if (!transitions[order.status]?.includes(status)) {
        const error = new Error(
          `Cannot change order status from ${order.status} to ${status}.`
        );
        error.statusCode = 400;
        throw error;
      }

      // Atomically claim this status transition.
      // A concurrent request using the same previous status
      // cannot claim the same transition a second time.
      const claimed = await tx.order.updateMany({
        where: {
          id: order.id,
          businessId: req.businessId,
          status: order.status
        },
        data: {
          status
        }
      });

      if (claimed.count !== 1) {
        const error = new Error(
          "This order was updated by another request. Refresh and try again."
        );
        error.statusCode = 409;
        throw error;
      }

      // Restore stock only after successfully claiming the transition.
      // The status change, stock restoration and movements all share
      // this transaction and will roll back together if anything fails.
      if (status === "CANCELLED" || status === "RETURNED") {
        for (const item of order.items) {
          const restored = await tx.product.updateMany({
            where: {
              id: item.productId,
              businessId: req.businessId
            },
            data: {
              stockQuantity: {
                increment: item.quantity
              }
            }
          });

          if (restored.count !== 1) {
            const error = new Error(
              `Unable to restore stock for order item ${item.productId}.`
            );
            error.statusCode = 409;
            throw error;
          }

          await tx.inventoryMovement.create({
            data: {
              businessId: req.businessId,
              productId: item.productId,
              type: "RETURN",
              quantity: item.quantity,
              note: `${status === "CANCELLED" ? "Cancelled" : "Returned"} order ${order.orderNumber}`
            }
          });
        }
      }

      return tx.order.findFirst({
        where: {
          id: order.id,
          businessId: req.businessId
        },
        include: {
          customer: true,
          items: {
            include: {
              product: true
            }
          }
        }
      });
    });

    return res.status(200).json({
      success: true,
      message: `Order status updated to ${status}.`,
      order: updatedOrder
    });
  } catch (error) {
    console.error("Update order status error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Unable to update order status."
    });
  }
};