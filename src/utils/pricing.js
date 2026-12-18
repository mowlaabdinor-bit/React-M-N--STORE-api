export const FREE_SHIPPING_UNDER_LIMIT = 20
export const STANDARD_SHIPPING_FEE = 4.99

export function getDiscountInfo(price, discountPercentage) {
  const rate =
    typeof discountPercentage === 'number' &&
    discountPercentage >= 15 &&
    discountPercentage < 100
      ? Math.round(discountPercentage)
      : 0

  if (rate <= 0) {
    return { hasDiscount: false, discountRate: 0, originalPrice: null }
  }

  return {
    hasDiscount: true,
    discountRate: rate,
    originalPrice: price / (1 - discountPercentage / 100),
  }
}

/**
 * $20 altındaki siparişlerde kargo ücretsiz ($0),
 * $20 ve üzeri siparişlerde sabit kargo ücreti ($4.99) uygulanır.
 */
export function calculateShippingCost(subtotal) {
  const amount = Number(subtotal) || 0
  if (amount <= 0) return 0
  return amount < FREE_SHIPPING_UNDER_LIMIT ? 0 : STANDARD_SHIPPING_FEE
}
